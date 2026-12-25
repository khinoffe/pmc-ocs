"use client";
import Link from "next/link";
import { Icon } from "../../components/icon";

export default function HelpPageClient() {
  return (
    <main className="site-shell staff-page dashboard-page">
      <section className="bento-grid bento-hero-grid" aria-label="Help and support header">
        <article className="bento-welcome-card bento-span-full">
          <div className="eyebrow">
            <span className="eyebrow-line" /> INSTITUTIONAL HELP & SUPPORT
          </div>
          <h1>
            OCS Support <em>Directory.</em>
          </h1>
          <p className="hero-description">
            Route inquiries directly to the responsible PMC Officer Candidate School office so your request is processed
            without duplication or delay.
          </p>
        </article>
      </section>

      <section className="bento-grid" aria-label="Office support routing">
        <article className="bento-panel bento-span-md">
          <span className="form-kicker">OPAA</span>
          <h3>Admissions, COR & Personnel</h3>
          <p className="bento-empty-note">
            Contact OPAA for recruitment applications, verification corrections, batch registration, Certificate of
            Registration (COR) reissuance, or document verification.
          </p>
          <Link className="bento-text-link" href="/track">Track an application <Icon name="arrow" /></Link>
        </article>

        <article className="bento-panel bento-span-md">
          <span className="form-kicker">OTAA</span>
          <h3>Classes, Grades & INC Requests</h3>
          <p className="bento-empty-note">
            Contact OTAA for degree programs, classroom sessions, examinations, grading inquiries, Incomplete (INC)
            completions, or subject drop requests.
          </p>
          <Link className="bento-text-link" href="/candidate/transcript">View academic records <Icon name="arrow" /></Link>
        </article>

        <article className="bento-panel bento-span-md">
          <span className="form-kicker">ODPA</span>
          <h3>Conduct & Incident Reporting</h3>
          <p className="bento-empty-note">
            Use the official incident reporting portal to submit conduct reports, follow case notices, or review appeal
            timelines confidentially.
          </p>
          <Link className="bento-text-link" href="/candidate/discipline">Open incident portal <Icon name="arrow" /></Link>
        </article>
      </section>

      <footer>
        <span>PMC OCS MANAGEMENT SYSTEM</span>
        <span>HELP & SUPPORT</span>
        <span>© {new Date().getFullYear()} OCS</span>
      </footer>
    </main>
  );
}
