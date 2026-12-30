import { useState } from 'react';
import { Link, NavLink, Route, Routes, useSearchParams } from 'react-router-dom';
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
import NextStep, { CallUs, ContactTeamButton, isChecked, PayFeeButton, ResendEmailButton } from '../components/NextStep.jsx';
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
        {isTeacher && !['rejected', 'suspended'].includes(user.teacherStatus) && <Link className="btn btn-primary" to="/teach/new">+ New tuition</Link>}
        {!isTeacher && <Link className="btn btn-primary" to="/tuitions">Find tuition</Link>}
      </div>
      {isTeacher ? <NextStep /> : <EmailCheckBanner />}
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
        <div className="empty">You haven't joined a tuition yet. Find one for your subject and grade, and your classes show here. <Link className="btn btn-primary btn-sm" to="/tuitions">Find a tuition</Link></div>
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
  const [openId, setOpenId] = useState(null);
  const [hasNrc, setHasNrc] = useState(null);
  const [params] = useSearchParams();

  if (user.teacherStatus === 'rejected' || user.teacherStatus === 'suspended') {
    return (
      <div className="activate card">
        <h2>{user.teacherStatus === 'rejected' ? 'Your application was not approved' : 'Your teacher account is suspended'}</h2>
        {user.teacherReviewNote && <p>{user.teacherReviewNote}</p>}
        <p className="muted">Questions? Message the onlinetuitionzm team.</p>
        <ContactTeamButton className="btn btn-outline" />
      </div>
    );
  }
  if (!data) return <p className="muted">Loading…</p>;
  const checked = isChecked(user);
  const c = user.teacherChecks || {};
  const emailDone = !(checks.email && user.verificationRequired && !user.emailVerifiedAt);
  const hasClass = data.tutorials.length > 0;

  // Since 1.28: start straight away. Classes stay hidden from families until the NRC check and call.
  const steps = [
    ['class', 'Set up your first class (about 2 minutes)', hasClass, <Link className="btn btn-sun btn-sm" to="/teach/new">Set up a class</Link>],
    ['email', <>Confirm your email address. We sent a link to {user.email} (check spam too).</>, emailDone, <ResendEmailButton />],
    ['nrc', 'Upload your NRC', Boolean(hasNrc) || c.nrc, null],
    ['call', 'Give us a short call. Once we approve you, your class goes live.', Boolean(c.call), <CallUs />],
  ];
  const now = steps.findIndex((x) => !x[2]);

  const myClasses = hasClass ? (
    <div className="list">
      {data.tutorials.map((t) => (
        <div key={t._id} className="list-block">
          <div className="list-row">
            <span className={`dot ${tintFor(t.subject)}`} />
            <div className="grow">
              <Link to={`/tuitions/${t._id}`}><b>{t.title}</b></Link>
              <div className="muted small">
                {t.subject} · {t.gradeLevel} · {priceLabel(t)} · {t.enrolledCount}/{t.capacity} students
                {t.readyToPublish ? <b className="warn-text"> · {checked && t.price > 0 && !user.payout?.subaccountId ? 'Goes live once you add your payout account' : "Goes live once you're checked"}</b> : !t.published && ' · Hidden (not published)'}
              </div>
            </div>
            {checked && (
              <button className="btn btn-ghost btn-sm" onClick={() => setOpenId(openId === t._id ? null : t._id)}>
                {openId === t._id ? 'Hide students' : 'Students'}
              </button>
            )}
            {checked && <Link className="btn btn-ghost btn-sm" to={`/live/${t._id}`}>Classroom</Link>}
            <Link className="btn btn-outline btn-sm" to={`/teach/${t._id}`}>Edit</Link>
          </div>
          {openId === t._id && <StudentList id={t._id} />}
        </div>
      ))}
    </div>
  ) : checked ? (
    <div className="empty">No tuitions yet. <Link className="btn btn-primary btn-sm" to="/teach/new">Create your first tuition</Link></div>
  ) : null;

  return (
    <>
      {params.get('saved') && !checked && <p className="ok-note">Your class is saved. Families will see it once we've checked your NRC and had a short call with you.</p>}
      {!checked && (
        <div className="activate card">
          <h2>Start teaching on onlinetuitionzm</h2>
          <p>Set up your class now. Families can see it once we've checked your NRC and had a short call with you. There's nothing to pay to start: the one-off onboarding fee is due only after your first student pays.</p>
          <ol className="steps-list">
            {steps.map(([key, title, done, body], i) => (
              <li key={key} className={done ? 'done' : i === now ? 'now' : ''}>
                <b>{done ? '✓ ' : ''}{title}</b>
                {i === now && body && <div className="step-body">{body}</div>}
                {key === 'nrc' && <div className="step-body"><TeacherDocs compact onNrc={setHasNrc} /></div>}
              </li>
            ))}
          </ol>
        </div>
      )}
      {checked && hasNrc !== false && !(c.qualification) && <TeacherDocs compact quiet onNrc={setHasNrc} />}
      {hasClass && <h3 className="mt0">{checked ? 'My tuitions' : 'Your classes'}</h3>}
      {myClasses}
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
  const { user } = useAuth();
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.sessions.length) {
    return user.role === 'teacher'
      ? <div className="empty">Your timetable fills in from your tuitions' class times. <Link className="btn btn-primary btn-sm" to="/teach/new">Set up a class</Link></div>
      : <div className="empty">Your timetable fills in when {user.role === 'parent' ? 'your child joins' : 'you join'} a tuition. <Link className="btn btn-primary btn-sm" to="/tuitions">Find a tuition</Link></div>;
  }
  return <WeekPlanner sessions={data.sessions} />;
}

