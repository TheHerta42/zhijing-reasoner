# 知径　知识图谱多跳问答中的混合搜索与证据约束

中文问答系统，包含推理台、对比实验、图谱浏览与方法说明。服务端在内存中搜索本地图谱，按证据决定作答或拒答。语义引导来自别名、关系词和字符重合度，运行时不需要模型密钥。

## 运行演示（28 秒）

https://github.com/user-attachments/assets/50cafa97-8cf5-4f32-b2c3-56d5c62a5cb0

视频依次展示多跳问答、证据不足时的拒答、方法对比和图谱检索。 [下载 MP4 原片](https://github.com/TheHerta42/zhijing-reasoner/raw/refs/heads/main/public/demo/zhijing-demo.mp4)

## 启动与复现

在含有 package.json 的目录中运行。实验脚本已用 Node.js 22.23.1 验证，生产服务已用 Node.js 24.14.0 验证。依赖安装需要访问 npm 或已有完整缓存。

```bash
npm ci
npm test
npm run experiment
npm run supplement
npm run lint
npm run build
npm start
```

启动后打开 http://localhost:3000 。开发时可使用 `npm run dev`。演示视频在 `public/demo/zhijing-demo.mp4`。

1. 输入“构建ImageNet的学者任教的大学位于哪座城市？”，默认方法逐跳显示研发者、任职大学和城市。
2. 输入“艾伦·图灵发明了哪一种中文大模型？”，观察证据不足时的拒答。切换为混合搜索，可以看到未检查证据时的错误答案。
3. 打开对比实验，查看八种方法的结果。打开知识图谱，搜索“辛顿”并核对邻接关系。

## 数据与实验

- `src/data/kg.json` 记录 78 个实体、17 种关系和 94 条三元组。自建小图谱存在覆盖不足和事实简化，答案按本图谱评估。
- `src/data/questions.json` 共 60 条。12 条用于校准，48 条用于原始实验。校准题 c06 与测试题 t27 的文本相同，去重结果另列。
- `scripts/run-experiments.ts` 重新拟合并写入 `src/data/calibrator.json` 和 `src/data/experiment-results.json`。实验页展示原始 48 题，变更数据后应重新构建。
- `scripts/supplement.ts` 输出 `supplement.json`。filtered 依次对应混合搜索、保留证据检查且阈值为 0、完整方法。去掉重复的 t27 后，三组分别正确处理 41、47、47 题，共 47 题。thresholdChanges 是原始 48 题中启用和关闭阈值造成答案变化的题号。modified 记录另行改写的 12 题，答对 8 题，误拒 4 题。
- `src/lib/reason/` 包含实体链接、搜索、路径评分、证据检查、校准与回答逻辑。网页通过 POST /api/reason 和 GET /api/graph 调用后台。

## 修订范围和限制

- 遗传算法初始化先排除没有可用邻边的起点，避免孤立实体导致无限循环。若没有可用起点，直接返回已有候选。补充了“A星搜索”和“遗传算法”的回归测试。
- 分开解释路径得分、答案类型和概率阈值引起的拒答。改选路径后从备选列表中剔除已选路径。没有路径时不再提示曾找到路径。
- 实验页改用“终点一致或拒答”描述原 faithfulness 字段。它不能说明所有条件都在页面展示的路径上得到证明。某些判断还依赖未展示的邻边。
- 原版与修订版的八种方法结果文件相同。保留原有类型规则、词表与校准输入以便复查误拒。问句改写可能影响类型解析和未知词识别。coverage 字段复用了路径得分，未提供独立的字符覆盖率信息。
- 本包保留项目的原始演示录像。方法页只提供演示下载，个人论文与提交信息不在代码包内。
