export const EXPENSE_CATEGORIES = [
  'Ingredients', 'Packaging', 'Courier & Delivery', 'Marketing',
  'Equipment', 'Salaries', 'Rent & Utilities', 'Other',
];

const MAX_AMOUNT = 10_000_000;

/** "2026-12-10" → UTC midnight, or null if it isn't a real calendar date. */
export function parseExpenseDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
}

export function validateExpense(body: Record<string, unknown>) {
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 200) : '';
  const amount = typeof body.amount === 'number' ? Math.round(body.amount * 100) / 100 : NaN;
  const date = parseExpenseDate(body.date);

  if (!description) return { error: 'Enter what the expense was for' };
  if (!(amount > 0 && amount <= MAX_AMOUNT)) return { error: 'Enter a valid amount' };
  if (!date) return { error: 'Choose a valid date' };

  const category = EXPENSE_CATEGORIES.includes(body.category as string) ? body.category as string : 'Other';
  return { data: { description, amount, category, date } };
}
