import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  ChevronDown,
  FlaskConical,
  GraduationCap,
  HelpCircle,
  Layers,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AppSection } from '../types';

interface InfoViewProps {
  onNavigate: (section: AppSection) => void;
}

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: 'How does the Notes & Photo Reviewer work?',
    a: 'Open Review Lab -> Notes & Photo Reviewer (or click Import Notes / Photo inside Study Methods). You can upload up to 4 clear photos of handwritten notebooks or printed handouts, attach a PDF, or paste lecture text. RecallLab summarizes the lesson, explains tough concepts in simple language, lists key terms and exam tips, and lets you ask follow-up questions.',
  },
  {
    q: 'How many practice test questions can I take in one round?',
    a: 'Inside Practice Exam Setup you can choose 10, 20, 30, 40, or 50 questions per round. Interleaving Mode also supports 15, 30, or 50 mixed questions. When you pick a subject or imported lesson with fewer saved questions, RecallLab automatically generates fresh non-repeating items to complete your set.',
  },
  {
    q: 'Which subjects are included in RecallLab?',
    a: 'RecallLab includes GenMath, Mabisang Komunikasyon, Effective Communication, Pag-aaral ng Kasaysayan, CCS (Contact Center Services), General Science, and Life and Career Skills. You can also import your own notes for any custom lesson.',
  },
  {
    q: 'What are the 11 study methods in Study Methods?',
    a: 'The Study Methods workspace includes Pomodoro Focus Timer, Feynman Explanation, Blurting (Free Recall), Chunking & Mnemonics, Flash Cards, Memorizing (Cloze Fill-in-the-Blank), 3-2-1 Recall, Practice Test / Exam, Spaced Repetition (SM-2), Interleaving Practice, and Interactive Visual Concept Maps.',
  },
  {
    q: 'Do I need an account to study or upload notes?',
    a: 'You can explore the study suite in Guest Mode anytime. Creating a free account or signing in from the Overview screen saves your imported reviewers, custom quizzes, flashcards, and theme preferences so they stay ready whenever you come back.',
  },
];

export function FaqView({ onNavigate }: InfoViewProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div
        className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--accent-primary)' }}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Help &amp; Quick Answers
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold">Frequently Asked Questions</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Everything you need to know about uploading paper photos, building study guides, and taking 30–50 item practice tests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('review')}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer self-start sm:self-auto"
          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
        >
          Open Review Lab
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.q}
              className="rounded-xl border transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: isOpen ? 'var(--accent-primary)' : 'var(--border-hairline)',
              }}
            >
              <button
                type="button"
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                aria-expanded={isOpen}
              >
                <span className="font-display text-sm font-semibold sm:text-base">{item.q}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                  style={{ color: 'var(--accent-primary)' }}
                />
              </button>
              {isOpen && (
                <div
                  className="border-t px-5 py-4 text-sm leading-relaxed"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const RESEARCH_TEAM = [
  {
    name: 'Kate Ashley D. Vallador',
    role: 'Leader',
    strand: 'Grade 12 – CCS (Contact Center Services)',
  },
  {
    name: 'Janelle Vienn S. Simpresa',
    role: 'Assistant Leader',
    strand: 'Grade 12 – CCS (Contact Center Services)',
  },
  {
    name: 'Ian Jay B. Sanchez',
    role: 'Secretary',
    strand: 'Grade 12 – CCS (Contact Center Services)',
  },
  {
    name: 'Margella G. Rafael',
    role: 'Member',
    strand: 'Grade 12 – CCS (Contact Center Services)',
  },
];

export function ResearchersView({ onNavigate }: InfoViewProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div
        className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--accent-primary)' }}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Grade 12 – CCS Research Team
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold">Researchers</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Grade 12 – Contact Center Services (CCS) · Emilio Jacinto National High School
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('study')}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer self-start sm:self-auto"
          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
        >
          Go to Study Methods
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Grade 12 CCS Research Members */}
      <div
        className="rounded-xl border p-6 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="font-display text-lg font-semibold">Research Team Members</h2>
          </div>
          <span
            className="rounded-md border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--accent-primary)',
            }}
          >
            Grade 12 – CCS
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {RESEARCH_TEAM.map((member) => (
            <div
              key={member.name}
              className="flex items-center justify-between gap-3 rounded-lg border px-4 py-3.5"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <div>
                <p className="font-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {member.name}
                </p>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {member.strand}
                </p>
              </div>
              <span
                className="shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary)',
                }}
              >
                {member.role}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div
          className="rounded-xl border p-6 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <GraduationCap className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="font-display text-lg font-semibold">Research Focus</h2>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Developed by Grade 12 – CCS student researchers, RecallLab explores how arcade-inspired web interfaces, active recall workflows, and guided note summarizing support focus, motivation, and lesson retention for Senior High School students.
          </p>
        </div>

        <div
          className="rounded-xl border p-6 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="font-display text-lg font-semibold">Core Study Pillars</h2>
          </div>
          <ul className="space-y-2.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
            <li className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Arcade feedback loops (streaks, visual clarity, and distraction-free pacing) during drills.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Camera className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Instant study review from handwritten notebooks, paper handouts, and class PDFs.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Layers className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Eleven structured study methods paired with 10 to 50 question mastery tests.</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export function AboutUsView({ onNavigate }: InfoViewProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div
        className="flex flex-col gap-3 border-b pb-5 sm:flex-row sm:items-end sm:justify-between"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--accent-primary)' }}
          >
            <BookOpen className="h-3.5 w-3.5" />
            About RecallLab
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold">About Us</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Built to turn everyday notebooks, handouts, and Grade 11 lessons into an engaging active-recall study arcade.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('study')}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer self-start sm:self-auto"
          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
        >
          Start Studying
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        className="rounded-xl border p-6 space-y-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
      >
        <h2 className="font-display text-xl font-semibold">Why RecallLab Exists</h2>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Re-reading notes passively rarely sticks before exams. RecallLab combines proven cognitive study techniques—like Feynman explanations, Blurting, Spaced Repetition, Chunking, and Interleaving—with an arcade-inspired interface and a smart reviewer so students can understand concepts deeply and test themselves with confidence.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div
          className="rounded-xl border p-5 space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <Camera className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
          <h3 className="font-display text-base font-semibold">Snap &amp; Summarize Notes</h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Upload notebook or worksheet photos and PDFs to get clear concept breakdowns, key terms, and follow-up explanations.
          </p>
        </div>

        <div
          className="rounded-xl border p-5 space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <Layers className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
          <h3 className="font-display text-base font-semibold">11 Active Study Modes</h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Switch smoothly between Pomodoro timers, flashcards, memory blanks, concept maps, and 3-2-1 recall in one clean layout.
          </p>
        </div>

        <div
          className="rounded-xl border p-5 space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <Sparkles className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
          <h3 className="font-display text-base font-semibold">30–50 Item Quizzes</h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Practice full-length mock tests across Grade 11 Cross-Track 2 subjects or your own uploaded review materials.
          </p>
        </div>
      </div>
    </div>
  );
}
