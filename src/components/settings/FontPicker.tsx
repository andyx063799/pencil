import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, RefreshCw, RotateCcw, Type } from 'lucide-react';
import { buildUiFontStack, sanitizeFontFamily } from '../../core/fonts';
import { listSystemFonts } from '../../core/storage/native';

const MAX_VISIBLE_FONTS = 80;

let cachedFonts: string[] | null = null;
let pendingFonts: Promise<string[]> | null = null;

/**
 * Font enumeration is cached for the session; the Rust command also caches, so
 * reopening Preferencias is instant. `refresh` forces a new scan.
 */
function loadFontFamilies(refresh = false): Promise<string[]> {
  if (refresh) {
    cachedFonts = null;
    pendingFonts = null;
  }
  if (cachedFonts) return Promise.resolve(cachedFonts);
  if (!pendingFonts) {
    pendingFonts = listSystemFonts(refresh)
      .then((fonts) => {
        cachedFonts = fonts;
        return fonts;
      })
      .catch(() => [])
      .finally(() => {
        pendingFonts = null;
      });
  }
  return pendingFonts;
}

interface FontPickerProps {
  value: string;
  onChange: (family: string) => void;
}

interface PanelPosition {
  left: number;
  top: number;
  width: number;
}

function familyPreviewStyle(family: string): React.CSSProperties {
  if (!family) return { fontFamily: buildUiFontStack('') };
  return { fontFamily: `"${sanitizeFontFamily(family)}", sans-serif` };
}

export const FontPicker: React.FC<FontPickerProps> = ({ value, onChange }) => {
  const [fonts, setFonts] = useState<string[] | null>(() => cachedFonts);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<PanelPosition | null>(null);

  const triggerRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    if (cachedFonts) {
      setFonts(cachedFonts);
      return () => {
        alive = false;
      };
    }
    setLoading(true);
    void loadFontFamilies().then((result) => {
      if (!alive) return;
      setFonts(result);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const closeIfOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const onScroll = (event: Event) => {
      const target = event.target as Node | null;
      // Let the picker's own list scroll without closing.
      if (target && panelRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener('pointerdown', closeIfOutside, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', closeIfOutside);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', closeIfOutside);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  const openPicker = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 336;
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    const estimatedHeight = 344;
    const below = rect.bottom + 6;
    const top =
      below + estimatedHeight > window.innerHeight
        ? Math.max(8, rect.top - estimatedHeight - 6)
        : below;
    setPosition({ left, top, width });
    setQuery('');
    setOpen(true);
  };

  const selectFamily = (family: string) => {
    onChange(family);
    setOpen(false);
    setQuery('');
  };

  const refresh = async () => {
    setLoading(true);
    const result = await loadFontFamilies(true);
    setFonts(result);
    setLoading(false);
  };

  const filtered = useMemo(() => {
    if (!fonts) return [];
    const q = query.trim().toLowerCase();
    if (!q) return fonts;
    return fonts.filter((family) => family.toLowerCase().includes(q));
  }, [fonts, query]);

  const manualFamily = query.trim();
  const hasExactMatch = filtered.some(
    (family) => family.toLowerCase() === manualFamily.toLowerCase()
  );
  const selectedMissing = Boolean(
    value && fonts && !fonts.some((family) => family.toLowerCase() === value.toLowerCase())
  );

  return (
    <div className="flex flex-col items-end gap-1">
      <div ref={triggerRef} className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => (open ? setOpen(false) : openPicker())}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="inline-flex h-8 w-60 items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-2.5 text-xs text-zinc-800 outline-none hover:bg-zinc-50 focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Type className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span className="truncate" style={familyPreviewStyle(value)}>
              {value || 'Plus Jakarta Sans (incluida)'}
            </span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            title="Restablecer a la fuente incluida"
            aria-label="Restablecer fuente de la interfaz"
            className="rounded p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <p
        style={familyPreviewStyle(value)}
        className="max-w-[280px] truncate text-[11px] text-zinc-400 dark:text-zinc-500"
        title="Muestra de la fuente elegida"
      >
        Aa — Escribir sin distracciones · Meridiano, 01:23
      </p>

      {selectedMissing && (
        <span className="text-[10px] text-amber-600 dark:text-amber-400">
          No aparece entre las fuentes del sistema; se usará si está instalada.
        </span>
      )}

      {open && position && (
        <div
          ref={panelRef}
          role="listbox"
          aria-label="Fuentes del sistema"
          style={{ left: position.left, top: position.top, width: position.width }}
          className="fixed z-[70] overflow-hidden rounded-lg border border-zinc-200 bg-white text-xs shadow-2xl dark:border-zinc-700 dark:bg-[#1B1C21]"
        >
          <div className="flex items-center gap-1.5 border-b border-zinc-200 px-2 py-2 dark:border-zinc-800">
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar fuente instalada..."
              aria-label="Filtrar fuentes"
              className="min-w-0 flex-1 rounded border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              title="Volver a leer las fuentes del sistema"
              aria-label="Actualizar lista de fuentes"
              className="rounded p-1.5 text-zinc-500 hover:bg-zinc-200/70 disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-700"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto py-1">
            {!query.trim() && (
              <button
                type="button"
                onClick={() => selectFamily('')}
                className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <span style={familyPreviewStyle('')}>Plus Jakarta Sans (incluida)</span>
                {!value && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />}
              </button>
            )}

            {loading && !fonts && (
              <div className="flex items-center gap-2 px-3 py-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Leyendo fuentes del sistema...
              </div>
            )}

            {!loading && fonts && filtered.length === 0 && !manualFamily && (
              <div className="px-3 py-2 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                No se encontraron fuentes del sistema. Puedes escribir el nombre exacto de una
                familia instalada.
              </div>
            )}

            {filtered.slice(0, MAX_VISIBLE_FONTS).map((family) => {
              const selected = family.toLowerCase() === value.toLowerCase();
              return (
                <button
                  key={family}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => selectFamily(family)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <span className="truncate" style={familyPreviewStyle(family)}>
                    {family}
                  </span>
                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                  )}
                </button>
              );
            })}

            {filtered.length > MAX_VISIBLE_FONTS && (
              <div className="px-3 py-1.5 text-[10px] text-zinc-400">
                Mostrando {MAX_VISIBLE_FONTS} de {filtered.length}. Afina la búsqueda.
              </div>
            )}

            {manualFamily && !hasExactMatch && (
              <button
                type="button"
                onClick={() => selectFamily(manualFamily)}
                className="flex w-full items-center gap-2 border-t border-zinc-200 px-3 py-2 text-left text-blue-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-blue-400 dark:hover:bg-zinc-800"
              >
                <Type className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Usar «{manualFamily}» como familia</span>
              </button>
            )}
          </div>

          <div className="border-t border-zinc-200 px-3 py-1.5 text-[10px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
            {fonts ? `${fonts.length} familias instaladas` : 'Leyendo fontconfig...'}
          </div>
        </div>
      )}
    </div>
  );
};
