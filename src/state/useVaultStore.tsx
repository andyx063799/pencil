import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { EventBus } from '../core/events/EventBus';
import {
  deriveStoryData,
  getFileNameWithoutExt,
  getParentFolder,
  parseNoteRecord,
  createNoteResolver,
  resolveNoteByTarget,
} from '../core/graph/VaultIndexer';
import { serializeMarkdownWithFrontmatter } from '../core/markdown/frontmatter';
import { toggleTaskInBody } from '../core/markdown/tasks';
import { invalidateAttachmentUrlCache } from '../core/attachments/vaultImages';
import { buildUiFontStack, clampUiFontSize } from '../core/fonts';
import { PERF_MARKS, perfMark, perfMeasure } from '../core/perf/marks';
import { createBuiltInPlugins, PluginRegistry } from '../core/plugins/PluginRegistry';
import { getNoteTemplate, type NoteTemplateId } from '../core/templates/noteTemplates';
import { FileSystemAccessAdapter } from '../core/storage/FileSystemAccessAdapter';
import { IndexedDBStorageAdapter } from '../core/storage/IndexedDBStorageAdapter';
import {
  getDefaultVaultRoot,
  isTauriRuntime,
  pickBackupInBrowser,
  pickBackupToOpen,
  pickBackupToSave,
  pickVaultFolder,
  readBackupFile,
  writeBackupFile,
} from '../core/storage/native';
import {
  deleteSecret,
  loadPersistedState,
  persistDarkMode,
  persistSession,
  persistSettings,
  persistVaultRoot,
  readSecret,
  storeSecret,
  type PersistedSession,
} from '../core/storage/SettingsStore';
import type {
  FsChange,
  StorageAdapter,
  VaultChanges,
  VaultSnapshot,
} from '../core/storage/StorageAdapter';
import { TauriStorageAdapter } from '../core/storage/TauriStorageAdapter';
import type { AppEventMap, CommandDefinition } from '../core/types/plugin';
import type { SceneItem, StoryBibleEntry, Storyline } from '../core/types/storylines';
import { getVaultTheme, type VaultThemeId } from '../core/themes/themes';
import type {
  BookmarkEntry,
  HistorySnapshot,
  SettingsSectionId,
  TrashEntry,
  VaultSettings,
} from '../core/types/settings';
import { DEFAULT_VAULT_SETTINGS } from '../core/types/settings';
import type {
  EditorViewMode,
  NoteFile,
  NoteFrontmatter,
  NoteKind,
  WorkspaceTab,
  WorkspaceTabType,
} from '../core/types/vault';

/**
 * The demo vault is only needed on first run, in the browser fallback or when
 * the user asks to restore it. Loading it on demand keeps ~20 kB of seed text
 * out of the initial desktop bundle.
 */
const EMPTY_VAULT: VaultSnapshot = { files: [], folders: [], storylines: [] };
let seedVaultPromise: Promise<VaultSnapshot> | null = null;
function loadSeedVault(): Promise<VaultSnapshot> {
  if (!seedVaultPromise) {
    seedVaultPromise = import('../data/seedVault').then((module) => module.SEED_VAULT);
  }
  return seedVaultPromise;
}

export type LeftPanelMode = 'explorer' | 'search' | 'tags' | 'tasks' | 'plugins';

export interface EditorFocusRequest {
  path: string;
  line: number;
  nonce: number;
}

interface KeychainDraft {
  name: string;
  scope: string;
  secret: string;
}

interface VaultContextValue {
  ready: boolean;
  adapterLabel: string;
  adapterKind: string;
  vaultRoot: string | null;
  isDesktop: boolean;
  needsVaultSetup: boolean;
  defaultVaultRoot: string | null;
  finishFirstRun: (useDefaultFolder: boolean) => Promise<void>;
  chooseVaultFolder: () => Promise<void>;
  notes: NoteFile[];
  folders: string[];
  storylines: Storyline[];
  scenes: SceneItem[];
  storyBible: StoryBibleEntry[];

  tabs: WorkspaceTab[];
  activeTabId: string;
  splitTabId: string | null;
  editorMode: EditorViewMode;
  setEditorMode: (mode: EditorViewMode) => void;
  toggleSplitView: () => void;

  leftPanelMode: LeftPanelMode;
  setLeftPanelMode: (mode: LeftPanelMode) => void;
  leftSidebarOpen: boolean;
  setLeftSidebarOpen: (open: boolean) => void;
  rightSidebarOpen: boolean;
  setRightSidebarOpen: (open: boolean) => void;

  focusMode: boolean;
  toggleFocusMode: () => void;
  sessionWords: number;
  editorFocusRequest: EditorFocusRequest | null;
  requestEditorFocus: (path: string, line: number) => void;

