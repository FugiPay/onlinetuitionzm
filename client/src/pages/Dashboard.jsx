import { useState } from 'react';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useApi } from '../useApi.js';
import { api, money, priceLabel } from '../api.js';
import WeekPlanner from '../components/WeekPlanner.jsx';
import Payouts from './Payouts.jsx';
import Settings from './Settings.jsx';
import ParentHome from './ParentHome.jsx';
import ExamHub from './ExamHub.jsx';
import TeacherReviews from './TeacherReviews.jsx';
import { tintFor } from '../components/TutorialCard.jsx';
import TeacherDocs from '../components/TeacherDocs.jsx';
import { ROLE_THEMES } from '../themes.js';

const TITLES = /^(mr|mrs|ms|miss|dr|prof|sir|madam)\.?$/i;
const firstName = (name) => name.split(/\s+/).find((w) => !TITLES.test(w)) || name;

function EmailCheckBanner() {
  const { user, checks } = useAuth();
  const [state, setState] = useState('');
  if (!checks.email || !user.verificationRequired || user.emailVerifiedAt) return null;
  async function resend() {
    setState('sending');
    try { await api('/auth/verify-email/resend', { method: 'POST' }); setState('sent'); } catch (err) { setState(err.message); }
  }
  return (
    <div className="notice">
      <span>📧 Please confirm your email address. We sent a link to <b>{user.email}</b>. You'll need it before paying for tuition{user.role === 'teacher' ? ' or the onboarding fee' : ''}.</span>
      {state === 'sent' ? <span className="ok">Sent! Check your inbox and spam folder.</span>
        : <button className="btn btn-sun btn-sm" disabled={state === 'sending'} onClick={resend}>{state === 'sending' ? 'Sending…' : 'Send it again'}</button>}
      {state && !['sent', 'sending'].includes(state) && <span className="alert">{state}</span>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const isTeacher = user.role === 'teacher';
  const isParent = user.role === 'parent';
  const theme = ROLE_THEMES[user.role] || ROLE_THEMES.student;
  return (
    <div className={`dash-page theme-${user.role}`}>
    <div className="page container">
      <div className="dash-head dash-hero">
        <div>
          <p className="eyebrow">{theme.space}</p>
          <h1><span className="dash-mascot" aria-hidden>{theme.emoji}</span> Hi, {firstName(user.name)}</h1>
        </div>
        {isTeacher && user.teacherStatus === 'active' && <Link className="btn btn-primary" to="/teach/new">+ New tuition</Link>}
        {!isTeacher && <Link className="btn btn-primary" to="/tuitions">Find tuition</Link>}
      </div>
      <EmailCheckBanner />
      <nav className="tabs">
        <NavLink end to="/dashboard">{isTeacher ? 'My tuitions' : isParent ? 'My children' : 'My classes'}</NavLink>
        <NavLink to="/dashboard/timetable">Timetable</NavLink>
        <NavLink to="/dashboard/tests">Exam-Hub</NavLink>
        <NavLink to="/dashboard/videos">Study videos</NavLink>
        {isTeacher && <NavLink to="/dashboard/reviews">Reviews</NavLink>}
        {isTeacher && <NavLink to="/dashboard/payouts">Payouts &amp; earnings</NavLink>}
        <NavLink to="/dashboard/payments">{isTeacher ? 'My fees' : 'Payments'}</NavLink>
        <NavLink to="/dashboard/settings">Settings</NavLink>
      </nav>
      <Routes>
        <Route index element={isTeacher ? <TeacherHome /> : isParent ? <ParentHome /> : <StudentHome />} />
        <Route path="timetable" element={<Timetable />} />
        <Route path="tests" element={<ExamHub />} />
        <Route path="videos" element={<Videos />} />
        <Route path="payments" element={<Payments />} />
        <Route path="settings" element={<Settings />} />
        {isTeacher && <Route path="payouts" element={<Payouts />} />}
        {isTeacher && <Route path="reviews" element={<TeacherReviews />} />}
      </Routes>
    </div>
    </div>
  );
}

function StudentHome() {
  const { data } = useApi('/me/enrollments');
  const active = data?.enrollments.filter((e) => e.status === 'active') ?? [];
  const renewSoon = active.filter((e) => e.tutorial?.billing === 'monthly' && e.paidUntil && new Date(e.paidUntil) - Date.now() < 7 * 86400000);
  const expired = data?.enrollments.filter((e) => e.status === 'expired' && e.tutorial?.billing === 'monthly') ?? [];
  const pending = data?.enrollments.filter((e) => e.status === 'pending_payment') ?? [];
  if (!data) return <p className="muted">Loading…</p>;
  return (
    <>
      {[...renewSoon, ...expired].map((e) => (
        <div key={e._id} className="notice">
          <span>
            {e.status === 'expired' ? <>Your monthly access to <b>{e.tutorial.title}</b> has ended.</> : <><b>{e.tutorial.title}</b> is paid until {new Date(e.paidUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.</>}
          </span>
          <Link className="btn btn-sun btn-sm" to={`/tuitions/${e.tutorial._id}`}>{e.status === 'expired' ? 'Subscribe again' : 'Renew'}</Link>
        </div>
      ))}
      {!active.length && (
        <div className="empty">You haven't joined a tuition yet. <Link to="/tuitions">Browse tuitions →</Link></div>
      )}
      <div className="list">
        {active.map(({ _id, tutorial: t }) => (
          <div key={_id} className="list-row">
            <span className={`dot ${tintFor(t.subject)}`} />
            <div className="grow">
              <Link to={`/tuitions/${t._id}`}><b>{t.title}</b></Link>
              <div className="muted small">{t.subject} · with {t.teacher?.name}</div>
            </div>
            <Link className="btn btn-primary btn-sm" to={`/live/${t._id}`}>Classroom</Link>
          </div>
        ))}
      </div>
      {pending.length > 0 && (
        <>
          <h3>Waiting for payment</h3>
          <div className="list">
            {pending.map(({ _id, tutorial: t }) => (
              <div key={_id} className="list-row">
                <div className="grow"><b>{t.title}</b><div className="muted small">{priceLabel(t)}</div></div>
                <Link className="btn btn-outline btn-sm" to={`/tuitions/${t._id}`}>Complete payment</Link>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function TeacherHome() {
  const { user, checks } = useAuth();
  const { data } = useApi('/tutorials/mine');
  const fees = useApi('/fees').data;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [openId, setOpenId] = useState(null);

  async function payFee() {
    setBusy(true);
    setErr('');
    try {
      const { checkoutUrl } = await api('/payments/teacher-onboarding', { method: 'POST' });
      window.location.assign(checkoutUrl);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  if (user.teacherStatus === 'pending_approval') {
    return (
      <div className="activate card">
        <div className="big-emoji">⏳</div>
        <h2>Thanks! Your application is being reviewed</h2>
        <p>Your onboarding fee is paid. Before approving a teacher we check their NRC and a qualification or proof of experience, and have a short phone call with them. You'll be able to create tuitions as soon as you're approved.</p>
        <TeacherDocs />
        <p className="muted small">We'll call you on the phone number on your account. Meanwhile, add your payout account so you're ready to get paid.</p>
        <Link className="btn btn-outline" to="/dashboard/payouts">Set up payouts</Link>
      </div>
    );
  }
  if (user.teacherStatus === 'rejected' || user.teacherStatus === 'suspended') {
    return (
      <div className="activate card">
        <h2>{user.teacherStatus === 'rejected' ? 'Your application was not approved' : 'Your teacher account is suspended'}</h2>
        {user.teacherReviewNote && <p>{user.teacherReviewNote}</p>}
        <p className="muted">Please contact onlinetuitionzm if you have questions.</p>
      </div>
    );
  }
  if (user.teacherStatus !== 'active') {
    return (
      <div className="activate card">
        <h2>Activate your teacher account</h2>
        {checks.email && user.verificationRequired && !user.emailVerifiedAt ? (
          <>
            <ol className="steps-list">
              <li className="now"><b>Confirm your email address.</b> We sent a link to <b>{user.email}</b>. Can't find it? Check your spam folder, or press <b>Send it again</b> in the yellow notice above.</li>
              <li><b>Pay the one-off onboarding fee</b>{fees ? ` of ${money(fees.teacherOnboardingFee, fees.currency)}` : ''}. The button appears here once your email is confirmed.</li>
              <li><b>Our team reviews your application:</b> your NRC, a qualification or proof of experience, and a short phone call. Then you can create tuitions. If we don't approve you, we refund the fee in full.</li>
            </ol>
            <p className="muted small">Already clicked the link? <button type="button" className="linklike" onClick={() => window.location.reload()}>Refresh this page</button>. Wrong email address? Contact us and we'll fix it.</p>
          </>
        ) : (
          <>
            <p>Pay the one-off onboarding fee{fees ? ` of ${money(fees.teacherOnboardingFee, fees.currency)}` : ''}. Our team then checks your NRC and a qualification or proof of experience, and has a short phone call with you. If we don't approve you, we refund the fee in full.</p>
            <button className="btn btn-sun btn-lg" disabled={busy} onClick={payFee}>{busy ? 'Opening checkout…' : 'Pay onboarding fee'}</button>
            {err && <p className="alert">{err}</p>}
            <p className="muted small">You can upload your documents now, or after paying.</p>
            <TeacherDocs compact />
          </>
        )}
      </div>
    );
  }
  if (!data) return <p className="muted">Loading…</p>;
  const c = user.teacherChecks || {};
  const checksBanner = !(c.nrc && c.qualification && c.call) && (
    <div className="card checks-due">
      <b>Please send us your documents.</b> We now check every teacher's NRC and a qualification or proof of experience, and have a short phone call with them. You joined before this started, so please upload yours; your account stays open meanwhile.
      <TeacherDocs compact />
    </div>
  );
  const payoutBanner = !user.payout?.subaccountId && (
    <div className="notice">
      <b>Add your mobile money or bank account</b> so students can pay for your tuitions and your earnings reach you.
      <Link className="btn btn-sun btn-sm" to="/dashboard/payouts">Add payout account</Link>
    </div>
  );
  if (!data.tutorials.length) return <>{checksBanner}{payoutBanner}<div className="empty">No tuitions yet. <Link to="/teach/new">Create your first one →</Link></div></>;
  return (
    <>
    {checksBanner}{payoutBanner}
    <div className="list">
      {data.tutorials.map((t) => (
        <div key={t._id} className="list-block">
          <div className="list-row">
            <span className={`dot ${tintFor(t.subject)}`} />
            <div className="grow">
              <Link to={`/tuitions/${t._id}`}><b>{t.title}</b></Link>
              <div className="muted small">
                {t.subject} · {t.gradeLevel} · {priceLabel(t)} · {t.enrolledCount}/{t.capacity} students
                {!t.published && ' · Hidden'}
              </div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setOpenId(openId === t._id ? null : t._id)}>
              {openId === t._id ? 'Hide students' : 'Students'}
            </button>
            <Link className="btn btn-ghost btn-sm" to={`/live/${t._id}`}>Classroom</Link>
            <Link className="btn btn-outline btn-sm" to={`/teach/${t._id}`}>Edit</Link>
          </div>
          {openId === t._id && <StudentList id={t._id} />}
        </div>
      ))}
    </div>
    </>
  );
}

function StudentList({ id }) {
  const { data } = useApi(`/tutorials/${id}/students`);
  if (!data) return <p className="muted small pad">Loading…</p>;
  if (!data.students.length) return <p className="muted small pad">No students enrolled yet.</p>;
  return (
    <table className="table">
      <thead><tr><th>Name</th><th>Grade</th><th>Email</th><th>Guardian</th></tr></thead>
      <tbody>
        {data.students.map((s) => (
          <tr key={s._id}>
            <td>{s.name}</td><td>{s.gradeLevel}</td><td>{s.email}</td>
            <td>{[s.guardianName, s.guardianPhone].filter(Boolean).join(' · ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Timetable() {
  const { data } = useApi('/me/timetable');
  return data ? <WeekPlanner sessions={data.sessions} /> : <p className="muted">Loading…</p>;
}

function Videos() {
  const { data } = useApi('/me/videos');
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.groups.length) return <p className="empty">No study videos yet. Teachers add videos to their tuitions.</p>;
  return data.groups.map((g) => (
    <section key={g.tutorialId} className="video-group">
      <h3>{g.title} <span className="muted small">· {g.subject}</span></h3>
      <div className="video-grid">
        {g.videos.map((v) => (
          <a key={v._id} className={`video-tile ${tintFor(g.subject)}`} href={v.url} target="_blank" rel="noreferrer">
            <span className="play">▶</span>{v.title}
          </a>
        ))}
      </div>
    </section>
  ));
}

function Payments() {
  const { data } = useApi('/me/payments');
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.payments.length) return <p className="empty">No payments yet.</p>;
  return (
    <table className="table">
      <thead><tr><th>Date</th><th>For</th><th>Amount</th><th>Status</th></tr></thead>
      <tbody>
        {data.payments.map((p) => (
          <tr key={p._id}>
            <td>{new Date(p.createdAt).toLocaleDateString()}</td>
            <td>{p.purpose === 'teacher_onboarding' ? 'Teacher onboarding' : p.tutorial?.title}</td>
            <td>{money(p.amount, p.currency)}</td>
            <td><span className={`status ${p.status}`}>{p.status}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
