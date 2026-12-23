import { Link } from 'react-router-dom';
import { useApi } from '../useApi.js';
import { money } from '../api.js';

export default function Pricing() {
  const { data } = useApi('/fees');
  return (
    <div className="page container">
      <h1>Simple, fair fees</h1>
      <div className="pricing">
        <div className="card price-card">
          <h3>🎒 Students</h3>
          <p className="big">
            {data?.tutorialPriceRange
              ? `${money(data.tutorialPriceRange.min, data.currency)} – ${money(data.tutorialPriceRange.max, data.currency)}`
              : 'Set per tutorial'}
          </p>
          <p className="muted">Each teacher sets the price of their tutorial. You pay once when you enroll, and your class link and study videos unlock straight away.</p>
          <Link to="/tutorials" className="btn btn-primary">Browse tutorials</Link>
        </div>
        <div className="card price-card">
          <h3>🍎 Teachers</h3>
          <p className="big">{data ? money(data.teacherOnboardingFee, data.currency) : '…'} <small>one-off</small></p>
          <p className="muted">A small onboarding fee activates your teacher account. Then create as many tutorials as you like and set your own prices. You receive {data ? 100 - data.commissionPercent : 90}% of every student payment, paid straight to your bank or mobile money account.</p>
          <Link to="/join?role=teacher" className="btn btn-outline">Become a teacher</Link>
        </div>
      </div>
      <p className="muted small center">Payments are processed securely by Flutterwave (card, mobile money and bank options).</p>
    </div>
  );
}
