"use client";

import { useCallback, useEffect, useState } from "react";
import { CATALOGS, SUBJECT_NOTES } from "../lib/curriculum";

type Program = { id: string; code: string; name: string };
type Phase = { id: string; name: string; sequence: number };
type Api = <T>(path: string, init?: RequestInit) => Promise<T>;

// The approved catalog has no units or phase mapping yet, so staff choose both when assigning a subject.
export function CatalogAssign({ programs, api, onAssigned }: { programs: Program[]; api: Api; onAssigned: () => void }) {
  const [code, setCode] = useState(CATALOGS[0]?.code ?? "");
  const [phases, setPhases] = useState<Phase[]>([]);
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [choice, setChoice] = useState<Record<string, { phaseId: string; units: string }>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const catalog = CATALOGS.find((c) => c.code === code);
  const program = programs.find((p) => p.code === code);
  const programId = program?.id;

  const load = useCallback(async () => {
    if (!programId) { setPhases([]); setAssigned({}); return; }
    const rows = await api<Phase[]>(`/academics/programs/${programId}/phases`);
    const lists = await Promise.all(rows.map((phase) => api<{ code: string }[]>(`/academics/phases/${phase.id}/subjects`)));
    setPhases(rows);
    setAssigned(Object.fromEntries(lists.flatMap((list, i) => list.map((s) => [s.code, rows[i]?.name ?? ""]))));
  }, [api, programId]);
  useEffect(() => { setMessage(""); setChoice({}); void load().catch((e: unknown) => setMessage(e instanceof Error ? e.message : "Unable to load the catalog.")); }, [load]);

  async function assign(subject: { code: string; title: string }) {
    const pick = choice[subject.code];
    if (!pick?.phaseId || !(Number(pick.units) >= 1)) { setMessage(`Choose a phase and units for ${subject.code}.`); return; }
    setBusy(true); setMessage("");
    try {
      await api(`/academics/phases/${pick.phaseId}/subjects`, { method: "POST", body: JSON.stringify({ code: subject.code, title: subject.title, units: Number(pick.units), description: SUBJECT_NOTES[subject.code] ?? "" }) });
      await load(); onAssigned(); setMessage(`${subject.code} assigned.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to assign the subject."); }
    finally { setBusy(false); }
  }

  if (!catalog) return null;
  const rows = [...catalog.minor.map((s) => ({ ...s, kind: "Minor" })), ...catalog.major.map((s) => ({ ...s, kind: "Major" }))];
  const set = (key: string, patch: Partial<{ phaseId: string; units: string }>) => setChoice((old) => ({ ...old, [key]: { phaseId: "", units: "", ...old[key], ...patch } }));

  return <section className="personnel-panel">
    <div className="personnel-panel-head"><div><span className="form-kicker">APPROVED CURRICULUM</span><h2>{catalog.name}</h2><p className="form-subtitle">{rows.filter((s) => assigned[s.code]).length} of {rows.length} subjects assigned to a phase.</p></div>
      <select aria-label="Select catalog" value={code} onChange={(e) => setCode(e.target.value)}>{CATALOGS.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}</select></div>
    {!program && <p className="form-subtitle">No program with code {code} exists yet. Create it below to assign subjects.</p>}
    {message && <p className="form-subtitle" role="status">{message}</p>}
    <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>SUBJECT</th><th>TYPE</th><th>DESCRIPTION</th><th>PHASE ASSIGNMENT</th></tr></thead><tbody>
      {rows.map((s) => <tr key={s.code}><td><strong>{s.title}</strong><small>{s.code}</small></td><td>{s.kind}</td><td>{SUBJECT_NOTES[s.code] ?? "No description provided"}</td>
        <td>{assigned[s.code] ?? (program ? <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select aria-label={`Phase for ${s.code}`} value={choice[s.code]?.phaseId ?? ""} onChange={(e) => set(s.code, { phaseId: e.target.value })}><option value="">Phase</option>{phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <input aria-label={`Units for ${s.code}`} type="number" min="1" placeholder="Units" style={{ width: 90 }} value={choice[s.code]?.units ?? ""} onChange={(e) => set(s.code, { units: e.target.value })} />
          <button type="button" className="secondary-button" disabled={busy} onClick={() => void assign(s)}>Assign</button>
        </span> : "Not assigned")}</td></tr>)}
    </tbody></table></div>
  </section>;
}
