import { Check, Flame } from 'lucide-react';
import type { DailyStreakSummary } from '../types';

interface DailyStreakStripProps {
  streak: DailyStreakSummary | null;
}

export function DailyStreakStrip({ streak }: DailyStreakStripProps) {
  if (!streak) return null;

  return (
    <section
      aria-label="Daily study streak"
      className="rounded-xl border px-4 py-3.5 sm:px-5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'var(--semantic-warn-soft)',
              borderColor: 'var(--semantic-warn)',
              color: 'var(--semantic-warn)',
            }}
          >
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-lg font-bold font-mono-tabular">
                Day {Math.max(1, streak.currentStreakDays)} Streak
              </span>
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                · Best {Math.max(1, streak.bestDailyStreakDays)}d
              </span>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {streak.checkedInToday ? 'Checked in today' : 'Visit or study today to continue'} ·{' '}
              {streak.totalActiveDays} active {streak.totalActiveDays === 1 ? 'day' : 'days'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {streak.recent7Days.map((day) => (
            <div
              key={day.date}
              title={`${day.dayNumber}: ${day.active ? 'Checked in' : 'No visit'}`}
              className="flex flex-col items-center gap-1"
            >
              <span
                className="text-[10px] font-medium"
                style={{ color: day.isToday ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                {day.dayLabel.slice(0, 2)}
              </span>
              <div
                className="flex h-7 w-7 items-center justify-center rounded-md border text-[11px] font-bold transition-colors"
                style={{
                  backgroundColor: day.active ? 'var(--semantic-warn-soft)' : 'var(--bg-canvas)',
                  borderColor: day.active
                    ? 'var(--semantic-warn)'
                    : day.isToday
                    ? 'var(--accent-cyan)'
                    : 'var(--border-hairline)',
                  color: day.active ? 'var(--semantic-warn)' : 'var(--text-muted)',
                }}
              >
                {day.active ? <Check className="h-3.5 w-3.5" /> : '·'}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