function Videos() {
  const { user } = useAuth();
  const { data } = useApi('/me/videos');
  if (!data) return <p className="muted">Loading…</p>;
  if (!data.groups.length) {
    return user.role === 'teacher'
      ? <div className="empty">No study videos yet. Add video links in a tuition's editor, and your students see them here. <Link className="btn btn-primary btn-sm" to="/dashboard">Open my tuitions</Link></div>
      : <div className="empty">No study videos yet. Teachers add videos to their tuitions, and they show here once you've joined. <Link className="btn btn-primary btn-sm" to="/tuitions">Find a tuition</Link></div>;
  }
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

const HOUR = 3600000;
/** Plain-words status for a payment, and what (if anything) to do about it */
function paymentState(p) {
  if (p.status === 'successful') return { label: 'Paid', cls: 'successful' };
  if (p.status === 'refunded') return { label: 'Refunded', cls: 'refunded', note: p.refund?.reason };
  const unfinished = p.status === 'failed' || Date.now() - new Date(p.createdAt).getTime() > HOUR;
  if (!unfinished) return { label: 'In progress', cls: 'pending', note: 'If you just paid, it can take a few minutes to show here.' };
  return {
    label: p.status === 'failed' ? "Didn't go through" : 'Not completed',
    cls: 'failed',
    note: p.status === 'failed'
      ? 'The payment was declined or cancelled. No money was taken.'
      : "The checkout was opened but not finished, so no payment was made. If money did leave your account, message us and we'll sort it out.",
  };
}

function TeacherFeeBox() {
  const { user } = useAuth();
  const fees = useApi('/fees').data;
  const fee = fees ? money(fees.teacherOnboardingFee, fees.currency) : '';
  let body;
  if (user.teacherFeePaidAt) body = <><b>✓ Onboarding fee paid</b> on {new Date(user.teacherFeePaidAt).toLocaleDateString()}. Nothing more to pay.</>;
  else if (user.teacherFeeWaivedAt) body = <><b>✓ No onboarding fee for you.</b> The onlinetuitionzm team waived it.</>;
  else if (user.teacherFeeDueAt) body = <><b>Your onboarding fee of {fee} is due</b>, because your first student has paid. <PayFeeButton>Pay {fee}</PayFeeButton></>;
  else body = (
    <>
      <span className="grow"><b>Nothing to pay yet.</b> The one-off onboarding fee{fee ? ` of ${fee}` : ''} is due only after your first student pays. You keep {fees ? 100 - fees.commissionPercent : 90}% of every student payment.</span>
      {user.teacherStatus === 'active' && <PayFeeButton className="btn btn-outline btn-sm">Pay it now instead</PayFeeButton>}
    </>
  );
  return <div className="card fee-box">{body}</div>;
}

function Payments() {
  const { user } = useAuth();
  const { data } = useApi('/me/payments');
  const isTeacher = user.role === 'teacher';
  if (!data) return <p className="muted">Loading…</p>;
  // Old unfinished onboarding checkouts (from before the fee moved) only confuse: hide them once nothing is due
  const list = data.payments.filter((p) => !(isTeacher && p.purpose === 'teacher_onboarding' && p.status !== 'successful' && p.status !== 'refunded' && !user.teacherFeeDueAt));
  return (
    <>
      {isTeacher && <TeacherFeeBox />}
      {!list.length ? (
        isTeacher ? null : <div className="empty">No payments yet. When you join a paid tuition, the payment shows here. <Link className="btn btn-primary btn-sm" to="/tuitions">Find a tuition</Link></div>
      ) : (
        <table className="table">
          <thead><tr><th>Date</th><th>For</th><th>Amount</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.map((p) => {
              const st = paymentState(p);
              const retry = st.cls === 'failed';
              return (
                <tr key={p._id}>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td>{p.purpose === 'teacher_onboarding' ? 'Teacher onboarding fee' : p.tutorial?.title}</td>
                  <td>{money(p.amount, p.currency)}</td>
                  <td><span className={`status ${st.cls}`}>{st.label}</span>{st.note && <div className="muted small">{st.note}</div>}</td>
                  <td className="nowrap">
                    {retry && p.purpose === 'enrollment' && p.tutorial?._id && <Link className="btn btn-outline btn-sm" to={`/tuitions/${p.tutorial._id}`}>Try again</Link>}
                    {retry && p.purpose === 'teacher_onboarding' && user.teacherFeeDueAt && !user.teacherFeePaidAt && <PayFeeButton className="btn btn-outline btn-sm">Try again</PayFeeButton>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
