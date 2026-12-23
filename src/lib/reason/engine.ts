import calibratorJson from "@/data/calibrator.json";
import { getGraph, type KnowledgeGraph } from "@/lib/kg/graph";
import type { Entity, FeatureVector, MethodId, ReasonPath, ReasonResult } from "@/lib/kg/types";
import { predict, type Calibrator } from "./calibrate";
import { evidenceAccepted, inspectEvidence } from "./evidence";
import { constraintScore, rankPaths, scorePath, typeFits } from "./score";
import { astarSearch, bfsSearch, gaSearch, greedySearch, hybridSearch, mctsSearch } from "./search";
import { inferConstraint, linkEntities, relationCue } from "./text";

const METHODS: MethodId[] = ["direct", "bfs", "greedy", "astar", "mcts", "ga", "hybrid", "hybrid_calibrated"];

export function isMethod(value: string): value is MethodId {
  return METHODS.includes(value as MethodId);
}

export function reason(
  question: string,
  method: MethodId = "hybrid_calibrated",
  graph: KnowledgeGraph = getGraph(),
  calibrator: Calibrator = calibratorJson as Calibrator,
): ReasonResult {
  const started = Date.now();
  const trimmed = question.trim();
  const linkedMentions = linkEntities(graph, trimmed);
  const linked = linkedMentions.map((item) => item.entity);
  const constraint = inferConstraint(trimmed);
  const starts = chooseStarts(linked);

  if (starts.length === 0) {
    return emptyResult(trimmed, method, linked, constraint.expectedType, "未能把问题链接到图谱中的主题实体，因此拒绝作答。", started);
  }

  if (method === "direct") {
    const guess = directGuess(graph, constraint.expectedType);
    return {
      question: trimmed,
      method,
      linked,
      expectedType: constraint.expectedType,
      answer: guess,
      abstained: false,
      confidence: 0.18,
      calibrated: null,
      path: null,
      alternatives: [],
      evidence: [],
      decision: "无检索基线不查找证据路径，直接给出图谱中的高频候选，容易形成无依据回答。",
      stats: { expanded: 0, candidates: 1, elapsedMs: Date.now() - started },
      features: null,
    };
  }

  const searched = runSearch(graph, trimmed, starts, method);
  const paths = rankPaths(searched.paths).filter((path) => path.steps.length > 0);
  const grounded = paths.find((path) => evidenceAccepted(inspectEvidence(graph, trimmed, path, paths.filter((item) => item !== path))));
  const best = method === "hybrid_calibrated" ? grounded ?? paths[0] ?? null : paths[0] ?? null;
  const second = paths.find((path) => path !== best) ?? null;
  const evidence = inspectEvidence(graph, trimmed, best, paths.filter((path) => path !== best));
  const features = best ? extractFeatures(graph, trimmed, best, second, linked.length > 0, evidence) : null;
  const calibrated = features ? predict(calibrator, features) : 0;
  const useCalibration = method === "hybrid_calibrated";
  const weak = !best || best.score < 0.42 || !typeFits(graph, best.nodes[best.nodes.length - 1], constraint);
  const abstained = useCalibration
    ? weak || !evidenceAccepted(evidence) || calibrated < calibrator.threshold
    : weak;
  const answer = !abstained && best ? graph.entity(best.nodes[best.nodes.length - 1]) : null;

  return {
    question: trimmed,
    method,
    linked,
    expectedType: constraint.expectedType,
    answer,
    abstained,
    confidence: best?.score ?? 0,
    calibrated: useCalibration ? calibrated : null,
    path: best,
    alternatives: paths.filter((path) => path !== best).slice(0, 3),
    evidence: best ? best.steps.map((step) => `${graph.entity(step.from).name} —${step.label}→ ${graph.entity(step.to).name}`) : [],
    decision: decideText(abstained, useCalibration, calibrated, calibrator.threshold, best, evidence.reasons, weak),
    stats: {
      expanded: searched.expanded,
      candidates: paths.length,
      elapsedMs: Date.now() - started,
    },
    features,
  };
}

