import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { getAuthUser } from '@/lib/auth';
import { parseExpenseDate, validateExpense } from '@/lib/expenses';

export const dynamic = 'force-dynamic';

// GET /api/expenses?month=YYYY-MM — admin only; omit month for everything
export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const month = new URL(req.url).searchParams.get('month');
  let where = {};
  if (month) {
    const start = parseExpenseDate(`${month}-01`);
    if (!start) return NextResponse.json({ error: 'Invalid month' }, { status: 400 });
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    where = { date: { gte: start, lt: end } };
  }

  try {
    const expenses = await prisma.expense.findMany({ where, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] });
    return NextResponse.json(expenses);
  } catch (error) {
    console.error('Expenses fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch expenses' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const result = validateExpense(await req.json());
    if (!result.data) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json(await prisma.expense.create({ data: result.data }), { status: 201 });
  } catch (error) {
    console.error('Expense create error:', error);
    return NextResponse.json({ error: 'Failed to add expense' }, { status: 500 });
  }
}
