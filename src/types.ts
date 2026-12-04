export type ThemeId =
  | 'arcade'
  | 'blue'
  | 'cyan'
  | 'emerald'
  | 'amber'
  | 'crimson'
  | 'daylight'
  | 'midnight'
  | 'sage'
  | 'nocturne';
export type LayoutMode = 'sidebar' | 'topbar';
export type DensityMode = 'comfortable' | 'compact';
export type FontScale = 'standard' | 'large';
export type InterfaceCondition = 'arcade' | 'static';
export type AppSection =
  | 'overview'
  | 'study'
  | 'review'
  | 'customize'
  | 'faq'
  | 'researchers'
  | 'about';

export type StudyMethodId =
  | 'pomodoro'
  | 'feynman'
  | 'blurting'
  | 'chunking'
  | 'flashcards'
  | 'memorizing'
  | 'recall321'
  | 'practice_test'
  | 'spaced_repetition'
  | 'interleaving'
  | 'visual_aids';

export interface LayoutPreferences {
  theme: ThemeId;
  layout: LayoutMode;
  density: DensityMode;
  fontScale: FontScale;
}

export interface RespondentProfile {
  studentIdCode: string;
  courseSection: string;
  assignedCondition: InterfaceCondition;
  priorPlatforms: string[];
  gamificationFrequency: 'never' | 'rarely' | 'monthly' | 'weekly' | 'daily';
  weeklyStudyHours: string;
  updatedAt: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  section: string;
  role: 'student' | 'researcher';
  emailVerified?: boolean;
  preferences: LayoutPreferences;
  respondentProfile: RespondentProfile | null;
  createdAt: string;
}

export interface StudyQuestion {
  id: string;
  topicId: string;
  topicTitle: string;
  prompt: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  delayedEquivalentPrompt: string;
  delayedChoices: string[];
  delayedCorrectIndex: number;
}

export interface StudyTopic {
  id: string;
  title: string;
  subtitle: string;
  referenceSummary: string;
  keyTerms: string[];
  clozePassages: {
    id: string;
    title: string;
    text: string;
    blanks: string[];
  }[];
}

export interface QuestionTiming {
  questionId: string;
  questionNumber?: number;
  prompt?: string;
  selectedIndex: number | null;
  correctIndex?: number;
  isCorrect: boolean;
  elapsedSeconds: number;
  timedOut: boolean;
  unanswered?: boolean;
  startedAt?: string;
  endedAt?: string;
  pointsAwarded?: number;
}

export interface ReviewSessionRecord {
  id: string;
  userId: string;
  userName: string;
  interfaceMode: InterfaceCondition;
  topicId: string;
  topicTitle: string;
  questionsAnswered: number;
  correctCount: number;
  unansweredCount?: number;
  timedOutCount?: number;
  scorePoints: number;
  maxStreak: number;
  timeOnTaskSeconds: number;
  taskVelocitySeconds: number;
  studyDurationSeconds?: number;
  lessonLockedDuringQuiz?: boolean;
  isStandardized30?: boolean;
  participantCode?: string;
  assessmentForm?: string;
  questionTimings: QuestionTiming[];
  startedAt?: string;
  completedAt: string;
  delayedUnlockAt: string;
}

export interface AffectiveSurveyRecord {
  id: string;
  sessionId: string;
  userId: string;
  interfaceMode: InterfaceCondition;
  interestItems: [number, number, number];
  competenceItems: [number, number, number];
  interestMean: number;
  competenceMean: number;
  openFeedback: string;
  submittedAt: string;
}

export interface DelayedAssessmentRecord {
  id: string;
  sessionId: string;
  userId: string;
  interfaceMode: InterfaceCondition;
  topicId: string;
  questionsAnswered: number;
  correctCount: number;
  retentionScorePct: number;
  timeOnTaskSeconds: number;
  taskVelocitySeconds: number;
  hoursSinceReview: number;
  isDemoUnlock: boolean;
  completedAt: string;
}

export interface FlashcardItem {
  id: string;
  topicId: string;
  front: string;
  back: string;
  known: boolean;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: string;
  lastReviewedAt?: string;
}

export interface FeynmanEntry {
  id: string;
  topicTitle: string;
  simpleExplanation: string;
  identifiedGaps: string;
  analogyRefinement: string;
  updatedAt: string;
}

export interface BlurtingEntry {
  id: string;
  topicId: string;
  topicTitle: string;
  recalledText: string;
  durationSeconds: number;
  matchedTermsCount: number;
  totalTermsCount: number;
  createdAt: string;
}

