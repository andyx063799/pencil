import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, RotateCcw, Search, ZoomIn, ZoomOut } from 'lucide-react';
import { buildKnowledgeGraph } from '../../core/graph/VaultIndexer';
import { getVaultTheme } from '../../core/themes/themes';
import type { GraphFilter, GraphNode, GraphNodeKind } from '../../core/types/graph';
import type { NoteKind } from '../../core/types/vault';
import { useVaultStore } from '../../state/useVaultStore';

const NODE_COLORS: Record<GraphNodeKind, string> = {
  note: '#64748B',
  technical: '#3B82F6',
  scene: '#F59E0B',
  character: '#10B981',
  location: '#0EA5E9',
  rule: '#8B5CF6',
  artifact: '#EC4899',
  tag: '#14B8A6',
  unresolved: '#9CA3AF',
};

const KIND_LABELS: Array<{ value: NoteKind | 'all'; label: string }> = [
  { value: 'all', label: 'Todos los tipos' },
  { value: 'scene', label: 'Escenas' },
  { value: 'character', label: 'Personajes' },
  { value: 'location', label: 'Ubicaciones' },
  { value: 'rule', label: 'Reglas' },
  { value: 'artifact', label: 'Objetos' },
  { value: 'technical', label: 'Notas técnicas' },
  { value: 'note', label: 'Notas generales' },
];

