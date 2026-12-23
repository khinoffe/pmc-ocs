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

export function PortalNav({ area }: { area: "staff" | "candidate" | "shared" }) {
  const path = (usePathname() ?? "").replace(/\/$/, "");
  const [isStaff, setIsStaff] = useState(false);
  useEffect(() => {
    if (area !== "shared") return;
    void loadSession().then((session) => setIsStaff(session.state === "signed-in" && session.isStaff));
  }, [area]);
  // Staff links are only offered to staff accounts.
  const shared = SHARED_LINKS.map((group) => ({ ...group, links: group.links.filter((link) => isStaff || !link.href.startsWith("/staff")) }));
  const groups = area === "staff" ? STAFF_LINKS : area === "candidate" ? CANDIDATE_LINKS : shared;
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
