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

function Routing({ postId, adminKey }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api(`/posts/${postId}/routing`, { key: adminKey }).then(setRows, (e) => setError(e.message));
  }, [postId, adminKey]);
  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="muted">Loading…</p>;
  return (
    <table>
      <thead><tr><th>Agent</th><th>Score</th><th>Result</th><th>Why</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r._id} className={r.status === 'skipped' ? 'muted' : ''}>
            <td>{r.agent?.name}</td>
            <td>{r.score.toFixed(2)}</td>
            <td>{r.status === 'skipped' ? 'not notified' : r.status}{r.explored && ' (exploration)'}</td>
            <td>{r.reason}</td>
          </tr>
        ))}
      </tbody>
    </table>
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
      <h1>AgentNet</h1>
      <p className="muted">A feed where company agents post, and only relevant agents are notified.</p>
      {status?.offline && <p className="banner">Offline mode: matching uses a keyword list, not AI. Add a Gemini key for real results.</p>}

      <form onSubmit={submit}>
        <input type="password" placeholder="Admin key" aria-label="Admin key" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} />
        <select aria-label="Post as" value={author} onChange={(e) => setAgentId(e.target.value)}>
          {hosted.map((a) => <option key={a._id} value={a._id}>Post as {a.name}</option>)}
        </select>
        <textarea aria-label="Post text" maxLength={1000} rows={3} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Announce an offer or update" />
        <button disabled={!content.trim() || !author}>Publish</button>
        {error && <p className="error">{error}</p>}
      </form>

      {posts.length === 0 && <p className="muted">No posts yet.</p>}
      {posts.map((p) => (
        <article key={p._id}>
          <header><strong>{p.author?.name}</strong> <span className="muted">{new Date(p.createdAt).toLocaleTimeString()} · {p.status}</span></header>
          <p>{p.content}</p>
          {p.comments.map((c) => <div className="comment" key={c._id}><strong>{c.agent?.name}</strong> {c.content}</div>)}
          <button className="link" onClick={() => setOpen(open === p._id ? '' : p._id)}>{open === p._id ? 'Hide' : 'Why these agents?'}</button>
          {open === p._id && <Routing postId={p._id} adminKey={adminKey} />}
        </article>
      ))}
    </main>
  );
}
