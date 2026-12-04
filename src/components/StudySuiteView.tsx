import { useEffect, useState } from 'react';
import {
  DEFAULT_CHUNKS,
  DEFAULT_FLASHCARDS,
  DEFAULT_VISUAL_NODES,
} from '../data/curriculum';
import { FileUp } from 'lucide-react';
import type {
  BlurtingEntry,
  ChunkGroup,
  DailyStreakSummary,
  FeynmanEntry,
  FlashcardItem,
  LayoutPreferences,
  PomodoroLog,
  Recall321Entry,
  ReviewerGuide,
  StudyMethodId,
  StudyQuestion,
  StudyTopic,
  StudyWorkspaceData,
  UserAccount,
  VisualConceptNode,
} from '../types';
import { apiRequest } from '../utils/api';
import { getLocalDateString } from '../utils/localDate';
import { getVisitorId } from '../utils/visitor';
import { DailyStreakStrip } from './DailyStreakStrip';
import type { ImportedKitResult } from './ImportLessonModal';
import { BlurtingTool, ChunkingTool, FeynmanTool, PomodoroTool } from './study/StudyToolsPartA';
import { FlashcardsTool, MemorizingTool, Recall321Tool, SpacedRepetitionTool } from './study/StudyToolsPartB';
import { InterleavingTool, VisualAidsTool } from './study/StudyToolsPartC';

interface StudySuiteViewProps {
  user: UserAccount | null;
  activeMethod: StudyMethodId;
  onSelectMethod: (method: StudyMethodId) => void;
  preferences: LayoutPreferences;
  latestImportedKit: ImportedKitResult | null;
  streak?: DailyStreakSummary | null;
  onStreakUpdated?: (streak: DailyStreakSummary) => void;
  onWorkspaceLoaded: (topics: StudyTopic[], questions: StudyQuestion[], guides: ReviewerGuide[]) => void;
  onOpenImport: () => void;
  onLaunchPracticeExam: () => void;
  onRequireAuth: () => void;
}

const METHODS: { id: StudyMethodId; label: string }[] = [
  { id: 'pomodoro', label: 'Pomodoro Method' },
  { id: 'feynman', label: 'Feynman Method' },
  { id: 'blurting', label: 'Blurting Method' },
  { id: 'chunking', label: 'Chunking Method' },
  { id: 'flashcards', label: 'Flash Cards' },
  { id: 'memorizing', label: 'Memorizing' },
  { id: 'recall321', label: '3-2-1 Recall' },
  { id: 'practice_test', label: 'Practice Test / Exam' },
  { id: 'spaced_repetition', label: 'Spaced Repetition' },
  { id: 'interleaving', label: 'Interleaving' },
  { id: 'visual_aids', label: 'Visual Aids' },
];

function createFallbackWorkspace(): StudyWorkspaceData {
  return {
    flashcards: DEFAULT_FLASHCARDS.map((c) => ({ ...c })),
    feynmanNotes: [],
    blurtingEntries: [],
    chunkGroups: DEFAULT_CHUNKS.map((c) => ({ ...c })),
    recall321Entries: [],
    pomodoroLogs: [],
    visualNodes: DEFAULT_VISUAL_NODES.map((n) => ({ ...n })),
    customTopics: [],
    customQuestions: [],
    reviewerGuides: [],
  };
}

