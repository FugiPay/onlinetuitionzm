import { useEffect, useRef, useState } from 'react';
import { rand } from '../progress.js';

const SECONDS = 60;
const makeQ = (tables) => { const a = tables[rand(0, tables.length - 1)]; const b = rand(1, 12); return { a, b }; };

export default function TimesTables({ onDone }) {
  const [tables, setTables] = useState(null);
  const [q, setQ] = useState(null);
  const [answer, setAnswer] = useState('');
  const [score, setScore] = useState(0);
  const [asked, setAsked] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [flash, setFlash] = useState('');
  const input = useRef(null);
  const scoreRef = useRef({ score: 0, asked: 0 });
  const finished = useRef(false);

  useEffect(() => {
    if (!tables) return undefined;
    const id = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [tables]);
  useEffect(() => {
    if (tables && left <= 0 && !finished.current) { finished.current = true; onDone(scoreRef.current.score, Math.max(scoreRef.current.asked, 1)); }
  }, [left, tables, onDone]);

  function start(list) { setTables(list); setQ(makeQ(list)); setTimeout(() => input.current?.focus(), 0); }

  function submit(e) {
    e.preventDefault();
    if (answer === '') return;
    const right = Number(answer) === q.a * q.b;
    scoreRef.current = { score: scoreRef.current.score + (right ? 1 : 0), asked: scoreRef.current.asked + 1 };
    setScore(scoreRef.current.score);
    setAsked(scoreRef.current.asked);
    setFlash(right ? 'right' : `wrong:${q.a} × ${q.b} = ${q.a * q.b}`);
    setAnswer('');
    setQ(makeQ(tables));
  }

  if (!tables) {
    return (
      <div className="act-center">
        <p className="act-prompt">Which times tables?</p>
        <div className="choice-row">
          <button className="btn btn-outline" onClick={() => start([2, 5, 10])}>2, 5 and 10</button>
          <button className="btn btn-outline" onClick={() => start([3, 4, 6])}>3, 4 and 6</button>
          <button className="btn btn-outline" onClick={() => start([7, 8, 9])}>7, 8 and 9</button>
          <button className="btn btn-primary" onClick={() => start([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])}>Mix them all</button>
        </div>
      </div>
    );
  }
  return (
    <div className="act-center">
      <div className="act-bar"><span>⏱️ {Math.max(left, 0)}s</span><span>⭐ {score} / {asked}</span></div>
      <div className="timer-track"><div style={{ width: `${(Math.max(left, 0) / SECONDS) * 100}%` }} /></div>
      <form onSubmit={submit} className="act-center">
        <p className="big-sum">{q.a} × {q.b} = ?</p>
        <input ref={input} className="answer-box" inputMode="numeric" pattern="[0-9]*" value={answer}
          onChange={(e) => setAnswer(e.target.value.replace(/\D/g, ''))} aria-label="Your answer" autoFocus />
        <button className="btn btn-primary btn-lg">Check</button>
      </form>
      {flash === 'right' && <p className="feedback good">Correct! 🎉</p>}
      {flash.startsWith('wrong:') && <p className="feedback bad">Not quite: {flash.slice(6)}</p>}
    </div>
  );
}
