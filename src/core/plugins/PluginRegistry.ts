import { EventBus } from '../events/EventBus';
import type { NoteTemplateId } from '../templates/noteTemplates';
import type { AppEventMap, CommandDefinition, PluginContext, VaultPlugin } from '../types/plugin';

export class PluginRegistry {
  private plugins = new Map<string, { plugin: VaultPlugin; enabled: boolean; cleanups: Array<() => void> }>();
  private commands = new Map<string, CommandDefinition>();
  private commandListeners = new Set<() => void>();
  readonly events: EventBus<AppEventMap>;

  constructor(events: EventBus<AppEventMap>) {
    this.events = events;
  }

  registerCommand(command: CommandDefinition): () => void {
    this.commands.set(command.id, command);
    this.notifyCommands();
    return () => {
      this.commands.delete(command.id);
      this.notifyCommands();
    };
  }

  getCommands(): CommandDefinition[] {
    return Array.from(this.commands.values());
  }

  subscribeCommands(listener: () => void): () => void {
    this.commandListeners.add(listener);
    return () => {
      this.commandListeners.delete(listener);
    };
  }

  private notifyCommands(): void {
    this.commandListeners.forEach((fn) => fn());
  }

  registerPlugin(plugin: VaultPlugin): void {
    const enabled = plugin.enabledByDefault ?? true;
    this.plugins.set(plugin.id, { plugin, enabled, cleanups: [] });
    if (enabled) {
      this.enablePlugin(plugin.id);
    }
  }

  enablePlugin(pluginId: string): void {
    const entry = this.plugins.get(pluginId);
    if (!entry) return;
    if (entry.cleanups.length > 0) return;

    const cleanups: Array<() => void> = [];
    const ctx: PluginContext = {
      registerCommand: (cmd) => {
        const unsub = this.registerCommand(cmd);
        cleanups.push(unsub);
        return unsub;
      },
      on: (event, handler) => {
        const unsub = this.events.on(event, handler);
        cleanups.push(unsub);
        return unsub;
      },
      emit: (event, payload) => {
        this.events.emit(event, payload);
      },
      getNotice: (message) => {
        this.events.emit('ui:notice', { message });
      },
    };

    entry.plugin.onLoad(ctx);
    entry.cleanups = cleanups;
    entry.enabled = true;
  }

  disablePlugin(pluginId: string): void {
    const entry = this.plugins.get(pluginId);
    if (!entry) return;
    entry.cleanups.forEach((fn) => fn());
    entry.cleanups = [];
    entry.plugin.onUnload?.();
    entry.enabled = false;
  }

  listPlugins(): Array<{ plugin: VaultPlugin; enabled: boolean }> {
    return Array.from(this.plugins.values()).map(({ plugin, enabled }) => ({
      plugin,
      enabled,
    }));
  }
}

