"use client";
import { Icon } from "../../../components/icon";
import { PortalNav } from "../../../components/portal-nav";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Item = { id: string; sku: string; name: string; category: string; unit: string; quantity: number; reorderLevel: number; location: string | null; isActive: boolean; _count: { movements: number } };
type Movement = { id: string; type: string; quantity: number; reference: string | null; notes: string | null; createdAt: string; actor: { displayName: string }; recipient: { displayName: string; robloxUsername: string | null } | null };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message ?? "Request failed.");
  return data as T;
}

export default function LogisticsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState("");
  const [movements, setMovements] = useState<Movement[]>([]);
  const [form, setForm] = useState({ sku: "", name: "", category: "", unit: "piece", reorderLevel: "0", location: "" });
  const [movement, setMovement] = useState({ type: "RECEIVED", quantity: "1", recipientId: "", reference: "", notes: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const data = await request<Item[]>("/logistics/items");
    setItems(data);
    setSelected((current) => current && data.some((x) => x.id === current) ? current : data[0]?.id ?? "");
  }, []);

  const loadMovements = useCallback(async (id: string) => {
    if (!id) { setMovements([]); return; }
    setMovements(await request<Movement[]>(`/logistics/items/${id}/movements`));
  }, []);

  useEffect(() => { void load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load inventory.")); }, [load]);
  useEffect(() => { void loadMovements(selected).catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load movements.")); }, [selected, loadMovements]);

  async function createItem(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const item = await request<Item>("/logistics/items", { method: "POST", body: JSON.stringify({ ...form, reorderLevel: Number(form.reorderLevel) }) });
      setForm({ sku: "", name: "", category: "", unit: "piece", reorderLevel: "0", location: "" });
      await load(); setSelected(item.id); setNotice("Inventory item created.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create item."); }
    finally { setBusy(false); }
  }

  async function recordMovement(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/logistics/items/${selected}/movements`, { method: "POST", body: JSON.stringify({
        ...movement, quantity: Number(movement.quantity), recipientId: movement.recipientId || undefined,
        reference: movement.reference || undefined, notes: movement.notes || undefined,
      }) });
      await load(); await loadMovements(selected); setMovement((v) => ({ ...v, quantity: "1", reference: "", notes: "" }));
      setNotice("Stock movement recorded.");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to record stock movement."); }
    finally { setBusy(false); }
  }

  const lowStock = items.filter((x) => x.isActive && x.quantity <= x.reorderLevel).length;
  const active = items.filter((x) => x.isActive).length;

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LOGISTICS COMMAND</small></span></a><PortalNav area="staff" /></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> SUPPLY & EQUIPMENT CONTROL</div><h1>Logistics<br/><em>inventory.</em></h1><p className="hero-description">Track equipment and supplies, monitor stock levels, and maintain an auditable issue and return history.</p></div><div className="queue-count"><span>ACTIVE STOCK ITEMS</span><strong>{active.toString().padStart(2,"0")}</strong><small>{lowStock} items at or below reorder level</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <section className="personnel-panel"><div className="personnel-panel-head"><div><span className="form-kicker">STOCK REGISTER</span><h2>Equipment and supplies</h2></div></div>
      {items.length === 0 ? <p className="form-subtitle">No inventory items have been registered.</p> : <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>ITEM</th><th>CATEGORY</th><th>ON HAND</th><th>REORDER AT</th><th>LOCATION</th><th>STATUS</th></tr></thead><tbody>{items.map((item) => <tr key={item.id} onClick={() => setSelected(item.id)} style={{ cursor: "pointer", background: selected === item.id ? "rgba(120,80,40,.08)" : undefined }}><td><strong>{item.name}</strong><small>{item.sku}</small></td><td>{item.category}</td><td><strong>{item.quantity} {item.unit}</strong></td><td>{item.reorderLevel}</td><td>{item.location ?? "Unassigned"}</td><td><span className="status-pill">{item.quantity <= item.reorderLevel ? "LOW STOCK" : item.isActive ? "IN STOCK" : "INACTIVE"}</span></td></tr>)}</tbody></table></div>}
    </section>
    <section className="personnel-create"><div><span className="form-kicker">REGISTER STOCK</span><h2>Add inventory item</h2><p className="form-subtitle">Create a catalogue entry. Stock quantities are updated only through recorded receipts, issues, and returns.</p></div>
      <form onSubmit={createItem}>
        <label>SKU<input required value={form.sku} onChange={(e)=>setForm({...form,sku:e.target.value})} placeholder="e.g. EQ-0001"/></label>
        <label>ITEM NAME<input required value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} placeholder="Equipment or supply"/></label>
        <label>CATEGORY<input required value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})} placeholder="Uniform, field gear, supplies…"/></label>
        <label>UNIT<input value={form.unit} onChange={(e)=>setForm({...form,unit:e.target.value})}/></label>
        <label>REORDER LEVEL<input type="number" min="0" value={form.reorderLevel} onChange={(e)=>setForm({...form,reorderLevel:e.target.value})}/></label>
        <label>STORAGE LOCATION<input value={form.location} onChange={(e)=>setForm({...form,location:e.target.value})} placeholder="Supply room / shelf"/></label>
        <button className="submit-button" disabled={busy}>{busy ? "Saving…" : "Create inventory item"} <Icon name="arrow" /></button>
      </form>
    </section>
    {selected && <section className="personnel-create"><div><span className="form-kicker">STOCK TRANSACTION</span><h2>Receive, issue, or return</h2><p className="form-subtitle">Issuing stock requires an active recipient account. The system prevents issuing more than the available quantity.</p>
        <h3>Recent movements</h3>{movements.slice(0,8).map((m)=><p key={m.id} className="form-subtitle">{m.type} · {m.quantity} · {m.recipient?.displayName ?? "Store"} · {new Date(m.createdAt).toLocaleString()}</p>)}
      </div>
      <form onSubmit={recordMovement}>
        <label>ITEM<select value={selected} onChange={(e)=>setSelected(e.target.value)}>{items.filter((x)=>x.isActive).map((x)=><option key={x.id} value={x.id}>{x.sku} — {x.name} ({x.quantity} {x.unit})</option>)}</select></label>
        <label>TRANSACTION<select value={movement.type} onChange={(e)=>setMovement({...movement,type:e.target.value})}><option value="RECEIVED">Receive stock</option><option value="ISSUED">Issue to personnel/cadet</option><option value="RETURNED">Return to store</option></select></label>
        <label>QUANTITY<input type="number" min="1" required value={movement.quantity} onChange={(e)=>setMovement({...movement,quantity:e.target.value})}/></label>
        {movement.type === "ISSUED" && <label>RECIPIENT ACCOUNT ID<input required value={movement.recipientId} onChange={(e)=>setMovement({...movement,recipientId:e.target.value})} placeholder="Existing active account ID"/></label>}
        <label>REFERENCE<input value={movement.reference} onChange={(e)=>setMovement({...movement,reference:e.target.value})} placeholder="Requisition / issue slip number"/></label>
        <label>NOTES<input value={movement.notes} onChange={(e)=>setMovement({...movement,notes:e.target.value})} placeholder="Purpose or condition"/></label>
        <button className="submit-button" disabled={busy}>{busy ? "Saving…" : "Record stock movement"} <Icon name="arrow" /></button>
      </form>
    </section>}
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
