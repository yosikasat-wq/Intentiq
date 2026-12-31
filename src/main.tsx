import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import "./style.css";
import { Account, call, signedIn } from "./account";
import example from "./example.json";

const PATTERNS: [string, RegExp][] = [
  ["KEY", /\b(sk|gsk|ghp|AKIA)[-_A-Za-z0-9]{12,}/g],
  ["PASSWORD", /(?<=(password|passwd|pwd)(\s+is\s+|\s*[:=]\s*))[^\s\[]\S*/gi],
  ["UPI", /\b[\w.-]+@(ok\w+|upi|ybl|paytm|ibl|axl)\b/g],
  ["AADHAAR", /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g],
  ["PAN", /\b[A-Z]{5}\d{4}[A-Z]\b/g],
  ["EMAIL", /[\w.+-]+@[\w-]+\.[\w.]+/g],
  ["PHONE", /(\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g],
];
const redact = (t: string) => PATTERNS.reduce((s, [k, r]) => s.replace(r, `[${k}]`), t);
const api = async (url: string, method: string, body?: object) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(150000), method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail?.toString() || "Request failed. Try again.");
  return r;
};

type Item = { key: string; text: string; tag?: string; spans?: number[][]; deliverable?: boolean };
const KEEP = "intentiq-work";
const kept: any = (() => { try { return JSON.parse(sessionStorage.getItem(KEEP) || "{}"); } catch { return {}; } })();
type Doc = Record<string, Item[]>;
const MENU: [string, string[]][] = [
  ["Start", ["Request", "Overview", "Evidence"]],
  ["Findings", ["Confirmed", "Unclear", "Missing"]],
  ["Plan", ["Deliverables", "Questions", "Definition of done", "Two builds"]],
  ["Finish", ["Export"]],
  ["Account", ["Profile"]],
];
const SECTIONS = ["Confirmed", "Unclear", "Missing", "Deliverables", "Questions", "Definition of done", "Build A", "Build B", "Effort differences"];
const SUGGESTED = ["Definition of done", "Two builds"];

function toDoc(d: any): Doc {
  const item = (text: string, more: Partial<Item> = {}): Item => ({ key: crypto.randomUUID(), text, ...more });
  const all = [...d.stated.map((i: any) => ({ ...i, spans: [i.span] })), ...d.unclear];
  const pick = (label: string) => all.filter(i => i.label === label).map(i => item(i.claim, { spans: i.spans, tag: i.type, deliverable: i.deliverable }));
  const e = d.extra || {};
  return {
    Confirmed: pick("Confirmed"), Unclear: pick("Unclear"),
    Missing: d.missing.map((m: any) => item(m.claim, { tag: m.priority })),
    Deliverables: all.filter(i => i.deliverable && i.label === "Confirmed").map(i => item(i.claim)),
    Questions: (e.questions || []).map((q: any, n: number) => item(q.q, { tag: n < 5 ? `Ask first · ${q.priority}` : q.priority })),
    "Definition of done": (e.checks || []).map((c: any) => item(`${c.deliverable}: ${c.check}`)),
    "Build A": e.builds ? [item(e.builds.a)] : [],
    "Build B": e.builds ? [item(e.builds.b)] : [],
    "Effort differences": (e.builds?.differences || []).map((x: string) => item(x)),
  };
}

