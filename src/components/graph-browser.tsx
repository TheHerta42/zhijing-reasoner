"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";

type Neighbor = { label: string; id: string; name: string; type: string };
type EntityCard = {
  id: string;
  name: string;
  type: string;
  summary: string;
  neighbors: Neighbor[];
};

export function GraphBrowser() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entities, setEntities] = useState<EntityCard[]>([]);
  const [meta, setMeta] = useState({ entityCount: 0, tripleCount: 0 });

  useEffect(() => {
    const handle = setTimeout(() => {
      setLoading(true);
      fetch(`/api/graph?q=${encodeURIComponent(query)}`)
        .then(async (response) => {
          if (!response.ok) throw new Error("图谱读取失败");
          return response.json();
        })
        .then((data) => {
          setEntities(data.entities);
          setMeta({ entityCount: data.entityCount, tripleCount: data.tripleCount });
          setError(null);
        })
        .catch(() => setError("图谱暂时无法读取。"))
        .finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(handle);
  }, [query]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#d9e2ec] bg-[#fffdf8] p-5">
        <h1 className="font-serif text-3xl text-[#1d3557]">知识图谱</h1>
        <p className="mt-2 text-sm text-[#52606d]">
          当前收录 {meta.entityCount} 个实体、{meta.tripleCount} 条三元组。可按人名、机构、概念检索。
        </p>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="例如：辛顿、AlphaGo、知识图谱"
          className="mt-4 bg-white"
        />
      </div>
      {loading ? <p className="text-sm text-[#52606d]">正在读取图谱…</p> : null}
      {error ? <p className="text-sm text-[#9b2226]">{error}</p> : null}
      {!loading && !error && entities.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#d9e2ec] bg-[#fffdf8] p-6 text-sm text-[#52606d]">没有匹配的实体。换一个更短的关键词试试。</p>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {entities.map((entity) => (
          <article key={entity.id} className="rounded-2xl border border-[#d9e2ec] bg-[#fffdf8] p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg text-[#1d3557]">{entity.name}</h2>
              <span className="rounded-full bg-[#eef3f8] px-2 py-0.5 text-xs text-[#1d3557]">{entity.type}</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-[#52606d]">{entity.summary}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {entity.neighbors.map((neighbor) => (
                <li key={`${entity.id}-${neighbor.label}-${neighbor.id}`}>
                  {neighbor.label} → {neighbor.name}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}
