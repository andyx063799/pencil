import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CaseSensitive, ChevronDown, ChevronUp, Replace, ReplaceAll, X } from 'lucide-react';

interface FindReplaceBarProps {
  body: string;
  withReplace: boolean;
  onReplaceBody: (nextBody: string) => void;
  onJump: (line: number, column: number, length: number) => void;
  onClose: () => void;
}

interface Match {
  start: number;
  line: number;
  column: number;
}

const MAX_MATCHES = 500;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findMatches(body: string, query: string, caseSensitive: boolean): Match[] {
  if (!query) return [];
  const haystack = caseSensitive ? body : body.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: Match[] = [];

  let line = 1;
  let lineStart = 0;
  let scanned = 0;
  let from = 0;

  while (matches.length < MAX_MATCHES) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) break;

    while (true) {
      const breakAt = body.indexOf('\n', scanned);
      if (breakAt === -1 || breakAt >= at) break;
      line += 1;
      lineStart = breakAt + 1;
      scanned = breakAt + 1;
    }

    matches.push({ start: at, line, column: at - lineStart + 1 });
    from = at + Math.max(1, needle.length);
  }

  return matches;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  body,
  withReplace,
  onReplaceBody,
  onJump,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [showReplace, setShowReplace] = useState(withReplace);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastJumpKeyRef = useRef('');

  const matches = useMemo(
    () => findMatches(body, query, caseSensitive),
    [body, query, caseSensitive]
  );

  useEffect(() => {
    setIndex(0);
    setStatus(null);
  }, [query, caseSensitive]);

  useEffect(() => {
    if (withReplace) setShowReplace(true);
  }, [withReplace]);

  useEffect(() => {
    if (!matches.length) return;
    const safeIndex = Math.min(index, matches.length - 1);
    // Without this guard, typing while the bar is open would snap the caret
    // back to the previous match on every keystroke.
    const jumpKey = `${query}|${caseSensitive}|${safeIndex}|${matches.length}`;
    if (lastJumpKeyRef.current === jumpKey) return;
    lastJumpKeyRef.current = jumpKey;
    onJump(matches[safeIndex].line, matches[safeIndex].column, query.length);
  }, [index, matches, query, caseSensitive, onJump]);

  const step = (direction: 1 | -1) => {
    if (!matches.length) return;
    setIndex((current) => {
      const next = current + direction;
      if (next < 0) return matches.length - 1;
      if (next >= matches.length) return 0;
      return next;
    });
  };

  const replaceCurrent = () => {
    const current = matches[Math.min(index, matches.length - 1)];
    if (!current) return;
    const next =
      body.slice(0, current.start) + replacement + body.slice(current.start + query.length);
    onReplaceBody(next);
    setStatus('1 reemplazo');
  };

  const replaceAll = () => {
    if (!query) return;
    const pattern = new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
    const count = matches.length;
    if (!count) return;
    onReplaceBody(body.replace(pattern, () => replacement));
    setIndex(0);
    setStatus(`${count} ${count === 1 ? 'reemplazo' : 'reemplazos'}`);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      step(event.shiftKey ? -1 : 1);
    }
  };

  const counter = query
    ? matches.length
      ? `${Math.min(index + 1, matches.length)} de ${matches.length}${matches.length >= MAX_MATCHES ? '+' : ''}`
      : 'Sin resultados'
    : '';

  return (
    <div
      role="search"
      className="flex flex-col gap-1.5 border-b border-zinc-200 bg-stone-50/80 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/50"
    >
      <div className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          autoFocus
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Buscar en la nota..."
          aria-label="Buscar en la nota"
          className="min-w-0 flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        />
        <span className="w-24 shrink-0 text-right font-mono-code text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
          {counter}
        </span>
        <button
          type="button"
          onClick={() => step(-1)}
          disabled={!matches.length}
          title="Coincidencia anterior (Shift+Enter)"
          className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => step(1)}
          disabled={!matches.length}
          title="Coincidencia siguiente (Enter)"
          className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setCaseSensitive((value) => !value)}
          title={caseSensitive ? 'Ignorar mayúsculas' : 'Distinguir mayúsculas'}
          className={`rounded p-1 ${
            caseSensitive
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          <CaseSensitive className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setShowReplace((value) => !value)}
          title={showReplace ? 'Ocultar reemplazo' : 'Mostrar reemplazo (Ctrl/Cmd + H)'}
          className={`rounded p-1 ${
            showReplace
              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
              : 'text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          <Replace className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Cerrar (Esc)"
          aria-label="Cerrar búsqueda"
          className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {showReplace && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Reemplazar por..."
            aria-label="Texto de reemplazo"
            className="min-w-0 flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={replaceCurrent}
            disabled={!matches.length}
            className="rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            Reemplazar
          </button>
          <button
            type="button"
            onClick={replaceAll}
            disabled={!matches.length}
            title="Reemplazar todas las coincidencias"
            className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <ReplaceAll className="h-3 w-3" />
            Todas
          </button>
          {status && (
            <span className="shrink-0 text-[10px] text-emerald-600 dark:text-emerald-400">
              {status}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
