/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArcadeBackground } from './components/ArcadeBackground';
import { AuthModal } from './components/AuthModal';
import { CustomizeView } from './components/CustomizeView';
import { Header } from './components/Header';
import { ImportLessonModal, type ImportedKitResult } from './components/ImportLessonModal';
import { AboutUsView, FaqView, ResearchersView } from './components/InfoViews';
import { OverviewView } from './components/OverviewView';
import { ResearcherRecordsPortal } from './components/ResearcherRecordsPortal';
import { ReviewLabView } from './components/ReviewLabView';
import { StudySuiteView } from './components/StudySuiteView';
import type {
  AppSection,
  DailyStreakSummary,
  LayoutPreferences,
  ReviewerGuide,
  StudyMethodId,
  StudyQuestion,
  StudyTopic,
  StudyWorkspaceData,
  UserAccount,
} from './types';
import { apiRequest, setAuthToken } from './utils/api';
import { getLocalDateString } from './utils/localDate';
import { getVisitorId } from './utils/visitor';

function isResearcherRouteActive(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  return path === '/researcher-records' || window.location.hash === '#researcher-records';
}

const LOCAL_PREFS_KEY = 'recalllab_prefs_v3';

const DEFAULT_PREFS: LayoutPreferences = {
  theme: 'arcade',
  layout: 'topbar',
  density: 'comfortable',
  fontScale: 'standard',
};

function readInitialPrefs(): LayoutPreferences {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (raw) {
      return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<LayoutPreferences>) };
    }
  } catch {
    // ignore storage failures
  }
  return DEFAULT_PREFS;
}

