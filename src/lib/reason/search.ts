import type { KnowledgeGraph } from "@/lib/kg/graph";
import type { Neighbor, PathStep, ReasonPath } from "@/lib/kg/types";
import { hashSeed, mulberry32 } from "./rng";
import { rankPaths, scorePath, semanticEdge, typeFits } from "./score";
import { inferConstraint, type AnswerConstraint } from "./text";

const MAX_HOPS = 3;
const EXPAND_BUDGET = 220;

export type SearchOutput = {
  paths: ReasonPath[];
  expanded: number;
};

type Walk = {
  nodes: string[];
  steps: PathStep[];
};

export function bfsSearch(graph: KnowledgeGraph, question: string, starts: string[]): SearchOutput {
  const constraint = inferConstraint(question);
  const found: ReasonPath[] = [];
  let expanded = 0;
  for (const start of starts) {
    const queue: Walk[] = [{ nodes: [start], steps: [] }];
    const seen = new Set<string>([start]);
    while (queue.length > 0 && expanded < EXPAND_BUDGET) {
      const current = queue.shift();
      if (!current) break;
      expanded += 1;
      if (current.steps.length >= MAX_HOPS) continue;
      for (const neighbor of graph.neighbors(current.nodes[current.nodes.length - 1])) {
        if (current.nodes.includes(neighbor.to)) continue;
        const next = extend(current, neighbor);
        const key = `${neighbor.to}|${next.steps.length}`;
        if (!seen.has(key)) seen.add(key);
        if (next.steps.length >= 1 && typeFits(graph, neighbor.to, constraint)) {
          found.push(toPath(graph, question, next, constraint));
        }
        queue.push(next);
      }
    }
  }
  const shortestHop = found.length === 0 ? 0 : Math.min(...found.map((path) => path.steps.length));
  const shortest = found.filter((path) => path.steps.length === shortestHop);
  return { paths: shortest.slice(0, 8), expanded };
}

export function greedySearch(graph: KnowledgeGraph, question: string, starts: string[]): SearchOutput {
  const constraint = inferConstraint(question);
  const found: ReasonPath[] = [];
  let expanded = 0;
  for (const start of starts) {
    let walk: Walk = { nodes: [start], steps: [] };
    for (let hop = 0; hop < MAX_HOPS; hop += 1) {
      const options = graph
        .neighbors(walk.nodes[walk.nodes.length - 1])
        .filter((neighbor) => !walk.nodes.includes(neighbor.to))
        .map((neighbor) => ({
          neighbor,
          value: semanticEdge(graph, question, neighbor.relationId, neighbor.label, neighbor.to),
        }))
        .sort((a, b) => b.value - a.value);
      expanded += options.length;
      const chosen = options[0];
      if (!chosen) break;
      walk = extend(walk, chosen.neighbor);
      if (typeFits(graph, chosen.neighbor.to, constraint)) {
        found.push(toPath(graph, question, walk, constraint));
      }
    }
    if (walk.steps.length > 0) found.push(toPath(graph, question, walk, constraint));
  }
  return { paths: rankPaths(found).slice(0, 8), expanded };
}

export function astarSearch(graph: KnowledgeGraph, question: string, starts: string[]): SearchOutput {
  const constraint = inferConstraint(question);
  const found: ReasonPath[] = [];
  let expanded = 0;
  type Node = Walk & { g: number; f: number };
  const open: Node[] = starts.map((start) => ({ nodes: [start], steps: [], g: 0, f: 0.4 }));
  while (open.length > 0 && expanded < EXPAND_BUDGET) {
    open.sort((a, b) => a.f - b.f);
    const current = open.shift();
    if (!current) break;
    expanded += 1;
    const tail = current.nodes[current.nodes.length - 1];
    if (current.steps.length >= 1 && typeFits(graph, tail, constraint)) {
      found.push(toPath(graph, question, current, constraint));
    }
    if (current.steps.length >= MAX_HOPS) continue;
    for (const neighbor of graph.neighbors(tail)) {
      if (current.nodes.includes(neighbor.to)) continue;
      const edge = semanticEdge(graph, question, neighbor.relationId, neighbor.label, neighbor.to);
      const nextWalk = extend(current, neighbor);
      const g = current.g + (1 - edge) + 0.05;
      const heuristic = typeFits(graph, neighbor.to, constraint) ? 0 : 0.35;
      open.push({ ...nextWalk, g, f: g + heuristic });
    }
  }
  return { paths: rankPaths(found).slice(0, 8), expanded };
}