export function createBuiltInPlugins(actions: {
  createQuickNote: () => void;
  createNewScene: () => void;
  createDailyNote: () => void;
  openRandomNote: () => void;
  openGraph: () => void;
  openStorylines: () => void;
  toggleTheme: () => void;
  toggleSplitView: () => void;
  toggleFocusMode: () => void;
  openQuickSwitcher: () => void;
  openTasksPanel: () => void;
  toggleActiveBookmark: () => void;
  duplicateActiveNote: () => void;
  revealActiveNote: () => void;
  createFromTemplate: (templateId: NoteTemplateId) => void;
  goBack: () => void;
  goForward: () => void;
}): VaultPlugin[] {
  return [
    {
      id: 'core-navigation',
      name: 'Navegación y Comandos Base',
      version: '1.0.0',
      description: 'Atajos principales para bóveda, división de paneles y cambio de tema.',
      author: 'Pencil Core',
      enabledByDefault: true,
      onLoad: (ctx) => {
        ctx.registerCommand({
          id: 'vault:new-note',
          title: 'Crear nueva nota Markdown',
          category: 'Vault',
          shortcut: 'Alt+N',
          execute: actions.createQuickNote,
        });
        ctx.registerCommand({
          id: 'vault:daily-note',
          title: 'Abrir la nota diaria de hoy',
          category: 'Vault',
          shortcut: 'Ctrl+Shift+D',
          execute: actions.createDailyNote,
        });
        ctx.registerCommand({
          id: 'vault:random-note',
          title: 'Abrir una nota al azar',
          category: 'Vault',
          shortcut: 'Ctrl+Alt+R',
          execute: actions.openRandomNote,
        });
        ctx.registerCommand({
          id: 'vault:toggle-bookmark',
          title: 'Añadir o quitar la nota activa de marcadores',
          category: 'Vault',
          shortcut: 'Ctrl+Alt+B',
          execute: actions.toggleActiveBookmark,
        });
        ctx.registerCommand({
          id: 'editor:toggle-split',
          title: 'Alternar vista dividida (Split Pane)',
          category: 'Editor',
          shortcut: 'Ctrl+\\',
          execute: actions.toggleSplitView,
        });
        ctx.registerCommand({
          id: 'editor:duplicate-note',
          title: 'Duplicar la nota activa',
          category: 'Editor',
          execute: actions.duplicateActiveNote,
        });
        ctx.registerCommand({
          id: 'editor:reveal-note',
          title: 'Revelar la nota activa en el sistema',
          category: 'Editor',
          execute: actions.revealActiveNote,
        });
        ctx.registerCommand({
          id: 'nav:quick-switcher',
          title: 'Selector rápido de notas',
          category: 'Navigation',
          shortcut: 'Ctrl+O',
          execute: actions.openQuickSwitcher,
        });
        ctx.registerCommand({
          id: 'nav:back',
          title: 'Ir a la pestaña anterior',
          category: 'Navigation',
          shortcut: 'Alt+ArrowLeft',
          execute: actions.goBack,
        });
        ctx.registerCommand({
          id: 'nav:forward',
          title: 'Ir a la pestaña siguiente',
          category: 'Navigation',
          shortcut: 'Alt+ArrowRight',
          execute: actions.goForward,
        });
        ctx.registerCommand({
          id: 'nav:open-tasks',
          title: 'Abrir el panel de tareas',
          category: 'Navigation',
          execute: actions.openTasksPanel,
        });
        ctx.registerCommand({
          id: 'nav:open-graph',
          title: 'Abrir Grafo de Conocimiento',
          category: 'Navigation',
          shortcut: 'Ctrl+G',
          execute: actions.openGraph,
        });
        ctx.registerCommand({
          id: 'ui:toggle-focus',
          title: 'Alternar modo enfoque',
          category: 'Vault',
          shortcut: 'Ctrl+Shift+F',
          execute: actions.toggleFocusMode,
        });
        ctx.registerCommand({
          id: 'ui:toggle-theme',
          title: 'Alternar modo Claro / Oscuro',
          category: 'Vault',
          execute: actions.toggleTheme,
        });
      },
    },
    {
      id: 'storylines-suite',
      name: 'Storylines Narrative Studio',
      version: '1.0.0',
      description: 'Comandos de escritura narrativa, timeline de escenas y matriz de tramas.',
      author: 'Pencil Storylines',
      enabledByDefault: true,
      onLoad: (ctx) => {
        ctx.registerCommand({
          id: 'storylines:open-studio',
          title: 'Abrir Estudio de Storylines (Timeline y Matriz)',
          category: 'Storylines',
          shortcut: 'Ctrl+Shift+S',
          execute: actions.openStorylines,
        });
        ctx.registerCommand({
          id: 'storylines:new-scene',
          title: 'Crear nueva escena narrativa',
          category: 'Storylines',
          execute: actions.createNewScene,
        });
      },
    },
    {
      id: 'note-templates',
      name: 'Plantillas de Notas',
      version: '1.0.0',
      description: 'Crea notas estructuradas para escenas, personajes, lugares y documentación técnica.',
      author: 'Pencil Core',
      enabledByDefault: true,
      onLoad: (ctx) => {
        ctx.registerCommand({
          id: 'templates:scene',
          title: 'Nueva escena desde plantilla narrativa',
          category: 'Plantillas',
          execute: () => actions.createFromTemplate('scene'),
        });
        ctx.registerCommand({
          id: 'templates:character',
          title: 'Nuevo personaje desde plantilla',
          category: 'Plantillas',
          execute: () => actions.createFromTemplate('character'),
        });
        ctx.registerCommand({
          id: 'templates:location',
          title: 'Nueva ubicación desde plantilla',
          category: 'Plantillas',
          execute: () => actions.createFromTemplate('location'),
        });
        ctx.registerCommand({
          id: 'templates:rule',
          title: 'Nueva regla del mundo desde plantilla',
          category: 'Plantillas',
          execute: () => actions.createFromTemplate('rule'),
        });
        ctx.registerCommand({
          id: 'templates:technical',
          title: 'Nueva nota técnica desde plantilla',
          category: 'Plantillas',
          execute: () => actions.createFromTemplate('technical'),
        });
        ctx.registerCommand({
          id: 'templates:meeting',
          title: 'Nueva acta de reunión desde plantilla',
          category: 'Plantillas',
          execute: () => actions.createFromTemplate('meeting'),
        });
      },
    },
    {
      id: 'writing-cadence',
      name: 'Cadencia de Manuscrito',
      version: '1.0.0',
      description: 'Registra hitos de palabras por sesión cuando editas escenas o notas.',
      author: 'Pencil Plugins',
      enabledByDefault: true,
      onLoad: (ctx) => {
        let lastAnnouncedMilestone = 0;
        ctx.on('file:updated', ({ wordCount }) => {
          if (wordCount >= 500 && Math.floor(wordCount / 500) > lastAnnouncedMilestone) {
            lastAnnouncedMilestone = Math.floor(wordCount / 500);
            ctx.getNotice(`Hito alcanzado en nota activa: ${wordCount} palabras.`);
          }
        });
      },
    },
  ];
}
