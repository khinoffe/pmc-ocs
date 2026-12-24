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
