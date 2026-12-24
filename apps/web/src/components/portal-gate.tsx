"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { canOpen } from "../lib/offices";
import { loadSession, refreshSession, Session } from "../lib/session";
import { BrandMarks } from "./brand";
import { LoadingScreen } from "./loading-screen";
import { Area, PortalNav } from "./portal-nav";
import { PublicMenu } from "./public-menu";
import { SessionContext, useSession } from "./session-context";

// Keeps portal screens hidden until the server confirms who is signed in.
// The API still checks permissions on every request; this is not the security boundary.
type Need = "any" | "staff" | "candidate" | "graduate";

export function PortalGate({ need = "any", area, children }: { need?: Need; area?: Area; children: React.ReactNode }) {
  const parent = useSession();
  const [own, setSession] = useState<Session | null>(null);
  const [attempt, setAttempt] = useState(0);
  const session = parent ?? own;
  const path = usePathname() ?? "";

  useEffect(() => {
    if (parent) return;
    let active = true;
    const check = () => void loadSession().then((next) => { if (active) setSession(next); });
    check();
    // The access cookie lasts 15 minutes, so renew it while the page stays open.
    const timer = window.setInterval(() => void refreshSession(), 10 * 60 * 1000);
    // A page restored with the browser Back button must be checked again.
    const restored = (event: PageTransitionEvent) => { if (event.persisted) { setSession(null); check(); } };
    window.addEventListener("pageshow", restored);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("pageshow", restored); };
  }, [parent, attempt]);

  if (!session) return <LoadingScreen message="Verifying account..." />;
  if (session.state === "signed-in") {
    const allowed = { any: true, staff: session.isStaff, candidate: session.isCandidate, graduate: session.isGraduate }[need];
    if (allowed && (need !== "staff" || canOpen(path, session.permissions))) return <SessionContext.Provider value={session}>{area && <PortalNav area={area} />}{children}</SessionContext.Provider>;
  }

  const retry = () => { setSession(null); setAttempt((current) => current + 1); };
  const [title, text, href, action] =
    session.state === "signed-out" ? ["Sign in required.", "Sign in to open this page.", "/login", "Go to sign in"]
    : session.state === "unreachable" ? ["Server not reachable.", "Your account could not be checked. Try again in a moment.", "", "Try again"]
    : need === "graduate" ? ["Not available yet.", "This page opens after your graduation has been officially recorded.", "/candidate", "Go to my portal"]
    : ["Access denied.", "Your account does not have access to this workspace.", session.isStaff ? "/staff" : "/candidate", "Go to my portal"];

  return (
    <main className="site-shell">
      <nav className="topbar">
        <a className="brand" href="/" aria-label="Officer Candidate School home"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong><small>LEADERSHIP • SERVICE • EXCELLENCE</small></span></a>
        <PublicMenu />
      </nav>
      <section className="login-card tracking-panel">
        <h2>{title}</h2>
        <p className="form-subtitle">{text}</p>
        {session.state === "unreachable"
          ? <>
            <button type="button" className="submit-button" onClick={retry}>{action}</button>
            {process.env.NODE_ENV === "development" && (
              <p className="form-subtitle dev-preview-inline">
                Want to inspect layouts offline? <a href="/login">Open local UI preview</a>
              </p>
            )}
          </>
          : <a className="submit-button button-link" href={href}>{action}</a>}
      </section>
    </main>
  );
}
