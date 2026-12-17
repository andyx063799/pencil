import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Link2, ListTree, Unlink } from 'lucide-react';
import { computeBacklinks, computeUnlinkedMentions } from '../../core/graph/VaultIndexer';
import { useVaultStore } from '../../state/useVaultStore';

type InspectorTab = 'links' | 'outline';

export const RightInspector: React.FC = () => {
  const {
    activeNote,
    notes,
    openTab,
    openNoteByTarget,
    convertUnlinkedMention,
    requestEditorFocus,
    settings,
  } = useVaultStore();
  const [tab, setTab] = useState<InspectorTab>('links');

  const backlinks = useMemo(() => {
    if (!activeNote) return [];
    return computeBacklinks(activeNote, notes);
  }, [activeNote, notes]);

  const unlinked = useMemo(() => {
    if (!activeNote) return [];
    return computeUnlinkedMentions(activeNote, notes);
  }, [activeNote, notes]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setTab('links')}
          className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
            tab === 'links'
              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
              : 'text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>Backlinks</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('outline')}
          className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
            tab === 'outline'
              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
              : 'text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          <ListTree className="h-3.5 w-3.5" />
          <span>Esquema</span>
        </button>
      </div>

      {!activeNote ? (
        <div className="p-4 text-xs text-zinc-500 dark:text-zinc-400">
          Abre una nota Markdown para inspeccionar sus backlinks, menciones no enlazadas y esquema.
        </div>
      ) : tab === 'links' ? (
        <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
          {/* Linked Mentions (Backlinks) */}
          <section>
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>Menciones enlazadas (Backlinks)</span>
              <span className="font-mono-code text-[11px] tabular-nums text-zinc-400">
                {backlinks.length}
              </span>
            </div>

            {backlinks.length === 0 ? (
              <p className="mt-2 text-[11px] text-zinc-400 dark:text-zinc-500">
                Ninguna otra nota enlaza aún a [[{activeNote.name}]].
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {backlinks.map((bl, idx) => (
                  <button
                    key={`${bl.sourcePath}-${bl.line}-${idx}`}
                    type="button"
                    onClick={() => {
                      openTab({ type: 'note', path: bl.sourcePath });
                      requestEditorFocus(bl.sourcePath, bl.line);
                    }}
                    className="block w-full rounded-md border border-zinc-200 bg-white p-2.5 text-left transition-colors hover:border-blue-500/40 dark:border-zinc-800 dark:bg-zinc-900/50"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-blue-600 dark:text-blue-400">
                      <span className="truncate">{bl.sourceName}</span>
                      <span className="font-mono-code text-[10px] tabular-nums text-zinc-400">
                        L{bl.line}
                      </span>
                    </div>
                    {settings.backlinksShowContext && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {bl.snippet}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Unlinked Mentions */}
          {settings.backlinksShowUnlinked && (
          <section className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <Unlink className="h-3.5 w-3.5 text-zinc-400" />
                <span>Menciones sin enlazar</span>
              </span>
              <span className="font-mono-code text-[11px] tabular-nums text-zinc-400">
                {unlinked.length}
              </span>
            </div>

            {unlinked.length === 0 ? (
              <p className="mt-2 text-[11px] text-zinc-400 dark:text-zinc-500">
                No se detectaron menciones textuales sin enlace.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {unlinked.map((um, idx) => (
                  <div
                    key={`${um.sourcePath}-${um.line}-${idx}`}
                    className="rounded-md border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openTab({ type: 'note', path: um.sourcePath })}
                        className="truncate text-xs font-medium text-zinc-800 hover:text-blue-600 dark:text-zinc-200 dark:hover:text-blue-400"
                      >
                        {um.sourceName}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void convertUnlinkedMention(
                            um.sourcePath,
                            activeNote.name,
                            um.line,
                            um.matchedText
                          )
                        }
                        className="rounded border border-blue-500/40 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-500/20 dark:text-blue-400 shrink-0"
                      >
                        Enlazar
                      </button>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {um.snippet}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {/* Outgoing Links */}
          <section className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>Enlaces salientes</span>
              <span className="font-mono-code text-[11px] tabular-nums text-zinc-400">
                {activeNote.links.length}
              </span>
            </div>
            {activeNote.links.length === 0 ? (
              <p className="mt-2 text-[11px] text-zinc-400 dark:text-zinc-500">
                Sin enlaces salientes en esta nota.
              </p>
            ) : (
              <div className="mt-2 space-y-1">
                {activeNote.links.map((lk, idx) => (
                  <button
                    key={`${lk.target}-${idx}`}
                    type="button"
                    onClick={() => openNoteByTarget(lk.target)}
                    className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <span className="truncate">{lk.target}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 text-zinc-400" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3.5">
          <div className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Encabezados del documento
          </div>
          {activeNote.headings.length === 0 ? (
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
              Sin encabezados (# H1, ## H2...).
            </p>
          ) : (
            <div className="space-y-1">
              {activeNote.headings.map((h, i) => (
                <button
                  key={`${h.slug}-${i}`}
                  type="button"
                  onClick={() => requestEditorFocus(activeNote.path, h.line)}
                  title={`Ir a la línea ${h.line}`}
                  className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs text-zinc-700 transition-colors hover:bg-zinc-200/60 hover:text-blue-600 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-blue-400"
                  style={{ paddingLeft: `${(h.level - 1) * 10 + 8}px` }}
                >
                  <span className="truncate">{h.text}</span>
                  <span className="font-mono-code text-[10px] tabular-nums text-zinc-400">
                    L{h.line}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
