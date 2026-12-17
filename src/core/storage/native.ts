import { invoke } from '@tauri-apps/api/core';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

export async function getDefaultVaultRoot(): Promise<string> {
  return invoke<string>('get_default_vault_root');
}

interface LocalFontData {
  family?: string;
}

/**
 * Enumerate installed font families. In Tauri the Rust command queries
 * fontconfig (the same resolver WebKit uses). In the browser fallback we try
 * Chromium's Local Font Access API, which is unavailable in WebKitGTK.
 */
export async function listSystemFonts(refresh = false): Promise<string[]> {
  if (isTauriRuntime()) {
    return invoke<string[]>('list_system_fonts', { refresh });
  }

  const queryLocalFonts = (
    window as unknown as { queryLocalFonts?: () => Promise<LocalFontData[]> }
  ).queryLocalFonts;
  if (typeof queryLocalFonts !== 'function') return [];

  try {
    const fonts = await queryLocalFonts.call(window);
    const families = new Map<string, string>();
    for (const font of fonts) {
      const family = font.family?.trim();
      if (family) families.set(family.toLowerCase(), family);
    }
    return Array.from(families.values()).sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

export async function pickVaultFolder(): Promise<string | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    directory: true,
    multiple: false,
    title: 'Selecciona la carpeta de tu bóveda',
  });
  return typeof selected === 'string' ? selected : null;
}

export async function pickBackupToOpen(): Promise<string | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    multiple: false,
    directory: false,
    title: 'Selecciona una copia de seguridad de Pencil',
    filters: [{ name: 'Copia de seguridad JSON', extensions: ['json'] }],
  });
  return typeof selected === 'string' ? selected : null;
}

export async function pickBackupToSave(defaultName: string): Promise<string | null> {
  const { save } = await import('@tauri-apps/plugin-dialog');
  const selected = await save({
    title: 'Guardar copia de seguridad',
    defaultPath: defaultName,
    filters: [{ name: 'Copia de seguridad JSON', extensions: ['json'] }],
  });
  return typeof selected === 'string' ? selected : null;
}

export async function readBackupFile(path: string): Promise<string> {
  const { readTextFile } = await import('@tauri-apps/plugin-fs');
  return readTextFile(path);
}

export async function writeBackupFile(path: string, content: string): Promise<void> {
  const { writeTextFile } = await import('@tauri-apps/plugin-fs');
  await writeTextFile(path, content);
}

/** Used only in the browser fallback; Tauri uses the native dialog plugin. */
export function pickBackupInBrowser(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsText(file);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export interface GpuDeviceInfo {
  name: string;
  vendor: string;
  driver: string;
  dedicated: boolean;
}

export interface GpuInfo {
  platform: string;
  hasGpu: boolean;
  hasDedicatedGpu: boolean;
  hasIntegratedGpu: boolean;
  devices: GpuDeviceInfo[];
  policy: 'auto' | 'enabled' | 'disabled';
  accelerationEnabled: boolean;
  appliedAcceleration: boolean;
  restartRequired: boolean;
  envOverride: string | null;
  reason: string;
}

/** Read the detected GPU hardware and current acceleration policy from Rust. */
export async function getGpuInfo(policy?: 'auto' | 'enabled' | 'disabled'): Promise<GpuInfo> {
  return invoke<GpuInfo>('get_gpu_info', policy ? { policy } : {});
}

/**
 * Save text through the native save dialog (or a browser download on the web
 * fallback). Returns false when the user cancels the dialog.
 */
export async function saveTextFileAs(
  defaultName: string,
  content: string,
  filterName: string,
  extensions: string[],
  mime = 'text/plain;charset=utf-8'
): Promise<boolean> {
  if (isTauriRuntime()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeTextFile } = await import('@tauri-apps/plugin-fs');
    const target = await save({
      title: 'Guardar archivo',
      defaultPath: defaultName,
      filters: [{ name: filterName, extensions }],
    });
    if (typeof target !== 'string' || !target) return false;
    await writeTextFile(target, content);
    return true;
  }

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = defaultName;
  anchor.click();
  URL.revokeObjectURL(url);
  return true;
}
