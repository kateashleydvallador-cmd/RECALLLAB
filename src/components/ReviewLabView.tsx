import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Flame,
  History,
  Lightbulb,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  DailyStreakSummary,
  QuestionTiming,
  ReviewerGuide,
  ReviewSessionRecord,
  StudyQuestion,
  StudyTopic,
  UserAccount,
} from '../types';
import { apiRequest, getAuthToken } from '../utils/api';
import { compressImageFile } from '../utils/fileHelpers';
import { getLocalDateString } from '../utils/localDate';
import { playTone } from '../utils/sound';
import { getVisitorId } from '../utils/visitor';
import { DailyStreakStrip } from './DailyStreakStrip';
import type { ImportedKitResult } from './ImportLessonModal';

interface ReviewLabViewProps {
  user: UserAccount | null;
  initialTab?: 'reviewer' | 'exam';
  initialTopicId?: string | null;
  initialGuideId?: string | null;
  customTopics: StudyTopic[];
  customQuestions: StudyQuestion[];
  reviewerGuides: ReviewerGuide[];
  dailyStreak?: DailyStreakSummary | null;
  onDailyStreakUpdated?: (streak: DailyStreakSummary) => void;
  onLessonImported: (kit: ImportedKitResult) => void;
  onQuestionsGenerated: (questions: StudyQuestion[]) => void;
  onRequireAuth: () => void;
  onQuizLockChange?: (locked: boolean) => void;
}

type LabTab = 'reviewer' | 'exam';
type ExamStage = 'setup' | 'active' | 'results';

interface UploadedPhoto {
  name: string;
  mimeType: string;
  data: string;
  previewUrl: string;
}

interface FollowUpMessage {
  question: string;
  answer: string;
}

