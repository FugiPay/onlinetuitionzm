import { useSearchParams } from 'react-router-dom';
import { useApi } from '../useApi.js';
import TutorialCard from '../components/TutorialCard.jsx';

export default function Tutorials() {
  const [params, setParams] = useSearchParams();
  const { data, loading, error } = useApi(`/tutorials?${params}`);
  const filters = useApi('/filters').data;

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    setParams(next);
  };

  return (
    <div className="page container">
      <h1>Find a tutorial</h1>
      <div className="filters">
        <input
          type="search"
          placeholder="Search e.g. fractions, reading…"
          defaultValue={params.get('q') || ''}
          onKeyDown={(e) => e.key === 'Enter' && set('q', e.currentTarget.value.trim())}
        />
        <select value={params.get('subject') || ''} onChange={(e) => set('subject', e.target.value)}>
          <option value="">All subjects</option>
          {filters?.subjects.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={params.get('gradeLevel') || ''} onChange={(e) => set('gradeLevel', e.target.value)}>
          <option value="">All grades</option>
          {filters?.gradeLevels.map((g) => <option key={g}>{g}</option>)}
        </select>
        <select value={params.get('sort') || ''} onChange={(e) => set('sort', e.target.value)} aria-label="Sort">
          <option value="">Newest</option>
          <option value="rating">Top rated</option>
        </select>
      </div>
      {loading && <p className="muted">Loading…</p>}
      {error && <p className="alert">{error.message}</p>}
      {data && !data.tutorials.length && <p className="empty">No tutorials match yet. Try another filter.</p>}
      <div className="grid-cards">{data?.tutorials.map((t) => <TutorialCard key={t._id} t={t} />)}</div>
    </div>
  );
}
