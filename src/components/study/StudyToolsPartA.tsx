import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, EyeOff, Pause, Play, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { STUDY_TOPICS } from '../../data/curriculum';
import type {
  BlurtingEntry,
  ChunkGroup,
  FeynmanEntry,
  PomodoroLog,
  StudyTopic,
} from '../../types';
import { playTone } from '../../utils/sound';

/* -------------------------------------------------------------------------- */
/* 1. POMODORO METHOD                                                         */
/* -------------------------------------------------------------------------- */

interface PomodoroProps {
  logs: PomodoroLog[];
  onLogCycle: (label: string, focusMinutes: number) => Promise<void>;
}

export function PomodoroTool({ logs, onLogCycle }: PomodoroProps) {
  const [phase, setPhase] = useState<'focus' | 'short' | 'long'>('focus');
  const [focusMins, setFocusMins] = useState(25);
  const [shortMins, setShortMins] = useState(5);
  const [longMins, setLongMins] = useState(15);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [taskLabel, setTaskLabel] = useState('GenMath & CCS Practice Review');
  const [cyclesCompleted, setCyclesCompleted] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setRunning(false);
          playTone('chime');
          if (phase === 'focus') {
            setCyclesCompleted((c) => c + 1);
            void onLogCycle(taskLabel || 'Focus Block', focusMins);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phase, taskLabel, focusMins, onLogCycle]);

  function selectPhase(next: 'focus' | 'short' | 'long') {
    setRunning(false);
    setPhase(next);
    const mins = next === 'focus' ? focusMins : next === 'short' ? shortMins : longMins;
    setSecondsLeft(mins * 60);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const totalPhaseSecs = (phase === 'focus' ? focusMins : phase === 'short' ? shortMins : longMins) * 60;
  const pct = totalPhaseSecs > 0 ? Math.round(((totalPhaseSecs - secondsLeft) / totalPhaseSecs) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Pomodoro Focus Timer</h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Alternate structured work intervals with short restorative breaks to sustain attention.
          </p>
        </div>
        <span className="font-mono-tabular text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          Session Cycles: {cyclesCompleted} · Total Saved: {logs.length}
        </span>
      </div>

      <div
        className="rounded-xl border p-6 space-y-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'focus' as const, label: `Focus (${focusMins}m)` },
            { id: 'short' as const, label: `Short Break (${shortMins}m)` },
            { id: 'long' as const, label: `Long Break (${longMins}m)` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectPhase(tab.id)}
              className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{
                borderColor: phase === tab.id ? 'var(--accent-primary)' : 'var(--border-hairline)',
                backgroundColor: phase === tab.id ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center justify-center py-6 space-y-4">
          <div className="font-mono-tabular text-6xl font-bold tracking-tight sm:text-7xl">
            {mm}:{ss}
          </div>
          <div className="h-2 w-full max-w-md overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-subtle)' }}>
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${pct}%`, backgroundColor: 'var(--accent-primary)' }}
            />
          </div>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? 'Pause' : 'Start Timer'}
            </button>
            <button
              type="button"
              onClick={() => selectPhase(phase)}
              className="inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t pt-5 sm:grid-cols-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Current Study Task Label
            </label>
            <input
              type="text"
              value={taskLabel}
              onChange={(e) => setTaskLabel(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Focus Minutes
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={focusMins}
              onChange={(e) => {
                const v = Math.max(1, Math.min(90, Number(e.target.value) || 25));
                setFocusMins(v);
                if (phase === 'focus' && !running) setSecondsLeft(v * 60);
              }}
              className="w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Break Minutes
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={shortMins}
              onChange={(e) => {
                const v = Math.max(1, Math.min(30, Number(e.target.value) || 5));
                setShortMins(v);
                if (phase === 'short' && !running) setSecondsLeft(v * 60);
              }}
              className="w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </div>
      </div>

      {logs.length > 0 && (
        <div
          className="rounded-xl border p-5 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h3 className="font-display text-base font-semibold">Completed Focus Cycles</h3>
          <div className="divide-y text-sm" style={{ borderColor: 'var(--border-hairline)' }}>
            {logs.slice(0, 6).map((log) => (
              <div key={log.id} className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <span>{log.label}</span>
                <span className="font-mono-tabular text-xs" style={{ color: 'var(--text-muted)' }}>
                  {log.focusMinutes} min · {new Date(log.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. FEYNMAN METHOD                                                          */
/* -------------------------------------------------------------------------- */

interface FeynmanProps {
  notes: FeynmanEntry[];
  onSaveNote: (entry: Omit<FeynmanEntry, 'id' | 'updatedAt'>) => Promise<void>;
}

export function FeynmanTool({ notes, onSaveNote }: FeynmanProps) {
  const [topicTitle, setTopicTitle] = useState('GenMath: Functions vs. Inverse Relations');
  const [simpleExplanation, setSimpleExplanation] = useState('');
  const [identifiedGaps, setIdentifiedGaps] = useState('');
  const [analogyRefinement, setAnalogyRefinement] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleSave() {
    if (!topicTitle.trim() || !simpleExplanation.trim()) return;
    setSaving(true);
    try {
      await onSaveNote({
        topicTitle: topicTitle.trim(),
        simpleExplanation: simpleExplanation.trim(),
        identifiedGaps: identifiedGaps.trim(),
        analogyRefinement: analogyRefinement.trim(),
      });
      setSimpleExplanation('');
      setIdentifiedGaps('');
      setAnalogyRefinement('');
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Feynman Method Worksheet</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Teach the concept in plain language, surface weak spots, and refine with a memorable analogy.
        </p>
      </div>

      <div
        className="rounded-xl border p-6 space-y-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Step 1 · Concept Title
          </label>
          <input
            type="text"
            value={topicTitle}
            onChange={(e) => setTopicTitle(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Step 2 · Plain-Language Explanation (No Jargon)
          </label>
          <textarea
            rows={4}
            value={simpleExplanation}
            onChange={(e) => setSimpleExplanation(e.target.value)}
            placeholder="Explain this idea as if teaching a first-year student with zero background..."
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Step 3 · Identified Knowledge Gaps
            </label>
            <textarea
              rows={3}
              value={identifiedGaps}
              onChange={(e) => setIdentifiedGaps(e.target.value)}
              placeholder="Where did your explanation stall or rely on memorized buzzwords?"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Step 4 · Refined Analogy &amp; Summary
            </label>
            <textarea
              rows={3}
              value={analogyRefinement}
              onChange={(e) => setAnalogyRefinement(e.target.value)}
              placeholder="Write a concrete everyday analogy that makes the mechanism intuitive..."
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs font-medium" style={{ color: 'var(--semantic-success)' }}>
            {savedNotice ? 'Feynman sheet saved to your workspace.' : ''}
          </span>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !simpleExplanation.trim()}
            className="rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            {saving ? 'Saving...' : 'Save Feynman Sheet'}
          </button>
        </div>
      </div>

      {notes.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display text-lg font-semibold">Saved Feynman Explanations</h3>
          {notes.map((n) => (
            <div
              key={n.id}
              className="rounded-xl border p-5 space-y-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-base font-semibold">{n.topicTitle}</h4>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {new Date(n.updatedAt).toLocaleDateString()}
                </span>
              </div>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{n.simpleExplanation}</p>
              {n.identifiedGaps && (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  <strong>Gaps:</strong> {n.identifiedGaps}
                </p>
              )}
              {n.analogyRefinement && (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  <strong>Analogy:</strong> {n.analogyRefinement}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. BLURTING METHOD                                                         */
/* -------------------------------------------------------------------------- */

interface BlurtingProps {
  entries: BlurtingEntry[];
  customTopics?: StudyTopic[];
  onSaveBlurting: (entry: Omit<BlurtingEntry, 'id' | 'createdAt'>) => Promise<void>;
}

export function BlurtingTool({ entries, customTopics = [], onSaveBlurting }: BlurtingProps) {
  const availableTopics = useMemo(() => [...customTopics, ...STUDY_TOPICS], [customTopics]);
  const [topicId, setTopicId] = useState(availableTopics[0].id);
  const [recalledText, setRecalledText] = useState('');
  const [revealNotes, setRevealNotes] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isTiming, setIsTiming] = useState(false);

  const topic = availableTopics.find((t) => t.id === topicId) || availableTopics[0];

  useEffect(() => {
    if (!isTiming) return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isTiming]);

  const matchedTerms = useMemo(() => {
    const lower = recalledText.toLowerCase();
    return topic.keyTerms.filter((term) => lower.includes(term.toLowerCase()));
  }, [recalledText, topic]);

  async function handleFinishBlurt() {
    setIsTiming(false);
    setRevealNotes(true);
    if (recalledText.trim()) {
      await onSaveBlurting({
        topicId: topic.id,
        topicTitle: topic.title,
        recalledText: recalledText.trim(),
        durationSeconds: Math.max(1, elapsedSeconds),
        matchedTermsCount: matchedTerms.length,
        totalTermsCount: topic.keyTerms.length,
      });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Blurting Method (Free Recall &amp; Gap Check)</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Write everything you recall from memory with reference notes hidden, then reveal key terms to audit missed concepts.
        </p>
      </div>

      <div
        className="rounded-xl border p-6 space-y-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <select
            value={topic.id}
            onChange={(e) => {
              setTopicId(e.target.value);
              setRevealNotes(false);
              setRecalledText('');
              setElapsedSeconds(0);
              setIsTiming(false);
            }}
            className="rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            {availableTopics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-3">
            <span className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Active Recall Time: {elapsedSeconds}s
            </span>
            <button
              type="button"
              onClick={() => setRevealNotes((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              {revealNotes ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {revealNotes ? 'Hide Reference' : 'Peek Reference'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Your Free-Recall Blurt Sheet
            </label>
            <textarea
              rows={7}
              value={recalledText}
              onFocus={() => setIsTiming(true)}
              onChange={(e) => {
                if (!isTiming) setIsTiming(true);
                setRecalledText(e.target.value);
              }}
              placeholder="Write every definition, relationship, and example you remember without looking..."
              className="w-full rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono-tabular text-xs" style={{ color: 'var(--text-muted)' }}>
                {recalledText.trim() ? recalledText.trim().split(/\s+/).length : 0} words recalled
              </span>
              <button
                type="button"
                onClick={handleFinishBlurt}
                disabled={!recalledText.trim()}
                className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                Reveal &amp; Score Recall
              </button>
            </div>
          </div>

          <div
            className="rounded-lg border p-4 space-y-3"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Reference Check
              </span>
              {revealNotes && (
                <span className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--semantic-success)' }}>
                  {matchedTerms.length} / {topic.keyTerms.length} Key Terms Matched
                </span>
              )}
            </div>

            {revealNotes ? (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {topic.referenceSummary}
                </p>
                <div className="border-t pt-3 space-y-1.5" style={{ borderColor: 'var(--border-hairline)' }}>
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Key Terms Coverage
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {topic.keyTerms.map((term) => {
                      const hit = matchedTerms.includes(term);
                      return (
                        <span
                          key={term}
                          className="inline-flex items-center gap-1 font-medium"
                          style={{ color: hit ? 'var(--semantic-success)' : 'var(--semantic-danger)' }}
                        >
                          {hit ? <Check className="h-3 w-3" /> : <span>·</span>}
                          {term}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <p className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Reference summary is hidden while you blurt from memory. Click "Reveal &amp; Score Recall" when ready.
              </p>
            )}
          </div>
        </div>
      </div>

      {entries.length > 0 && (
        <div
          className="rounded-xl border p-5 space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h3 className="font-display text-base font-semibold">Recent Blurting Attempts</h3>
          <div className="divide-y text-sm" style={{ borderColor: 'var(--border-hairline)' }}>
            {entries.slice(0, 4).map((e) => (
              <div key={e.id} className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <span>{e.topicTitle}</span>
                <span className="font-mono-tabular text-xs" style={{ color: 'var(--text-muted)' }}>
                  {e.matchedTermsCount}/{e.totalTermsCount} terms · {e.durationSeconds}s
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. CHUNKING METHOD                                                         */
/* -------------------------------------------------------------------------- */

interface ChunkingProps {
  chunks: ChunkGroup[];
  onSaveChunks: (next: ChunkGroup[]) => Promise<void>;
}

export function ChunkingTool({ chunks, onSaveChunks }: ChunkingProps) {
  const [title, setTitle] = useState('');
  const [mnemonic, setMnemonic] = useState('');
  const [itemsText, setItemsText] = useState('');

  async function handleAddChunk() {
    const items = itemsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!title.trim() || items.length === 0) return;

    const newGroup: ChunkGroup = {
      id: `chk_${Date.now()}`,
      title: title.trim(),
      mnemonic: mnemonic.trim() || 'Custom Memory Schema',
      items: items.slice(0, 7),
      accentTone: 'blue',
    };
    await onSaveChunks([newGroup, ...chunks]);
    setTitle('');
    setMnemonic('');
    setItemsText('');
  }

  async function handleDeleteChunk(id: string) {
    await onSaveChunks(chunks.filter((c) => c.id !== id));
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Chunking Method Organizer</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Compress complex topics into groups of 3–5 related items with a memorable cue to fit working memory limits.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          className="rounded-xl border p-5 space-y-4 lg:col-span-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h3 className="font-display text-base font-semibold">Create New Knowledge Chunk</h3>
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Chunk Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. CCS Inbound Call Flow"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Mnemonic / Anchor Phrase
            </label>
            <input
              type="text"
              value={mnemonic}
              onChange={(e) => setMnemonic(e.target.value)}
              placeholder="e.g. O-V-P-R-C: Open, Verify, Probe, Resolve, Close"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Chunk Items (One per line, max 7)
            </label>
            <textarea
              rows={4}
              value={itemsText}
              onChange={(e) => setItemsText(e.target.value)}
              placeholder={'Warm greeting and caller verification\nActive listening and probing questions\nAccurate CRM documentation and polite closing'}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <button
            type="button"
            onClick={handleAddChunk}
            disabled={!title.trim() || !itemsText.trim()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            <Plus className="h-4 w-4" />
            Add Chunk Group
          </button>
        </div>

        <div className="space-y-4 lg:col-span-7">
          {chunks.map((group) => (
            <div
              key={group.id}
              className="rounded-xl border p-5 space-y-3"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-display text-base font-semibold">{group.title}</h4>
                  <p className="text-xs font-medium" style={{ color: 'var(--accent-primary)' }}>
                    Cue: {group.mnemonic}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteChunk(group.id)}
                  aria-label="Remove chunk"
                  className="p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <ul className="space-y-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                {group.items.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {idx + 1}.
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
