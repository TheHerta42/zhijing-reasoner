import { Workbench } from "@/components/workbench";
import { getGraph } from "@/lib/kg/graph";

export default function HomePage() {
  const graph = getGraph();
  return (
    <div className="space-y-5">
      <Workbench />
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="实体" value={String(graph.allEntities().length)} />
        <Stat label="三元组" value={String(graph.tripleCount())} />
        <Stat label="默认策略" value="混合搜索并校准" />
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#d9e2ec] bg-[#fffdf8] px-4 py-4">
      <p className="text-sm text-[#52606d]">{label}</p>
      <p className="mt-1 text-xl text-[#1d3557]">{value}</p>
    </div>
  );
}
