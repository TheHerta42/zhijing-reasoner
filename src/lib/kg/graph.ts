import kgJson from "@/data/kg.json";
import type { Entity, KnowledgeGraphData, Neighbor, Relation } from "./types";

const data = kgJson as KnowledgeGraphData;

const COUNTRIES = new Set(["uk", "canada", "france", "china", "usa", "israel"]);

export class KnowledgeGraph {
  readonly title: string;
  readonly entities: Map<string, Entity>;
  readonly relations: Map<string, Relation>;
  private readonly outgoing = new Map<string, Neighbor[]>();

  constructor(source: KnowledgeGraphData = data) {
    this.title = source.title;
    this.entities = new Map(source.entities.map((entity) => [entity.id, entity]));
    this.relations = new Map(source.relations.map((relation) => [relation.id, relation]));
    for (const entity of source.entities) this.outgoing.set(entity.id, []);
    for (const [head, relationId, tail] of source.triples) {
      const relation = this.relations.get(relationId);
      if (!relation || !this.entities.has(head) || !this.entities.has(tail)) {
        throw new Error(`非法三元组: ${head} ${relationId} ${tail}`);
      }
      this.outgoing.get(head)?.push({
        from: head,
        to: tail,
        relationId,
        label: relation.name,
        direction: "out",
      });
      this.outgoing.get(tail)?.push({
        from: tail,
        to: head,
        relationId,
        label: relation.inverse,
        direction: "in",
      });
    }
  }

  entity(id: string): Entity {
    const found = this.entities.get(id);
    if (!found) throw new Error(`未知实体: ${id}`);
    return found;
  }

  relation(id: string): Relation {
    const found = this.relations.get(id);
    if (!found) throw new Error(`未知关系: ${id}`);
    return found;
  }

  neighbors(id: string): Neighbor[] {
    return this.outgoing.get(id) ?? [];
  }

  isCountry(id: string): boolean {
    return COUNTRIES.has(id);
  }

  isCity(id: string): boolean {
    const entity = this.entities.get(id);
    return Boolean(entity && entity.type === "Place" && !COUNTRIES.has(id));
  }

  allEntities(): Entity[] {
    return [...this.entities.values()];
  }

  tripleCount(): number {
    let count = 0;
    for (const list of this.outgoing.values()) count += list.filter((item) => item.direction === "out").length;
    return count;
  }
}

let cached: KnowledgeGraph | null = null;

export function getGraph(): KnowledgeGraph {
  if (!cached) cached = new KnowledgeGraph();
  return cached;
}
