import React, { useEffect, useMemo, useState } from 'react';
import {
  AppWindow,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Command,
  Copy,
  Cpu,
  Eye,
  FileCode2,
  FolderOpen,
  HardDrive,
  History,
  Info,
  KeyRound,
  Keyboard,
  LayoutGrid,
  Link2,
  Monitor,
  Palette,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { VAULT_THEMES } from '../../core/themes/themes';
import { clampUiFontSize, MAX_UI_FONT_SIZE, MIN_UI_FONT_SIZE } from '../../core/fonts';
import { getGpuInfo, type GpuInfo } from '../../core/storage/native';
import { NOTE_TEMPLATES } from '../../core/templates/noteTemplates';
import type { GpuAccelerationPolicy, SettingsSectionId } from '../../core/types/settings';
import { useVaultStore } from '../../state/useVaultStore';
import { FontPicker } from './FontPicker';

interface NavItem {
  id: SettingsSectionId;
  label: string;
  group: 'Opciones' | 'Complementos principales';
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'about', label: 'Acerca de', group: 'Opciones', icon: Info, keywords: 'version boveda carpeta llavero ayuda avanzado tauri' },
  { id: 'appearance', label: 'Apariencia', group: 'Opciones', icon: Palette, keywords: 'tema oscuro claro acento color fuente tipografia letra tamano tamaño sistema matrix neonwave verde azul nord dracula' },
  { id: 'interface', label: 'Interfaz', group: 'Opciones', icon: Monitor, keywords: 'barra estado pestanas titulo confirmacion' },
  { id: 'gpu', label: 'Rendimiento GPU', group: 'Opciones', icon: Cpu, keywords: 'gpu grafico aceleracion compositing webkit render software hardware tarjeta video' },
  { id: 'editor', label: 'Editor', group: 'Opciones', icon: PenTool, keywords: 'autocompletar corchetes ortografia tabulacion modo vista' },
  { id: 'files-links', label: 'Archivos y enlaces', group: 'Opciones', icon: FolderOpen, keywords: 'carpeta enlaces formato renombrar wikilinks' },
  { id: 'hotkeys', label: 'Atajos de teclado', group: 'Opciones', icon: Keyboard, keywords: 'comandos teclas ctrl shortcuts' },
  { id: 'keychain', label: 'Llavero', group: 'Opciones', icon: KeyRound, keywords: 'llavero secretos claves keyring contrasenas' },
  { id: 'trash', label: 'Papelera', group: 'Opciones', icon: Trash2, keywords: 'papelera eliminar restaurar deshacer' },
  { id: 'core-plugins', label: 'Módulos internos', group: 'Opciones', icon: LayoutGrid, keywords: 'plugins internos modulos' },

  { id: 'plugin-canvas', label: 'Grafo', group: 'Complementos principales', icon: AppWindow, keywords: 'grafo nodos etiquetas enlaces visualizacion' },
  { id: 'plugin-backlinks', label: 'Enlaces entrantes', group: 'Complementos principales', icon: Link2, keywords: 'backlinks menciones contexto' },
  { id: 'plugin-daily-notes', label: 'Notas diarias', group: 'Complementos principales', icon: CalendarDays, keywords: 'diario fecha plantilla' },
  { id: 'plugin-command-palette', label: 'Paleta de comandos', group: 'Complementos principales', icon: Command, keywords: 'comandos ctrl+p busqueda' },
  { id: 'plugin-templates', label: 'Plantillas', group: 'Complementos principales', icon: FileCode2, keywords: 'templates escenas fichas' },
  { id: 'plugin-file-recovery', label: 'Recuperación de archivos', group: 'Complementos principales', icon: History, keywords: 'instantaneas snapshots historial restaurar' },
  { id: 'plugin-quick-switcher', label: 'Selector rápido', group: 'Complementos principales', icon: Search, keywords: 'abrir rapido nota alias ctrl+o' },
  { id: 'plugin-sync', label: 'Almacenamiento', group: 'Complementos principales', icon: HardDrive, keywords: 'carpeta local tauri respaldo importar exportar' },
  { id: 'plugin-page-preview', label: 'Vista previa', group: 'Complementos principales', icon: Eye, keywords: 'lectura prosa serif hover enlaces preview' },
];

const ACCENT_PRESETS = [
  { label: 'Violeta', value: '#7C3AED' },
  { label: 'Azul', value: '#2563EB' },
  { label: 'Cobalto', value: '#3B82F6' },
  { label: 'Matrix', value: '#22C55E' },
  { label: 'Esmeralda', value: '#10B981' },
  { label: 'Neonwave', value: '#E879F9' },
  { label: 'Nord Frost', value: '#88C0D0' },
  { label: 'Dracula', value: '#BD93F9' },
  { label: 'Ámbar', value: '#D97706' },
];

