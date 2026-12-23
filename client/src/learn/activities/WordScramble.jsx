import { useState } from 'react';
import { shuffle } from '../progress.js';

const WORDS = [
  ['lion', 'A big wild cat that roars'], ['maize', 'We grind it to make mealie meal'], ['river', 'The Zambezi is a long one'],
  ['school', 'Where you go to learn'], ['planet', 'Earth is one of these'], ['bread', 'Baked from flour'],
  ['elephant', 'The largest land animal'], ['rainbow', 'Colours in the sky after rain'], ['pencil', 'You write with it'],
  ['market', 'A place to buy fruit and vegetables'], ['football', 'A game with a ball and two goals'], ['library', 'A room full of books'],
];
const ROUNDS = 6;
const scramble = (w) => { let s; do { s = shuffle([...w].map((ch, k) => ({ ch, k }))); } while (s.map((x) => x.ch).join('') === w); return s; };

export default function WordScramble({ onDone }) {
  const [list] = useState(() => shuffle(WORDS).slice(0, ROUNDS));
  const [i, setI] = useState(0);
  const [tiles, setTiles] = useState(() => scramble(list[0][0]));
  const [chosen, setChosen] = useState([]);
  const [score, setScore] = useState(0);
  const [result, setResult] = useState(null);
  const [word, clue] = list[i];

  function pick(t) {
    if (result || chosen.includes(t)) return;
    const next = [...chosen, t];
    setChosen(next);
    if (next.length === word.length) {
      const right = next.map((x) => x.ch).join('') === word;
      setResult(right ? 'right' : 'wrong');
      if (right) setScore((s) => s + 1);
    }
  }
  function nextWord() {
    if (i + 1 >= list.length) return onDone(score, list.length);
    setI(i + 1); setTiles(scramble(list[i + 1][0])); setChosen([]); setResult(null);
  }

  return (
    <div className="act-center">
      <div className="act-bar"><span>Word {i + 1} of {list.length}</span><span>⭐ {score}</span></div>
      <p className="act-prompt">Clue: {clue}</p>
      <div className="slots">{Array.from({ length: word.length }, (_, k) => <span key={k} className="slot">{chosen[k]?.ch || ''}</span>)}</div>
      <div className="tiles">
        {tiles.map((t) => (
          <button key={t.k} className="tile" disabled={chosen.includes(t) || !!result} onClick={() => pick(t)}>{t.ch}</button>
        ))}
      </div>
      {!result && chosen.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setChosen(chosen.slice(0, -1))}>⌫ Undo</button>}
      {result === 'right' && <p className="feedback good">You fixed it: <b>{word}</b>! 🎉</p>}
      {result === 'wrong' && <p className="feedback bad">The word was <b>{word}</b>.</p>}
      {result && <button className="btn btn-sun btn-lg" onClick={nextWord}>{i + 1 >= list.length ? 'See my stars' : 'Next word →'}</button>}
    </div>
  );
}