async function editablePdf(doc: Doc, status: string, data: any) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const form = pdf.getForm();
  const hex = (h: string) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4), 16) / 255);
  const navy = hex("142B4A"), blue = hex("2563EB"), ink = hex("1F2937"), grey = hex("64748B"), pale = hex("F3F6FA"), white = rgb(1, 1, 1);
  const L = 50, W = 495;
  let lost = false, n = 0, y = 0, page!: ReturnType<typeof pdf.addPage>;
  const safe = (s: string) => s.replace(/\r/g, "").replace(/\t/g, " ").replace(/[^\x20-\x7e\n\u00a0-\u00ff]/g, () => { lost = true; return "?"; });
  const wrap = (s: string, w: number, size: number, f = font) => safe(s).split("\n").flatMap(para => {
    const lines = [""];
    for (const word of para.split(" ")) {
      for (const ch of (lines[lines.length - 1] ? " " : "") + word) {
        if (f.widthOfTextAtSize(lines[lines.length - 1] + ch, size) > w) {
          const last = lines[lines.length - 1], cut = last.lastIndexOf(" ");
          if (cut > 0) { lines[lines.length - 1] = last.slice(0, cut); lines.push(last.slice(cut + 1) + ch); }
          else lines.push(ch);
        } else lines[lines.length - 1] += ch;
      }
    }
    return lines;
  });
  const write = (s: string, x: number, at: number, size = 10, f = font, color = ink) => page.drawText(safe(s), { x, y: at, size, font: f, color });
  const newPage = () => {
    page = pdf.addPage([595, 842]); y = 780;
    write("INTENTIQ  |  PROJECT REQUIREMENT INTELLIGENCE", 310, 808, 8, bold, blue);
    write(`CONFIDENTIAL - IntentIQ - ${status}`, 225, 28, 8, font, grey);
  };
  const room = (h: number) => { if (y - h < 50) newPage(); };
  const para = (s: string, size = 10, color = ink, f = font) => {
    for (const line of wrap(s, W, size, f)) { room(size + 5); y -= size + 5; write(line, L, y, size, f, color); }
    y -= 8;
  };
  const heading = (s: string, sub = false) => {
    room(110); y -= sub ? 6 : 16;
    para(s, sub ? 12 : 16, sub ? blue : navy, bold);
  };
  const note = (title: string, body: string, fill = "FEF3C7") => {
    const lines = wrap(`${title}: ${body}`, W - 20, 9.5);
    const h = lines.length * 13 + 14;
    room(h + 8);
    page.drawRectangle({ x: L, y: y - h, width: W, height: h, color: hex(fill), borderColor: navy, borderWidth: 0.6 });
    lines.forEach((line, i) => write(line, L + 10, y - 17 - i * 13, 9.5));
    y -= h + 14;
  };
  const table = (heads: string[], ratios: number[], rows: string[][]) => {
    if (!rows.length) return para("No items recorded in this analysis.", 10, grey);
    const widths = ratios.map(r => r * W);
    const header = () => {
      page.drawRectangle({ x: L, y: y - 20, width: W, height: 20, color: navy });
      let x = L;
      heads.forEach((h, i) => { write(h.toUpperCase(), x + 5, y - 13, 8.5, bold, white); x += widths[i]; });
      y -= 20;
    };
    room(60); header();
    rows.forEach((row, r) => {
      const h = Math.min(Math.max(...row.map((c, i) => wrap(c, widths[i] - 10, 9).length)) * 13 + 8, 680);
      if (y - h < 50) { newPage(); header(); }
      let x = L;
      row.forEach((cell, i) => {
        const f = form.createTextField(`field${n++}`);
        f.enableMultiline(); f.setText(safe(cell));
        f.addToPage(page, { x, y: y - h, width: widths[i], height: h, font, textColor: ink, backgroundColor: r % 2 ? pale : white, borderColor: hex("CBD5E1"), borderWidth: 0.5 });
        f.setFontSize(9);
        x += widths[i];
      });
      y -= h;
    });
    y -= 14;
  };
  const id = (p: string, i: number) => `${p}-${String(i + 1).padStart(3, "0")}`;
  const source = (it: Item) => (it.spans || []).map(([s, e]) => `"${data.text.slice(s, e)}"`).join("; ");
  const join = (items: Item[]) => items.map(i => i.text).join("; ") || "None recorded";
  const essential: any[] = data.extra?.essential || [];
  const settled = essential.filter(x => x.settled).length;
  const critical = doc.Questions.filter(i => i.tag?.includes("Critical")).length;
  const approvedNow = status === "Approved";

  newPage();
  y = 710; write("INTENTIQ", L, y, 14, bold, blue);
  y -= 40; write("Project Requirement", L, y, 28, bold, navy);
  y -= 34; write("Intelligence Report", L, y, 28, bold, navy);
  y -= 16; page.drawLine({ start: { x: L, y }, end: { x: L + W, y }, thickness: 1.5, color: blue });
  y -= 6; para("A structured analysis of client requirements, evidence, gaps and project readiness", 11, grey);
  y -= 20;
  const today = new Date();
  table(["Report details", "Value"], [0.4, 0.6], [
    ["Report ID", `INT-${today.getFullYear()}-${String(today.getTime()).slice(-4)}`],
    ["Project", data.text.slice(0, 80)],
    ["Generated on", today.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })],
    ["Input language", data.language || ""],
    ["Analysis status", data.extra?.essential ? "Completed" : "Partial - some sections unavailable"],
    ["Approval status", approvedNow ? "Approved" : "Draft - client approval pending"],
  ]);
  note("IMPORTANT", "This report is AI-assisted. Verify every finding with the client before relying on it.");

  newPage();
  heading("1. Executive Summary");
  table(["Summary area", "Finding"], [0.3, 0.7], [
    ["Confirmed capabilities", join(doc.Confirmed)],
    ["Key uncertainties", join(doc.Unclear)],
    ["Main delivery risk", `${doc.Missing.length} decision(s) missing from the request.`],
    ["Recommended next step", "Resolve critical questions before confirming the implementation scope."],
  ]);
  heading("2. Requirement Classification");
  para("Requirements are separated by the strength of the evidence in the client message.");
  heading("2.1 Confirmed requirements", true);
  table(["ID", "Requirement", "Evidence"], [0.14, 0.4, 0.46], doc.Confirmed.map((i, k) => [id("REQ", k), i.text, source(i)]));
  heading("2.2 Unclear requirements", true);
  table(["ID", "Topic", "Why unclear"], [0.14, 0.56, 0.3], doc.Unclear.map((i, k) => [id("UNC", k), i.text, i.tag || ""]));
  heading("2.3 Missing requirements", true);
  table(["ID", "Missing detail", "Priority"], [0.14, 0.68, 0.18], doc.Missing.map((i, k) => [id("GAP", k), i.text, i.tag || ""]));
  note("CLASSIFICATION RULE", "A missing item is not a confirmed feature. Suggestions stay separate from client-stated requirements.");

  heading("3. Evidence and Traceability");
  table(["Req ID", "Source quote", "Source location", "Check"], [0.14, 0.46, 0.2, 0.2], doc.Confirmed.flatMap((i, k) => i.spans?.length
    ? [[id("REQ", k), source(i), i.spans.map(([s, e]) => `Characters ${s}-${e}`).join(", "), "Evidence Gate: Pass"]] : []));
  heading("4. Ambiguity and Conflict Analysis");
  table(["ID", "Issue", "Type", "Source wording"], [0.14, 0.34, 0.14, 0.38], doc.Unclear.map((i, k) => [id("AMB", k), i.text, i.tag || "", source(i)]));
  heading("5. Gap and Scope Risk Analysis");
  table(["Gap", "Detail required", "Priority"], [0.14, 0.68, 0.18], doc.Missing.map((i, k) => [id("GAP", k), i.text, i.tag || ""]));
  note("SCOPE CONTROL", "A dependency or AI recommendation must not silently add a feature to the confirmed scope.");

  heading("6. Priority-Based Clarification Questions");
  table(["ID", "Priority", "Question", "Client response"], [0.12, 0.18, 0.4, 0.3], doc.Questions.map((i, k) => [id("Q", k), i.tag || "", i.text, ""]));
  heading("7. Deliverables and Acceptance Criteria");
  table(["ID", "Deliverable", "Status"], [0.14, 0.64, 0.22], doc.Deliverables.map((i, k) => [id("DEL", k), i.text, "To be confirmed"]));
  heading("Draft acceptance checks", true);
  table(["ID", "Acceptance check"], [0.14, 0.86], doc["Definition of done"].map((i, k) => [id("AC", k), i.text]));
  note("ACCEPTANCE NOTE", "These are draft checks. The client must confirm them before they become acceptance criteria.");

  heading("8. Two Builds Comparison");
  para("Two contrasting interpretations. Neither build is approved scope.");
  table(["Build A", "Build B"], [0.5, 0.5], doc["Build A"].length || doc["Build B"].length ? [[join(doc["Build A"]), join(doc["Build B"])]] : []);
  table(["Effort differences"], [1], doc["Effort differences"].map(i => [i.text]));
  note("APPROVAL REQUIRED", "Possible extensions are not client requirements unless the client explicitly approves them.");
  heading("9. Project Readiness Indicator");
  table(["Readiness measure", "Value"], [0.6, 0.4], [
    ["Essential decisions settled", essential.length ? `${settled} of ${essential.length}` : "Not available"],
    ["Open essential decisions", essential.length ? `${essential.length - settled} of ${essential.length}` : "Not available"],
    ["Critical questions", String(critical)],
    ["Acceptance criteria", approvedNow ? "Approved with brief" : "Draft"],
  ]);
  heading("10. Recommendations and Client Approval");
  para("Answer critical questions, confirm missing decisions, review deliverables and acceptance checks, then select a build.");
  heading("Client approval record", true);
  table(["Approval field", "Value"], [0.4, 0.6], ["Approved project scope", "Selected build", "Approved by", "Role / organization", "Signature", "Date"].map(k => [k, ""]));
  note("AI-GENERATED CONTENT", "Proposed interpretations and alternative builds are suggestions that require client approval.", "EAF1FA");

  form.updateFieldAppearances(font);
  return { bytes: await pdf.save(), lost };
}

