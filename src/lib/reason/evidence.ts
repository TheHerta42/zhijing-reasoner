import type { KnowledgeGraph } from "@/lib/kg/graph";
import type { ReasonPath } from "@/lib/kg/types";
import { inferConstraint, linkEntities, normalize } from "./text";

const QUESTION_LEXICON = [
  "学者", "设想", "数据集", "方法", "理论", "模型", "网络", "语言", "领域", "目标", "学科",
  "城市", "国家", "大学", "学院", "机构", "公司", "首都", "奖项", "成果", "算法", "学习",
  "提出", "研发", "构建", "设计", "推广", "命名", "获得", "任职", "任教", "出生", "位于",
  "使用", "属于", "源于", "支撑", "用于", "发明", "设立", "总部", "对应", "共同", "且",
  "哪位", "哪所", "哪座", "哪个", "哪家", "什么", "哪里", "谁", "请问", "中国", "英国",
  "搜索", "测试", "程序", "设想", "之一", "且出生", "物理学",
  "哪一类", "一类", "哪一种", "哪项", "学习方法", "得主", "中文大模型", "大模型",
];

const OUT_OF_SCHEMA = ["哪一年", "哪年", "街道", "火星", "量子计算机", "中文大模型", "量子纠缠"];

export type EvidenceReport = {
  schemaOk: number;
  relationSupport: number;
  mentionFit: number;
  unique: number;
  reasons: string[];
};

export function inspectEvidence(
  graph: KnowledgeGraph,
  question: string,
  path: ReasonPath | null,
  alternatives: ReasonPath[],
): EvidenceReport {
  const reasons: string[] = [];
  const text = normalize(question);
  let schemaOk = 1;
  for (const cue of OUT_OF_SCHEMA) {
    if (text.includes(normalize(cue))) {
      schemaOk = 0;
      reasons.push(`问题包含图谱未覆盖的条件“${cue}”`);
    }
  }
  const unknown = unknownChunks(graph, question);
  if (unknown.length > 0) {
    schemaOk = 0;
    reasons.push(`问题中的“${unknown.join("、")}”无法链接到图谱`);
  }

  if (!path) {
    return { schemaOk, relationSupport: 0, mentionFit: 0, unique: 0, reasons: [...reasons, "没有检索到证据路径"] };
  }

  const relationSupport = requiredRelationSupport(question, path, graph);
  if (relationSupport < 1) reasons.push("路径没有覆盖问题所要求的关系");

  const mentionFit = mentionSupport(graph, question, path);
  if (mentionFit < 1) reasons.push("问题中的约束实体没有出现在证据路径上");

  const end = path.nodes[path.nodes.length - 1];
  const mentioned = new Set(
    graph.allEntities().filter((entity) => question.includes(entity.name) || entity.aliases.some((alias) => alias.length >= 2 && question.includes(alias))).map((entity) => entity.id),
  );
  const rival = alternatives.find((item) => {
    const rivalEnd = item.nodes.at(-1) ?? "";
    if (rivalEnd === end || mentioned.has(rivalEnd) || item.steps.length > path.steps.length) return false;
    if (path.score - item.score >= 0.02) return false;
    return requiredRelationSupport(question, item, graph) === 1 && mentionSupport(graph, question, item) === 1;
  });
  const unique = rival ? 0 : 1;
  if (!unique && schemaOk === 1) reasons.push("存在得分接近的不同答案，问题在当前图谱中不唯一");

  return { schemaOk, relationSupport, mentionFit, unique, reasons };
}

export function evidenceAccepted(report: EvidenceReport): boolean {
  return report.schemaOk === 1 && report.relationSupport === 1 && report.mentionFit === 1 && report.unique === 1;
}

function requiredRelationSupport(question: string, path: ReasonPath, graph?: KnowledgeGraph): number {
  const text = normalize(question);
  const relationIds = new Set(path.steps.map((step) => step.relationId));
  const answerId = path.nodes[path.nodes.length - 1];
  if (graph) {
    for (const edge of graph.neighbors(answerId)) relationIds.add(edge.relationId);
  }
  const required: string[][] = [];
  if (/出生|生于|哪里人/.test(text)) required.push(["born_in"]);
  if (/首都/.test(text)) required.push(["capital_of"]);
  if (/任职|任教|就职/.test(text)) required.push(["works_at"]);
  if (/位于|哪座城市|哪个国家|所在城市/.test(text)) required.push(["located_in", "capital_of", "born_in"]);
  if (/提出|推广|研发|构建|设计|发明/.test(text)) required.push(["proposed", "named", "developed"]);
  if (/获得|获奖|得主/.test(text)) required.push(["awarded"]);
  if (/命名源自|以谁命名/.test(text)) required.push(["named_after"]);
  if (/使用了|使用什么/.test(text)) required.push(["used_by"]);
  if (/属于哪个领域|什么领域/.test(text)) required.push(["field"]);
  if (/源于|基于/.test(text)) required.push(["based_on"]);
  if (/支撑/.test(text)) required.push(["supports", "developed"]);
  if (/用于什么|用于哪/.test(text)) required.push(["aims_at", "evaluates", "used_by"]);
  if (required.length === 0) return 1;
  const hit = required.filter((group) => group.some((id) => relationIds.has(id))).length;
  return hit / required.length;
}

function mentionSupport(graph: KnowledgeGraph, question: string, path: ReasonPath): number {
  const constraint = inferConstraint(question);
  const linked = linkEntities(graph, question);
  const required = linked.filter((item) => {
    if (constraint.expectedType && item.entity.type === constraint.expectedType) return false;
    if (constraint.placeLevel && item.entity.type === "Place") return false;
    return true;
  });
  if (required.length === 0) return 1;
  const nodes = new Set(path.nodes);
  const answerId = path.nodes[path.nodes.length - 1];
  const hit = required.filter((item) => nodes.has(item.entity.id) || anchored(graph, answerId, item.entity.id)).length;
  return hit / required.length;
}

function anchored(graph: KnowledgeGraph, answerId: string, constraintId: string): boolean {
  return graph.neighbors(answerId).some((edge) => edge.to === constraintId);
}

function unknownChunks(graph: KnowledgeGraph, question: string): string[] {
  let rest = normalize(question);
  const vocab = [
    ...graph.allEntities().flatMap((entity) => [entity.name, ...entity.aliases]),
    ...[...graph.relations.values()].flatMap((relation) => [relation.name, relation.inverse, ...relation.aliases]),
    ...QUESTION_LEXICON,
  ]
    .map(normalize)
    .filter((item) => item.length >= 1)
    .sort((a, b) => b.length - a.length);
  for (const word of vocab) rest = rest.split(word).join("");
  rest = rest.replace(/[？?，,。．、的了吗呢是在和与及或]/g, "");
  const chunks = rest.match(/[\u4e00-\u9fff]{2,}|[a-z0-9]{3,}/g) ?? [];
  return [...new Set(chunks)];
}