export function StudySuiteView({
  user,
  activeMethod,
  onSelectMethod,
  preferences,
  latestImportedKit,
  streak = null,
  onStreakUpdated,
  onWorkspaceLoaded,
  onOpenImport,
  onLaunchPracticeExam,
  onRequireAuth,
}: StudySuiteViewProps) {
  const [workspace, setWorkspace] = useState<StudyWorkspaceData>(createFallbackWorkspace);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!user) {
      setWorkspace(createFallbackWorkspace());
      return;
    }
    setLoading(true);
    apiRequest<{ workspace: StudyWorkspaceData }>('/api/study/workspace')
      .then((res) => {
        if (active) {
          setWorkspace(res.workspace);
          onWorkspaceLoaded(
            res.workspace.customTopics || [],
            res.workspace.customQuestions || [],
            res.workspace.reviewerGuides || []
          );
        }
      })
      .catch(() => {
        // fallback gracefully
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, onWorkspaceLoaded]);

  useEffect(() => {
    if (!latestImportedKit) return;
    setWorkspace((ws) => {
      if (ws.customTopics.some((t) => t.id === latestImportedKit.topic.id)) return ws;
      return {
        ...ws,
        customTopics: [latestImportedKit.topic, ...ws.customTopics],
        customQuestions: [...latestImportedKit.questions, ...ws.customQuestions],
        flashcards: [...latestImportedKit.flashcards, ...ws.flashcards],
        chunkGroups: [...latestImportedKit.chunkGroups, ...ws.chunkGroups],
        visualNodes:
          latestImportedKit.visualNodes.length > 0 ? latestImportedKit.visualNodes : ws.visualNodes,
        reviewerGuides: latestImportedKit.reviewerGuide
          ? [latestImportedKit.reviewerGuide, ...(ws.reviewerGuides || [])]
          : ws.reviewerGuides || [],
      };
    });
  }, [latestImportedKit]);

  async function handleLogPomodoro(label: string, focusMinutes: number) {
    const optimistic: PomodoroLog = {
      id: `pom_${Date.now()}`,
      label,
      focusMinutes,
      completedAt: new Date().toISOString(),
    };
    setWorkspace((ws) => ({ ...ws, pomodoroLogs: [optimistic, ...ws.pomodoroLogs] }));
    if (user) {
      try {
        const res = await apiRequest<{
          entry: PomodoroLog;
          streak?: DailyStreakSummary;
        }>('/api/study/pomodoro', {
          method: 'POST',
          body: JSON.stringify({
            label,
            focusMinutes,
            localDate: getLocalDateString(),
            visitorId: getVisitorId(),
          }),
        });
        setWorkspace((ws) => ({
          ...ws,
          pomodoroLogs: [res.entry, ...ws.pomodoroLogs.filter((l) => l.id !== optimistic.id)],
        }));
        if (res.streak) onStreakUpdated?.(res.streak);
      } catch {
        // keep local entry
      }
    }
  }

  async function handleSaveFeynman(entry: Omit<FeynmanEntry, 'id' | 'updatedAt'>) {
    const optimistic: FeynmanEntry = {
      id: `fey_${Date.now()}`,
      ...entry,
      updatedAt: new Date().toISOString(),
    };
    setWorkspace((ws) => ({ ...ws, feynmanNotes: [optimistic, ...ws.feynmanNotes] }));
    if (user) {
      const res = await apiRequest<{
        entry: FeynmanEntry;
        streak?: DailyStreakSummary;
      }>('/api/study/feynman', {
        method: 'POST',
        body: JSON.stringify({
          ...entry,
          localDate: getLocalDateString(),
          visitorId: getVisitorId(),
        }),
      });
      setWorkspace((ws) => ({
        ...ws,
        feynmanNotes: [res.entry, ...ws.feynmanNotes.filter((n) => n.id !== optimistic.id)],
      }));
      if (res.streak) onStreakUpdated?.(res.streak);
    }
  }

  async function handleSaveBlurting(entry: Omit<BlurtingEntry, 'id' | 'createdAt'>) {
    const optimistic: BlurtingEntry = {
      id: `blt_${Date.now()}`,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((ws) => ({ ...ws, blurtingEntries: [optimistic, ...ws.blurtingEntries] }));
    if (user) {
      const res = await apiRequest<{
        entry: BlurtingEntry;
        streak?: DailyStreakSummary;
      }>('/api/study/blurting', {
        method: 'POST',
        body: JSON.stringify({
          ...entry,
          localDate: getLocalDateString(),
          visitorId: getVisitorId(),
        }),
      });
      setWorkspace((ws) => ({
        ...ws,
        blurtingEntries: [res.entry, ...ws.blurtingEntries.filter((b) => b.id !== optimistic.id)],
      }));
      if (res.streak) onStreakUpdated?.(res.streak);
    }
  }

  async function handleSaveChunks(next: ChunkGroup[]) {
    setWorkspace((ws) => ({ ...ws, chunkGroups: next }));
    if (user) {
      await apiRequest('/api/study/chunks', {
        method: 'PUT',
        body: JSON.stringify({ chunkGroups: next }),
      });
    }
  }

  async function handleCreateCard(front: string, back: string, topicId: string) {
    const optimistic: FlashcardItem = {
      id: `fc_${Date.now()}`,
      topicId,
      front,
      back,
      known: false,
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewAt: new Date().toISOString(),
    };
    setWorkspace((ws) => ({ ...ws, flashcards: [optimistic, ...ws.flashcards] }));
    if (user) {
      const res = await apiRequest<{ card: FlashcardItem }>('/api/study/flashcards', {
        method: 'POST',
        body: JSON.stringify({ front, back, topicId }),
      });
      setWorkspace((ws) => ({
        ...ws,
        flashcards: [res.card, ...ws.flashcards.filter((c) => c.id !== optimistic.id)],
      }));
    }
  }

  async function handleUpdateCard(id: string, patch: Partial<FlashcardItem>) {
    setWorkspace((ws) => ({
      ...ws,
      flashcards: ws.flashcards.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    if (user) {
      const res = await apiRequest<{
        card: FlashcardItem;
        streak?: DailyStreakSummary;
      }>(`/api/study/flashcards/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...patch,
          localDate: getLocalDateString(),
          visitorId: getVisitorId(),
        }),
      });
      if (res.streak) {
        onStreakUpdated?.(res.streak);
      }
    }
  }

  async function handleDeleteCard(id: string) {
    setWorkspace((ws) => ({
      ...ws,
      flashcards: ws.flashcards.filter((c) => c.id !== id),
    }));
    if (user) {
      await apiRequest(`/api/study/flashcards/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    }
  }

  async function handleSaveRecall321(entry: Omit<Recall321Entry, 'id' | 'createdAt'>) {
    const optimistic: Recall321Entry = {
      id: `r321_${Date.now()}`,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((ws) => ({ ...ws, recall321Entries: [optimistic, ...ws.recall321Entries] }));
    if (user) {
      const res = await apiRequest<{
        entry: Recall321Entry;
        streak?: DailyStreakSummary;
      }>('/api/study/recall321', {
        method: 'POST',
        body: JSON.stringify({
          ...entry,
          localDate: getLocalDateString(),
          visitorId: getVisitorId(),
        }),
      });
      setWorkspace((ws) => ({
        ...ws,
        recall321Entries: [res.entry, ...ws.recall321Entries.filter((r) => r.id !== optimistic.id)],
      }));
      if (res.streak) onStreakUpdated?.(res.streak);
    }
  }

  async function handleSaveVisualNodes(next: VisualConceptNode[]) {
    setWorkspace((ws) => ({ ...ws, visualNodes: next }));
    if (user) {
      await apiRequest('/api/study/visual-nodes', {
        method: 'PUT',
        body: JSON.stringify({ visualNodes: next }),
      });
    }
  }

  function renderMethodBody() {
    switch (activeMethod) {
      case 'pomodoro':
        return <PomodoroTool logs={workspace.pomodoroLogs} onLogCycle={handleLogPomodoro} />;
      case 'feynman':
        return <FeynmanTool notes={workspace.feynmanNotes} onSaveNote={handleSaveFeynman} />;
      case 'blurting':
        return (
          <BlurtingTool
            entries={workspace.blurtingEntries}
            customTopics={workspace.customTopics}
            onSaveBlurting={handleSaveBlurting}
          />
        );
      case 'chunking':
        return <ChunkingTool chunks={workspace.chunkGroups} onSaveChunks={handleSaveChunks} />;
      case 'flashcards':
        return (
          <FlashcardsTool
            cards={workspace.flashcards}
            onCreateCard={handleCreateCard}
            onUpdateCard={handleUpdateCard}
            onDeleteCard={handleDeleteCard}
          />
        );
      case 'memorizing':
        return <MemorizingTool customTopics={workspace.customTopics} />;
      case 'recall321':
        return <Recall321Tool entries={workspace.recall321Entries} onSaveEntry={handleSaveRecall321} />;
      case 'practice_test':
        return (
          <div
            className="rounded-xl border p-8 space-y-4"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <h2 className="font-display text-2xl font-bold">Practice Test &amp; Reviewer</h2>
            <p className="max-w-2xl text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Launch the Review Lab to take an Arcade Practice Exam (with countdown timer, streak counter, and instant explanations) or upload photos of your notes and papers for a full study reviewer.
            </p>
            <button
              type="button"
              onClick={onLaunchPracticeExam}
              className="rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              Open Practice Exam in Review Lab
            </button>
          </div>
        );
      case 'spaced_repetition':
        return <SpacedRepetitionTool cards={workspace.flashcards} onRateCard={handleUpdateCard} />;
      case 'interleaving':
        return <InterleavingTool customQuestions={workspace.customQuestions} />;
      case 'visual_aids':
        return <VisualAidsTool nodes={workspace.visualNodes} onSaveNodes={handleSaveVisualNodes} />;
      default:
        return null;
    }
  }

  return (
    <div className="space-y-6">
      <DailyStreakStrip streak={streak} />

      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-3.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-0.5">
          <p className="text-sm font-semibold">Have teacher PDFs, notes, or notebook photos?</p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Upload paper/notebook photos, PDFs, or pasted text to get a step-by-step reviewer explanation, flashcards, chunks, and practice quizzes.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {!user && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="text-xs font-semibold underline cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              Sign In to Sync
            </button>
          )}
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
          >
            <FileUp className="h-4 w-4" />
            Import Notes / Photos
          </button>
        </div>
      </div>

      {preferences.layout === 'topbar' ? (
        <div className="space-y-6">
          <div
            className="flex flex-wrap items-center gap-1.5 rounded-xl border p-2"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            {METHODS.map((m) => {
              const active = activeMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMethod(m.id)}
                  className="rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <div>{loading ? <p className="text-sm">Loading study workspace...</p> : renderMethodBody()}</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="lg:col-span-3">
            <div
              className="rounded-xl border p-2 space-y-1"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <p className="px-3 py-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Study Methods
              </p>
              {METHODS.map((m) => {
                const active = activeMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMethod(m.id)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="lg:col-span-9">
            {loading ? <p className="text-sm">Loading study workspace...</p> : renderMethodBody()}
          </div>
        </div>
      )}
    </div>
  );
}
