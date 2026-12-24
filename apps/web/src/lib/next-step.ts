// What a degree application status means and who acts next. Statuses come from the saved record.
export function nextStep(status: string): string {
  switch (status) {
    case "DRAFT": return "Not submitted yet. Upload any required documents, then press Submit for review. Staff cannot see a draft.";
    case "SUBMITTED": return "Submitted. Waiting for the Office of Personnel and Administrative Affairs (OPAA) to review it.";
    case "UNDER_REVIEW": return "OPAA is reviewing it. No action is needed from you.";
    case "FOR_CORRECTION": return "Returned to you. Read the note, correct the documents, then submit again.";
    case "APPROVED": return "Approved and enrolled. Your Certificate of Registration appears under My COR once the registrar issues it.";
    case "REJECTED": return "Not approved. You may start a new application.";
    default: return "";
  }
}

// Same for recruitment applications. The portal cannot edit a submitted application.
export function recruitmentNextStep(status: string): string {
  switch (status) {
    case "SUBMITTED": return "Submitted. Waiting for recruitment staff to review it.";
    case "UNDER_REVIEW": return "Recruitment staff are reviewing it. No action is needed from you.";
    case "FOR_CORRECTION": return "Marked for correction. Contact recruitment staff. Do not submit a second application.";
    case "FOR_EXAMINATION": return "Cleared for the entrance examination. Open Entrance examinations when your exam is published.";
    case "EXAMINATION_COMPLETED": return "Examination received. Waiting for the result to be recorded.";
    case "PASSED": return "You passed the examination. Wait for staff to open your final application.";
    case "FAILED": return "You did not pass the examination. You may apply again while recruitment is open.";
    case "FINAL_APPLICATION": return "In final application review.";
    case "FOR_INTERVIEW": return "Cleared for interview. Watch your notifications for the schedule.";
    case "FOR_SELECTION_BOARD": return "Waiting for the selection board.";
    case "ACCEPTED": return "Accepted. Staff will advise your next step.";
    case "WAITLISTED": return "Waitlisted. You will be notified if this changes.";
    case "REJECTED": return "Not approved. You may apply again while recruitment is open.";
    default: return "";
  }
}
