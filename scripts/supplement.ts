import { reason } from "../src/lib/reason/engine";
import { getGraph } from "../src/lib/kg/graph";
import questions from "../src/data/questions.json";
import cal from "../src/data/calibrator.json";
import results from "../src/data/experiment-results.json";
import {writeFileSync} from "node:fs";

const graph = getGraph();
const calib = questions.filter(q => q.split === "calib");
const test = questions.filter(q => q.split === "test");
const overlap = test.filter(q => calib.some(c => c.text === q.text));
const clean = test.filter(q => !overlap.includes(q));
const probes = [
  ["t01","杨立昆的出生地是哪座城市？"],
  ["t03","哪个数据集是李飞飞构建的？"],
  ["t07","中国的首都是哪座城市？"],
  ["t11","图灵奖是以谁命名的？"],
  ["t16","李飞飞任教的大学在哪个城市？"],
  ["t18","图灵测试的提出者出生于哪里？"],
  ["t20","研发AlphaGo的机构坐落在哪座城市？"],
  ["t23","多伦多大学在哪个国家？"],
  ["t28","辛顿任教的大学在哪个国家？"],
  ["t30","ImageNet的构建者任教的大学位于哪座城市？"],
  ["t32","杨立昆任教的大学在哪个国家？"],
  ["t35","本吉奥任职的大学位于哪个国家？"],
];
const rewrite = probes.map(([id,text]) => ({...test.find(q => q.id === id)!,text}));
function run(items:typeof test, mode:"hybrid"|"noThreshold"|"full"){
  return items.map(q => {
    const r = reason(q.text,mode==="hybrid"?"hybrid":"hybrid_calibrated",graph,
      mode==="noThreshold"?{...cal,threshold:0}:cal);
    const pred=r.answer?.id??null;
    return {id:q.id,text:q.text,hops:q.hops,gold:q.answerId,pred,correct:q.answerable?pred===q.answerId:r.abstained,prob:r.calibrated,reason:r.decision,path:r.evidence,alternatives:r.alternatives.map(a=>a.nodes)};
  });
}
function counts(rows:{gold:string|null,correct:boolean}[]){
  return {size:rows.length,hits:rows.filter(x=>x.gold&&x.correct).length,rejected:rows.filter(x=>!x.gold&&x.correct).length,correct:rows.filter(x=>x.correct).length};
}
const full=run(test,"full"), noThreshold=run(test,"noThreshold"), hybrid=run(test,"hybrid");
const modified=run(rewrite,"full");
const summary={
  node:process.version,overlap,isolated:graph.allEntities().filter(e=>graph.neighbors(e.id).length===0).map(e=>e.name),
  original:Object.fromEntries(Object.entries(results.methods).map(([m,x])=>[m,counts(x.cases)])),
  filtered:[hybrid,noThreshold,full].map(rows=>counts(rows.filter(r=>clean.some(q=>q.id===r.id)))),
  thresholdChanges:full.filter((r,i)=>r.pred!==noThreshold[i].pred).map(r=>r.id),
  rewrite:[1,2,3].map(h=>counts(modified.filter(r=>r.hops===h))),
  rewriteRejected:modified.filter(x=>!x.pred).length,
  rewriteWrong:modified.filter(x=>x.pred&&!x.correct).length
};
console.log(JSON.stringify(summary,null,2));
for(const r of [...modified,...full.filter(r=>["t46","t48","t37","t30"].includes(r.id))]) console.log(r.id,r.text,r.pred,r.reason,r.path);
writeFileSync("supplement.json",JSON.stringify({summary,modified,full,noThreshold,hybrid},null,2));

