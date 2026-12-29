import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, FileText, Image as ImageIcon, X } from 'lucide-react';

export interface PendingAttachment {
  dataUrl: string;
  mimeType: string;
  name: string;
  size: number;
  kind: 'image' | 'file';
}

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;

export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

export const ALLOWED_DOC_MIMES = [
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'text/html',
  'text/xml',
  'application/xml',
  'application/json',
  'text/rtf',
  'application/rtf',
];

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  markdown: 'text/markdown',
  json: 'application/json',
  xml: 'text/xml',
  html: 'text/html',
  htm: 'text/html',
  rtf: 'text/rtf',
};

export function resolveAttachmentMime(file: File): string {
  const raw = (file.type || '').toLowerCase().split(';')[0].trim();
  if (ALLOWED_IMAGE_MIMES.includes(raw) || ALLOWED_DOC_MIMES.includes(raw)) return raw;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_MIME[ext] || raw;
}

export function isImageMime(mime?: string, url?: string): boolean {
  if (mime) return mime.startsWith('image/');
  if (url) return url.startsWith('data:image/') || /^https?:\/\/.+\.(jpe?g|png|webp|gif|heic|heif)(\?|$)/i.test(url);
  return false;
}

export function isWordDocument(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return (
    ext === 'doc' ||
    ext === 'docx' ||
    file.type === 'application/msword' ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileBadgeLabel(name?: string, mime?: string): string {
  const ext = name?.split('.').pop()?.toUpperCase();
  if (ext && ext.length <= 5) return ext;
  if (mime === 'application/pdf') return 'PDF';
  if (mime?.startsWith('text/')) return 'TEXT';
  if (mime === 'application/json') return 'JSON';
  return 'FILE';
}

export function DocumentAttachmentChip({
  name,
  mime,
  size,
  onRemove,
  compact = false,
}: {
  name?: string;
  mime?: string;
  size?: number;
  onRemove?: () => void;
  compact?: boolean;
}) {
  const badge = fileBadgeLabel(name, mime);
  const sizeLabel = formatFileSize(size);
  const isPdf = badge === 'PDF' || mime === 'application/pdf';

  return (
    <div
      className={`relative flex items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.08] backdrop-blur-md text-left ${
        compact ? 'px-3 py-2.5 max-w-[260px]' : 'px-3.5 py-2.5 max-w-[300px]'
      }`}
    >
      <div
        className={`shrink-0 flex h-10 w-10 items-center justify-center rounded-xl ${
          isPdf ? 'bg-rose-500/20 text-rose-300' : 'bg-violet-500/20 text-violet-200'
        }`}
      >
        <FileText className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold text-white">
          {name || (isPdf ? 'PDF document' : 'Attached file')}
        </p>
        <p className="text-[11px] text-slate-300/80">
          {badge}
          {sizeLabel ? ` · ${sizeLabel}` : ''}
        </p>
      </div>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove attachment"
          className="ml-1 shrink-0 flex h-6 w-6 items-center justify-center rounded-full bg-rose-500 text-white shadow hover:bg-rose-400 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

interface AttachmentSheetProps {
  open: boolean;
  onClose: () => void;
  onPickCamera: () => void;
  onPickPhotos: () => void;
  onPickFiles: () => void;
}

export function AttachmentSheet({
  open,
  onClose,
  onPickCamera,
  onPickPhotos,
  onPickFiles,
}: AttachmentSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const actions = [
    {
      id: 'camera',
      label: 'Camera',
      icon: Camera,
      tone: 'bg-teal-500/20 text-teal-300 group-hover:bg-teal-500/30',
      onClick: onPickCamera,
    },
    {
      id: 'photos',
      label: 'Photos',
      icon: ImageIcon,
      tone: 'bg-sky-500/20 text-sky-300 group-hover:bg-sky-500/30',
      onClick: onPickPhotos,
    },
    {
      id: 'files',
      label: 'Files',
      icon: FileText,
      tone: 'bg-violet-500/20 text-violet-300 group-hover:bg-violet-500/30',
      onClick: onPickFiles,
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="Close attachment menu"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-40 bg-black/45 cursor-default"
          />
          <motion.div
            role="dialog"
            aria-label="Add attachment"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="absolute bottom-full left-0 right-0 z-50 mb-3 rounded-[26px] border border-white/15 bg-[#0f172a]/95 p-4 shadow-2xl shadow-black/50 backdrop-blur-2xl"
          >
            <div className="mb-3 flex items-center justify-between px-1">
              <span className="text-[13px] font-semibold tracking-tight text-slate-200">
                Add to HidroAlly
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close attachment menu"
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {actions.map(({ id, label, icon: Icon, tone, onClick }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onClick();
                  }}
                  className="group flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3 py-4 text-center transition-colors hover:border-white/20 hover:bg-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl transition-colors ${tone}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[13px] font-medium text-white">{label}</span>
                </button>
              ))}
            </div>

            <p className="mt-3 text-center text-[11px] text-slate-400">
              Photos, PDF, TXT, CSV, MD &amp; JSON · max 15 MB
            </p>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
