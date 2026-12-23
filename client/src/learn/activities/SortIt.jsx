import { useState } from 'react';
import { shuffle } from '../progress.js';

const ROUNDS = [
  {
    title: 'Living or non-living?',
    groups: ['🌱 Living', '🪨 Non-living'],
    items: [['Mango tree', 0], ['Goat', 0], ['Mushroom', 0], ['Butterfly', 0], ['Fish', 0], ['Stone', 1], ['Bicycle', 1], ['Water', 1], ['Chair', 1], ['Cloud', 1]],
    why: 'Living things grow, feed, breathe and reproduce. A mushroom is alive: it is a fungus.',
  },
  {
    title: 'Does a magnet pull it?',
    groups: ['🧲 Magnetic', '🚫 Not magnetic'],
    items: [['Iron nail', 0], ['Steel paper clip', 0], ['Iron cooking pot', 0], ['Iron key ring', 0], ['Wooden spoon', 1], ['Plastic ruler', 1], ['Rubber eraser', 1], ['Glass cup', 1], ['Aluminium can', 1], ['Paper', 1]],
    why: 'Magnets pull things made of iron, and steel (which is mostly iron). Aluminium is a metal, but magnets do not pull it.',
  },
  {
    title: 'Solid, liquid or gas?',
    groups: ['🧊 Solid', '💧 Liquid', '💨 Gas'],
    items: [['Ice', 0], ['Stone', 0], ['Wood', 0], ['Milk', 1], ['Cooking oil', 1], ['Juice', 1], ['Steam', 2], ['Air', 2], ['Oxygen', 2]],
    why: 'Solids keep their shape, liquids take the shape of their container, and gases spread out to fill any space.',
  },
];

export default function SortIt({ onDone }) {
  const [r, setR] = useState(0);
  const [items, setItems] = useState(() => shuffle(ROUNDS[0].items));
  const [k, setK] = useState(0);
  const [score, setScore] = useState(0);
  const [total, setTotal] = useState(0);
  const [last, setLast] = useState(null);
  const round = ROUNDS[r];
  const done = k >= items.length;

  function choose(g) {
    const [name, answer] = items[k];
    const right = g === answer;
    setLast({ right, text: right ? `Yes, ${name.toLowerCase()} is ${round.groups[answer].slice(3).toLowerCase()}.` : `${name} goes in ${round.groups[answer]}.` });
    if (right) setScore((s) => s + 1);
    setTotal((t) => t + 1);
    setK(k + 1);
  }
  function nextRound() {
    if (r + 1 >= ROUNDS.length) return onDone(score, total);
    setR(r + 1); setItems(shuffle(ROUNDS[r + 1].items)); setK(0); setLast(null);
  }

  return (
    <div className="act-center">
      <div className="act-bar"><span>Round {r + 1} of {ROUNDS.length}: {round.title}</span><span>⭐ {score} / {total}</span></div>
      {!done ? (
        <>
          <div className="sort-card" key={`${r}-${k}`}>{items[k][0]}</div>
          <div className="choice-row">
            {round.groups.map((g, gi) => <button key={g} className="btn btn-outline btn-lg" onClick={() => choose(gi)}>{g}</button>)}
          </div>
          <p className="muted small">{items.length - k} left in this round</p>
        </>
      ) : (
        <>
          <p className="act-prompt">Round done! Here's why:</p>
          <p className="why">{round.why}</p>
          <button className="btn btn-sun btn-lg" onClick={nextRound}>{r + 1 >= ROUNDS.length ? 'See my stars' : 'Next round →'}</button>
        </>
      )}
      {last && <p className={`feedback ${last.right ? 'good' : 'bad'}`}>{last.text}</p>}
    </div>
  );
}
