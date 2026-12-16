type Booking = { kind: string; status: string; startDate: string; endDate: string; dayParts?: Record<string, string> };

export function leaveAvailability(date: string, requests: Booking[], workingDay = true) {
  let first = workingDay, second = workingDay;
  for (const request of requests) {
    if (request.kind !== "leave" || !["Awaiting approval", "Pending", "Approved"].includes(request.status)) continue;
    const parts = request.dayParts ?? {};
    const part = parts[date] ?? (!Object.keys(parts).length && request.startDate <= date && date <= request.endDate ? "full" : undefined);
    if (["full", "first", "quarter_first"].includes(part ?? "")) first = false;
    if (["full", "second", "quarter_second"].includes(part ?? "")) second = false;
  }
  return { first, second, full: first && second, disabled: !first && !second,
    reason: !workingDay ? "Non-working day" : !first && !second ? "Already booked" : !first ? "First half already booked" : !second ? "Second half already booked" : "" };
}
