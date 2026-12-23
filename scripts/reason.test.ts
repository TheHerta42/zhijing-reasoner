import assert from "node:assert/strict";
import { reason } from "../src/lib/reason/engine";
import { linkEntities } from "../src/lib/reason/text";
import { getGraph } from "../src/lib/kg/graph";

const graph = getGraph();

const linked = linkEntities(graph, "提出图灵测试的学者出生于哪个国家？");
assert.equal(linked[0]?.entity.id, "turing_test");

const answered = reason("提出图灵测试的学者出生于哪个国家？", "hybrid_calibrated");
assert.equal(answered.abstained, false);
assert.equal(answered.answer?.id, "uk");
assert.ok((answered.path?.steps.length ?? 0) >= 2);

const refused = reason("艾伦·图灵发明了哪一种中文大模型？", "hybrid_calibrated");
assert.equal(refused.abstained, true);
assert.equal(refused.answer, null);

const ambiguous = reason("提出图灵测试的学者任职的英国大学位于哪座城市？", "hybrid_calibrated");
assert.equal(ambiguous.abstained, true);

const baseline = reason("艾伦·图灵发明了哪一种中文大模型？", "astar");
assert.equal(baseline.abstained, false);

for (const question of ["遗传算法属于哪个领域？", "A星搜索属于哪个领域？"]) {
  for (const method of ["ga", "hybrid", "hybrid_calibrated"] as const) {
    const r = reason(question, method);
    assert.equal(r.abstained, true);
    assert.equal(r.path, null);
  }
}
const mismatch = reason("辛顿任教的大学在哪个国家？");
assert.doesNotMatch(mismatch.decision, /低于阈值/);
if (mismatch.abstained) assert.match(mismatch.decision, /类型约束/);
const constrained = reason("获得诺贝尔物理学奖且出生于伦敦的学者是谁？");
assert.equal(constrained.answer?.id, "hinton");
assert.ok(constrained.alternatives.every(p => p !== constrained.path));
console.log("reason tests passed");