export function mctsSearch(graph: KnowledgeGraph, question: string, starts: string[], iterations = 90): SearchOutput {
  const constraint = inferConstraint(question);
  const random = mulberry32(hashSeed(question + starts.join(",")));
  const found: ReasonPath[] = [];
  let expanded = 0;

  type McNode = {
    walk: Walk;
    parent: McNode | null;
    children: McNode[];
    untried: Neighbor[];
    visits: number;
    value: number;
  };

  for (const start of starts) {
    const root: McNode = {
      walk: { nodes: [start], steps: [] },
      parent: null,
      children: [],
      untried: [...graph.neighbors(start)],
      visits: 0,
      value: 0,
    };
    for (let i = 0; i < iterations; i += 1) {
      let node = root;
      while (node.untried.length === 0 && node.children.length > 0) {
        node = selectChild(node);
      }
      if (node.untried.length > 0 && node.walk.steps.length < MAX_HOPS) {
        const index = weightedIndex(node.untried, graph, question, random);
        const neighbor = node.untried.splice(index, 1)[0];
        if (!node.walk.nodes.includes(neighbor.to)) {
          const child: McNode = {
            walk: extend(node.walk, neighbor),
            parent: node,
            children: [],
            untried: graph.neighbors(neighbor.to).filter((item) => !node.walk.nodes.includes(item.to) && item.to !== neighbor.to),
            visits: 0,
            value: 0,
          };
          node.children.push(child);
          node = child;
          expanded += 1;
        }
      }
      const rolled = rollout(graph, question, node.walk, constraint, random);
      expanded += rolled.expanded;
      if (rolled.path) found.push(rolled.path);
      const reward = rolled.path?.score ?? 0;
      let cursor: McNode | null = node;
      while (cursor) {
        cursor.visits += 1;
        cursor.value += reward;
        cursor = cursor.parent;
      }
    }
  }
  return { paths: rankPaths(found).slice(0, 8), expanded };
}

export function gaSearch(
  graph: KnowledgeGraph,
  question: string,
  starts: string[],
  seeds: ReasonPath[] = [],
): SearchOutput {
  const constraint = inferConstraint(question);
  const random = mulberry32(hashSeed(`ga:${question}:${starts.join(",")}`));
  let population = seeds.map((path) => ({ nodes: path.nodes, steps: path.steps }));
  let expanded = 0;
  // Isolated entities cannot produce even the first step of a walk.
  const active = starts.filter((id) => graph.neighbors(id).some((edge) => edge.to !== id));
  if (active.length === 0) return { paths: rankPaths(seeds).slice(0, 8), expanded };
  while (population.length < 28) {
    const start = active[Math.floor(random() * active.length)];
    const walk = randomWalk(graph, start, random);
    expanded += walk.steps.length;
    if (walk.steps.length > 0) population.push(walk);
  }
  const scored = () =>
    population
      .map((walk) => toPath(graph, question, walk, constraint))
      .sort((a, b) => b.score - a.score);

  for (let generation = 0; generation < 14; generation += 1) {
    const ranked = scored();
    const next: Walk[] = ranked.slice(0, 2).map((path) => ({ nodes: path.nodes, steps: path.steps }));
    while (next.length < 28) {
      const parentA = tournament(ranked, random);
      const parentB = tournament(ranked, random);
      let child = crossover(parentA, parentB, random) ?? { nodes: parentA.nodes, steps: parentA.steps };
      if (random() < 0.45) child = mutate(graph, child, random);
      if (child.steps.length > 0) next.push(child);
    }
    population = next;
  }
  return { paths: rankPaths(scored()).slice(0, 8), expanded };
}

export function hybridSearch(graph: KnowledgeGraph, question: string, starts: string[]): SearchOutput {
  const mcts = mctsSearch(graph, question, starts, 110);
  const astar = astarSearch(graph, question, starts);
  const ga = gaSearch(graph, question, starts, [...mcts.paths, ...astar.paths].slice(0, 8));
  return {
    paths: rankPaths([...mcts.paths, ...astar.paths, ...ga.paths]).slice(0, 16),
    expanded: mcts.expanded + astar.expanded + ga.expanded,
  };
}

function extend(walk: Walk, neighbor: Neighbor): Walk {
  return {
    nodes: [...walk.nodes, neighbor.to],
    steps: [
      ...walk.steps,
      {
        from: neighbor.from,
        to: neighbor.to,
        relationId: neighbor.relationId,
        label: neighbor.label,
        direction: neighbor.direction,
      },
    ],
  };
}

function toPath(
  graph: KnowledgeGraph,
  question: string,
  walk: Walk,
  constraint: AnswerConstraint,
): ReasonPath {
  return {
    nodes: walk.nodes,
    steps: walk.steps,
    score: scorePath(graph, question, walk.nodes, walk.steps, constraint),
  };
}

