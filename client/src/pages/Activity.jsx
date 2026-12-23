import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ACTIVITIES, activitiesFor, subjectBySlug } from '../learn/data.js';
import { saveResult } from '../learn/progress.js';
import { Stars } from './Learn.jsx';
import TimesTables from '../learn/activities/TimesTables.jsx';
import FractionPizza from '../learn/activities/FractionPizza.jsx';
import SpellingBee from '../learn/activities/SpellingBee.jsx';
import WordScramble from '../learn/activities/WordScramble.jsx';
import SortIt from '../learn/activities/SortIt.jsx';
import ZambiaQuiz from '../learn/activities/ZambiaQuiz.jsx';

const GAMES = {
  'times-tables': TimesTables, 'fraction-pizza': FractionPizza, 'spelling-bee': SpellingBee,
  'word-scramble': WordScramble, 'sort-it': SortIt, 'zambia-quiz': ZambiaQuiz,
};
const CHEERS = ['Keep practising, you’re getting there!', 'Good work! Can you get 3 stars?', 'Superstar! Brilliant work!'];

export default function ActivityRoute() {
  const { activity } = useParams();
  return <Activity key={activity} />;
}

function Activity() {
  const { subject, activity } = useParams();
  const a = ACTIVITIES.find((x) => x.id === activity && x.subject === subject);
  const [run, setRun] = useState(0);
  const [result, setResult] = useState(null);
  const onDone = useCallback((score, max) => setResult({ score, max, ...saveResult(activity, score, max) }), [activity]);

  if (!a) return <div className="page container"><h1>Game not found</h1><Link to="/learn">Back to the Learning Lab</Link></div>;
  const s = subjectBySlug(a.subject);
  const Game = GAMES[a.id];
  const others = activitiesFor(a.subject).filter((x) => x.id !== a.id);

  return (
    <div className="page container narrow-wide">
      <p className="crumbs"><Link to="/learn">Learning Lab</Link> / <Link to={`/learn/${s.slug}`}>{s.name}</Link> / {a.title}</p>
      <div className={`act-stage tone-${s.tone}`}>
        <h1><span aria-hidden>{a.emoji}</span> {a.title}</h1>
        {!result ? (
          <Game key={run} onDone={onDone} />
        ) : (
          <div className="act-center result">
            <Stars n={result.stars} />
            <p className="big-sum">{result.score} / {result.max}</p>
            <p className="act-prompt">{CHEERS[result.stars - 1]}{result.newBest && result.score > 0 ? ' New best score! 🏆' : ''}</p>
            <div className="choice-row">
              <button className="btn btn-primary btn-lg" onClick={() => { setResult(null); setRun(run + 1); }}>Play again</button>
              {others[0] && <Link className="btn btn-outline btn-lg" to={`/learn/${s.slug}/${others[0].id}`}>Try {others[0].title}</Link>}
            </div>
            <p className="small"><Link to={`/learn/${s.slug}`}>Find a live {s.name} class with a teacher →</Link></p>
          </div>
        )}
      </div>
    </div>
  );
}
