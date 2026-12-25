"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { DashboardId } from "@pmc-ocs/shared";
import { onSessionExpired } from "../lib/api";
import { canOpen } from "../lib/offices";
import { loadSession, refreshSession, resolveHomeRoute, type Session } from "../lib/session";
import { BrandMarks } from "./brand";
import { LoadingScreen } from "./loading-screen";
import { Area, PortalNav } from "./portal-nav";
import { PublicMenu } from "./public-menu";
import { SessionContext, useSession } from "./session-context";

// Keeps portal screens hidden until the server confirms who is signed in.
// The API still enforces RBAC, position, office, and record ownership on every request.
type Need = "any" | "staff" | "candidate" | DashboardId;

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
    const unsubscribeExpired = onSessionExpired(() => {
      if (active) setSession({ state: "signed-out" });
    });
    window.addEventListener("pageshow", restored);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("pageshow", restored);
      unsubscribeExpired();
    };
  }, [parent, attempt]);

  if (!session) return <LoadingScreen message="Verifying account..." />;
  if (session.state === "signed-in") {
    const allowed =
      need === "any"
        ? true
        : need === "staff"
          ? session.isStaff
          : need === "candidate"
            ? session.isCandidate
            : need === "graduate"
              ? session.isGraduate && session.dashboards.includes("graduate")
              : session.dashboards.includes(need);

    const routeAllowed =
      need === "staff"
        ? canOpen(path, session.permissions, session.dashboards)
        : true;

    if (allowed && routeAllowed) {
      return (
        <SessionContext.Provider value={session}>
          {area && <PortalNav area={area} />}
          {children}
        </SessionContext.Provider>
      );
    }
  }

  const retry = () => {
    setSession(null);
    setAttempt((current) => current + 1);
  };
  const homeHref = session.state === "signed-in" ? resolveHomeRoute(session) : "/login";
  const [title, text, href, action] =
    session.state === "signed-out"
      ? ["Sign in required.", "Sign in to open this institutional workspace.", "/login", "Go to sign in"]
      : session.state === "unreachable"
        ? ["Server not reachable.", "Your account could not be verified right now. Try again in a moment.", "", "Try again"]
        : need === "graduate"
          ? [
              "Verified graduation required.",
              "The Graduate & Alumni dashboard opens only after an official graduation record is issued. Staff and faculty accounts do not automatically qualify.",
              homeHref,
              "Go to my dashboard",
            ]
          : [
              "Access restricted.",
              "Your account, official position, or office assignment does not permit access to this workspace.",
              homeHref,
              "Go to my dashboard",
            ];

  return (
    <main className="site-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="Officer Candidate School home">
          <BrandMarks />
          <span>
            <strong>OFFICER CANDIDATE SCHOOL</strong>
            <small>LEADERSHIP • SERVICE • EXCELLENCE</small>
          </span>
        </Link>
        <PublicMenu />
      </nav>
      <section className="login-card tracking-panel">
        <h2>{title}</h2>
        <p className="form-subtitle">{text}</p>
        {session.state === "unreachable" ? (
          <>
            <button type="button" className="submit-button" onClick={retry}>
              {action}
            </button>
            {process.env.NODE_ENV === "development" && (
              <p className="form-subtitle dev-preview-inline">
                Want to inspect layouts offline? <Link href="/login">Open local UI preview</Link>
              </p>
            )}
          </>
        ) : (
          <Link className="submit-button button-link" href={href}>
            {action}
          </Link>
        )}
      </section>
    </main>
  );
}
