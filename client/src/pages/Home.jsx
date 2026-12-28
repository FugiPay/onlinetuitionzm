import { Link } from 'react-router-dom';
import { useApi } from '../useApi.js';
import TutorialCard from '../components/TutorialCard.jsx';
import { money } from '../api.js';
import { SUBJECTS } from '../learn/data.js';
import BoardChallenge from '../learn/BoardChallenge.jsx';
import TipCards from '../learn/TipCards.jsx';

export default function Home() {
  const { data } = useApi('/tutorials');
  const fees = useApi('/fees').data;
  const featured = data?.tutorials?.slice(0, 3) ?? [];

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <p className="eyebrow">Live tuition · Grades 1 to 12</p>
            <h1>Small classes. <span className="hl">Real teachers.</span> Big progress.</h1>
            <p className="lead">
              onlinetuitionzm connects school children with great teachers for live, after-school tuition.
              Pick a subject, pay securely and join your class from any device.
            </p>
            <div className="hero-ctas">
              <Link to="/join/student" className="btn btn-primary btn-lg">I want to learn</Link>
              <Link to="/join/teacher" className="btn btn-outline btn-lg">I want to teach</Link>
            </div>
            <p className="small hero-parent">Parent or guardian? <Link to="/join/parent">Create a family account →</Link></p>
          </div>
          <div className="hero-art">
            <Link to="/learn/maths" className="bubble b1">➗ Maths</Link>
            <Link to="/learn/science" className="bubble b2">🔬 Science</Link>
            <Link to="/learn/english" className="bubble b3">📖 English</Link>
            <BoardChallenge />
          </div>
        </div>
      </section>

      <section className="container section">
        <div className="steps">
          {[
            ['1', 'Create your account', 'Students and teachers sign themselves up in under a minute.'],
            ['2', 'Choose a tuition', 'Filter by subject and grade, then see the weekly schedule.'],
            ['3', 'Pay and join', 'Pay with Flutterwave (card or mobile money) and your class link unlocks.'],
          ].map(([n, h, p]) => (
            <div key={n} className="step">
              <span className="step-n">{n}</span>
              <h3>{h}</h3>
              <p className="muted">{p}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <h2>Explore a subject</h2>
          <Link to="/learn">Learning Lab →</Link>
        </div>
        <div className="subject-grid">
          {SUBJECTS.map((s) => (
            <Link key={s.slug} to={`/learn/${s.slug}`} className={`subject-tile tone-${s.tone}`}>
              <span className="subject-emoji" aria-hidden>{s.emoji}</span>
              <b>{s.name}</b>
              <span className="small">Games, tips and live classes</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="container section">
        <div className="section-head">
          <h2>Study tips</h2>
          <Link to="/learn">Play a learning game →</Link>
        </div>
        <TipCards count={3} />
      </section>

      {featured.length > 0 && (
        <section className="container section">
          <div className="section-head">
            <h2>Starting soon</h2>
            <Link to="/tuitions">See all tuitions →</Link>
          </div>
          <div className="grid-cards">{featured.map((t) => <TutorialCard key={t._id} t={t} />)}</div>
        </section>
      )}

      <section className="container section">
        <div className="teach-band">
          <div>
            <h2>Teach on onlinetuitionzm</h2>
            <p>
              Set your own subjects, schedule and price, and set up your class today. It goes live once we've checked
              your NRC and had a short call with you. Nothing to pay to start: a one-off fee{fees ? ` of ${money(fees.teacherOnboardingFee, fees.currency)}` : ''} is due only after your first student pays.
            </p>
          </div>
          <Link to="/join/teacher" className="btn btn-sun btn-lg">Start teaching</Link>
        </div>
      </section>
    </>
  );
}
