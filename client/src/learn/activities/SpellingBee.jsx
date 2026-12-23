import { useEffect, useMemo, useState } from 'react';
import { shuffle } from '../progress.js';

const LEVELS = {
  easy: ['school', 'friend', 'water', 'happy', 'teacher', 'garden', 'little', 'mother', 'river', 'pencil', 'yellow', 'market'],
  medium: ['because', 'animal', 'beautiful', 'different', 'country', 'important', 'question', 'favourite', 'library', 'weather', 'remember', 'thought'],
  hard: ['necessary', 'environment', 'government', 'knowledge', 'temperature', 'neighbour', 'separate', 'experiment', 'definitely', 'restaurant', 'February', 'vegetable'],
};
const ROUNDS = 8;

function say(word) {
  if (!('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = 'en-GB';
  u.rate = 0.8;
  window.speechSynthesis.speak(u);
  return true;
}

export default function SpellingBee({ onDone }) {
  const [level, setLevel] = useState(null);
  const words = useMemo(() => (level ? shuffle(LEVELS[level]).slice(0, ROUNDS) : []), [level]);
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState('');
  const [score, setScore] = useState(0);
  const [result, setResult] = useState(null);
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    if (!words.length) return undefined;
    const id = setTimeout(() => say(words[i]), 200);
    return () => clearTimeout(id);
  }, [words, i]);
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  if (!level) {
    return (
      <div className="act-center">
        <p className="act-prompt">Pick your level</p>
        <div className="choice-row">
          <button className="btn btn-outline" onClick={() => setLevel('easy')}>🐣 Easy</button>
          <button className="btn btn-outline" onClick={() => setLevel('medium')}>🐝 Medium</button>
          <button className="btn btn-outline" onClick={() => setLevel('hard')}>🦁 Hard</button>
        </div>
        {!canSpeak && <p className="muted small">This browser can't speak words, so you'll see a hint instead.</p>}
      </div>
    );
  }
  const word = words[i];
  const masked = word[0] + word.slice(1, -1).replace(/./g, '_') + word.slice(-1);

  function check(e) {
    e.preventDefault();
    if (!typed.trim()) return;
    const right = typed.trim().toLowerCase() === word.toLowerCase();
    setResult(right ? 'right' : 'wrong');
    if (right) setScore((s) => s + 1);
  }
  function next() {
    if (i + 1 >= words.length) return onDone(score, words.length);
    setI(i + 1); setTyped(''); setResult(null); setPeek(false);
  }

  return (
    <div className="act-center">
      <div className="act-bar"><span>Word {i + 1} of {words.length}</span><span>⭐ {score}</span></div>
      <button className="btn btn-sun btn-lg" type="button" onClick={() => say(word)}>🔊 Hear the word</button>
      {(!canSpeak || peek) && <p className="hint-word" aria-label="Hint">{masked} ({word.length} letters)</p>}
      {canSpeak && !peek && <button className="btn btn-ghost btn-sm" type="button" onClick={() => setPeek(true)}>Show a hint</button>}
      <form onSubmit={check} className="act-center">
        <input className="answer-box wide" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!!result}
          autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Type the word" autoFocus />
        {!result && <button className="btn btn-primary btn-lg">Check</button>}
      </form>
      {result === 'right' && <p className="feedback good">Perfect spelling! 🐝</p>}
      {result === 'wrong' && <p className="feedback bad">It's spelt <b>{word}</b>. Look, say, cover, write, check!</p>}
      {result && <button className="btn btn-sun btn-lg" onClick={next}>{i + 1 >= words.length ? 'See my stars' : 'Next word →'}</button>}
    </div>
  );
}