const CORE_PLUGIN_LABELS: Array<{
  title: string;
  desc: string;
  sectionId: SettingsSectionId;
}> = [
  { title: 'Grafo de Conocimiento', desc: 'Visualización interactiva de nodos, enlaces y etiquetas.', sectionId: 'plugin-canvas' },
  { title: 'Enlaces entrantes', desc: 'Muestra backlinks y menciones sin enlazar en el inspector.', sectionId: 'plugin-backlinks' },
  { title: 'Notas diarias', desc: 'Crea o abre una nota diaria fechada automáticamente.', sectionId: 'plugin-daily-notes' },
  { title: 'Paleta de comandos', desc: 'Acceso rápido por teclado a comandos y notas.', sectionId: 'plugin-command-palette' },
  { title: 'Plantillas', desc: 'Inserta estructuras para escenas, personajes y notas técnicas.', sectionId: 'plugin-templates' },
  { title: 'Recuperación de archivos', desc: 'Guarda instantáneas locales automáticas para revertir cambios.', sectionId: 'plugin-file-recovery' },
  { title: 'Selector rápido', desc: 'Navega al instante entre notas y alias.', sectionId: 'plugin-quick-switcher' },
  { title: 'Almacenamiento y respaldos', desc: 'Gestiona la carpeta local y el respaldo JSON.', sectionId: 'plugin-sync' },
  { title: 'Vista previa', desc: 'Renderizado tipográfico para prosa y documentación.', sectionId: 'plugin-page-preview' },
];

function ToggleSwitch({
  checked,
  onChange,
  accentColor,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  accentColor: string;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      style={checked ? { backgroundColor: accentColor } : undefined}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked ? '' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 pr-4">
        <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">{title}</div>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            {description}
          </p>
        )}
      </div>
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </div>
  );
}