function formatClock(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function ReviewLabView({
  user,
  initialTab = 'reviewer',
  initialTopicId,
  initialGuideId,
  customTopics,
  customQuestions,
  reviewerGuides,
  dailyStreak = null,
  onDailyStreakUpdated,
  onLessonImported,
  onQuestionsGenerated,
  onRequireAuth,
  onQuizLockChange,
}: ReviewLabViewProps) {
  const [activeTab, setActiveTab] = useState<LabTab>(initialTab);

  // Reviewer Upload & Display state
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(initialGuideId || reviewerGuides[0]?.id || null);
  const [showUploadForm, setShowUploadForm] = useState<boolean>(reviewerGuides.length === 0);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteLink, setNoteLink] = useState('');
  const [noteText, setNoteText] = useState('');
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Follow-up Tutor Q&A state
  const [askInput, setAskInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [qaMap, setQaMap] = useState<Record<string, FollowUpMessage[]>>({});

  // Practice Exam state
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    initialTopicId || customTopics[0]?.id || reviewerGuides[0]?.topicId || ''
  );
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState<number>(25);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [stage, setStage] = useState<ExamStage>('setup');
  const [examDeck, setExamDeck] = useState<StudyQuestion[]>([]);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [feedbackShown, setFeedbackShown] = useState(false);
  const [countdownLeft, setCountdownLeft] = useState(25);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [scorePoints, setScorePoints] = useState(0);
  const [lastPointsDelta, setLastPointsDelta] = useState(0);
  const [timings, setTimings] = useState<QuestionTiming[]>([]);
  const [sessionStartedIso, setSessionStartedIso] = useState<string>('');
  const [sessionCompletedIso, setSessionCompletedIso] = useState<string>('');
  const [savedRecordId, setSavedRecordId] = useState<string | null>(null);

  // Saved session logs viewer & guest session stats
  const [savedSessions, setSavedSessions] = useState<ReviewSessionRecord[]>([]);
  const [guestSessions, setGuestSessions] = useState<
    Array<{ correctCount: number; questionsAnswered: number; maxStreak: number; avgSpeed: number }>
  >([]);
  const [showSavedRecords, setShowSavedRecords] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const sessionStartRef = useRef<number>(0);
  const questionStartRef = useRef<number>(0);
  const questionStartedIsoRef = useRef<string>('');
  const seenCustomTopicIdsRef = useRef<Set<string>>(new Set(customTopics.map((t) => t.id)));

  useEffect(() => {
    if (initialTopicId) {
      setSelectedTopicId(initialTopicId);
      setActiveTab('exam');
      setStage('setup');
    }
  }, [initialTopicId]);

  useEffect(() => {
    if (initialGuideId) {
      setSelectedGuideId(initialGuideId);
      setActiveTab('reviewer');
      setShowUploadForm(false);
    }
  }, [initialGuideId]);

  useEffect(() => {
    if (!selectedGuideId && reviewerGuides.length > 0) {
      setSelectedGuideId(reviewerGuides[0].id);
      setShowUploadForm(false);
    }
  }, [reviewerGuides, selectedGuideId]);

  // Automatically switch Practice Exam source whenever new notes/files are uploaded
  useEffect(() => {
    const newest = customTopics[0];
    if (newest && !seenCustomTopicIdsRef.current.has(newest.id)) {
      seenCustomTopicIdsRef.current.add(newest.id);
      setSelectedTopicId(newest.id);
      setStage('setup');
    } else if ((!selectedTopicId || !customTopics.some((t) => t.id === selectedTopicId)) && newest) {
      setSelectedTopicId(newest.id);
    } else if (customTopics.length === 0 && selectedTopicId !== '') {
      setSelectedTopicId('');
    }
    for (const t of customTopics) {
      seenCustomTopicIdsRef.current.add(t.id);
    }
  }, [customTopics, selectedTopicId]);

  useEffect(() => {
    onQuizLockChange?.(false);
  }, [onQuizLockChange]);

  // Load saved quiz sessions for signed-in users
  useEffect(() => {
    if (!user) {
      setSavedSessions([]);
      return;
    }
    setLoadingSessions(true);
    apiRequest<{ sessions: ReviewSessionRecord[] }>('/api/research/sessions')
      .then((res) => {
        setSavedSessions(res.sessions || []);
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        setLoadingSessions(false);
      });
  }, [user]);

  const activeGuide = useMemo(
    () => reviewerGuides.find((g) => g.id === selectedGuideId) || reviewerGuides[0] || null,
    [reviewerGuides, selectedGuideId]
  );

  const uploadedTopics = customTopics;

  const topicPool = useMemo(() => {
    if (!selectedTopicId) {
      return [];
    }
    return customQuestions.filter((q) => q.topicId === selectedTopicId);
  }, [selectedTopicId, customQuestions]);

  const quizStats = useMemo(() => {
    const records = user
      ? savedSessions.map((s) => ({
          correctCount: s.correctCount,
          questionsAnswered: s.questionsAnswered,
          maxStreak: s.maxStreak,
          avgSpeed: s.taskVelocitySeconds,
        }))
      : guestSessions;

    if (records.length === 0) {
      return {
        attempts: 0,
        bestAccuracy: '—',
        bestStreak: '—',
        avgSpeed: '—',
      };
    }

    const bestAcc = Math.max(
      ...records.map((r) => Math.round((r.correctCount / Math.max(1, r.questionsAnswered)) * 100))
    );
    const bestStrk = Math.max(...records.map((r) => r.maxStreak || 0));
    const validSpeeds = records.map((r) => r.avgSpeed).filter((v) => v > 0);
    const avgSpd =
      validSpeeds.length > 0
        ? `${(validSpeeds.reduce((sum, v) => sum + v, 0) / validSpeeds.length).toFixed(1)}s`
        : '—';

    return {
      attempts: records.length,
      bestAccuracy: `${bestAcc}%`,
      bestStreak: String(bestStrk),
      avgSpeed: avgSpd,
    };
  }, [user, savedSessions, guestSessions]);

  const activeQuestions = examDeck.length > 0 ? examDeck : topicPool.slice(0, questionCount);
  const currentQuestion = activeQuestions[currentIdx];

  // Per-question 25-second countdown timer during active quiz
  useEffect(() => {
    if (activeTab !== 'exam' || stage !== 'active' || feedbackShown) return;

    const timer = window.setInterval(() => {
      setCountdownLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          handleTimeout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, stage, feedbackShown, currentIdx]);

  async function handlePhotoFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploadError(null);

    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) {
        setUploadError(`"${file.name}" is larger than 15 MB. Please choose a smaller photo.`);
        continue;
      }
      if (!file.type.startsWith('image/')) continue;

      try {
        const compressed = await compressImageFile(file);
        setPhotos((prev) =>
          prev.length >= 4 ? prev : [...prev, compressed]
        );
        if (!noteTitle.trim()) {
          setNoteTitle(file.name.replace(/\.(png|jpe?g|webp|heic)$/i, ''));
        }
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : `Could not read "${file.name}".`);
      }
    }
  }

  function handleDocFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);

    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.docx') || lowerName.endsWith('.doc')) {
      setUploadError('Word (.docx/.doc) files cannot be parsed directly. Please save/export as a PDF or copy-paste your text below.');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      setUploadError('Please upload a PDF or text file under 8 MB (or copy-paste the chapter text below).');
      return;
    }

    if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const commaIdx = dataUrl.indexOf(',');
        const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        setPdfBase64(b64);
        setPdfFileName(file.name);
        if (!noteTitle.trim()) {
          setNoteTitle(file.name.replace(/\.pdf$/i, ''));
        }
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setNoteText(String(reader.result || ''));
        setPdfBase64(null);
        setPdfFileName(file.name);
        if (!noteTitle.trim()) {
          setNoteTitle(file.name.replace(/\.(txt|md)$/i, ''));
        }
      };
      reader.readAsText(file);
    }
  }

  async function handleBuildReviewer() {
    if (photos.length === 0 && !pdfBase64 && !noteLink.trim() && !noteText.trim()) {
      setUploadError('Upload a photo of your paper/notebook, attach a PDF, paste a study link, or paste your notes first.');
      return;
    }
    setUploadError(null);
    setAnalyzing(true);
    try {
      const kit = await apiRequest<ImportedKitResult>('/api/materials/import', {
        method: 'POST',
        body: JSON.stringify({
          title: noteTitle.trim() || undefined,
          text: noteText.trim() || undefined,
          linkUrl: noteLink.trim() || undefined,
          pdfBase64: pdfBase64 || undefined,
          fileName: pdfFileName || undefined,
          images: photos.map((p) => ({
            name: p.name,
            mimeType: p.mimeType,
            data: p.data,
          })),
        }),
      });
      onLessonImported(kit);
      if (kit.reviewerGuide) {
        setSelectedGuideId(kit.reviewerGuide.id);
      }
      if (kit.topic?.id) {
        seenCustomTopicIdsRef.current.add(kit.topic.id);
        setSelectedTopicId(kit.topic.id);
        setStage('setup');
      }
      setShowUploadForm(false);
      setNoteTitle('');
      setNoteLink('');
      setNoteText('');
      setPdfBase64(null);
      setPdfFileName(null);
      setPhotos([]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to summarize your notes right now.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleAskReviewer(questionOverride?: string) {
    if (!activeGuide) return;
    const q = (questionOverride ?? askInput).trim();
    if (!q || asking) return;
    setAskError(null);
    setAsking(true);
    try {
      const res = await apiRequest<{ answer: string }>('/api/materials/reviewer/ask', {
        method: 'POST',
        body: JSON.stringify({
          title: activeGuide.title,
          summary: activeGuide.summary,
          extractedContext: activeGuide.extractedContext,
          question: q,
        }),
      });
      setQaMap((prev) => ({
        ...prev,
        [activeGuide.id]: [...(prev[activeGuide.id] || []), { question: q, answer: res.answer }],
      }));
      if (!questionOverride) setAskInput('');
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Could not get an answer right now.');
    } finally {
      setAsking(false);
    }
  }

  function handleAskSubmit(e: FormEvent) {
    e.preventDefault();
    void handleAskReviewer();
  }

  function beginActiveQuiz(deck: StudyQuestion[]) {
    const nowPerf = performance.now();
    const nowIso = new Date().toISOString();

    setExamDeck(deck);
    setStage('active');
    setCurrentIdx(0);
    setSelectedChoice(null);
    setFeedbackShown(false);
    setCountdownLeft(secondsPerQuestion);
    setStreak(0);
    setMaxStreak(0);
    setScorePoints(0);
    setLastPointsDelta(0);
    setTimings([]);
    setSavedRecordId(null);
    setSessionStartedIso(nowIso);
    setSessionCompletedIso('');
    sessionStartRef.current = nowPerf;
    questionStartRef.current = nowPerf;
    questionStartedIsoRef.current = nowIso;
  }

  async function startSession(topicOverride?: string, countOverride?: number) {
    const targetTopicId = topicOverride ?? selectedTopicId;
    const targetCount = countOverride ?? questionCount;

    if (!targetTopicId || uploadedTopics.length === 0) {
      setQuizError('Please upload a PDF, study link, photo, or notes in Notes & Photo Reviewer first.');
      return;
    }

    if (topicOverride) {
      setSelectedTopicId(topicOverride);
    }
    if (countOverride) {
      setQuestionCount(countOverride);
    }
    setQuizError(null);

    let pool = customQuestions.filter((q) => q.topicId === targetTopicId);

    if (pool.length < targetCount) {
      setGeneratingQuiz(true);
      try {
        const matchedTopic = uploadedTopics.find((t) => t.id === targetTopicId);
        const matchedGuide = reviewerGuides.find((g) => g.topicId === targetTopicId);
        const topicTitle = matchedTopic?.title || matchedGuide?.title || 'Uploaded Study Review';
        const contextParts = [
          matchedGuide?.summary,
          matchedGuide?.extractedContext,
          matchedTopic?.referenceSummary,
          matchedTopic?.keyTerms?.length ? `Key Terms: ${matchedTopic.keyTerms.join(', ')}` : '',
        ].filter(Boolean);

        const needed = targetCount - pool.length;
        const res = await apiRequest<{ questions: StudyQuestion[] }>('/api/materials/quiz/generate', {
          method: 'POST',
          body: JSON.stringify({
            topicId: targetTopicId,
            topicTitle,
            contextText: contextParts.join('\n\n'),
            count: needed,
            existingPrompts: pool.map((q) => q.prompt),
          }),
        });
        if (Array.isArray(res.questions) && res.questions.length > 0) {
          onQuestionsGenerated(res.questions);
          pool = [...pool, ...res.questions];
        }
      } catch (err) {
        setQuizError(
          err instanceof Error
            ? err.message
            : 'Unable to expand question bank right now. Starting with available questions.'
        );
      } finally {
        setGeneratingQuiz(false);
      }
    }

    if (pool.length === 0) {
      setQuizError('No questions found for this uploaded reviewer yet.');
      return;
    }

    const deck = [...pool].sort(() => Math.random() - 0.5).slice(0, targetCount);
    beginActiveQuiz(deck);
  }

  function handleTimeout() {
    if (!currentQuestion || feedbackShown) return;
    const endedIso = new Date().toISOString();
    const elapsed = Math.max(0.5, Number(((performance.now() - questionStartRef.current) / 1000).toFixed(2)));
    setSelectedChoice(null);
    setFeedbackShown(true);
    setStreak(0);
    setLastPointsDelta(0);
    if (soundEnabled) playTone('incorrect');

    setTimings((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        questionNumber: currentIdx + 1,
        prompt: currentQuestion.prompt,
        selectedIndex: null,
        correctIndex: currentQuestion.correctIndex,
        isCorrect: false,
        elapsedSeconds: elapsed,
        timedOut: true,
        unanswered: true,
        startedAt: questionStartedIsoRef.current,
        endedAt: endedIso,
        pointsAwarded: 0,
      },
    ]);
  }

  function handleSelectChoice(choiceIdx: number) {
    if (!currentQuestion || feedbackShown) return;
    const endedIso = new Date().toISOString();
    const elapsed = Math.max(0.2, Number(((performance.now() - questionStartRef.current) / 1000).toFixed(2)));
    const isCorrect = choiceIdx === currentQuestion.correctIndex;
    setSelectedChoice(choiceIdx);
    setFeedbackShown(true);

    let gained = 0;
    if (isCorrect) {
      const nextStreak = streak + 1;
      const speedBonus = Math.round((countdownLeft / secondsPerQuestion) * 40);
      const streakBonus = (nextStreak - 1) * 20;
      gained = 100 + speedBonus + streakBonus;
      setStreak(nextStreak);
      setMaxStreak((m) => Math.max(m, nextStreak));
      setScorePoints((s) => s + gained);
      setLastPointsDelta(gained);
      if (soundEnabled) playTone('correct');
    } else {
      setStreak(0);
      setLastPointsDelta(0);
      if (soundEnabled) playTone('incorrect');
    }

    setTimings((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        questionNumber: currentIdx + 1,
        prompt: currentQuestion.prompt,
        selectedIndex: choiceIdx,
        correctIndex: currentQuestion.correctIndex,
        isCorrect,
        elapsedSeconds: elapsed,
        timedOut: false,
        unanswered: false,
        startedAt: questionStartedIsoRef.current,
        endedAt: endedIso,
        pointsAwarded: gained,
      },
    ]);
  }

  async function finalizeQuizSession(finalTimings: QuestionTiming[], finalScore: number, finalMaxStreak: number) {
    const completedIso = new Date().toISOString();
    setSessionCompletedIso(completedIso);
    setStage('results');

    const totalSeconds = Math.max(
      1,
      Number(((performance.now() - sessionStartRef.current) / 1000).toFixed(1))
    );
    const answeredCount = finalTimings.length || activeQuestions.length;
    const correctCount = finalTimings.filter((t) => t.isCorrect).length;
    const timedOutCount = finalTimings.filter((t) => t.timedOut).length;
    const unansweredCount = finalTimings.filter((t) => t.unanswered || t.selectedIndex === null).length;
    const topicLabel =
      uploadedTopics.find((t) => t.id === selectedTopicId)?.title ||
      reviewerGuides.find((g) => g.topicId === selectedTopicId)?.title ||
      selectedTopicId;

    const assessmentFormLabel = 'Practice Exam';
    const targetTopic = selectedTopicId;
    const localDate = getLocalDateString();
    const visitorId = getVisitorId();

    if (user) {
      try {
        const res = await apiRequest<{
          session: ReviewSessionRecord;
          streak?: DailyStreakSummary;
        }>('/api/research/sessions', {
          method: 'POST',
          body: JSON.stringify({
            interfaceMode: 'arcade',
            topicId: targetTopic,
            topicTitle: topicLabel,
            questionsAnswered: answeredCount,
            correctCount,
            unansweredCount,
            timedOutCount,
            scorePoints: finalScore,
            maxStreak: finalMaxStreak,
            timeOnTaskSeconds: totalSeconds,
            lessonLockedDuringQuiz: false,
            isStandardized30: false,
            participantCode: user.respondentProfile?.studentIdCode || user.name,
            assessmentForm: assessmentFormLabel,
            questionTimings: finalTimings,
            startedAt: sessionStartedIso,
            completedAt: completedIso,
            localDate,
            visitorId,
          }),
        });
        if (res.session) {
          setSavedRecordId(res.session.id);
          setSavedSessions((prev) => [res.session, ...prev]);
        }
        if (res.streak) {
          onDailyStreakUpdated?.(res.streak);
        }
      } catch {
        // Silent fallback
      }
    } else {
      setGuestSessions((prev) => [
        ...prev,
        {
          correctCount,
          questionsAnswered: answeredCount,
          maxStreak: finalMaxStreak,
          avgSpeed: Number((totalSeconds / Math.max(1, answeredCount)).toFixed(1)),
        },
      ]);
      try {
        const res = await apiRequest<{
          ok: boolean;
          id: string;
          streak?: DailyStreakSummary;
        }>('/api/activity/guest-session', {
          method: 'POST',
          body: JSON.stringify({
            visitorId,
            localDate,
            interfaceMode: 'arcade',
            topicId: targetTopic,
            topicTitle: topicLabel,
            questionsAnswered: answeredCount,
            correctCount,
            unansweredCount,
            timedOutCount,
            scorePoints: finalScore,
            maxStreak: finalMaxStreak,
            timeOnTaskSeconds: totalSeconds,
            lessonLockedDuringQuiz: false,
            isStandardized30: false,
            assessmentForm: assessmentFormLabel,
            questionTimings: finalTimings,
            startedAt: sessionStartedIso,
            completedAt: completedIso,
          }),
        });
        if (res.streak) {
          onDailyStreakUpdated?.(res.streak);
        }
      } catch {
        // Silent fallback
      }
    }
  }

  async function handleNextQuestion() {
    if (!currentQuestion) return;
    if (currentIdx + 1 < activeQuestions.length) {
      const nextIso = new Date().toISOString();
      setCurrentIdx((idx) => idx + 1);
      setSelectedChoice(null);
      setFeedbackShown(false);
      setCountdownLeft(secondsPerQuestion);
      questionStartRef.current = performance.now();
      questionStartedIsoRef.current = nextIso;
      return;
    }

    await finalizeQuizSession(timings, scorePoints, maxStreak);
  }

  async function handleSubmitEarly() {
    const nowIso = new Date().toISOString();
    const completedTimings = [...timings];

    // Record current and remaining unsubmitted questions as unanswered
    for (let i = 0; i < activeQuestions.length; i++) {
      const q = activeQuestions[i];
      const alreadyLogged = completedTimings.some((t) => t.questionNumber === i + 1);
      if (!alreadyLogged) {
        const isCurrent = i === currentIdx;
        const elapsed = isCurrent
          ? Math.max(0.1, Number(((performance.now() - questionStartRef.current) / 1000).toFixed(2)))
          : 0;
        completedTimings.push({
          questionId: q.id,
          questionNumber: i + 1,
          prompt: q.prompt,
          selectedIndex: null,
          correctIndex: q.correctIndex,
          isCorrect: false,
          elapsedSeconds: elapsed,
          timedOut: false,
          unanswered: true,
          startedAt: isCurrent ? questionStartedIsoRef.current : nowIso,
          endedAt: nowIso,
          pointsAwarded: 0,
        });
      }
    }

    setTimings(completedTimings);
    await finalizeQuizSession(completedTimings, scorePoints, maxStreak);
  }

  function handleExportSessionCsv(sessionTimings: QuestionTiming[], label: string) {
    const headers = [
      'QuestionNumber',
      'QuestionID',
      'Status',
      'StartedAt_Appeared',
      'EndedAt_Submitted',
      'ResponseTimeSeconds',
      'SelectedChoiceIndex',
      'CorrectChoiceIndex',
      'PointsAwarded',
    ];
    const rows = sessionTimings.map((t, idx) => {
      const status = t.isCorrect
        ? 'Correct'
        : t.timedOut
        ? 'Timed Out (Unanswered)'
        : t.unanswered || t.selectedIndex === null
        ? 'Unanswered'
        : 'Incorrect';
      return [
        t.questionNumber ?? idx + 1,
        t.questionId,
        status,
        t.startedAt ?? '',
        t.endedAt ?? '',
        t.elapsedSeconds,
        t.selectedIndex ?? '',
        t.correctIndex ?? '',
        t.pointsAwarded ?? 0,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_timestamps.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleDownloadServerCsv(endpoint: string, filename: string) {
    const token = getAuthToken();
    const res = await fetch(endpoint, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const computedTotalSeconds = useMemo(() => {
    const sum = timings.reduce((acc, t) => acc + t.elapsedSeconds, 0);
    return Number(sum.toFixed(1));
  }, [timings]);

  const computedVelocity = useMemo(() => {
    if (timings.length === 0) return 0;
    return Number((computedTotalSeconds / timings.length).toFixed(2));
  }, [timings, computedTotalSeconds]);

  const correctTotal = timings.filter((t) => t.isCorrect).length;
  const timedOutTotal = timings.filter((t) => t.timedOut).length;
  const unansweredTotal = timings.filter((t) => t.unanswered || t.selectedIndex === null).length;
  const currentQa = activeGuide ? qaMap[activeGuide.id] || [] : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header & Mode Tabs */}
      <div
        className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h1 className="font-display text-3xl font-bold">Review Lab</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Upload notebook photos, PDFs, study links, or notes for an instant reviewer — it automatically becomes your timed Practice Exam.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-lg p-1 shrink-0"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('reviewer')}
            className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            style={{
              backgroundColor: activeTab === 'reviewer' ? 'var(--bg-surface)' : 'transparent',
              color: activeTab === 'reviewer' ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Notes &amp; Photo Reviewer
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('exam')}
            className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            style={{
              backgroundColor: activeTab === 'exam' ? 'var(--bg-surface)' : 'transparent',
              color: activeTab === 'exam' ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            <Trophy className="h-3.5 w-3.5" />
            Practice Exam
          </button>
        </div>
      </div>

      {/* TAB 1: NOTES & PHOTO REVIEWER */}
      {activeTab === 'reviewer' && (
        <div className="space-y-6">
          {reviewerGuides.length > 0 && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Your Reviewers:
                </span>
                {reviewerGuides.map((g) => {
                  const selected = !showUploadForm && activeGuide?.id === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setSelectedGuideId(g.id);
                        setShowUploadForm(false);
                      }}
                      className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
                      style={{
                        borderColor: selected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                        backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                        color: selected ? 'var(--accent-primary)' : 'var(--text-primary)',
                      }}
                    >
                      {g.title}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowUploadForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: showUploadForm ? 'var(--bg-subtle)' : 'var(--accent-primary)',
                  color: showUploadForm ? 'var(--text-primary)' : 'var(--accent-text)',
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                {showUploadForm ? 'Back to Reviewer' : 'Upload New Notes / Photo'}
              </button>
            </div>
          )}

          {(showUploadForm || !activeGuide) && (
            <div
              className="rounded-xl border p-6 space-y-5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold">Upload Notes, PDFs, Links, or Photos</h2>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Upload a PDF, paste a study link, take a photo of your notebook/worksheet, or paste notes below. RecallLab turns it into your study reviewer and Practice Exam.
                  </p>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="text-xs font-semibold underline cursor-pointer shrink-0"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Sign in to save reviewers
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Topic / Subject Title (Optional)
                </label>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g. GenMath Inverse Functions, CCS Call Handling, or Pag-aaral ng Kasaysayan"
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Study Link / URL (Optional)
                </label>
                <div className="relative flex items-center">
                  <Link2
                    className="pointer-events-none absolute left-3 h-4 w-4"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="url"
                    value={noteLink}
                    onChange={(e) => setNoteLink(e.target.value)}
                    placeholder='https://... (public webpage, PDF link, or Google Drive/Docs set to "Anyone with the link")'
                    className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center transition-colors hover:opacity-90"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--accent-primary)' }}
                >
                  <Camera className="mb-2 h-7 w-7" style={{ color: 'var(--accent-primary)' }} />
                  <span className="text-sm font-semibold">Upload Photo from Paper or Notebook</span>
                  <span className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Supports handwritten notebook pages, printed reviewers &amp; worksheets (up to 4 photos)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoFiles}
                    className="hidden"
                  />
                </label>

                <label
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-5 text-center transition-colors hover:opacity-90"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  {pdfFileName ? (
                    <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>
                      <FileText className="h-5 w-5 shrink-0" />
                      <span className="truncate max-w-[220px]">{pdfFileName}</span>
                    </div>
                  ) : (
                    <>
                      <Upload className="mb-2 h-7 w-7" style={{ color: 'var(--text-muted)' }} />
                      <span className="text-sm font-semibold">Upload PDF or Document Notes</span>
                      <span className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                        Teacher slides, PDFs, TXT, or Markdown handouts (up to 8 MB)
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,application/pdf,text/plain"
                    onChange={handleDocFile}
                    className="hidden"
                  />
                </label>
              </div>

              {photos.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Attached Photos ({photos.length}/4)
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {photos.map((photo, idx) => (
                      <div
                        key={idx}
                        className="relative overflow-hidden rounded-lg border"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                      >
                        <img src={photo.previewUrl} alt={photo.name} className="h-28 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove ${photo.name}`}
                          className="absolute right-1.5 top-1.5 rounded-md bg-black/75 p-1 text-white cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Paste or Type Your Notes
                </label>
                <textarea
                  rows={5}
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Paste lesson paragraphs, formulas, definitions, or reviewer outlines here..."
                  className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {uploadError && (
                <p
                  className="rounded-lg px-3.5 py-2.5 text-xs font-medium"
                  style={{ backgroundColor: 'var(--semantic-danger-soft)', color: 'var(--semantic-danger)' }}
                >
                  {uploadError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
                <button
                  type="button"
                  onClick={() => void handleBuildReviewer()}
                  disabled={analyzing || (photos.length === 0 && !pdfBase64 && !noteLink.trim() && !noteText.trim())}
                  className="inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-40"
                  style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                >
                  {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {analyzing ? 'Reading Notes & Explaining Concepts...' : 'Summarize & Explain Like a Reviewer'}
                </button>
              </div>
            </div>
          )}

          {!showUploadForm && activeGuide && (
            <div className="space-y-6">
              <div
                className="rounded-xl border p-6 space-y-4"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <span
                      className="inline-block rounded-md px-2.5 py-1 text-[11px] font-semibold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                    >
                      Study Reviewer · {activeGuide.sourceLabel}
                    </span>
                    <h2 className="font-display text-2xl font-bold">{activeGuide.title}</h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTopicId(activeGuide.topicId);
                        setActiveTab('exam');
                        setStage('setup');
                      }}
                      className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                    >
                      Take Practice Exam from These Notes
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div
                  className="rounded-lg border p-4 space-y-1.5"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                >
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    Big-Picture Summary
                  </h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {activeGuide.summary}
                  </p>
                </div>
              </div>

              {activeGuide.conceptExplanations.length > 0 && (
                <div className="space-y-4">
                  <h3 className="font-display text-xl font-bold">Concept-by-Concept Explanation</h3>
                  <div className="grid grid-cols-1 gap-4">
                    {activeGuide.conceptExplanations.map((concept, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border p-5 space-y-3"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-6 w-6 items-center justify-center rounded-md font-mono-tabular text-xs font-bold shrink-0"
                            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                          >
                            {idx + 1}
                          </span>
                          <h4 className="font-display text-base font-bold">{concept.heading}</h4>
                        </div>

                        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {concept.simpleExplanation}
                        </p>

                        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                          {concept.keyTakeaway && (
                            <div
                              className="rounded-lg border p-3 text-xs leading-relaxed"
                              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                            >
                              <span className="block font-semibold mb-1" style={{ color: 'var(--semantic-success)' }}>
                                Must-Remember Rule
                              </span>
                              {concept.keyTakeaway}
                            </div>
                          )}
                          {concept.exampleOrAnalogy && (
                            <div
                              className="rounded-lg border p-3 text-xs leading-relaxed"
                              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                            >
                              <span className="block font-semibold mb-1" style={{ color: 'var(--accent-primary)' }}>
                                Example / Memory Hook
                              </span>
                              {concept.exampleOrAnalogy}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {activeGuide.keyDefinitions.length > 0 && (
                  <div
                    className="rounded-xl border p-5 space-y-3"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                  >
                    <h3 className="font-display text-lg font-bold">Key Terms &amp; Formulas</h3>
                    <div className="space-y-2.5">
                      {activeGuide.keyDefinitions.map((kd, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border p-3"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                        >
                          <p className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                            {kd.term}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            {kd.definition}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeGuide.examTips.length > 0 && (
                  <div
                    className="rounded-xl border p-5 space-y-3"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-center gap-2">
                      <Lightbulb className="h-4 w-4" style={{ color: 'var(--semantic-warn)' }} />
                      <h3 className="font-display text-lg font-bold">Exam Pointers &amp; Watch-Outs</h3>
                    </div>
                    <ul className="space-y-2.5">
                      {activeGuide.examTips.map((tip, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 rounded-lg border p-3 text-xs leading-relaxed"
                          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--semantic-success)' }} />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div
                className="rounded-xl border p-6 space-y-4"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                  <div>
                    <h3 className="font-display text-lg font-bold">Ask Your Reviewer</h3>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Still confused about a line, formula, or step from your uploaded notes? Ask for a simpler breakdown or example.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    'Explain the main idea like I am brand new to this topic',
                    'Give me a sample problem or real-life scenario',
                    'What common mistakes should I avoid on a quiz?',
                  ].map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      disabled={asking}
                      onClick={() => void handleAskReviewer(promptText)}
                      className="rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer hover:opacity-90 disabled:opacity-50"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      {promptText}
                    </button>
                  ))}
                </div>

                {currentQa.length > 0 && (
                  <div className="space-y-3">
                    {currentQa.map((turn, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border p-4 space-y-2"
                        style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                      >
                        <p className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
                          You asked: {turn.question}
                        </p>
                        <p className="whitespace-pre-line text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                          {turn.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {askError && (
                  <p
                    className="rounded-lg px-3 py-2 text-xs font-medium"
                    style={{ backgroundColor: 'var(--semantic-danger-soft)', color: 'var(--semantic-danger)' }}
                  >
                    {askError}
                  </p>
                )}

                <form onSubmit={handleAskSubmit} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={askInput}
                    onChange={(e) => setAskInput(e.target.value)}
                    placeholder="Ask anything about these notes or photos..."
                    className="flex-1 rounded-lg border px-3.5 py-2.5 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={asking || !askInput.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                  >
                    {asking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    {asking ? 'Explaining...' : 'Ask Reviewer'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ARCADE PRACTICE EXAM & RESEARCH STUDY PROTOCOL */}
      {activeTab === 'exam' && (
        <div className="space-y-6">
          {/* SETUP STAGE */}
          {stage === 'setup' && (
            <div className="space-y-6">
              <DailyStreakStrip streak={dailyStreak} />

              <div
                className="rounded-xl border p-6 space-y-6"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                {/* Performance Stats */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div
                    className="rounded-lg border p-3.5"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Quizzes Done
                    </p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                      {quizStats.attempts}
                    </p>
                  </div>
                  <div
                    className="rounded-lg border p-3.5"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Best Accuracy
                    </p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold" style={{ color: 'var(--accent-primary)' }}>
                      {quizStats.bestAccuracy}
                    </p>
                  </div>
                  <div
                    className="rounded-lg border p-3.5"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Best Streak
                    </p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold" style={{ color: 'var(--semantic-warn)' }}>
                      {quizStats.bestStreak}
                    </p>
                  </div>
                  <div
                    className="rounded-lg border p-3.5"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Avg Speed
                    </p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold" style={{ color: '#22d3ee' }}>
                      {quizStats.avgSpeed}
                    </p>
                  </div>
                </div>

                {/* Exam Source (Uploaded Reviewers Only: PDF, Link, Photo, or Notes) */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Practice Exam Source (From Your Uploaded Reviewer)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('reviewer');
                        setShowUploadForm(true);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer hover:underline"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Upload PDF, Link, or Photo
                    </button>
                  </div>

                  {uploadedTopics.length === 0 ? (
                    <div
                      className="flex flex-col gap-3 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center sm:justify-between"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold">No uploaded reviewer yet</p>
                        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                          Upload a PDF, study link, notebook photo, or notes in Notes &amp; Photo Reviewer first — your Practice Exam will automatically use that material.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('reviewer');
                          setShowUploadForm(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Upload Reviewer Material
                      </button>
                    </div>
                  ) : (
                    <select
                      value={selectedTopicId}
                      onChange={(e) => setSelectedTopicId(e.target.value)}
                      className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {uploadedTopics.map((t) => {
                        const qCount = customQuestions.filter((q) => q.topicId === t.id).length;
                        return (
                          <option key={t.id} value={t.id}>
                            {t.title} ({qCount} Questions Ready)
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                {/* Number of Questions + Countdown Timer per Question */}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Number of Questions (10 to 50)
                    </label>
                    <div className="grid grid-cols-5 gap-2">
                      {[10, 20, 30, 40, 50].map((count) => {
                        const active = questionCount === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setQuestionCount(count)}
                            className="rounded-lg border py-2.5 font-mono-tabular text-xs font-semibold cursor-pointer"
                            style={{
                              borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                              backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                              color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                            }}
                          >
                            {count}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Countdown Timer per Question
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {[15, 20, 25, 30].map((sec) => {
                        const active = secondsPerQuestion === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setSecondsPerQuestion(sec)}
                            className="flex-1 rounded-lg border py-2.5 font-mono-tabular text-xs font-semibold cursor-pointer"
                            style={{
                              borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                              backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                              color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                            }}
                          >
                            {sec}s
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setSoundEnabled(!soundEnabled)}
                        aria-label={soundEnabled ? 'Mute feedback sounds' : 'Enable feedback sounds'}
                        className="rounded-lg border p-2.5 cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                      >
                        {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {quizError && (
                  <p
                    className="rounded-lg px-3.5 py-2 text-xs font-medium"
                    style={{ backgroundColor: 'var(--semantic-danger-soft)', color: 'var(--semantic-danger)' }}
                  >
                    {quizError}
                  </p>
                )}

                <div
                  className="flex flex-col gap-4 border-t pt-5 sm:flex-row sm:items-center sm:justify-between"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {uploadedTopics.length === 0
                      ? 'Upload a PDF, link, photo, or notes in Notes & Photo Reviewer to unlock your Practice Exam.'
                      : topicPool.length >= questionCount
                      ? `${questionCount} questions ready · ${secondsPerQuestion}s countdown per question.`
                      : `${topicPool.length} questions ready now · Starting will generate ${questionCount - topicPool.length} more questions from your reviewer.`}
                  </p>

                  <button
                    type="button"
                    disabled={generatingQuiz || uploadedTopics.length === 0}
                    onClick={() => void startSession()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    {generatingQuiz ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Preparing Exam...
                      </>
                    ) : (
                      <>
                        Start {questionCount}-Question Exam
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Saved Quiz Records & Timestamps Drawer (for signed-in respondents/researchers) */}
              {user && (
                <div
                  className="rounded-xl border p-5 space-y-4"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setShowSavedRecords((v) => !v)}
                      className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer"
                    >
                      <History className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                      Saved Quiz Scores &amp; Question Timestamps ({savedSessions.length})
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDownloadServerCsv('/api/research/export.csv', 'capstone_quiz_sessions.csv')}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export Sessions CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadServerCsv('/api/research/timings.csv', 'question_timestamps_log.csv')}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export All Question Timestamps CSV
                      </button>
                    </div>
                  </div>

                  {showSavedRecords && (
                    <div className="space-y-3 pt-2">
                      {loadingSessions ? (
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          Loading saved quiz records...
                        </p>
                      ) : savedSessions.length === 0 ? (
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          No quiz attempts saved yet. Complete a quiz above to record scores, unanswered items, and per-question timestamps.
                        </p>
                      ) : (
                        savedSessions.slice(0, 10).map((ses) => {
                          const timedOut = ses.timedOutCount ?? ses.questionTimings.filter((t) => t.timedOut).length;
                          const unanswered =
                            ses.unansweredCount ?? ses.questionTimings.filter((t) => t.unanswered || t.selectedIndex === null).length;
                          return (
                            <div
                              key={ses.id}
                              className="flex flex-col gap-2 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                            >
                              <div className="space-y-0.5">
                                <p className="text-xs font-bold">
                                  {ses.topicTitle} · {ses.userName}
                                </p>
                                <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                  Score: {ses.scorePoints} pts · Streak: {ses.maxStreak}x · Correct: {ses.correctCount}/{ses.questionsAnswered} · Timed Out: {timedOut} · Unanswered: {unanswered} · Avg: {ses.taskVelocitySeconds}s/Q
                                </p>
                                <p className="font-mono-tabular text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  Started: {formatClock(ses.startedAt)} · Submitted: {formatClock(ses.completedAt)}
                                  {ses.studyDurationSeconds ? ` · Studied: ${ses.studyDurationSeconds}s` : ''}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleExportSessionCsv(ses.questionTimings, ses.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer self-start sm:self-auto"
                                style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
                              >
                                <Download className="h-3.5 w-3.5" />
                                Question Log CSV
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ACTIVE QUIZ STAGE */}
          {stage === 'active' && currentQuestion && (
            <div className="space-y-4">

              <div
                className="rounded-xl border p-6 space-y-6"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="space-y-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-5 text-sm">
                      <span className="font-mono-tabular font-semibold">
                        Question {currentIdx + 1} / {activeQuestions.length}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold" style={{ color: 'var(--semantic-warn)' }}>
                        <Flame className="h-4 w-4" />
                        Streak: {streak}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold" style={{ color: 'var(--accent-primary)' }}>
                        <Trophy className="h-4 w-4" />
                        Score: {scorePoints} pts
                      </span>
                    </div>

                    <div
                      className="inline-flex items-center gap-1.5 font-mono-tabular text-sm font-semibold"
                      style={{
                        color: countdownLeft <= 5 ? 'var(--semantic-danger)' : 'var(--text-primary)',
                      }}
                    >
                      <Clock className="h-4 w-4" />
                      <span>{countdownLeft}s remaining</span>
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${Math.round((countdownLeft / secondsPerQuestion) * 100)}%`,
                        backgroundColor: countdownLeft <= 5 ? 'var(--semantic-danger)' : 'var(--accent-primary)',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    {currentQuestion.topicTitle}
                  </p>
                  <h2 className="font-display text-xl font-semibold leading-snug sm:text-2xl">
                    {currentQuestion.prompt}
                  </h2>
                </div>

                <div className="space-y-3">
                  {currentQuestion.choices.map((choice, idx) => {
                    const isSelected = selectedChoice === idx;
                    const isCorrectOption = idx === currentQuestion.correctIndex;

                    let borderColor = 'var(--border-hairline)';
                    let bgColor = 'var(--bg-canvas)';

                    if (feedbackShown) {
                      if (isCorrectOption) {
                        borderColor = 'var(--semantic-success)';
                        bgColor = 'var(--semantic-success-soft)';
                      } else if (isSelected) {
                        borderColor = 'var(--semantic-danger)';
                        bgColor = 'var(--semantic-danger-soft)';
                      }
                    } else if (isSelected) {
                      borderColor = 'var(--accent-primary)';
                      bgColor = 'var(--accent-soft)';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectChoice(idx)}
                        disabled={feedbackShown}
                        className="flex w-full items-start gap-3 rounded-lg border px-4 py-3.5 text-left text-sm cursor-pointer transition-colors"
                        style={{
                          borderColor,
                          backgroundColor: bgColor,
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span className="font-mono-tabular mt-0.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <span className="flex-1 leading-relaxed">{choice}</span>
                      </button>
                    );
                  })}
                </div>

                {feedbackShown && (
                  <div
                    className="rounded-lg border p-4 space-y-1.5"
                    style={{
                      borderColor:
                        selectedChoice === currentQuestion.correctIndex
                          ? 'var(--semantic-success)'
                          : 'var(--semantic-danger)',
                      backgroundColor:
                        selectedChoice === currentQuestion.correctIndex
                          ? 'var(--semantic-success-soft)'
                          : 'var(--semantic-danger-soft)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold">
                        {selectedChoice === currentQuestion.correctIndex ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--semantic-success)' }} />
                            <span>Correct Answer!</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4" style={{ color: 'var(--semantic-danger)' }} />
                            <span>{selectedChoice === null ? 'Time Expired (Timed Out / Unanswered)' : 'Incorrect Answer'}</span>
                          </>
                        )}
                      </span>
                      <span className="font-mono-tabular text-xs font-semibold">
                        {lastPointsDelta > 0 ? `+${lastPointsDelta} points` : '+0 points'}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {currentQuestion.explanation}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
                  <button
                    type="button"
                    onClick={() => void handleSubmitEarly()}
                    className="text-xs font-medium cursor-pointer hover:underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Submit Quiz Early (Mark Remaining Unanswered)
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleNextQuestion()}
                    disabled={!feedbackShown}
                    className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold cursor-pointer transition-opacity disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    {currentIdx + 1 === activeQuestions.length ? 'Finish & View Recorded Results' : 'Next Question'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* RESULTS & TIMESTAMP LOG STAGE */}
          {stage === 'results' && (
            <div className="space-y-6">
              <div
                className="rounded-xl border p-6 space-y-5"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      Practice Exam Completed{savedRecordId ? ` · Saved Record ${savedRecordId}` : ''}
                    </p>
                    <h2 className="font-display text-2xl font-bold">
                      Score: {correctTotal} / {timings.length} ({scorePoints} Arcade pts)
                    </h2>
                    <p className="mt-1 font-mono-tabular text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Started: {formatClock(sessionStartedIso)} · Submitted: {formatClock(sessionCompletedIso)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportSessionCsv(timings, selectedTopicId || 'quiz')}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Question Timestamps CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => setStage('setup')}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      New Practice Exam
                    </button>
                  </div>
                </div>

                <div
                  className="grid grid-cols-2 divide-y rounded-lg border sm:grid-cols-5 sm:divide-y-0 sm:divide-x"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Score</p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold">{scorePoints} pts</p>
                  </div>
                  <div className="p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Accuracy</p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold">
                      {correctTotal}/{timings.length} ({Math.round((correctTotal / Math.max(1, timings.length)) * 100)}%)
                    </p>
                  </div>
                  <div className="p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Timed Out / Unanswered</p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold" style={{ color: unansweredTotal > 0 ? 'var(--semantic-danger)' : 'var(--text-primary)' }}>
                      {timedOutTotal} / {unansweredTotal}
                    </p>
                  </div>
                  <div className="p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Total / Avg Speed</p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold">
                      {computedTotalSeconds}s ({computedVelocity}s/Q)
                    </p>
                  </div>
                  <div className="p-4" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Best Streak</p>
                    <p className="mt-1 font-mono-tabular text-xl font-bold">{maxStreak}</p>
                  </div>
                </div>

                {/* Per-Question Timestamps & Response Table */}
                <div className="space-y-3 pt-2">
                  <h3 className="text-sm font-semibold">Per-Question Response Timestamps &amp; Answer Breakdown</h3>
                  {timings.map((timing, idx) => {
                    const q = activeQuestions[idx];
                    if (!q) return null;
                    const statusLabel = timing.isCorrect
                      ? 'Correct'
                      : timing.timedOut
                      ? 'Timed Out (Unanswered)'
                      : timing.unanswered || timing.selectedIndex === null
                      ? 'Unanswered'
                      : 'Incorrect';

                    return (
                      <div
                        key={`${q.id}-${idx}`}
                        className="rounded-lg border p-4 space-y-2"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: timing.isCorrect ? 'var(--semantic-success)' : 'var(--semantic-danger)',
                        }}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="text-sm font-semibold">{idx + 1}. {q.prompt}</p>
                          <span
                            className="shrink-0 text-xs font-bold"
                            style={{ color: timing.isCorrect ? 'var(--semantic-success)' : 'var(--semantic-danger)' }}
                          >
                            {statusLabel} · +{timing.pointsAwarded ?? 0} pts
                          </span>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-md border px-3 py-2 font-mono-tabular text-[11px]"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <span>Appeared: {formatClock(timing.startedAt)}</span>
                          <span>Submitted: {formatClock(timing.endedAt)}</span>
                          <span>Response Time: {timing.elapsedSeconds}s</span>
                        </div>

                        <p className="text-xs" style={{ color: 'var(--text-primary)' }}>
                          Correct Answer: <strong>{q.choices[q.correctIndex]}</strong>
                        </p>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {q.explanation}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
