import { DEFAULT_VAULT_SETTINGS, type VaultSettings } from '../types/settings';
import type { EditorViewMode, WorkspaceTab } from '../types/vault';
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from './native';

// Keys keep the historical "loomvault" prefix so installs that predate the
// rename to Pencil keep their settings.
const SETTINGS_KEY = 'loomvault_settings';
const THEME_KEY = 'loomvault_theme';
const VAULT_ROOT_KEY = 'loomvault_vault_root';
const SESSION_KEY = 'loomvault_session';
const STORE_FILE = 'loomvault.json';

export interface PersistedSession {
  tabs: WorkspaceTab[];
  activeTabId: string;
  splitTabId: string | null;
  editorMode: EditorViewMode;
  leftPanelMode: string;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
}

export interface PersistedState {
  settings: VaultSettings | null;
  darkMode: boolean | null;
  vaultRoot: string | null;
  session: PersistedSession | null;
}

type NativeStore = Awaited<ReturnType<typeof loadNativeStore>>;

let storePromise: Promise<NativeStore> | null = null;

async function loadNativeStore() {
  const { load } = await import('@tauri-apps/plugin-store');
  return load(STORE_FILE, { autoSave: true });
}

function getNativeStore(): Promise<NativeStore> {
  if (!storePromise) {
    storePromise = loadNativeStore();
  }
  return storePromise;
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function mergeSettings(saved: Partial<VaultSettings> | null): VaultSettings | null {
  if (!saved) return null;
  return {
    ...DEFAULT_VAULT_SETTINGS,
    ...saved,
    customShortcuts: {
      ...DEFAULT_VAULT_SETTINGS.customShortcuts,
      ...(saved.customShortcuts ?? {}),
    },
    keychainEntries: Array.isArray(saved.keychainEntries) ? saved.keychainEntries : [],
    bookmarks: Array.isArray(saved.bookmarks) ? saved.bookmarks : [],
  };
}

export async function loadPersistedState(): Promise<PersistedState> {
  if (isTauriRuntime()) {
    try {
      const store = await getNativeStore();
      const settings = await store.get<Partial<VaultSettings>>(SETTINGS_KEY);
      const theme = await store.get<string>(THEME_KEY);
      const vaultRoot = await store.get<string>(VAULT_ROOT_KEY);
      const session = await store.get<PersistedSession>(SESSION_KEY);
      return {
        settings: mergeSettings(settings ?? null),
        darkMode: theme ? theme === 'dark' : null,
        vaultRoot: vaultRoot ?? null,
        session: session ?? null,
      };
    } catch (error) {
      console.error('Pencil: no se pudieron leer los ajustes nativos', error);
    }
  }

  if (typeof window === 'undefined') {
    return { settings: null, darkMode: null, vaultRoot: null, session: null };
  }

  return {
    settings: mergeSettings(safeParse<Partial<VaultSettings>>(window.localStorage.getItem(SETTINGS_KEY))),
    darkMode: (() => {
      const saved = window.localStorage.getItem(THEME_KEY);
      return saved ? saved === 'dark' : null;
    })(),
    vaultRoot: window.localStorage.getItem(VAULT_ROOT_KEY),
    session: safeParse<PersistedSession>(window.localStorage.getItem(SESSION_KEY)),
  };
}

export async function persistSettings(settings: VaultSettings): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const store = await getNativeStore();
      await store.set(SETTINGS_KEY, settings);
      await store.save();
      return;
    } catch (error) {
      console.error('Pencil: no se pudieron guardar los ajustes nativos', error);
    }
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }
}

export async function persistDarkMode(darkMode: boolean): Promise<void> {
  const value = darkMode ? 'dark' : 'light';
  if (isTauriRuntime()) {
    try {
      const store = await getNativeStore();
      await store.set(THEME_KEY, value);
      await store.save();
      return;
    } catch (error) {
      console.error('Pencil: no se pudo guardar el tema nativo', error);
    }
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(THEME_KEY, value);
  }
}

export async function persistVaultRoot(vaultRoot: string | null): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const store = await getNativeStore();
      if (vaultRoot) await store.set(VAULT_ROOT_KEY, vaultRoot);
      else await store.delete(VAULT_ROOT_KEY);
      await store.save();
      return;
    } catch (error) {
      console.error('Pencil: no se pudo guardar la ruta de la bóveda', error);
    }
  }
  if (typeof window !== 'undefined') {
    if (vaultRoot) window.localStorage.setItem(VAULT_ROOT_KEY, vaultRoot);
    else window.localStorage.removeItem(VAULT_ROOT_KEY);
  }
}

export async function persistSession(session: PersistedSession | null): Promise<void> {
  if (isTauriRuntime()) {
    try {
      const store = await getNativeStore();
      if (session) await store.set(SESSION_KEY, session);
      else await store.delete(SESSION_KEY);
      await store.save();
      return;
    } catch (error) {
      console.error('Pencil: no se pudo guardar la sesión de trabajo', error);
    }
  }
  if (typeof window !== 'undefined') {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(SESSION_KEY);
  }
}

export async function storeSecret(account: string, secret: string): Promise<void> {
  await invoke('secret_set', { account, secret });
}

export async function readSecret(account: string): Promise<string> {
  return invoke<string>('secret_get', { account });
}

export async function deleteSecret(account: string): Promise<void> {
  await invoke('secret_delete', { account });
}
