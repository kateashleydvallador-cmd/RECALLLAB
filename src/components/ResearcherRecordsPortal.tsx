import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { ResearcherRecordsResponse, ResearcherStudentRecord, ThemeId } from '../types';
import { apiRequest } from '../utils/api';
import { ArcadeBackground } from './ArcadeBackground';

interface ResearcherRecordsPortalProps {
  theme: ThemeId;
  onExitPortal: () => void;
}

interface PortalStatus {
  configured: boolean;
  envConfigured: boolean;
  authenticated: boolean;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds < 1) return '0s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [
    headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','),
    ...rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function ResearcherRecordsPortal({ theme, onExitPortal }: ResearcherRecordsPortalProps) {
  const [status, setStatus] = useState<PortalStatus | null>(null);
  const [portalToken, setPortalToken] = useState<string | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [records, setRecords] = useState<ResearcherRecordsResponse | null>(null);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'people' | 'quizzes'>('people');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'registered' | 'guest'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const checkStatus = useCallback(async () => {
    try {
      const res = await apiRequest<PortalStatus>('/api/researcher/portal/status');
      setStatus(res);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach researcher portal.');
    }
  }, []);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  const fetchRecords = useCallback(async (token: string) => {
    setLoadingRecords(true);
    setRecordsError(null);
    try {
      const res = await apiRequest<ResearcherRecordsResponse>('/api/researcher/records', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setRecords(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load researcher records.';
      if (msg.toLowerCase().includes('authorization')) {
        setPortalToken(null);
      }
      setRecordsError(msg);
    } finally {
      setLoadingRecords(false);
    }
  }, []);

  useEffect(() => {
    if (portalToken) {
      void fetchRecords(portalToken);
    }
  }, [portalToken, fetchRecords]);

  async function handleSetupSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passcode.trim();
    if (trimmed.length < 8) {
      setAuthError('Passcode must be at least 8 characters long.');
      return;
    }
    if (trimmed !== confirmPasscode.trim()) {
      setAuthError('Passcodes do not match.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string }>('/api/researcher/portal/setup', {
        method: 'POST',
        body: JSON.stringify({ passcode: trimmed }),
      });
      setPasscode('');
      setConfirmPasscode('');
      setStatus({ configured: true, envConfigured: false, authenticated: true });
      setPortalToken(res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save passcode.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleUnlockSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) {
      setAuthError('Enter your researcher passcode.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = await apiRequest<{ token: string }>('/api/researcher/portal/unlock', {
        method: 'POST',
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      setPasscode('');
      setPortalToken(res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Incorrect researcher passcode.');
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLockPortal() {
    setPortalToken(null);
    setRecords(null);
    setPasscode('');
    setConfirmPasscode('');
    setAuthError(null);
  }

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const filteredStudents = useMemo(() => {
    if (!records) return [];
    const q = searchQuery.trim().toLowerCase();
    return records.studentRecords.filter((rec) => {
      if (typeFilter !== 'all' && rec.studentType !== typeFilter) return false;
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q) ||
        rec.section.toLowerCase().includes(q) ||
        rec.pagesVisited.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [records, searchQuery, typeFilter]);

  const filteredQuizzes = useMemo(() => {
    if (!records) return [];
    const q = searchQuery.trim().toLowerCase();
    return records.quizSessions.filter((quiz) => {
      if (typeFilter !== 'all' && quiz.studentType !== typeFilter) return false;
      if (!q) return true;
      return (
        quiz.studentName.toLowerCase().includes(q) ||
        quiz.section.toLowerCase().includes(q) ||
        quiz.participantCode.toLowerCase().includes(q) ||
        quiz.topicTitle.toLowerCase().includes(q) ||
        quiz.assessmentForm.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, typeFilter]);

  function handleExportPeopleCsv() {
    if (!records) return;
    downloadCsvFile(
      'recalllab_student_progress_records.csv',
      [
        'Name',
        'Type',
        'Email',
        'Section',
        'FirstEntered',
        'LastActive',
        'Visits',
        'AreasUsed',
        'QuizzesCompleted',
        'AverageAccuracyPct',
        'BestAccuracyPct',
        'BestPoints',
        'BestStreak',
        'DailyStreakDays',
        'BestDailyStreakDays',
        'TotalActiveDays',
        'QuizTimeSeconds',
        'FlashcardsKnown',
        'PomodoroMinutes',
        'FeynmanNotes',
        'BlurtingEntries',
        'Recall321Entries',
        'SavedReviewers',
      ],
      filteredStudents.map((r: ResearcherStudentRecord) => [
        r.name,
        r.studentType,
        r.email,
        r.section,
        r.createdAt,
        r.lastActiveAt,
        r.visitCount,
        r.pagesVisited.join(' | '),
        r.quizzesCompleted,
        r.averageAccuracyPct ?? '',
        r.bestAccuracyPct ?? '',
        r.bestScorePoints,
        r.bestStreak,
        r.dailyStreakDays ?? 1,
        r.bestDailyStreakDays ?? 1,
        r.totalActiveDays ?? 1,
        r.totalTimeOnTaskSeconds,
        r.studyProgress.flashcardsKnown,
        r.studyProgress.pomodoroMinutes,
        r.studyProgress.feynmanCount,
        r.studyProgress.blurtingCount,
        r.studyProgress.recall321Count,
        r.studyProgress.reviewerGuidesCount,
      ])
    );
  }

  function handleExportQuizzesCsv() {
    if (!records) return;
    downloadCsvFile(
      'recalllab_all_quiz_scores.csv',
      [
        'CompletedAt',
        'StudentName',
        'Type',
        'Section',
        'ParticipantCode',
        'AssessmentForm',
        'Topic',
        'Correct',
        'TotalQuestions',
        'AccuracyPct',
        'Points',
        'MaxStreak',
        'TimeSeconds',
        'Mode',
      ],
      filteredQuizzes.map((q) => [
        q.completedAt,
        q.studentName,
        q.studentType,
        q.section,
        q.participantCode,
        q.assessmentForm,
        q.topicTitle,
        q.correctCount,
        q.questionsAnswered,
        q.accuracyPct,
        q.scorePoints,
        q.maxStreak,
        q.timeOnTaskSeconds,
        q.interfaceMode,
      ])
    );
  }

  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <ArcadeBackground theme={theme} />

      <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 flex-col px-4 py-8 sm:px-8">
        {!portalToken ? (
          <div className="my-auto mx-auto w-full max-w-md">
            <div
              className="rounded-2xl border p-6 sm:p-7 shadow-2xl space-y-5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div className="flex items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="space-y-1">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Private Researcher Dimension
                  </span>
                  <h1 className="font-display text-xl font-bold">
                    {status && !status.configured
                      ? 'Set Researcher Passcode'
                      : 'Researcher Records Portal'}
                  </h1>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {status && !status.configured
                      ? 'Create a private researcher passcode (minimum 8 characters) to lock student entry logs, study progress, and quiz score records.'
                      : 'Restricted to Grade 12 – CCS researchers. Enter your passcode to inspect student attendance, progress, and scores.'}
                  </p>
                </div>
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  {status && !status.configured ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                </div>
              </div>

              {status === null ? (
                <p className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Checking researcher access status...
                </p>
              ) : !status.configured ? (
                <form onSubmit={handleSetupSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      New Researcher Passcode
                    </label>
                    <div className="relative">
                      <input
                        type={showPasscode ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full rounded-lg border px-3 py-2.5 pr-10 text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((v) => !v)}
                        aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-2.5 top-2.5 p-1 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Confirm Passcode
                    </label>
                    <input
                      type={showPasscode ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      placeholder="Re-enter passcode"
                      className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>

                  {authError && (
                    <p
                      className="rounded-lg px-3 py-2 text-xs font-medium"
                      style={{ backgroundColor: 'var(--semantic-danger-soft)', color: 'var(--semantic-danger)' }}
                    >
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                  >
                    {authLoading ? 'Saving Passcode...' : 'Save Passcode & Open Records'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleUnlockSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Researcher Passcode
                    </label>
                    <div className="relative">
                      <input
                        type={showPasscode ? 'text' : 'password'}
                        required
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Enter researcher passcode"
                        className="w-full rounded-lg border px-3 py-2.5 pr-10 text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((v) => !v)}
                        aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-2.5 top-2.5 p-1 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {authError && (
                    <p
                      className="rounded-lg px-3 py-2 text-xs font-medium"
                      style={{ backgroundColor: 'var(--semantic-danger-soft)', color: 'var(--semantic-danger)' }}
                    >
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                  >
                    {authLoading ? 'Verifying...' : 'Unlock Records Portal'}
                  </button>
                </form>
              )}

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={onExitPortal}
                  className="text-xs font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Return to RecallLab Website
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Header Bar */}
            <div
              className="flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div>
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Grade 12 – CCS Researcher Records
                </span>
                <h1 className="mt-1 font-display text-2xl font-bold">Student Activity &amp; Score Records</h1>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Private log of students and visitors who entered RecallLab, sections used, study progress, and quiz scores.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => portalToken && void fetchRecords(portalToken)}
                  disabled={loadingRecords}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRecords ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={handleExportPeopleCsv}
                  disabled={!records}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Export People CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportQuizzesCsv}
                  disabled={!records}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Scores CSV
                </button>
                <button
                  type="button"
                  onClick={handleLockPortal}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Lock Portal
                </button>
              </div>
            </div>

            {recordsError && (
              <div
                className="rounded-xl border px-4 py-3 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--semantic-danger-soft)',
                  borderColor: 'var(--semantic-danger)',
                  color: 'var(--semantic-danger)',
                }}
              >
                {recordsError}
              </div>
            )}

            {/* KPI Summary Cards */}
            {records && (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div
                  className="rounded-xl border p-4 space-y-1"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <span>People Entered</span>
                    <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <p className="font-display text-2xl font-bold">{records.summary.totalPeopleEntered}</p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {records.summary.registeredStudentsCount} registered · {records.summary.guestVisitorsCount} guests
                  </p>
                </div>

                <div
                  className="rounded-xl border p-4 space-y-1"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <span>Active Last 24h</span>
                    <Activity className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <p className="font-display text-2xl font-bold">{records.summary.activeLast24hCount}</p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Students &amp; visitors seen today
                  </p>
                </div>

                <div
                  className="rounded-xl border p-4 space-y-1"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <span>Quizzes &amp; Scores</span>
                    <Award className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <p className="font-display text-2xl font-bold">{records.summary.totalQuizSessions}</p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Avg accuracy:{' '}
                    {records.summary.averageAccuracyPct !== null
                      ? `${records.summary.averageAccuracyPct}%`
                      : 'No quizzes yet'}
                  </p>
                </div>

                <div
                  className="rounded-xl border p-4 space-y-1"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <span>Study Activity Logs</span>
                    <BookOpen className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <p className="font-display text-2xl font-bold">{records.summary.totalStudyLogsCount}</p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Reviewers, focus rounds &amp; flashcards
                  </p>
                </div>
              </div>
            )}

            {/* Filter & Tab Controls */}
            <div
              className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('people')}
                  className="rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: activeTab === 'people' ? 'var(--accent-primary)' : 'var(--bg-canvas)',
                    color: activeTab === 'people' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  People &amp; Progress ({filteredStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('quizzes')}
                  className="rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: activeTab === 'quizzes' ? 'var(--accent-primary)' : 'var(--bg-canvas)',
                    color: activeTab === 'quizzes' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  All Quiz Scores ({filteredQuizzes.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-64 sm:flex-none">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, email, section, topic..."
                    className="w-full rounded-lg border py-1.5 pl-8 pr-3 text-xs outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | 'registered' | 'guest')}
                  aria-label="Filter by student type"
                  className="rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <option value="all">All Users</option>
                  <option value="registered">Registered Accounts</option>
                  <option value="guest">Guests Only</option>
                </select>
              </div>
            </div>

            {/* Records List / Table */}
            {loadingRecords && !records ? (
              <div
                className="rounded-xl border p-8 text-center text-xs"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                Loading student &amp; visitor records...
              </div>
            ) : activeTab === 'people' ? (
              <div className="space-y-3">
                {filteredStudents.length === 0 ? (
                  <div
                    className="rounded-xl border p-8 text-center text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                  >
                    No matching student or visitor records found yet.
                  </div>
                ) : (
                  filteredStudents.map((rec) => {
                    const isExpanded = Boolean(expandedIds[rec.recordId]);
                    return (
                      <div
                        key={rec.recordId}
                        className="rounded-xl border overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-sm font-bold">{rec.name}</span>
                              <span
                                className="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                                style={{
                                  backgroundColor:
                                    rec.studentType === 'registered' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                                  color:
                                    rec.studentType === 'registered' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                }}
                              >
                                {rec.studentType === 'registered' ? 'Registered' : 'Guest'}
                              </span>
                              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                                {rec.section}
                              </span>
                            </div>
                            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {rec.email !== '—' ? `${rec.email} · ` : ''}
                              Entered {formatDateTime(rec.createdAt)} · Last active {formatDateTime(rec.lastActiveAt)} ·{' '}
                              {rec.visitCount} {rec.visitCount === 1 ? 'visit' : 'visits'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-4">
                            <div className="text-left sm:text-right">
                              <p className="text-xs font-semibold">
                                {rec.quizzesCompleted} {rec.quizzesCompleted === 1 ? 'quiz' : 'quizzes'}
                                {rec.bestAccuracyPct !== null ? ` · Best ${rec.bestAccuracyPct}%` : ''}
                              </p>
                              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Avg:{' '}
                                {rec.averageAccuracyPct !== null ? `${rec.averageAccuracyPct}%` : '—'} ·{' '}
                                {rec.studyProgress.pomodoroMinutes}m focus · {rec.studyProgress.reviewerGuidesCount}{' '}
                                reviewers
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleExpanded(rec.recordId)}
                              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                              style={{
                                borderColor: 'var(--border-hairline)',
                                backgroundColor: 'var(--bg-canvas)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {isExpanded ? 'Hide' : 'Details'}
                              {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div
                            className="border-t p-4 space-y-4 text-xs"
                            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                          >
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}>
                                <p style={{ color: 'var(--text-muted)' }}>Areas Used</p>
                                <p className="mt-1 font-semibold capitalize">
                                  {rec.pagesVisited.join(', ') || rec.currentSection}
                                </p>
                              </div>
                              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}>
                                <p style={{ color: 'var(--text-muted)' }}>Study Logs</p>
                                <p className="mt-1 font-semibold">
                                  {rec.studyProgress.flashcardsKnown} cards · {rec.studyProgress.feynmanCount} Feynman ·{' '}
                                  {rec.studyProgress.blurtingCount} Blurting · {rec.studyProgress.recall321Count} 3-2-1
                                </p>
                              </div>
                              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}>
                                <p style={{ color: 'var(--text-muted)' }}>Focus &amp; Quiz Time</p>
                                <p className="mt-1 font-semibold">
                                  {rec.studyProgress.pomodoroSessions} Pomodoros ({rec.studyProgress.pomodoroMinutes}m) · Quiz{' '}
                                  {formatDuration(rec.totalTimeOnTaskSeconds)}
                                </p>
                              </div>
                              <div className="rounded-lg border p-3" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}>
                                <p style={{ color: 'var(--text-muted)' }}>Best Score / Daily Streak</p>
                                <p className="mt-1 font-semibold">
                                  {rec.bestScorePoints} pts · {rec.bestStreak}x quiz · Day {rec.dailyStreakDays ?? 1}
                                </p>
                              </div>
                            </div>

                            {rec.reviewerTitles.length > 0 && (
                              <div>
                                <p className="mb-1.5 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                                  Uploaded / Saved Reviewer Topics:
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {rec.reviewerTitles.map((title, idx) => (
                                    <span
                                      key={`${rec.recordId}-rev-${idx}`}
                                      className="rounded-md border px-2 py-1 text-[11px]"
                                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                                    >
                                      {title}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div>
                              <p className="mb-2 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                                Quiz &amp; Assessment History ({rec.recentSessions.length}):
                              </p>
                              {rec.recentSessions.length === 0 ? (
                                <p style={{ color: 'var(--text-muted)' }}>No completed quizzes yet.</p>
                              ) : (
                                <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--border-hairline)' }}>
                                  <table className="w-full text-left text-xs">
                                    <thead style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}>
                                      <tr>
                                        <th className="px-3 py-2 font-semibold">Date</th>
                                        <th className="px-3 py-2 font-semibold">Topic / Assessment</th>
                                        <th className="px-3 py-2 font-semibold">Score</th>
                                        <th className="px-3 py-2 font-semibold">Accuracy</th>
                                        <th className="px-3 py-2 font-semibold">Time</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {rec.recentSessions.map((s) => (
                                        <tr
                                          key={s.id}
                                          className="border-t"
                                          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                                        >
                                          <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(s.completedAt)}</td>
                                          <td className="px-3 py-2">
                                            {s.topicTitle}
                                            {s.participantCode ? ` (${s.participantCode})` : ''}
                                          </td>
                                          <td className="px-3 py-2 font-semibold whitespace-nowrap">
                                            {s.correctCount}/{s.questionsAnswered} ({s.scorePoints} pts)
                                          </td>
                                          <td className="px-3 py-2 font-semibold" style={{ color: 'var(--accent-primary)' }}>
                                            {s.accuracyPct}%
                                          </td>
                                          <td className="px-3 py-2 whitespace-nowrap">{formatDuration(s.timeOnTaskSeconds)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div
                className="overflow-x-auto rounded-xl border"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                {filteredQuizzes.length === 0 ? (
                  <p className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    No matching quiz records found yet.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                      <tr>
                        <th className="px-4 py-3 font-semibold">Completed</th>
                        <th className="px-4 py-3 font-semibold">Student / Visitor</th>
                        <th className="px-4 py-3 font-semibold">Section</th>
                        <th className="px-4 py-3 font-semibold">Topic / Form</th>
                        <th className="px-4 py-3 font-semibold">Score</th>
                        <th className="px-4 py-3 font-semibold">Accuracy</th>
                        <th className="px-4 py-3 font-semibold">Streak</th>
                        <th className="px-4 py-3 font-semibold">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            Time
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredQuizzes.map((q) => (
                        <tr
                          key={q.id}
                          className="border-t"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <td className="px-4 py-3 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                            {formatDateTime(q.completedAt)}
                          </td>
                          <td className="px-4 py-3 font-semibold">
                            {q.studentName}
                            {q.participantCode && q.participantCode !== q.studentName ? (
                              <span className="ml-1.5 text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                ({q.participantCode})
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">{q.section}</td>
                          <td className="px-4 py-3">{q.topicTitle}</td>
                          <td className="px-4 py-3 whitespace-nowrap font-semibold">
                            {q.correctCount}/{q.questionsAnswered}
                          </td>
                          <td className="px-4 py-3 font-bold" style={{ color: 'var(--accent-primary)' }}>
                            {q.accuracyPct}%
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">{q.maxStreak}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{formatDuration(q.timeOnTaskSeconds)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={onExitPortal}
                className="text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--text-muted)' }}
              >
                Exit to RecallLab Website
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
