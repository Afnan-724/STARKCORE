import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  FileUp,
  Globe,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { AiQuizQuestion } from '../lib/ai-provider';
import type { NoteItem, StudySubjectItem } from '../types/starkcore';

interface IntelligenceProps {
  notes: NoteItem[];
  isDemo: boolean;
  onCreateNote: (payload: {
    title: string;
    content: string;
    tags: string;
    sourceUrl?: string;
    kind: string;
  }) => Promise<void>;
  onUpdateNote: (
    id: number,
    payload: Partial<{
      title: string;
      content: string;
      tags: string;
      sourceUrl: string | null;
      kind: string;
      isPinned: boolean;
    }>,
  ) => Promise<void>;
  onDeleteNote: (id: number) => Promise<void>;
}

export const IntelligenceCentreModule: React.FC<IntelligenceProps> = ({
  notes,
  isDemo,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}) => {
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tags, setTags] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [kind, setKind] = useState<'note' | 'link'>('note');

  // Research & PDF summarization
  const [researchPrompt, setResearchPrompt] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchResult, setResearchResult] = useState<{
    summary: string;
    sources: Array<{ title?: string; url: string }>;
  } | null>(null);
  const [researchError, setResearchError] = useState<string | null>(null);
  const [docFile, setDocFile] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => {
      n.tags
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .forEach((t) => set.add(t));
    });
    return Array.from(set).slice(0, 8);
  }, [notes]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return [...notes]
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned))
      .filter((n) => {
        if (
          q &&
          !n.title.toLowerCase().includes(q) &&
          !n.content.toLowerCase().includes(q) &&
          !n.tags.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (tagFilter !== 'all') {
          const noteTags = n.tags
            .split(',')
            .map((t) => t.trim().toLowerCase());
          return noteTags.includes(tagFilter);
        }
        return true;
      });
  }, [notes, search, tagFilter]);

  const pinnedNotes = filtered.filter((n) => n.isPinned);
  const regularNotes = filtered.filter((n) => !n.isPinned);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setTags('');
    setSourceUrl('');
    setKind('note');
  };

  const handleStartEdit = (n: NoteItem) => {
    setEditingId(n.id);
    setTitle(n.title);
    setContent(n.content);
    setTags(n.tags);
    setSourceUrl(n.sourceUrl || '');
    setKind(n.kind === 'link' ? 'link' : 'note');
  };

  const handleUploadDoc = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const base64Data = res.includes(',') ? res.split(',')[1] : res;
      setDocFile({ name: f.name, mimeType: f.type || 'application/pdf', base64Data });
    };
    reader.readAsDataURL(f);
  };

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setResearchError('Sign in with Google to use AI document summarization and web research.');
      return;
    }
    setResearchError(null);
    setResearchLoading(true);
    try {
      const res = await authFetch('/api/ai/research', {
        method: 'POST',
        body: JSON.stringify({
          prompt: researchPrompt,
          attachment: docFile,
          useWebSearch: !docFile && useWebSearch,
        }),
      });
      const json = (await res.json()) as {
        summary?: string;
        sources?: Array<{ title?: string; url: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || 'Research synthesis failed.');
      setResearchResult({ summary: json.summary || '', sources: json.sources || [] });
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Research failed.');
    } finally {
      setResearchLoading(false);
    }
  };

  const renderNoteCard = (n: NoteItem) => (
    <div key={n.id} className="py-4 flex items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {n.isPinned && <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
          <span className="text-sm font-semibold text-white truncate">{n.title}</span>
        </div>
        <div className="mt-1 text-xs text-slate-200/90 whitespace-pre-wrap leading-relaxed">
          {n.content}
        </div>
        <div className="mt-2 text-[11px] text-slate-400">
          <span className="capitalize text-amber-300/80">{n.kind}</span>
          {n.tags && <span> · {n.tags}</span>}
          {n.updatedAt || n.createdAt ? (
            <>
              <span> · </span>
              <span className="font-mono tabular-nums">
                {new Date(n.updatedAt || n.createdAt).toLocaleDateString()}
              </span>
            </>
          ) : null}
          {n.sourceUrl && (
            <>
              <span> · </span>
              <a
                href={n.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-cyan-300 hover:underline"
              >
                Open link
              </a>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => void onUpdateNote(n.id, { isPinned: !n.isPinned })}
          title={n.isPinned ? 'Unpin note' : 'Pin note'}
          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-300 hover:bg-white/5 cursor-pointer"
        >
          {n.isPinned ? <PinOff className="w-4 h-4 text-amber-400" /> : <Pin className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => handleStartEdit(n)}
          aria-label="Edit note"
          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
        >
          <Pencil className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteNote(n.id)}
          aria-label="Delete note"
          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-400 hover:bg-white/5 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="stark-panel-red rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-600/20 border border-amber-400/35 flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Stark Notes
            </h1>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {notes.length} entries · {pinnedNotes.length} pinned · Document summarizer &amp; web research
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes & tags..."
            className="stark-input min-h-[42px] w-full sm:w-64 rounded-xl pl-9 pr-3 text-xs"
          />
        </div>
      </div>

      {/* AI Research & Document Analyzer */}
      <form onSubmit={handleRunResearch} className="stark-panel-cyan rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-white">
            Document Summarizer &amp; Research Brief
          </h2>
          <label className="flex items-center gap-2 text-xs text-cyan-200 cursor-pointer">
            <input
              type="checkbox"
              checked={useWebSearch}
              onChange={(e) => setUseWebSearch(e.target.checked)}
              className="accent-cyan-400"
            />
            <Globe className="w-3.5 h-3.5 text-cyan-300" />
            <span>Live Web Search</span>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md,.csv,image/*"
            onChange={handleUploadDoc}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl border border-amber-400/30 bg-black/40 text-xs font-medium text-amber-200 hover:bg-amber-500/15 flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <FileUp className="w-4 h-4 text-amber-300" />
            <span>{docFile ? docFile.name : 'Upload PDF / Doc'}</span>
          </button>

          <input
            type="text"
            value={researchPrompt}
            onChange={(e) => setResearchPrompt(e.target.value)}
            placeholder="Ask a research question or specify what to extract..."
            className="stark-input flex-1 min-h-[44px] rounded-xl px-4 text-sm"
          />

          <button
            type="submit"
            disabled={researchLoading}
            className="stark-btn-primary min-h-[44px] px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shrink-0 disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>{researchLoading ? 'Analyzing...' : 'Synthesize'}</span>
          </button>
        </div>

        {researchError && <div className="text-xs text-red-300">{researchError}</div>}

        {researchResult && (
          <div className="rounded-xl border border-cyan-400/25 bg-black/40 p-4 space-y-3">
            <div className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">
              {researchResult.summary}
            </div>
            {researchResult.sources.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-1">
                <div className="text-xs font-semibold text-cyan-300">Sources</div>
                {researchResult.sources.map((s, idx) => (
                  <a
                    key={idx}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 text-xs text-cyan-300 hover:underline truncate"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{s.title || s.url}</span>
                  </a>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                onCreateNote({
                  title: researchPrompt || docFile?.name || 'Research Brief',
                  content: researchResult.summary,
                  tags: 'research, jarvis',
                  kind: docFile ? 'document' : 'note',
                })
              }
              className="text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer"
            >
              Save Brief to Stark Notes
            </button>
          </div>
        )}
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim() || !content.trim()) return;
            if (editingId !== null) {
              await onUpdateNote(editingId, {
                title: title.trim(),
                content: content.trim(),
                tags: tags.trim(),
                sourceUrl: sourceUrl.trim() || null,
                kind,
              });
            } else {
              await onCreateNote({
                title: title.trim(),
                content: content.trim(),
                tags: tags.trim(),
                sourceUrl: sourceUrl.trim() || undefined,
                kind,
              });
            }
            resetForm();
          }}
          className="stark-panel rounded-2xl p-6 space-y-4 h-fit"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">
              {editingId !== null ? 'Edit Note' : 'Capture Note'}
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
          <div className="flex gap-1 p-1 rounded-xl bg-black/40 border border-white/10">
            {(['note', 'link'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  kind === k
                    ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                    : 'text-slate-300'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
          />
          {kind === 'link' && (
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
            />
          )}
          <textarea
            rows={5}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write notes, technical insights, or key takeaways..."
            className="stark-input w-full rounded-xl p-3 text-sm"
          />
          <input
            type="text"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags (comma separated)"
            className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-xs"
          />
          <button
            type="submit"
            className="stark-btn-gold w-full min-h-[44px] rounded-xl font-bold text-sm cursor-pointer"
          >
            {editingId !== null ? 'Update Note' : 'Save Note'}
          </button>
        </form>

        <div className="lg:col-span-2 stark-panel rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <h2 className="font-display text-xl font-bold text-white">
              Archive ({filtered.length})
            </h2>
            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setTagFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                    tagFilter === 'all'
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                      : 'bg-black/30 text-slate-400 border border-white/10 hover:text-white'
                  }`}
                >
                  All
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter(tag)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                      tagFilter === tag
                        ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                        : 'bg-black/30 text-slate-400 border border-white/10 hover:text-white'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-300">No notes match your filter.</p>
          ) : (
            <div className="space-y-4">
              {pinnedNotes.length > 0 && (
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-amber-300 mb-1">
                    Pinned
                  </div>
                  <div className="divide-y divide-amber-500/15 bg-amber-500/[0.03] rounded-xl px-4 border border-amber-400/20">
                    {pinnedNotes.map(renderNoteCard)}
                  </div>
                </div>
              )}

              {regularNotes.length > 0 && (
                <div className="divide-y divide-white/8">
                  {regularNotes.map(renderNoteCard)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface KnowledgeProps {
  subjects: StudySubjectItem[];
  isDemo: boolean;
  onCreateSubject: (payload: { title: string; roadmap: string; notes: string }) => Promise<void>;
  onUpdateSubject: (
    id: number,
    progressPercent: number,
    hoursLogged: number,
    title?: string,
  ) => Promise<void>;
  onDeleteSubject: (id: number) => Promise<void>;
}

export const KnowledgeCentreModule: React.FC<KnowledgeProps> = ({
  subjects,
  isDemo,
  onCreateSubject,
  onUpdateSubject,
  onDeleteSubject,
}) => {
  const [title, setTitle] = useState('');
  const [roadmap, setRoadmap] = useState('');
  const [notes, setNotes] = useState('');
  const [editingSubjectId, setEditingSubjectId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const [quizSubject, setQuizSubject] = useState<string | null>(null);
  const [questions, setQuestions] = useState<AiQuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  const totalHours = subjects.reduce((sum, s) => sum + s.hoursLogged, 0);
  const avgProgress = subjects.length
    ? Math.round(subjects.reduce((sum, s) => sum + s.progressPercent, 0) / subjects.length)
    : 0;
  const completedSubjects = subjects.filter((s) => s.progressPercent >= 100).length;

  const handleGenerateQuiz = async (subj: StudySubjectItem) => {
    if (isDemo) {
      setQuizError('Sign in with Google to generate live Gemini practice quizzes.');
      return;
    }
    setQuizError(null);
    setQuizSubject(subj.title);
    setAnswers({});
    setQuestions([]);
    setQuizLoading(true);
    try {
      const res = await authFetch('/api/ai/quiz', {
        method: 'POST',
        body: JSON.stringify({
          subjectTitle: subj.title,
          notes: `${subj.roadmap}\n${subj.notes}`,
        }),
      });
      const json = (await res.json()) as { questions?: AiQuizQuestion[]; error?: string };
      if (!res.ok) throw new Error(json.error || 'Quiz generation failed.');
      setQuestions(json.questions || []);
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : 'Unable to generate quiz.');
    } finally {
      setQuizLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="stark-panel-cyan rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6 text-cyan-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Learning Protocol
            </h1>
            <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
              {subjects.length} tracks · {totalHours.toFixed(1)} hrs logged · {completedSubjects} completed
            </p>
          </div>
        </div>

        <div className="w-full sm:w-56 space-y-1.5">
          <div className="flex justify-between text-[11px] font-mono text-cyan-300 tabular-nums">
            <span>Average Mastery</span>
            <span>{avgProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-amber-400"
              style={{ width: `${avgProgress}%` }}
            />
          </div>
        </div>
      </div>

      {quizError && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
          {quizError}
        </div>
      )}

      {quizSubject && (
        <div className="stark-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="font-display text-xl font-bold text-white">
              Practice Quiz: {quizSubject}
            </h2>
            <button
              type="button"
              onClick={() => {
                setQuizSubject(null);
                setQuestions([]);
              }}
              className="text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Close Quiz
            </button>
          </div>
          {quizLoading ? (
            <p className="text-sm text-cyan-200 py-6">Generating adaptive quiz questions...</p>
          ) : (
            <div className="space-y-5">
              {questions.map((q, qIdx) => {
                const chosen = answers[qIdx];
                return (
                  <div key={qIdx} className="space-y-2.5">
                    <div className="text-sm font-medium text-white">
                      {qIdx + 1}. {q.question}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = chosen === optIdx;
                        const isCorrect = optIdx === q.correctIndex;
                        let style =
                          'border-white/10 bg-black/40 text-slate-200 hover:border-amber-400/45';
                        if (chosen !== undefined) {
                          if (isCorrect)
                            style = 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200';
                          else if (isPicked)
                            style = 'border-red-500/50 bg-red-500/15 text-red-200';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={chosen !== undefined}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                            className={`text-left text-xs p-3 rounded-xl border transition-colors cursor-pointer ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {chosen !== undefined && (
                      <div className="text-xs text-slate-200 bg-black/40 rounded-lg p-2.5 border border-white/8">
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            await onCreateSubject({
              title: title.trim(),
              roadmap: roadmap.trim(),
              notes: notes.trim(),
            });
            setTitle('');
            setRoadmap('');
            setNotes('');
          }}
          className="stark-panel rounded-2xl p-6 space-y-4 h-fit"
        >
          <h2 className="font-display text-xl font-bold text-white">Add Study Track</h2>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Subject or Course Title"
            className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
          />
          <input
            type="text"
            value={roadmap}
            onChange={(e) => setRoadmap(e.target.value)}
            placeholder="Milestones (e.g., Core -> Systems -> Mastery)"
            className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
          />
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Key concepts and study goals"
            className="stark-input w-full rounded-xl p-3 text-sm"
          />
          <button
            type="submit"
            className="stark-btn-primary w-full min-h-[44px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Subject</span>
          </button>
        </form>

        <div className="lg:col-span-2 space-y-4">
          {subjects.length === 0 ? (
            <div className="stark-panel rounded-2xl p-10 text-center text-sm text-slate-300">
              No study tracks added yet.
            </div>
          ) : (
            subjects.map((s) => (
              <div key={s.id} className="stark-panel rounded-2xl p-6 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    {editingSubjectId === s.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          className="stark-input flex-1 min-h-[38px] rounded-lg px-3 text-sm"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (editingTitle.trim()) {
                              await onUpdateSubject(
                                s.id,
                                s.progressPercent,
                                s.hoursLogged,
                                editingTitle.trim(),
                              );
                            }
                            setEditingSubjectId(null);
                          }}
                          className="stark-btn-gold px-3 min-h-[38px] rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-cyan-300 shrink-0" />
                        <h3 className="font-display text-lg font-bold text-white truncate">
                          {s.title}
                        </h3>
                      </div>
                    )}
                    {s.roadmap && <p className="mt-1 text-xs text-slate-300/80">{s.roadmap}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleGenerateQuiz(s)}
                      className="stark-btn-gold min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Quiz
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSubjectId(s.id);
                        setEditingTitle(s.title);
                      }}
                      aria-label="Edit subject"
                      className="text-slate-400 hover:text-cyan-300 p-1.5 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSubject(s.id)}
                      aria-label="Delete subject"
                      className="text-slate-400 hover:text-red-400 p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {s.notes && <p className="text-xs text-slate-300">{s.notes}</p>}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <div className="flex justify-between text-xs text-slate-300 mb-1 tabular-nums">
                      <span>Completion</span>
                      <span className="font-mono text-amber-300">{s.progressPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={s.progressPercent}
                      onChange={(e) =>
                        void onUpdateSubject(s.id, Number(e.target.value), s.hoursLogged)
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-xs text-slate-300 font-mono tabular-nums">
                      {s.hoursLogged} hrs logged
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateSubject(s.id, s.progressPercent, s.hoursLogged + 1)
                      }
                      className="px-3 py-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 text-xs text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                    >
                      +1 hr
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
