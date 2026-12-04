import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Flame,
  FlaskConical,
  HelpCircle,
  Info,
  Layers,
  Lock,
  LogOut,
  Menu,
  Palette,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { AppSection, DailyStreakSummary, UserAccount } from '../types';

interface HeaderProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  user: UserAccount | null;
  streak?: DailyStreakSummary | null;
  savedReviewerCount: number;
  customTopicCount: number;
  quizLocked?: boolean;
  onLogout: () => void;
}

const WORKSPACE_ITEMS: { id: AppSection; label: string; icon: typeof Layers }[] = [
  { id: 'study', label: 'Study Methods', icon: Layers },
  { id: 'review', label: 'Review Lab', icon: Sparkles },
  { id: 'customize', label: 'Customize', icon: Palette },
];

const INFO_ITEMS: { id: AppSection; label: string; icon: typeof HelpCircle }[] = [
  { id: 'faq', label: 'FAQ', icon: HelpCircle },
  { id: 'researchers', label: 'Researchers', icon: FlaskConical },
  { id: 'about', label: 'About Us', icon: Info },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Header({
  activeSection,
  onNavigate,
  user,
  streak,
  savedReviewerCount,
  customTopicCount,
  quizLocked = false,
  onLogout,
}: HeaderProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const showWorkspaceControls = activeSection !== 'overview';

  useEffect(() => {
    if ((!showWorkspaceControls || quizLocked) && sidebarOpen) {
      setSidebarOpen(false);
    }
  }, [showWorkspaceControls, quizLocked, sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSidebarOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  function handleSelectSection(section: AppSection) {
    if (quizLocked) return;
    setSidebarOpen(false);
    onNavigate(section);
  }

  return (
    <>
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: activeSection === 'overview' ? 'rgba(13, 7, 32, 0.72)' : 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-6 px-4 py-3.5 sm:px-8">
          <button
            type="button"
            disabled={quizLocked}
            onClick={() => handleSelectSection('overview')}
            className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ color: 'var(--text-primary)' }}
          >
            RecallLab
          </button>

          {quizLocked && (
            <span
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-semibold"
              style={{
                borderColor: 'var(--accent-primary)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Lock className="h-3.5 w-3.5" />
              Quiz in Progress · Lesson Locked
            </span>
          )}

          {showWorkspaceControls && !quizLocked && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
              aria-expanded={sidebarOpen}
              className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:opacity-90"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-canvas)',
                color: 'var(--text-primary)',
              }}
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
            </button>
          )}
        </div>
      </header>

      {/* Slide-over Sidebar Drawer */}
      {showWorkspaceControls && sidebarOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Sidebar menu">
          <button
            type="button"
            aria-label="Close sidebar overlay"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs cursor-pointer"
          />

          <aside
            className="relative z-10 flex h-full w-full max-w-xs flex-col justify-between overflow-y-auto border-l p-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="space-y-6">
              {/* Drawer Top Bar */}
              <div
                className="flex items-center justify-between border-b pb-4"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <span className="font-display text-base font-bold">RecallLab Menu</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close sidebar"
                  className="rounded-lg border p-1.5 cursor-pointer hover:opacity-85"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-canvas)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Study Workspace Navigation */}
              <section className="space-y-1.5">
                <p
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Study Workspace
                </p>
                {WORKSPACE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSection(item.id)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold cursor-pointer transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                        color: isActive ? 'var(--accent-primary)' : 'var(--text-primary)',
                      }}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </section>

              {/* Account Information Card */}
              <section className="space-y-2.5">
                <p
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Account Information
                </p>

                <div
                  className="rounded-xl border p-4 space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {user ? (
                    <>
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          {getInitials(user.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-bold">{user.name}</p>
                          <p className="truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
                            {user.email}
                          </p>
                        </div>
                      </div>

                      <div
                        className="rounded-lg border px-3 py-2 text-xs space-y-1"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>Section</span>
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {user.section || '11 - Cross-Track 2'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>Saved Materials</span>
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {savedReviewerCount} reviewers · {customTopicCount} lessons
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSidebarOpen(false);
                          onLogout();
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Log Out
                      </button>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <User className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-display text-sm font-bold">Guest Session</p>
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Not signed in
                          </p>
                        </div>
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        Studying locally without an account. To save notes and scores across sessions, use Sign In or Get Started on the Overview page.
                      </p>
                    </div>
                  )}
                </div>
              </section>

              {/* Daily Study Streak Sidebar Card */}
              {streak && (
                <section className="space-y-2.5">
                  <p
                    className="text-[11px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Daily Study Streak
                  </p>

                  <div
                    className="rounded-xl border p-3.5 space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
                        style={{
                          backgroundColor: 'var(--semantic-warn-soft)',
                          borderColor: 'var(--semantic-warn)',
                          color: 'var(--semantic-warn)',
                        }}
                      >
                        <Flame className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-base font-bold font-mono-tabular">
                          Day {Math.max(1, streak.currentStreakDays)} Streak
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          Best {Math.max(1, streak.bestDailyStreakDays)}d · {streak.totalActiveDays} active{' '}
                          {streak.totalActiveDays === 1 ? 'day' : 'days'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1 pt-1">
                      {streak.recent7Days.map((day) => (
                        <div
                          key={day.date}
                          title={`${day.dayNumber}: ${day.active ? 'Checked in' : 'No visit'}`}
                          className="flex flex-col items-center gap-1"
                        >
                          <span
                            className="text-[9px] font-medium"
                            style={{ color: day.isToday ? 'var(--text-primary)' : 'var(--text-muted)' }}
                          >
                            {day.dayLabel.slice(0, 2)}
                          </span>
                          <div
                            className="flex h-6 w-6 items-center justify-center rounded border text-[10px] font-bold"
                            style={{
                              backgroundColor: day.active ? 'var(--semantic-warn-soft)' : 'var(--bg-surface)',
                              borderColor: day.active
                                ? 'var(--semantic-warn)'
                                : day.isToday
                                ? 'var(--accent-cyan)'
                                : 'var(--border-hairline)',
                              color: day.active ? 'var(--semantic-warn)' : 'var(--text-muted)',
                            }}
                          >
                            {day.active ? <Check className="h-3 w-3" /> : '·'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* Info Links: FAQ, Researchers, About Us */}
              <section className="space-y-1.5">
                <p
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Information
                </p>
                {INFO_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectSection(item.id)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold cursor-pointer transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                        color: isActive ? 'var(--accent-primary)' : 'var(--text-primary)',
                      }}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </section>
            </div>

            <div
              className="mt-6 border-t pt-4 text-[11px]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
            >
              RecallLab · Grade 11 Cross-Track 2
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
