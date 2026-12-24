"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Item = { id: string; reference: string; fromOffice: string; toOffice: string; linkedType: string; linkedReference: string; summary: string; status: string; nextAction: string; owner: string | null; createdBy: string; updatedAt: string; actions: string[] };
type History = { action: string; status: string; note: string | null; at: string; actor: string };
type Data = { offices: string[]; summary: { toOffice: string; status: string; count: number }[]; items: Item[] };

const OFFICE_NAMES: Record<string, string> = { OPAA: "Personnel and Administrative Affairs", OTAA: "Training and Academic Affairs", ODPA: "Discipline and Accountability", COMMAND: "High Command" };
const RECORDS: Record<string, string> = { APPLICATION: "Application tracking code", PERSONNEL: "Personnel number", DISCIPLINE_CASE: "Discipline case number" };
const ACTIONS: Record<string, string> = { receive: "Receive", start: "Start work", complete: "Complete", return: "Return for correction", resubmit: "Resubmit", cancel: "Cancel handoff" };
const words = (value: string) => value.replaceAll("_", " ").toLowerCase();

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(Array.isArray(data.message) ? data.message.join(" ") : data.message ?? "Request failed.");
  return data as T;
}

const blank = { fromOffice: "", toOffice: "", linkedType: "APPLICATION", linkedReference: "", summary: "" };

export default function HandoffsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState(blank);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<Record<string, History[]>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => api<Data>("/handoffs").then(setData).catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load handoffs.")), []);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<string>) {
    setBusy(true); setError(""); setNotice("");
    try { setNotice(await action()); setHistory({}); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed."); }
    finally { setBusy(false); }
  }

  const offices = data?.offices ?? [];
  const from = form.fromOffice || offices[0] || "";
  const NOTE_REQUIRED = new Set(["complete", "return", "resubmit", "cancel"]);

  function changeFrom(nextFrom: string) {
    setForm((current) => ({
      ...current,
      fromOffice: nextFrom,
      toOffice: current.toOffice === nextFrom ? "" : current.toOffice,
      linkedType: nextFrom !== "ODPA" && current.linkedType === "DISCIPLINE_CASE" ? "APPLICATION" : current.linkedType,
    }));
  }

  function send(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const created = await api<Item>("/handoffs", { method: "POST", body: JSON.stringify({ ...form, fromOffice: from }) });
      setForm(blank);
      return `${created.reference} sent to ${OFFICE_NAMES[created.toOffice]}.`;
    });
  }

  const act = (item: Item, action: string) => {
    const note = (notes[item.id] ?? "").trim();
    if (NOTE_REQUIRED.has(action) && !note) {
      setError(`Enter a note before choosing “${ACTIONS[action] ?? action}” on ${item.reference}.`);
      setNotice("");
      return;
    }
    void run(async () => {
      await api(`/handoffs/${item.id}/actions`, { method: "POST", body: JSON.stringify({ action, note }) });
      setNotes((current) => ({ ...current, [item.id]: "" }));
      return `${item.reference} updated.`;
    });
  };

  const showHistory = (id: string) => api<{ history: History[] }>(`/handoffs/${id}`)
    .then((result) => setHistory((current) => ({ ...current, [id]: result.history })))
    .catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load history."));

  return (
    <main className="site-shell staff-page">
      <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> INTEROFFICE WORK</div><h1>Office<br /><em>handoffs.</em></h1><p className="hero-description">Pass an application, personnel record, or disciplinary referral to another office and follow it until it is done.</p></div></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      {data && <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">NEW HANDOFF</span><h2>Send to another office</h2></div></div>
        <form className="queue-filters" onSubmit={send}>
          <div><label htmlFor="from">FROM</label><select id="from" value={from} onChange={(e) => changeFrom(e.target.value)}>{offices.map((code) => <option key={code} value={code}>{OFFICE_NAMES[code]}</option>)}</select></div>
          <div><label htmlFor="to">TO</label><select id="to" required value={form.toOffice} onChange={(e) => setForm({ ...form, toOffice: e.target.value })}><option value="">Select an office</option>{Object.keys(OFFICE_NAMES).filter((code) => code !== from).map((code) => <option key={code} value={code}>{OFFICE_NAMES[code]}</option>)}</select></div>
          <div><label htmlFor="type">RECORD TYPE</label><select id="type" value={form.linkedType} onChange={(e) => setForm({ ...form, linkedType: e.target.value })}>{Object.keys(RECORDS).filter((type) => type !== "DISCIPLINE_CASE" || from === "ODPA").map((type) => <option key={type} value={type}>{words(type)}</option>)}</select></div>
          <div><label htmlFor="ref">{(RECORDS[form.linkedType] ?? "Reference").toUpperCase()}</label><input id="ref" required minLength={3} maxLength={60} value={form.linkedReference} onChange={(e) => setForm({ ...form, linkedReference: e.target.value })} /></div>
          <div><label htmlFor="summary">WHAT THEY NEED TO DO</label><textarea id="summary" required minLength={10} maxLength={1000} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></div>
          <button className="submit-button" disabled={busy}>Send handoff</button>
        </form>
        <p className="form-subtitle">The receiving office reads this text. Include only what it needs, especially for disciplinary referrals.</p>
      </section>}
      {data && data.summary.length > 0 && <p className="form-subtitle">{data.summary.map((row) => `${row.toOffice} ${words(row.status)}: ${row.count}`).join(" · ")}</p>}
      {!data ? !error && <p className="form-subtitle">Loading handoffs…</p>
        : data.items.length === 0 ? <p className="form-subtitle">No handoffs yet.</p>
        : data.items.map((item) => <section className="personnel-panel" key={item.id}>
          <div className="personnel-panel-head"><div><span className="form-kicker">{item.reference} · {item.fromOffice} → {item.toOffice}</span><h2>{words(item.linkedType)} {item.linkedReference}</h2></div></div>
          <p>{item.summary}</p>
          <p className="form-subtitle">Status: {words(item.status)} · Owner: {item.owner ?? `${item.status === "SUBMITTED" ? item.toOffice : "None"}`} · Next: {item.nextAction} · Sent by {item.createdBy} · Updated {new Date(item.updatedAt).toLocaleString()}</p>
          {item.actions.length > 0 && <div className="queue-filters">
            <div><label htmlFor={`note-${item.id}`}>NOTE (REQUIRED TO COMPLETE, RETURN, RESUBMIT OR CANCEL)</label><input id={`note-${item.id}`} maxLength={1000} value={notes[item.id] ?? ""} onChange={(e) => setNotes((current) => ({ ...current, [item.id]: e.target.value }))} /></div>
            {item.actions.map((action) => <button type="button" className="submit-button" key={action} disabled={busy} onClick={() => act(item, action)}>{ACTIONS[action] ?? action}</button>)}
          </div>}
          {history[item.id]
            ? <ul>{history[item.id]!.map((event, index) => <li key={index}>{new Date(event.at).toLocaleString()} · {event.actor} · {words(event.action)}{event.note ? `: ${event.note}` : ""}</li>)}</ul>
            : <button type="button" className="submit-button" onClick={() => void showHistory(item.id)}>Show history</button>}
        </section>)}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
