import type { Agent } from './agent';

export interface GraphNode extends Agent {
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number | null;
  fy?: number | null;
}

export interface GraphLink {
  id: string;
  source: string | GraphNode;
  target: string | GraphNode;
  strength: number;
  active: boolean;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface SimulationConfig {
  width: number;
  height: number;
  centerForce: number;
  linkDistance: number;
  chargeStrength: number;
  collisionRadius: number;
}