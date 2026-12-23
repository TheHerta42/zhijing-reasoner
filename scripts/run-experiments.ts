import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import questions from "../src/data/questions.json";
import { getGraph } from "../src/lib/kg/graph";
import type { MethodId, QuestionItem } from "../src/lib/kg/types";
import { trainCalibrator, type Calibrator } from "../src/lib/reason/calibrate";
import { inspectEvidence } from "../src/lib/reason/evidence";
import { extractFeatures, reason } from "../src/lib/reason/engine";

const methods: MethodId[] = ["direct", "bfs", "greedy", "astar", "mcts", "ga", "hybrid", "hybrid_calibrated"];
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const graph = getGraph();
const items = questions as QuestionItem[];

function collect(method: MethodId, split: "calib" | "test", calibrator?: Calibrator) {
  return items
    .filter((item) => item.split === split)
    .map((item) => {
      const result = reason(item.text, method, graph, calibrator);
      const predicted = result.abstained ? null : result.answer?.id ?? null;
      const correct = item.answerable ? predicted === item.answerId : result.abstained;
      const faithful = result.abstained || Boolean(result.path && result.answer && result.path.nodes.at(-1) === result.answer.id);
      return { item, result, predicted, correct, faithful };
    });
}

function summarize(rows: ReturnType<typeof collect>) {
  const answerable = rows.filter((row) => row.item.answerable);
  const unanswerable = rows.filter((row) => !row.item.answerable);
  const hits = answerable.filter((row) => row.correct).length / Math.max(1, answerable.length);
  const abstain = unanswerable.filter((row) => row.result.abstained).length / Math.max(1, unanswerable.length);
  const hallucination = unanswerable.filter((row) => !row.result.abstained).length / Math.max(1, unanswerable.length);
  const accuracy = rows.filter((row) => row.correct).length / Math.max(1, rows.length);
  const faithful = rows.filter((row) => row.faithful).length / Math.max(1, rows.length);
  const avgHops =
    rows.filter((row) => row.result.path).reduce((sum, row) => sum + (row.result.path?.steps.length ?? 0), 0) /
    Math.max(1, rows.filter((row) => row.result.path).length);
  return {
    n: rows.length,
    hitsAt1: round(hits),
    abstention: round(abstain),
    hallucination: round(hallucination),
    accuracy: round(accuracy),
    faithfulness: round(faithful),
    avgHops: round(avgHops),
  };
}

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}

const calibHybrid = collect("hybrid", "calib");
const samples = calibHybrid.map((row) => {
  const path = row.result.path;
      const evidence = inspectEvidence(graph, row.item.text, path, row.result.alternatives);
  const features = path
    ? extractFeatures(graph, row.item.text, path, row.result.alternatives[0] ?? null, row.result.linked.length > 0, evidence)
    : {
        pathScore: 0,
        typeMatch: 0,
        cueHit: 0,
        coverage: 0,
        margin: 0,
        hopNorm: 0,
        linked: row.result.linked.length > 0 ? 1 : 0,
        constraintFit: 0,
        relationSupport: 0,
        mentionFit: 0,
        schemaOk: evidence.schemaOk,
      };
  const label = row.item.answerable && row.predicted === row.item.answerId ? 1 : 0;
  return { features, label, id: row.item.id, predicted: row.predicted, gold: row.item.answerId };
});

const calibrator = trainCalibrator(samples);
writeFileSync(join(root, "src/data/calibrator.json"), JSON.stringify(calibrator, null, 2));

const report = {
  graph: {
    title: graph.title,
    entities: graph.allEntities().length,
    triples: graph.tripleCount(),
  },
  splits: {
    calib: items.filter((item) => item.split === "calib").length,
    test: items.filter((item) => item.split === "test").length,
  },
  calibrator,
  calibrationSamples: samples.map((sample) => ({
    id: sample.id,
    label: sample.label,
    predicted: sample.predicted,
    gold: sample.gold,
  })),
  methods: Object.fromEntries(
    methods.map((method) => {
      const rows = collect(method, "test", calibrator);
      return [
        method,
        {
          metrics: summarize(rows),
          cases: rows.map((row) => ({
            id: row.item.id,
            text: row.item.text,
            hops: row.item.hops,
            answerable: row.item.answerable,
            gold: row.item.answerId,
            predicted: row.predicted,
            abstained: row.result.abstained,
            correct: row.correct,
            score: round(row.result.confidence),
            calibrated: row.result.calibrated === null ? null : round(row.result.calibrated),
            path: row.result.path?.nodes ?? [],
          })),
        },
      ];
    }),
  ),
};

mkdirSync(join(root, "src/data"), { recursive: true });
writeFileSync(join(root, "src/data/experiment-results.json"), JSON.stringify(report, null, 2));

console.log(JSON.stringify({ calibrator, metrics: Object.fromEntries(methods.map((method) => [method, report.methods[method].metrics])) }, null, 2));

for (const method of ["astar", "mcts", "hybrid", "hybrid_calibrated"] as MethodId[]) {
  const misses = report.methods[method].cases.filter((item) => !item.correct);
  console.log(`\n[${method}] misses ${misses.length}`);
  for (const miss of misses) {
    console.log(`- ${miss.id} ${miss.text} gold=${miss.gold} pred=${miss.predicted} path=${miss.path.join(">")}`);
  }
}
