export function addMonthsToIso(value: string, months: number) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return "";
  const targetMonth = month - 1 + months;
  const targetYear = year + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

function addDaysToIso(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function rightToWorkFollowUpDue(checkDate: string, expiryDate: string, reminderDays: string[]) {
  const renewalDate = checkDate ? addMonthsToIso(checkDate, 3) : "";
  const configuredDays = reminderDays.map(Number).filter(Number.isFinite);
  const firstExpiryReminder = expiryDate && configuredDays.length
    ? addDaysToIso(expiryDate, -Math.max(...configuredDays))
    : "";
  return [renewalDate, firstExpiryReminder].filter(Boolean).sort()[0] ?? "";
}
