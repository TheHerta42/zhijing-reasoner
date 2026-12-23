export type EntityType = "Person" | "Org" | "Place" | "Concept" | "Work" | "Award" | "Field";

export type Entity = {
  id: string;
  name: string;
  aliases: string[];
  type: EntityType;
  summary: string;
};

export type Relation = {
  id: string;
  name: string;
  inverse: string;
  aliases: string[];
};

export type Triple = [string, string, string];

export type KnowledgeGraphData = {
  title: string;
  entities: Entity[];
  relations: Relation[];
  triples: Triple[];
};

export type Neighbor = {
  from: string;
  to: string;
  relationId: string;
  label: string;
  direction: "out" | "in";
};

export type PathStep = {
  from: string;
  to: string;
  relationId: string;
  label: string;
  direction: "out" | "in";
};

export type ReasonPath = {
  nodes: string[];
  steps: PathStep[];
  score: number;
};

export type MethodId =
  | "direct"
  | "bfs"
  | "greedy"
  | "astar"
  | "mcts"
  | "ga"
  | "hybrid"
  | "hybrid_calibrated";

export type QuestionItem = {
  id: string;
  split: "calib" | "test";
  text: string;
  answerId: string | null;
  hops: number;
  answerable: boolean;
};

export type SearchStats = {
  expanded: number;
  candidates: number;
  elapsedMs: number;
};

export type FeatureVector = {
  pathScore: number;
  typeMatch: number;
  cueHit: number;
  coverage: number;
  margin: number;
  hopNorm: number;
  linked: number;
  constraintFit: number;
  relationSupport: number;
  mentionFit: number;
  schemaOk: number;
};

export type ReasonResult = {
  question: string;
  method: MethodId;
  linked: Entity[];
  expectedType: EntityType | null;
  answer: Entity | null;
  abstained: boolean;
  confidence: number;
  calibrated: number | null;
  path: ReasonPath | null;
  alternatives: ReasonPath[];
  evidence: string[];
  decision: string;
  stats: SearchStats;
  features: FeatureVector | null;
};