export const KnowledgeGraphView: React.FC = () => {
  const { notes, storylines, activeNote, openTab, openNoteByTarget, darkMode, settings } =
    useVaultStore();
  const activeTheme = useMemo(() => getVaultTheme(settings.themeId), [settings.themeId]);

  const [filter, setFilter] = useState<GraphFilter>({
    showTags: settings.graphShowTagsByDefault,
    showUnresolved: settings.graphShowUnresolvedByDefault,
    kindFilter: 'all',
    storylineId: 'all',
    query: '',
  });

  const graphData = useMemo(() => buildKnowledgeGraph(notes, filter), [notes, filter]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef(graphData.edges);
  const transformRef = useRef({ x: 0, y: 0, scale: 1 });
  const hoveredNodeIdRef = useRef<string | null>(null);
  const draggingNodeRef = useRef<GraphNode | null>(null);
  const panningRef = useRef<{ active: boolean; startX: number; startY: number }>({
    active: false,
    startX: 0,
    startY: 0,
  });
  const pointerMovedRef = useRef(false);
  const wakeRef = useRef<(simulate?: boolean) => void>(() => {});

  // Keep rendering inputs in refs so changing the active note or the theme
  // only repaints the canvas instead of restarting the whole simulation.
  const activeNoteRef = useRef(activeNote);
  activeNoteRef.current = activeNote;
  const darkModeRef = useRef(darkMode);
  darkModeRef.current = darkMode;
  const themeRef = useRef(activeTheme);
  themeRef.current = activeTheme;
  const accentColorRef = useRef(settings.accentColor);
  accentColorRef.current = settings.accentColor;

  const [hoveredInfo, setHoveredInfo] = useState<{ label: string; kind: string; degree: number } | null>(null);
  const [zoomLabel, setZoomLabel] = useState(100);

  // Sync graph data while preserving positions for existing nodes
  useEffect(() => {
    const prevById = new Map(nodesRef.current.map((n) => [n.id, n]));
    nodesRef.current = graphData.nodes.map((node) => {
      const existing = prevById.get(node.id);
      if (existing) {
        return { ...node, x: existing.x, y: existing.y, vx: existing.vx, vy: existing.vy };
      }
      return { ...node };
    });
    edgesRef.current = graphData.edges;
    wakeRef.current(true);
  }, [graphData]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let animId = 0;
    let running = false;
    let simulate = true;

    const draw = () => {
      const nodes = nodesRef.current;
      const edges = edgesRef.current;
      const nodeMap = new Map(nodes.map((n) => [n.id, n]));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const { x: tx, y: ty, scale } = transformRef.current;
      const dark = darkModeRef.current;
      const theme = themeRef.current;
      const accent = accentColorRef.current || theme.swatches.accent;
      const active = activeNoteRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      ctx.translate(w / 2 + tx, h / 2 + ty);
      ctx.scale(scale, scale);

      const hoveredId = hoveredNodeIdRef.current;
      const connectedIds = new Set<string>();
      if (hoveredId) {
        connectedIds.add(hoveredId);
        for (const e of edges) {
          if (e.source === hoveredId) connectedIds.add(e.target);
          if (e.target === hoveredId) connectedIds.add(e.source);
        }
      }

      // Draw edges
      for (const edge of edges) {
        const s = nodeMap.get(edge.source);
        const t = nodeMap.get(edge.target);
        if (!s || !t) continue;

        const highlighted = !hoveredId || edge.source === hoveredId || edge.target === hoveredId;

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        if (edge.kind === 'tag') {
          ctx.setLineDash([3, 3]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.strokeStyle = highlighted
          ? dark
            ? 'rgba(161, 161, 170, 0.45)'
            : 'rgba(63, 63, 70, 0.35)'
          : dark
            ? 'rgba(113, 113, 122, 0.09)'
            : 'rgba(113, 113, 122, 0.08)';
        ctx.lineWidth = hoveredId && (edge.source === hoveredId || edge.target === hoveredId) ? 1.6 : 1;
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Draw nodes
      for (const node of nodes) {
        const isActive = active && node.path === active.path;
        const isDimmed = hoveredId && !connectedIds.has(node.id);
        const baseRadius = node.kind === 'tag' ? 4.5 : Math.min(12, 5.5 + node.degree * 0.9);
        const color = NODE_COLORS[node.kind] ?? '#64748B';

        ctx.globalAlpha = isDimmed ? 0.2 : 1;

        if (isActive || hoveredId === node.id) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, baseRadius + 4, 0, Math.PI * 2);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.75;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, baseRadius, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        // Label
        if (scale > 0.55 || hoveredId === node.id || isActive) {
          ctx.font = `${hoveredId === node.id ? '600' : '500'} ${Math.max(10, 11 / Math.sqrt(scale))}px "Plus Jakarta Sans Variable", sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillStyle = theme.swatches.text;
          ctx.fillText(node.label, node.x, node.y + baseRadius + 13);
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    };

    const step = () => {
      const nodes = nodesRef.current;
      const edges = edgesRef.current;
      const nodeMap = new Map(nodes.map((n) => [n.id, n]));

      // Gentle force simulation
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        // Pull toward center
        a.vx += -a.x * 0.0018;
        a.vy += -a.y * 0.0018;

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy + 0.01;
          if (distSq < 90000) {
            const force = 420 / distSq;
            const fx = (dx / Math.sqrt(distSq)) * force;
            const fy = (dy / Math.sqrt(distSq)) * force;
            a.vx -= fx;
            a.vy -= fy;
            b.vx += fx;
            b.vy += fy;
          }
        }
      }

      for (const edge of edges) {
        const s = nodeMap.get(edge.source);
        const t = nodeMap.get(edge.target);
        if (!s || !t) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const ideal = edge.kind === 'tag' ? 95 : 130;
        const spring = (dist - ideal) * 0.006;
        const fx = (dx / dist) * spring;
        const fy = (dy / dist) * spring;
        s.vx += fx;
        s.vy += fy;
        t.vx -= fx;
        t.vy -= fy;
      }

      for (const n of nodes) {
        if (draggingNodeRef.current?.id === n.id) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx *= 0.84;
        n.vy *= 0.84;
        n.x += n.vx;
        n.y += n.vy;
      }
    };

    function schedule() {
      if (running) return;
      running = true;
      animId = window.requestAnimationFrame(frame);
    }

    function frame() {
      running = false;
      const nodes = nodesRef.current;

      if (simulate && nodes.length > 0) {
        step();
        let energy = 0;
        for (const n of nodes) {
          energy = Math.max(energy, Math.abs(n.vx) + Math.abs(n.vy));
        }
        if (energy < 0.08) simulate = false;
      }

      draw();

      if (simulate) schedule();
    }

    const wake = (shouldSimulate = false) => {
      if (shouldSimulate) simulate = true;
      schedule();
    };
    wakeRef.current = wake;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      wake(false);
    };

    resize();
    const ro = new ResizeObserver(() => resize());
    ro.observe(container);
    schedule();

    return () => {
      window.cancelAnimationFrame(animId);
      ro.disconnect();
      wakeRef.current = () => {};
    };
  }, []);

  // Repaint (without restarting the simulation) when visual inputs change.
  useEffect(() => {
    wakeRef.current(false);
  }, [activeNote, darkMode, activeTheme, settings.accentColor]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const { x: tx, y: ty, scale } = transformRef.current;
    return {
      x: (clientX - rect.left - rect.width / 2 - tx) / scale,
      y: (clientY - rect.top - rect.height / 2 - ty) / scale,
    };
  };

  const findNodeAt = (worldX: number, worldY: number): GraphNode | null => {
    for (let i = nodesRef.current.length - 1; i >= 0; i--) {
      const n = nodesRef.current[i];
      const r = (n.kind === 'tag' ? 6 : Math.min(13, 6 + n.degree * 0.9)) + 4;
      const dx = worldX - n.x;
      const dy = worldY - n.y;
      if (dx * dx + dy * dy <= r * r) return n;
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerMovedRef.current = false;
    const world = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(world.x, world.y);
    if (hit) {
      draggingNodeRef.current = hit;
      wakeRef.current(true);
    } else {
      panningRef.current = { active: true, startX: e.clientX, startY: e.clientY };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingNodeRef.current) {
      pointerMovedRef.current = true;
      const world = screenToWorld(e.clientX, e.clientY);
      draggingNodeRef.current.x = world.x;
      draggingNodeRef.current.y = world.y;
      wakeRef.current(true);
      return;
    }
    if (panningRef.current.active) {
      pointerMovedRef.current = true;
      const dx = e.clientX - panningRef.current.startX;
      const dy = e.clientY - panningRef.current.startY;
      panningRef.current.startX = e.clientX;
      panningRef.current.startY = e.clientY;
      transformRef.current.x += dx;
      transformRef.current.y += dy;
      wakeRef.current(false);
      return;
    }

    const world = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(world.x, world.y);
    const nextHoverId = hit ? hit.id : null;
    if (nextHoverId === hoveredNodeIdRef.current) return;

    hoveredNodeIdRef.current = nextHoverId;
    setHoveredInfo(hit ? { label: hit.label, kind: hit.kind, degree: hit.degree } : null);
    wakeRef.current(false);
  };

  const handlePointerUp = () => {
    const clickedNode = draggingNodeRef.current;
    draggingNodeRef.current = null;
    panningRef.current.active = false;

    if (clickedNode && !pointerMovedRef.current) {
      if (clickedNode.path) {
        openTab({ type: 'note', path: clickedNode.path });
      } else if (clickedNode.kind === 'unresolved') {
        openNoteByTarget(clickedNode.label);
      } else if (clickedNode.kind === 'tag') {
        setFilter((f) => ({ ...f, query: clickedNode.label.replace(/^#/, '') }));
      }
    }
    wakeRef.current(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextScale = Math.min(2.8, Math.max(0.35, transformRef.current.scale * factor));
    transformRef.current.scale = nextScale;
    setZoomLabel(Math.round(nextScale * 100));
    wakeRef.current(false);
  };

  const adjustZoom = (factor: number) => {
    const nextScale = Math.min(2.8, Math.max(0.35, transformRef.current.scale * factor));
    transformRef.current.scale = nextScale;
    setZoomLabel(Math.round(nextScale * 100));
    wakeRef.current(false);
  };

  const resetCamera = () => {
    transformRef.current = { x: 0, y: 0, scale: 1 };
    setZoomLabel(100);
    wakeRef.current(false);
  };

  return (
    <div className="flex h-full flex-col bg-stone-50 dark:bg-[#0E0F12]">
      {/* Graph Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-[#111215]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={filter.query}
              onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
              placeholder="Filtrar nodos o #tags..."
              className="w-48 rounded-md border border-zinc-200 bg-stone-50 py-1.5 pl-8 pr-2.5 text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>

          <select
            value={filter.kindFilter}
            onChange={(e) =>
              setFilter((f) => ({ ...f, kindFilter: e.target.value as NoteKind | 'all' }))
            }
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {KIND_LABELS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>

          <select
            value={filter.storylineId}
            onChange={(e) => setFilter((f) => ({ ...f, storylineId: e.target.value }))}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="all">Todas las Storylines</option>
            {storylines.map((sl) => (
              <option key={sl.id} value={sl.id}>
                {sl.name}
              </option>
            ))}
          </select>

          <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={filter.showTags}
              onChange={(e) => setFilter((f) => ({ ...f, showTags: e.target.checked }))}
              className="rounded accent-blue-600"
            />
            <span>Mostrar #tags</span>
          </label>

          <label className="ml-1 flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={filter.showUnresolved}
              onChange={(e) => setFilter((f) => ({ ...f, showUnresolved: e.target.checked }))}
              className="rounded accent-blue-600"
            />
            <span>Enlaces sin crear</span>
          </label>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono-code text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {graphData.nodes.length} nodos · {graphData.edges.length} enlaces
          </span>
          <div className="flex items-center rounded-md border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => adjustZoom(0.85)}
              title="Alejar"
              className="p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="px-2 font-mono-code text-[11px] tabular-nums text-zinc-600 dark:text-zinc-300">
              {zoomLabel}%
            </span>
            <button
              type="button"
              onClick={() => adjustZoom(1.18)}
              title="Acercar"
              className="p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetCamera}
              title="Centrar grafo"
              className="border-l border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Canvas Container */}
      <div ref={containerRef} className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onWheel={handleWheel}
          className="block h-full w-full cursor-grab active:cursor-grabbing"
        />

        {/* Hover Node Readout */}
        {hoveredInfo && (
          <div className="pointer-events-none absolute left-4 top-4 rounded-md border border-zinc-200 bg-white/95 px-3 py-2 text-xs shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              {hoveredInfo.label}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Tipo: {hoveredInfo.kind}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-code tabular-nums">{hoveredInfo.degree} conexiones</span>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="pointer-events-none absolute bottom-4 left-4 flex flex-wrap items-center gap-3 rounded-md border border-zinc-200/80 bg-white/90 px-3 py-1.5 text-[11px] text-zinc-600 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-400">
          {[
            { label: 'Escena', color: NODE_COLORS.scene },
            { label: 'Personaje', color: NODE_COLORS.character },
            { label: 'Ubicación', color: NODE_COLORS.location },
            { label: 'Regla', color: NODE_COLORS.rule },
            { label: 'Técnica', color: NODE_COLORS.technical },
            { label: '#Tag', color: NODE_COLORS.tag },
          ].map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: item.color }} />
              <span>{item.label}</span>
            </span>
          ))}
          <span className="inline-flex items-center gap-1 text-zinc-400 dark:text-zinc-500">
            <Maximize2 className="h-3 w-3" /> Clic en nodo para abrir nota
          </span>
        </div>
      </div>
    </div>
  );
};
