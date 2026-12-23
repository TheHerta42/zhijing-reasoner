import type { Entity, EntityType, Relation } from "@/lib/kg/types";
import type { KnowledgeGraph } from "@/lib/kg/graph";

const STOP = new Set("的了吗呢是在和与及或哪什么谁哪里哪个哪座哪所请问一个这个那个".split(""));

export function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, "");
}

export function bigrams(text: string): string[] {
  const value = normalize(text);
  if (value.length <= 1) return value ? [value] : [];
  const grams: string[] = [];
  for (let i = 0; i < value.length - 1; i += 1) grams.push(value.slice(i, i + 2));
  return grams;
}

export function dice(a: string, b: string): number {
  const left = bigrams(a);
  const right = bigrams(b);
  if (left.length === 0 || right.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const gram of left) counts.set(gram, (counts.get(gram) ?? 0) + 1);
  let overlap = 0;
  for (const gram of right) {
    const remain = counts.get(gram) ?? 0;
    if (remain > 0) {
      overlap += 1;
      counts.set(gram, remain - 1);
    }
  }
  return (2 * overlap) / (left.length + right.length);
}

export function contentChars(text: string): string[] {
  return [...normalize(text)].filter((char) => !STOP.has(char) && /[\u4e00-\u9fffa-z0-9]/i.test(char));
}

export type LinkedMention = {
  entity: Entity;
  mention: string;
  start: number;
};

export function linkEntities(graph: KnowledgeGraph, question: string): LinkedMention[] {
  const text = normalize(question);
  const mentions: { entity: Entity; mention: string }[] = [];
  for (const entity of graph.allEntities()) {
    const names = [entity.name, ...entity.aliases];
    for (const name of names) {
      const mention = normalize(name);
      if (mention.length >= 2) mentions.push({ entity, mention });
    }
  }
  mentions.sort((a, b) => b.mention.length - a.mention.length);
  const occupied = new Array(text.length).fill(false);
  const linked: LinkedMention[] = [];
  const seen = new Set<string>();
  for (const item of mentions) {
    let from = 0;
    while (from <= text.length - item.mention.length) {
      const start = text.indexOf(item.mention, from);
      if (start < 0) break;
      const end = start + item.mention.length;
      const free = occupied.slice(start, end).every((flag) => !flag);
      if (free && !seen.has(item.entity.id)) {
        for (let i = start; i < end; i += 1) occupied[i] = true;
        seen.add(item.entity.id);
        linked.push({ entity: item.entity, mention: item.mention, start });
        break;
      }
      from = start + 1;
    }
  }
  linked.sort((a, b) => a.start - b.start);
  return linked;
}

export type AnswerConstraint = {
  expectedType: EntityType | null;
  placeLevel: "city" | "country" | null;
  orgKind: "university" | "company" | null;
};

export function inferConstraint(question: string): AnswerConstraint {
  const text = normalize(question);
  let expectedType: EntityType | null = null;
  let placeLevel: "city" | "country" | null = null;
  let orgKind: "university" | "company" | null = null;

  if (/哪个国家|哪国|所属国家|国家是/.test(text)) {
    expectedType = "Place";
    placeLevel = "country";
  } else if (/哪座城市|哪个城市|哪座城|城市|哪里|何地|出生于哪|位于哪/.test(text)) {
    expectedType = "Place";
    if (/城市|哪座/.test(text)) placeLevel = "city";
  }

  if (/哪所大学|哪所学校|任教的大学|任职的大学|大学位于/.test(text) && !/位于哪/.test(text)) {
    expectedType = "Org";
    orgKind = "university";
  } else if (/大学|学院/.test(text) && /位于|哪座|哪个国家|哪里/.test(text)) {
    orgKind = "university";
  }

  if (/中国公司|哪家公司|公司位于/.test(text)) orgKind = "company";

  if (!expectedType) {
    if (/谁|哪位|哪个人|学者是|源自谁|命名源自/.test(text)) expectedType = "Person";
    else if (/哪所|哪个机构|哪家|任职于哪|机构/.test(text)) expectedType = "Org";
    else if (/哪个领域|什么领域/.test(text)) expectedType = "Field";
    else if (/什么|哪种|哪一种|哪项|何种/.test(text)) expectedType = "Concept";
  }

  if (/奖项|图灵奖|诺贝尔/.test(text) && /哪一项|什么奖/.test(text)) expectedType = "Award";
  return { expectedType, placeLevel, orgKind };
}

export function relationCue(question: string, relation: Relation, label: string): number {
  const text = normalize(question);
  const phrases = [label, relation.name, relation.inverse, ...relation.aliases];
  let best = 0;
  for (const phrase of phrases) {
    const key = normalize(phrase);
    if (!key) continue;
    if (text.includes(key)) best = Math.max(best, 1);
    else best = Math.max(best, dice(text, key));
  }
  return best;
}

export function universityLike(entity: Entity): boolean {
  return entity.type === "Org" && /大学|学院/.test(entity.name);
}

export function companyLike(entity: Entity): boolean {
  return entity.type === "Org" && !universityLike(entity);
}
