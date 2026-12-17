import type { Storyline } from '../types/storylines';
import type { HistorySnapshot, TrashEntry } from '../types/settings';

export interface StoredFileRecord {
  path: string;
  rawContent: string;
  updatedAt: number;
}

export interface VaultSnapshot {
  files: StoredFileRecord[];
  folders: string[];
  storylines: Storyline[];
}

export interface FsChange {
  /** Vault-relative Markdown files touched by the filesystem event. */
  paths: string[];
  /** Fall back to a complete snapshot when the change is structural. */
  structural: boolean;
}

export interface VaultChanges {
  files: StoredFileRecord[];
  removed: string[];
  storylines?: Storyline[] | null;
}

export interface AttachmentData {
  mime: string;
  dataBase64: string;
}

export type StorageBackendKind = 'indexeddb' | 'filesystem-api' | 'tauri-fs';

/**
 * Abstract persistence boundary separating React UI from filesystem/DB details.
 * The desktop build uses TauriStorageAdapter; the browser build keeps
 * IndexedDB and File System Access as development fallbacks.
 */
export interface StorageAdapter {
  readonly kind: StorageBackendKind;
  readonly label: string;

  init(): Promise<void>;
  loadSnapshot(): Promise<VaultSnapshot>;
  saveFile(path: string, rawContent: string): Promise<void>;
  deleteFile(path: string): Promise<void>;
  renameFile(oldPath: string, newPath: string): Promise<void>;

  createFolder(folderPath: string): Promise<void>;
  renameFolder(oldPath: string, newPath: string): Promise<void>;
  deleteFolder(folderPath: string): Promise<void>;

  saveStorylines(storylines: Storyline[]): Promise<void>;

  /** Rebuild the vault from a known snapshot (demo reset / full import). */
  resetToSeed?(seed: VaultSnapshot): Promise<void>;

  /** Subscribe to external filesystem changes. Returns an unsubscribe function. */
  watch?(onChange: (change: FsChange) => void): Promise<() => void>;

  /** Read only the changed notes reported by the watcher. */
  loadChanges?(paths: string[]): Promise<VaultChanges>;

  /** Read/write binary vault attachments (images) as base64. */
  readAttachment?(path: string): Promise<AttachmentData>;
  saveAttachment?(fileName: string, dataBase64: string): Promise<string>;

  /** Absolute root path for native adapters, if available. */
  getRootPath?(): string | null;

  /** Move a file or folder to the native trash instead of deleting it. */
  trashFile?(path: string): Promise<TrashEntry>;
  trashFolder?(path: string): Promise<TrashEntry>;
  listTrash?(): Promise<TrashEntry[]>;
  restoreTrash?(id: string): Promise<void>;
  emptyTrash?(): Promise<void>;

  /** Persistent, disk-backed note history (desktop only). */
  saveHistorySnapshot?(path: string, title: string, rawContent: string): Promise<HistorySnapshot>;
  listHistorySnapshots?(): Promise<HistorySnapshot[]>;
  readHistorySnapshot?(id: string): Promise<string>;
  deleteHistorySnapshot?(id: string): Promise<void>;
  clearHistory?(): Promise<void>;

  /** Open the system file manager at a vault-relative entry. */
  revealEntry?(path: string): Promise<void>;

  /** Release native listeners before switching adapters. */
  dispose?(): void;
}
