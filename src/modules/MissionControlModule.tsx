import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type { TaskItem } from '../types/starkcore';

interface MissionControlProps {
  tasks: TaskItem[];
  onCreateTask: (payload: {
    title: string;
    description: string;
    priority: string;
    category: string;
    dueDate: string;
    dueTime: string;
    recurring: string;
  }) => Promise<void>;
  onUpdateTask: (
    id: number,
    payload: {
      title: string;
      description: string;
      priority: string;
      category: string;
      dueDate: string | null;
      dueTime: string | null;
      recurring: string;
    },
  ) => Promise<void>;
  onToggleTask: (id: number, currentStatus: string) => Promise<void>;
  onDeleteTask: (id: number) => Promise<void>;
}

export const MissionControlModule: React.FC<MissionControlProps> = ({
  tasks,
  onCreateTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
}) => {
  const [view, setView] = useState<'all' | 'daily' | 'weekly' | 'upcoming' | 'monthly' | 'completed'>('daily');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'critical' | 'high' | 'medium' | 'low'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const toLocalDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  // Create / Edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [category, setCategory] = useState('mission');
  const [dueDate, setDueDate] = useState(toLocalDate(new Date()));
  const [dueTime, setDueTime] = useState('');
  const [recurring, setRecurring] = useState('none');

  const todayStr = toLocalDate(new Date());
  const weekAhead = toLocalDate(new Date(Date.now() + 7 * 86400000));
  const monthPrefix = todayStr.slice(0, 7);

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (
        search &&
        !t.title.toLowerCase().includes(search.toLowerCase()) &&
        !t.description.toLowerCase().includes(search.toLowerCase()) &&
        !t.category.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (view === 'completed') return t.status === 'completed';
      if (view === 'daily')
        return t.status !== 'completed' && (t.dueDate === todayStr || t.recurring === 'daily');
      if (view === 'weekly')
        return t.status !== 'completed' && (!t.dueDate || t.dueDate <= weekAhead);
      if (view === 'upcoming')
        return t.status !== 'completed' && Boolean(t.dueDate && t.dueDate > todayStr);
      if (view === 'monthly')
        return t.status !== 'completed' && (!t.dueDate || t.dueDate.startsWith(monthPrefix));
      return t.status !== 'completed';
    });
  }, [tasks, search, priorityFilter, categoryFilter, view, todayStr, weekAhead, monthPrefix]);

  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const pendingCount = tasks.length - completedCount;
  const criticalOpen = tasks.filter((t) => t.status !== 'completed' && t.priority === 'critical').length;
  const progressPct = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;
  const dailyTotal = tasks.filter((t) => t.dueDate === todayStr || t.recurring === 'daily').length;
  const dailyDone = tasks.filter(
    (t) => t.status === 'completed' && (t.dueDate === todayStr || t.recurring === 'daily'),
  ).length;
  const dailyPct = dailyTotal ? Math.round((dailyDone / dailyTotal) * 100) : 0;
  const categories = useMemo(
    () => Array.from(new Set(['mission', 'work', 'fitness', 'study', 'finance', 'personal', ...tasks.map((t) => t.category)])),
    [tasks],
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setPriority('medium');
    setCategory('mission');
    setDueDate(new Date().toISOString().slice(0, 10));
    setDueTime('');
    setRecurring('none');
  };

  const handleStartEdit = (task: TaskItem) => {
    setEditingId(task.id);
    setTitle(task.title);
    setDescription(task.description || '');
    setPriority(task.priority);
    setCategory(task.category);
    setDueDate(task.dueDate || '');
    setDueTime(task.dueTime || '');
    setRecurring(task.recurring || 'none');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (editingId !== null) {
      await onUpdateTask(editingId, {
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        dueDate: dueDate || null,
        dueTime: dueTime || null,
        recurring,
      });
    } else {
      await onCreateTask({
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        dueDate,
        dueTime,
        recurring,
      });
    }
    resetForm();
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="stark-panel-red rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-600/20 border border-amber-400/35 flex items-center justify-center shrink-0">
            <Shield className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Mission Control
            </h1>
            <p className="text-xs text-slate-300 tabular-nums mt-0.5">
              {completedCount} of {tasks.length} cleared ({progressPct}%) · {criticalOpen} critical active
            </p>
          </div>
        </div>

        <div className="w-full sm:w-64 space-y-1.5">
          <div className="flex justify-between text-[11px] font-mono text-amber-300 tabular-nums">
            <span>Daily Progress</span>
            <span>{dailyDone}/{dailyTotal} ({dailyPct}%)</span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-red-600 via-amber-500 to-cyan-400 transition-all"
              style={{ width: `${dailyPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Explicit Productivity Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="stark-panel rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">Pending Tasks</div>
          <div className="text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums mt-1">{pendingCount}</div>
          <div className="text-xs text-zinc-400 mt-0.5">{criticalOpen} critical priority</div>
        </div>
        <div className="stark-panel rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">Completed Tasks</div>
          <div className="text-2xl sm:text-3xl font-bold text-emerald-300 tabular-nums mt-1">{completedCount}</div>
          <div className="text-xs text-zinc-400 mt-0.5">{dailyDone} cleared today</div>
        </div>
        <div className="stark-panel rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">Completion Rate</div>
          <div className="text-2xl sm:text-3xl font-bold text-cyan-300 tabular-nums mt-1">{progressPct}%</div>
          <div className="text-xs text-zinc-400 mt-0.5">All missions total</div>
        </div>
        <div className="stark-panel rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">Today&apos;s Progress</div>
          <div className="text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">{dailyPct}%</div>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-2">
            <div
              className="h-full bg-gradient-to-r from-red-500 to-amber-400 transition-all"
              style={{ width: `${dailyPct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Deploy / Edit Mission Form */}
        <form onSubmit={handleSubmit} className="stark-panel rounded-2xl p-6 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">
              {editingId !== null ? 'Edit Mission' : 'Deploy Mission'}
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

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Finalize Mark architecture review"
              className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Brief / Notes</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional mission parameters"
              className="stark-input w-full rounded-xl p-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm"
              >
                <option value="mission">Mission</option>
                <option value="work">Work</option>
                <option value="fitness">Fitness</option>
                <option value="study">Study</option>
                <option value="finance">Finance</option>
                <option value="personal">Personal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Time</label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Recurrence</label>
            <select
              value={recurring}
              onChange={(e) => setRecurring(e.target.value)}
              className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm"
            >
              <option value="none">One-time</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          <button
            type="submit"
            className="stark-btn-primary w-full min-h-[44px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId !== null ? 'Save Changes' : 'Create Mission'}</span>
          </button>
        </form>

        {/* Task List + Views */}
        <div className="lg:col-span-2 stark-panel rounded-2xl p-6 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-black/40 border border-white/10">
              {(['daily', 'weekly', 'upcoming', 'monthly', 'all', 'completed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setView(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                    view === tab
                      ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(
                    e.target.value as 'all' | 'critical' | 'high' | 'medium' | 'low',
                  )
                }
                aria-label="Filter by priority"
                className="stark-input min-h-[40px] rounded-xl px-2.5 text-xs"
              >
                <option value="all">All priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by category"
                className="stark-input min-h-[40px] rounded-xl px-2.5 text-xs capitalize"
              >
                <option value="all">All categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat} className="capitalize">
                    {cat}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 sm:flex-none">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="stark-input min-h-[40px] w-full sm:w-44 rounded-xl pl-9 pr-3 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="divide-y divide-white/8">
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-300">
                No missions match this filter.
              </div>
            ) : (
              filtered.map((task) => (
                <div
                  key={task.id}
                  className={`py-3.5 flex items-start justify-between gap-3 ${
                    editingId === task.id ? 'bg-amber-500/5 -mx-3 px-3 rounded-xl' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id, task.status)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-amber-400/75 hover:text-amber-300 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium ${
                          task.status === 'completed' ? 'line-through text-slate-500' : 'text-white'
                        }`}
                      >
                        {task.title}
                      </div>
                      {task.description && (
                        <div className="text-xs text-slate-300/80 mt-0.5">{task.description}</div>
                      )}
                      <div className="mt-1 text-xs text-slate-400">
                        <span
                          className={
                            task.priority === 'critical'
                              ? 'text-red-400 font-semibold'
                              : task.priority === 'high'
                              ? 'text-amber-300 font-medium'
                              : 'text-slate-300'
                          }
                        >
                          {task.priority}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="capitalize">{task.category}</span>
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums text-cyan-300/80">
                              {task.dueDate}
                              {task.dueTime ? ` ${task.dueTime}` : ''}
                            </span>
                          </>
                        )}
                        {task.recurring !== 'none' && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>Repeats {task.recurring}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(task)}
                      aria-label="Edit mission"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-300 hover:bg-white/5 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label="Delete mission"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-white/5 cursor-pointer"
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
  );
};
