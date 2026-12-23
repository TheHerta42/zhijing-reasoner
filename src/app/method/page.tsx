const blocks = [
  {
    title: "问题",
    body: "多跳问题不能靠单条事实直接回答。若系统不检索证据，就容易给出流畅但无依据的答案。本系统把问答限制在可核验的知识图谱路径上。",
  },
  {
    title: "语义引导",
    body: "问题先做实体链接和答案类型判断。关系别名、字符片段重合和约束实体共同构成语义分数，用来引导扩展方向。当前实现离线运行，不依赖外部大模型接口。",
  },
  {
    title: "搜索",
    body: "A* 用路径代价和类型启发做最佳优先扩展；蒙特卡洛树搜索用 UCT 在探索与利用之间折中；遗传算法对候选路径做选择、交叉和变异。混合策略合并三者的候选，再按统一分数排序。",
  },
  {
    title: "特征校准",
    body: "小样本逻辑回归读取路径得分、关系覆盖、约束满足和模式匹配等特征。若问题超出图谱范围、证据关系缺失，或存在多个同样成立的答案，系统拒绝作答。",
  },
];

export default function MethodPage() {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[#d9e2ec] bg-[#fffdf8] p-5">
        <h1 className="font-serif text-3xl text-[#1d3557]">方法说明</h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[#52606d]">
          对应课程主线中的混合推理路径搜索：经典启发式搜索、遗传算法优化、语义引导，以及用检索证据抑制无依据回答。
        </p>
        <p className="mt-3 text-sm">
          <a className="underline" href="/demo/zhijing-demo.mp4">下载运行演示</a>
        </p>
      </section>
      {blocks.map((block) => (
        <section key={block.title} className="rounded-2xl border border-[#d9e2ec] bg-[#fffdf8] p-5">
          <h2 className="text-xl text-[#1d3557]">{block.title}</h2>
          <p className="mt-2 text-sm leading-7 text-[#52606d]">{block.body}</p>
        </section>
      ))}
    </div>
  );
}
