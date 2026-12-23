"use client";

import { useEffect, useState } from "react";

export type Timing = { startsAt: string; endsAt: string | null; warningMinutes: number | null; cancelledAt: string | null };

function span(ms: number) {
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const clock = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return days ? `${days}d ${clock}` : clock;
}

// Difference between the server clock and this device, so a wrong device clock cannot change the countdown.
export function useServerNow(serverTime: string | undefined) {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (serverTime) setOffset(new Date(serverTime).getTime() - Date.now()); }, [serverTime]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  return now + offset;
}

export function clockState(session: Timing, now: number): { status: string; label: string; closed: boolean } {
  const start = new Date(session.startsAt).getTime();
  const end = session.endsAt ? new Date(session.endsAt).getTime() : null;
  const warning = (session.warningMinutes ?? 0) * 60_000;
  if (session.cancelledAt) return { status: "Cancelled", label: "", closed: true };
  if (now < start) return { status: start - now <= warning ? "Upcoming" : "Scheduled", label: `starts in ${span(start - now)}`, closed: false };
  if (end === null) return { status: "Ongoing", label: "no end time set", closed: false };
  if (now >= end) return { status: "Locked", label: "", closed: true };
  return { status: end - now <= warning ? "Ending Soon" : "Ongoing", label: `ends in ${span(end - now)}`, closed: false };
}

export function SessionClock({ session, now }: { session: Timing; now: number }) {
  const state = clockState(session, now);
  return <><span className="status-pill">{state.status}</span>{state.label && <small>{state.label}</small>}</>;
}
