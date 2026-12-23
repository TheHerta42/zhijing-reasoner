import { NextResponse } from "next/server";
import { getGraph } from "@/lib/kg/graph";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().slice(0, 40);
  const graph = getGraph();
  const entities = graph.allEntities().filter((entity) => {
    if (!query) return true;
    const haystack = [entity.name, entity.summary, ...entity.aliases].join(" ");
    return haystack.toLowerCase().includes(query.toLowerCase());
  });
  const limited = entities.slice(0, 24).map((entity) => ({
    ...entity,
    neighbors: graph.neighbors(entity.id).slice(0, 12).map((neighbor) => ({
      label: neighbor.label,
      id: neighbor.to,
      name: graph.entity(neighbor.to).name,
      type: graph.entity(neighbor.to).type,
    })),
  }));
  return NextResponse.json({
    title: graph.title,
    entityCount: graph.allEntities().length,
    tripleCount: graph.tripleCount(),
    entities: limited,
  });
}
