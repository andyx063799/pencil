import React, { useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { isTauriRuntime } from '../../core/storage/native';

type ResizeDirection =
  | 'East'
  | 'North'
  | 'NorthEast'
  | 'NorthWest'
  | 'South'
  | 'SouthEast'
  | 'SouthWest'
  | 'West';

const HANDLES: Array<{ direction: ResizeDirection; className: string }> = [
  { direction: 'North', className: 'left-2 right-2 top-0 h-1.5 cursor-n-resize' },
  { direction: 'South', className: 'bottom-0 left-2 right-2 h-1.5 cursor-s-resize' },
  { direction: 'West', className: 'bottom-2 left-0 top-2 w-1.5 cursor-w-resize' },
  { direction: 'East', className: 'bottom-2 right-0 top-2 w-1.5 cursor-e-resize' },
  { direction: 'NorthWest', className: 'left-0 top-0 h-3 w-3 cursor-nw-resize' },
  { direction: 'NorthEast', className: 'right-0 top-0 h-3 w-3 cursor-ne-resize' },
  { direction: 'SouthWest', className: 'bottom-0 left-0 h-3 w-3 cursor-sw-resize' },
  { direction: 'SouthEast', className: 'bottom-0 right-0 h-3 w-3 cursor-se-resize' },
];

/**
 * A frameless Tauri window loses the native resize border on Linux, so the
 * shell provides invisible edge/corner handles backed by `startResizeDragging`.
 */
export const WindowResizeHandles: React.FC = () => {
  const [isDesktop] = useState(() => isTauriRuntime());
  if (!isDesktop) return null;

  const start = (direction: ResizeDirection) => {
    void getCurrentWindow()
      .startResizeDragging(direction)
      .catch((error) => console.error('Pencil: no se pudo redimensionar la ventana', error));
  };

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70]">
      {HANDLES.map((handle) => (
        <div
          key={handle.direction}
          onPointerDown={(event) => {
            event.preventDefault();
            start(handle.direction);
          }}
          className={`pointer-events-auto absolute ${handle.className}`}
        />
      ))}
    </div>
  );
};
