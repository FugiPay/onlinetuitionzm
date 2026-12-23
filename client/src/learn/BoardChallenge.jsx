import { useState } from 'react';
import { Link } from 'react-router-dom';
import { rand } from './progress.js';

function makeQuestion() {
  const kind = rand(0, 3);
  if (kind === 0) { const a = rand(12, 89), b = rand(11, 99 - a); return { text: `${a} + ${b}`, answer: a + b }; }
  if (kind === 1) { const a = rand(30, 99), b = rand(11, a - 5); return { text: `${a} − ${b}`, answer: a - b }; }
  if (kind === 2) { const a = rand(2, 12), b = rand(2, 12); return { text: `${a} × ${b}`, answer: a * b }; }
  const b = rand(2, 10), ans = rand(2, 12); return { text: `${b * ans} ÷ ${b}`, answer: ans };
}

/** The chalkboard on the front page: a quick sum a child can answer right there. */
export default function BoardChallenge() {
  const [q, setQ] = useState(makeQuestion);
  const [value, setValue] = useState('');
  const [state, setState] = useState(null); // 'right' | 'wrong'
  const [streak, setStreak] = useState(0);

  function check(e) {
    e.preventDefault();
    if (value === '') return;
    const right = Number(value) === q.answer;
    setState(right ? 'right' : 'wrong');
    setStreak(right ? streak + 1 : 0);
  }
  function next() { setQ(makeQuestion()); setValue(''); setState(null); }

  return (
    <div className={`board board-live ${state === 'right' ? 'is-right' : ''}`}>
      <p className="chalk-small">Quick sum! {streak > 1 && <span>🔥 {streak} in a row</span>}</p>
      <form onSubmit={check} className="chalk-row">
        <span className="chalk">{q.text} =</span>
        <input className="chalk-input" inputMode="numeric" value={value} aria-label={`Answer to ${q.text}`}
          onChange={(e) => { setValue(e.target.value.replace(/[^\d]/g, '')); if (state === 'wrong') setState(null); }} disabled={state === 'right'} />
      </form>
      <div className="chalk-actions">
        {state === 'right' ? (
          <button className="chalk-btn" onClick={next}>Well done! Next one →</button>
        ) : (
          <button className="chalk-btn" onClick={check} disabled={value === ''}>{state === 'wrong' ? 'Not quite, try again' : 'Check'}</button>
        )}
        <Link className="chalk-link" to="/learn/maths">More maths games</Link>
      </div>
      <div className="board-star" aria-hidden>★</div>
    </div>
  );
}
