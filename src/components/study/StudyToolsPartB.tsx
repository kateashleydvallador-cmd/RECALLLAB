import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus, RotateCw, Shuffle, Trash2 } from 'lucide-react';
import { STUDY_TOPICS } from '../../data/curriculum';
import type { FlashcardItem, Recall321Entry, StudyTopic } from '../../types';

/* -------------------------------------------------------------------------- */
/* 5. FLASH CARD METHOD                                                       */
/* -------------------------------------------------------------------------- */

interface FlashcardsProps {
  cards: FlashcardItem[];
  onCreateCard: (front: string, back: string, topicId: string) => Promise<void>;
  onUpdateCard: (id: string, patch: Partial<FlashcardItem>) => Promise<void>;
  onDeleteCard: (id: string) => Promise<void>;
}

export function FlashcardsTool({
  cards,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
}: FlashcardsProps) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [topicId, setTopicId] = useState(STUDY_TOPICS[0].id);
  const [order, setOrder] = useState<string[] | null>(null);

  const displayCards = useMemo(() => {
    if (!order) return cards;
    const map = new Map(cards.map((c) => [c.id, c]));
    const ordered = order.map((id) => map.get(id)).filter((c): c is FlashcardItem => Boolean(c));
    const missing = cards.filter((c) => !order.includes(c.id));
    return [...missing, ...ordered];
  }, [cards, order]);

  const safeIdx = displayCards.length > 0 ? index % displayCards.length : 0;
  const activeCard = displayCards[safeIdx];

  function handleShuffle() {
    const ids = [...cards.map((c) => c.id)];
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setOrder(ids);
    setIndex(0);
    setFlipped(false);
  }

  async function handleAdd() {
    if (!front.trim() || !back.trim()) return;
    await onCreateCard(front.trim(), back.trim(), topicId);
    setFront('');
    setBack('');
    setIndex(0);
    setFlipped(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Flash Cards Deck</h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Active card flipping with custom card creation and mastery tracking.
          </p>
        </div>
        <span className="font-mono-tabular text-xs" style={{ color: 'var(--text-muted)' }}>
          {cards.filter((c) => c.known).length} / {cards.length} Mastered
        </span>
      </div>

      {activeCard ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="flex min-h-60 w-full flex-col items-center justify-center rounded-xl border p-8 text-center cursor-pointer transition-colors"
            style={{
              backgroundColor: flipped ? 'var(--bg-subtle)' : 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <span className="mb-3 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {flipped ? 'Definition / Answer · Click to flip' : 'Prompt / Concept · Click to reveal'}
            </span>
            <p className="max-w-xl font-display text-xl font-semibold leading-relaxed sm:text-2xl">
              {flipped ? activeCard.back : activeCard.front}
            </p>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIndex((i) => (i - 1 + displayCards.length) % displayCards.length);
                  setFlipped(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Previous
              </button>
              <span className="font-mono-tabular px-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                {safeIdx + 1} / {displayCards.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIndex((i) => (i + 1) % displayCards.length);
                  setFlipped(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
              >
                <Shuffle className="h-3.5 w-3.5" />
                Shuffle
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdateCard(activeCard.id, { known: !activeCard.known })}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: activeCard.known ? 'var(--semantic-success)' : 'var(--border-hairline)',
                  backgroundColor: activeCard.known ? 'var(--semantic-success-soft)' : 'var(--bg-surface)',
                  color: activeCard.known ? 'var(--semantic-success)' : 'var(--text-primary)',
                }}
              >
                <Check className="h-3.5 w-3.5" />
                {activeCard.known ? 'Mastered' : 'Mark Mastered'}
              </button>
              <button
                type="button"
                onClick={() => onDeleteCard(activeCard.id)}
                aria-label="Delete flashcard"
                className="rounded-lg border p-2 cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>No flashcards yet. Add one below.</p>
      )}

      {/* Add Card Form */}
      <div
        className="rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <h3 className="font-display text-base font-semibold">Add Custom Flash Card</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={front}
            onChange={(e) => setFront(e.target.value)}
            placeholder="Front (Term or Question)"
            className="rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
          <input
            type="text"
            value={back}
            onChange={(e) => setBack(e.target.value)}
            placeholder="Back (Definition or Answer)"
            className="rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
          <div className="flex gap-2">
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="flex-1 rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              {STUDY_TOPICS.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAdd}
              disabled={!front.trim() || !back.trim()}
              className="inline-flex items-center gap-1 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. MEMORIZING DRILL (PROGRESSIVE CLOZE)                                    */
/* -------------------------------------------------------------------------- */

export function MemorizingTool({ customTopics = [] }: { customTopics?: StudyTopic[] }) {
  const allPassages = useMemo(
    () =>
      [...customTopics, ...STUDY_TOPICS].flatMap((t) =>
        t.clozePassages.map((p) => ({ ...p, topicTitle: t.title }))
      ),
    [customTopics]
  );
  const [selectedId, setSelectedId] = useState(allPassages[0]?.id || '');
  const [inputs, setInputs] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState(false);
  const [showHints, setShowHints] = useState(true);

  const passage = allPassages.find((p) => p.id === selectedId) || allPassages[0];
  const segments = useMemo(() => (passage ? passage.text.split(/\[([^\]]+)\]/g) : []), [passage]);

  function resetDrill(nextId?: string) {
    if (nextId) setSelectedId(nextId);
    setInputs({});
    setChecked(false);
  }

  let blankIdx = -1;
  const correctCount = passage.blanks.filter(
    (ans, idx) => (inputs[idx] || '').trim().toLowerCase() === ans.toLowerCase()
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Active Memorizing &amp; Cloze Recall</h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Reconstruct key terminology directly inside structured academic statements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowHints((h) => !h)}
          className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer self-start"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
        >
          {showHints ? 'Hide First-Letter Hints' : 'Show First-Letter Hints'}
        </button>
      </div>

      <div
        className="rounded-xl border p-6 space-y-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <select
            value={selectedId}
            onChange={(e) => resetDrill(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            {allPassages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.topicTitle}: {p.title}
              </option>
            ))}
          </select>

          {checked && (
            <span className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
              Score: {correctCount} / {passage.blanks.length} exact matches
            </span>
          )}
        </div>

        <div className="rounded-lg border p-5 text-base leading-loose" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}>
          {segments.map((part, i) => {
            if (i % 2 === 0) return <span key={i}>{part}</span>;
            blankIdx += 1;
            const currentBlank = blankIdx;
            const expected = passage.blanks[currentBlank] || part;
            const userVal = inputs[currentBlank] || '';
            const isCorrect = userVal.trim().toLowerCase() === expected.toLowerCase();

            return (
              <span key={i} className="mx-1 inline-flex flex-col align-middle">
                <input
                  type="text"
                  value={userVal}
                  onChange={(e) => {
                    setInputs((prev) => ({ ...prev, [currentBlank]: e.target.value }));
                    if (checked) setChecked(false);
                  }}
                  placeholder={showHints ? `${expected[0]}... (${expected.length})` : 'type term'}
                  className="w-40 rounded-md border px-2 py-0.5 font-mono-tabular text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: checked
                      ? isCorrect
                        ? 'var(--semantic-success)'
                        : 'var(--semantic-danger)'
                      : 'var(--accent-primary)',
                  }}
                />
                {checked && !isCorrect && (
                  <span className="mt-0.5 text-[11px] font-medium" style={{ color: 'var(--semantic-success)' }}>
                    Answer: {expected}
                  </span>
                )}
              </span>
            );
          })}
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => resetDrill()}
            className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Clear Blanks
          </button>
          <button
            type="button"
            onClick={() => setChecked(true)}
            className="rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            Check Recall
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. 3-2-1 RECALL                                                            */
/* -------------------------------------------------------------------------- */

