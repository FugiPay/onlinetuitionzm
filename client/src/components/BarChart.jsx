import { useState } from 'react';

/**
 * Small single-series bar chart for the admin Overview (one hue, so no legend needed).
 * rows: [{ date, ... }], value: row => number, tip: row => string, format: number => string
 */
export default function BarChart({ rows, value, tip, format = String, label, height = 160 }) {
  const [hover, setHover] = useState(null);
  const W = 640;
  const H = height;
  const pad = { top: 14, bottom: 22, left: 4, right: 4 };
  const max = Math.max(1, ...rows.map(value));
  const n = rows.length;
  const slot = (W - pad.left - pad.right) / n;
  const bw = Math.max(2, slot - 2); // 2px gap between bars
  const y = (v) => pad.top + (H - pad.top - pad.bottom) * (1 - v / max);
  const base = H - pad.bottom;
  const short = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const ticks = [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <figure className="chart">
      <figcaption className="chart-title">{label}<span className="muted small"> · highest day {format(max === 1 && !rows.some((r) => value(r)) ? 0 : max)}</span></figcaption>
      <div className="chart-box">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onMouseLeave={() => setHover(null)}>
          <line x1={pad.left} x2={W - pad.right} y1={base} y2={base} className="chart-axis" />
          <line x1={pad.left} x2={W - pad.right} y1={pad.top} y2={pad.top} className="chart-grid" />
          {rows.map((r, i) => {
            const v = value(r);
            const x = pad.left + i * slot + 1;
            const top = y(v);
            const h = Math.max(0, base - top);
            return (
              <g key={r.date} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}>
                <rect x={pad.left + i * slot} y={pad.top} width={slot} height={base - pad.top} fill="transparent" />
                {v > 0 && <path className={`chart-bar ${hover === i ? 'on' : ''}`} d={`M${x},${base} V${top + Math.min(4, h)} a4,4 0 0 1 4,-4 h${Math.max(0, bw - 8)} a4,4 0 0 1 4,4 V${base} Z`} />}
              </g>
            );
          })}
          {ticks.map((i) => rows[i] && (
            <text key={i} x={pad.left + i * slot + slot / 2} y={H - 5} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="chart-tick">{short(rows[i].date)}</text>
          ))}
        </svg>
        {hover != null && rows[hover] && (
          <div className="chart-tip" style={{ left: `${((hover + 0.5) / n) * 100}%` }}>
            <b>{short(rows[hover].date)}</b>
            <span>{tip ? tip(rows[hover]) : format(value(rows[hover]))}</span>
          </div>
        )}
      </div>
      <details className="chart-table">
        <summary>Show as a table</summary>
        <table className="table">
          <thead><tr><th>Date</th><th>{label}</th></tr></thead>
          <tbody>{rows.filter((r) => value(r)).map((r) => <tr key={r.date}><td>{short(r.date)}</td><td>{tip ? tip(r) : format(value(r))}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
