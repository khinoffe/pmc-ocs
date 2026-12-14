/**
 * Shared contracts and validation schemas for the PMC OCS platform.
 * Add cross-application contracts here; keep business authorization in the API.
 */

export const PLATFORM_NAME = "PMC | Officer Candidate School Management System" as const;

export const APPLICATION_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "FOR_CORRECTION",
  "FOR_EXAMINATION",
  "EXAMINATION_COMPLETED",
  "PASSED",
  "FAILED",
  "FINAL_APPLICATION",
  "FOR_INTERVIEW",
  "FOR_SELECTION_BOARD",
  "ACCEPTED",
  "REJECTED",
  "WAITLISTED"
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