  darkMode: boolean;
  toggleDarkMode: () => void;

  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  commandPaletteMode: 'all' | 'notes';
  openQuickSwitcher: () => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  settingsSection: SettingsSectionId;
  setSettingsSection: (section: SettingsSectionId) => void;
  settings: VaultSettings;
  updateSettings: (patch: Partial<VaultSettings>) => void;
  applyTheme: (themeId: VaultThemeId) => void;
  resetSettings: () => void;
  historySnapshots: HistorySnapshot[];
  refreshHistory: () => Promise<void>;
  restoreHistorySnapshot: (snapshotId: string) => Promise<void>;
  saveHistorySnapshotNow: (path: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  createDailyNote: () => Promise<void>;
  commands: CommandDefinition[];
  pluginRegistry: PluginRegistry;
  notice: string | null;
  noticeAction: { label: string; run: () => void } | null;
  showNotice: (message: string, action?: { label: string; run: () => void }) => void;
  clearNotice: () => void;

  keychainAvailable: boolean;
  addKeychainEntry: (draft: KeychainDraft) => Promise<void>;
  deleteKeychainEntry: (id: string) => Promise<void>;
  copyKeychainSecret: (id: string) => Promise<void>;

  activeNote: NoteFile | undefined;
  splitNote: NoteFile | undefined;

  openTab: (payload: WorkspaceTabType, options?: { inSplit?: boolean }) => void;
  openNoteByTarget: (target: string, options?: { inSplit?: boolean }) => void;
  closeTab: (tabId: string) => void;
  closeOtherTabs: (tabId: string) => void;
  reorderTabs: (fromId: string, toId: string) => void;
  togglePinTab: (tabId: string) => void;
  setActiveTabId: (tabId: string) => void;
  setSplitTabId: (tabId: string | null) => void;

  canGoBack: boolean;
  canGoForward: boolean;
  goBack: () => void;
  goForward: () => void;

  bookmarks: BookmarkEntry[];
  isBookmarked: (path: string) => boolean;
  toggleBookmark: (path: string, kind?: 'note' | 'folder') => void;

  toggleTaskAtLine: (path: string, line: number) => Promise<void>;
  openRandomNote: () => void;

  updateNoteContent: (path: string, rawContent: string) => Promise<void>;
  /** Keep the live body of a note in the draft buffer and schedule a save. */
  stageDraft: (path: string, body: string) => void;
  /** Persist any pending draft for a note immediately (no-op if none). */
  flushDraft: (path: string) => Promise<void>;
  /** Persist every pending draft (called before rename/delete/close). */
  flushAllDrafts: () => Promise<void>;
  updateNoteFrontmatter: (path: string, patch: Partial<NoteFrontmatter>) => Promise<void>;
  createNote: (options: {
    folder?: string;
    name: string;
    kind?: NoteKind;
    storylines?: string[];
    act?: string;
    body?: string;
  }) => Promise<string>;
  createNoteFromTemplate: (templateId: NoteTemplateId) => Promise<string | null>;
  /** Save a pasted/dropped image into vault/adjuntos and return its relative path. */
  saveImageAttachment: (file: File) => Promise<string | null>;
  renameNote: (oldPath: string, newNameOrPath: string) => Promise<void>;
  moveNoteToFolder: (path: string, targetFolder: string) => Promise<void>;
  deleteNote: (path: string) => Promise<void>;
  duplicateNote: (path: string) => Promise<void>;

  createFolder: (folderPath: string) => Promise<void>;
  renameFolder: (oldPath: string, newPath: string) => Promise<void>;
  deleteFolder: (folderPath: string) => Promise<void>;

  trashEntries: TrashEntry[];
  refreshTrash: () => Promise<void>;
  restoreTrashEntry: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  revealEntry: (path: string) => Promise<void>;

  convertUnlinkedMention: (sourcePath: string, targetTitle: string, lineNum: number, matchedText: string) => Promise<void>;

  upsertStoryline: (storyline: Storyline) => Promise<void>;
  deleteStoryline: (id: string) => Promise<void>;
  reorderScene: (scenePath: string, direction: 'up' | 'down') => Promise<void>;

  connectLocalFolderVault: () => Promise<void>;
  resetDemoVault: () => Promise<void>;
  exportVaultJson: () => Promise<void>;
  importVaultJson: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

function makeTabId(payload: WorkspaceTabType): string {
  if (payload.type === 'note') return `note:${payload.path}`;
  return payload.type;
}

function makeTabTitle(payload: WorkspaceTabType): string {
  switch (payload.type) {
    case 'note':
      return getFileNameWithoutExt(payload.path);
    case 'graph':
      return 'Grafo de Conocimiento';
    case 'storylines':
      return 'Estudio Storylines';
  }
}

function maskSecret(secret: string): string {
  if (secret.length > 6) {
    return `${secret.slice(0, 2)}••••${secret.slice(-2)}`;
  }
  return '••••';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Rewrite wiki links that point at a renamed note, preserving any heading or
 * alias suffix: `[[Old#Heading|label]]` becomes `[[New#Heading|label]]`.
 */
function replaceWikiLinkTargets(
  body: string,
  oldName: string,
  oldPathWithoutExt: string,
  newTarget: string
): string {
  const targets = [oldName, oldPathWithoutExt].filter(
    (target, index, list) => target && list.indexOf(target) === index
  );
  if (!targets.length) return body;

  const pattern = new RegExp(
    `\\[\\[(${targets.map(escapeRegExp).join('|')})(#[^\\]|]*)?(\\|[^\\]]*)?\\]\\]`,
    'gi'
  );
  return body.replace(
    pattern,
    (_match, _target, heading = '', alias = '') => `[[${newTarget}${heading}${alias}]]`
  );
}

function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const parts = shortcut
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  const key = parts.pop();
  if (!key || key === 'sin asignar') return false;

  const needsCtrl = parts.some((part) => part === 'ctrl' || part === 'cmd' || part === 'mod');
  const needsShift = parts.includes('shift');
  const needsAlt = parts.includes('alt');

  // Avoid hijacking plain typing when a user configures a modifier-less key.
  if (!needsCtrl && !needsAlt) return false;

  return (
    needsCtrl === (event.ctrlKey || event.metaKey) &&
    needsShift === event.shiftKey &&
    needsAlt === event.altKey &&
    event.key.toLowerCase() === key
  );
}

function formatDailyNoteDate(date: Date, pattern: string): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return (pattern.trim() || 'YYYY-MM-DD')
    .replace(/YYYY/g, year)
    .replace(/MM/g, month)
    .replace(/DD/g, day);
}

function newKeychainId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `key-${crypto.randomUUID()}`;
  }
  return `key-${Date.now().toString(36)}`;
}

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [notes, setNotes] = useState<NoteFile[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [storylines, setStorylines] = useState<Storyline[]>([]);
  const [adapterInfo, setAdapterInfo] = useState({ kind: 'indexeddb', label: 'IndexedDB (Navegador Offline)' });
  const [vaultRoot, setVaultRoot] = useState<string | null>(null);
  const [isDesktop] = useState(() => isTauriRuntime());
  const [needsVaultSetup, setNeedsVaultSetup] = useState(false);
  const [defaultVaultRoot, setDefaultVaultRoot] = useState<string | null>(null);

  const [tabs, setTabs] = useState<WorkspaceTab[]>([
    {
      id: 'note:00-Arquitectura/Bienvenida y Flujo de Trabajo.md',
      title: 'Bienvenida y Flujo de Trabajo',
      payload: { type: 'note', path: '00-Arquitectura/Bienvenida y Flujo de Trabajo.md' },
    },
    {
      id: 'storylines',
      title: 'Estudio Storylines',
      payload: { type: 'storylines' },
    },
  ]);
  const [activeTabId, setActiveTabIdState] = useState('note:00-Arquitectura/Bienvenida y Flujo de Trabajo.md');
  const [splitTabId, setSplitTabIdState] = useState<string | null>(null);

  const [leftPanelMode, setLeftPanelMode] = useState<LeftPanelMode>('explorer');
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('loomvault_theme');
    return saved ? saved === 'dark' : true;
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('about');
  const [settings, setSettings] = useState<VaultSettings>(DEFAULT_VAULT_SETTINGS);
  const [editorMode, setEditorMode] = useState<EditorViewMode>('live');

  const [focusMode, setFocusMode] = useState(false);
  const [sessionWords, setSessionWords] = useState(0);
  const [historySnapshots, setHistorySnapshots] = useState<HistorySnapshot[]>([]);
  const [trashEntries, setTrashEntries] = useState<TrashEntry[]>([]);
  const [editorFocusRequest, setEditorFocusRequest] = useState<EditorFocusRequest | null>(null);

  const [commandPaletteOpen, setCommandPaletteOpenState] = useState(false);
  const [commandPaletteMode, setCommandPaletteMode] = useState<'all' | 'notes'>('all');
  const [notice, setNoticeMessage] = useState<string | null>(null);
  const [noticeAction, setNoticeAction] = useState<{ label: string; run: () => void } | null>(null);
  const [commands, setCommands] = useState<CommandDefinition[]>([]);

  const adapterRef = useRef<StorageAdapter>(new IndexedDBStorageAdapter(EMPTY_VAULT));
  const watchUnsubRef = useRef<(() => void) | null>(null);
  const settingsHydratedRef = useRef(false);
  const bootstrapStartedRef = useRef(false);
  const eventBusRef = useRef<EventBus<AppEventMap>>(new EventBus<AppEventMap>());
  const registryRef = useRef<PluginRegistry>(new PluginRegistry(eventBusRef.current));

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;
  const splitTabIdRef = useRef(splitTabId);
  splitTabIdRef.current = splitTabId;
  const navHistoryRef = useRef<string[]>([]);
  const navIndexRef = useRef(-1);
  const navSuppressRef = useRef(false);
  const [navFlags, setNavFlags] = useState({ canGoBack: false, canGoForward: false });
  const pendingSessionRef = useRef<PersistedSession | null>(null);
  const sessionHydratedRef = useRef(false);
  const lastHistoryAtRef = useRef<Map<string, number>>(new Map());
  const sessionBaselinesRef = useRef<Map<string, number>>(new Map());
  const focusNonceRef = useRef(0);
  const updateNoteContentRef = useRef<(path: string, rawContent: string) => Promise<void>>(async () => {});
  const openTabRef = useRef<(payload: WorkspaceTabType, options?: { inSplit?: boolean }) => void>(() => {});

  // Pending bodies keyed by note path. The timer belongs to the store (not the
  // editor) so switching tabs, renaming, deleting or closing the window can
  // flush the latest keystrokes instead of dropping them.
  const draftsRef = useRef<Map<string, { body: string; timer: number | null }>>(new Map());
  // Serializes writes per note so an older autosave can never land after a
  // newer one (or recreate a file that was just renamed or deleted).
  const writeChainsRef = useRef<Map<string, Promise<void>>>(new Map());
  const flushDraftRef = useRef<(path: string) => Promise<void>>(async () => {});
  const flushAllDraftsRef = useRef<() => Promise<void>>(async () => {});

  const lastDarkThemeRef = useRef<VaultThemeId>('default-dark');

  const setActiveTabId = useCallback((tabId: string) => {
    setActiveTabIdState(tabId);
  }, []);

  const setSplitTabId = useCallback((tabId: string | null) => {
    setSplitTabIdState(tabId);
  }, []);

  const showNotice = useCallback(
    (message: string, action?: { label: string; run: () => void }) => {
      setNoticeMessage(message);
      setNoticeAction(action ?? null);
    },
    []
  );

  const clearNotice = useCallback(() => {
    setNoticeMessage(null);
    setNoticeAction(null);
  }, []);

  const toggleFocusMode = useCallback(() => {
    setFocusMode((value) => !value);
  }, []);

  const requestEditorFocus = useCallback((path: string, line: number) => {
    focusNonceRef.current += 1;
    setEditorFocusRequest({ path, line, nonce: focusNonceRef.current });
  }, []);

  const persistHistory = useCallback(
    async (path: string, title: string, rawContent: string) => {
      const adapter = adapterRef.current;
      if (!adapter.saveHistorySnapshot) return;
      try {
        const entry = await adapter.saveHistorySnapshot(path, title, rawContent);
        setHistorySnapshots((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)]);
      } catch (error) {
        console.error('Pencil: no se pudo guardar la instantánea del historial', error);
        lastHistoryAtRef.current.delete(path);
      }
    },
    []
  );

  // Flush before any destructive or path-changing operation so a pending
  // autosave cannot write to the old path afterwards.
  const flushPathBeforeChange = useCallback(async (path: string) => {
    await flushDraftRef.current(path);
    const pending = writeChainsRef.current.get(path);
    if (pending) await pending.catch(() => {});
  }, []);

  const refreshHistory = useCallback(async () => {
    const adapter = adapterRef.current;
    if (!adapter.listHistorySnapshots) {
      setHistorySnapshots([]);
      return;
    }
    try {
      setHistorySnapshots(await adapter.listHistorySnapshots());
    } catch (error) {
      console.error('Pencil: no se pudo leer el historial de notas', error);
    }
  }, []);

  const saveHistorySnapshotNow = useCallback(
    async (path: string) => {
      await flushDraftRef.current(path);
      const note = notesRef.current.find((item) => item.path === path);
      if (!note) return;
      lastHistoryAtRef.current.set(path, Date.now());
      await persistHistory(note.path, note.name, note.rawContent);
      showNotice(`Instantánea de "${note.name}" guardada en el historial.`);
    },
    [persistHistory, showNotice]
  );

  const restoreHistorySnapshot = useCallback(
    async (snapshotId: string) => {
      const adapter = adapterRef.current;
      if (!adapter.readHistorySnapshot) return;
      const snapshot = historySnapshots.find((item) => item.id === snapshotId);
      try {
        const rawContent = await adapter.readHistorySnapshot(snapshotId);
        if (!snapshot) return;
        await flushDraftRef.current(snapshot.path);
        await updateNoteContentRef.current(snapshot.path, rawContent);
        openTabRef.current({ type: 'note', path: snapshot.path });
        showNotice(`Instantánea restaurada para "${snapshot.title}".`);
      } catch (error) {
        console.error('Pencil: no se pudo restaurar la instantánea', error);
        showNotice('No se pudo restaurar la instantánea.');
      }
    },
    [historySnapshots, showNotice]
  );

  const clearHistory = useCallback(async () => {
    const adapter = adapterRef.current;
    if (!adapter.clearHistory) {
      setHistorySnapshots([]);
      return;
    }
    try {
      await adapter.clearHistory();
      lastHistoryAtRef.current.clear();
      setHistorySnapshots([]);
      showNotice('Historial de notas vaciado.');
    } catch (error) {
      console.error('Pencil: no se pudo vaciar el historial', error);
    }
  }, [showNotice]);

  useEffect(() => {
    const theme = getVaultTheme(settings.themeId);
    if (theme.isDark) {
      lastDarkThemeRef.current = theme.id;
    }
    const isDark = theme.isDark;
    if (isDark !== darkMode) {
      setDarkMode(isDark);
    }

    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');

    root.setAttribute('data-vault-theme', theme.id);
    root.style.setProperty('--t-canvas', theme.swatches.canvas);
    root.style.setProperty('--t-sidebar', theme.swatches.sidebar);
    root.style.setProperty('--t-elevated', theme.swatches.elevated);
    root.style.setProperty('--t-border', theme.swatches.border);
    root.style.setProperty('--t-text', theme.swatches.text);
    root.style.setProperty('--t-muted', theme.swatches.muted);
    root.style.setProperty('--t-accent', settings.accentColor || theme.swatches.accent);
    root.style.setProperty('--t-accent-ink', theme.accentInk);
    root.style.setProperty('--vault-accent', settings.accentColor || theme.accentColor);
  }, [settings, darkMode]);

  // The interface font and size are independent from the writing area: the
  // editor keeps its own px-based size so changing chrome text never resizes
  // the manuscript.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.uiFontFamily.trim()) {
      root.style.setProperty('--font-sans', buildUiFontStack(settings.uiFontFamily));
    } else {
      root.style.removeProperty('--font-sans');
    }
    // Only text scales, not the layout: the scale is applied to the font-size
    // tokens in index.css instead of the root font-size, so padding, heights
    // and icons keep their proportions.
    root.style.setProperty(
      '--ui-font-scale',
      String(clampUiFontSize(settings.uiFontSize) / 16)
    );
  }, [settings.uiFontFamily, settings.uiFontSize]);

  useEffect(() => {
    if (!settingsHydratedRef.current) return;
    void persistSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (!settingsHydratedRef.current) return;
    void persistDarkMode(darkMode);
  }, [darkMode]);

  const updateSettings = useCallback((patch: Partial<VaultSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const setCommandPaletteOpen = useCallback((open: boolean) => {
    setCommandPaletteOpenState(open);
    if (!open) setCommandPaletteMode('all');
  }, []);

  const openQuickSwitcher = useCallback(() => {
    setCommandPaletteMode('notes');
    setCommandPaletteOpenState(true);
  }, []);

  const isBookmarked = useCallback(
    (path: string) => settings.bookmarks.some((entry) => entry.path === path),
    [settings.bookmarks]
  );

  const toggleBookmark = useCallback(
    (path: string, kind: 'note' | 'folder' = 'note') => {
      const exists = settings.bookmarks.some((entry) => entry.path === path);
      const bookmarks = exists
        ? settings.bookmarks.filter((entry) => entry.path !== path)
        : [...settings.bookmarks, { path, kind, addedAt: Date.now() }];
      updateSettings({ bookmarks });
      const label = path.split('/').filter(Boolean).pop() ?? path;
      showNotice(exists ? `«${label}» ya no está en marcadores.` : `«${label}» se añadió a marcadores.`);
    },
    [settings.bookmarks, updateSettings, showNotice]
  );

  const refreshNavFlags = useCallback(() => {
    const list = navHistoryRef.current;
    const index = navIndexRef.current;
    const openIds = new Set(tabsRef.current.map((tab) => tab.id));

    let canGoBack = false;
    for (let i = index - 1; i >= 0; i -= 1) {
      if (openIds.has(list[i])) {
        canGoBack = true;
        break;
      }
    }

    let canGoForward = false;
    for (let i = index + 1; i < list.length; i += 1) {
      if (openIds.has(list[i])) {
        canGoForward = true;
        break;
      }
    }

    setNavFlags((prev) =>
      prev.canGoBack === canGoBack && prev.canGoForward === canGoForward
        ? prev
        : { canGoBack, canGoForward }
    );
  }, []);

  useEffect(() => {
    if (!activeTabId) return;
    if (navSuppressRef.current) {
      navSuppressRef.current = false;
      return;
    }
    const list = navHistoryRef.current;
    if (list[navIndexRef.current] === activeTabId) return;
    const next = list.slice(0, navIndexRef.current + 1);
    next.push(activeTabId);
    navHistoryRef.current = next.slice(-80);
    navIndexRef.current = navHistoryRef.current.length - 1;
    refreshNavFlags();
  }, [activeTabId, refreshNavFlags]);

  useEffect(() => {
    refreshNavFlags();
  }, [tabs, refreshNavFlags]);

  const goBack = useCallback(() => {
    const list = navHistoryRef.current;
    const openIds = new Set(tabsRef.current.map((tab) => tab.id));
    for (let i = navIndexRef.current - 1; i >= 0; i -= 1) {
      if (!openIds.has(list[i])) continue;
      navIndexRef.current = i;
      if (list[i] === activeTabIdRef.current) {
        refreshNavFlags();
        return;
      }
      navSuppressRef.current = true;
      setActiveTabIdState(list[i]);
      refreshNavFlags();
      return;
    }
  }, [refreshNavFlags]);

  const goForward = useCallback(() => {
    const list = navHistoryRef.current;
    const openIds = new Set(tabsRef.current.map((tab) => tab.id));
    for (let i = navIndexRef.current + 1; i < list.length; i += 1) {
      if (!openIds.has(list[i])) continue;
      navIndexRef.current = i;
      if (list[i] === activeTabIdRef.current) {
        refreshNavFlags();
        return;
      }
      navSuppressRef.current = true;
      setActiveTabIdState(list[i]);
      refreshNavFlags();
      return;
    }
  }, [refreshNavFlags]);

  const applyTheme = useCallback((themeId: VaultThemeId) => {
    const theme = getVaultTheme(themeId);
    setDarkMode(theme.isDark);
    setSettings((prev) => ({
      ...prev,
      themeId: theme.id,
      accentColor: theme.accentColor,
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings((prev) => ({
      ...DEFAULT_VAULT_SETTINGS,
      // User data that merely lives in the settings file survives a reset.
      keychainEntries: prev.keychainEntries,
      bookmarks: prev.bookmarks,
    }));
    setDarkMode(true);
    setEditorMode(DEFAULT_VAULT_SETTINGS.defaultViewMode);
    showNotice('Preferencias restablecidas a valores por defecto.');
  }, []);

  const applySnapshot = useCallback((snapshot: VaultSnapshot) => {
    const parsedNotes = snapshot.files
      .map(parseNoteRecord)
      .sort((a, b) => a.path.localeCompare(b.path));

    const folderSet = new Set(snapshot.folders);
    for (const note of parsedNotes) {
      let current = note.folder;
      while (current) {
        folderSet.add(current);
        current = getParentFolder(current);
      }
    }

    const notePaths = new Set(parsedNotes.map((note) => note.path));
    const currentTabs = tabsRef.current;
    const nextTabs = currentTabs.filter(
      (tab) => tab.payload.type !== 'note' || notePaths.has(tab.payload.path)
    );
    const safeTabs: WorkspaceTab[] = nextTabs.length
      ? nextTabs
      : [{ id: 'storylines', title: 'Estudio Storylines', payload: { type: 'storylines' } }];

    if (safeTabs.length !== currentTabs.length) {
      setTabs(safeTabs);
    }
    if (!safeTabs.some((tab) => tab.id === activeTabIdRef.current)) {
      setActiveTabIdState(safeTabs[0].id);
    }
    if (splitTabIdRef.current && !safeTabs.some((tab) => tab.id === splitTabIdRef.current)) {
      setSplitTabIdState(null);
    }

    setNotes(parsedNotes);
    notesRef.current = parsedNotes;
    setFolders(Array.from(folderSet).sort());
    setStorylines(snapshot.storylines);
    perfMark(PERF_MARKS.snapshotApplied);
    perfMeasure('pencil:snapshot-parse', PERF_MARKS.hydrateStart, PERF_MARKS.snapshotApplied);

    parsedNotes.forEach((note) => {
      if (!sessionBaselinesRef.current.has(note.path)) {
        sessionBaselinesRef.current.set(note.path, note.wordCount);
      }
    });
  }, []);

  const reloadVaultFromDisk = useCallback(async () => {
    try {
      const snapshot = await adapterRef.current.loadSnapshot();
      applySnapshot(snapshot);
    } catch (error) {
      console.error('Pencil: no se pudo recargar la bóveda tras un cambio externo', error);
    }
  }, [applySnapshot]);

  const applyIncrementalChanges = useCallback((changes: VaultChanges) => {
    const byPath = new Map(notesRef.current.map((note) => [note.path, note]));
    for (const removed of changes.removed) {
      byPath.delete(removed);
      sessionBaselinesRef.current.delete(removed);
      const pending = draftsRef.current.get(removed);
      if (pending) {
        if (pending.timer !== null) window.clearTimeout(pending.timer);
        draftsRef.current.delete(removed);
      }
    }
    for (const record of changes.files) {
      const parsed = parseNoteRecord(record);
      byPath.set(parsed.path, parsed);
      if (!sessionBaselinesRef.current.has(parsed.path)) {
        sessionBaselinesRef.current.set(parsed.path, parsed.wordCount);
      }
    }
    const nextNotes = Array.from(byPath.values()).sort((a, b) =>
      a.path.localeCompare(b.path)
    );
    notesRef.current = nextNotes;
    setNotes(nextNotes);
    if (changes.storylines !== undefined && changes.storylines !== null) {
      setStorylines(changes.storylines);
    }

    const notePaths = new Set(nextNotes.map((note) => note.path));
    const currentTabs = tabsRef.current;
    const nextTabs = currentTabs.filter(
      (tab) => tab.payload.type !== 'note' || notePaths.has(tab.payload.path)
    );
    if (nextTabs.length !== currentTabs.length) {
      const safeTabs: WorkspaceTab[] = nextTabs.length
        ? nextTabs
        : [{ id: 'storylines', title: 'Estudio Storylines', payload: { type: 'storylines' } }];
      tabsRef.current = safeTabs;
      setTabs(safeTabs);
      if (!safeTabs.some((tab) => tab.id === activeTabIdRef.current)) {
        setActiveTabIdState(safeTabs[0].id);
      }
      if (splitTabIdRef.current && !safeTabs.some((tab) => tab.id === splitTabIdRef.current)) {
        setSplitTabIdState(null);
      }
    }
  }, []);

  const handleFsChange = useCallback(
    async (change: FsChange) => {
      const adapter = adapterRef.current;
      if (change.structural || !adapter.loadChanges || change.paths.length === 0) {
        await reloadVaultFromDisk();
        return;
      }
      try {
        const changes = await adapter.loadChanges(change.paths);
        applyIncrementalChanges(changes);
      } catch (error) {
        console.error('Pencil: no se pudieron aplicar los cambios incrementales', error);
        await reloadVaultFromDisk();
      }
    },
    [applyIncrementalChanges, reloadVaultFromDisk]
  );

  const attachWatcher = useCallback(
    async (adapter: StorageAdapter) => {
      watchUnsubRef.current?.();
      watchUnsubRef.current = null;
      if (!adapter.watch) return;
      try {
        const unsubscribe = await adapter.watch((change) => {
          void handleFsChange(change);
        });
        watchUnsubRef.current = unsubscribe;
      } catch (error) {
        console.error('Pencil: no se pudo activar el vigilante de archivos', error);
      }
    },
    [handleFsChange]
  );

  const hydrateFromAdapter = useCallback(
    async (adapter: StorageAdapter) => {
      perfMark(PERF_MARKS.hydrateStart);
      await adapter.init();
      const snapshot = await adapter.loadSnapshot();
      applySnapshot(snapshot);
      setAdapterInfo({ kind: adapter.kind, label: adapter.label });
      setVaultRoot(adapter.getRootPath?.() ?? null);
      setReady(true);
      perfMark(PERF_MARKS.vaultReady);
      perfMeasure('pencil:hydrate', PERF_MARKS.hydrateStart, PERF_MARKS.vaultReady);
      eventBusRef.current.emit('vault:loaded', { noteCount: snapshot.files.length });
      if (adapter.listTrash) {
        void adapter
          .listTrash()
          .then((entries) => setTrashEntries(entries))
          .catch((error) => console.error('Pencil: no se pudo leer la papelera', error));
      }
      if (adapter.listHistorySnapshots) {
        void adapter
          .listHistorySnapshots()
          .then((entries) => setHistorySnapshots(entries))
          .catch((error) => console.error('Pencil: no se pudo leer el historial', error));
      }
      await attachWatcher(adapter);
    },
    [applySnapshot, attachWatcher]
  );

  const detachWatcher = useCallback(() => {
    watchUnsubRef.current?.();
    watchUnsubRef.current = null;
  }, []);

  const activateVaultRoot = useCallback(
    async (root: string) => {
      await flushAllDraftsRef.current();
      const seed = await loadSeedVault();
      const nextAdapter = new TauriStorageAdapter(root, undefined, seed);
      detachWatcher();
      adapterRef.current.dispose?.();
      adapterRef.current = nextAdapter;
      sessionBaselinesRef.current.clear();
      setSessionWords(0);
      try {
        await hydrateFromAdapter(nextAdapter);
        await persistVaultRoot(nextAdapter.getRootPath() ?? root);
        setNeedsVaultSetup(false);
      } catch (error) {
        console.error('Pencil: no se pudo abrir la bóveda', error);
        showNotice(`No se pudo abrir la carpeta de la bóveda: ${String(error)}`);
      }
    },
    [detachWatcher, hydrateFromAdapter]
  );

  useEffect(() => {
    if (bootstrapStartedRef.current) return;
    bootstrapStartedRef.current = true;

    const bootstrap = async () => {
      let persistedRoot: string | null = null;
      try {
        const persisted = await loadPersistedState();
        persistedRoot = persisted.vaultRoot;
        if (persisted.settings) setSettings(persisted.settings);
        if (persisted.darkMode !== null) setDarkMode(persisted.darkMode);
        setEditorMode(persisted.settings?.defaultViewMode ?? DEFAULT_VAULT_SETTINGS.defaultViewMode);
        pendingSessionRef.current = persisted.session;
      } catch (error) {
        console.error('Pencil: no se pudieron cargar los ajustes guardados', error);
      } finally {
        settingsHydratedRef.current = true;
      }

      if (isTauriRuntime()) {
        try {
          const suggestedRoot = await getDefaultVaultRoot();
          setDefaultVaultRoot(suggestedRoot);
          if (persistedRoot) {
            await activateVaultRoot(persistedRoot);
          } else {
            setNeedsVaultSetup(true);
          }
        } catch (error) {
          console.error('Pencil: no se pudo preparar la bóveda nativa', error);
          setNeedsVaultSetup(true);
        }
        return;
      }

      const seed = await loadSeedVault();
      adapterRef.current.dispose?.();
      const browserAdapter = new IndexedDBStorageAdapter(seed);
      adapterRef.current = browserAdapter;
      await hydrateFromAdapter(browserAdapter);
    };

    void bootstrap();
  }, [activateVaultRoot, hydrateFromAdapter]);

  useEffect(() => {
    const unsubNotice = eventBusRef.current.on('ui:notice', ({ message }) => {
      showNotice(message);
    });
    return () => unsubNotice();
  }, []);

  useEffect(() => {
    if (!notice) return;
    // Give actionable notices (like Undo) more time before they disappear.
    const timer = window.setTimeout(() => clearNotice(), noticeAction ? 9000 : 3800);
    return () => window.clearTimeout(timer);
  }, [notice, noticeAction, clearNotice]);

  // Restore the previous editing session once the vault notes are available.
  // Tabs whose notes no longer exist are dropped instead of opening blanks.
  useEffect(() => {
    if (!ready || sessionHydratedRef.current) return;
    const pending = pendingSessionRef.current;
    pendingSessionRef.current = null;
    sessionHydratedRef.current = true;

    const currentNotes = notesRef.current;
    currentNotes.forEach((note) => sessionBaselinesRef.current.set(note.path, note.wordCount));

    if (!pending) return;

    const notePaths = new Set(currentNotes.map((note) => note.path));
    const pendingTabs = Array.isArray(pending.tabs) ? pending.tabs : [];
    const validTabs = pendingTabs.filter(
      (tab) => tab.payload.type !== 'note' || notePaths.has(tab.payload.path)
    );
    if (!validTabs.length) return;

    setTabs(validTabs);
    setActiveTabIdState(
      validTabs.some((tab) => tab.id === pending.activeTabId)
        ? pending.activeTabId
        : validTabs[0].id
    );
    setSplitTabIdState(
      pending.splitTabId && validTabs.some((tab) => tab.id === pending.splitTabId)
        ? pending.splitTabId
        : null
    );
    if (
      pending.editorMode === 'live' ||
      pending.editorMode === 'source' ||
      pending.editorMode === 'split' ||
      pending.editorMode === 'preview'
    ) {
      setEditorMode(pending.editorMode);
    }
    if (
      pending.leftPanelMode === 'explorer' ||
      pending.leftPanelMode === 'search' ||
      pending.leftPanelMode === 'tags' ||
      pending.leftPanelMode === 'tasks' ||
      pending.leftPanelMode === 'plugins'
    ) {
      setLeftPanelMode(pending.leftPanelMode);
    }
    if (typeof pending.leftSidebarOpen === 'boolean') {
      setLeftSidebarOpen(pending.leftSidebarOpen);
    }
    if (typeof pending.rightSidebarOpen === 'boolean') {
      setRightSidebarOpen(pending.rightSidebarOpen);
    }
  }, [ready, notes]);

  useEffect(() => {
    if (!sessionHydratedRef.current) return;
    const session: PersistedSession = {
      tabs,
      activeTabId,
      splitTabId,
      editorMode,
      leftPanelMode,
      leftSidebarOpen,
      rightSidebarOpen,
    };
    void persistSession(session);
  }, [
    tabs,
    activeTabId,
    splitTabId,
    editorMode,
    leftPanelMode,
    leftSidebarOpen,
    rightSidebarOpen,
  ]);

  useEffect(
    () => () => {
      watchUnsubRef.current?.();
      watchUnsubRef.current = null;
      adapterRef.current.dispose?.();
    },
    []
  );

  // Make window closing wait for pending drafts before destroying the window.
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;
    let closing = false;
    void import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) => {
        if (disposed) return;
        const win = getCurrentWindow();
        return win
          .onCloseRequested(async (event) => {
            if (closing) return;
            closing = true;
            event.preventDefault();
            try {
              await flushAllDraftsRef.current();
            } finally {
              await win.destroy();
            }
          })
          .then((stop) => {
            if (disposed) stop();
            else unlisten = stop;
          });
      })
      .catch((error) => console.error('Pencil: no se pudo preparar el cierre seguro', error));
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const finishFirstRun = useCallback(
    async (useDefaultFolder: boolean) => {
      if (useDefaultFolder) {
        if (!defaultVaultRoot) {
          showNotice('No se pudo determinar la carpeta Documentos. Elige otra carpeta.');
          return;
        }
        await activateVaultRoot(defaultVaultRoot);
        return;
      }
      try {
        const selected = await pickVaultFolder();
        if (selected) await activateVaultRoot(selected);
      } catch (error) {
        console.error('Pencil: no se pudo elegir la carpeta de la bóveda', error);
        showNotice('No se pudo abrir el selector de carpetas.');
      }
    },
    [activateVaultRoot, defaultVaultRoot]
  );

  const openTab = useCallback((payload: WorkspaceTabType, options?: { inSplit?: boolean }) => {
    const id = makeTabId(payload);
    setTabs((prev) => {
      if (prev.some((t) => t.id === id)) return prev;
      return [...prev, { id, title: makeTabTitle(payload), payload }];
    });
    if (options?.inSplit) {
      setSplitTabIdState(id);
    } else {
      setActiveTabIdState(id);
    }
  }, []);
  openTabRef.current = openTab;

  const closeTab = useCallback((tabId: string) => {
    setTabs((prev) => {
      const next = prev.filter((t) => t.id !== tabId);
      if (activeTabIdRef.current === tabId) {
        setActiveTabIdState(next[next.length - 1]?.id ?? '');
      }
      if (splitTabIdRef.current === tabId) {
        setSplitTabIdState(null);
      }
      return next;
    });
  }, []);

  const closeOtherTabs = useCallback((tabId: string) => {
    setTabs((prev) => {
      const kept = prev.filter((tab) => tab.id === tabId || tab.pinned);
      if (splitTabIdRef.current && !kept.some((tab) => tab.id === splitTabIdRef.current)) {
        setSplitTabIdState(null);
      }
      return kept;
    });
    setActiveTabIdState(tabId);
  }, []);

  const reorderTabs = useCallback((fromId: string, toId: string) => {
    if (fromId === toId) return;
    setTabs((prev) => {
      const from = prev.findIndex((tab) => tab.id === fromId);
      const to = prev.findIndex((tab) => tab.id === toId);
      if (from < 0 || to < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }, []);

  const togglePinTab = useCallback((tabId: string) => {
    setTabs((prev) =>
      prev
        .map((tab) => (tab.id === tabId ? { ...tab, pinned: !tab.pinned } : tab))
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    );
  }, []);

  const toggleDarkMode = useCallback(() => {
    if (darkMode) {
      applyTheme('default-light');
    } else {
      applyTheme(lastDarkThemeRef.current || 'default-dark');
    }
  }, [darkMode, applyTheme]);

  const toggleSplitView = useCallback(() => {
    setSplitTabIdState((prev) => {
      if (prev) return null;
      const other = tabs.find((t) => t.id !== activeTabId);
      if (other) return other.id;
      return activeTabId || null;
    });
  }, [tabs, activeTabId]);

  const enqueueWrite = useCallback(async (path: string, rawContent: string) => {
    const previous = writeChainsRef.current.get(path) ?? Promise.resolve();
    const run = previous.catch(() => {}).then(() => adapterRef.current.saveFile(path, rawContent));
    writeChainsRef.current.set(path, run);
    try {
      await run;
    } finally {
      if (writeChainsRef.current.get(path) === run) writeChainsRef.current.delete(path);
    }
  }, []);

  const updateNoteContent = useCallback(async (path: string, rawContent: string) => {
    const updatedAt = Date.now();
    const parsed = parseNoteRecord({ path, rawContent, updatedAt });
    const previousNotes = notesRef.current;
    const nextNotes = previousNotes.some((note) => note.path === path)
      ? previousNotes.map((n) => (n.path === path ? parsed : n))
      : [...previousNotes, parsed].sort((a, b) => a.path.localeCompare(b.path));
    notesRef.current = nextNotes;
    setNotes(nextNotes);
    await enqueueWrite(path, rawContent);

    // Session counter: only positive deltas count, so trimming text never
    // subtracts from the goal progress.
    const previousWords = sessionBaselinesRef.current.get(path);
    if (previousWords !== undefined && parsed.wordCount > previousWords) {
      setSessionWords((count) => count + (parsed.wordCount - previousWords));
    }
    sessionBaselinesRef.current.set(path, parsed.wordCount);

    if (settings.fileRecoveryEnabled) {
      const snapshotWindowMs = Math.max(1, settings.fileRecoveryIntervalMin) * 60_000;
      const last = lastHistoryAtRef.current.get(path) ?? 0;
      if (updatedAt - last >= snapshotWindowMs) {
        lastHistoryAtRef.current.set(path, updatedAt);
        void persistHistory(path, parsed.name, rawContent);
      }
    }
    eventBusRef.current.emit('file:updated', { path, wordCount: parsed.wordCount });
  }, [enqueueWrite, persistHistory, settings.fileRecoveryEnabled, settings.fileRecoveryIntervalMin]);
  updateNoteContentRef.current = updateNoteContent;

  useEffect(() => {
    const onUnload = () => {
      void flushAllDraftsRef.current();
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
    };
  }, []);

  // Flush the pending body of a note and combine it with the freshest
  // frontmatter, so edits made while an autosave is pending are never lost.
  const flushDraft = useCallback(async (path: string) => {
    const pending = draftsRef.current.get(path);
    if (!pending) return;
    draftsRef.current.delete(path);
    if (pending.timer !== null) window.clearTimeout(pending.timer);
    const note = notesRef.current.find((n) => n.path === path);
    if (!note) return;
    const raw = serializeMarkdownWithFrontmatter(note.frontmatter, pending.body);
    await updateNoteContentRef.current(path, raw);
  }, []);
  flushDraftRef.current = flushDraft;

  const flushAllDrafts = useCallback(async () => {
    const paths = Array.from(draftsRef.current.keys());
    await Promise.all(paths.map((path) => flushDraftRef.current(path)));
    const chains = Array.from(writeChainsRef.current.values());
    await Promise.all(chains.map((chain) => chain.catch(() => {})));
  }, []);
  flushAllDraftsRef.current = flushAllDrafts;

  const stageDraft = useCallback((path: string, body: string) => {
    const existing = draftsRef.current.get(path);
    if (existing?.timer != null) window.clearTimeout(existing.timer);
    const timer = window.setTimeout(() => {
      void flushDraftRef.current(path);
    }, 180);
    draftsRef.current.set(path, { body, timer });
  }, []);

  const updateNoteFrontmatter = useCallback(
    async (path: string, patch: Partial<NoteFrontmatter>) => {
      // Fold any pending body into the note before applying the patch, so the
      // frontmatter write cannot overwrite text typed during the debounce.
      await flushDraftRef.current(path);
      const target = notesRef.current.find((n) => n.path === path);
      if (!target) return;
      const nextFm: NoteFrontmatter = { ...target.frontmatter, ...patch };
      // `undefined` removes a property, which is how the properties panel
      // deletes custom fields without a dedicated command.
      for (const key of Object.keys(patch)) {
        if (patch[key] === undefined) delete nextFm[key];
      }
      const nextRaw = serializeMarkdownWithFrontmatter(nextFm, target.body);
      await updateNoteContentRef.current(path, nextRaw);
    },
    []
  );

  const toggleTaskAtLine = useCallback(
    async (path: string, line: number) => {
      await flushDraftRef.current(path);
      const note = notesRef.current.find((n) => n.path === path);
      if (!note) return;
      const nextBody = toggleTaskInBody(note.body, line);
      if (nextBody === null) return;
      const raw = serializeMarkdownWithFrontmatter(note.frontmatter, nextBody);
      await updateNoteContentRef.current(path, raw);
    },
    []
  );

  const createNote = useCallback(
    async (options: {
      folder?: string;
      name: string;
      kind?: NoteKind;
      storylines?: string[];
      act?: string;
      body?: string;
    }) => {
      const cleanName = options.name.trim().replace(/\.md$/i, '') || 'Nueva Nota';
      const folder = (options.folder !== undefined ? options.folder : settings.defaultNewNoteFolder).trim();
      let candidatePath = folder ? `${folder}/${cleanName}.md` : `${cleanName}.md`;

      let counter = 2;
      while (notesRef.current.some((n) => n.path.toLowerCase() === candidatePath.toLowerCase())) {
        candidatePath = folder
          ? `${folder}/${cleanName} ${counter}.md`
          : `${cleanName} ${counter}.md`;
        counter++;
      }

      const kind = options.kind ?? 'note';
      const fm: NoteFrontmatter = {
        title: getFileNameWithoutExt(candidatePath),
        kind,
        tags: kind === 'scene' ? ['escena'] : ['nota'],
      };

      if (kind === 'scene') {
        const maxOrder = notesRef.current.reduce(
          (max, n) => (typeof n.frontmatter.sceneOrder === 'number' ? Math.max(max, n.frontmatter.sceneOrder) : max),
          0
        );
        fm.act = options.act ?? 'Acto I';
        fm.sceneOrder = maxOrder + 1;
        fm.status = 'draft';
        fm.storylines = options.storylines ?? (storylines[0] ? [storylines[0].id] : []);
        fm.pov = 'Sin asignar';
        fm.location = 'Sin ubicación';
        fm.summary = 'Resumen breve de la escena.';
      } else if (kind === 'character' || kind === 'location' || kind === 'rule' || kind === 'artifact') {
        fm.role = kind === 'character' ? 'Personaje secundario' : kind;
        fm.summary = 'Descripción de referencia para la Biblia de Historia.';
      }

      const body =
        options.body ??
        `# ${getFileNameWithoutExt(candidatePath)}\n\nComienza a escribir aquí. Usa \`[[\` para enlazar otras notas o \`#etiqueta\` para categorizar.\n`;
      const rawContent = serializeMarkdownWithFrontmatter(fm, body);

      if (folder && !folders.includes(folder)) {
        await adapterRef.current.createFolder(folder);
        setFolders((prev) => (prev.includes(folder) ? prev : [...prev, folder].sort()));
      }

      await adapterRef.current.saveFile(candidatePath, rawContent);
      const parsed = parseNoteRecord({ path: candidatePath, rawContent, updatedAt: Date.now() });
      sessionBaselinesRef.current.set(candidatePath, parsed.wordCount);
      const nextNotes = [...notesRef.current, parsed].sort((a, b) =>
        a.path.localeCompare(b.path)
      );
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      eventBusRef.current.emit('file:created', { path: candidatePath });

      openTab({ type: 'note', path: candidatePath });
      return candidatePath;
    },
    [folders, storylines, openTab, settings.defaultNewNoteFolder]
  );

  const createDailyNote = useCallback(async () => {
    const today = formatDailyNoteDate(new Date(), settings.dailyNotesDateFormat);
    const folder = settings.dailyNotesFolder.trim() || '00-Diario';
    const targetPath = `${folder}/${today}.md`;
    const existing = notes.find((n) => n.path.toLowerCase() === targetPath.toLowerCase());
    if (existing) {
      openTab({ type: 'note', path: existing.path });
      return;
    }
    await createNote({
      folder,
      name: today,
      kind: 'note',
      body: `# Nota diaria — ${today}\n\n## Objetivos de escritura\n\n- [ ] \n\n## Notas rápidas\n\n`,
    });
  }, [settings.dailyNotesFolder, settings.dailyNotesDateFormat, notes, openTab, createNote]);

  const createNoteFromTemplate = useCallback(
    async (templateId: NoteTemplateId) => {
      const template = getNoteTemplate(templateId);
      if (!template) return null;
      const path = await createNote({
        folder: template.folder,
        name: template.name,
        kind: template.kind,
        body: template.body,
      });
      showNotice(`Nota creada desde la plantilla "${template.label}".`);
      return path;
    },
    [createNote, showNotice]
  );

  const saveImageAttachment = useCallback(
    async (file: File): Promise<string | null> => {
      if (!file.type.startsWith('image/')) {
        showNotice('Solo se pueden adjuntar archivos de imagen.');
        return null;
      }
      if (file.size > 15 * 1024 * 1024) {
        showNotice('La imagen supera el límite de 15 MB.');
        return null;
      }
      const adapter = adapterRef.current;
      if (!adapter.saveAttachment) {
        showNotice('Los adjuntos de imagen solo están disponibles en la aplicación de escritorio.');
        return null;
      }
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
        const relative = await adapter.saveAttachment(file.name || 'imagen.png', dataUrl);
        invalidateAttachmentUrlCache();
        if (relative.startsWith('adjuntos/')) {
          setFolders((prev) => (prev.includes('adjuntos') ? prev : [...prev, 'adjuntos'].sort()));
        }
        return relative;
      } catch (error) {
        console.error('Pencil: no se pudo guardar la imagen en la bóveda', error);
        showNotice('No se pudo guardar la imagen en la carpeta adjuntos de la bóveda.');
        return null;
      }
    },
    [showNotice]
  );

  const openNoteByTarget = useCallback(
    (target: string, options?: { inSplit?: boolean }) => {
      const existing = resolveNoteByTarget(notes, target);
      if (existing) {
        openTab({ type: 'note', path: existing.path }, options);
        return;
      }
      // Obsidian behavior: clicking an unresolved [[WikiLink]] creates the note seamlessly
      void createNote({ name: target });
    },
    [notes, openTab, createNote]
  );

  const openRandomNote = useCallback(() => {
    const pool = notesRef.current;
    if (!pool.length) {
      showNotice('La bóveda todavía no tiene notas.');
      return;
    }
    const currentTab = activeTabIdRef.current;
    const candidates = pool.filter((note) => `note:${note.path}` !== currentTab);
    const list = candidates.length ? candidates : pool;
    const picked = list[Math.floor(Math.random() * list.length)];
    if (picked) openTabRef.current({ type: 'note', path: picked.path });
  }, [showNotice]);

  const renameNote = useCallback(
    async (oldPath: string, newNameOrPath: string) => {
      const cleanInput = newNameOrPath.trim().replace(/\.md$/i, '');
      if (!cleanInput) return;
      const folder = getParentFolder(oldPath);
      const newPath = cleanInput.includes('/')
        ? `${cleanInput}.md`
        : folder
          ? `${folder}/${cleanInput}.md`
          : `${cleanInput}.md`;

      if (newPath === oldPath) return;
      await flushAllDraftsRef.current();
      const currentNotes = notesRef.current;
      if (currentNotes.some((n) => n.path.toLowerCase() === newPath.toLowerCase())) {
        showNotice(`Ya existe una nota en "${newPath}".`);
        return;
      }

      const oldName = getFileNameWithoutExt(oldPath);
      const newName = getFileNameWithoutExt(newPath);

      await adapterRef.current.renameFile(oldPath, newPath);

      // Update title frontmatter on the renamed note if it matches oldName
      let updatedNotes = currentNotes.map((n) => {
        if (n.path === oldPath) {
          const nextFm = {
            ...n.frontmatter,
            title: n.frontmatter.title === oldName ? newName : n.frontmatter.title,
          };
          const raw = serializeMarkdownWithFrontmatter(nextFm, n.body);
          return parseNoteRecord({ path: newPath, rawContent: raw, updatedAt: Date.now() });
        }
        return n;
      });

      // Keep wiki links working when auto-update is enabled. Skip name-based
      // rewrites if another note shares the old name, since those links are
      // ambiguous and could belong to the other note.
      const hasDuplicateName = currentNotes.some(
        (n) => n.path !== oldPath && n.name.toLowerCase() === oldName.toLowerCase()
      );
      if (settings.autoUpdateLinksOnRename && !hasDuplicateName) {
        const linkTarget =
          settings.linkFormat === 'relative' ? newPath.replace(/\.md$/i, '') : newName;
        updatedNotes = updatedNotes.map((n) => {
          const nextBody = replaceWikiLinkTargets(
            n.body,
            oldName,
            oldPath.replace(/\.md$/i, ''),
            linkTarget
          );
          if (nextBody === n.body) return n;
          const raw = serializeMarkdownWithFrontmatter(n.frontmatter, nextBody);
          return parseNoteRecord({ path: n.path, rawContent: raw, updatedAt: Date.now() });
        });
      }

      // Persist every note whose content changed.
      const previousByPath = new Map(currentNotes.map((n) => [n.path, n]));
      await Promise.all(
        updatedNotes.map((n) => {
          const previous =
            n.path === newPath ? previousByPath.get(oldPath) : previousByPath.get(n.path);
          if (!previous || previous.rawContent === n.rawContent) return Promise.resolve();
          return adapterRef.current.saveFile(n.path, n.rawContent);
        })
      );

      const sortedNotes = updatedNotes.sort((a, b) => a.path.localeCompare(b.path));
      notesRef.current = sortedNotes;
      setNotes(sortedNotes);
      setTabs((prev) =>
        prev.map((t) =>
          t.payload.type === 'note' && t.payload.path === oldPath
            ? {
                ...t,
                id: `note:${newPath}`,
                title: newName,
                payload: { type: 'note', path: newPath },
              }
            : t
        )
      );
      if (activeTabId === `note:${oldPath}`) setActiveTabIdState(`note:${newPath}`);
      if (splitTabId === `note:${oldPath}`) setSplitTabIdState(`note:${newPath}`);
      setSettings((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.map((entry) =>
          entry.path === oldPath ? { ...entry, path: newPath } : entry
        ),
      }));
      eventBusRef.current.emit('file:renamed', { oldPath, newPath });
    },
    [
      activeTabId,
      splitTabId,
      settings.autoUpdateLinksOnRename,
      settings.linkFormat,
      showNotice,
    ]
  );

  const moveNoteToFolder = useCallback(
    async (path: string, targetFolder: string) => {
      const fileName = path.split('/').pop() ?? path;
      const cleanFolder = targetFolder.trim().replace(/^\/|\/$/g, '');
      const newPath = cleanFolder ? `${cleanFolder}/${fileName}` : fileName;
      if (newPath === path) return;
      await flushDraftRef.current(path);
      const currentNotes = notesRef.current;
      if (currentNotes.some((n) => n.path.toLowerCase() === newPath.toLowerCase())) {
        showNotice(`Ya existe un archivo llamado "${fileName}" en esa carpeta.`);
        return;
      }

      if (cleanFolder && !folders.includes(cleanFolder)) {
        await adapterRef.current.createFolder(cleanFolder);
        setFolders((prev) => [...prev, cleanFolder].sort());
      }

      await adapterRef.current.renameFile(path, newPath);
      const movedNotes = currentNotes
        .map((n) =>
          n.path === path ? parseNoteRecord({ path: newPath, rawContent: n.rawContent, updatedAt: Date.now() }) : n
        )
        .sort((a, b) => a.path.localeCompare(b.path));
      notesRef.current = movedNotes;
      setNotes(movedNotes);

      setTabs((prev) =>
        prev.map((t) =>
          t.payload.type === 'note' && t.payload.path === path
            ? {
                ...t,
                id: `note:${newPath}`,
                title: getFileNameWithoutExt(newPath),
                payload: { type: 'note', path: newPath },
              }
            : t
        )
      );
      if (activeTabId === `note:${path}`) setActiveTabIdState(`note:${newPath}`);
      if (splitTabId === `note:${path}`) setSplitTabIdState(`note:${newPath}`);
      setSettings((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.map((entry) =>
          entry.path === path ? { ...entry, path: newPath } : entry
        ),
      }));
      eventBusRef.current.emit('file:renamed', { oldPath: path, newPath });
    },
    [folders, activeTabId, splitTabId, showNotice]
  );

  const duplicateNote = useCallback(
    async (path: string) => {
      await flushDraftRef.current(path);
      const currentNotes = notesRef.current;
      const source = currentNotes.find((note) => note.path === path);
      if (!source) return;
      const folder = getParentFolder(path);
      const base = getFileNameWithoutExt(path);
      const buildPath = (suffix: number) => {
        const name = suffix === 1 ? `${base} copia` : `${base} copia ${suffix}`;
        return folder ? `${folder}/${name}.md` : `${name}.md`;
      };
      let counter = 1;
      let candidate = buildPath(counter);
      while (currentNotes.some((note) => note.path.toLowerCase() === candidate.toLowerCase())) {
        counter += 1;
        candidate = buildPath(counter);
      }

      const frontmatter = { ...source.frontmatter, title: getFileNameWithoutExt(candidate) };
      const rawContent = serializeMarkdownWithFrontmatter(frontmatter, source.body);
      await adapterRef.current.saveFile(candidate, rawContent);
      const parsed = parseNoteRecord({ path: candidate, rawContent, updatedAt: Date.now() });
      sessionBaselinesRef.current.set(candidate, parsed.wordCount);
      const nextNotes = [...currentNotes, parsed].sort((a, b) => a.path.localeCompare(b.path));
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      openTab({ type: 'note', path: candidate });
      showNotice(`Nota duplicada como "${parsed.name}".`);
    },
    [openTab, showNotice]
  );

  const refreshTrash = useCallback(async () => {
    const adapter = adapterRef.current;
    if (!adapter.listTrash) {
      setTrashEntries([]);
      return;
    }
    try {
      setTrashEntries(await adapter.listTrash());
    } catch (error) {
      console.error('Pencil: no se pudo leer la papelera', error);
    }
  }, []);

  const restoreTrashEntry = useCallback(
    async (id: string) => {
      const adapter = adapterRef.current;
      if (!adapter.restoreTrash) return;
      try {
        await adapter.restoreTrash(id);
        setTrashEntries((prev) => prev.filter((entry) => entry.id !== id));
        await reloadVaultFromDisk();
        showNotice('Elemento restaurado desde la papelera.');
      } catch (error) {
        console.error('Pencil: no se pudo restaurar el elemento de la papelera', error);
        showNotice('No se pudo restaurar el elemento de la papelera.');
      }
    },
    [reloadVaultFromDisk, showNotice]
  );

  const emptyTrashAction = useCallback(async () => {
    const adapter = adapterRef.current;
    if (!adapter.emptyTrash) return;
    if (!window.confirm('¿Vaciar la papelera definitivamente? Esta acción no se puede deshacer.')) {
      return;
    }
    try {
      await adapter.emptyTrash();
      setTrashEntries([]);
      showNotice('Papelera vaciada definitivamente.');
    } catch (error) {
      console.error('Pencil: no se pudo vaciar la papelera', error);
      showNotice('No se pudo vaciar la papelera.');
    }
  }, [showNotice]);

  const deleteNote = useCallback(
    async (path: string) => {
      if (settings.confirmBeforeDelete) {
        const name = notes.find((n) => n.path === path)?.name ?? path;
        if (!window.confirm(`¿Mover la nota "${name}" a la papelera?`)) {
          return;
        }
      }

      const adapter = adapterRef.current;
      await flushPathBeforeChange(path);
      if (adapter.trashFile) {
        try {
          const entry = await adapter.trashFile(path);
          setTrashEntries((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)]);
          const nextNotes = notesRef.current.filter((n) => n.path !== path);
          notesRef.current = nextNotes;
          setNotes(nextNotes);
          setSettings((prev) => ({
            ...prev,
            bookmarks: prev.bookmarks.filter((item) => item.path !== path),
          }));
          closeTab(`note:${path}`);
          eventBusRef.current.emit('file:deleted', { path });
          showNotice(`"${entry.name}" se movió a la papelera.`, {
            label: 'Deshacer',
            run: () => {
              void restoreTrashEntry(entry.id);
            },
          });
          return;
        } catch (error) {
          console.error('Pencil: no se pudo mover la nota a la papelera', error);
          showNotice('No se pudo mover la nota a la papelera.');
          return;
        }
      }

      await adapter.deleteFile(path);
      const nextNotes = notesRef.current.filter((n) => n.path !== path);
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      setSettings((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.filter((item) => item.path !== path),
      }));
      closeTab(`note:${path}`);
      eventBusRef.current.emit('file:deleted', { path });
    },
    [closeTab, restoreTrashEntry, settings.confirmBeforeDelete, showNotice, flushPathBeforeChange]
  );

  const createFolder = useCallback(async (folderPath: string) => {
    const clean = folderPath.trim().replace(/^\/|\/$/g, '');
    if (!clean) return;
    await adapterRef.current.createFolder(clean);
    setFolders((prev) => (prev.includes(clean) ? prev : [...prev, clean].sort()));
    eventBusRef.current.emit('folder:created', { path: clean });
  }, []);

  const renameFolder = useCallback(
    async (oldPath: string, newPath: string) => {
      const cleanNew = newPath.trim().replace(/^\/|\/$/g, '');
      if (!cleanNew || cleanNew === oldPath) return;
      const draftPaths = Array.from(draftsRef.current.keys()).filter(
        (path) => path === oldPath || path.startsWith(`${oldPath}/`)
      );
      await Promise.all(draftPaths.map((path) => flushDraftRef.current(path)));
      await adapterRef.current.renameFolder(oldPath, cleanNew);
      setFolders((prev) =>
        prev
          .map((f) => {
            if (f === oldPath) return cleanNew;
            if (f.startsWith(`${oldPath}/`)) return `${cleanNew}${f.slice(oldPath.length)}`;
            return f;
          })
          .sort()
      );
      const nextNotes = notesRef.current
        .map((n) => {
          if (n.path.startsWith(`${oldPath}/`)) {
            const nextP = `${cleanNew}${n.path.slice(oldPath.length)}`;
            return parseNoteRecord({ path: nextP, rawContent: n.rawContent, updatedAt: n.updatedAt });
          }
          return n;
        })
        .sort((a, b) => a.path.localeCompare(b.path));
      notesRef.current = nextNotes;
      setNotes(nextNotes);

      const remapNotePath = (path: string) =>
        path.startsWith(`${oldPath}/`) ? `${cleanNew}${path.slice(oldPath.length)}` : path;
      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.payload.type !== 'note') return tab;
          const nextPath = remapNotePath(tab.payload.path);
          if (nextPath === tab.payload.path) return tab;
          return {
            ...tab,
            id: `note:${nextPath}`,
            title: getFileNameWithoutExt(nextPath),
            payload: { type: 'note', path: nextPath },
          };
        })
      );
      const currentActive = activeTabIdRef.current;
      if (currentActive.startsWith('note:')) {
        const nextActivePath = remapNotePath(currentActive.slice(5));
        if (`note:${nextActivePath}` !== currentActive) {
          setActiveTabIdState(`note:${nextActivePath}`);
        }
      }
      const currentSplit = splitTabIdRef.current;
      if (currentSplit?.startsWith('note:')) {
        const nextSplitPath = remapNotePath(currentSplit.slice(5));
        if (`note:${nextSplitPath}` !== currentSplit) {
          setSplitTabIdState(`note:${nextSplitPath}`);
        }
      }
      setSettings((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.map((entry) => {
          if (entry.path === oldPath) return { ...entry, path: cleanNew };
          if (entry.path.startsWith(`${oldPath}/`)) {
            return { ...entry, path: `${cleanNew}${entry.path.slice(oldPath.length)}` };
          }
          return entry;
        }),
      }));
    },
    []
  );

  const deleteFolder = useCallback(
    async (folderPath: string) => {
      if (settings.confirmBeforeDelete) {
        const label = folderPath.split('/').filter(Boolean).pop() ?? folderPath;
        if (!window.confirm(`¿Mover la carpeta "${label}" y su contenido a la papelera?`)) {
          return;
        }
      }

      const adapter = adapterRef.current;
      const draftPaths = Array.from(draftsRef.current.keys()).filter((path) =>
        path.startsWith(`${folderPath}/`)
      );
      await Promise.all(draftPaths.map((path) => flushDraftRef.current(path)));
      await Promise.all(
        draftPaths.map((path) => writeChainsRef.current.get(path)?.catch(() => {}))
      );
      if (adapter.trashFolder) {
        try {
          const entry = await adapter.trashFolder(folderPath);
          setTrashEntries((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)]);
          const currentNotes = notesRef.current;
          const deletedPaths = currentNotes
            .filter((n) => n.path.startsWith(`${folderPath}/`))
            .map((n) => n.path);
          setFolders((prev) => prev.filter((f) => f !== folderPath && !f.startsWith(`${folderPath}/`)));
          const nextNotes = currentNotes.filter((n) => !n.path.startsWith(`${folderPath}/`));
          notesRef.current = nextNotes;
          setNotes(nextNotes);
          setSettings((prev) => ({
            ...prev,
            bookmarks: prev.bookmarks.filter(
              (entry) =>
                entry.path !== folderPath && !entry.path.startsWith(`${folderPath}/`)
            ),
          }));
          deletedPaths.forEach((p) => closeTab(`note:${p}`));
          showNotice(`"${entry.name}" se movió a la papelera.`, {
            label: 'Deshacer',
            run: () => {
              void restoreTrashEntry(entry.id);
            },
          });
          return;
        } catch (error) {
          console.error('Pencil: no se pudo mover la carpeta a la papelera', error);
          showNotice('No se pudo mover la carpeta a la papelera.');
          return;
        }
      }

      await adapter.deleteFolder(folderPath);
      setFolders((prev) => prev.filter((f) => f !== folderPath && !f.startsWith(`${folderPath}/`)));
      const currentNotes = notesRef.current;
      const deletedPaths = currentNotes
        .filter((n) => n.path.startsWith(`${folderPath}/`))
        .map((n) => n.path);
      const nextNotes = currentNotes.filter((n) => !n.path.startsWith(`${folderPath}/`));
      notesRef.current = nextNotes;
      setNotes(nextNotes);
      deletedPaths.forEach((p) => closeTab(`note:${p}`));
    },
    [closeTab, restoreTrashEntry, settings.confirmBeforeDelete, showNotice]
  );

  const convertUnlinkedMention = useCallback(
    async (sourcePath: string, targetTitle: string, lineNum: number, matchedText: string) => {
      await flushDraftRef.current(sourcePath);
      const source = notesRef.current.find((n) => n.path === sourcePath);
      if (!source) return;
      const lines = source.body.split(/\r?\n/);
      const idx = lineNum - 1;
      if (idx < 0 || idx >= lines.length) return;

      const escaped = escapeRegExp(matchedText);
      const regex = new RegExp(`\\b(${escaped})\\b`);
      const resolvedTarget = createNoteResolver(notesRef.current)(targetTitle);
      const linkTarget =
        settings.linkFormat === 'relative' && resolvedTarget
          ? resolvedTarget.path.replace(/\.md$/i, '')
          : targetTitle;
      const replacement =
        matchedText.toLowerCase() === targetTitle.toLowerCase()
          ? `[[${linkTarget}]]`
          : `[[${linkTarget}|${matchedText}]]`;

      lines[idx] = lines[idx].replace(regex, replacement);
      const nextBody = lines.join('\n');
      const nextRaw = serializeMarkdownWithFrontmatter(source.frontmatter, nextBody);
      await updateNoteContentRef.current(sourcePath, nextRaw);
      showNotice(`Enlazado [[${linkTarget}]] en "${source.name}".`);
    },
    [settings.linkFormat, showNotice]
  );

  const upsertStoryline = useCallback(
    async (storyline: Storyline) => {
      const next = storylines.some((s) => s.id === storyline.id)
        ? storylines.map((s) => (s.id === storyline.id ? storyline : s))
        : [...storylines, storyline];
      setStorylines(next);
      await adapterRef.current.saveStorylines(next);
      eventBusRef.current.emit('storyline:updated', { storylineId: storyline.id });
    },
    [storylines]
  );

  const deleteStoryline = useCallback(
    async (id: string) => {
      const next = storylines.filter((s) => s.id !== id);
      setStorylines(next);
      await adapterRef.current.saveStorylines(next);
    },
    [storylines]
  );

  const { scenes, storyBible } = useMemo(() => deriveStoryData(notes), [notes]);

  const reorderScene = useCallback(
    async (scenePath: string, direction: 'up' | 'down') => {
      const idx = scenes.findIndex((s) => s.path === scenePath);
      if (idx < 0) return;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= scenes.length) return;

      const current = scenes[idx];
      const neighbor = scenes[swapIdx];
      await updateNoteFrontmatter(current.path, { sceneOrder: neighbor.order });
      await updateNoteFrontmatter(neighbor.path, { sceneOrder: current.order });
    },
    [scenes, updateNoteFrontmatter]
  );

  const connectLocalFolderVault = useCallback(async () => {
    if (!FileSystemAccessAdapter.isSupported()) {
      showNotice(
        isDesktop
          ? 'La bóveda nativa no está disponible. Revisa los permisos de la carpeta.'
          : 'Tu navegador no soporta File System Access API. Usa Chrome o Edge en escritorio.'
      );
      return;
    }
    try {
      const fsAdapter = await FileSystemAccessAdapter.pickDirectory();
      await flushAllDraftsRef.current();
      detachWatcher();
      adapterRef.current.dispose?.();
      adapterRef.current = fsAdapter;
      await hydrateFromAdapter(fsAdapter);
      showNotice(`Bóveda conectada a carpeta local: ${fsAdapter.label}`);
    } catch {
      // User cancelled picker
    }
  }, [detachWatcher, hydrateFromAdapter, isDesktop]);

  const revealEntry = useCallback(async (path: string) => {
    const adapter = adapterRef.current;
    if (!adapter.revealEntry) {
      showNotice('Revelar en el sistema solo está disponible en la aplicación de escritorio.');
      return;
    }
    try {
      await adapter.revealEntry(path);
    } catch (error) {
      console.error('Pencil: no se pudo revelar el archivo', error);
      showNotice('No se pudo abrir el gestor de archivos del sistema.');
    }
  }, [showNotice]);

  const chooseVaultFolder = useCallback(async () => {
    if (isDesktop) {
      try {
        const selected = await pickVaultFolder();
        if (!selected) return;
        await activateVaultRoot(selected);
        showNotice(`Bóveda abierta en ${selected}`);
      } catch (error) {
        console.error('Pencil: no se pudo cambiar la carpeta de la bóveda', error);
        showNotice('No se pudo cambiar la carpeta de la bóveda.');
      }
      return;
    }
    await connectLocalFolderVault();
  }, [activateVaultRoot, connectLocalFolderVault, isDesktop]);

  const resetDemoVault = useCallback(async () => {
    const adapter = adapterRef.current;
    if (!adapter.resetToSeed) {
      showNotice('El almacenamiento activo no permite restaurar la bóveda de ejemplo.');
      return;
    }
    await flushAllDraftsRef.current();
    await adapter.resetToSeed(await loadSeedVault());
    await hydrateFromAdapter(adapter);
    showNotice('Bóveda restaurada al contenido de ejemplo inicial.');
  }, [hydrateFromAdapter]);

  const buildBackupPayload = useCallback(
    () =>
      JSON.stringify(
        {
          app: 'Pencil',
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          vaultDisplayName: settings.vaultDisplayName,
          storylines,
          folders,
          files: notes.map((n) => ({ path: n.path, rawContent: n.rawContent })),
        },
        null,
        2
      ),
    [folders, notes, settings.vaultDisplayName, storylines]
  );

  const exportVaultJson = useCallback(async () => {
    const payload = buildBackupPayload();
    const fileName = `pencil-backup-${new Date().toISOString().slice(0, 10)}.json`;

    if (isDesktop) {
      try {
        const target = await pickBackupToSave(fileName);
        if (!target) return;
        await writeBackupFile(target, payload);
        showNotice('Respaldo completo guardado en disco.');
        return;
      } catch (error) {
        console.error('Pencil: no se pudo guardar el respaldo', error);
        showNotice('No se pudo guardar el respaldo.');
        return;
      }
    }

    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('Respaldo completo de la bóveda descargado (.json).');
  }, [buildBackupPayload, isDesktop]);

  const importVaultJson = useCallback(async () => {
    let raw: string | null = null;
    if (isDesktop) {
      try {
        const source = await pickBackupToOpen();
        if (!source) return;
        raw = await readBackupFile(source);
      } catch (error) {
        console.error('Pencil: no se pudo leer el respaldo', error);
        showNotice('No se pudo leer el archivo de respaldo.');
        return;
      }
    } else {
      raw = await pickBackupInBrowser();
    }
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as {
        files?: Array<{ path?: string; rawContent?: string }>;
        folders?: string[];
        storylines?: Storyline[];
      };
      if (!Array.isArray(parsed.files)) {
        throw new Error('El respaldo no contiene una lista de archivos válida.');
      }
      const snapshot: VaultSnapshot = {
        files: parsed.files
          .filter((file): file is { path: string; rawContent: string } =>
            typeof file.path === 'string' && typeof file.rawContent === 'string'
          )
          .map((file) => ({ path: file.path, rawContent: file.rawContent, updatedAt: Date.now() })),
        folders: Array.isArray(parsed.folders) ? parsed.folders : [],
        storylines: (Array.isArray(parsed.storylines) ? parsed.storylines : [])
          .filter((storyline): storyline is Storyline =>
            Boolean(storyline) && typeof storyline.id === 'string'
          )
          .map((storyline) => ({
            id: storyline.id,
            name: storyline.name || storyline.id,
            color: storyline.color || '#7C3AED',
            description: storyline.description || '',
            characters: Array.isArray(storyline.characters) ? storyline.characters : [],
            createdAt: storyline.createdAt || Date.now(),
          })),
      };
      if (!snapshot.files.length) {
        throw new Error('El respaldo no contiene notas.');
      }

      await flushAllDraftsRef.current();
      const adapter = adapterRef.current;
      if (adapter.resetToSeed) {
        await adapter.resetToSeed(snapshot);
      } else {
        for (const file of snapshot.files) {
          await adapter.saveFile(file.path, file.rawContent);
        }
        await adapter.saveStorylines(snapshot.storylines);
      }
      await hydrateFromAdapter(adapter);
      showNotice(`Respaldo importado: ${snapshot.files.length} notas restauradas.`);
    } catch (error) {
      console.error('Pencil: respaldo no válido', error);
      showNotice(`No se pudo importar el respaldo: ${String(error)}`);
    }
  }, [hydrateFromAdapter, isDesktop]);

  const addKeychainEntry = useCallback(
    async (draft: KeychainDraft) => {
      if (!isDesktop) {
        showNotice('El llavero del sistema solo está disponible en la aplicación de escritorio.');
        return;
      }
      const name = draft.name.trim();
      const secret = draft.secret.trim();
      if (!name || !secret) return;
      const id = newKeychainId();
      try {
        await storeSecret(id, secret);
        updateSettings({
          keychainEntries: [
            ...settings.keychainEntries,
            {
              id,
              name,
              scope: draft.scope.trim() || 'Pencil',
              valuePreview: maskSecret(secret),
              createdAt: Date.now(),
            },
          ],
        });
        showNotice(`Secreto "${name}" guardado en el llavero del sistema.`);
      } catch (error) {
        console.error('Pencil: no se pudo guardar el secreto', error);
        showNotice('No se pudo guardar el secreto en el llavero del sistema.');
      }
    },
    [isDesktop, settings.keychainEntries, updateSettings]
  );

  const deleteKeychainEntry = useCallback(
    async (id: string) => {
      try {
        if (isDesktop) await deleteSecret(id);
      } catch (error) {
        console.error('Pencil: no se pudo borrar el secreto del llavero', error);
      }
      updateSettings({
        keychainEntries: settings.keychainEntries.filter((entry) => entry.id !== id),
      });
      showNotice('Entrada eliminada del llavero.');
    },
    [isDesktop, settings.keychainEntries, updateSettings]
  );

  const copyKeychainSecret = useCallback(
    async (id: string) => {
      if (!isDesktop) {
        showNotice('El llavero del sistema solo está disponible en la aplicación de escritorio.');
        return;
      }
      try {
        const secret = await readSecret(id);
        await navigator.clipboard.writeText(secret);
        showNotice('Secreto copiado al portapapeles.');
      } catch (error) {
        console.error('Pencil: no se pudo leer el secreto', error);
        showNotice('No se pudo leer el secreto del llavero.');
      }
    },
    [isDesktop]
  );

  // Register built-in Obsidian-style plugins once
  const actionsRef = useRef({
    createQuickNote: () => {},
    createNewScene: () => {},
    createDailyNote: () => {},
    openRandomNote: () => {},
    openGraph: () => {},
    openStorylines: () => {},
    toggleTheme: () => {},
    toggleSplitView: () => {},
    toggleFocusMode: () => {},
    openQuickSwitcher: () => {},
    openTasksPanel: () => {},
    toggleActiveBookmark: () => {},
    duplicateActiveNote: () => {},
    revealActiveNote: () => {},
    createFromTemplate: (_templateId: string) => {},
    goBack: () => {},
    goForward: () => {},
  });

  actionsRef.current = {
    createQuickNote: () => void createNote({ name: 'Nueva Nota' }),
    createNewScene: () => void createNote({ folder: '01-Novela-Meridiano/Escenas', name: 'Nueva Escena', kind: 'scene' }),
    createDailyNote: () => void createDailyNote(),
    openRandomNote,
    openGraph: () => openTab({ type: 'graph' }),
    openStorylines: () => openTab({ type: 'storylines' }),
    toggleTheme: toggleDarkMode,
    toggleSplitView,
    toggleFocusMode,
    openQuickSwitcher,
    openTasksPanel: () => {
      setLeftPanelMode('tasks');
      setLeftSidebarOpen(true);
    },
    toggleActiveBookmark: () => {
      const tab = tabsRef.current.find((item) => item.id === activeTabIdRef.current);
      if (tab?.payload.type === 'note') toggleBookmark(tab.payload.path, 'note');
    },
    duplicateActiveNote: () => {
      const tab = tabsRef.current.find((item) => item.id === activeTabIdRef.current);
      if (tab?.payload.type === 'note') void duplicateNote(tab.payload.path);
    },
    revealActiveNote: () => {
      const tab = tabsRef.current.find((item) => item.id === activeTabIdRef.current);
      if (tab?.payload.type === 'note') void revealEntry(tab.payload.path);
    },
    createFromTemplate: (templateId: string) => {
      void createNoteFromTemplate(templateId as NoteTemplateId);
    },
    goBack,
    goForward,
  };

  useEffect(() => {
    const registry = registryRef.current;
    const unsub = registry.subscribeCommands(() => {
      setCommands(registry.getCommands());
    });

    const builtIns = createBuiltInPlugins({
      createQuickNote: () => actionsRef.current.createQuickNote(),
      createNewScene: () => actionsRef.current.createNewScene(),
      createDailyNote: () => actionsRef.current.createDailyNote(),
      openRandomNote: () => actionsRef.current.openRandomNote(),
      openGraph: () => actionsRef.current.openGraph(),
      openStorylines: () => actionsRef.current.openStorylines(),
      toggleTheme: () => actionsRef.current.toggleTheme(),
      toggleSplitView: () => actionsRef.current.toggleSplitView(),
      toggleFocusMode: () => actionsRef.current.toggleFocusMode(),
      openQuickSwitcher: () => actionsRef.current.openQuickSwitcher(),
      openTasksPanel: () => actionsRef.current.openTasksPanel(),
      toggleActiveBookmark: () => actionsRef.current.toggleActiveBookmark(),
      duplicateActiveNote: () => actionsRef.current.duplicateActiveNote(),
      revealActiveNote: () => actionsRef.current.revealActiveNote(),
      createFromTemplate: (templateId) => actionsRef.current.createFromTemplate(templateId),
      goBack: () => actionsRef.current.goBack(),
      goForward: () => actionsRef.current.goForward(),
    });
    builtIns.forEach((p) => registry.registerPlugin(p));
    setCommands(registry.getCommands());

    return () => unsub();
  }, []);

  // Global keyboard shortcuts. Command shortcuts are user-configurable in
  // Preferencias → Atajos; the palette and settings toggles stay fixed.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      const matchedCommand = commands.find((command) => {
        const shortcut = settings.customShortcuts[command.id] ?? command.shortcut;
        return shortcut ? matchesShortcut(e, shortcut) : false;
      });
      if (matchedCommand) {
        e.preventDefault();
        void matchedCommand.execute();
        return;
      }

      if (mod && (e.key.toLowerCase() === 'p' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        if (commandPaletteOpen) {
          setCommandPaletteOpen(false);
        } else {
          setCommandPaletteMode('all');
          setCommandPaletteOpen(true);
        }
      } else if (mod && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((open) => !open);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((value) => !value);
      } else if (e.key === 'Escape' && focusMode) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commands, settings.customShortcuts, focusMode, commandPaletteOpen, setCommandPaletteOpen]);

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const splitTab = splitTabId ? tabs.find((t) => t.id === splitTabId) : undefined;

  const activeNote =
    activeTab?.payload.type === 'note'
      ? notes.find((n) => n.path === (activeTab.payload as { type: 'note'; path: string }).path)
      : undefined;

  const splitNote =
    splitTab?.payload.type === 'note'
      ? notes.find((n) => n.path === (splitTab.payload as { type: 'note'; path: string }).path)
      : undefined;

  const value = useMemo<VaultContextValue>(
    () => ({
      ready,
      adapterLabel: adapterInfo.label,
      adapterKind: adapterInfo.kind,
      vaultRoot,
      isDesktop,
      needsVaultSetup,
      defaultVaultRoot,
      finishFirstRun,
      chooseVaultFolder,
      notes,
      folders,
      storylines,
      scenes,
      storyBible,
      tabs,
      activeTabId,
      splitTabId,
      editorMode,
      setEditorMode,
      toggleSplitView,
      leftPanelMode,
      setLeftPanelMode,
      leftSidebarOpen,
      setLeftSidebarOpen,
      rightSidebarOpen,
      setRightSidebarOpen,
      focusMode,
      toggleFocusMode,
      sessionWords,
      editorFocusRequest,
      requestEditorFocus,
      darkMode,
      toggleDarkMode,
      commandPaletteOpen,
      setCommandPaletteOpen,
      commandPaletteMode,
      openQuickSwitcher,
      settingsOpen,
      setSettingsOpen,
      settingsSection,
      setSettingsSection,
      settings,
      updateSettings,
      applyTheme,
      resetSettings,
      historySnapshots,
      refreshHistory,
      restoreHistorySnapshot,
      saveHistorySnapshotNow,
      clearHistory,
      createDailyNote,
      commands,
      pluginRegistry: registryRef.current,
      notice,
      noticeAction,
      showNotice,
      clearNotice,
      keychainAvailable: isDesktop,
      addKeychainEntry,
      deleteKeychainEntry,
      copyKeychainSecret,
      activeNote,
      splitNote,
      openTab,
      openNoteByTarget,
      closeTab,
      closeOtherTabs,
      reorderTabs,
      togglePinTab,
      setActiveTabId,
      setSplitTabId,
      canGoBack: navFlags.canGoBack,
      canGoForward: navFlags.canGoForward,
      goBack,
      goForward,
      bookmarks: settings.bookmarks,
      isBookmarked,
      toggleBookmark,
      toggleTaskAtLine,
      openRandomNote,
      updateNoteContent,
      stageDraft,
      flushDraft,
      flushAllDrafts,
      updateNoteFrontmatter,
      createNote,
      createNoteFromTemplate,
      saveImageAttachment,
      renameNote,
      moveNoteToFolder,
      deleteNote,
      duplicateNote,
      createFolder,
      renameFolder,
      deleteFolder,
      trashEntries,
      refreshTrash,
      restoreTrashEntry,
      emptyTrash: emptyTrashAction,
      revealEntry,
      convertUnlinkedMention,
      upsertStoryline,
      deleteStoryline,
      reorderScene,
      connectLocalFolderVault,
      resetDemoVault,
      exportVaultJson,
      importVaultJson,
    }),
    [
      ready,
      adapterInfo.label,
      adapterInfo.kind,
      vaultRoot,
      isDesktop,
      needsVaultSetup,
      defaultVaultRoot,
      finishFirstRun,
      chooseVaultFolder,
      notes,
      folders,
      storylines,
      scenes,
      storyBible,
      tabs,
      activeTabId,
      splitTabId,
      editorMode,
      setEditorMode,
      toggleSplitView,
      leftPanelMode,
      setLeftPanelMode,
      leftSidebarOpen,
      setLeftSidebarOpen,
      rightSidebarOpen,
      setRightSidebarOpen,
      focusMode,
      toggleFocusMode,
      sessionWords,
      editorFocusRequest,
      requestEditorFocus,
      darkMode,
      toggleDarkMode,
      commandPaletteOpen,
      setCommandPaletteOpen,
      commandPaletteMode,
      openQuickSwitcher,
      settingsOpen,
      setSettingsOpen,
      settingsSection,
      setSettingsSection,
      settings,
      updateSettings,
      applyTheme,
      resetSettings,
      historySnapshots,
      refreshHistory,
      restoreHistorySnapshot,
      saveHistorySnapshotNow,
      clearHistory,
      createDailyNote,
      commands,
      notice,
      noticeAction,
      showNotice,
      clearNotice,
      addKeychainEntry,
      deleteKeychainEntry,
      copyKeychainSecret,
      activeNote,
      splitNote,
      openTab,
      openNoteByTarget,
      closeTab,
      closeOtherTabs,
      reorderTabs,
      togglePinTab,
      setActiveTabId,
      setSplitTabId,
      navFlags.canGoBack,
      navFlags.canGoForward,
      goBack,
      goForward,
      isBookmarked,
      toggleBookmark,
      toggleTaskAtLine,
      openRandomNote,
      updateNoteContent,
      stageDraft,
      flushDraft,
      flushAllDrafts,
      updateNoteFrontmatter,
      createNote,
      createNoteFromTemplate,
      saveImageAttachment,
      renameNote,
      moveNoteToFolder,
      deleteNote,
      duplicateNote,
      createFolder,
      renameFolder,
      deleteFolder,
      trashEntries,
      refreshTrash,
      restoreTrashEntry,
      emptyTrashAction,
      revealEntry,
      convertUnlinkedMention,
      upsertStoryline,
      deleteStoryline,
      reorderScene,
      connectLocalFolderVault,
      resetDemoVault,
      exportVaultJson,
      importVaultJson,
    ]
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
};

export function useVaultStore(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVaultStore must be used inside VaultProvider');
  }
  return ctx;
}
