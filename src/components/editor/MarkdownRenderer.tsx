import React, { useMemo } from 'react';
import { AlertTriangle, BookOpen, Info, Lightbulb, Link2 } from 'lucide-react';
import { getNoteResolver } from '../../core/graph/VaultIndexer';
import { parseMarkdownBlocks, type InlineToken } from '../../core/markdown/parser';
import type { NoteFile } from '../../core/types/vault';
import { VaultImage } from './VaultImage';

interface MarkdownRendererProps {
  body: string;
  notes: NoteFile[];
  isStoryProse?: boolean;
  onOpenWikiLink: (target: string, inSplit?: boolean) => void;
  onSelectTag?: (tag: string) => void;
  onToggleTaskLine?: (lineNumber: number) => void;
  notePath?: string;
}

function renderCalloutIcon(kind: string) {
  switch (kind) {
    case 'warning':
    case 'caution':
      return <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'tip':
      return <Lightbulb className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'scene':
    case 'lore':
      return <BookOpen className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />;
    default:
      return <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />;
  }
}

function calloutSurface(kind: string): string {
  switch (kind) {
    case 'warning':
    case 'caution':
      return 'border-amber-300/70 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30';
    case 'tip':
      return 'border-emerald-300/70 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/30';
    case 'scene':
    case 'lore':
      return 'border-teal-300/70 bg-teal-50/60 dark:border-teal-800/70 dark:bg-teal-950/30';
    default:
      return 'border-blue-300/70 bg-blue-50/60 dark:border-blue-800/70 dark:bg-blue-950/30';
  }
}

