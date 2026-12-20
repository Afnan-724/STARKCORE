import React, { useState } from 'react';
import {
  Activity,
  Pencil,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { BudgetItem, JournalEntryItem, TransactionItem } from '../types/starkcore';

interface FinanceProps {
  transactions: TransactionItem[];
  budgets: BudgetItem[];
  onCreateTransaction: (payload: {
    type: string;
    amount: number;
    category: string;
    description: string;
    txDate: string;
  }) => Promise<void>;
  onDeleteTransaction: (id: number) => Promise<void>;
  onCreateBudget: (category: string, monthlyLimit: number) => Promise<void>;
  onDeleteBudget: (id: number) => Promise<void>;
}

const CHART_COLORS = ['#f59e0b', '#dc2626', '#22d3ee', '#a855f7', '#10b981', '#fb923c'];

export const FinanceModule: React.FC<FinanceProps> = ({
  transactions,
  budgets,
  onCreateTransaction,
  onDeleteTransaction,
  onCreateBudget,
  onDeleteBudget,
}) => {
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [description, setDescription] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));

  const [budgetCat, setBudgetCat] = useState('');
  const [budgetLimit, setBudgetLimit] = useState('');

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpenses = transactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const netBalance = totalIncome - totalExpenses;
  const savingsRate =
    totalIncome > 0 ? Math.max(0, Math.round((netBalance / totalIncome) * 100)) : 0;

  const spendByCategory = transactions
    .filter((t) => t.type === 'expense')
    .reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + t.amount;
      return acc;
    }, {});

  const categoryEntries = Object.entries(spendByCategory).sort((a, b) => b[1] - a[1]);

  // SVG Donut calculation
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;
  const donutSegments = categoryEntries.map(([cat, sum], idx) => {
    const ratio = totalExpenses > 0 ? sum / totalExpenses : 0;
    const strokeDasharray = `${ratio * circumference} ${circumference}`;
    const strokeDashoffset = -cumulativeOffset;
    cumulativeOffset += ratio * circumference;
    return {
      cat,
      sum,
      pct: Math.round(ratio * 100),
      color: CHART_COLORS[idx % CHART_COLORS.length],
      strokeDasharray,
      strokeDashoffset,
    };
  });

  return (
    <div className="space-y-6">
      <div className="stark-panel-red rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Stark Industries Finance
            </h1>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {transactions.length} transactions · {budgets.length} budgets · {savingsRate}% net savings rate
            </p>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="stark-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Total Income</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-emerald-400 tabular-nums">
            ${totalIncome.toLocaleString()}
          </div>
        </div>

        <div className="stark-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Total Expenses</span>
            <TrendingDown className="w-4 h-4 text-red-400" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-red-400 tabular-nums">
            ${totalExpenses.toLocaleString()}
          </div>
        </div>

        <div className="stark-panel rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Net Position</span>
            <Wallet className="w-4 h-4 text-amber-300" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
            ${netBalance.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Add Transaction + Monthly Budgets */}
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!amount || Number(amount) <= 0 || !description.trim()) return;
              await onCreateTransaction({
                type,
                amount: Number(amount),
                category,
                description: description.trim(),
                txDate,
              });
              setAmount('');
              setDescription('');
            }}
            className="stark-panel rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-xl font-bold text-white">Record Entry</h2>
            <div className="flex gap-1 p-1 rounded-xl bg-black/40 border border-white/10">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    type === t
                      ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                      : 'text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount ($)"
              className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm tabular-nums"
            />
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description"
              className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Category"
                className="stark-input min-h-[44px] rounded-xl px-3 text-sm"
              />
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="stark-input min-h-[44px] rounded-xl px-3 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="stark-btn-gold w-full min-h-[44px] rounded-xl font-bold text-sm cursor-pointer"
            >
              Add Transaction
            </button>
          </form>

          {/* Budget Manager */}
          <div className="stark-panel rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Monthly Budgets</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!budgetCat.trim() || !budgetLimit) return;
                await onCreateBudget(budgetCat.trim(), Number(budgetLimit));
                setBudgetCat('');
                setBudgetLimit('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                required
                value={budgetCat}
                onChange={(e) => setBudgetCat(e.target.value)}
                placeholder="Category"
                className="stark-input flex-1 min-h-[40px] rounded-xl px-3 text-xs"
              />
              <input
                type="number"
                required
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                placeholder="Limit"
                className="stark-input w-24 min-h-[40px] rounded-xl px-3 text-xs tabular-nums"
              />
              <button
                type="submit"
                className="stark-btn-primary min-h-[40px] px-3 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Set
              </button>
            </form>

            <div className="space-y-3">
              {budgets.map((b) => {
                const spent = spendByCategory[b.category] || 0;
                const pct = Math.min(100, Math.round((spent / Math.max(1, b.monthlyLimit)) * 100));
                return (
                  <div key={b.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-200 font-medium">{b.category}</span>
                      <div className="flex items-center gap-2 font-mono tabular-nums text-slate-300">
                        <span>
                          ${spent} / ${b.monthlyLimit}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteBudget(b.id)}
                          aria-label="Delete budget"
                          className="text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full ${pct > 90 ? 'bg-red-500' : 'bg-gradient-to-r from-amber-500 to-cyan-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Interactive SVG Donut Chart + Ledger */}
        <div className="lg:col-span-2 space-y-6">
          <div className="stark-panel-cyan rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
              Expense Allocation
            </h2>
            {donutSegments.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-300">
                Log expenses to visualize your category breakdown.
              </p>
            ) : (
              <div className="mt-5 flex flex-col sm:flex-row items-center gap-8">
                <div className="relative w-40 h-40 shrink-0">
                  <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
                    <circle
                      cx="75"
                      cy="75"
                      r={radius}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="16"
                    />
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.cat}
                        cx="75"
                        cy="75"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="16"
                        strokeDasharray={seg.strokeDasharray}
                        strokeDashoffset={seg.strokeDashoffset}
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Spent</span>
                    <span className="font-display text-xl font-bold text-white tabular-nums">
                      ${totalExpenses.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  {donutSegments.map((seg) => (
                    <div key={seg.cat} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-100 flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span>{seg.cat}</span>
                        </span>
                        <span className="font-mono text-slate-300 tabular-nums">
                          ${seg.sum.toLocaleString()} ({seg.pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="stark-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
              Transaction Ledger
            </h2>
            <div className="mt-3 divide-y divide-white/8">
              {transactions.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-300">
                  No transactions recorded yet.
                </p>
              ) : (
                transactions.map((tx) => (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{tx.description}</div>
                      <div className="text-xs text-slate-400 font-mono tabular-nums">
                        {tx.txDate} · {tx.category}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          tx.type === 'income' ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}${tx.amount.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(tx.id)}
                        aria-label="Delete transaction"
                        className="text-slate-400 hover:text-red-400 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface JournalProps {
  entries: JournalEntryItem[];
  onCreateEntry: (payload: {
    entryDate: string;
    title: string;
    content: string;
    mood: string;
    isPrivate: boolean;
  }) => Promise<void>;
  onUpdateEntry: (
    id: number,
    payload: {
      entryDate: string;
      title: string;
      content: string;
      mood: string;
    },
  ) => Promise<void>;
  onDeleteEntry: (id: number) => Promise<void>;
}

export const JournalModule: React.FC<JournalProps> = ({
  entries,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mood, setMood] = useState('focused');
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState('');

  const filtered = entries.filter(
    (e) =>
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      e.content.toLowerCase().includes(search.toLowerCase()) ||
      e.mood.toLowerCase().includes(search.toLowerCase()),
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setMood('focused');
    setEntryDate(new Date().toISOString().slice(0, 10));
  };

  const handleStartEdit = (entry: JournalEntryItem) => {
    setEditingId(entry.id);
    setTitle(entry.title);
    setContent(entry.content);
    setMood(entry.mood);
    setEntryDate(entry.entryDate);
  };

  return (
    <div className="space-y-6">
      <div className="stark-panel-red rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-600/20 border border-amber-400/35 flex items-center justify-center shrink-0">
            <Activity className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Memory Core
            </h1>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {entries.length} logged memories · Personal reflections timeline
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search memories..."
            className="stark-input min-h-[42px] w-full sm:w-56 rounded-xl pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim() || !content.trim()) return;
            if (editingId !== null) {
              await onUpdateEntry(editingId, {
                entryDate,
                title: title.trim(),
                content: content.trim(),
                mood,
              });
            } else {
              await onCreateEntry({
                entryDate,
                title: title.trim(),
                content: content.trim(),
                mood,
                isPrivate: true,
              });
            }
            resetForm();
          }}
          className="stark-panel rounded-2xl p-6 space-y-4 h-fit"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">
              {editingId !== null ? 'Edit Memory' : 'Record Memory'}
            </h2>
            {editingId !== null && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry Title"
            className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="stark-input min-h-[42px] rounded-xl px-3 text-xs font-mono"
            />
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="stark-input min-h-[42px] rounded-xl px-3 text-xs"
            >
              <option value="focused">Focused</option>
              <option value="determined">Determined</option>
              <option value="calm">Calm</option>
              <option value="energized">Energized</option>
              <option value="tired">Tired</option>
            </select>
          </div>
          <textarea
            rows={6}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Capture breakthroughs, lessons, and daily reflections..."
            className="stark-input w-full rounded-xl p-3 text-sm"
          />
          <button
            type="submit"
            className="stark-btn-gold w-full min-h-[44px] rounded-xl font-bold text-sm cursor-pointer"
          >
            {editingId !== null ? 'Update Entry' : 'Commit to Core'}
          </button>
        </form>

        {/* Chronological Timeline Rail */}
        <div className="lg:col-span-2 relative pl-6 sm:pl-8 space-y-5">
          <div
            aria-hidden="true"
            className="absolute left-2 sm:left-3 top-2 bottom-2 w-px bg-gradient-to-b from-amber-400/50 via-red-500/35 to-cyan-400/20"
          />
          {filtered.length === 0 ? (
            <div className="stark-panel rounded-2xl p-10 text-center text-sm text-slate-300">
              No memory entries match your search.
            </div>
          ) : (
            filtered.map((entry) => (
              <div key={entry.id} className="relative stark-panel rounded-2xl p-6">
                <span
                  aria-hidden="true"
                  className="absolute -left-[22px] sm:-left-[26px] top-7 w-3 h-3 rounded-full bg-amber-400 ring-4 ring-[#040507]"
                />
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-display text-xl font-bold text-white">{entry.title}</h3>
                    <div className="mt-0.5 text-xs text-slate-400">
                      <span className="font-mono text-cyan-300 tabular-nums">{entry.entryDate}</span>
                      <span> · </span>
                      <span className="capitalize text-amber-300">{entry.mood}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(entry)}
                      aria-label="Edit entry"
                      className="text-slate-400 hover:text-cyan-300 p-1.5 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label="Delete entry"
                      className="text-slate-400 hover:text-red-400 p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {entry.content}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
