"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadSession } from "../lib/session";
import { motion } from "motion/react";
import { Icon, IconName } from "./icon";

type Link = { href: string; label: string; icon: IconName };

export const STAFF_LINKS: { group: string; links: Link[] }[] = [
  { group: "Command", links: [
    { href: "/staff", label: "Dashboard", icon: "home" },
    { href: "/staff/departments", label: "Departments", icon: "building" },
    { href: "/staff/personnel", label: "Personnel", icon: "people" },
    { href: "/staff/announcements", label: "Announcements", icon: "megaphone" },
  ] },
  { group: "Recruitment", links: [
    { href: "/staff/recruitment", label: "Recruitment cycles", icon: "calendar" },
    { href: "/staff/applications", label: "Applications", icon: "file" },
    { href: "/staff/screening", label: "Screening", icon: "target" },
  ] },
  { group: "Academics", links: [
    { href: "/staff/academics", label: "Academic catalog", icon: "book" },
    { href: "/staff/degree-applications", label: "Degree admissions", icon: "cap" },
    { href: "/staff/cor", label: "Registration (COR)", icon: "shield" },
    { href: "/staff/degree-transcripts", label: "Transcripts", icon: "file" },
  ] },
  { group: "Operations", links: [
    { href: "/staff/attendance", label: "Attendance", icon: "check" },
    { href: "/staff/discipline", label: "Discipline", icon: "scale" },
    { href: "/staff/logistics", label: "Logistics", icon: "box" },
    { href: "/staff/graduation", label: "Graduation", icon: "award" },
    { href: "/staff/alumni", label: "Alumni", icon: "people" },
  ] },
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
  const [access, setAccess] = useState({ staff: false, candidate: false, graduate: false });
  useEffect(() => {
    void loadSession().then((session) => {
      if (session.state === "signed-in") setAccess({ staff: session.isStaff, candidate: session.isCandidate, graduate: session.isGraduate });
    });
  }, []);
  // Each account is offered only the portals its roles allow; graduate pages wait for a recorded graduation.
  const allowed = (link: Link) => {
    if (area === "shared" && link.href === "/staff") return access.staff;
    if (area === "shared" && link.href === "/candidate") return access.candidate;
    if (area === "candidate" && GRADUATE_ONLY.includes(link.href)) return access.graduate;
    return true;
  };
  const source = area === "staff" ? STAFF_LINKS : area === "candidate" ? CANDIDATE_LINKS : SHARED_LINKS;
  const groups = source.map((group) => ({ ...group, links: group.links.filter(allowed) }));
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
