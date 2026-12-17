/**
 * Local, zero-telemetry startup timings. Marks are kept in the browser's
 * performance timeline so they can be inspected with DevTools; nothing is
 * sent anywhere or persisted.
 */
export function perfMark(name: string): void {
  if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return;
  try {
    performance.mark(name);
  } catch {
    // Performance timeline may be unavailable in some webviews.
  }
}

export function perfMeasure(name: string, startMark: string, endMark?: string): void {
  if (typeof performance === 'undefined' || typeof performance.measure !== 'function') return;
  try {
    performance.measure(name, startMark, endMark);
  } catch {
    // Missing marks should never affect the application.
  }
}

export const PERF_MARKS = {
  bootstrapStart: 'pencil:bootstrap-start',
  hydrateStart: 'pencil:hydrate-start',
  snapshotApplied: 'pencil:snapshot-applied',
  vaultReady: 'pencil:vault-ready',
  editorMounted: 'pencil:editor-mounted',
  firstWorkspacePaint: 'pencil:first-workspace-paint',
} as const;
