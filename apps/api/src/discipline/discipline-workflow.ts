export type CaseStatus = "REPORTED" | "UNDER_REVIEW" | "HEARING" | "DECIDED" | "APPEALED" | "CLOSED";

const transitions: Record<CaseStatus, CaseStatus[]> = {
  REPORTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["HEARING", "DECIDED"],
  HEARING: ["DECIDED"],
  DECIDED: ["APPEALED", "CLOSED"],
  APPEALED: ["DECIDED", "CLOSED"],
  CLOSED: [],
};

export function canTransitionCase(from: CaseStatus, to: CaseStatus): boolean {
  return transitions[from]?.includes(to) ?? false;
}

export function assertDecisionSanction(type: string, details?: string | null): void {
  if (!["NO_ACTION", "WARNING", "RESTRICTION", "SUSPENSION", "DISMISSAL"].includes(type)) {
    throw new Error("Invalid disciplinary outcome.");
  }
  if (type !== "NO_ACTION" && !details?.trim()) {
    throw new Error("A written explanation is required for a disciplinary sanction.");
  }
}
