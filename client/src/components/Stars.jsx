export function Stars({ value, size = '' }) {
  const full = Math.round(value);
  return (
    <span className={`stars ${size}`} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= full ? 'on' : ''}>★</span>)}
    </span>
  );
}

export function StarInput({ value, onChange }) {
  return (
    <span className="stars input" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={n <= value ? 'on' : ''} onClick={() => onChange(n)}>★</button>
      ))}
    </span>
  );
}

export function RatingBadge({ avg, count }) {
  if (!count) return <span className="muted small">New</span>;
  return <span className="rating-badge">★ {avg.toFixed(1)} <span className="muted">({count})</span></span>;
}
