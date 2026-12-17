import React, { useDeferredValue, useMemo, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import { parseSearchQuery, searchNotes } from '../../core/graph/VaultIndexer';
import { useVaultStore } from '../../state/useVaultStore';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const Highlight: React.FC<{ text: string; terms: string[] }> = ({ text, terms }) => {
  const parts = useMemo(() => {
    const clean = Array.from(new Set(terms.filter(Boolean))).sort((a, b) => b.length - a.length);
    if (!clean.length) return [text];
    const pattern = new RegExp(`(${clean.map(escapeRegExp).join('|')})`, 'gi');
    return text.split(pattern);
  }, [text, terms]);

  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={`${part}-${idx}`}
            className="rounded bg-amber-200/70 px-0.5 text-inherit dark:bg-amber-500/30"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
};

export const SidebarSearch: React.FC = () => {
  const { notes, openTab, requestEditorFocus } = useVaultStore();
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const deferredQuery = useDeferredValue(query);
  const searchTerms = useMemo(() => parseSearchQuery(deferredQuery).terms, [deferredQuery]);

  const results = useMemo(
    () => searchNotes(notes, deferredQuery, tagFilter || undefined),
    [notes, deferredQuery, tagFilter]
  );

  const isSearching = query !== deferredQuery;
  const resultLabel = isSearching
    ? 'Buscando…'
    : `${results.length}${results.length >= 100 ? '+' : ''} coincidencia(s)`;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
        <span className="text-xs font-semibold tracking-tight text-zinc-800 dark:text-zinc-200">
          Búsqueda Global
        </span>
      </div>

      <div className="space-y-2 border-b border-zinc-200 p-2.5 dark:border-zinc-800">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Texto, &quot;frase&quot;, tag:… path:… kind:…"
            className="w-full rounded border border-zinc-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>

        <input
          type="text"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          placeholder="Filtrar por #etiqueta exacta..."
          className="w-full rounded border border-zinc-200 bg-white px-2.5 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
        />

        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-code text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {resultLabel}
          </span>
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
            máx. 100 resultados
          </span>
        </div>
      </div>

      <div className="flex-1 divide-y divide-zinc-200/70 overflow-y-auto dark:divide-zinc-800/70">
        {results.map((res) => (
          <button
            key={res.path}
            type="button"
            onClick={() => {
              openTab({ type: 'note', path: res.path });
              if (res.matches.length > 0) {
                requestEditorFocus(res.path, res.matches[0].line);
              }
            }}
            className="block w-full px-3 py-2.5 text-left transition-colors hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              <FileText className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="truncate">
                <Highlight text={res.name} terms={searchTerms} />
              </span>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              {res.folder || 'Raíz'}
            </div>
            {res.matches.length > 0 && (
              <div className="mt-1.5 space-y-1">
                {res.matches.map((m, idx) => (
                  <div
                    key={idx}
                    className="line-clamp-2 rounded bg-stone-100 px-2 py-1 text-[11px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    <span className="mr-1.5 font-mono-code text-[10px] tabular-nums text-zinc-400">
                      L{m.line}
                    </span>
                    <Highlight text={m.text} terms={searchTerms} />
                  </div>
                ))}
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
