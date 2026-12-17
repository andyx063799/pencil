import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { loadVaultAttachmentUrl } from '../../core/attachments/vaultImages';

interface VaultImageProps {
  src: string;
  alt: string;
  notePath?: string;
  compact?: boolean;
}

/** Renders `![alt](ruta)` using a local blob: URL loaded from the active vault. */
export const VaultImage: React.FC<VaultImageProps> = ({ src, alt, notePath, compact }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setFailed(false);
    void loadVaultAttachmentUrl(notePath, src).then((resolved) => {
      if (cancelled) return;
      if (resolved) setUrl(resolved);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [src, notePath]);

  if (failed) {
    return (
      <span
        title={src}
        className={`inline-flex items-center gap-1 rounded border border-dashed border-zinc-300 px-1.5 py-0.5 text-[0.85em] text-zinc-500 dark:border-zinc-700 dark:text-zinc-400 ${
          compact ? '' : 'my-1'
        }`}
      >
        <ImageOff className="h-3.5 w-3.5 shrink-0" />
        {alt || 'Imagen no disponible'}
      </span>
    );
  }

  if (!url) {
    return (
      <span
        className={`inline-flex h-16 min-w-24 animate-pulse items-center justify-center rounded-md border border-zinc-200 bg-zinc-100 text-[11px] text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 ${
          compact ? '' : 'my-2'
        }`}
      >
        Cargando imagen…
      </span>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      title={alt || undefined}
      className={`${
        compact ? 'inline-block max-h-40 align-middle' : 'my-2 block max-h-[520px]'
      } max-w-full rounded-md border border-zinc-200 object-contain dark:border-zinc-800`}
    />
  );
};
