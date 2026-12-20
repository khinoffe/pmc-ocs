"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
type Department = {
  id: string; code: string; name: string; description: string | null; isActive: boolean;
  headPersonnel: { id: string; personnelNumber: string; user: { displayName: string; robloxUsername: string | null } } | null;
  _count: { personnel: number; children: number };
};

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`${API}/organization/units`, { credentials: "include" })
      .then(async (response) => {
        const body = await response.json().catch(() => []);
        if (!response.ok) throw new Error(body.message ?? "Unable to load departments.");
        return body as Department[];
      })
      .then((data) => { if (active) setDepartments(data); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load departments."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <main className="site-shell staff-page">
    <nav className="topbar"><a className="brand" href="/"><span className="brand-mark">OCS</span><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>COMMAND ADMINISTRATION</small></span></a><div className="staff-nav"><a href="/staff/personnel">Personnel</a><a href="/notifications">Notifications</a><a href="/">Public portal ↗</a></div></nav>
    <section className="staff-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> ORGANIZATIONAL STRUCTURE</div><h1>Departments<br/><em>and command.</em></h1><p className="hero-description">Manage the four core OCS departments and their leadership through the organizational directory.</p></div><div className="queue-count"><span>ACTIVE DEPARTMENTS</span><strong>{departments.filter((d) => d.isActive).length.toString().padStart(2, "0")}</strong><small>Organizational units</small></div></section>
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="personnel-panel">
      <div className="personnel-panel-head"><div><span className="form-kicker">COMMAND DIRECTORY</span><h2>Department overview</h2></div></div>
      {loading ? <p className="form-subtitle">Loading departments…</p> : departments.length === 0 ? <p className="form-subtitle">No departments configured. Run the system seed to create the four core departments.</p> :
        <div className="personnel-table-wrap"><table className="personnel-table"><thead><tr><th>DEPARTMENT</th><th>DEPARTMENT HEAD</th><th>PERSONNEL</th><th>STATUS</th></tr></thead><tbody>{departments.map((d) => <tr key={d.id}><td><strong>{d.name}</strong><small>{d.code} · {d.description ?? "No description"}</small></td><td>{d.headPersonnel?.user.displayName ?? "Not assigned"}<small>{d.headPersonnel ? d.headPersonnel.personnelNumber : "Assign an active member in this unit"}</small></td><td>{d._count.personnel}</td><td><span className="status-pill">{d.isActive ? "ACTIVE" : "INACTIVE"}</span></td></tr>)}</tbody></table></div>}
    </section>
    <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
  </main>;
}
