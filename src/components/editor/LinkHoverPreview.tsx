import React, { useEffect, useRef, useState } from 'react';
import { FileText, FolderOpen } from 'lucide-react';
import { resolveNoteByTarget } from '../../core/graph/VaultIndexer';
import type { NoteFile } from '../../core/types/vault';
import { useVaultStore } from '../../state/useVaultStore';

interface PreviewState {
  note: NoteFile;
  left: number;
  top: number;
}

function excerptOf(note: NoteFile): string {
  const clean = note.body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+\[[ xX]\]\s*/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\[\[([^\]]+)\]\]/g, (_match, inner: string) => {
      const [target, alias] = inner.split('|');
      return alias?.trim() || target.split('#')[0];
    })
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > 260 ? `${clean.slice(0, 260).trimEnd()}…` : clean;
}

/**
 * Lightweight hover card for WikiLinks. Any element with a `data-wikilink`
 * attribute participates, so the live editor, the reading view and the
 * inspector all share the same behaviour with a single listener.
 */
export const LinkHoverPreview: React.FC = () => {
  const { notes, settings, openTab } = useVaultStore();
  const [preview, setPreview] = useState<PreviewState | null>(null);

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const cardRef = useRef<HTMLDivElement | null>(null);
  const hoverTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!settings.linkPreviewEnabled) {
      setPreview(null);
      return;
    }

    const clearTimers = () => {
      if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      hoverTimer.current = null;
      hideTimer.current = null;
    };

    const scheduleHide = (delay = 180) => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setPreview(null), delay);
    };

    const onMouseOver = (event: MouseEvent) => {
      const element = (event.target as HTMLElement | null)?.closest(
        '[data-wikilink]'
      ) as HTMLElement | null;
      if (!element) return;
      const target = element.getAttribute('data-wikilink');
      if (!target) return;

      clearTimers();
      const rect = element.getBoundingClientRect();
      hoverTimer.current = window.setTimeout(() => {
        const note = resolveNoteByTarget(notesRef.current, target);
        if (!note) return;
        setPreview({
          note,
          left: Math.max(8, Math.min(rect.left, window.innerWidth - 336)),
          top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 220)),
        });
      }, 260);
    };

    const onMouseOut = (event: MouseEvent) => {
      const element = (event.target as HTMLElement | null)?.closest('[data-wikilink]');
      if (!element) return;
      if (hoverTimer.current) {
        window.clearTimeout(hoverTimer.current);
        hoverTimer.current = null;
      }
      const related = event.relatedTarget as Node | null;
      if (related && cardRef.current?.contains(related)) return;
      scheduleHide();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreview(null);
    };

    const onScroll = () => scheduleHide(0);
    const onBlur = () => setPreview(null);

    document.addEventListener('mouseover', onMouseOver);
    document.addEventListener('mouseout', onMouseOut);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('blur', onBlur);

    return () => {
      clearTimers();
      document.removeEventListener('mouseover', onMouseOver);
      document.removeEventListener('mouseout', onMouseOut);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('blur', onBlur);
      };
  }, [settings.linkPreviewEnabled]);

  if (!preview) return null;

  const { note, left, top } = preview;
  const tags = note.tags.slice(0, 6);

  return (
    <div
      ref={cardRef}
      role="tooltip"
      style={{ left, top }}
      onMouseEnter={() => {
        if (hideTimer.current) window.clearTimeout(hideTimer.current);
      }}
      onMouseLeave={() => {
        hideTimer.current = window.setTimeout(() => setPreview(null), 160);
      }}
      className="fixed z-[60] w-80 overflow-hidden rounded-lg border border-zinc-200 bg-white text-left shadow-xl dark:border-zinc-700 dark:bg-[#1B1C21]"
    >
      <button
        type="button"
        onClick={(event) => {
          openTab(
            { type: 'note', path: note.path },
            { inSplit: event.altKey || event.metaKey || event.ctrlKey }
          );
          setPreview(null);
        }}
        className="block w-full text-left"
      >
        <div className="border-b border-zinc-200/80 px-3.5 py-2.5 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <FileText className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
            <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {note.name}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1 truncate pl-5 text-[10px] text-zinc-500 dark:text-zinc-400">
            <FolderOpen className="h-3 w-3 shrink-0" />
            <span className="truncate">{note.folder || 'Raíz de la bóveda'}</span>
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <p className="line-clamp-4 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-300">
            {excerptOf(note) || 'Nota vacía.'}
          </p>
          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-teal-500/10 px-1.5 py-0.5 text-[10px] font-medium text-teal-700 dark:text-teal-300"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </button>
      <div className="border-t border-zinc-200/80 px-3.5 py-1 text-[10px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
        Clic para abrir · Alt+Clic abre en panel dividido
      </div>
    </div>
  );
};
