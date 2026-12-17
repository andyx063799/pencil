import React, { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Copy, Minus, Square, X } from 'lucide-react';
import { isTauriRuntime } from '../../core/storage/native';

const controlClass =
  'flex h-10 w-11 shrink-0 items-center justify-center outline-none transition-colors';
const normalControl = `${controlClass} text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100`;
const closeControl = `${controlClass} text-zinc-500 hover:bg-red-600 hover:text-white dark:text-zinc-400 dark:hover:bg-red-600 dark:hover:text-white`;

/**
 * Theme-aware window buttons used by the frameless desktop window.
 * On the web build there is no native window, so this renders nothing.
 */
export const WindowControls: React.FC = () => {
  const [isDesktop] = useState(() => isTauriRuntime());
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;
    const win = getCurrentWindow();
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    const sync = () => {
      void win.isMaximized().then((value) => {
        if (!cancelled) setMaximized(value);
      });
    };

    sync();
    void win
      .onResized(sync)
      .then((stop) => {
        if (cancelled) stop();
        else unlisten = stop;
      })
      .catch((error) => console.error('Pencil: no se pudo observar la ventana', error));

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [isDesktop]);

  if (!isDesktop) return null;

  const run = (action: Promise<void>) => {
    void action.catch((error) => console.error('Pencil: acción de ventana fallida', error));
  };

  return (
    <div className="flex h-10 shrink-0 items-stretch">
      <button
        type="button"
        onClick={() => run(getCurrentWindow().minimize())}
        title="Minimizar"
        aria-label="Minimizar"
        className={normalControl}
      >
        <Minus className="h-4 w-4" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={() => run(getCurrentWindow().toggleMaximize())}
        title={maximized ? 'Restaurar' : 'Maximizar'}
        aria-label={maximized ? 'Restaurar' : 'Maximizar'}
        className={normalControl}
      >
        {maximized ? (
          <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
        ) : (
          <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
        )}
      </button>
      <button
        type="button"
        onClick={() => run(getCurrentWindow().close())}
        title="Cerrar"
        aria-label="Cerrar"
        className={closeControl}
      >
        <X className="h-4 w-4" strokeWidth={1.5} />
      </button>
    </div>
  );
};
