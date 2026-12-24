import type { Tile } from "../components/bento";

const count = (value: number, some: string, none: string) => ({ value: String(value), note: value ? some : none });
const words = (value: string) => value.replace(/_/g, " ").toLowerCase();

const exams = (rows: { inProgress?: boolean }[]) => count(rows.length, rows.some((row) => row.inProgress) ? "One is in progress. Resume it now." : "Ready to take", "No examination is open");
const results = (rows: { held: boolean }[]) => {
  const held = rows.filter((row) => row.held).length;
  return { value: String(rows.length - held), note: held ? `${held} waiting for release` : rows.length ? "Results available" : "No results yet" };
};
const enrollment = (rows: { status: string; program: { code: string; name: string } }[]) => {
  const current = rows.find((row) => row.status === "ACTIVE") ?? rows[0];
  return current ? { value: current.program.code, note: `${current.program.name} · ${words(current.status)}` } : { value: "None", note: "No program enrollment yet" };
};
const unread = (data: { count: number }) => count(data.count, "Unread", "Nothing new");

export const CANDIDATE_TILES: Tile[] = [
  { label: "Enrollment", href: "/candidate/transcript", icon: "cap", path: "/degree/enrollments/mine", read: enrollment, wide: true },
  { label: "Open examinations", href: "/candidate/exams", icon: "target", path: "/screening/candidate/exams", read: exams },
  { label: "Exam results", href: "/candidate/exams", icon: "award", path: "/screening/candidate/results", read: results },
  { label: "Notifications", href: "/notifications", icon: "bell", path: "/notifications/unread-count", read: unread, wide: true },
];

// Handoffs where the next step belongs to one of this account's offices.
const waiting = (data: { offices: string[]; items: { status: string; fromOffice: string; toOffice: string }[] }) => count(data.items.filter((item) =>
  (["SUBMITTED", "RECEIVED", "IN_PROGRESS"].includes(item.status) && data.offices.includes(item.toOffice))
  || (item.status === "RETURNED" && data.offices.includes(item.fromOffice))).length, "Waiting on your office", "Nothing waiting on your office");
const decisions = (data: { awaitingCommandDecision: number }) => count(data.awaitingCommandDecision, "Major cases to decide", "No case is waiting");

export const STAFF_TILES: (Tile & { page: string })[] = [
  { page: "/staff/handoffs", label: "Office handoffs", href: "/staff/handoffs", icon: "out", path: "/handoffs", read: waiting, wide: true },
  { page: "/staff/command", label: "Command decisions", href: "/staff/discipline", icon: "scale", path: "/command/overview", read: decisions },
  { page: "/staff", label: "Notifications", href: "/notifications", icon: "bell", path: "/notifications/unread-count", read: unread },
];
