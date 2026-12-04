import { Check, Gamepad2 } from 'lucide-react';
import type { DensityMode, FontScale, LayoutMode, LayoutPreferences, ThemeId } from '../types';

interface CustomizeViewProps {
  preferences: LayoutPreferences;
  onUpdatePreferences: (next: LayoutPreferences) => void;
  saving: boolean;
  isSignedIn: boolean;
}

const THEMES: {
  id: ThemeId;
  legacyIds?: ThemeId[];
  name: string;
  description: string;
  swatches: [string, string, string];
}[] = [
  {
    id: 'arcade',
    name: 'Neon Synthwave Arcade',
    description: 'Cosmic violet night grid with neon pink, cyan, and pixel gold arcade glow.',
    swatches: ['#0d0720', '#22d3ee', '#ff2e93'],
  },
  {
    id: 'blue',
    legacyIds: ['midnight'],
    name: 'Cyber Blue Arcade',
    description: 'Deep electric navy cabinet with cobalt horizon grid, sky-blue lasers, and blue pixel sprites.',
    swatches: ['#040b1f', '#38bdf8', '#3b82f6'],
  },
  {
    id: 'cyan',
    legacyIds: ['daylight'],
    name: 'Frost Cyan Arcade',
    description: 'Arctic cyber night with bright neon cyan grid lines, ice beams, and laser highlights.',
    swatches: ['#031219', '#67e8f9', '#06b6d4'],
  },
  {
    id: 'emerald',
    legacyIds: ['sage'],
    name: 'Emerald Matrix Arcade',
    description: 'Phosphor obsidian green grid with neon emerald arcade beams and mint pixel invaders.',
    swatches: ['#03140c', '#34d399', '#10b981'],
  },
  {
    id: 'amber',
    legacyIds: ['nocturne'],
    name: 'Solar Gold Arcade',
    description: 'Retro cabinet charcoal with blazing arcade gold, amber spotlights, and pixel highlights.',
    swatches: ['#140b03', '#fb923c', '#f59e0b'],
  },
  {
    id: 'crimson',
    name: 'Crimson Laser Arcade',
    description: 'Deep ruby night canvas with neon crimson laser beams, coral horizon, and arcade glow.',
    swatches: ['#16040b', '#fb923c', '#f43f5e'],
  },
];

export function CustomizeView({
  preferences,
  onUpdatePreferences,
  saving,
  isSignedIn,
}: CustomizeViewProps) {
  function updateField<K extends keyof LayoutPreferences>(key: K, value: LayoutPreferences[K]) {
    onUpdatePreferences({
      ...preferences,
      [key]: value,
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
        <div>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: 'var(--accent-primary)' }}
          >
            <Gamepad2 className="h-3.5 w-3.5" />
            Arcade Color Skins
          </span>
          <h1 className="mt-1 font-display text-3xl font-bold">Color Layout &amp; Arcade Customization</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Pick any color theme while keeping the full animated arcade grid, pixel invaders, and neon style.
          </p>
        </div>
        <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          {saving ? 'Saving preferences...' : isSignedIn ? 'Synced to your account' : 'Saved locally (Sign in to sync)'}
        </p>
      </div>

      {/* Theme Selection (All themes preserve the animated arcade style in different colors) */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold">01. Arcade Color Theme</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {THEMES.map((theme) => {
            const active =
              preferences.theme === theme.id || Boolean(theme.legacyIds?.includes(preferences.theme));
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => updateField('theme', theme.id)}
                className="flex flex-col items-start justify-between rounded-xl border p-5 text-left cursor-pointer transition-all"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  boxShadow: active ? '0 0 0 1px var(--accent-primary), 0 0 20px color-mix(in srgb, var(--accent-primary) 22%, transparent)' : 'none',
                }}
              >
                <div className="flex w-full items-center justify-between gap-3">
                  <span className="font-display text-base font-semibold">{theme.name}</span>
                  <div className="flex items-center gap-1.5">
                    {theme.swatches.map((hex, idx) => (
                      <span
                        key={idx}
                        className="h-4 w-4 rounded-sm border"
                        style={{ backgroundColor: hex, borderColor: 'var(--border-hairline)' }}
                      />
                    ))}
                    {active && <Check className="ml-1 h-4 w-4" style={{ color: 'var(--accent-primary)' }} />}
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {theme.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Navigation Layout & Density */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div
          className="rounded-xl border p-5 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h3 className="font-display text-base font-semibold">02. Study Suite Layout</h3>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Choose how the 11 study tools are arranged inside the workspace.
          </p>
          <div className="grid grid-cols-1 gap-2 pt-1">
            {(['sidebar', 'topbar'] as LayoutMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => updateField('layout', mode)}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: preferences.layout === mode ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  backgroundColor: preferences.layout === mode ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>{mode === 'sidebar' ? 'Left Tool Sidebar' : 'Horizontal Method Rail'}</span>
                {preferences.layout === mode && <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />}
              </button>
            ))}
          </div>
        </div>

        <div
          className="rounded-xl border p-5 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h3 className="font-display text-base font-semibold">03. Interface Density</h3>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Adjust vertical spacing and padding across panels and lists.
          </p>
          <div className="grid grid-cols-1 gap-2 pt-1">
            {(['comfortable', 'compact'] as DensityMode[]).map((density) => (
              <button
                key={density}
                type="button"
                onClick={() => updateField('density', density)}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: preferences.density === density ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  backgroundColor: preferences.density === density ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>{density === 'comfortable' ? 'Comfortable Spacing' : 'Compact High-Density'}</span>
                {preferences.density === density && <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />}
              </button>
            ))}
          </div>
        </div>

        <div
          className="rounded-xl border p-5 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <h3 className="font-display text-base font-semibold">04. Reading Scale</h3>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Set text sizing for study passages, questions, and flashcards.
          </p>
          <div className="grid grid-cols-1 gap-2 pt-1">
            {(['standard', 'large'] as FontScale[]).map((scale) => (
              <button
                key={scale}
                type="button"
                onClick={() => updateField('fontScale', scale)}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: preferences.fontScale === scale ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  backgroundColor: preferences.fontScale === scale ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>{scale === 'standard' ? 'Standard (16px)' : 'Large Readability (18px)'}</span>
                {preferences.fontScale === scale && <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
