import type { VaultThemeId } from '../themes/themes';
import type { EditorViewMode } from './vault';

export type GpuAccelerationPolicy = 'auto' | 'enabled' | 'disabled';

export type SettingsSectionId =
  | 'about'
  | 'appearance'
  | 'interface'
  | 'gpu'
  | 'editor'
  | 'files-links'
  | 'hotkeys'
  | 'keychain'
  | 'core-plugins'
  | 'plugin-canvas'
  | 'plugin-backlinks'
  | 'plugin-daily-notes'
  | 'plugin-command-palette'
  | 'plugin-templates'
  | 'plugin-file-recovery'
  | 'plugin-quick-switcher'
  | 'plugin-sync'
  | 'plugin-page-preview'
  | 'trash';

export interface KeychainEntry {
  id: string;
  name: string;
  scope: string;
  valuePreview: string;
  createdAt: number;
}

export interface FileRecoverySnapshot {
  id: string;
  path: string;
  title: string;
  rawContent: string;
  savedAt: number;
}

export interface HistorySnapshot {
  id: string;
  path: string;
  title: string;
  savedAt: number;
  sizeBytes: number;
}

export interface BookmarkEntry {
  path: string;
  kind: 'note' | 'folder';
  addedAt: number;
}

export interface TrashEntry {
  id: string;
  relativePath: string;
  name: string;
  kind: 'file' | 'folder';
  deletedAt: number;
}

export interface VaultSettings {
  // Acerca de
  vaultDisplayName: string;

  // Apariencia
  themeId: VaultThemeId;
  accentColor: string;
  editorFontSize: number;
  /** Installed family name for the app chrome; empty = bundled Plus Jakarta. */
  uiFontFamily: string;
  /** Base interface text size in px (16 = default); text tokens scale from it. */
  uiFontSize: number;
  proseFontFamily: 'sans' | 'serif';
  readableLineWidth: boolean;

  // Interfaz
  showStatusBar: boolean;
  showInlineTitle: boolean;
  confirmBeforeDelete: boolean;

  // Rendimiento gráfico (Linux/WebKitGTK). Se lee al arrancar; cambiarlo requiere reiniciar.
  gpuAcceleration: GpuAccelerationPolicy;

  // Editor
  defaultViewMode: EditorViewMode;
  autocompleteWikiLinks: boolean;
  autoPairBrackets: boolean;
  spellcheck: boolean;
  tabSize: 2 | 4;

  // Archivos y enlaces
  defaultNewNoteFolder: string;
  autoUpdateLinksOnRename: boolean;
  linkFormat: 'shortest' | 'relative';

  // Atajos personalizados
  customShortcuts: Record<string, string>;

  // Llavero local
  keychainEntries: KeychainEntry[];

  // Marcadores del explorador
  bookmarks: BookmarkEntry[];

  // Ajustes específicos de módulos internos
  graphShowTagsByDefault: boolean;
  graphShowUnresolvedByDefault: boolean;
  backlinksShowUnlinked: boolean;
  backlinksShowContext: boolean;
  dailyNotesFolder: string;
  dailyNotesDateFormat: string;
  dailyWordGoal: number;
  commandPaletteMaxResults: number;
  fileRecoveryEnabled: boolean;
  fileRecoveryIntervalMin: number;
  quickSwitcherIncludeAliases: boolean;
  pagePreviewUseLiterarySerifForScenes: boolean;
  linkPreviewEnabled: boolean;
}

export const DEFAULT_VAULT_SETTINGS: VaultSettings = {
  vaultDisplayName: 'Mi Bóveda',

  themeId: 'default-dark',
  accentColor: '#7C3AED',
  editorFontSize: 14,
  uiFontFamily: '',
  uiFontSize: 16,
  proseFontFamily: 'sans',
  readableLineWidth: true,

  showStatusBar: true,
  showInlineTitle: true,
  confirmBeforeDelete: true,

  gpuAcceleration: 'auto',

  defaultViewMode: 'live',
  autocompleteWikiLinks: true,
  autoPairBrackets: true,
  spellcheck: false,
  tabSize: 2,

  defaultNewNoteFolder: '',
  autoUpdateLinksOnRename: true,
  linkFormat: 'shortest',

  customShortcuts: {},

  keychainEntries: [],

  bookmarks: [],

  graphShowTagsByDefault: true,
  graphShowUnresolvedByDefault: false,
  backlinksShowUnlinked: true,
  backlinksShowContext: true,
  dailyNotesFolder: '00-Diario',
  dailyNotesDateFormat: 'YYYY-MM-DD',
  dailyWordGoal: 500,
  commandPaletteMaxResults: 14,
  fileRecoveryEnabled: true,
  fileRecoveryIntervalMin: 5,
  quickSwitcherIncludeAliases: true,
  pagePreviewUseLiterarySerifForScenes: true,
  linkPreviewEnabled: true,
};
