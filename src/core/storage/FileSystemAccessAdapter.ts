import type { Storyline } from '../types/storylines';
import type { StorageAdapter, StoredFileRecord, VaultSnapshot } from './StorageAdapter';

interface DirectoryHandleLike {
  name: string;
  entries(): AsyncIterableIterator<[string, FileSystemHandleLike]>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandleLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
}

interface FileHandleLike {
  kind: 'file';
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
}

type FileSystemHandleLike =
  | (DirectoryHandleLike & { kind: 'directory' })
  | FileHandleLike;

// Historical name kept so vaults created before the Pencil rename keep working.
const STORYLINES_META_FILE = '.loomvault-storylines.json';

/**
 * Optional local-disk adapter using the browser File System Access API.
 * Reads and writes real `.md` files directly from a user-selected directory.
 */
export class FileSystemAccessAdapter implements StorageAdapter {
  readonly kind = 'filesystem-api' as const;
  readonly label: string;

  private rootHandle: DirectoryHandleLike;

  constructor(rootHandle: unknown) {
    this.rootHandle = rootHandle as DirectoryHandleLike;
    this.label = `Carpeta local (${this.rootHandle.name})`;
  }

  static isSupported(): boolean {
    return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  }

  static async pickDirectory(): Promise<FileSystemAccessAdapter> {
    const picker = (window as unknown as {
      showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<unknown>;
    }).showDirectoryPicker;
    const handle = await picker({ mode: 'readwrite' });
    return new FileSystemAccessAdapter(handle);
  }

  async init(): Promise<void> {
    // Handle is already granted by user gesture
  }

  async loadSnapshot(): Promise<VaultSnapshot> {
    const files: StoredFileRecord[] = [];
    const folders: string[] = [];
    let storylines: Storyline[] = [];

    const walk = async (dir: DirectoryHandleLike, prefix: string): Promise<void> => {
      for await (const [name, handle] of dir.entries()) {
        if (name.startsWith('.') && name !== STORYLINES_META_FILE) continue;
        const relPath = prefix ? `${prefix}/${name}` : name;

        if (handle.kind === 'directory') {
          folders.push(relPath);
          await walk(handle, relPath);
        } else if (handle.kind === 'file') {
          if (name === STORYLINES_META_FILE && prefix === '') {
            try {
              const f = await handle.getFile();
              storylines = JSON.parse(await f.text()) as Storyline[];
            } catch {
              storylines = [];
            }
          } else if (name.endsWith('.md')) {
            const f = await handle.getFile();
            files.push({
              path: relPath,
              rawContent: await f.text(),
              updatedAt: f.lastModified,
            });
          }
        }
      }
    };

    await walk(this.rootHandle, '');
    return { files, folders, storylines };
  }

  private async resolveParentDir(path: string, create = false): Promise<{
    dir: DirectoryHandleLike;
    fileName: string;
  }> {
    const parts = path.split('/').filter(Boolean);
    const fileName = parts.pop() ?? '';
    let current = this.rootHandle;
    for (const part of parts) {
      current = await current.getDirectoryHandle(part, { create });
    }
    return { dir: current, fileName };
  }

  async saveFile(path: string, rawContent: string): Promise<void> {
    const { dir, fileName } = await this.resolveParentDir(path, true);
    const fileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(rawContent);
    await writable.close();
  }

  async deleteFile(path: string): Promise<void> {
    const { dir, fileName } = await this.resolveParentDir(path, false);
    await dir.removeEntry(fileName);
  }

  async renameFile(oldPath: string, newPath: string): Promise<void> {
    const { dir, fileName } = await this.resolveParentDir(oldPath, false);
    const oldHandle = await dir.getFileHandle(fileName);
    const content = await (await oldHandle.getFile()).text();
    await this.saveFile(newPath, content);
    await this.deleteFile(oldPath);
  }

  async createFolder(folderPath: string): Promise<void> {
    const parts = folderPath.split('/').filter(Boolean);
    let current = this.rootHandle;
    for (const part of parts) {
      current = await current.getDirectoryHandle(part, { create: true });
    }
  }

  async renameFolder(oldPath: string, newPath: string): Promise<void> {
    const snapshot = await this.loadSnapshot();
    await this.createFolder(newPath);
    for (const file of snapshot.files) {
      if (file.path.startsWith(`${oldPath}/`)) {
        const nextPath = `${newPath}${file.path.slice(oldPath.length)}`;
        await this.saveFile(nextPath, file.rawContent);
      }
    }
    await this.deleteFolder(oldPath);
  }

  async deleteFolder(folderPath: string): Promise<void> {
    const { dir, fileName } = await this.resolveParentDir(folderPath, false);
    await dir.removeEntry(fileName, { recursive: true });
  }

  async saveStorylines(storylines: Storyline[]): Promise<void> {
    const fileHandle = await this.rootHandle.getFileHandle(STORYLINES_META_FILE, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(storylines, null, 2));
    await writable.close();
  }

  async resetToSeed(seed: VaultSnapshot): Promise<void> {
    const topLevel: string[] = [];
    for await (const [name] of this.rootHandle.entries()) {
      if (!name.startsWith('.') && name !== STORYLINES_META_FILE) {
        topLevel.push(name);
      }
    }
    for (const name of topLevel) {
      await this.rootHandle.removeEntry(name, { recursive: true });
    }

    for (const folder of seed.folders) {
      await this.createFolder(folder);
    }
    for (const file of seed.files) {
      await this.saveFile(file.path, file.rawContent);
    }
    await this.saveStorylines(seed.storylines);
  }
}
