"use client";

import { useEffect, useState } from "react";
import { BrandMarks } from "../../../components/brand";
import { downloadPdf, request } from "../../../lib/download";

type Enrollment = {
  id: string; enrollmentNumber: string; program: { code: string; name: string };
  cor: { corNumber: string; verificationCode: string; status: string; issuedAt: string } | null;
};

export default function CandidateCorPage() {
  const [items, setItems] = useState<Enrollment[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    request("/degree/enrollments/mine").then((r) => r.json()).then(setItems)
      .catch((cause: Error) => setError(cause.message)).finally(() => setReady(true));
  }, []);

  return (
    <main className="site-shell staff-page">
      <nav className="topbar"><a className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>CADET SELF-SERVICE</small></span></a><div className="staff-nav"><a href="/candidate">Overview</a><a href="/candidate/transcript">Transcript</a><a href="/">Public portal ↗</a></div></nav>
      <section className="page-head"><h1>Certificate of Registration</h1></section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!ready ? <p className="form-subtitle">Loading…</p> : !error && items.length === 0 ? <p className="form-subtitle">You have no enrollment yet.</p> : (
        <section className="application-queue">{items.map((item) => (
          <article className="application-review-card" key={item.id}>
            <div className="application-card-head"><div><span className="application-code">{item.enrollmentNumber}</span><h2>{item.program.name}</h2></div><span className="status-pill">{item.cor ? `COR ${item.cor.status}` : "NOT YET ISSUED"}</span></div>
            {item.cor && <p className="form-subtitle">{item.cor.corNumber} · verification code {item.cor.verificationCode}</p>}
            {item.cor?.status === "ISSUED" && <button className="secondary-button" onClick={() => void downloadPdf(`/degree/enrollments/${item.id}/cor/download`, `${item.cor!.corNumber}.pdf`).catch((cause: Error) => setError(cause.message))}>Download my COR</button>}
          </article>
        ))}</section>
      )}
      <footer><span>PMC OCS MANAGEMENT SYSTEM</span><span>UNOFFICIAL ROBLOX ROLEPLAY COMMUNITY PLATFORM</span><span>© {new Date().getFullYear()} OCS</span></footer>
    </main>
  );
}
