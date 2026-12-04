import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, Shuffle, Trash2, XCircle } from 'lucide-react';
import { REVIEW_QUESTIONS } from '../../data/curriculum';
import type { StudyQuestion, VisualConceptNode } from '../../types';

/* -------------------------------------------------------------------------- */
/* 10. INTERLEAVING PRACTICE                                                  */
/* -------------------------------------------------------------------------- */

function buildInterleavedDeck(extraQuestions: StudyQuestion[] = [], maxItems = 30) {
  const pool = [...extraQuestions, ...REVIEW_QUESTIONS];
  const byTopic = new Map<string, StudyQuestion[]>();
  for (const q of pool) {
    const arr = byTopic.get(q.topicId) || [];
    arr.push(q);
    byTopic.set(q.topicId, arr);
  }
  const queues = Array.from(byTopic.values());
  const interleaved: StudyQuestion[] = [];
  let round = 0;
  while (interleaved.length < Math.min(maxItems, pool.length)) {
    let added = false;
    for (const queue of queues) {
      if (queue[round]) {
        interleaved.push(queue[round]);
        added = true;
        if (interleaved.length >= Math.min(maxItems, pool.length)) break;
      }
    }
    if (!added) break;
    round += 1;
  }
  return interleaved;
}

export function InterleavingTool({ customQuestions = [] }: { customQuestions?: StudyQuestion[] }) {
  const [targetSize, setTargetSize] = useState<number>(30);
  const [deck, setDeck] = useState(() => buildInterleavedDeck(customQuestions, 30));
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);

  useEffect(() => {
    setDeck(buildInterleavedDeck(customQuestions, targetSize));
    setIdx(0);
    setSelected(null);
    setScore(0);
    setAnsweredCount(0);
  }, [customQuestions, targetSize]);

  const q = deck[idx];
  const prevTopic = idx > 0 ? deck[idx - 1].topicTitle : null;

  function handleSelect(choiceIdx: number) {
    if (selected !== null || !q) return;
    setSelected(choiceIdx);
    setAnsweredCount((c) => c + 1);
    if (choiceIdx === q.correctIndex) {
      setScore((s) => s + 1);
    }
  }

  function handleNext() {
    if (idx + 1 < deck.length) {
      setIdx((i) => i + 1);
      setSelected(null);
    } else {
      setIdx(0);
      setSelected(null);
      setScore(0);
      setAnsweredCount(0);
      setDeck(buildInterleavedDeck(customQuestions, targetSize).reverse());
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold">Interleaved Mixed-Topic Practice</h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Rapidly alternates across GenMath, Mabisang Komunikasyon, Effective Communication, Kasaysayan, CCS, General Science, and Life &amp; Career Skills.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {[15, 30, 50].map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => setTargetSize(size)}
              className="rounded-lg border px-2.5 py-1.5 font-mono-tabular text-xs font-semibold cursor-pointer"
              style={{
                borderColor: targetSize === size ? 'var(--accent-primary)' : 'var(--border-hairline)',
                backgroundColor: targetSize === size ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: targetSize === size ? 'var(--accent-primary)' : 'var(--text-primary)',
              }}
            >
              {size} Qs
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setDeck([...deck].sort(() => Math.random() - 0.5));
              setIdx(0);
              setSelected(null);
              setScore(0);
              setAnsweredCount(0);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
          >
            <Shuffle className="h-3.5 w-3.5" />
            Reshuffle Mix
          </button>
        </div>
      </div>

      {q && (
        <div
          className="rounded-xl border p-6 space-y-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="space-y-0.5">
              <span className="font-semibold" style={{ color: 'var(--accent-primary)' }}>
                Current Topic: {q.topicTitle}
              </span>
              {prevTopic && prevTopic !== q.topicTitle && (
                <p style={{ color: 'var(--text-muted)' }}>
                  Context switched from {prevTopic}
                </p>
              )}
            </div>
            <span className="font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
              Item {idx + 1} / {deck.length} · Score {score}/{answeredCount}
            </span>
          </div>

          <h3 className="font-display text-xl font-semibold leading-snug">{q.prompt}</h3>

          <div className="space-y-2.5">
            {q.choices.map((choice, cIdx) => {
              const isPicked = selected === cIdx;
              const isCorrect = cIdx === q.correctIndex;
              let borderColor = 'var(--border-hairline)';
              let bgColor = 'var(--bg-canvas)';
              if (selected !== null) {
                if (isCorrect) {
                  borderColor = 'var(--semantic-success)';
                  bgColor = 'var(--semantic-success-soft)';
                } else if (isPicked) {
                  borderColor = 'var(--semantic-danger)';
                  bgColor = 'var(--semantic-danger-soft)';
                }
              }
              return (
                <button
                  key={cIdx}
                  type="button"
                  onClick={() => handleSelect(cIdx)}
                  disabled={selected !== null}
                  className="flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm cursor-pointer"
                  style={{ borderColor, backgroundColor: bgColor }}
                >
                  <span className="font-mono-tabular text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    {String.fromCharCode(65 + cIdx)}.
                  </span>
                  <span className="flex-1">{choice}</span>
                </button>
              );
            })}
          </div>

          {selected !== null && (
            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-start gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {selected === q.correctIndex ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--semantic-success)' }} />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--semantic-danger)' }} />
                )}
                <span>{q.explanation}</span>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                {idx + 1 < deck.length ? 'Next Mixed Item' : 'Restart Interleaved Set'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. VISUAL AIDS (INTERACTIVE CONCEPT MAP + SCIENTIFIC DIAGRAMS)            */
/* -------------------------------------------------------------------------- */

interface VisualAidsProps {
  nodes: VisualConceptNode[];
  onSaveNodes: (next: VisualConceptNode[]) => Promise<void>;
}

export function VisualAidsTool({ nodes, onSaveNodes }: VisualAidsProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[0]?.id || '');
  const [newLabel, setNewLabel] = useState('');
  const [newCategory, setNewCategory] = useState('Subject Concept');
  const [newSummary, setNewSummary] = useState('');
  const [parentId, setParentId] = useState(nodes[0]?.id || '');

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || nodes[0],
    [nodes, selectedNodeId]
  );

  async function handleAddNode() {
    if (!newLabel.trim()) return;
    const count = nodes.length;
    const nextNode: VisualConceptNode = {
      id: `vn_${Date.now()}`,
      label: newLabel.trim(),
      category: newCategory.trim() || 'Subject Concept',
      x: 24 + ((count * 26) % 72),
      y: 26 + ((count * 19) % 58),
      summary: newSummary.trim() || 'Custom concept node linked to the Grade 11 subject map.',
      parentId: parentId || undefined,
    };
    const next = [...nodes, nextNode];
    await onSaveNodes(next);
    setSelectedNodeId(nextNode.id);
    setNewLabel('');
    setNewSummary('');
  }

  async function handleDeleteNode(id: string) {
    if (nodes.length <= 1) return;
    const filtered = nodes
      .filter((n) => n.id !== id)
      .map((n) => (n.parentId === id ? { ...n, parentId: undefined } : n));
    await onSaveNodes(filtered);
    setSelectedNodeId(filtered[0]?.id || '');
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold">Visual Aids &amp; Interactive Concept Map</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Explore connections across your Grade 11 Cross-Track 2 CCS subjects and add custom visual nodes for exam prep.
        </p>
      </div>

      {/* Interactive Concept Map */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          className="rounded-xl border p-4 lg:col-span-8"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
        >
          <div className="mb-3 flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>Grade 11 Cross-Track 2 Subject Map · Click any node to inspect</span>
            <span className="font-mono-tabular">{nodes.length} Concept Nodes</span>
          </div>
          <svg
            viewBox="0 0 120 100"
            className="h-84 w-full rounded-lg border"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
          >
            {/* Connection lines */}
            {nodes.map((node) => {
              if (!node.parentId) return null;
              const parent = nodes.find((p) => p.id === node.parentId);
              if (!parent) return null;
              const px = Math.max(18, Math.min(102, parent.x));
              const py = Math.max(8, Math.min(92, parent.y));
              const nx = Math.max(18, Math.min(102, node.x));
              const ny = Math.max(8, Math.min(92, node.y));
              return (
                <line
                  key={`edge-${node.id}`}
                  x1={px}
                  y1={py}
                  x2={nx}
                  y2={ny}
                  stroke="var(--border-hairline)"
                  strokeWidth="0.7"
                  strokeDasharray="1.8 1.2"
                />
              );
            })}

            {/* Interactive Nodes */}
            {nodes.map((node) => {
              const isSelected = selectedNode?.id === node.id;
              const cx = Math.max(18, Math.min(102, node.x));
              const cy = Math.max(8, Math.min(92, node.y));
              const boxWidth = 32;
              const boxHeight = 11;
              return (
                <g
                  key={node.id}
                  onClick={() => setSelectedNodeId(node.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={cx - boxWidth / 2}
                    y={cy - boxHeight / 2}
                    width={boxWidth}
                    height={boxHeight}
                    rx="2"
                    fill={isSelected ? 'var(--accent-primary)' : 'var(--bg-surface)'}
                    stroke={isSelected ? 'var(--accent-primary)' : 'var(--border-hairline)'}
                    strokeWidth="0.6"
                  />
                  <text
                    x={cx}
                    y={cy + 0.9}
                    textAnchor="middle"
                    fontSize="2.7"
                    fontWeight="600"
                    fill={isSelected ? 'var(--accent-text)' : 'var(--text-primary)'}
                  >
                    {node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="space-y-4 lg:col-span-4">
          {selectedNode && (
            <div
              className="rounded-xl border p-5 space-y-2.5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium" style={{ color: 'var(--accent-primary)' }}>
                    {selectedNode.category}
                  </p>
                  <h3 className="font-display text-lg font-semibold">{selectedNode.label}</h3>
                </div>
                {nodes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(selectedNode.id)}
                    aria-label="Remove concept node"
                    className="p-1 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {selectedNode.summary}
              </p>
            </div>
          )}

          <div
            className="rounded-xl border p-5 space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <h3 className="font-display text-sm font-semibold">Add Concept Node</h3>
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Node title"
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Category (e.g. Memory Process)"
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            >
              <option value="">No parent link</option>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>Link to: {n.label}</option>
              ))}
            </select>
            <textarea
              rows={2}
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Brief explanation..."
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
            <button
              type="button"
              onClick={handleAddNode}
              disabled={!newLabel.trim()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Node to Map
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
