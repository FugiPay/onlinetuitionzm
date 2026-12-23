import { useState } from 'react';
import { rand } from '../progress.js';

const ROUNDS = 8;
function makeRound() {
  const den = [2, 3, 4, 5, 6, 8][rand(0, 5)];
  return { den, num: rand(1, den - 1) };
}

function Pizza({ den, picked, toggle }) {
  const r = 90, c = 100;
  return (
    <svg viewBox="0 0 200 200" className="pizza" role="group" aria-label={`Pizza cut into ${den} slices`}>
      <circle cx={c} cy={c} r={r + 6} fill="#e0a458" />
      {Array.from({ length: den }, (_, i) => {
        const a0 = (i / den) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / den) * 2 * Math.PI - Math.PI / 2;
        const p = (a) => `${c + r * Math.cos(a)} ${c + r * Math.sin(a)}`;
        const on = picked.includes(i);
        return (
          <path key={i} d={`M ${c} ${c} L ${p(a0)} A ${r} ${r} 0 ${den === 1 ? 1 : 0} 1 ${p(a1)} Z`}
            fill={on ? '#ff7a59' : '#ffe8a3'} stroke="#c9822f" strokeWidth="2" style={{ cursor: 'pointer' }}
            tabIndex={0} role="button" aria-pressed={on} aria-label={`Slice ${i + 1}`}
            onClick={() => toggle(i)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggle(i)} />
        );
      })}
    </svg>
  );
}

export default function FractionPizza({ onDone }) {
  const [round, setRound] = useState(1);
  const [q, setQ] = useState(makeRound);
  const [picked, setPicked] = useState([]);
  const [score, setScore] = useState(0);
  const [result, setResult] = useState(null);

  const toggle = (i) => !result && setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  function check() {
    const right = picked.length === q.num;
    setResult(right ? 'right' : 'wrong');
    if (right) setScore((s) => s + 1);
  }
  function next() {
    if (round >= ROUNDS) return onDone(score, ROUNDS);
    setRound(round + 1); setQ(makeRound()); setPicked([]); setResult(null);
  }

  return (
    <div className="act-center">
      <div className="act-bar"><span>Pizza {round} of {ROUNDS}</span><span>⭐ {score}</span></div>
      <p className="act-prompt">Colour <b className="frac"><sup>{q.num}</sup>⁄<sub>{q.den}</sub></b> of the pizza</p>
      <Pizza den={q.den} picked={picked} toggle={toggle} />
      <p className="muted small">You have coloured {picked.length} of {q.den} slices.</p>
      {!result && <button className="btn btn-primary btn-lg" onClick={check} disabled={!picked.length}>Check</button>}
      {result === 'right' && <p className="feedback good">Yes! {q.num} out of {q.den} slices is {q.num}/{q.den}. 🍕</p>}
      {result === 'wrong' && <p className="feedback bad">{q.num}/{q.den} means {q.num} of the {q.den} equal slices. You coloured {picked.length}.</p>}
      {result && <button className="btn btn-sun btn-lg" onClick={next}>{round >= ROUNDS ? 'See my stars' : 'Next pizza →'}</button>}
    </div>
  );
}