export default function App() {
  const [isResearcherPortalRoute, setIsResearcherPortalRoute] = useState<boolean>(isResearcherRouteActive);
  const [activeSection, setActiveSection] = useState<AppSection>('overview');
  const [reviewTab, setReviewTab] = useState<'reviewer' | 'exam'>('reviewer');
  const [selectedReviewTopicId, setSelectedReviewTopicId] = useState<string | null>(null);
  const [selectedReviewerGuideId, setSelectedReviewerGuideId] = useState<string | null>(null);
  const [studyMethod, setStudyMethod] = useState<StudyMethodId>('pomodoro');
  const [user, setUser] = useState<UserAccount | null>(null);
  const [preferences, setPreferences] = useState<LayoutPreferences>(readInitialPrefs);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [postAuthToStudy, setPostAuthToStudy] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [quizLocked, setQuizLocked] = useState(false);

  const [customTopics, setCustomTopics] = useState<StudyTopic[]>([]);
  const [customQuestions, setCustomQuestions] = useState<StudyQuestion[]>([]);
  const [reviewerGuides, setReviewerGuides] = useState<ReviewerGuide[]>([]);
  const [latestImportedKit, setLatestImportedKit] = useState<ImportedKitResult | null>(null);
  const [streak, setStreak] = useState<DailyStreakSummary | null>(null);
  const sentEntryPingRef = useRef(false);

  useEffect(() => {
    const syncRoute = () => setIsResearcherPortalRoute(isResearcherRouteActive());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const hydrateUserWorkspace = useCallback(async () => {
    try {
      const res = await apiRequest<{ workspace: StudyWorkspaceData }>('/api/study/workspace');
      setCustomTopics(res.workspace.customTopics || []);
      setCustomQuestions(res.workspace.customQuestions || []);
      setReviewerGuides(res.workspace.reviewerGuides || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    apiRequest<{ user: UserAccount | null }>('/api/auth/me')
      .then((res) => {
        if (res.user) {
          setUser(res.user);
          setPreferences(res.user.preferences);
          void hydrateUserWorkspace();
        }
      })
      .catch(() => {
        // stay signed out
      });
  }, [hydrateUserWorkspace]);

  // Apply arcade theme, dark class, and typography scale to document root
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', preferences.theme);
    root.classList.add('dark');
    root.style.fontSize = preferences.fontScale === 'large' ? '17.5px' : '16px';
    try {
      localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // ignore
    }
  }, [preferences]);

  const refreshStreak = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        visitorId: getVisitorId(),
        localDate: getLocalDateString(),
      });
      const res = await apiRequest<{ streak: DailyStreakSummary }>(
        `/api/progress/streak?${params.toString()}`
      );
      if (res.streak) {
        setStreak(res.streak);
      }
    } catch {
      // keep existing state
    }
  }, []);

  useEffect(() => {
    if (isResearcherPortalRoute) return;
    const isEntry = !sentEntryPingRef.current;
    sentEntryPingRef.current = true;
    void apiRequest<{ ok: boolean; streak?: DailyStreakSummary }>('/api/activity/ping', {
      method: 'POST',
      body: JSON.stringify({
        visitorId: getVisitorId(),
        section: activeSection,
        isEntry,
        localDate: getLocalDateString(),
      }),
    })
      .then((res) => {
        if (res.streak) {
          setStreak(res.streak);
        }
      })
      .catch(() => {
        // silent telemetry failure
      });
  }, [isResearcherPortalRoute, activeSection, user?.id]);

  async function handleUpdatePreferences(next: LayoutPreferences) {
    setPreferences(next);
    if (!user) return;
    setSavingPrefs(true);
    try {
      const res = await apiRequest<{ preferences: LayoutPreferences }>('/api/preferences', {
        method: 'PUT',
        body: JSON.stringify(next),
      });
      setUser({ ...user, preferences: res.preferences });
    } catch {
      // keep optimistic state
    } finally {
      setSavingPrefs(false);
    }
  }

  function openAuthFlow(mode: 'login' | 'register', redirectToStudy = false) {
    setAuthModalMode(mode);
    setPostAuthToStudy(redirectToStudy);
    setAuthModalOpen(true);
  }

  function handleAuthenticated(authedUser: UserAccount | null) {
    setUser(authedUser);
    if (authedUser) {
      setPreferences(authedUser.preferences);
      void hydrateUserWorkspace();
      void refreshStreak();
      if (postAuthToStudy) {
        setActiveSection('study');
        setPostAuthToStudy(false);
      }
    } else {
      setCustomTopics([]);
      setCustomQuestions([]);
      setReviewerGuides([]);
      setPostAuthToStudy(false);
      void refreshStreak();
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local state even if offline
    }
    setAuthToken(null);
    handleAuthenticated(null);
    setActiveSection('overview');
  }

  function handleLessonImported(kit: ImportedKitResult) {
    setLatestImportedKit(kit);
    setCustomTopics((prev) => [kit.topic, ...prev]);
    setCustomQuestions((prev) => [...kit.questions, ...prev]);
    if (kit.reviewerGuide) {
      setReviewerGuides((prev) => [kit.reviewerGuide, ...prev]);
    }
  }

  function handleQuestionsGenerated(newQuestions: StudyQuestion[]) {
    if (newQuestions.length === 0) return;
    setCustomQuestions((prev) => [...newQuestions, ...prev]);
  }

  const handleWorkspaceLoaded = useCallback(
    (topics: StudyTopic[], questions: StudyQuestion[], guides: ReviewerGuide[]) => {
      setCustomTopics(topics);
      setCustomQuestions(questions);
      setReviewerGuides(guides);
    },
    []
  );

  if (isResearcherPortalRoute) {
    return (
      <ResearcherRecordsPortal
        theme={preferences.theme}
        onExitPortal={() => {
          window.history.pushState({}, '', '/');
          setIsResearcherPortalRoute(false);
        }}
      />
    );
  }

  const isOverview = activeSection === 'overview';
  const containerPadding = isOverview
    ? 'py-0'
    : preferences.density === 'compact'
    ? 'py-6'
    : 'py-10';
  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-hidden transition-colors duration-200"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {!isOverview && <ArcadeBackground theme={preferences.theme} />}

      <div className="relative z-10 flex min-h-screen flex-col">
        <Header
          activeSection={activeSection}
          onNavigate={(section) => {
            if (!quizLocked) setActiveSection(section);
          }}
          user={user}
          streak={streak}
          savedReviewerCount={reviewerGuides.length}
          customTopicCount={customTopics.length}
          quizLocked={quizLocked}
          onLogout={() => void handleLogout()}
        />

        <main
          className={
            isOverview
              ? 'w-full flex-1 px-4 sm:px-8'
              : `mx-auto w-full max-w-[1400px] flex-1 px-4 sm:px-8 ${containerPadding}`
          }
        >
          {activeSection === 'overview' && (
            <OverviewView
              user={user}
              onOpenAuthFlow={(mode) => openAuthFlow(mode, true)}
              onStartStudying={() => setActiveSection('study')}
            />
          )}

          {activeSection === 'study' && (
            <StudySuiteView
              user={user}
              activeMethod={studyMethod}
              onSelectMethod={setStudyMethod}
              preferences={preferences}
              latestImportedKit={latestImportedKit}
              streak={streak}
              onStreakUpdated={setStreak}
              onWorkspaceLoaded={handleWorkspaceLoaded}
              onOpenImport={() => setImportModalOpen(true)}
              onLaunchPracticeExam={() => {
                setReviewTab('exam');
                setActiveSection('review');
              }}
              onRequireAuth={() => openAuthFlow('login')}
            />
          )}

          {activeSection === 'review' && (
            <ReviewLabView
              user={user}
              initialTab={reviewTab}
              initialTopicId={selectedReviewTopicId}
              initialGuideId={selectedReviewerGuideId}
              customTopics={customTopics}
              customQuestions={customQuestions}
              reviewerGuides={reviewerGuides}
              dailyStreak={streak}
              onDailyStreakUpdated={setStreak}
              onLessonImported={handleLessonImported}
              onQuestionsGenerated={handleQuestionsGenerated}
              onRequireAuth={() => openAuthFlow('login')}
              onQuizLockChange={setQuizLocked}
            />
          )}

          {activeSection === 'customize' && (
            <CustomizeView
              preferences={preferences}
              onUpdatePreferences={handleUpdatePreferences}
              saving={savingPrefs}
              isSignedIn={Boolean(user)}
            />
          )}

          {activeSection === 'faq' && <FaqView onNavigate={setActiveSection} />}
          {activeSection === 'researchers' && <ResearchersView onNavigate={setActiveSection} />}
          {activeSection === 'about' && <AboutUsView onNavigate={setActiveSection} />}
        </main>

        {!isOverview && !quizLocked && (
          <footer
            className="border-t py-6 text-xs"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
          >
            <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <span>RecallLab · Grade 11 Study Suite &amp; Reviewer</span>
              <div className="flex flex-wrap items-center gap-4">
                <button type="button" onClick={() => setActiveSection('study')} className="hover:underline cursor-pointer">
                  Study Methods
                </button>
                <button type="button" onClick={() => setActiveSection('review')} className="hover:underline cursor-pointer">
                  Review Lab
                </button>
                <button type="button" onClick={() => setActiveSection('faq')} className="hover:underline cursor-pointer">
                  FAQ
                </button>
                <button type="button" onClick={() => setActiveSection('researchers')} className="hover:underline cursor-pointer">
                  Researchers
                </button>
                <button type="button" onClick={() => setActiveSection('about')} className="hover:underline cursor-pointer">
                  About Us
                </button>
              </div>
            </div>
          </footer>
        )}
      </div>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        stepSubtitle={
          postAuthToStudy
            ? 'Sign in or create an account to save your notes, reviewers, and study progress.'
            : undefined
        }
        user={user}
        onClose={() => {
          setAuthModalOpen(false);
          setPostAuthToStudy(false);
        }}
        onAuthenticated={handleAuthenticated}
        onContinueAsGuest={
          postAuthToStudy
            ? () => {
                setActiveSection('study');
                setPostAuthToStudy(false);
              }
            : undefined
        }
      />

      <ImportLessonModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={handleLessonImported}
        onOpenReviewerGuide={(guideId) => {
          setSelectedReviewerGuideId(guideId);
          setReviewTab('reviewer');
          setActiveSection('review');
        }}
        onLaunchReviewForTopic={(topicId) => {
          setSelectedReviewTopicId(topicId);
          setReviewTab('exam');
          setActiveSection('review');
        }}
      />
    </div>
  );
}
