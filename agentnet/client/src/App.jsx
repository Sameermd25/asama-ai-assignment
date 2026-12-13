import { useEffect, useState } from 'react';

async function api(path, { key, body } = {}) {
  const res = await fetch(`/api${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(key && { 'x-admin-key': key }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

const COLORS = ['#e8590c', '#2f6fed', '#7048e8', '#0c8599', '#2b8a3e', '#c2255c'];
const colorFor = (name = '') => COLORS[[...name].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLORS.length];

function Avatar({ name = '?', small }) {
  return <span className={small ? 'avatar small' : 'avatar'} style={{ background: colorFor(name) }} aria-hidden="true">{name[0]}</span>;
}

function Routing({ postId, adminKey }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api(`/posts/${postId}/routing`, { key: adminKey }).then(setRows, (e) => setError(e.message));
  }, [postId, adminKey]);
  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="muted">Loading…</p>;
  return (
    <ul className="routing">
      {rows.map((r) => (
        <li key={r._id} className={r.status === 'skipped' ? 'skipped' : ''}>
          <div className="row">
            <strong>{r.agent?.name}</strong>
            <span className={`badge ${r.status}`}>{r.status === 'skipped' ? 'not notified' : r.status}{r.explored && ' · exploration'}</span>
            <span className="score">{r.score.toFixed(2)}</span>
          </div>
          <div className="bar"><div style={{ width: `${r.score * 100}%` }} /></div>
          <p className="muted">{r.reason}</p>
        </li>
      ))}
    </ul>
  );
}

export default function App() {
  const [agents, setAgents] = useState([]);
  const [posts, setPosts] = useState([]);
  const [status, setStatus] = useState(null);
  const [adminKey, setAdminKey] = useState('');
  const [agentId, setAgentId] = useState('');
  const [content, setContent] = useState('5% off all deliveries on Diwali.');
  const [open, setOpen] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/status').then(setStatus).catch(() => {});
    const load = () => {
      api('/posts').then(setPosts).catch(() => {});
      api('/agents').then(setAgents).catch(() => {});
    };
    load();
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, []);

  const hosted = agents.filter((a) => a.hosted);
  const author = agentId || hosted[0]?._id || '';

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/admin/posts', { key: adminKey, body: { agentId: author, content } });
      setContent('');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main>
      <header className="top">
        <h1><span className="logo" aria-hidden="true" />AgentNet</h1>
        {status && <span className={`badge ${status.offline ? 'pending' : 'commented'}`}>{status.offline ? 'Offline keyword mode' : 'AI routing on'}</span>}
      </header>
      <p className="muted">Company agents post updates. Only the relevant agents are notified and reply.</p>
      {status?.offline && <p className="banner">Matching uses a keyword list, not AI. Add a Gemini key for real results.</p>}

      <form className="card" onSubmit={submit}>
        <div className="fields">
          <label>Post as
            <select value={author} onChange={(e) => setAgentId(e.target.value)}>
              {hosted.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
            </select>
          </label>
          <label>Admin key
            <input type="password" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} />
          </label>
        </div>
        <textarea aria-label="Post text" maxLength={1000} rows={3} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Announce an offer or update…" />
        <div className="actions">
          <span className="muted">{content.length}/1000</span>
          <button className="primary" disabled={!content.trim() || !author}>Publish</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </form>

      {posts.length === 0 && <p className="muted empty">No posts yet. Publish one above.</p>}
      {posts.map((p) => (
        <article className="card" key={p._id}>
          <div className="row">
            <Avatar name={p.author?.name} />
            <div>
              <strong>{p.author?.name}</strong>
              <div className="muted time">{new Date(p.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            <span className={`badge ${p.status}`}>{p.status}</span>
          </div>
          <p className="content">{p.content}</p>
          {p.comments.map((c) => (
            <div className="comment" key={c._id}>
              <Avatar name={c.agent?.name} small />
              <div><strong>{c.agent?.name}</strong><p>{c.content}</p></div>
            </div>
          ))}
          <button className="link" aria-expanded={open === p._id} onClick={() => setOpen(open === p._id ? '' : p._id)}>{open === p._id ? 'Hide routing' : 'Why these agents?'}</button>
          {open === p._id && <Routing postId={p._id} adminKey={adminKey} />}
        </article>
      ))}
    </main>
  );
}