export function extractFeatures(
  graph: KnowledgeGraph,
  question: string,
  path: ReasonPath,
  second: ReasonPath | null,
  linked: boolean,
  evidence = inspectEvidence(graph, question, path, second ? [second] : []),
): FeatureVector {
  const constraint = inferConstraint(question);
  const end = path.nodes[path.nodes.length - 1];
  const cues = path.steps.map((step) => relationCue(question, graph.relation(step.relationId), step.label));
  return {
    pathScore: path.score,
    typeMatch: typeFits(graph, end, constraint) ? 1 : 0,
    cueHit: cues.length === 0 ? 0 : cues.reduce((sum, value) => sum + value, 0) / cues.length,
    coverage: path.score,
    margin: Math.max(0, path.score - (second?.score ?? 0)),
    hopNorm: path.steps.length / 3,
    linked: linked ? 1 : 0,
    constraintFit: constraintScore(graph, question, path.nodes, constraint),
    relationSupport: evidence.relationSupport,
    mentionFit: evidence.mentionFit,
    schemaOk: evidence.schemaOk,
  };
}

function runSearch(graph: KnowledgeGraph, question: string, starts: string[], method: MethodId) {
  switch (method) {
    case "bfs":
      return bfsSearch(graph, question, starts);
    case "greedy":
      return greedySearch(graph, question, starts);
    case "astar":
      return astarSearch(graph, question, starts);
    case "mcts":
      return mctsSearch(graph, question, starts);
    case "ga":
      return gaSearch(graph, question, starts);
    case "hybrid":
    case "hybrid_calibrated":
      return hybridSearch(graph, question, starts);
    default:
      return hybridSearch(graph, question, starts);
  }
}

function chooseStarts(linked: Entity[]): string[] {
  const topical = linked.filter((entity) => entity.type !== "Place" || linked.length === 1);
  const chosen = (topical.length > 0 ? topical : linked).slice(0, 2);
  return chosen.map((entity) => entity.id);
}

function directGuess(graph: KnowledgeGraph, expectedType: Entity["type"] | null): Entity {
  const pool = graph.allEntities().filter((entity) => (expectedType ? entity.type === expectedType : true));
  const ranked = pool
    .map((entity) => ({ entity, degree: graph.neighbors(entity.id).length }))
    .sort((a, b) => b.degree - a.degree || a.entity.id.localeCompare(b.entity.id));
  return ranked[0]?.entity ?? graph.allEntities()[0];
}

function decideText(
  abstained: boolean,
  useCalibration: boolean,
  calibrated: number,
  threshold: number,
  best: ReasonPath | null,
  reasons: string[],
  weak: boolean,
): string {
  if (!best) return "搜索没有得到满足答案类型约束的路径，系统拒绝作答。";
  if (abstained && weak) {
    return best.score < 0.42
      ? "候选路径得分低于最低要求（0.42），系统拒绝作答。"
      : "候选答案不符合识别出的类型约束，系统拒绝作答。";
  }
  if (abstained && useCalibration) {
    const detail = reasons.length > 0 ? reasons.join("；") : `校准概率 ${calibrated.toFixed(2)} 低于阈值 ${threshold.toFixed(2)}`;
    return `证据不足，系统拒绝作答以抑制幻觉。${detail}。`;
  }
  if (abstained) return "最佳路径得分或类型约束不足，系统拒绝作答。";
  if (useCalibration) {
    return `答案由图谱路径支撑，校准概率 ${calibrated.toFixed(2)} 达到阈值 ${threshold.toFixed(2)}。`;
  }
  return "答案取自得分最高且满足类型约束的图谱路径。";
}

function emptyResult(
  question: string,
  method: MethodId,
  linked: Entity[],
  expectedType: ReasonResult["expectedType"],
  decision: string,
  started: number,
): ReasonResult {
  return {
    question,
    method,
    linked,
    expectedType,
    answer: null,
    abstained: true,
    confidence: 0,
    calibrated: method === "hybrid_calibrated" ? 0 : null,
    path: null,
    alternatives: [],
    evidence: [],
    decision,
    stats: { expanded: 0, candidates: 0, elapsedMs: Date.now() - started },
    features: null,
  };
}

export function describePath(graph: KnowledgeGraph, path: ReasonPath | null): string[] {
  if (!path) return [];
  return path.nodes.map((id) => graph.entity(id).name);
}

// Keep scorePath referenced for experiment diagnostics if needed.
export { scorePath };
