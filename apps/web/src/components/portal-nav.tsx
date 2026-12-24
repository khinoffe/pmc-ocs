"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { clearDevPreviewRole, readDevPreviewRole } from "../lib/dev-preview";
import { canOpen, OFFICES } from "../lib/offices";
import { BrandMarks } from "./brand";
import { Icon, IconName } from "./icon";
import { MenuIcon } from "./menu-icon";
import { useSession } from "./session-context";

type Item = { href: string; label: string; icon: IconName };

const link = (href: string, label: string, icon: IconName): Item => ({ href, label, icon });

// One group per office; accounts only see the groups their permissions reach.
export const STAFF_LINKS: { group: string; links: Item[] }[] = [
  { group: "Command", links: [link("/staff", "Dashboard", "home"), link("/staff/command", "Command overview", "shield"), link("/staff/search", "Search", "target"), link("/staff/handoffs", "Office handoffs", "out")] },
  { group: OFFICES.OPAA, links: [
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
  ] },
  { group: OFFICES.OTAA, links: [
    link("/staff/academics", "Academic catalog", "book"),
    link("/staff/grading", "Grading", "award"),
    link("/staff/degree-transcripts", "Transcripts", "file"),
    link("/staff/attendance", "Attendance", "check"),
  ] },
  { group: OFFICES.ODPA, links: [link("/staff/discipline", "Discipline", "scale")] },
];

const CANDIDATE_LINKS: { group: string; links: Item[] }[] = [
  { group: "My portal", links: [
    { href: "/candidate", label: "Dashboard", icon: "home" },
    { href: "/candidate/degree-applications", label: "Applications", icon: "file" },
    { href: "/candidate/exams", label: "Examinations", icon: "target" },
    { href: "/candidate/cor", label: "My COR", icon: "shield" },
    { href: "/candidate/transcript", label: "Transcript", icon: "book" },
    { href: "/candidate/attendance", label: "Attendance", icon: "check" },
    { href: "/candidate/discipline", label: "Discipline", icon: "scale" },
    { href: "/candidate/graduation", label: "Graduation", icon: "award" },
    { href: "/candidate/alumni", label: "Alumni", icon: "people" },
  ] },
];

const SHARED_LINKS: { group: string; links: Item[] }[] = [
  { group: "Portals", links: [
    { href: "/staff", label: "Staff workspace", icon: "building" },
    { href: "/candidate", label: "Candidate portal", icon: "people" },
    { href: "/notifications", label: "Notifications", icon: "bell" },
  ] },
];

const GRADUATE_ONLY = ["/candidate/graduation", "/candidate/alumni"];

export type Area = "staff" | "candidate" | "shared";

// Browser storage can be unavailable; the menu still works without it.
const read = (key: string) => { try { return window.localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { window.localStorage.setItem(key, value); } catch { /* preference is not kept */ } };

function getFocusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.offsetParent !== null);
}

// Rendered once by the portal layout, so it stays in place while pages change.
export function PortalNav({ area }: { area: Area }) {
  const path = (usePathname() ?? "").replace(/\/$/, "");
  const session = useSession();
  const access = session?.state === "signed-in" ? session : { isStaff: false, isCandidate: false, isGraduate: false, permissions: [] as string[] };
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const [previewRole, setPreviewRole] = useState<string | null>(null);
  const side = useRef<HTMLElement>(null);
  const topOpener = useRef<HTMLButtonElement>(null);
  const bottomOpener = useRef<HTMLButtonElement>(null);
  const lastOpener = useRef<HTMLButtonElement | null>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const bottomNav = useRef<HTMLElement>(null);
  const [bottomPill, setBottomPill] = useState<{ left: number; width: number; ready: boolean }>({ left: 0, width: 0, ready: false });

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
  }, [measureBottomPill, path, drawer]);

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

  // Each account is offered only what its roles allow; graduate pages wait for a recorded graduation.
  const allowed = (item: Item) => {
    if (area === "shared" && item.href === "/staff") return access.isStaff;
    if (area === "shared" && item.href === "/candidate") return access.isCandidate;
    if (area === "candidate" && GRADUATE_ONLY.includes(item.href)) return access.isGraduate;
    if (area === "staff") return canOpen(item.href, access.permissions);
    return true;
  };
  const source = area === "staff" ? STAFF_LINKS : area === "candidate" ? CANDIDATE_LINKS : SHARED_LINKS;
  const groups = source.map((group) => ({ ...group, links: group.links.filter(allowed) })).filter((group) => group.links.length > 0);
  const account: Item[] = [
    ...(area === "shared" ? [] : [link("/notifications", "Notifications", "bell")]),
    link("/login", "Account & sign out", "shield"),
    link("/", "Public website", "out"),
  ];
  // The bottom bar holds the first four destinations; everything else is under More.
  const primary = groups.flatMap((group) => group.links).slice(0, 4);

  const item = (entry: Item) => (
    <Link key={entry.href} href={entry.href} title={entry.label} aria-current={path === entry.href ? "page" : undefined} onClick={() => setDrawer(false)}>
      <Icon name={entry.icon} /><span>{entry.label}</span>
    </Link>
  );
  const toggleGroup = (name: string) => setClosed((old) => {
    const next = old.includes(name) ? old.filter((entry) => entry !== name) : [...old, name];
    write("portal-nav-closed", next.join("|"));
    return next;
  });

  const portalLabel = area === "staff" ? "STAFF PORTAL" : area === "candidate" ? "CADET PORTAL" : "PMC OCS";

  return (
    <div className={`portal-chrome${collapsed ? " is-collapsed" : ""}${drawer ? " is-open" : ""}`}>
      <header className="portal-top">
        <Link className="brand" href="/" aria-label="Officer Candidate School home">
          <BrandMarks />
          <span><strong>OFFICER CANDIDATE SCHOOL</strong><small>{portalLabel}</small></span>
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
      </header>

      <div
        className={`portal-overlay${drawer ? " is-open" : ""}`}
        aria-hidden="true"
        onClick={() => setDrawer(false)}
      />

      <aside id="portal-side-drawer" className="portal-side" ref={side} aria-label="Portal navigation">
        <div className="portal-side-head">
          <Link className="portal-brand" href="/" onClick={() => setDrawer(false)}>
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
          onClick={() => { setCollapsed(!collapsed); write("portal-nav-collapsed", collapsed ? "0" : "1"); }}
        >
          <MenuIcon open={!collapsed} />
          <span>{collapsed ? "Expand menu" : "Collapse menu"}</span>
        </button>

        <nav>
          {groups.map((group) => {
            const open = !closed.includes(group.group) || group.links.some((entry) => entry.href === path);
            return (
              <div className={open ? "portal-group" : "portal-group is-closed"} key={group.group}>
                <button type="button" aria-expanded={open} onClick={() => toggleGroup(group.group)}>
                  <span>{group.group}</span>
                  <i aria-hidden="true">{open ? "−" : "+"}</i>
                </button>
                <div>{group.links.map(item)}</div>
              </div>
            );
          })}
          <div className="portal-group">
            <p>Account</p>
            <div>
              {account.map(item)}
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
        {primary.map(item)}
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
