import { useState, type ChangeEvent } from 'react';
import { Camera, CheckCircle2, FileText, Link2, Loader2, Trash2, Upload, X } from 'lucide-react';
import type {
  ChunkGroup,
  FlashcardItem,
  ReviewerGuide,
  StudyQuestion,
  StudyTopic,
  VisualConceptNode,
} from '../types';
import { apiRequest } from '../utils/api';
import { compressImageFile } from '../utils/fileHelpers';

export interface ImportedKitResult {
  reviewerGuide: ReviewerGuide;
  topic: StudyTopic;
  questions: StudyQuestion[];
  flashcards: FlashcardItem[];
  chunkGroups: ChunkGroup[];
  visualNodes: VisualConceptNode[];
}

interface UploadedImageItem {
  name: string;
  mimeType: string;
  data: string;
  previewUrl: string;
}

interface ImportLessonModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: (kit: ImportedKitResult) => void;
  onLaunchReviewForTopic: (topicId: string) => void;
  onOpenReviewerGuide: (guideId: string) => void;
}

export function ImportLessonModal({
  isOpen,
  onClose,
  onImported,
  onLaunchReviewForTopic,
  onOpenReviewerGuide,
}: ImportLessonModalProps) {
  const [title, setTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [images, setImages] = useState<UploadedImageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportedKitResult | null>(null);

  if (!isOpen) return null;

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setError(null);

    for (const file of files) {
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.docx') || lowerName.endsWith('.doc')) {
        setError('Word (.docx/.doc) files cannot be parsed directly. Please save/export as PDF or paste your text below.');
        continue;
      }

      if (file.type.startsWith('image/')) {
        if (file.size > 15 * 1024 * 1024) {
          setError(`"${file.name}" exceeds 15 MB. Please choose a smaller photo.`);
          continue;
        }
        try {
          const compressed = await compressImageFile(file);
          setImages((prev) => (prev.length >= 4 ? prev : [...prev, compressed]));
          if (!title.trim()) {
            setTitle(file.name.replace(/\.(png|jpe?g|webp|heic)$/i, ''));
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : `Could not read "${file.name}".`);
        }
      } else if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
        if (file.size > 8 * 1024 * 1024) {
          setError(`"${file.name}" exceeds 8 MB. Please upload a smaller PDF or paste your notes.`);
          continue;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const commaIdx = dataUrl.indexOf(',');
          const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
          setPdfBase64(b64);
          setPdfFileName(file.name);
          if (!title.trim()) {
            setTitle(file.name.replace(/\.pdf$/i, ''));
          }
        };
        reader.readAsDataURL(file);
      } else {
        if (file.size > 8 * 1024 * 1024) {
          setError(`"${file.name}" exceeds 8 MB. Please choose a smaller file.`);
          continue;
        }
        const reader = new FileReader();
        reader.onload = () => {
          setPastedText(String(reader.result || ''));
          setPdfBase64(null);
          setPdfFileName(file.name);
          if (!title.trim()) {
            setTitle(file.name.replace(/\.(txt|md)$/i, ''));
          }
        };
        reader.readAsText(file);
      }
    }
  }

  async function handleGenerate() {
    if (!pdfBase64 && !linkUrl.trim() && !pastedText.trim() && images.length === 0) {
      setError('Upload notebook/paper photos, a PDF file, a study link, or paste lesson notes first.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const kit = await apiRequest<ImportedKitResult>('/api/materials/import', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || undefined,
          text: pastedText.trim() || undefined,
          linkUrl: linkUrl.trim() || undefined,
          pdfBase64: pdfBase64 || undefined,
          fileName: pdfFileName || undefined,
          images: images.map((img) => ({
            name: img.name,
            mimeType: img.mimeType,
            data: img.data,
          })),
        }),
      });
      setResult(kit);
      onImported(kit);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate study materials.');
    } finally {
      setLoading(false);
    }
  }

  function handleResetAndClose() {
    setResult(null);
    setError(null);
    setPdfBase64(null);
    setPdfFileName(null);
    setImages([]);
    setLinkUrl('');
    setPastedText('');
    setTitle('');
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border p-6 shadow-lg"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        <div
          className="flex items-center justify-between gap-4 border-b pb-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <h2 id="import-modal-title" className="font-display text-xl font-semibold">
              Upload Notes, PDF, or Notebook Photos
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Summarizes and explains your material like a real reviewer, plus generates flashcards and practice quizzes.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {result ? (
          <div className="mt-5 space-y-5">
            <div
              className="rounded-lg border p-4 space-y-2"
              style={{
                borderColor: 'var(--semantic-success)',
                backgroundColor: 'var(--semantic-success-soft)',
              }}
            >
              <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--semantic-success)' }}>
                <CheckCircle2 className="h-4 w-4" />
                <span>Reviewer &amp; Study Kit Ready: {result.topic.title}</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {result.reviewerGuide?.summary || result.topic.referenceSummary}
              </p>
            </div>

            <div
              className="grid grid-cols-2 divide-y rounded-lg border sm:grid-cols-4 sm:divide-y-0 sm:divide-x"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <div className="p-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Reviewer Sections</p>
                <p className="mt-0.5 font-mono-tabular text-base font-bold">
                  {result.reviewerGuide?.conceptExplanations.length || 0} Topics
                </p>
              </div>
              <div className="p-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Practice Exam</p>
                <p className="mt-0.5 font-mono-tabular text-base font-bold">{result.questions.length} Qs</p>
              </div>
              <div className="p-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Flashcards</p>
                <p className="mt-0.5 font-mono-tabular text-base font-bold">{result.flashcards.length} Cards</p>
              </div>
              <div className="p-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Chunks</p>
                <p className="mt-0.5 font-mono-tabular text-base font-bold">{result.chunkGroups.length} Groups</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Explore in Study Methods
              </button>
              <button
                type="button"
                onClick={() => {
                  const gid = result.reviewerGuide?.id;
                  handleResetAndClose();
                  if (gid) onOpenReviewerGuide(gid);
                }}
                className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}
              >
                Read Full Reviewer
              </button>
              <button
                type="button"
                onClick={() => {
                  const tid = result.topic.id;
                  handleResetAndClose();
                  onLaunchReviewForTopic(tid);
                }}
                className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                Start Practice Exam
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Lesson Title or Subject (Optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. GenMath — Rational Functions or CCS Call Flow Notes"
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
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
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://... (article, webpage, or public PDF link)"
                  className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-4 text-center transition-colors"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              >
                <Camera className="mb-2 h-6 w-6" style={{ color: 'var(--accent-primary)' }} />
                <span className="text-xs font-semibold">Upload Paper / Notebook Photos</span>
                <span className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Up to 4 JPG/PNG/WEBP photos
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <label
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-4 text-center transition-colors"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              >
                {pdfFileName ? (
                  <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
                    <FileText className="h-5 w-5 shrink-0" />
                    <span className="truncate max-w-[180px]">{pdfFileName}</span>
                  </div>
                ) : (
                  <>
                    <Upload className="mb-2 h-6 w-6" style={{ color: 'var(--text-muted)' }} />
                    <span className="text-xs font-semibold">Upload Teacher PDF or TXT</span>
                    <span className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Slides, handouts, or study guides
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {images.map((img, idx) => (
                  <div
                    key={idx}
                    className="relative overflow-hidden rounded-lg border"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <img src={img.previewUrl} alt={img.name} className="h-24 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${img.name}`}
                      className="absolute right-1 top-1 rounded-md bg-black/70 p-1 text-white cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Or Paste Notes / Key Points Directly
              </label>
              <textarea
                rows={4}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste paragraphs, bulleted lecture notes, or study guide text here..."
                className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
              />
            </div>

            {error && (
              <p
                className="rounded-lg px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--semantic-danger-soft)', color: 'var(--semantic-danger)' }}
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                disabled={loading}
                className="rounded-lg border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading || (!pdfBase64 && !linkUrl.trim() && !pastedText.trim() && images.length === 0)}
                className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? 'Reading & Summarizing Notes...' : 'Summarize & Build Reviewer'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