const MarkdownRendererComponent: React.FC<MarkdownRendererProps> = ({
  body,
  notes,
  isStoryProse = false,
  onOpenWikiLink,
  onSelectTag,
  onToggleTaskLine,
  notePath,
}) => {
  const blocks = useMemo(() => parseMarkdownBlocks(body), [body]);
  const resolveNote = useMemo(() => getNoteResolver(notes), [notes]);

  const renderInline = (tokens: InlineToken[], keyPrefix: string): React.ReactNode[] =>
    tokens.map((tok, idx) => {
      const k = `${keyPrefix}-${idx}`;
      switch (tok.type) {
        case 'text':
          return <React.Fragment key={k}>{tok.value}</React.Fragment>;
        case 'bold':
          return (
            <strong key={k} className="font-semibold text-zinc-900 dark:text-zinc-50">
              {renderInline(tok.children, k)}
            </strong>
          );
        case 'italic':
          return (
            <em key={k} className="italic">
              {renderInline(tok.children, k)}
            </em>
          );
        case 'strike':
          return (
            <del key={k} className="line-through text-zinc-400 dark:text-zinc-500">
              {renderInline(tok.children, k)}
            </del>
          );
        case 'code':
          return (
            <code
              key={k}
              className="font-mono-code rounded bg-zinc-100 px-1.5 py-0.5 text-[0.85em] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
            >
              {tok.value}
            </code>
          );
        case 'wikilink': {
          const exists = Boolean(resolveNote(tok.target));
          return (
            <button
              key={k}
              type="button"
              data-wikilink={tok.target}
              onClick={(e) => onOpenWikiLink(tok.target, e.altKey || e.metaKey || e.ctrlKey)}
              title={
                exists
                  ? `Abrir "${tok.target}" (Ctrl/Alt+Clic para abrir dividido)`
                  : `Crear y abrir "${tok.target}"`
              }
              className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-left font-medium underline decoration-1 underline-offset-4 transition-colors ${
                exists
                  ? 'text-blue-600 decoration-blue-400/60 hover:bg-blue-500/10 dark:text-blue-400'
                  : 'text-zinc-500 decoration-dashed decoration-zinc-400 hover:bg-zinc-500/10 dark:text-zinc-400'
              }`}
            >
              <Link2 className="h-3 w-3 opacity-60 shrink-0" />
              <span>{tok.alias || tok.target}</span>
            </button>
          );
        }
        case 'tag':
          return (
            <button
              key={k}
              type="button"
              onClick={() => onSelectTag?.(tok.tag)}
              className="font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              #{tok.tag}
            </button>
          );
        case 'link': {
          const safeHref = /^https?:\/\//i.test(tok.href) ? tok.href : '#';
          return (
            <a
              key={k}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline underline-offset-4 hover:text-blue-700 dark:text-blue-400"
            >
              {tok.label}
            </a>
          );
        }
        case 'image':
          return <VaultImage key={k} src={tok.src} alt={tok.alt} notePath={notePath} />;
      }
    });

  if (blocks.length === 0) {
    return (
      <p className="pencil-manuscript font-writing-sans text-sm italic text-zinc-400 dark:text-zinc-500">
        Documento vacío. Comienza a escribir en el panel del editor.
      </p>
    );
  }

  return (
    <div
      className={`pencil-manuscript max-w-[72ch] space-y-4 text-[15px] leading-[1.7] text-zinc-800 dark:text-zinc-200 ${
        isStoryProse ? 'font-serif-prose text-[16px] leading-[1.8]' : 'font-writing-sans'
      }`}
    >
      {blocks.map((block, bIdx) => {
        switch (block.type) {
          case 'heading': {
            const clsByLevel: Record<number, string> = {
              1: 'text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 pt-2 pb-1 border-b border-zinc-200 dark:border-zinc-800',
              2: 'text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 pt-3',
              3: 'text-lg font-semibold text-zinc-900 dark:text-zinc-100 pt-2',
              4: 'text-base font-semibold text-zinc-800 dark:text-zinc-200 pt-1',
              5: 'text-sm font-semibold text-zinc-700 dark:text-zinc-300',
              6: 'text-xs font-semibold text-zinc-600 dark:text-zinc-400',
            };
            const HeadingTag = `h${Math.min(6, Math.max(1, block.level))}` as React.ElementType;
            return (
              <HeadingTag
                key={bIdx}
                data-line={block.line}
                className={clsByLevel[block.level] ?? clsByLevel[3]}
              >
                {renderInline(block.tokens, `h-${bIdx}`)}
              </HeadingTag>
            );
          }

          case 'paragraph':
            return (
              <p key={bIdx} data-line={block.line} className="text-pretty">
                {renderInline(block.tokens, `p-${bIdx}`)}
              </p>
            );

          case 'hr':
            return (
              <hr
                key={bIdx}
                data-line={block.line}
                className="my-6 border-zinc-200 dark:border-zinc-800"
              />
            );

          case 'codeblock':
            return (
              <div
                key={bIdx}
                data-line={block.line}
                className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-950 text-zinc-100 dark:border-zinc-800"
              >
                {block.lang && (
                  <div className="border-b border-zinc-800 px-3 py-1.5 font-mono-code text-[11px] text-zinc-400">
                    {block.lang}
                  </div>
                )}
                <pre className="overflow-x-auto p-3.5 font-mono-code text-[13px] leading-relaxed">
                  <code>{block.code}</code>
                </pre>
              </div>
            );

          case 'blockquote':
            return (
              <blockquote
                key={bIdx}
                data-line={block.line}
                className="rounded-lg border border-zinc-200 bg-zinc-50/70 px-4 py-3 text-zinc-600 italic dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300"
              >
                {block.lines.map((lineTokens, lIdx) => (
                  <p key={lIdx}>{renderInline(lineTokens, `bq-${bIdx}-${lIdx}`)}</p>
                ))}
              </blockquote>
            );

          case 'callout':
            return (
              <div
                key={bIdx}
                data-line={block.line}
                className={`rounded-lg border p-3.5 text-[14px] leading-relaxed ${calloutSurface(
                  block.kind
                )}`}
              >
                <div className="mb-1.5 flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                  {renderCalloutIcon(block.kind)}
                  <span>{block.title}</span>
                </div>
                <div className="space-y-1 text-zinc-700 dark:text-zinc-300">
                  {block.lines.map((lineTokens, lIdx) => (
                    <p key={lIdx}>{renderInline(lineTokens, `co-${bIdx}-${lIdx}`)}</p>
                  ))}
                </div>
              </div>
            );

          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag
                key={bIdx}
                data-line={block.line}
                className={`space-y-1.5 pl-5 ${
                  block.ordered ? 'list-decimal' : 'list-disc'
                } marker:text-zinc-400`}
              >
                {block.items.map((item, iIdx) => {
                  const isTask = item.checked !== undefined;
                  return (
                    <li
                      key={iIdx}
                      className={isTask ? 'list-none -ml-5 flex items-start gap-2.5' : ''}
                    >
                      {isTask && (
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={() => onToggleTaskLine?.(item.line)}
                          className="mt-1.5 h-4 w-4 cursor-pointer rounded border-zinc-300 accent-blue-600 dark:border-zinc-700"
                        />
                      )}
                      <span
                        className={
                          item.checked ? 'line-through text-zinc-400 dark:text-zinc-500' : ''
                        }
                      >
                        {renderInline(item.tokens, `li-${bIdx}-${iIdx}`)}
                      </span>
                    </li>
                  );
                })}
              </ListTag>
            );
          }

          case 'table':
            return (
              <div
                key={bIdx}
                data-line={block.line}
                className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800"
              >
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="bg-zinc-100/80 dark:bg-zinc-900">
                    <tr>
                      {block.headers.map((hTokens, hIdx) => (
                        <th
                          key={hIdx}
                          className="border-b border-zinc-200 px-3 py-2 font-semibold text-zinc-900 dark:border-zinc-800 dark:text-zinc-100"
                        >
                          {renderInline(hTokens, `th-${bIdx}-${hIdx}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                        {row.map((cellTokens, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-2 text-zinc-700 dark:text-zinc-300"
                          >
                            {renderInline(cellTokens, `td-${bIdx}-${rIdx}-${cIdx}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
};

export const MarkdownRenderer = React.memo(MarkdownRendererComponent);