interface Recall321Props {
  entries: Recall321Entry[];
  onSaveEntry: (entry: Omit<Recall321Entry, 'id' | 'createdAt'>) => Promise<void>;
}

export function Recall321Tool({ entries, onSaveEntry }: Recall321Props) {
  const [topicTitle, setTopicTitle] = useState(STUDY_TOPICS[0].title);
  const [takeaways, setTakeaways] = useState<[string, string, string]>(['', '', '']);
  const [connections, setConnections] = useState<[string, string]>(['', '']);
  const [question, setQuestion] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!takeaways[0].trim()) return;
    setSaving(true);
    try {
      await onSaveEntry({ topicTitle, takeaways, connections, question });
      setTakeaways(['', '', '']);
      setConnections(['', '']);
      setQuestion('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">3-2-1 Recall Reflection</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Consolidate a study block by synthesizing 3 core takeaways, 2 conceptual connections, and 1 open question.
        </p>
      </div>

      <div
        className="rounded-xl border p-6 space-y-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Topic Studied
          </label>
          <select
            value={topicTitle}
            onChange={(e) => setTopicTitle(e.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            {STUDY_TOPICS.map((t) => (
              <option key={t.id} value={t.title}>{t.title}</option>
            ))}
          </select>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
            3 Key Takeaways Remembered
          </p>
          {takeaways.map((val, idx) => (
            <input
              key={idx}
              type="text"
              value={val}
              onChange={(e) => {
                const next: [string, string, string] = [...takeaways] as [string, string, string];
                next[idx] = e.target.value;
                setTakeaways(next);
              }}
              placeholder={`Takeaway #${idx + 1}`}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          ))}
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
            2 Important Connections or Applications
          </p>
          {connections.map((val, idx) => (
            <input
              key={idx}
              type="text"
              value={val}
              onChange={(e) => {
                const next: [string, string] = [...connections] as [string, string];
                next[idx] = e.target.value;
                setConnections(next);
              }}
              placeholder={`Connection #${idx + 1}`}
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          ))}
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
            1 Question Still Unclear
          </p>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What concept requires follow-up review?"
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || !takeaways[0].trim()}
            className="rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            {saving ? 'Saving...' : 'Save 3-2-1 Log'}
          </button>
        </div>
      </div>

      {entries.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-display text-lg font-semibold">Saved 3-2-1 Logs</h3>
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border p-5 space-y-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-semibold">{entry.topicTitle}</span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {new Date(entry.createdAt).toLocaleDateString()}
                </span>
              </div>
              <ul className="list-disc pl-5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                {entry.takeaways.filter(Boolean).map((t, i) => <li key={i}>{t}</li>)}
              </ul>
              {entry.question && (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  <strong>Open Question:</strong> {entry.question}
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
/* 9. SPACED REPETITION (SM-2 SCHEDULER)                                      */
/* -------------------------------------------------------------------------- */

interface SpacedRepProps {
  cards: FlashcardItem[];
  onRateCard: (id: string, patch: Partial<FlashcardItem>) => Promise<void>;
}

export function SpacedRepetitionTool({ cards, onRateCard }: SpacedRepProps) {
  const [showBack, setShowBack] = useState(false);
  const nowMs = Date.now();

  const dueCards = useMemo(
    () => cards.filter((c) => new Date(c.nextReviewAt).getTime() <= nowMs),
    [cards, nowMs]
  );

  const currentCard = dueCards[0] || cards[0];

  async function rate(quality: 1 | 3 | 4 | 5) {
    if (!currentCard) return;
    let reps = currentCard.repetitions;
    let interval = currentCard.intervalDays;
    let ef = currentCard.easeFactor;

    if (quality < 3) {
      reps = 0;
      interval = 1;
    } else {
      if (reps === 0) interval = 1;
      else if (reps === 1) interval = 3;
      else interval = Math.round(interval * ef);
      reps += 1;
      if (quality === 5) interval = Math.max(interval + 2, Math.round(interval * 1.3));
    }
    ef = Math.max(1.3, Number((ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2)));
    const nextDate = new Date(Date.now() + interval * 24 * 60 * 60 * 1000).toISOString();

    setShowBack(false);
    await onRateCard(currentCard.id, {
      repetitions: reps,
      intervalDays: interval,
      easeFactor: ef,
      nextReviewAt: nextDate,
      lastReviewedAt: new Date().toISOString(),
      known: quality >= 4,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Spaced Repetition Queue</h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Adaptive SM-2 scheduling expands review intervals as concepts consolidate in memory.
          </p>
        </div>
        <span className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
          {dueCards.length} Cards Due Now · {cards.length} Total Deck
        </span>
      </div>

      {currentCard && (
        <div
          className="rounded-xl border p-6 space-y-6"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>Current Interval: <strong className="font-mono-tabular">{currentCard.intervalDays}d</strong></span>
            <span>Ease Factor: <strong className="font-mono-tabular">{currentCard.easeFactor}</strong></span>
          </div>

          <div className="py-6 text-center space-y-4">
            <h3 className="font-display text-2xl font-bold">{currentCard.front}</h3>
            {showBack ? (
              <p className="mx-auto max-w-xl text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {currentCard.back}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setShowBack(true)}
                className="inline-flex items-center gap-2 rounded-lg border px-5 py-2.5 text-sm font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
              >
                <RotateCw className="h-4 w-4" />
                Show Answer
              </button>
            )}
          </div>

          {showBack && (
            <div className="grid grid-cols-2 gap-2.5 border-t pt-5 sm:grid-cols-4" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() => rate(1)}
                className="rounded-lg border px-3 py-2.5 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--semantic-danger)', color: 'var(--semantic-danger)', backgroundColor: 'var(--semantic-danger-soft)' }}
              >
                Again (1d)
              </button>
              <button
                type="button"
                onClick={() => rate(3)}
                className="rounded-lg border px-3 py-2.5 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--semantic-warn)', color: 'var(--semantic-warn)', backgroundColor: 'var(--semantic-warn-soft)' }}
              >
                Hard ({Math.max(1, currentCard.intervalDays)}d)
              </button>
              <button
                type="button"
                onClick={() => rate(4)}
                className="rounded-lg border px-3 py-2.5 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}
              >
                Good ({currentCard.repetitions <= 1 ? 3 : Math.round(currentCard.intervalDays * currentCard.easeFactor)}d)
              </button>
              <button
                type="button"
                onClick={() => rate(5)}
                className="rounded-lg border px-3 py-2.5 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--semantic-success)', color: 'var(--semantic-success)', backgroundColor: 'var(--semantic-success-soft)' }}
              >
                Easy ({Math.max(4, Math.round(currentCard.intervalDays * currentCard.easeFactor * 1.3))}d)
              </button>
            </div>
          )}
        </div>
      )}

      <div
        className="rounded-xl border p-5 space-y-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <h3 className="font-display text-base font-semibold">Upcoming Review Schedule</h3>
        <div className="divide-y text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
          {cards.slice(0, 8).map((c) => {
            const isDue = new Date(c.nextReviewAt).getTime() <= nowMs;
            return (
              <div key={c.id} className="flex items-center justify-between py-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <span className="font-medium">{c.front}</span>
                <span
                  className="font-mono-tabular"
                  style={{ color: isDue ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                >
                  {isDue ? 'Due now' : `Next: ${new Date(c.nextReviewAt).toLocaleDateString()} (${c.intervalDays}d)`}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
