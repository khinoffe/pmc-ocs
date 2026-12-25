"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DASHBOARD_REGISTRY, type DashboardId } from "@pmc-ocs/shared";
import { apiPost } from "../lib/api";
import {
  buildBreadcrumbs,
  getFilteredDashboardNav,
  resolveActiveDashboard,
  type NavItem,
} from "../lib/dashboard-nav";
import { clearDevPreviewRole, readDevPreviewRole } from "../lib/dev-preview";
import { OFFICES } from "../lib/offices";
import { refreshSession } from "../lib/session";
import { BrandMarks } from "./brand";
import { Icon, type IconName } from "./icon";
import { MenuIcon } from "./menu-icon";
import { useSession } from "./session-context";

type Item = { href: string; label: string; icon: IconName };
const link = (href: string, label: string, icon: IconName): Item => ({ href, label, icon });

// Preserved for legacy callers such as /staff workspace hub.
export const STAFF_LINKS: { group: string; links: Item[] }[] = [
  {
    group: "Command",
    links: [
      link("/staff", "Dashboard", "home"),
      link("/staff/command", "School Command", "shield"),
      link("/staff/search", "Search", "target"),
      link("/staff/handoffs", "Office handoffs", "out"),
    ],
  },
  {
    group: OFFICES.OPAA,
    links: [
      link("/staff/opaa", "OPAA Dashboard", "building"),
      link("/staff/applications", "Applications", "file"),
      link("/staff/screening", "Screening", "target"),
      link("/staff/recruitment", "Recruitment cycles", "calendar"),
      link("/staff/degree-applications", "Degree admissions", "cap"),
      link("/staff/cor", "Registration (COR)", "shield"),
      link("/staff/cadets", "Cadet registry", "cap"),
      link("/staff/personnel", "Personnel", "people"),
      link("/staff/departments", "Offices", "building"),
      link("/staff/announcements", "Announcements", "megaphone"),
      link("/staff/logistics", "Logistics", "box"),
      link("/staff/graduation", "Graduation", "award"),
      link("/staff/alumni", "Alumni", "people"),
      link("/staff/email", "Email", "bell"),
    ],
  },
  {
    group: OFFICES.OTAA,
    links: [
      link("/staff/otaa", "OTAA Dashboard", "book"),
      link("/staff/academics", "Academic catalog", "book"),
      link("/staff/grading", "Grading", "award"),
      link("/staff/degree-transcripts", "Transcripts", "file"),
      link("/staff/attendance", "Attendance", "check"),
    ],
  },
  {
    group: OFFICES.ODPA,
    links: [
      link("/staff/odpa", "ODPA Dashboard", "scale"),
      link("/staff/discipline", "Discipline", "scale"),
    ],
  },
];

export type Area = "staff" | "candidate" | "shared" | DashboardId;

const read = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* preference is not kept */
  }
};

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
}

const DASHBOARD_LABELS: Record<DashboardId, string> = {
  command: "SCHOOL COMMAND",
  opaa: "OPAA WORKSPACE",
  otaa: "OTAA WORKSPACE",
  odpa: "ODPA WORKSPACE",
  applicant: "APPLICANT PORTAL",
  cadet: "CADET PORTAL",
  graduate: "GRADUATE & ALUMNI",
};

