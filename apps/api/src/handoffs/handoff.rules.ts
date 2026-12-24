import type { HandoffStatus } from "../generated/prisma";

export const HANDOFF_OFFICES = ["OPAA", "OTAA", "ODPA", "COMMAND"] as const;
export type HandoffOffice = (typeof HANDOFF_OFFICES)[number];
export const LINKED_TYPES = ["APPLICATION", "PERSONNEL", "DISCIPLINE_CASE"] as const;
export type LinkedType = (typeof LINKED_TYPES)[number];
export const HANDOFF_ACTIONS = ["receive", "start", "complete", "return", "resubmit", "cancel"] as const;
export type HandoffAction = (typeof HANDOFF_ACTIONS)[number];

// Office membership. discipline.read is deliberately not used: candidates hold it for their own cases.
const MEMBERSHIP: Record<HandoffOffice, string[]> = {
  OPAA: ["applications.review", "registration.manage", "personnel.manage", "recruitment.manage", "cor.manage"],
  OTAA: ["training.manage", "grades.manage", "attendance.manage"],
  ODPA: ["discipline.assign", "discipline.investigate"],
  COMMAND: ["discipline.command.review"],
};

export function officesOf(permissions: ReadonlySet<string>): HandoffOffice[] {
  return HANDOFF_OFFICES.filter((office) => MEMBERSHIP[office].some((key) => permissions.has(key)));
}

export function membershipPermissions(office: HandoffOffice) { return MEMBERSHIP[office]; }

// Admission stages at which an application has reached examination or academic work.
export const OTAA_APPLICATION_STAGES = ["FOR_EXAMINATION", "EXAMINATION_COMPLETED", "PASSED", "FINAL_APPLICATION", "FOR_INTERVIEW", "FOR_SELECTION_BOARD", "ACCEPTED"];

const TRANSITIONS: Record<HandoffAction, { side: "from" | "to"; from: HandoffStatus[]; to: HandoffStatus; needsNote?: boolean }> = {
  receive: { side: "to", from: ["SUBMITTED"], to: "RECEIVED" },
  start: { side: "to", from: ["RECEIVED"], to: "IN_PROGRESS" },
  complete: { side: "to", from: ["RECEIVED", "IN_PROGRESS"], to: "COMPLETED", needsNote: true },
  return: { side: "to", from: ["SUBMITTED", "RECEIVED", "IN_PROGRESS"], to: "RETURNED", needsNote: true },
  resubmit: { side: "from", from: ["RETURNED"], to: "SUBMITTED", needsNote: true },
  cancel: { side: "from", from: ["SUBMITTED", "RETURNED"], to: "CANCELLED", needsNote: true },
};

export function transition(action: HandoffAction) { return TRANSITIONS[action]; }

export function allowedActions(record: { status: HandoffStatus; fromOffice: string; toOffice: string }, offices: readonly string[]): HandoffAction[] {
  return HANDOFF_ACTIONS.filter((action) => {
    const rule = TRANSITIONS[action];
    return rule.from.includes(record.status) && offices.includes(rule.side === "to" ? record.toOffice : record.fromOffice);
  });
}

export function nextAction(status: HandoffStatus, fromOffice: string, toOffice: string) {
  if (status === "SUBMITTED") return `${toOffice} to receive`;
  if (status === "RECEIVED") return `${toOffice} to start work`;
  if (status === "IN_PROGRESS") return `${toOffice} to complete or return`;
  if (status === "RETURNED") return `${fromOffice} to correct and resubmit`;
  return "None";
}
