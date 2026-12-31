import { useEffect, useState, type FormEvent } from "react";

const KEY = "intentiq-token";
let token = "";
try { token = localStorage.getItem(KEY) || ""; } catch { /* storage blocked */ }
const setToken = (t: string) => { token = t; try { localStorage.setItem(KEY, t); } catch { /* memory only */ } };
export const signedIn = () => !!token;

export async function call(url: string, method = "GET", body?: object) {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (r.status === 401) setToken("");
  if (!r.ok) throw new Error(typeof out.detail === "string" ? out.detail : "Check your details and try again.");
  return out;
}

export function Account() {
  const [user, setUser] = useState<any>(null);
  const [joining, setJoining] = useState(false);
  const [msg, setMsg] = useState("");
  const [resetting, setResetting] = useState(false);
  const [code, setCode] = useState("");
  const load = () => call("/api/me").then(setUser);
  const attempt = (f: () => Promise<unknown>) => { setMsg(""); f().catch(e => { setMsg(e.message); if (!token) setUser(null); }); };
  useEffect(() => { if (token) attempt(load); }, []);
  const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)); };
  const field = (name: string, label: string, value = "", type = "text") =>
    <label>{label}<input name={name} type={type} defaultValue={value} required={name !== "skills"} minLength={type === "password" ? 8 : undefined} /></label>;
  const role = (value = "Freelancer") => <label>Role<select name="role" defaultValue={value}><option>Freelancer</option><option>Developer</option></select></label>;
  const download = (b: any) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([b.body], { type: "text/markdown" })); a.download = "approved-brief.md"; a.click();
  };
  const note = msg && <p role="alert" className="tag">{msg}</p>;

  const shown = code && <p role="alert" className="status">Recovery code (save it now, it is shown once): <strong>{code}</strong></p>;

  if (!user && resetting) return <form className="account" onSubmit={e => { const v = values(e); attempt(async () => {
    const out = await call("/api/auth/reset", "POST", v); setToken(out.token); setCode(out.recovery); setResetting(false); await load();
  }); }}>
    <h3>Reset password</h3>
    {field("email", "Email", "", "email")}{field("code", "Recovery code")}{field("password", "New password", "", "password")}
    {note}
    <button className="primary">Reset password</button>
    <button type="button" onClick={() => setResetting(false)}>Back</button>
  </form>;

  if (!user) return <form className="account" key={String(joining)} onSubmit={e => { const v = values(e); attempt(async () => {
    const out = await call(`/api/auth/${joining ? "register" : "login"}`, "POST", v); setToken(out.token); setCode(out.recovery || ""); await load();
  }); }}>
    <h3>{joining ? "Create your account" : "Sign in"}</h3>
    {joining && <>{field("name", "Name")}{role()}{field("skills", "Skills")}</>}
    {field("email", "Email", "", "email")}
    {field("password", "Password (8 characters or more)", "", "password")}
    {note}
    <button className="primary">{joining ? "Create account" : "Sign in"}</button>
    <button type="button" onClick={() => { setJoining(!joining); setMsg(""); }}>{joining ? "I already have an account" : "Create an account"}</button>
    <button type="button" onClick={() => { setResetting(true); setMsg(""); }}>Forgot password</button>
  </form>;

  return <>
    {shown}
    <form className="account" onSubmit={e => { const v = values(e); attempt(async () => { await call("/api/me", "PUT", v); await load(); setMsg("Profile saved"); }); }}>
      <h3>{user.name}</h3>
      <p className="muted">{user.email}, member since {new Date(user.created * 1000).toLocaleDateString()}</p>
      {field("name", "Name", user.name)}{role(user.role)}{field("skills", "Skills", user.skills)}
      {note}
      <button className="primary">Save profile</button>
      <button type="button" onClick={() => attempt(async () => { await call("/api/auth/logout", "POST"); setToken(""); setUser(null); setCode(""); })}>Sign out</button>
      <button type="button" onClick={() => attempt(async () => setCode((await call("/api/me/recovery", "POST")).recovery))}>New recovery code</button>
    </form>
    <form className="account" onSubmit={e => { const v = values(e); attempt(async () => { await call("/api/me/delete", "POST", v); setToken(""); setUser(null); setCode(""); }); }}>
      <h3>Delete account</h3>
      {field("password", "Confirm with your password", "", "password")}
      <button>Delete my account and briefs</button>
    </form>
    <h3 className="title">Approved briefs ({user.briefs.length})</h3>
    {!user.briefs.length && <p className="muted">Approve a brief while signed in and it appears here.</p>}
    {user.briefs.map((b: any) => <article key={b.id}>
      <details><summary>{b.title}</summary><p className="body">{b.body}</p></details>
      {user.versions.filter((v: any) => v.brief_id === b.id).slice(1).map((v: any) => <details key={v.at}><summary>Earlier version, {new Date(v.at * 1000).toLocaleString()}</summary><p className="body">{v.body}</p></details>)}
      <p className="muted">Approved {new Date(b.approved_at * 1000).toLocaleString()}</p>
      <div className="actions">
        <button onClick={() => download(b)}>Download Markdown</button>
        <button onClick={() => attempt(async () => { await call(`/api/me/briefs/${b.id}`, "DELETE"); await load(); })}>Delete</button>
      </div>
    </article>)}
  </>;
}
