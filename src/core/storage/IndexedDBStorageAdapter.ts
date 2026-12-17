import type { Storyline } from '../types/storylines';
import type { StorageAdapter, StoredFileRecord, VaultSnapshot } from './StorageAdapter';

const DB_NAME = 'loomvault_offline_db';
const DB_VERSION = 1;
const STORE_FILES = 'files';
const STORE_META = 'meta';

export class IndexedDBStorageAdapter implements StorageAdapter {
  readonly kind = 'indexeddb' as const;
  readonly label = 'IndexedDB (Navegador Offline)';

  private db: IDBDatabase | null = null;
  private memoryFallback: VaultSnapshot | null = null;
  private seedData: VaultSnapshot;

  constructor(seedData: VaultSnapshot) {
    this.seedData = seedData;
  }

  async init(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.memoryFallback = structuredClone(this.seedData);
      return;
    }

    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_FILES)) {
            db.createObjectStore(STORE_FILES, { keyPath: 'path' });
          }
          if (!db.objectStoreNames.contains(STORE_META)) {
            db.createObjectStore(STORE_META, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });

      const initialized = await this.getMeta<boolean>('initialized');
      if (!initialized) {
        await this.seedDatabase(this.seedData);
      }
    } catch {
      this.db = null;
      this.memoryFallback = structuredClone(this.seedData);
    }
  }

  private async seedDatabase(seed: VaultSnapshot): Promise<void> {
    if (!this.db) {
      this.memoryFallback = structuredClone(seed);
      return;
    }

    const tx = this.db.transaction([STORE_FILES, STORE_META], 'readwrite');
    const fileStore = tx.objectStore(STORE_FILES);
    const metaStore = tx.objectStore(STORE_META);

    fileStore.clear();
    for (const file of seed.files) {
      fileStore.put(file);
    }
    metaStore.put({ key: 'folders', value: seed.folders });
    metaStore.put({ key: 'storylines', value: seed.storylines });
    metaStore.put({ key: 'initialized', value: true });

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async getMeta<T>(key: string): Promise<T | undefined> {
    if (!this.db) return undefined;
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => resolve(req.result?.value as T | undefined);
      req.onerror = () => reject(req.error);
    });
  }

  private async putMeta<T>(key: string, value: T): Promise<void> {
    if (!this.db) return;
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadSnapshot(): Promise<VaultSnapshot> {
    if (!this.db) {
      return structuredClone(this.memoryFallback ?? this.seedData);
    }

    const files = await new Promise<StoredFileRecord[]>((resolve, reject) => {
      const tx = this.db!.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).getAll();
      req.onsuccess = () => resolve((req.result as StoredFileRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    const folders = (await this.getMeta<string[]>('folders')) ?? [];
    const storylines = (await this.getMeta<Storyline[]>('storylines')) ?? [];

    return { files, folders, storylines };
  }

  async saveFile(path: string, rawContent: string): Promise<void> {
    const record: StoredFileRecord = {
      path,
      rawContent,
      updatedAt: Date.now(),
    };

    if (!this.db) {
      if (!this.memoryFallback) this.memoryFallback = structuredClone(this.seedData);
      const idx = this.memoryFallback.files.findIndex((f) => f.path === path);
      if (idx >= 0) this.memoryFallback.files[idx] = record;
      else this.memoryFallback.files.push(record);
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const tx = this.db!.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async deleteFile(path: string): Promise<void> {
    if (!this.db) {
      if (this.memoryFallback) {
        this.memoryFallback.files = this.memoryFallback.files.filter((f) => f.path !== path);
      }
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const tx = this.db!.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).delete(path);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async renameFile(oldPath: string, newPath: string): Promise<void> {
    const snapshot = await this.loadSnapshot();
    const existing = snapshot.files.find((f) => f.path === oldPath);
    if (!existing) return;
    await this.saveFile(newPath, existing.rawContent);
    await this.deleteFile(oldPath);
  }

  async createFolder(folderPath: string): Promise<void> {
    if (!this.db) {
      if (this.memoryFallback && !this.memoryFallback.folders.includes(folderPath)) {
        this.memoryFallback.folders.push(folderPath);
      }
      return;
    }
    const folders = (await this.getMeta<string[]>('folders')) ?? [];
    if (!folders.includes(folderPath)) {
      await this.putMeta('folders', [...folders, folderPath]);
    }
  }

  async renameFolder(oldPath: string, newPath: string): Promise<void> {
    const snapshot = await this.loadSnapshot();
    const nextFolders = snapshot.folders.map((f) => {
      if (f === oldPath) return newPath;
      if (f.startsWith(`${oldPath}/`)) return `${newPath}${f.slice(oldPath.length)}`;
      return f;
    });

    for (const file of snapshot.files) {
      if (file.path.startsWith(`${oldPath}/`)) {
        const nextFilePath = `${newPath}${file.path.slice(oldPath.length)}`;
        await this.saveFile(nextFilePath, file.rawContent);
        await this.deleteFile(file.path);
      }
    }

    if (!this.db) {
      if (this.memoryFallback) this.memoryFallback.folders = nextFolders;
      return;
    }
    await this.putMeta('folders', nextFolders);
  }

  async deleteFolder(folderPath: string): Promise<void> {
    const snapshot = await this.loadSnapshot();
    const nextFolders = snapshot.folders.filter(
      (f) => f !== folderPath && !f.startsWith(`${folderPath}/`)
    );
    for (const file of snapshot.files) {
      if (file.path.startsWith(`${folderPath}/`)) {
        await this.deleteFile(file.path);
      }
    }
    if (!this.db) {
      if (this.memoryFallback) this.memoryFallback.folders = nextFolders;
      return;
    }
    await this.putMeta('folders', nextFolders);
  }

  async saveStorylines(storylines: Storyline[]): Promise<void> {
    if (!this.db) {
      if (this.memoryFallback) this.memoryFallback.storylines = storylines;
      return;
    }
    await this.putMeta('storylines', storylines);
  }

  async resetToSeed(seed: VaultSnapshot): Promise<void> {
    await this.seedDatabase(seed);
  }
}
