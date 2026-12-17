import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from '../storage/native';

interface AttachmentPayload {
  mime: string;
  dataBase64: string;
}

const urlCache = new Map<string, Promise<string | null>>();

/** Collapse `.` and `..` inside a vault-relative path without leaving the root. */
export function normalizeVaultPath(input: string): string | null {
  const parts = input.replace(/\\/g, '/').split('/');
  const clean: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!clean.length) return null;
      clean.pop();
      continue;
    }
    clean.push(part);
  }
  return clean.length ? clean.join('/') : null;
}

/**
 * Resolve a Markdown image source relative to the note that contains it.
 * Leading `/` means vault root; otherwise standard Markdown relative paths.
 */
export function resolveVaultImageCandidates(notePath: string | undefined, rawSrc: string): string[] {
  const src = rawSrc.trim().replace(/^<|>$/g, '');
  if (!src) return [];
  if (/^(https?:|data:|blob:)/i.test(src)) return [];

  const candidates: string[] = [];
  if (src.startsWith('/')) {
    const rootPath = normalizeVaultPath(src.slice(1));
    if (rootPath) candidates.push(rootPath);
    return candidates;
  }

  const folder = notePath && notePath.includes('/') ? notePath.slice(0, notePath.lastIndexOf('/')) : '';
  const relative = normalizeVaultPath(folder ? `${folder}/${src}` : src);
  if (relative) candidates.push(relative);

  // Also accept vault-root paths written without a leading slash.
  if (!src.startsWith('./') && !src.startsWith('../')) {
    const rootPath = normalizeVaultPath(src);
    if (rootPath && rootPath !== relative) candidates.push(rootPath);
  }
  return candidates;
}

/** Build a Markdown image path relative to the folder of a note. */
export function relativeAttachmentPath(notePath: string | undefined, attachmentPath: string): string {
  const folder = notePath && notePath.includes('/') ? notePath.slice(0, notePath.lastIndexOf('/')) : '';
  if (!folder) return attachmentPath;
  const folderParts = folder.split('/').filter(Boolean);
  const targetParts = attachmentPath.split('/').filter(Boolean);
  let common = 0;
  while (
    common < folderParts.length &&
    common < targetParts.length &&
    folderParts[common] === targetParts[common]
  ) {
    common += 1;
  }
  const ups = Array(folderParts.length - common).fill('..');
  return [...ups, ...targetParts.slice(common)].join('/');
}

function base64ToObjectUrl(mime: string, dataBase64: string): string {
  const binary = atob(dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mime || 'application/octet-stream' }));
}

/**
 * Load a vault attachment on demand and return a blob: URL. Results are cached
 * per path so repeated images across preview/live view reuse one blob.
 */
export function loadVaultAttachmentUrl(
  notePath: string | undefined,
  rawSrc: string
): Promise<string | null> {
  const src = rawSrc.trim().replace(/^<|>$/g, '');
  if (/^(data:|blob:)/i.test(src)) return Promise.resolve(src);
  if (/^https?:/i.test(src)) return Promise.resolve(src);
  if (!isTauriRuntime()) return Promise.resolve(null);

  const candidates = resolveVaultImageCandidates(notePath, src);
  if (!candidates.length) return Promise.resolve(null);

  const loadCandidate = async (relativePath: string): Promise<string | null> => {
    const cached = urlCache.get(relativePath);
    if (cached) return cached;
    const promise = invoke<AttachmentPayload>('read_vault_attachment', { relativePath })
      .then((payload) => base64ToObjectUrl(payload.mime, payload.dataBase64))
      .catch(() => null);
    urlCache.set(relativePath, promise);
    const resolved = await promise;
    if (!resolved) urlCache.delete(relativePath);
    return resolved;
  };

  return (async () => {
    for (const candidate of candidates) {
      const url = await loadCandidate(candidate);
      if (url) return url;
    }
    return null;
  })();
}

export function invalidateAttachmentUrlCache(): void {
  urlCache.clear();
}
