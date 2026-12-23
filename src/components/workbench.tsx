"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { MethodId, ReasonResult } from "@/lib/kg/types";

const METHODS: { id: MethodId; label: string }[] = [
  { id: "hybrid_calibrated", label: "混合搜索 + 特征校准" },
  { id: "hybrid", label: "混合搜索" },
  { id: "astar", label: "A* 搜索" },
  { id: "mcts", label: "蒙特卡洛树搜索" },
  { id: "ga", label: "遗传算法" },
  { id: "greedy", label: "贪心语义游走" },
  { id: "bfs", label: "广度优先最短路" },
  { id: "direct", label: "无检索基线" },
];

const EXAMPLES = [
  "提出图灵测试的学者出生于哪个国家？",
  "杰弗里·辛顿任教的大学位于哪个国家？",
  "获得诺贝尔物理学奖且出生于伦敦的学者是谁？",
  "艾伦·图灵发明了哪一种中文大模型？",
  "提出图灵测试的学者任职的英国大学位于哪座城市？",
];

export function Workbench() {
  const [question, setQuestion] = useState(EXAMPLES[0]);
  const [method, setMethod] = useState<MethodId>("hybrid_calibrated");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReasonResult | null>(null);
  const [visibleSteps, setVisibleSteps] = useState(0);

  const pathNames = useMemo(() => {
    if (!result?.path) return [];
    return result.evidence;
  }, [result]);

  async function run(nextQuestion = question, nextMethod = method) {
    setLoading(true);
    setError(null);
    setResult(null);
    setVisibleSteps(0);
    try {
      const response = await fetch("/api/reason", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: nextQuestion, method: nextMethod }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "推理失败");
        return;
      }
      const typed = data as ReasonResult;
      setResult(typed);
      const total = typed.evidence.length;
      for (let i = 1; i <= total; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 280));
        setVisibleSteps(i);
      }
    } catch {
      setError("无法连接推理服务，请确认后台已启动。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <section className="rounded-2xl border border-[#d9e2ec] bg-[#fffdf8] p-5 shadow-sm">
        <p className="text-sm tracking-[0.18em] text-[#9a6b2f]">COURSE SYSTEM</p>
        <h1 className="mt-2 font-serif text-3xl text-[#1d3557]">在图谱上把推理路径走出来</h1>
        <p className="mt-3 text-sm leading-7 text-[#52606d]">
          输入一个需要多跳才能回答的问题。系统先链接主题实体，再用搜索找到证据路径；若证据不足或问题超出图谱范围，默认方法会拒绝作答。
        </p>
        <label className="mt-5 block text-sm font-medium" htmlFor="question">
          问题
        </label>
        <Textarea
          id="question"
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className="mt-2 min-h-28 bg-white"
          maxLength={120}
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              className="rounded-full bg-[#eef3f8] px-3 py-1 text-left text-xs text-[#1d3557] hover:bg-[#d9e6f2]"
              onClick={() => {
                setQuestion(example);
                void run(example, method);
              }}
            >
              {example}
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <select
            aria-label="推理方法"
            className="h-10 rounded-lg border border-[#d9e2ec] bg-white px-3 text-sm"
            value={method}
            onChange={(event) => setMethod(event.target.value as MethodId)}
          >
            {METHODS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <Button className="h-10 px-4" onClick={() => void run()} disabled={loading}>
            {loading ? "正在搜索路径…" : "开始推理"}
          </Button>
        </div>
        {error ? <p className="mt-3 text-sm text-[#9b2226]">{error}</p> : null}
      </section>

      <section className="rounded-2xl border border-[#d9e2ec] bg-[#1d3557] p-5 text-[#f8f4ec] shadow-sm">
        {!result && !loading ? (
          <div className="flex h-full min-h-72 flex-col justify-center">
            <p className="text-sm text-[#d9e2ec]">等待问题</p>
            <p className="mt-2 text-2xl">答案会连同证据路径一起出现</p>
            <p className="mt-3 text-sm leading-7 text-[#d9e2ec]">可回答的问题给出路径；图谱覆盖不到的问题应当拒答，而不是编一个看起来合理的结果。</p>
          </div>
        ) : null}
        {loading && !result ? <p className="text-sm text-[#d9e2ec]">正在扩展候选路径并核对证据…</p> : null}
        {result ? (
          <div>
            <p className="text-sm text-[#d9e2ec]">{result.abstained ? "拒绝作答" : "图谱作答"}</p>
            <p className="mt-2 text-3xl">{result.abstained ? "证据不足" : result.answer?.name}</p>
            <p className="mt-3 text-sm leading-7 text-[#e7eef5]">{result.decision}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-[#d9e2ec]">{result.abstained ? "未采纳候选得分" : "路径得分"}</dt>
                <dd>{result.confidence.toFixed(3)}</dd>
              </div>
              <div>
                <dt className="text-[#d9e2ec]">校准概率</dt>
                <dd>{result.calibrated === null ? "未启用" : result.calibrated.toFixed(3)}</dd>
              </div>
              <div>
                <dt className="text-[#d9e2ec]">扩展节点</dt>
                <dd>{result.stats.expanded}</dd>
              </div>
              <div>
                <dt className="text-[#d9e2ec]">耗时</dt>
                <dd>{result.stats.elapsedMs} ms</dd>
              </div>
            </dl>
            <div className="mt-5 space-y-2">
              {result.abstained && result.path ? (
                <p className="text-sm text-[#d9e2ec]">搜索曾找到候选路径，但证据核对未通过，因此不把它当作答案依据。</p>
              ) : null}
              {!result.abstained && pathNames.length === 0 ? <p className="text-sm text-[#d9e2ec]">没有可展示的证据路径。</p> : null}
              {!result.abstained
                ? pathNames.slice(0, visibleSteps).map((step) => (
                    <p key={step} className="rounded-lg bg-white/10 px-3 py-2 text-sm">
                      {step}
                    </p>
                  ))
                : null}
            </div>
            {result.linked.length > 0 ? (
              <p className="mt-4 text-xs text-[#d9e2ec]">链接实体：{result.linked.map((entity) => entity.name).join("、")}</p>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
