export function notificationDestination(requestType: "leave" | "comp-off" | "attendance", needsAction: boolean, canReviewApprovals: boolean, isAdmin: boolean) {
  if (requestType === "attendance") return needsAction && isAdmin ? "Approvals" : "Attendance";
  return needsAction && canReviewApprovals ? "Approvals" : "Leave & holidays";
}

export function emailRequestDestination(ownerId: string, accountId: string) {
  return ownerId === accountId ? "Leave & holidays" : "Approvals";
}
