import type { SceneStatus } from './vault';

export interface Storyline {
  id: string;
  name: string;
  color: string;
  description: string;
  characters: string[];
  createdAt: number;
}

export interface NarrativeAct {
  id: string;
  title: string;
  order: number;
}

export interface SceneItem {
  path: string;
  title: string;
  order: number;
  act: string;
  status: SceneStatus;
  storylines: string[];
  pov: string;
  location: string;
  summary: string;
  wordCount: number;
  linkedEntities: string[];
}

export interface StoryBibleEntry {
  path: string;
  name: string;
  category: 'character' | 'location' | 'rule' | 'artifact';
  roleOrType: string;
  summary: string;
  tags: string[];
  appearances: Array<{
    scenePath: string;
    sceneTitle: string;
  }>;
}

export interface PlotGapWarning {
  storylineId: string;
  storylineName: string;
  actTitle: string;
  reason: string;
}
