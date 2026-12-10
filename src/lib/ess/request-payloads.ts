export function expenseClaimPayload(date: string, category: string, amount: string, note: string) {
  const value = Number(amount);
  if (!date || !category || !note.trim()) throw new Error("Enter the bill date, category and details.");
  if (!Number.isFinite(value) || value <= 0) throw new Error("Enter an amount greater than zero.");
  return { date, category, amount: value, note: note.trim() };
}

export function overtimePayload(date: string, hours: string, reason: string) {
  const value = Number(hours);
  if (!date || !reason.trim()) throw new Error("Enter the date and reason.");
  if (!Number.isFinite(value) || value <= 0 || value > 16) throw new Error("Enter more than 0 and up to 16 overtime hours.");
  return { date, hours: value, reason: reason.trim() };
}