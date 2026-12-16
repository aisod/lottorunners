/** Plain-language status for an account deletion request, for every stage the server can report. */
export function deletionStatusMessage(status: string) {
  switch (status) {
    case "requested":
      return "Your deletion request was received.";
    case "review":
      return "Operations is reviewing open activity.";
    case "processing":
    case "freezing":
    case "cleanup_running":
      return "Your account is being closed. Sign-in and new bookings are paused.";
    case "retry_needed":
      return "A step in closing your account did not finish. We will try again. Your account stays paused.";
    case "account_removed_retention_pending":
    case "complete":
      return "Your account has been removed. Some records are kept for the legal retention period.";
    default:
      return "Your deletion request is in progress.";
  }
}
