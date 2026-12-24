"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { canOpen, OFFICES } from "../lib/offices";
import { BrandMarks } from "./brand";
import { Icon, IconName } from "./icon";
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

// Rendered once by the portal layout, so it stays in place while pages change.
export function PortalNav({ area }: { area: Area }) {
  const path = (usePathname() ?? "").replace(/\/$/, "");
  const session = useSession();
  const access = session?.state === "signed-in" ? session : { isStaff: false, isCandidate: false, isGraduate: false, permissions: [] as string[] };
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [closed, setClosed] = useState<string[]>([]);
  const side = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setCollapsed(read("portal-nav-collapsed") === "1");
    setClosed((read("portal-nav-closed") ?? "").split("|").filter(Boolean));
  }, []);
  useEffect(() => { setDrawer(false); side.current?.querySelector("[aria-current=page]")?.scrollIntoView({ block: "nearest" }); }, [path]);
  useEffect(() => {
    if (!drawer) return;
    const back = opener.current;
    closer.current?.focus();
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setDrawer(false); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; back?.focus(); };
  }, [drawer]);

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

  return (
    <div className={`portal-chrome${collapsed ? " is-collapsed" : ""}${drawer ? " is-open" : ""}`}>
      <header className="portal-top"><Link className="brand" href="/"><BrandMarks /><span><strong>OFFICER CANDIDATE SCHOOL</strong></span></Link></header>
      {drawer && <div className="portal-overlay" onClick={() => setDrawer(false)} />}
      <aside className="portal-side" ref={side} aria-label="Portal navigation">
        <Link className="portal-brand" href="/"><BrandMarks /><span>{area === "staff" ? "STAFF PORTAL" : area === "candidate" ? "CADET PORTAL" : "PMC OCS"}</span></Link>
        <button type="button" className="portal-collapse" aria-pressed={collapsed} title={collapsed ? "Expand menu" : "Collapse menu"} onClick={() => { setCollapsed(!collapsed); write("portal-nav-collapsed", collapsed ? "0" : "1"); }}><Icon name="menu" /><span>Collapse menu</span></button>
        <button type="button" className="portal-close" ref={closer} onClick={() => setDrawer(false)}>Close menu</button>
        <nav>
          {groups.map((group) => {
            const open = !closed.includes(group.group) || group.links.some((entry) => entry.href === path);
            return <div className={open ? "portal-group" : "portal-group is-closed"} key={group.group}>
              <button type="button" aria-expanded={open} onClick={() => toggleGroup(group.group)}>{group.group}<i aria-hidden="true">{open ? "−" : "+"}</i></button>
              <div>{group.links.map(item)}</div>
            </div>;
          })}
          <div className="portal-group"><p>Account</p><div>{account.map(item)}</div></div>
        </nav>
      </aside>
      <nav className="portal-bottom" aria-label="Main sections">
        {primary.map(item)}
        <button type="button" ref={opener} aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /><span>More</span></button>
      </nav>
    </div>
  );
}
