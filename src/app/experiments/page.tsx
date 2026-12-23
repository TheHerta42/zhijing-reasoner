import results from "@/data/experiment-results.json";

const LABELS: Record<string, string> = {
  direct: "无检索基线",
  bfs: "广度优先最短路",
  greedy: "贪心语义游走",
  astar: "A* 搜索",
  mcts: "蒙特卡洛树搜索",
  ga: "遗传算法",
  hybrid: "混合搜索",
  hybrid_calibrated: "混合搜索 + 特征校准",
};

function pct(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export default function ExperimentsPage() {
  const methods = Object.entries(results.methods);
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#d9e2ec] bg-[#fffdf8] p-5">
        <h1 className="font-serif text-3xl text-[#1d3557]">对比实验</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#52606d]">
          测试集共 {results.splits.test} 题，校准集 {results.splits.calib} 题。Hits@1 只统计可回答问题；幻觉率统计不可回答问题上仍然给出答案的比例。图谱含 {results.graph.entities} 个实体、{results.graph.triples} 条三元组。其中 1 题与校准集重复。末列只检查是否拒答或答案是否等于路径终点，不评价证据完整性。这是课程规模的封闭评测，不是开放域排行榜。
        </p>
      </section>
      <section className="overflow-x-auto rounded-2xl border border-[#d9e2ec] bg-[#fffdf8]">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[#eef3f8] text-[#1d3557]">
            <tr>
              <th className="px-4 py-3">方法</th>
              <th className="px-4 py-3">Hits@1</th>
              <th className="px-4 py-3">拒答率</th>
              <th className="px-4 py-3">幻觉率</th>
              <th className="px-4 py-3">总准确率</th>
              <th className="px-4 py-3">终点一致或拒答</th>
            </tr>
          </thead>
          <tbody>
            {methods.map(([id, row]) => (
              <tr key={id} className="border-t border-[#e6edf3]">
                <td className="px-4 py-3 font-medium">{LABELS[id] ?? id}</td>
                <td className="px-4 py-3">{pct(row.metrics.hitsAt1)}</td>
                <td className="px-4 py-3">{pct(row.metrics.abstention)}</td>
                <td className="px-4 py-3">{pct(row.metrics.hallucination)}</td>
                <td className="px-4 py-3">{pct(row.metrics.accuracy)}</td>
                <td className="px-4 py-3">{pct(row.metrics.faithfulness)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="grid gap-3">
        {methods.map(([id, row]) => (
          <div key={id} className="rounded-xl border border-[#d9e2ec] bg-[#fffdf8] px-4 py-3">
            <div className="mb-2 flex justify-between text-sm">
              <span>{LABELS[id] ?? id}</span>
              <span>幻觉率 {pct(row.metrics.hallucination)}</span>
            </div>
            <div className="h-2 rounded-full bg-[#efe8da]">
              <div className="h-2 rounded-full bg-[#9a6b2f]" style={{ width: pct(row.metrics.hallucination) }} />
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