export interface ChunkGroup {
  id: string;
  title: string;
  mnemonic: string;
  items: string[];
  accentTone: 'blue' | 'emerald' | 'amber' | 'slate';
}

export interface Recall321Entry {
  id: string;
  topicTitle: string;
  takeaways: [string, string, string];
  connections: [string, string];
  question: string;
  createdAt: string;
}

export interface PomodoroLog {
  id: string;
  label: string;
  focusMinutes: number;
  completedAt: string;
}

export interface VisualConceptNode {
  id: string;
  label: string;
  category: string;
  x: number;
  y: number;
  summary: string;
  parentId?: string;
}

export interface ReviewerConceptExplanation {
  heading: string;
  simpleExplanation: string;
  keyTakeaway: string;
  exampleOrAnalogy?: string;
}

export interface ReviewerGuide {
  id: string;
  topicId: string;
  title: string;
  sourceLabel: string;
  summary: string;
  conceptExplanations: ReviewerConceptExplanation[];
  keyDefinitions: { term: string; definition: string }[];
  examTips: string[];
  extractedContext: string;
  createdAt: string;
}

export interface StudyWorkspaceData {
  flashcards: FlashcardItem[];
  feynmanNotes: FeynmanEntry[];
  blurtingEntries: BlurtingEntry[];
  chunkGroups: ChunkGroup[];
  recall321Entries: Recall321Entry[];
  pomodoroLogs: PomodoroLog[];
  visualNodes: VisualConceptNode[];
  customTopics: StudyTopic[];
  customQuestions: StudyQuestion[];
  reviewerGuides: ReviewerGuide[];
}

export interface ConditionAggregate {
  condition: InterfaceCondition;
  sessionCount: number;
  avgAccuracyPct: number;
  avgTimeOnTaskSeconds: number;
  avgTaskVelocitySeconds: number;
  avgInterestScore: number | null;
  avgCompetenceScore: number | null;
  delayedCount: number;
  avgDelayedRetentionPct: number | null;
}

export interface ResearchSummaryData {
  userSessions: ReviewSessionRecord[];
  userSurveys: AffectiveSurveyRecord[];
  userDelayedAssessments: DelayedAssessmentRecord[];
  aggregates: {
    arcade: ConditionAggregate;
    static: ConditionAggregate;
    totalParticipants: number;
  };
}

export interface ResearcherStudyProgress {
  flashcardsTotal: number;
  flashcardsKnown: number;
  pomodoroSessions: number;
  pomodoroMinutes: number;
  feynmanCount: number;
  blurtingCount: number;
  recall321Count: number;
  reviewerGuidesCount: number;
  customTopicsCount: number;
}

export interface ResearcherQuizRecord {
  id: string;
  userId: string;
  studentName: string;
  studentType: 'registered' | 'guest';
  section: string;
  participantCode: string;
  assessmentForm: string;
  topicId: string;
  topicTitle: string;
  questionsAnswered: number;
  correctCount: number;
  accuracyPct: number;
  scorePoints: number;
  maxStreak: number;
  timeOnTaskSeconds: number;
  interfaceMode: InterfaceCondition;
  completedAt: string;
}

export interface ResearcherStudentRecord {
  recordId: string;
  studentType: 'registered' | 'guest';
  name: string;
  email: string;
  section: string;
  createdAt: string;
  lastActiveAt: string;
  currentSection: string;
  visitCount: number;
  pagesVisited: string[];
  quizzesCompleted: number;
  averageAccuracyPct: number | null;
  bestAccuracyPct: number | null;
  bestScorePoints: number;
  bestStreak: number;
  totalTimeOnTaskSeconds: number;
  studyProgress: ResearcherStudyProgress;
  dailyStreakDays?: number;
  bestDailyStreakDays?: number;
  totalActiveDays?: number;
  recentSessions: ResearcherQuizRecord[];
  reviewerTitles: string[];
}

export interface ResearcherRecordsResponse {
  summary: {
    totalPeopleEntered: number;
    registeredStudentsCount: number;
    guestVisitorsCount: number;
    activeLast24hCount: number;
    totalQuizSessions: number;
    averageAccuracyPct: number | null;
    totalStudyLogsCount: number;
  };
  studentRecords: ResearcherStudentRecord[];
  quizSessions: ResearcherQuizRecord[];
}

export interface DailyStreakDay {
  date: string;
  dayLabel: string;
  dayNumber: string;
  active: boolean;
  isToday: boolean;
}

export interface DailyStreakSummary {
  currentStreakDays: number;
  bestDailyStreakDays: number;
  totalActiveDays: number;
  checkedInToday: boolean;
  activeDates: string[];
  recent7Days: DailyStreakDay[];
}



