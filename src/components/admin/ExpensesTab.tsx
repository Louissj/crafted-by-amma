'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { EXPENSE_CATEGORIES } from '@/lib/expenses';

type Expense = { id: string; description: string; amount: number; category: string; date: string };

const inputCls = 'w-full min-w-0 px-3.5 py-2.5 rounded-xl text-sm bg-white/[.04] border border-white/[.08] text-white outline-none focus:border-brass/40 placeholder:text-white/25';
const optionStyle = { background: '#1A2A14', color: '#E8DEB0' };
const cardStyle = { background: 'rgba(15,24,10,0.8)', boxShadow: '0 8px 30px rgba(0,0,0,0.3)' };

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const emptyForm = () => ({ description: '', amount: '', category: EXPENSE_CATEGORIES[0], date: today() });

export default function ExpensesTab({ showToast }: { showToast: (message: string, type?: 'success' | 'error') => void }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [month, setMonth] = useState(() => today().slice(0, 7)); // '' = all time
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const fetchExpenses = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/expenses${month ? `?month=${month}` : ''}`, { signal });
      if (!res.ok) throw new Error();
      setExpenses(await res.json());
    } catch {
      if (signal?.aborted) return;
      setExpenses([]);
      showToast('Failed to load expenses', 'error');
    }
    setLoading(false);
  // showToast is recreated on every parent render; depending on it would refetch in a loop
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  useEffect(() => {
    const controller = new AbortController();
    fetchExpenses(controller.signal);
    return () => controller.abort();
  }, [fetchExpenses]);

  const resetForm = () => { setEditingId(null); setForm(emptyForm()); };

  const startEdit = (e: Expense) => {
    setEditingId(e.id);
    setForm({ description: e.description, amount: String(e.amount), category: e.category, date: e.date.slice(0, 10) });
    document.getElementById('expense-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const save = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(editingId ? `/api/expenses/${editingId}` : '/api/expenses', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, amount: parseFloat(form.amount) }),
      });
      const data = await res.json();
      if (!res.ok) { showToast(data.error || 'Failed to save expense', 'error'); return; }
      showToast(editingId ? 'Expense updated!' : 'Expense added!');
      resetForm();
      // Show the month the expense landed in, so it never seems to vanish
      const savedMonth = form.date.slice(0, 7);
      if (month && month !== savedMonth) setMonth(savedMonth);
      else await fetchExpenses();
    } catch {
      showToast('Failed to save expense', 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (e: Expense) => {
    if (!confirm(`Delete "${e.description}" (${rupees(e.amount)})?`)) return;
    const res = await fetch(`/api/expenses/${e.id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) { showToast('Failed to delete expense', 'error'); return; }
    if (editingId === e.id) resetForm();
    showToast('Expense deleted');
    await fetchExpenses();
  };

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const byCategory = Object.entries(
    expenses.reduce<Record<string, number>>((acc, e) => ({ ...acc, [e.category]: (acc[e.category] || 0) + e.amount }), {})
  ).sort(([, a], [, b]) => b - a);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="p-4 md:p-6 max-w-3xl">
      <div className="mb-6">
        <h2 className="font-display text-xl font-bold text-white">Expenses</h2>
        <p className="text-sm text-white/30 mt-0.5">Record what you spend to run the business.</p>
      </div>

      {/* Add / edit form */}
      <form id="expense-form" onSubmit={save} className="rounded-2xl p-5 border border-white/[.07] mb-5" style={cardStyle}>
        <h3 className="text-sm font-bold text-white/80 mb-3">{editingId ? 'Edit Expense' : 'Add Expense'}</h3>
        <div className="grid grid-cols-2 gap-3">
          <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            required maxLength={200} aria-label="Description" placeholder="What was it for? *" className={`col-span-2 ${inputCls}`} />
          <input type="number" min="0.01" step="0.01" inputMode="decimal" value={form.amount}
            onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
            required aria-label="Amount" placeholder="Amount ₹ *" className={inputCls} />
          <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
            required aria-label="Date" className={inputCls} style={{ colorScheme: 'dark' }} />
          <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
            aria-label="Category" className={`col-span-2 ${inputCls}`}>
            {EXPENSE_CATEGORIES.map(c => <option key={c} value={c} style={optionStyle}>{c}</option>)}
          </select>
        </div>
        <div className="flex gap-2 mt-3">
          <button type="submit" disabled={saving}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold disabled:opacity-40 transition-all"
            style={{ background: 'linear-gradient(135deg,#C8B44A,#D4942A)', color: '#0D1A09' }}>
            {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Expense'}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white/50 border border-white/[.08]">
              Cancel
            </button>
          )}
        </div>
      </form>

      {/* Month filter + totals */}
      <div className="rounded-2xl p-5 border border-white/[.07] mb-5" style={cardStyle}>
        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div>
            <p className="text-sm text-white/40">{month ? 'Total for the month' : 'Total, all time'}</p>
            <p className="font-display text-2xl font-bold" style={{ color: '#C8B44A' }}>{loading ? '…' : rupees(total)}</p>
          </div>
          <div className="flex gap-2">
            <input type="month" value={month} onChange={e => setMonth(e.target.value)} aria-label="Month"
              className={inputCls} style={{ colorScheme: 'dark' }} />
            <button type="button" onClick={() => setMonth(month ? '' : today().slice(0, 7))}
              className="px-3.5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap border border-white/[.08]"
              style={{ color: '#C8B44A' }}>
              {month ? 'All time' : 'This month'}
            </button>
          </div>
        </div>
        {!loading && byCategory.length > 0 && (
          <div className="mt-4 pt-3 border-t border-white/[.06] space-y-1.5">
            {byCategory.map(([category, amount]) => (
              <div key={category} className="flex justify-between text-sm">
                <span className="text-white/50">{category}</span>
                <span className="font-semibold text-white/70">{rupees(amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-12 text-white/30 text-sm">Loading expenses…</div>
      ) : expenses.length === 0 ? (
        <div className="text-center py-12 text-white/30 text-sm">No expenses recorded{month ? ' for this month' : ' yet'}</div>
      ) : (
        <div className="rounded-2xl border border-white/[.07] divide-y divide-white/[.05] overflow-hidden" style={cardStyle}>
          {expenses.map(e => (
            <div key={e.id} className="px-4 py-3.5 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white/85 break-words">{e.description}</p>
                <p className="text-sm text-white/35 mt-0.5">
                  {new Date(e.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })} · {e.category}
                </p>
              </div>
              <span className="text-sm font-bold flex-shrink-0" style={{ color: '#C8B44A' }}>{rupees(e.amount)}</span>
              <button onClick={() => startEdit(e)} title="Edit expense" aria-label={`Edit ${e.description}`}
                className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ background: 'rgba(200,180,74,0.1)', border: '1px solid rgba(200,180,74,0.2)' }}>✏️</button>
              <button onClick={() => remove(e)} title="Delete expense" aria-label={`Delete ${e.description}`}
                className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ background: 'rgba(239,68,68,0.1)', color: 'rgba(239,68,68,0.8)', border: '1px solid rgba(239,68,68,0.18)' }}>🗑</button>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