function selectChild<T extends { visits: number; value: number; children: T[]; parent: T | null }>(node: T): T {
  const parentVisits = Math.max(1, node.visits);
  let best = node.children[0];
  let bestScore = -Infinity;
  for (const child of node.children) {
    const exploit = child.visits === 0 ? 1 : child.value / child.visits;
    const explore = Math.sqrt(Math.log(parentVisits + 1) / (child.visits + 1e-6));
    const score = exploit + 1.2 * explore;
    if (score > bestScore) {
      best = child;
      bestScore = score;
    }
  }
  return best;
}

function weightedIndex(
  options: Neighbor[],
  graph: KnowledgeGraph,
  question: string,
  random: () => number,
): number {
  const weights = options.map((neighbor) => 0.15 + semanticEdge(graph, question, neighbor.relationId, neighbor.label, neighbor.to));
  const total = weights.reduce((sum, value) => sum + value, 0);
  let ticket = random() * total;
  for (let i = 0; i < weights.length; i += 1) {
    ticket -= weights[i];
    if (ticket <= 0) return i;
  }
  return options.length - 1;
}

function rollout(
  graph: KnowledgeGraph,
  question: string,
  start: Walk,
  constraint: AnswerConstraint,
  random: () => number,
): { path: ReasonPath | null; expanded: number } {
  let walk = start;
  let expanded = 0;
  let best: ReasonPath | null =
    walk.steps.length > 0 && typeFits(graph, walk.nodes[walk.nodes.length - 1], constraint)
      ? toPath(graph, question, walk, constraint)
      : null;
  while (walk.steps.length < MAX_HOPS) {
    const options = graph.neighbors(walk.nodes[walk.nodes.length - 1]).filter((neighbor) => !walk.nodes.includes(neighbor.to));
    expanded += options.length;
    if (options.length === 0) break;
    const ranked = options
      .map((neighbor) => ({
        neighbor,
        value: semanticEdge(graph, question, neighbor.relationId, neighbor.label, neighbor.to) + random() * 0.08,
      }))
      .sort((a, b) => b.value - a.value);
    walk = extend(walk, ranked[0].neighbor);
    if (typeFits(graph, walk.nodes[walk.nodes.length - 1], constraint)) {
      const path = toPath(graph, question, walk, constraint);
      if (!best || path.score > best.score) best = path;
    }
  }
  return { path: best, expanded };
}

function randomWalk(graph: KnowledgeGraph, start: string, random: () => number): Walk {
  let walk: Walk = { nodes: [start], steps: [] };
  const hops = 1 + Math.floor(random() * MAX_HOPS);
  for (let i = 0; i < hops; i += 1) {
    const options = graph.neighbors(walk.nodes[walk.nodes.length - 1]).filter((neighbor) => !walk.nodes.includes(neighbor.to));
    if (options.length === 0) break;
    walk = extend(walk, options[Math.floor(random() * options.length)]);
  }
  return walk;
}

function tournament(ranked: ReasonPath[], random: () => number): ReasonPath {
  const a = ranked[Math.floor(random() * ranked.length)];
  const b = ranked[Math.floor(random() * ranked.length)];
  return a.score >= b.score ? a : b;
}

function crossover(a: ReasonPath, b: ReasonPath, random: () => number): Walk | null {
  const shared = a.nodes.find((id, index) => index > 0 && b.nodes.includes(id));
  if (!shared || random() < 0.2) return null;
  const leftIndex = a.nodes.indexOf(shared);
  const rightIndex = b.nodes.indexOf(shared);
  const nodes = [...a.nodes.slice(0, leftIndex + 1), ...b.nodes.slice(rightIndex + 1)];
  if (new Set(nodes).size !== nodes.length || nodes.length < 2 || nodes.length > MAX_HOPS + 1) return null;
  const steps = [...a.steps.slice(0, leftIndex), ...b.steps.slice(rightIndex)];
  if (steps.length !== nodes.length - 1) return null;
  return { nodes, steps };
}

function mutate(graph: KnowledgeGraph, walk: Walk, random: () => number): Walk {
  if (walk.steps.length === 0) return walk;
  const cut = Math.floor(random() * walk.steps.length);
  const prefix: Walk = { nodes: walk.nodes.slice(0, cut + 1), steps: walk.steps.slice(0, cut) };
  const options = graph.neighbors(prefix.nodes[prefix.nodes.length - 1]).filter((neighbor) => !prefix.nodes.includes(neighbor.to));
  if (options.length === 0) return walk;
  let next = extend(prefix, options[Math.floor(random() * options.length)]);
  while (next.steps.length < walk.steps.length && next.steps.length < MAX_HOPS) {
    const more = graph.neighbors(next.nodes[next.nodes.length - 1]).filter((neighbor) => !next.nodes.includes(neighbor.to));
    if (more.length === 0) break;
    next = extend(next, more[Math.floor(random() * more.length)]);
  }
  return next;
}
