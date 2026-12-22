"use client";

import { useEffect, useState } from "react";
import { BrandMarks } from "../../components/brand";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

type CandidateAccount = {
  displayName?: string;
  robloxUsername?: string | null;
  roles?: { key: string }[];
};

const services = [
  { number: "01", title: "Degree applications", description: "Start an eligible program application, upload requirements, and follow registrar decisions.", href: "/candidate/degree-applications", label: "Manage applications" },
  { number: "02", title: "Entrance examinations", description: "Open assigned entrance assessments and review your examination access.", href: "/candidate/exams", label: "Open examinations" },
  { number: "03", title: "Academic transcript", description: "Review your enrollment, training phases, subjects, and released assessment results.", href: "/candidate/transcript", label: "View transcript" },
  { number: "04", title: "Attendance record", description: "Review attendance entries associated with your candidate or cadet record.", href: "/candidate/attendance", label: "View attendance" },
  { number: "05", title: "Discipline matters", description: "Access candidate-visible notices and updates on your own discipline matters.", href: "/candidate/discipline", label: "View discipline record" },
  { number: "06", title: "Graduation & commissioning", description: "Review completion clearances and issued graduation or commissioning records.", href: "/candidate/graduation", label: "View graduation record" },
  { number: "07", title: "Alumni profile", description: "Review your alumni registration and recorded commissioning history when eligible.", href: "/candidate/alumni", label: "Open alumni profile" },
];

export default function CandidateDashboardPage() {
  const [account, setAccount] = useState<CandidateAccount | null>(null);
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      try {
        let response = await fetch(`${API}/auth/me`, { credentials: "include" });
        if (response.status === 401) {
          const refreshed = await fetch(`${API}/auth/refresh`, { method: "POST", credentials: "include" });
          if (refreshed.ok) response = await fetch(`${API}/auth/me`, { credentials: "include" });
        }
        if (response.ok) {
          const data = await response.json();
          if (active) {
            setAccount(data);
            setSignedIn(true);
          }
        }
      } catch {
        // Keep the portal useful when the API is temporarily unavailable.
      } finally {
        if (active) setReady(true);
      }
    }
    void loadAccount();
    return () => { active = false; };
  }, []);

  return (
    <main className="site-shell staff-page candidate-dashboard">
      <nav className="topbar">
        <a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CANDIDATE PORTAL</small></span></a>
        <div className="staff-nav" aria-label="Candidate portal navigation">
          <a href="/candidate">Overview</a>
          <a href="/candidate/degree-applications">Applications</a>
          <a href="/candidate/cor">COR</a>
          <a href="/candidate/transcript">Transcript</a>
          <a href="/notifications">Notifications</a>
          <a href="/">Public portal ↗</a>
        </div>
      </nav>

      <section className="candidate-welcome">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> PRIVATE CANDIDATE WORKSPACE</div>
          <h1>Your OCS<br /><em>portal.</em></h1>
          <p className="hero-description">A single place to manage your application, review academic records, and access candidate services throughout your OCS journey.</p>
        </div>
        <aside className="candidate-identity">
          <span className="form-kicker">ACCOUNT ACCESS</span>
          {!ready ? <strong>Checking session…</strong> : signedIn ? <>
            <strong>{account?.displayName || "Candidate account"}</strong>
            <span>{account?.robloxUsername ? `@${account.robloxUsername}` : "Authenticated account"}</span>
            <small>Signed in · Candidate services</small>
          </> : <>
            <strong>Sign-in required</strong>
            <span>Access your private records securely.</span>
            <a className="submit-button button-link" href="/login">Go to sign in <span>→</span></a>
          </>}
        </aside>
      </section>

      <section className="candidate-portal-intro">
        <div><span className="form-kicker">CANDIDATE SERVICES</span><h2>Manage your journey.</h2></div>
        <p>Some services become available only after the relevant application, enrollment, or staff approval has been recorded.</p>
      </section>

      <section className="candidate-service-grid" aria-label="Candidate services">
        {services.map((service) => (
          <article className="candidate-service-card" key={service.number}>
            <span className="staff-workspace-number">SERVICE {service.number}</span>
            <h2>{service.title}</h2>
            <p>{service.description}</p>
            <a href={service.href}>{service.label}<span>→</span></a>
          </article>
        ))}
      </section>

      <section className="candidate-help-band">
        <div><span className="form-kicker">PORTAL GUIDANCE</span><h2>Need assistance?</h2></div>
        <p>If a record is missing or a service is unavailable, contact your assigned OCS staff through the established community support channel. Do not submit another application just to request a status update.</p>
      </section>

      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
