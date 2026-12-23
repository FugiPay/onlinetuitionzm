import { useState } from 'react';
import { shuffle } from '../progress.js';

const QUESTIONS = [
  { q: 'What is the capital city of Zambia?', a: 'Lusaka', wrong: ['Ndola', 'Kitwe', 'Livingstone'], fact: 'Lusaka has been the capital since 1935.' },
  { q: 'How many provinces does Zambia have?', a: '10', wrong: ['8', '9', '12'], fact: 'Muchinga became the tenth province in 2011.' },
  { q: 'What is Zambia’s currency called?', a: 'Kwacha', wrong: ['Rand', 'Shilling', 'Naira'], fact: 'One kwacha is made up of 100 ngwee.' },
  { q: 'On what date did Zambia become independent?', a: '24 October 1964', wrong: ['1 January 1960', '6 July 1964', '24 October 1974'], fact: 'Independence Day is celebrated every year on 24 October.' },
  { q: 'Victoria Falls is on which river?', a: 'Zambezi', wrong: ['Kafue', 'Luangwa', 'Nile'], fact: 'The Zambezi forms part of the border between Zambia and Zimbabwe.' },
  { q: 'What is the local name for Victoria Falls?', a: 'Mosi-oa-Tunya', wrong: ['Kalambo', 'Ngonye', 'Chishimba'], fact: 'Mosi-oa-Tunya means “the smoke that thunders”.' },
  { q: 'Who was Zambia’s first president?', a: 'Kenneth Kaunda', wrong: ['Frederick Chiluba', 'Levy Mwanawasa', 'Michael Sata'], fact: 'Dr Kenneth Kaunda led Zambia from 1964 to 1991.' },
  { q: 'The Copperbelt is famous for mining which metal?', a: 'Copper', wrong: ['Gold', 'Iron', 'Silver'], fact: 'Copper is Zambia’s biggest export.' },
  { q: 'Zambia has no coastline. A country like this is called…', a: 'Landlocked', wrong: ['An island', 'A peninsula', 'Coastal'], fact: 'Zambia shares borders with eight countries.' },
  { q: 'Which large man-made lake does Zambia share with Zimbabwe?', a: 'Lake Kariba', wrong: ['Lake Tanganyika', 'Lake Bangweulu', 'Lake Mweru'], fact: 'Lake Kariba was formed when the Kariba Dam was built on the Zambezi.' },
];

export default function ZambiaQuiz({ onDone }) {
  const [qs] = useState(() => shuffle(QUESTIONS).map((x) => ({ ...x, options: shuffle([x.a, ...x.wrong]) })));
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const [score, setScore] = useState(0);
  const q = qs[i];

  function choose(o) {
    if (pick) return;
    setPick(o);
    if (o === q.a) setScore((s) => s + 1);
  }
  function next() {
    if (i + 1 >= qs.length) return onDone(score, qs.length);
    setI(i + 1); setPick(null);
  }

  return (
    <div className="act-center">
      <div className="act-bar"><span>Question {i + 1} of {qs.length}</span><span>⭐ {score}</span></div>
      <p className="act-prompt">{q.q}</p>
      <div className="quiz-options">
        {q.options.map((o) => (
          <button key={o} className={`quiz-opt ${pick && o === q.a ? 'right' : ''} ${pick === o && o !== q.a ? 'wrong' : ''}`} onClick={() => choose(o)} disabled={!!pick}>{o}</button>
        ))}
      </div>
      {pick && <p className={`feedback ${pick === q.a ? 'good' : 'bad'}`}>{pick === q.a ? 'Correct! ' : `The answer is ${q.a}. `}{q.fact}</p>}
      {pick && <button className="btn btn-sun btn-lg" onClick={next}>{i + 1 >= qs.length ? 'See my stars' : 'Next question →'}</button>}
    </div>
  );
}
