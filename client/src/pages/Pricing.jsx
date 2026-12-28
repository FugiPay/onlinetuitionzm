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
              : 'Set by each teacher'}
          </p>
          <p className="muted">Each teacher sets their own price. You pay once when you enroll, and your class link and study videos unlock straight away.</p>
          <Link to="/tuitions" className="btn btn-primary">Browse tuitions</Link>
        </div>
        <div className="card price-card">
          <h3>🍎 Teachers</h3>
          <p className="big">{data ? money(data.teacherOnboardingFee, data.currency) : '…'} <small>one-off</small></p>
          <p className="muted">A small onboarding fee, then our team checks your NRC and a qualification or proof of experience, and has a short call with you. If we don't approve you, we refund the fee in full. Once approved, create as many tuitions as you like and set your own prices. You receive {data ? 100 - data.commissionPercent : 90}% of every student payment, paid straight to your bank or mobile money account.</p>
          <Link to="/join/teacher" className="btn btn-outline">Become a teacher</Link>
        </div>
      </div>
      <p className="muted small center">Payments are processed securely by Flutterwave (card, mobile money and bank options).</p>
    </div>
  );
}
