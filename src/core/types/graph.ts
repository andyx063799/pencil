import type { NoteKind } from './vault';

export type GraphNodeKind = NoteKind | 'tag' | 'unresolved';

export interface GraphNode {
  id: string;
  label: string;
  path?: string;
  kind: GraphNodeKind;
  storylines: string[];
  tags: string[];
  degree: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'wikilink' | 'tag';
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphFilter {
  showTags: boolean;
  showUnresolved: boolean;
  kindFilter: NoteKind | 'all';
  storylineId: string | 'all';
  query: string;
}