const save = (data: BlobPart, type: string, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
};

function App() {
  const [view, setView] = useState<string>(kept.view || "Request");
  const [text, setText] = useState<string>(kept.data?.text || "");
  const [review, setReview] = useState<any>(null);
  const [data, setData] = useState<any>(kept.data || null);
  const [doc, setDoc] = useState<Doc | null>(kept.doc || null);
  const [approved, setApproved] = useState<boolean>(!!kept.approved);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try { if (data) sessionStorage.setItem(KEEP, JSON.stringify({ view, data, doc, approved })); } catch { /* storage blocked */ }
  }, [view, data, doc, approved]);
  const [mark, setMark] = useState<number[][]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(() => window.innerWidth > 720);
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!busy) return;
    setSecs(0);
    const t = setInterval(() => setSecs(n => n + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);
  const run = async (f: () => Promise<void>) => {
    setBusy(true); setMsg("");
    try { await f(); } catch (e: any) { setMsg(e.name === "TimeoutError" ? "No response after 150 seconds. Check the backend terminal, then try again." : e.message); }
    setBusy(false);
  };
  const check = () => run(async () => {
    const clean = redact(text); setText(clean);
    setReview(await (await api("/api/privacy", "POST", { text: clean })).json());
  });
  const analyse = () => run(async () => {
    setFailed(false);
    const d = await (await api("/api/analyse", "POST", { text }).catch(e => { setFailed(true); throw e; })).json();
    show(d);
  });
  const show = (d: any) => {
    setData(d); setText(d.text); setDoc(toDoc(d)); setApproved(false); setMark([]); setView("Overview");
  };
  const change = (name: string, items: Item[]) => { setDoc(d => ({ ...d!, [name]: items })); setApproved(false); };
  const move = (from: string, it: Item) => {
    const to = from === "Confirmed" ? "Unclear" : "Confirmed";
    setDoc(d => ({ ...d!, [from]: d![from].filter(x => x.key !== it.key), [to]: [...d![to], it],
      Deliverables: to === "Unclear" ? d!.Deliverables.filter(x => x.text !== it.text)
        : it.deliverable ? [...d!.Deliverables, { key: crypto.randomUUID(), text: it.text }] : d!.Deliverables }));
    setApproved(false);
  };
  const plain = () => `# IntentIQ brief (${approved ? "Approved" : "Draft"})\n\n` + SECTIONS.filter(s => doc![s].length)
    .map(s => `## ${s}\n` + doc![s].map(i => `- ${i.tag ? `[${i.tag}] ` : ""}${i.text}`).join("\n")).join("\n\n");

  const list = (name: string) => <div key={name}>
    {name !== view && <h3>{name}</h3>}
    {!doc![name].length && <p className="muted">Nothing here yet.</p>}
    {doc![name].map(it => <article key={it.key}>
      {it.tag && <span className="tag">{it.tag}</span>}
      <textarea aria-label={name} rows={2} value={it.text}
        onChange={e => change(name, doc![name].map(x => x.key === it.key ? { ...x, text: e.target.value } : x))} />
      <div className="actions">
        {it.spans && <button onClick={() => { setMark(it.spans!); setView("Evidence"); }}>Show evidence</button>}
        {(name === "Confirmed" || name === "Unclear") && <button onClick={() => move(name, it)}>Move to {name === "Confirmed" ? "Unclear" : "Confirmed"}</button>}
        {name === "Questions" && <button onClick={() => run(async () => { await navigator.clipboard.writeText(it.text); setMsg("Question copied"); })}>Copy</button>}
        <button onClick={() => change(name, doc![name].filter(x => x.key !== it.key))}>Remove</button>
      </div>
    </article>)}
    <button className="ghost" onClick={() => change(name, [...doc![name], { key: crypto.randomUUID(), text: "" }])}>Add item</button>
  </div>;

  const highlighted = () => {
    let at = 0; const out: any[] = [];
    [...mark].sort((a, b) => a[0] - b[0]).forEach(([s, e]) => {
      if (s < at) return;
      out.push(data.text.slice(at, s), <mark key={s}>{data.text.slice(s, e)}</mark>); at = e;
    });
    return [...out, data.text.slice(at)];
  };

  const page = () => {
    if (view === "Profile") return <Account />;
    if (view === "Request") return <>
      <section className="hero">
        <i className="signal" aria-hidden="true" />
        <h1>Vague request in.<span>Clear brief out.</span></h1>
        <p>Paste what your client sent. IntentIQ separates what they said from what is unclear or missing, and quotes the evidence.</p>
        <a className="cta" href="#request">Start a brief</a>
      </section>
      <textarea aria-label="Client request" id="request" className="big" maxLength={8000} placeholder="Paste the client request here" value={text}
        onChange={e => { setText(e.target.value); setReview(null); }} />
      <p className="muted">{text.length} / 8000</p>
      {!review ? <button className="primary" disabled={busy || !text.trim()} onClick={check}>Check for private data</button> : <>
        <p>{review.available ? "Review the text above before approving." : "Server check unavailable. Review the text yourself."}</p>
        {review.findings.map((f: any, n: number) => <p key={n}>{f.type}: {f.value} <button onClick={() => setText(t => t.split(f.value).join(`[${f.type}]`))}>Redact</button></p>)}
        <p className="muted">Approved text is sent to Groq for analysis.</p>
        <button className="primary" disabled={busy} onClick={analyse}>Approve and analyse</button>
        {failed && <button onClick={() => { show(example); setMsg("Saved example, not your request."); }}>View a saved example</button>}
      </>}
    
      <div className="marquee" aria-hidden="true">{["Confirmed", "Unclear", "Missing", "Evidence", "Deliverables", "Questions"].map(w => <span key={w}>{w}</span>)}</div>
      <div className="grid">{[["◎", "Quoted evidence", "Trace confirmed findings back to the client's own words."], ["?", "Gaps and questions", "See undecided points and what to ask the client first."], ["⇩", "Brief you can edit", "Change any item, then export to PDF or Markdown."]].map(([icon, title, body]) =>
        <article key={title}><b aria-hidden="true">{icon}</b><h3>{title}</h3><p>{body}</p></article>)}</div>
      <h3 className="title">How it works</h3>
      <ol className="terminal">
        <li>Paste the request, up to 8000 characters.</li>
        <li>Check for private data and redact anything sensitive.</li>
        <li>Approve. The text is analysed into a draft brief.</li>
        <li>Review, approve and export.</li>
      </ol>
      <div className="versus">
        <div><h3>Without a brief</h3><p>Assumptions become features, gaps surface late and scope keeps moving.</p></div>
        <div><h3>With IntentIQ</h3><p>Facts, doubts and open decisions sit apart, ready for the client to settle.</p></div>
      </div>
      <footer><i aria-hidden="true" />Drafts need client approval</footer>
    </>;
    if (view === "Overview") return <div className="tiles">{SECTIONS.slice(0, 6).map(name =>
      <button key={name} onClick={() => setView(name)}><strong>{doc![name].length}</strong>{name}</button>)}</div>;
    if (view === "Evidence") return <><p className="muted">{data.language}. Pick “Show evidence” on any finding to highlight its quote.</p><p className="source">{highlighted()}</p></>;
    if (view === "Two builds") return <><div className="split">{list("Build A")}{list("Build B")}</div>{list("Effort differences")}</>;
    if (view !== "Export") return <div className="cards">{list(view)}</div>;
    return <>
      <p>Status: <strong>{approved ? "Approved" : "Draft"}</strong>. Edit anything below, then export.</p>
      <div className="toolbar">
        <button className="primary" onClick={() => {
          setApproved(true);
          if (!signedIn()) return setMsg("Approved. Sign in under Profile before approving to keep a copy.");
          run(async () => {
            data.briefKey ||= crypto.randomUUID();
            await call(`/api/me/briefs/${data.briefKey}`, "PUT", { title: data.text.slice(0, 80), body: plain().replace("(Draft)", "(Approved)") });
            setMsg("Approved and saved to your profile");
          });
        }}>Approve brief</button>
        <button onClick={() => run(async () => {
          const { bytes, lost } = await editablePdf(doc!, approved ? "Approved" : "Draft", data);
          save(bytes as BlobPart, "application/pdf", "intentiq-brief.pdf");
          if (lost) setMsg("Some characters (such as Tamil) show as ? in the PDF. Use Markdown to keep them.");
        })}>Download editable PDF</button>
        <button onClick={() => save(plain(), "text/markdown", "intentiq-brief.md")}>Download Markdown</button>
        <button onClick={() => run(async () => { await navigator.clipboard.writeText(plain()); setMsg("Copied"); })}>Copy</button>
        <button onClick={() => run(async () => {
          const shareId = data.shareId || crypto.randomUUID();  // kept with the brief, so it survives a refresh
          setData({ ...data, shareId });
          await api(`/api/briefs/${shareId}`, "PUT", { body: plain() });
          setMsg(`Saved for 30 days: ${location.origin}/api/briefs/${shareId}/export`);
        })}>Save</button>
        <button onClick={() => run(async () => {
          if (!data.shareId) return setMsg("This brief has no saved link to delete.");
          await api(`/api/briefs/${data.shareId}`, "DELETE");
          setData({ ...data, shareId: undefined }); setMsg("Deleted");
        })}>Delete saved</button>
      </div>
      {SECTIONS.map(list)}
    </>;
  };

  const settled = data?.extra?.essential || [];
  return <div className={open ? "app" : "app closed"}>
    <button className="toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "✕ Close menu" : "☰ Menu"}</button>
    <nav aria-label="Main" hidden={!open}>
      <h1>IntentIQ</h1>
      {MENU.map(([group, items]) => <div key={group}>
        <h4>{group}</h4>
        {items.map(v => <button key={v} disabled={v !== "Request" && v !== "Profile" && !doc} aria-current={view === v ? "page" : undefined}
          onClick={() => { setView(v); if (window.innerWidth <= 720) setOpen(false); }}>
          <span>{v}</span>{doc?.[v] && <em>{doc[v].length}</em>}
        </button>)}
      </div>)}
      {data && <p className="muted">{settled.filter((x: any) => x.settled).length} of {settled.length} essential decisions settled</p>}
    </nav>
    <main>
      {view !== "Request" && <h2>{view}</h2>}
      {data?.saved && view !== "Profile" && <p className="status">Saved example, not your request.</p>}
      {SUGGESTED.includes(view) && <p className="muted">Suggestion, needs client approval.</p>}
      {(busy || msg) && <p role="status" className="status">{busy ? `Working… ${secs}s. A full analysis makes five AI calls.` : msg}</p>}
      {page()}
    </main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<App />);
