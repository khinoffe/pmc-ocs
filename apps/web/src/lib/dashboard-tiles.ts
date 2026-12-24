import type { Summary, Tile } from "../components/bento";

const count = (value: number, some: string, none: string): Summary => ({ value: String(value), note: value ? some : none });
const words = (value: string) => value.replace(/_/g, " ").toLowerCase();

export function sumCounts(rows: { count: number }[]): number {
  return rows.reduce((total, row) => total + (Number.isFinite(row.count) ? row.count : 0), 0);
}

const ACTIVE_SESSION_STATUSES = ["SCHEDULED", "UPCOMING", "ONGOING", "ENDING_SOON"];

const exams = (rows: { inProgress?: boolean }[]) =>
  count(rows.length, rows.some((row) => row.inProgress) ? "One is in progress. Resume it now." : "Ready to take", "No examination is open");

const results = (rows: { held: boolean }[]) => {
  const held = rows.filter((row) => row.held).length;
  return { value: String(rows.length - held), note: held ? `${held} waiting for release` : rows.length ? "Results available" : "No results yet" };
};

const enrollment = (rows: { status: string; program: { code: string; name: string } }[]) => {
  const current = rows.find((row) => row.status === "ACTIVE") ?? rows[0];
  return current ? { value: current.program.code, note: `${current.program.name} · ${words(current.status)}` } : { value: "None", note: "No program enrollment yet" };
};

const attendanceRate = (data: { totals?: { sessions: number; present: number; late: number; absent: number; excused: number } }) => {
  const t = data?.totals;
  if (!t || t.sessions === 0) return { value: "—", note: "No recorded sessions yet" };
  const attended = t.present + t.late;
  const pct = Math.round((attended / t.sessions) * 100);
  return { value: `${pct}%`, note: `${t.present} present · ${t.late} late · ${t.absent} absent` };
};

const nextSession = (data: { serverTime?: string; entries?: { session?: { title?: string; startsAt?: string; status?: string } }[] }) => {
  const now = data?.serverTime ? new Date(data.serverTime).getTime() : Date.now();
  const upcoming = (data?.entries ?? [])
    .map((entry) => entry.session)
    .filter((s): s is { title: string; startsAt: string; status: string } => Boolean(s?.startsAt && s?.status && ACTIVE_SESSION_STATUSES.includes(s.status)))
    .filter((s) => new Date(s.startsAt).getTime() >= now - 60 * 60 * 1000)
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
  if (!upcoming) return { value: "None", note: "No upcoming session scheduled" };
  const when = new Date(upcoming.startsAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return { value: when, note: upcoming.title };
};

const upcomingSessions = (rows: { title: string; startsAt: string; status: string }[]) => {
  const active = rows.filter((row) => ACTIVE_SESSION_STATUSES.includes(row.status));
  if (!active.length) return { value: "0", note: "No upcoming or active sessions" };
  const next = active
    .slice()
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0];
  const when = next ? new Date(next.startsAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  return { value: String(active.length), note: next ? `Next: ${next.title} · ${when}` : "Active sessions scheduled" };
};

const unread = (data: { count: number }) => count(data.count, "Unread", "Nothing new");

export const CANDIDATE_TILES: Tile[] = [
  { label: "Enrollment", href: "/candidate/transcript", icon: "cap", path: "/degree/enrollments/mine", read: enrollment, featured: true, span: "lg" },
  { label: "Open examinations", href: "/candidate/exams", icon: "target", path: "/screening/candidate/exams", read: exams, span: "sm" },
  { label: "Exam results", href: "/candidate/exams", icon: "award", path: "/screening/candidate/results", read: results, span: "sm" },
  { label: "Attendance", href: "/candidate/attendance", icon: "check", path: "/attendance/me", read: attendanceRate, span: "sm" },
  { label: "Next session", href: "/candidate/attendance", icon: "calendar", path: "/attendance/me", read: nextSession, span: "sm" },
  { label: "Notifications", href: "/notifications", icon: "bell", path: "/notifications/unread-count", read: unread, span: "sm" },
];

// Handoffs where the next step belongs to one of this account's offices.
const waiting = (data: { offices: string[]; items: { status: string; fromOffice: string; toOffice: string }[] }) =>
  count(
    data.items.filter((item) =>
      (["SUBMITTED", "RECEIVED", "IN_PROGRESS"].includes(item.status) && data.offices.includes(item.toOffice))
      || (item.status === "RETURNED" && data.offices.includes(item.fromOffice)),
    ).length,
    "Waiting on your office",
    "Nothing waiting on your office",
  );

const decisions = (data: { awaitingCommandDecision: number }) =>
  count(data.awaitingCommandDecision, "Major cases to decide", "No case is waiting");

export const STAFF_TILES: (Tile & { page: string })[] = [
  { page: "/staff/handoffs", label: "Office handoffs", href: "/staff/handoffs", icon: "out", path: "/handoffs", read: waiting, featured: true, wide: true },
  { page: "/staff/attendance", label: "Upcoming sessions", href: "/staff/attendance", icon: "calendar", path: "/attendance/sessions", read: upcomingSessions },
  { page: "/staff/command", label: "Command decisions", href: "/staff/discipline", icon: "scale", path: "/command/overview", read: decisions },
  { page: "/staff", label: "Notifications", href: "/notifications", icon: "bell", path: "/notifications/unread-count", read: unread },
];