export function PortalNav({ area }: { area: Area }) {
  const path = (usePathname() ?? "").replace(/\/$/, "");
  const session = useSession();
  const signedIn = session?.state === "signed-in" ? session : null;
  const explicitDashboard =
    area === "command" ||
    area === "opaa" ||
    area === "otaa" ||
    area === "odpa" ||
    area === "applicant" ||
    area === "cadet" ||
    area === "graduate"
      ? area
      : undefined;
  const activeDashboard = resolveActiveDashboard(path, signedIn, explicitDashboard);
  const groups = getFilteredDashboardNav(activeDashboard, signedIn);
  const breadcrumbs = buildBreadcrumbs(path, activeDashboard);
  const unreadCount = signedIn?.unreadNotifications ?? 0;

  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const [previewRole, setPreviewRole] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const side = useRef<HTMLElement>(null);
  const topOpener = useRef<HTMLButtonElement>(null);
  const bottomOpener = useRef<HTMLButtonElement>(null);
  const lastOpener = useRef<HTMLButtonElement | null>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const bottomNav = useRef<HTMLElement>(null);
  const [bottomPill, setBottomPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    setCollapsed(read("portal-nav-collapsed") === "1");
    setClosed((read("portal-nav-closed") ?? "").split("|").filter(Boolean));
    if (process.env.NODE_ENV === "development") setPreviewRole(readDevPreviewRole());
  }, []);

  useEffect(() => {
    setDrawer(false);
    side.current?.querySelector("[aria-current=page]")?.scrollIntoView({ block: "nearest" });
  }, [path]);

  const measureBottomPill = useCallback(() => {
    const nav = bottomNav.current;
    const active = nav?.querySelector<HTMLElement>("[aria-current=page]");
    if (!nav || !active) {
      setBottomPill((prev) => (prev.ready ? { left: 0, width: 0, ready: false } : prev));
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const actRect = active.getBoundingClientRect();
    if (actRect.width === 0) return;
    const left = actRect.left - navRect.left;
    const width = actRect.width;
    setBottomPill((prev) =>
      prev.ready && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.width - width) < 0.5
        ? prev
        : { left, width, ready: true },
    );
  }, []);

  useLayoutEffect(() => {
    measureBottomPill();
  }, [measureBottomPill, path, drawer, activeDashboard]);

  useEffect(() => {
    const nav = bottomNav.current;
    if (!nav) return;
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measureBottomPill);
      return () => window.removeEventListener("resize", measureBottomPill);
    }
    const observer = new ResizeObserver(measureBottomPill);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [measureBottomPill]);

  useEffect(() => {
    if (!drawer) return;
    const back = lastOpener.current ?? topOpener.current ?? bottomOpener.current;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = window.requestAnimationFrame(() => closer.current?.focus());

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawer(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = getFocusable(side.current);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      back?.focus();
    };
  }, [drawer]);

  const toggleDrawerFrom = (trigger: HTMLButtonElement | null) => {
    lastOpener.current = trigger;
    setDrawer((current) => !current);
  };

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    if (previewRole) {
      clearDevPreviewRole();
      window.location.assign("/login");
      return;
    }
    await refreshSession().catch(() => false);
    await apiPost("/auth/logout", undefined, { skipAuthRefresh: true }).catch(() => undefined);
    window.location.assign("/login");
  }

  // Pick 4 distinct primary destinations for the mobile bottom bar (no duplicate href bases).
  const seenBottom = new Set<string>();
  const primary: NavItem[] = [];
  for (const entry of groups.flatMap((group) => group.links)) {
    const base = entry.href.split("#")[0] ?? entry.href;
    if (seenBottom.has(base)) continue;
    seenBottom.add(base);
    primary.push(entry);
    if (primary.length === 4) break;
  }

  const isCurrentHref = (href: string) => {
    const base = href.split("#")[0] ?? href;
    return !href.includes("#") && path === base;
  };

  const renderItem = (entry: NavItem, compact = false) => (
    <Link
      key={`${entry.href}::${entry.label}`}
      href={entry.href}
      title={entry.label}
      aria-current={isCurrentHref(entry.href) ? "page" : undefined}
      onClick={() => setDrawer(false)}
    >
      <Icon name={entry.icon} />
      <span>{compact ? (entry.shortLabel ?? entry.label) : entry.label}</span>
      {!compact && entry.badgeKey === "notifications" && unreadCount > 0 && (
        <em className="portal-nav-badge" aria-label={`${unreadCount} unread notifications`}>
          {unreadCount > 99 ? "99+" : unreadCount}
        </em>
      )}
    </Link>
  );

  const toggleGroup = (name: string) =>
    setClosed((old) => {
      const next = old.includes(name) ? old.filter((entry) => entry !== name) : [...old, name];
      write("portal-nav-closed", next.join("|"));
      return next;
    });

  const portalLabel = DASHBOARD_LABELS[activeDashboard] ?? "PMC OCS";
  const authorizedDashboards = signedIn?.dashboards ?? [];

  return (
    <div className={`portal-chrome${collapsed ? " is-collapsed" : ""}${drawer ? " is-open" : ""}`}>
      <header className="portal-top">
        <Link className="brand" href={DASHBOARD_REGISTRY[activeDashboard].route} aria-label="Officer Candidate School dashboard">
          <BrandMarks />
          <span>
            <strong>OFFICER CANDIDATE SCHOOL</strong>
            <small>{portalLabel}</small>
          </span>
        </Link>
        <div className="portal-top-actions">
          <Link
            href="/notifications"
            className="portal-top-bell"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
            title="Notifications"
          >
            <Icon name="bell" />
            {unreadCount > 0 && <em className="portal-nav-badge">{unreadCount > 99 ? "99+" : unreadCount}</em>}
          </Link>
          <button
            type="button"
            ref={topOpener}
            className={`portal-menu-btn${drawer ? " is-open" : ""}`}
            aria-label={drawer ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={drawer}
            aria-controls="portal-side-drawer"
            onClick={() => toggleDrawerFrom(topOpener.current)}
          >
            <MenuIcon open={drawer} />
            <span>Menu</span>
          </button>
        </div>
      </header>

      <div className="portal-context-bar" aria-label="Breadcrumb and account context">
        <nav className="portal-breadcrumbs" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, idx) => (
            <span key={`${crumb.label}-${idx}`} className="portal-crumb">
              {idx > 0 && <span className="portal-crumb-sep" aria-hidden="true">/</span>}
              {crumb.href ? <Link href={crumb.href}>{crumb.label}</Link> : <strong>{crumb.label}</strong>}
            </span>
          ))}
        </nav>
        {signedIn && (
          <div className="portal-context-meta">
            {signedIn.isActingOic && (
              <span className="portal-oic-indicator" title="Acting Officer-in-Charge authority is active">
                Acting OIC
              </span>
            )}
            <span className="portal-context-user">
              <strong>{signedIn.displayName}</strong>
              {signedIn.position?.officialTitle && <small>{signedIn.position.officialTitle}</small>}
            </span>
          </div>
        )}
      </div>

      <div
        className={`portal-overlay${drawer ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={() => setDrawer(false)}
      />

      <aside id="portal-side-drawer" className="portal-side" ref={side} aria-label="Portal navigation">
        <div className="portal-side-head">
          <Link className="portal-brand" href={DASHBOARD_REGISTRY[activeDashboard].route} onClick={() => setDrawer(false)}>
            <BrandMarks />
            <span>{portalLabel}</span>
          </Link>
          <button
            type="button"
            className="portal-close"
            ref={closer}
            aria-label="Close navigation menu"
            onClick={() => setDrawer(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        <button
          type="button"
          className="portal-collapse"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand navigation sidebar" : "Collapse navigation sidebar"}
          title={collapsed ? "Expand menu" : "Collapse menu"}
          onClick={() => {
            setCollapsed(!collapsed);
            write("portal-nav-collapsed", collapsed ? "0" : "1");
          }}
        >
          <MenuIcon open={!collapsed} />
          <span>{collapsed ? "Expand menu" : "Collapse menu"}</span>
        </button>

        {authorizedDashboards.length > 1 && (
          <div className="portal-switcher" aria-label="Authorized dashboards">
            <p className="portal-switcher-label">Dashboards</p>
            <div className="portal-switcher-list">
              {authorizedDashboards.map((dashId) => {
                const desc = DASHBOARD_REGISTRY[dashId];
                const isActive = dashId === activeDashboard;
                return (
                  <Link
                    key={dashId}
                    href={desc.route}
                    title={desc.label}
                    className={`portal-switch-chip${isActive ? " is-active" : ""}`}
                    onClick={() => setDrawer(false)}
                  >
                    {desc.shortLabel}
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        <nav>
          {groups.map((group) => {
            const open = !closed.includes(group.group) || group.links.some((entry) => isCurrentHref(entry.href));
            return (
              <div className={open ? "portal-group" : "portal-group is-closed"} key={group.group}>
                <button type="button" aria-expanded={open} onClick={() => toggleGroup(group.group)}>
                  <span>{group.group}</span>
                  <i aria-hidden="true">{open ? "−" : "+"}</i>
                </button>
                <div>{group.links.map((entry) => renderItem(entry, false))}</div>
              </div>
            );
          })}
          <div className="portal-group">
            <p>Session</p>
            <div>
              <Link href="/" title="Public website" onClick={() => setDrawer(false)}>
                <Icon name="out" />
                <span>Public website</span>
              </Link>
              <button
                type="button"
                className="portal-logout-btn"
                title="Logout"
                disabled={loggingOut}
                onClick={() => void handleLogout()}
              >
                <Icon name="logout" />
                <span>{loggingOut ? "Signing out…" : "Logout"}</span>
              </button>
              {previewRole && (
                <button
                  type="button"
                  className="portal-preview-exit"
                  title="Exit local UI preview"
                  onClick={() => {
                    clearDevPreviewRole();
                    window.location.assign("/login");
                  }}
                >
                  <Icon name="close" />
                  <span>Exit preview ({previewRole})</span>
                </button>
              )}
            </div>
          </div>
        </nav>
      </aside>

      <nav className="portal-bottom" ref={bottomNav} aria-label="Main sections">
        <span
          aria-hidden="true"
          className={`portal-bottom-pill${bottomPill.ready ? " is-ready" : ""}`}
          style={{
            width: `${bottomPill.width}px`,
            transform: `translate3d(${bottomPill.left}px, 0, 0)`,
          }}
        />
        {primary.map((entry) => renderItem(entry, true))}
        <button
          type="button"
          ref={bottomOpener}
          aria-label={drawer ? "Close navigation menu" : "Open full navigation menu"}
          aria-expanded={drawer}
          aria-controls="portal-side-drawer"
          onClick={() => toggleDrawerFrom(bottomOpener.current)}
        >
          <MenuIcon open={drawer} />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
