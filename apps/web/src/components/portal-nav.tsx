"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { canOpen, OFFICES } from "../lib/offices";
import { loadSession } from "../lib/session";
import { motion } from "motion/react";
import { Icon, IconName } from "./icon";

type Link = { href: string; label: string; icon: IconName };

const link = (href: string, label: string, icon: IconName): Link => ({ href, label, icon });

// One group per office; accounts only see the groups their permissions reach.
export const STAFF_LINKS: { group: string; links: Link[] }[] = [
  { group: "Command", links: [link("/staff", "Dashboard", "home"), link("/staff/search", "Search", "target")] },
  { group: OFFICES.OPAA, links: [
    link("/staff/applications", "Applications", "file"),
    link("/staff/screening", "Screening", "target"),
    link("/staff/recruitment", "Recruitment cycles", "calendar"),
    link("/staff/degree-applications", "Degree admissions", "cap"),
    link("/staff/cor", "Registration (COR)", "shield"),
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
    link("/staff/degree-transcripts", "Transcripts", "file"),
    link("/staff/attendance", "Attendance", "check"),
  ] },
  { group: OFFICES.ODPA, links: [link("/staff/discipline", "Discipline", "scale")] },
];

const CANDIDATE_LINKS: { group: string; links: Link[] }[] = [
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

const SHARED_LINKS: { group: string; links: Link[] }[] = [
  { group: "Portals", links: [
    { href: "/staff", label: "Staff workspace", icon: "building" },
    { href: "/candidate", label: "Candidate portal", icon: "people" },
    { href: "/notifications", label: "Notifications", icon: "bell" },
  ] },
];

const GRADUATE_ONLY = ["/candidate/graduation", "/candidate/alumni"];

export function PortalNav({ area }: { area: "staff" | "candidate" | "shared" }) {
  const path = (usePathname() ?? "").replace(/\/$/, "");
  const [access, setAccess] = useState({ staff: false, candidate: false, graduate: false, permissions: [] as string[] });
  useEffect(() => {
    void loadSession().then((session) => {
      if (session.state === "signed-in") setAccess({ staff: session.isStaff, candidate: session.isCandidate, graduate: session.isGraduate, permissions: session.permissions });
    });
  }, []);
  // Each account is offered only the portals its roles allow; graduate pages wait for a recorded graduation.
  const allowed = (link: Link) => {
    if (area === "shared" && link.href === "/staff") return access.staff;
    if (area === "shared" && link.href === "/candidate") return access.candidate;
    if (area === "candidate" && GRADUATE_ONLY.includes(link.href)) return access.graduate;
    if (area === "staff") return canOpen(link.href, access.permissions);
    return true;
  };
  const source = area === "staff" ? STAFF_LINKS : area === "candidate" ? CANDIDATE_LINKS : SHARED_LINKS;
  const groups = source.map((group) => ({ ...group, links: group.links.filter(allowed) })).filter((group) => group.links.length > 0);
  const end: Link[] = [
    ...(area === "shared" ? [] : [{ href: "/notifications", label: "Notifications", icon: "bell" as const }]),
    { href: "/login", label: "Account & sign out", icon: "shield" },
    { href: "/", label: "Public website", icon: "out" },
  ];
  const item = (link: Link) => (
    <a key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined}><Icon name={link.icon} />{link.label}</a>
  );
  const [open, setOpen] = useState(false);
  return (
    <>
    <button type="button" className="menu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="menu" /> Menu</button>
    <motion.div className={open ? "staff-nav is-open" : "staff-nav"} aria-label="Portal navigation" initial={false} animate={open ? { opacity: [0, 1], y: [-8, 0] } : { opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      {groups.map((group) => <div className="nav-group" key={group.group}><span>{group.group}</span>{group.links.map(item)}</div>)}
      <div className="nav-group"><span>Account</span>{end.map(item)}</div>
    </motion.div>
    </>
  );
}