export const SettingsModal: React.FC = () => {
  const {
    settingsOpen,
    setSettingsOpen,
    settingsSection,
    setSettingsSection,
    settings,
    updateSettings,
    applyTheme,
    resetSettings,
    darkMode,
    toggleDarkMode,
    setEditorMode,
    folders,
    commands,
    historySnapshots,
    refreshHistory,
    restoreHistorySnapshot,
    clearHistory,
    trashEntries,
    refreshTrash,
    restoreTrashEntry,
    emptyTrash,
    createDailyNote,
    createNoteFromTemplate,
    adapterLabel,
    adapterKind,
    vaultRoot,
    isDesktop,
    chooseVaultFolder,
    exportVaultJson,
    importVaultJson,
    resetDemoVault,
    keychainAvailable,
    addKeychainEntry,
    deleteKeychainEntry,
    copyKeychainSecret,
    openTab,
  } = useVaultStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [hotkeyFilter, setHotkeyFilter] = useState('');
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScope, setNewKeyScope] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [gpuInfo, setGpuInfo] = useState<GpuInfo | null>(null);
  const [gpuError, setGpuError] = useState<string | null>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    void refreshHistory();
    void refreshTrash();
  }, [settingsOpen, refreshHistory, refreshTrash]);

  useEffect(() => {
    if (!settingsOpen || settingsSection !== 'gpu' || !isDesktop) return;
    let cancelled = false;
    setGpuError(null);
    void getGpuInfo(settings.gpuAcceleration)
      .then((info) => {
        if (!cancelled) setGpuInfo(info);
      })
      .catch((error) => {
        if (!cancelled) setGpuError(String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [settingsOpen, settingsSection, settings.gpuAcceleration, isDesktop]);

  const filteredNavItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return NAV_ITEMS;
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  if (!settingsOpen) return null;

  const optionItems = filteredNavItems.filter((i) => i.group === 'Opciones');
  const pluginItems = filteredNavItems.filter((i) => i.group === 'Complementos principales');

  const handleAddKeychainEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim() || !newKeyValue.trim()) return;
    await addKeychainEntry({
      name: newKeyName,
      scope: newKeyScope,
      secret: newKeyValue,
    });
    setNewKeyName('');
    setNewKeyScope('');
    setNewKeyValue('');
  };

  const renderSection = () => {
    switch (settingsSection) {
      case 'about':
        return (
          <div className="space-y-6">
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <SettingRow
                title="Pencil 1.0.0 · Aplicación local"
                description={`Bóveda activa: ${settings.vaultDisplayName} · Motor: ${adapterLabel}`}
              />

              <SettingRow
                title="Ubicación de la bóveda"
                description={vaultRoot ?? 'Selecciona una carpeta para guardar tus notas Markdown.'}
              >
                <button
                  type="button"
                  onClick={() => void chooseVaultFolder()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>{isDesktop ? 'Cambiar carpeta' : 'Conectar carpeta'}</span>
                </button>
              </SettingRow>

              <SettingRow
                title="Obtener ayuda"
                description="Abre la nota de bienvenida con guía de Markdown y flujo de trabajo."
              >
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    openTab({
                      type: 'note',
                      path: '00-Arquitectura/Bienvenida y Flujo de Trabajo.md',
                    });
                  }}
                  className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Abrir
                </button>
              </SettingRow>
            </div>

            <div>
              <h3 className="mb-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Bóveda y Respaldo
              </h3>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                <SettingRow
                  title="Nombre de la bóveda"
                  description="Etiqueta mostrada en preferencias y exportaciones."
                >
                  <input
                    type="text"
                    value={settings.vaultDisplayName}
                    onChange={(e) => updateSettings({ vaultDisplayName: e.target.value })}
                    className="w-44 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </SettingRow>

                <SettingRow
                  title="Respaldo portátil en JSON"
                  description="Exporta todas las notas Markdown, carpetas y Storylines en un único archivo."
                >
                  <button
                    type="button"
                    onClick={exportVaultJson}
                    className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    Exportar
                  </button>
                </SettingRow>
              </div>
            </div>

            <div>
              <h3 className="mb-1 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Avanzado
              </h3>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                <SettingRow
                  title="Restablecer todas las preferencias"
                  description="Devuelve toda la configuración de editor, apariencia y plugins a sus valores iniciales."
                >
                  <button
                    type="button"
                    onClick={resetSettings}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restablecer</span>
                  </button>
                </SettingRow>
              </div>
            </div>
          </div>
        );

      case 'gpu':
        return (
          <div className="space-y-5">
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <SettingRow
                title="Política de aceleración gráfica"
                description="Automático usa la GPU cuando detecta una dedicada y renderiza por software si solo hay integrada o ninguna. En Linux el cambio se aplica al reiniciar Pencil."
              >
                <select
                  value={settings.gpuAcceleration}
                  onChange={(e) =>
                    updateSettings({
                      gpuAcceleration: e.target.value as GpuAccelerationPolicy,
                    })
                  }
                  className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  <option value="auto">Automático (recomendado)</option>
                  <option value="enabled">Aceleración activada</option>
                  <option value="disabled">Render por software</option>
                </select>
              </SettingRow>

              {isDesktop && gpuInfo && (
                <>
                  <SettingRow
                    title="Estado actual"
                    description={gpuInfo.reason}
                  >
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                        gpuInfo.accelerationEnabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-zinc-200/70 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {gpuInfo.accelerationEnabled ? 'GPU activada' : 'Render por software'}
                    </span>
                  </SettingRow>

                  <SettingRow
                    title="Aplicado en esta sesión"
                    description={
                      gpuInfo.restartRequired
                        ? 'La política guardada difiere de la que se aplicó al arrancar. Reinicia Pencil para aplicarla.'
                        : 'La sesión actual coincide con la política seleccionada.'
                    }
                  >
                    <span className="font-mono-code text-[11px] text-zinc-600 dark:text-zinc-300">
                      {gpuInfo.appliedAcceleration ? 'acelerada' : 'software'} ·{' '}
                      {gpuInfo.platform}
                    </span>
                  </SettingRow>

                  <SettingRow
                    title="Hardware detectado"
                    description={
                      gpuInfo.devices.length > 0
                        ? gpuInfo.devices
                            .map(
                              (device) =>
                                `${device.name} (${device.driver || 'sin driver'})${
                                  device.dedicated ? ' · dedicada' : ' · integrada'
                                }`
                            )
                            .join(' | ')
                        : 'No se detectaron GPUs PCI de salida gráfica.'
                    }
                  >
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {gpuInfo.hasDedicatedGpu
                        ? 'Dedicada presente'
                        : gpuInfo.hasIntegratedGpu
                          ? 'Solo integrada'
                          : 'Sin GPU'}
                    </span>
                  </SettingRow>
                </>
              )}

              {isDesktop && gpuError && (
                <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                  No se pudo consultar el estado gráfico: {gpuError}
                </div>
              )}

              {!isDesktop && (
                <p className="py-4 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  La detección y la política de GPU se aplican en la aplicación de escritorio
                  (Tauri/WebKitGTK). En la vista web del navegador se usa el render del propio
                  navegador.
                </p>
              )}
            </div>

            {gpuInfo?.restartRequired && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                Hay un cambio pendiente de aceleración gráfica. Cierra y vuelve a abrir Pencil
                para aplicarlo.
              </div>
            )}

            {gpuInfo?.envOverride && (
              <div className="rounded-md border border-zinc-200 bg-stone-50 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
                La política está forzada por variable de entorno:{' '}
                <code className="font-mono-code">PENCIL_GPU_ACCEL</code> ={' '}
                <code className="font-mono-code">{gpuInfo.envOverride}</code>.
              </div>
            )}
          </div>
        );

      case 'appearance':
        return (
          <div className="space-y-6">
            <div>
              <div className="mb-3">
                <h3 className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                  Temas locales
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Cambia la paleta completa de lienzo, paneles, bordes y contraste al instante.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {VAULT_THEMES.map((theme) => {
                  const selected = settings.themeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => applyTheme(theme.id)}
                      className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                        selected
                          ? 'border-blue-500 bg-blue-500/8 dark:bg-blue-500/12'
                          : 'border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {theme.name}
                          </span>
                          {selected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                          )}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          {theme.description}
                        </p>
                      </div>

                      {/* Mini Theme Preview Swatch */}
                      <div
                        className="flex h-10 w-14 shrink-0 overflow-hidden rounded border"
                        style={{
                          backgroundColor: theme.swatches.canvas,
                          borderColor: theme.swatches.border,
                        }}
                        aria-hidden="true"
                      >
                        <div
                          className="h-full w-4 border-r"
                          style={{
                            backgroundColor: theme.swatches.sidebar,
                            borderColor: theme.swatches.border,
                          }}
                        />
                        <div className="flex flex-1 flex-col justify-between p-1.5">
                          <div
                            className="h-1 w-6 rounded-xs"
                            style={{ backgroundColor: theme.swatches.text }}
                          />
                          <div
                            className="h-1.5 w-4 rounded-xs"
                            style={{ backgroundColor: theme.swatches.accent }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              <SettingRow
                title="Esquema base rápido"
                description="Alterna rápidamente entre modo oscuro y papel claro."
              >
                <select
                  value={darkMode ? 'dark' : 'light'}
                  onChange={(e) => {
                    const wantDark = e.target.value === 'dark';
                    if (wantDark !== darkMode) toggleDarkMode();
                  }}
                  className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                >
                  <option value="dark">Oscuro</option>
                  <option value="light">Claro</option>
                </select>
              </SettingRow>

              <SettingRow
                title="Color de acento"
                description="Personaliza el color de controles activos encima del tema seleccionado."
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      title={preset.label}
                      onClick={() => updateSettings({ accentColor: preset.value })}
                      className={`h-5 w-5 rounded-full border-2 transition-transform ${
                        settings.accentColor === preset.value
                          ? 'scale-110 border-zinc-900 dark:border-white'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: preset.value }}
                    />
                  ))}
                </div>
              </SettingRow>

            <SettingRow
              title="Fuente de la interfaz"
              description="Se lee de las fuentes instaladas en el sistema. La tipografía incluida queda como respaldo si la elegida desaparece."
            >
              <FontPicker
                value={settings.uiFontFamily}
                onChange={(uiFontFamily) => updateSettings({ uiFontFamily })}
              />
            </SettingRow>

            <SettingRow
              title="Tamaño de texto de la interfaz"
              description="Escala solo el texto de menús, paneles y ajustes; la escritura conserva su propio tamaño."
            >
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={MIN_UI_FONT_SIZE}
                  max={MAX_UI_FONT_SIZE}
                  value={clampUiFontSize(settings.uiFontSize)}
                  onChange={(e) => updateSettings({ uiFontSize: Number(e.target.value) })}
                  className="w-28 accent-blue-600"
                />
                <span className="font-mono-code w-10 text-right text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                  {clampUiFontSize(settings.uiFontSize)}px
                </span>
                {settings.uiFontSize !== 16 && (
                  <button
                    type="button"
                    onClick={() => updateSettings({ uiFontSize: 16 })}
                    title="Restablecer a 16 px"
                    aria-label="Restablecer tamaño de la interfaz"
                    className="rounded p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </SettingRow>

            <SettingRow
              title="Tamaño de fuente del editor"
              description="Ajusta el tamaño en píxeles para la escritura en Markdown y vista previa."
            >
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={12}
                  max={20}
                  value={settings.editorFontSize}
                  onChange={(e) => updateSettings({ editorFontSize: Number(e.target.value) })}
                  className="w-28 accent-blue-600"
                />
                <span className="font-mono-code w-10 text-right text-xs tabular-nums text-zinc-600 dark:text-zinc-300">
                  {settings.editorFontSize}px
                </span>
              </div>
            </SettingRow>

            <SettingRow
              title="Tipografía en modo lectura"
              description="Elige entre sans geométrica o serif literaria para notas generales."
            >
              <select
                value={settings.proseFontFamily}
                onChange={(e) =>
                  updateSettings({ proseFontFamily: e.target.value as 'sans' | 'serif' })
                }
                className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="sans">Plus Jakarta Sans (UI)</option>
                <option value="serif">Source Serif 4 (Literaria)</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Longitud de línea legible"
              description="Limita el ancho máximo de lectura a 72 caracteres para reducir la fatiga visual."
            >
              <ToggleSwitch
                checked={settings.readableLineWidth}
                onChange={(v) => updateSettings({ readableLineWidth: v })}
                accentColor={settings.accentColor}
                label="Longitud de línea legible"
              />
            </SettingRow>
            </div>
          </div>
        );

      case 'interface':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Mostrar barra de estado inferior"
              description="Muestra enlaces entrantes, conteo de palabras, caracteres y acceso directo a ajustes."
            >
              <ToggleSwitch
                checked={settings.showStatusBar}
                onChange={(v) => updateSettings({ showStatusBar: v })}
                accentColor={settings.accentColor}
                label="Mostrar barra de estado"
              />
            </SettingRow>

            <SettingRow
              title="Mostrar título en línea"
              description="Muestra el nombre del archivo en la parte superior del editor."
            >
              <ToggleSwitch
                checked={settings.showInlineTitle}
                onChange={(v) => updateSettings({ showInlineTitle: v })}
                accentColor={settings.accentColor}
                label="Mostrar título en línea"
              />
            </SettingRow>

            <SettingRow
              title="Confirmar antes de eliminar archivos"
              description="Solicita confirmación adicional al borrar notas o carpetas completas."
            >
              <ToggleSwitch
                checked={settings.confirmBeforeDelete}
                onChange={(v) => updateSettings({ confirmBeforeDelete: v })}
                accentColor={settings.accentColor}
                label="Confirmar antes de eliminar"
              />
            </SettingRow>
          </div>
        );

      case 'editor':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Vista predeterminada al abrir notas"
              description="Selecciona entre vista en vivo (autoformato), fuente Markdown, dividida o lectura."
            >
              <select
                value={settings.defaultViewMode}
                onChange={(e) => {
                  const mode = e.target.value as 'live' | 'source' | 'split' | 'preview';
                  updateSettings({ defaultViewMode: mode });
                  setEditorMode(mode);
                }}
                className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="live">En vivo (estilo Obsidian)</option>
                <option value="source">Fuente (Markdown puro)</option>
                <option value="split">Dividido</option>
                <option value="preview">Lectura</option>
              </select>
            </SettingRow>

            <SettingRow
              title="Autocompletado de [[WikiLinks]]"
              description="Muestra sugerencias de notas existentes al escribir [["
            >
              <ToggleSwitch
                checked={settings.autocompleteWikiLinks}
                onChange={(v) => updateSettings({ autocompleteWikiLinks: v })}
                accentColor={settings.accentColor}
                label="Autocompletar WikiLinks"
              />
            </SettingRow>

            <SettingRow
              title="Emparejar corchetes y paréntesis automáticamente"
              description="Inserta el cierre correspondiente al escribir [, ( o *."
            >
              <ToggleSwitch
                checked={settings.autoPairBrackets}
                onChange={(v) => updateSettings({ autoPairBrackets: v })}
                accentColor={settings.accentColor}
                label="Emparejar corchetes"
              />
            </SettingRow>

            <SettingRow
              title="Corrector ortográfico del navegador"
              description="Subraya posibles faltas ortográficas dentro del editor Markdown."
            >
              <ToggleSwitch
                checked={settings.spellcheck}
                onChange={(v) => updateSettings({ spellcheck: v })}
                accentColor={settings.accentColor}
                label="Corrector ortográfico"
              />
            </SettingRow>

            <SettingRow
              title="Tamaño de sangría (Tab)"
              description="Número de espacios equivalentes por nivel de sangría."
            >
              <select
                value={settings.tabSize}
                onChange={(e) => updateSettings({ tabSize: Number(e.target.value) as 2 | 4 })}
                className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value={2}>2 espacios</option>
                <option value={4}>4 espacios</option>
              </select>
            </SettingRow>
          </div>
        );

      case 'files-links':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Ubicación predeterminada para nuevas notas"
              description="Carpeta destino al crear una nota rápida desde comandos o enlaces sin resolver."
            >
              <select
                value={settings.defaultNewNoteFolder}
                onChange={(e) => updateSettings({ defaultNewNoteFolder: e.target.value })}
                className="max-w-[220px] rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="">/ (Raíz de la bóveda)</option>
                {folders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </SettingRow>

            <SettingRow
              title="Actualizar enlaces internos automáticamente"
              description="Mantiene sincronizados los WikiLinks y títulos al renombrar archivos."
            >
              <ToggleSwitch
                checked={settings.autoUpdateLinksOnRename}
                onChange={(v) => updateSettings({ autoUpdateLinksOnRename: v })}
                accentColor={settings.accentColor}
                label="Actualizar enlaces al renombrar"
              />
            </SettingRow>

            <SettingRow
              title="Formato de nuevos enlaces"
              description="Cómo se generan los enlaces internos desde el autocompletado."
            >
              <select
                value={settings.linkFormat}
                onChange={(e) =>
                  updateSettings({ linkFormat: e.target.value as 'shortest' | 'relative' })
                }
                className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="shortest">Ruta más corta ([[Nota]])</option>
                <option value="relative">Ruta relativa ([[Carpeta/Nota]])</option>
              </select>
            </SettingRow>
          </div>
        );

      case 'hotkeys': {
        const q = hotkeyFilter.trim().toLowerCase();
        const visibleCommands = commands.filter(
          (c) =>
            !q ||
            c.title.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q)
        );
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <input
                type="text"
                value={hotkeyFilter}
                onChange={(e) => setHotkeyFilter(e.target.value)}
                placeholder="Filtrar comandos y atajos..."
                className="w-full rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </div>
            <div className="divide-y divide-zinc-200 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {visibleCommands.map((cmd) => {
                const effectiveShortcut =
                  settings.customShortcuts[cmd.id] ?? cmd.shortcut ?? 'Sin asignar';
                return (
                  <div
                    key={cmd.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-medium text-zinc-900 dark:text-zinc-100">
                        {cmd.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {cmd.category}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={effectiveShortcut}
                        onChange={(e) =>
                          updateSettings({
                            customShortcuts: {
                              ...settings.customShortcuts,
                              [cmd.id]: e.target.value,
                            },
                          })
                        }
                        className="font-mono-code w-28 rounded border border-zinc-200 bg-stone-50 px-2 py-1 text-center text-[11px] text-zinc-700 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          void cmd.execute();
                        }}
                        className="rounded border border-zinc-200 px-2 py-1 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        Ejecutar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="rounded-md border border-zinc-200 p-3 text-[11px] text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
              <div className="font-semibold text-zinc-800 dark:text-zinc-200">Atajos fijos</div>
              <ul className="mt-1 space-y-1">
                <li>
                  <span className="font-mono-code">Ctrl/Cmd + P</span> o{' '}
                  <span className="font-mono-code">Ctrl/Cmd + K</span> — Paleta de comandos
                </li>
                <li>
                  <span className="font-mono-code">Ctrl/Cmd + O</span> — Selector rápido (solo
                  notas)
                </li>
                <li>
                  <span className="font-mono-code">Ctrl/Cmd + F</span> — Buscar en la nota;{' '}
                  <span className="font-mono-code">Ctrl/Cmd + H</span> — Buscar y reemplazar
                </li>
                <li>
                  <span className="font-mono-code">Alt + ←</span> /{' '}
                  <span className="font-mono-code">Alt + →</span> — Pestaña anterior / siguiente
                </li>
                <li>
                  <span className="font-mono-code">Ctrl/Cmd + ,</span> — Preferencias
                </li>
                <li>
                  <span className="font-mono-code">Ctrl/Cmd + Shift + F</span> — Modo enfoque
                  (Esc para salir)
                </li>
              </ul>
            </div>
          </div>
        );
      }

      case 'keychain':
        return (
          <div className="space-y-5">
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Los secretos se guardan en el llavero nativo del sistema operativo. En esta
              bóveda solo se almacena el nombre, el ámbito y una vista enmascarada; el valor
              completo nunca se escribe en los ajustes ni en los archivos Markdown.
            </p>

            {!keychainAvailable && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                El llavero del sistema está disponible únicamente en la aplicación de escritorio.
                Abre Pencil con Tauri para guardar secretos reales.
              </div>
            )}

            <form
              onSubmit={(e) => void handleAddKeychainEntry(e)}
              className="grid grid-cols-1 gap-2 rounded-md border border-zinc-200 bg-stone-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50 sm:grid-cols-4"
            >
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Nombre (ej. Token Sync)"
                className="rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              <input
                type="text"
                value={newKeyScope}
                onChange={(e) => setNewKeyScope(e.target.value)}
                placeholder="Ámbito / Plugin"
                className="rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              <input
                type="password"
                value={newKeyValue}
                onChange={(e) => setNewKeyValue(e.target.value)}
                placeholder="Valor secreto"
                autoComplete="new-password"
                className="rounded border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              <button
                type="submit"
                disabled={!keychainAvailable}
                className="inline-flex items-center justify-center gap-1 rounded bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Guardar clave</span>
              </button>
            </form>

            <div className="divide-y divide-zinc-200 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {settings.keychainEntries.length === 0 ? (
                <div className="p-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No hay entradas guardadas en el llavero del sistema.
                </div>
              ) : (
                settings.keychainEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                        {entry.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {entry.scope} · <span className="font-mono-code">{entry.valuePreview}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void copyKeychainSecret(entry.id)}
                        disabled={!keychainAvailable}
                        title="Copiar secreto al portapapeles"
                        className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteKeychainEntry(entry.id)}
                        title="Eliminar del llavero"
                        className="rounded p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );

      case 'core-plugins':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {CORE_PLUGIN_LABELS.map((item) => (
              <div key={item.sectionId} className="flex items-center justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    {item.title}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{item.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsSection(item.sectionId)}
                  title="Configurar módulo"
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-200 px-2 py-1 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <span>Ajustes</span>
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        );

      case 'plugin-canvas':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Mostrar nodos de etiquetas (#tags) por defecto"
              description="Incluye las etiquetas como nodos conectores al abrir el Grafo de Conocimiento."
            >
              <ToggleSwitch
                checked={settings.graphShowTagsByDefault}
                onChange={(v) => updateSettings({ graphShowTagsByDefault: v })}
                accentColor={settings.accentColor}
                label="Mostrar tags en grafo"
              />
            </SettingRow>
            <SettingRow
              title="Mostrar enlaces sin crear"
              description="Visualiza nodos fantasma para referencias [[...]] pendientes de redactar."
            >
              <ToggleSwitch
                checked={settings.graphShowUnresolvedByDefault}
                onChange={(v) => updateSettings({ graphShowUnresolvedByDefault: v })}
                accentColor={settings.accentColor}
                label="Mostrar enlaces sin crear"
              />
            </SettingRow>
          </div>
        );

      case 'plugin-backlinks':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Mostrar menciones sin enlazar en el inspector"
              description="Detecta apariciones del título de la nota actual aunque no estén rodeadas de [[...]]."
            >
              <ToggleSwitch
                checked={settings.backlinksShowUnlinked}
                onChange={(v) => updateSettings({ backlinksShowUnlinked: v })}
                accentColor={settings.accentColor}
                label="Mostrar menciones sin enlazar"
              />
            </SettingRow>
            <SettingRow
              title="Mostrar fragmento de contexto"
              description="Incluye las líneas circundantes en cada coincidencia del panel de Backlinks."
            >
              <ToggleSwitch
                checked={settings.backlinksShowContext}
                onChange={(v) => updateSettings({ backlinksShowContext: v })}
                accentColor={settings.accentColor}
                label="Mostrar contexto"
              />
            </SettingRow>
          </div>
        );

      case 'plugin-daily-notes':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Carpeta para notas diarias"
              description="Ubicación dentro de la bóveda donde se almacenan las entradas fechadas."
            >
              <input
                type="text"
                value={settings.dailyNotesFolder}
                onChange={(e) => updateSettings({ dailyNotesFolder: e.target.value })}
                className="w-44 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </SettingRow>
            <SettingRow
              title="Formato de fecha"
              description="Patrón usado para nombrar cada nota diaria."
            >
              <input
                type="text"
                value={settings.dailyNotesDateFormat}
                onChange={(e) => updateSettings({ dailyNotesDateFormat: e.target.value })}
                className="font-mono-code w-36 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </SettingRow>
            <SettingRow
              title="Objetivo de palabras por sesión"
              description="Meta de escritura que se muestra en la barra de estado mientras trabajas."
            >
              <input
                type="number"
                min={0}
                max={20000}
                step={50}
                value={settings.dailyWordGoal}
                onChange={(e) => updateSettings({ dailyWordGoal: Number(e.target.value) || 0 })}
                className="font-mono-code w-24 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs tabular-nums text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </SettingRow>
            <SettingRow
              title="Abrir o crear nota de hoy"
              description="Genera inmediatamente la nota diaria correspondiente a la fecha actual."
            >
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  void createDailyNote();
                }}
                className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                Abrir nota de hoy
              </button>
            </SettingRow>
          </div>
        );

      case 'plugin-command-palette':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Máximo de sugerencias visibles"
              description="Cantidad máxima de comandos y notas listados al abrir la paleta (Ctrl/Cmd + P)."
            >
              <input
                type="number"
                min={5}
                max={30}
                value={settings.commandPaletteMaxResults}
                onChange={(e) =>
                  updateSettings({ commandPaletteMaxResults: Number(e.target.value) || 14 })
                }
                className="font-mono-code w-20 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs tabular-nums text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
            </SettingRow>
          </div>
        );

      case 'plugin-templates':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {NOTE_TEMPLATES.map((template) => (
              <SettingRow
                key={template.id}
                title={template.label}
                description={`${template.description} · ${template.folder}`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    void createNoteFromTemplate(template.id);
                  }}
                  className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Crear
                </button>
              </SettingRow>
            ))}
          </div>
        );

      case 'plugin-file-recovery':
        return (
          <div className="space-y-5">
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <SettingRow
                title="Habilitar instantáneas automáticas"
                description="Guarda copias locales en disco mientras editas para restaurar versiones anteriores, incluso tras reiniciar Pencil."
              >
                <ToggleSwitch
                  checked={settings.fileRecoveryEnabled}
                  onChange={(v) => updateSettings({ fileRecoveryEnabled: v })}
                  accentColor={settings.accentColor}
                  label="Habilitar recuperación"
                />
              </SettingRow>
              <SettingRow
                title="Intervalo mínimo entre instantáneas (minutos)"
                description="Frecuencia de guardado en el historial de recuperación."
              >
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={settings.fileRecoveryIntervalMin}
                  onChange={(e) =>
                    updateSettings({ fileRecoveryIntervalMin: Number(e.target.value) || 5 })
                  }
                  className="font-mono-code w-20 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs tabular-nums text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </SettingRow>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Instantáneas guardadas ({historySnapshots.length})
                </h3>
                {historySnapshots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void clearHistory()}
                    className="rounded border border-red-200 px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    Vaciar historial
                  </button>
                )}
              </div>
              <div className="divide-y divide-zinc-200 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {historySnapshots.length === 0 ? (
                  <div className="p-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    Edita cualquier nota para registrar instantáneas de recuperación automáticas.
                  </div>
                ) : (
                  historySnapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                          {snap.title}
                        </div>
                        <div className="font-mono-code text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                          {new Date(snap.savedAt).toLocaleString()} ·{' '}
                          {Math.max(1, Math.round(snap.sizeBytes / 1024))} KB · {snap.path}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void restoreHistorySnapshot(snap.id);
                          setSettingsOpen(false);
                        }}
                        className="rounded border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        Restaurar
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );

      case 'trash':
        return (
          <div className="space-y-5">
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              <SettingRow
                title="Papelera oculta de la bóveda"
                description="Los elementos eliminados se guardan en .pencil-trash dentro de la bóveda y el explorador los ignora. Puedes restaurarlos aquí o con el botón Deshacer del aviso."
              >
                <button
                  type="button"
                  onClick={() => void refreshTrash()}
                  className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Actualizar
                </button>
              </SettingRow>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Elementos en la papelera ({trashEntries.length})
                </h3>
                {trashEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void emptyTrash()}
                    className="rounded border border-red-200 px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    Vaciar papelera
                  </button>
                )}
              </div>
              <div className="divide-y divide-zinc-200 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {trashEntries.length === 0 ? (
                  <div className="p-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No hay elementos en la papelera.
                  </div>
                ) : (
                  trashEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                          {entry.name}
                        </div>
                        <div className="font-mono-code text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                          {new Date(entry.deletedAt).toLocaleString()} · {entry.relativePath}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void restoreTrashEntry(entry.id)}
                        className="rounded border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        Restaurar
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );

      case 'plugin-quick-switcher':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Incluir alias del frontmatter en búsquedas"
              description="Permite encontrar notas por sus alias definidos en propiedades YAML."
            >
              <ToggleSwitch
                checked={settings.quickSwitcherIncludeAliases}
                onChange={(v) => updateSettings({ quickSwitcherIncludeAliases: v })}
                accentColor={settings.accentColor}
                label="Incluir alias"
              />
            </SettingRow>
          </div>
        );

      case 'plugin-sync':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Adaptador de almacenamiento activo"
              description={adapterLabel}
            >
              <span className="rounded border border-zinc-200 px-2 py-1 font-mono-code text-[11px] text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                {adapterKind}
              </span>
            </SettingRow>
            <SettingRow
              title="Carpeta de la bóveda"
              description={
                vaultRoot ??
                (isDesktop
                  ? 'Elige la carpeta donde Pencil leerá y escribirá tus archivos Markdown.'
                  : 'En el navegador puedes conectar una carpeta local compatible.')
              }
            >
              <button
                type="button"
                onClick={() => void chooseVaultFolder()}
                className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                {isDesktop ? 'Cambiar carpeta' : 'Elegir carpeta local (.md)'}
              </button>
            </SettingRow>
            <SettingRow
              title="Exportar copia de seguridad completa"
              description="Guarda todas las notas, carpetas y Storylines en un único archivo JSON."
            >
              <button
                type="button"
                onClick={() => void exportVaultJson()}
                className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                Exportar respaldo
              </button>
            </SettingRow>
            <SettingRow
              title="Importar copia de seguridad"
              description="Reemplaza el contenido visible de la bóveda con un respaldo JSON de Pencil."
            >
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      'La importación reemplazará todas las notas de la bóveda actual. ¿Continuar?'
                    )
                  ) {
                    void importVaultJson();
                  }
                }}
                className="rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                Importar respaldo
              </button>
            </SettingRow>
            <SettingRow
              title="Restaurar bóveda de demostración"
              description="Vuelve al contenido inicial de *Las Cenizas del Meridiano* y notas técnicas."
            >
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      'Se reemplazará el contenido visible de la bóveda por el ejemplo inicial. ¿Continuar?'
                    )
                  ) {
                    void resetDemoVault();
                  }
                }}
                className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                Restaurar ejemplo
              </button>
            </SettingRow>
          </div>
        );

      case 'plugin-page-preview':
        return (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            <SettingRow
              title="Vista previa al pasar el cursor sobre enlaces"
              description="Muestra una tarjeta con el título, la carpeta y un extracto al posar el cursor sobre un [[enlace]]."
            >
              <ToggleSwitch
                checked={settings.linkPreviewEnabled}
                onChange={(v) => updateSettings({ linkPreviewEnabled: v })}
                accentColor={settings.accentColor}
                label="Vista previa de enlaces"
              />
            </SettingRow>
            <SettingRow
              title="Guía de sintaxis y Callouts"
              description="Abre la nota de referencia con ejemplos de tablas, callouts y enlaces."
            >
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  openTab({
                    type: 'note',
                    path: '02-Notas-Tecnicas/Guía de Sintaxis Markdown.md',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Abrir guía</span>
              </button>
            </SettingRow>
          </div>
        );
    }
  };

  const activeNavLabel = NAV_ITEMS.find((i) => i.id === settingsSection)?.label ?? 'Preferencias';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onMouseDown={() => setSettingsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preferencias - ${settings.vaultDisplayName}`}
        onMouseDown={(e) => e.stopPropagation()}
        className="flex h-[82vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-[#1E1F24]"
      >
        {/* Modal Title Bar */}
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-200 bg-stone-100/80 px-4 dark:border-zinc-800 dark:bg-[#18191D]">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
            <Cpu className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>
              Preferencias - {settings.vaultDisplayName} - Pencil 1.0.0
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label="Cerrar preferencias"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body Split */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Settings Navigation */}
          <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-stone-50/80 dark:border-zinc-800 dark:bg-[#18191D]">
            <div className="p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar ajustes..."
                  className="w-full rounded-md border border-zinc-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-[#24262C] dark:text-zinc-100"
                />
              </div>
            </div>

            <nav className="flex-1 space-y-4 overflow-y-auto px-2 pb-4">
              {optionItems.length > 0 && (
                <div>
                  <div className="px-2.5 pb-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Opciones
                  </div>
                  <div className="space-y-0.5">
                    {optionItems.map((item) => {
                      const Icon = item.icon;
                      const active = settingsSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSettingsSection(item.id)}
                          className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                            active
                              ? 'bg-zinc-200/80 font-medium text-zinc-950 dark:bg-[#2C2E36] dark:text-zinc-50'
                              : 'text-zinc-700 hover:bg-zinc-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {pluginItems.length > 0 && (
                <div>
                  <div className="px-2.5 pb-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Complementos principales
                  </div>
                  <div className="space-y-0.5">
                    {pluginItems.map((item) => {
                      const Icon = item.icon;
                      const active = settingsSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSettingsSection(item.id)}
                          className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                            active
                              ? 'bg-zinc-200/80 font-medium text-zinc-950 dark:bg-[#2C2E36] dark:text-zinc-50'
                              : 'text-zinc-700 hover:bg-zinc-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </nav>
          </aside>

          {/* Right Settings Content Pane */}
          <div className="flex-1 overflow-y-auto px-8 py-6">
            <h2 className="mb-4 border-b border-zinc-200 pb-3 text-base font-semibold text-zinc-950 dark:border-zinc-800 dark:text-zinc-50">
              {activeNavLabel}
            </h2>
            {renderSection()}
          </div>
        </div>
      </div>
    </div>
  );
};
