export interface CommandDefinition {
  id: string;
  title: string;
  category: 'Navigation' | 'Editor' | 'Vault' | 'Storylines' | 'Plugin' | 'Plantillas';
  shortcut?: string;
  iconName?: string;
  execute: () => void | Promise<void>;
}

export interface PluginContext {
  registerCommand: (command: CommandDefinition) => () => void;
  on: <K extends keyof AppEventMap>(
    event: K,
    handler: (payload: AppEventMap[K]) => void
  ) => () => void;
  emit: <K extends keyof AppEventMap>(event: K, payload: AppEventMap[K]) => void;
  getNotice: (message: string) => void;
}

export interface VaultPlugin {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  enabledByDefault?: boolean;
  onLoad: (ctx: PluginContext) => void;
  onUnload?: () => void;
}

export interface AppEventMap {
  'vault:loaded': { noteCount: number };
  'file:created': { path: string };
  'file:updated': { path: string; wordCount: number };
  'file:renamed': { oldPath: string; newPath: string };
  'file:deleted': { path: string };
  'folder:created': { path: string };
  'storyline:updated': { storylineId: string };
  'editor:open-note': { path: string };
  'ui:notice': { message: string };
}
