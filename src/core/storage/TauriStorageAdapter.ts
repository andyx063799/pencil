import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { Storyline } from '../types/storylines';
import type { HistorySnapshot, TrashEntry } from '../types/settings';
import type {
  AttachmentData,
  FsChange,
  StorageAdapter,
  StoredFileRecord,
  VaultChanges,
  VaultSnapshot,
} from './StorageAdapter';

export interface TauriBridge {
  invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
  listen<T>(event: string, handler: (event: { payload: T }) => void): Promise<() => void>;
}

const defaultBridge: TauriBridge = {
  invoke: (command, args) => invoke(command, args),
  listen: (event, handler) => listen(event, handler as Parameters<typeof listen>[1]),
};

interface ActiveVaultResponse {
  root: string;
  created: boolean;
}

/**
 * Native desktop storage adapter. Rust owns the active vault path and rejects
 * any relative path that would escape it, so the renderer never writes outside
 * the folder selected by the user.
 */
export class TauriStorageAdapter implements StorageAdapter {
  readonly kind = 'tauri-fs' as const;
  label: string;

  private vaultRoot: string;
  private bridge: TauriBridge;
  private seed?: VaultSnapshot;
  private unlisten: (() => void) | null = null;

  constructor(vaultRoot: string, bridge: TauriBridge = defaultBridge, seed?: VaultSnapshot) {
    this.vaultRoot = vaultRoot;
    this.bridge = bridge;
    this.seed = seed;
    this.label = `Tauri · ${vaultRoot}`;
  }

  getRootPath(): string {
    return this.vaultRoot;
  }

  async init(): Promise<void> {
    const active = await this.bridge.invoke<ActiveVaultResponse>('set_active_vault', {
      vaultRoot: this.vaultRoot,
    });
    this.vaultRoot = active.root;
    this.label = `Tauri · ${active.root}`;

    if (active.created && this.seed) {
      await this.resetToSeed(this.seed);
    }
  }

  async loadSnapshot(): Promise<VaultSnapshot> {
    return this.bridge.invoke<VaultSnapshot>('load_vault_snapshot');
  }

  async loadChanges(paths: string[]): Promise<VaultChanges> {
    return this.bridge.invoke<VaultChanges>('load_vault_changes', { paths });
  }

  async readAttachment(path: string): Promise<AttachmentData> {
    return this.bridge.invoke<AttachmentData>('read_vault_attachment', {
      relativePath: path,
    });
  }

  async saveAttachment(fileName: string, dataBase64: string): Promise<string> {
    return this.bridge.invoke<string>('save_vault_attachment', {
      fileName,
      dataBase64,
    });
  }

  async saveFile(path: string, rawContent: string): Promise<void> {
    await this.bridge.invoke<number>('write_vault_file', {
      relativePath: path,
      content: rawContent,
    });
  }

  async deleteFile(path: string): Promise<void> {
    await this.bridge.invoke('delete_vault_file', { relativePath: path });
  }

  async renameFile(oldPath: string, newPath: string): Promise<void> {
    await this.bridge.invoke('rename_vault_entry', { oldPath, newPath });
  }

  async createFolder(folderPath: string): Promise<void> {
    await this.bridge.invoke('create_vault_folder', { relativePath: folderPath });
  }

  async renameFolder(oldPath: string, newPath: string): Promise<void> {
    await this.bridge.invoke('rename_vault_entry', { oldPath, newPath });
  }

  async deleteFolder(folderPath: string): Promise<void> {
    await this.bridge.invoke('delete_vault_folder', { relativePath: folderPath });
  }

  async saveStorylines(storylines: Storyline[]): Promise<void> {
    await this.bridge.invoke('save_storylines_index', { storylines });
  }

  async resetToSeed(seed: VaultSnapshot): Promise<void> {
    const files: StoredFileRecord[] = seed.files.map((file) => ({
      ...file,
      updatedAt: file.updatedAt || Date.now(),
    }));
    await this.bridge.invoke('replace_vault_contents', {
      files,
      folders: seed.folders,
      storylines: seed.storylines,
    });
  }

  async trashFile(path: string): Promise<TrashEntry> {
    return this.bridge.invoke<TrashEntry>('trash_vault_entry', { relativePath: path });
  }

  async trashFolder(path: string): Promise<TrashEntry> {
    return this.bridge.invoke<TrashEntry>('trash_vault_entry', { relativePath: path });
  }

  async listTrash(): Promise<TrashEntry[]> {
    return this.bridge.invoke<TrashEntry[]>('list_trash_entries');
  }

  async restoreTrash(id: string): Promise<void> {
    await this.bridge.invoke('restore_trash_entry', { id });
  }

  async emptyTrash(): Promise<void> {
    await this.bridge.invoke('empty_trash');
  }

  async saveHistorySnapshot(path: string, title: string, rawContent: string): Promise<HistorySnapshot> {
    return this.bridge.invoke<HistorySnapshot>('save_history_snapshot', {
      relativePath: path,
      title,
      content: rawContent,
    });
  }

  async listHistorySnapshots(): Promise<HistorySnapshot[]> {
    return this.bridge.invoke<HistorySnapshot[]>('list_history_snapshots');
  }

  async readHistorySnapshot(id: string): Promise<string> {
    return this.bridge.invoke<string>('read_history_snapshot', { id });
  }

  async deleteHistorySnapshot(id: string): Promise<void> {
    await this.bridge.invoke('delete_history_snapshot', { id });
  }

  async clearHistory(): Promise<void> {
    await this.bridge.invoke('clear_history');
  }

  async revealEntry(path: string): Promise<void> {
    await this.bridge.invoke('reveal_vault_entry', { relativePath: path });
  }

  async watch(onChange: (change: FsChange) => void): Promise<() => void> {
    this.dispose();
    const unlisten = await this.bridge.listen<FsChange>('vault:fs-changed', (event) => {
      const payload = event?.payload;
      if (payload && Array.isArray(payload.paths)) {
        onChange({ paths: payload.paths, structural: Boolean(payload.structural) });
      } else {
        // Older payloads did not carry paths: reload safely.
        onChange({ paths: [], structural: true });
      }
    });
    this.unlisten = unlisten;
    return () => {
      if (this.unlisten === unlisten) {
        this.unlisten = null;
      }
      unlisten();
    };
  }

  dispose(): void {
    if (this.unlisten) {
      this.unlisten();
      this.unlisten = null;
    }
  }
}
