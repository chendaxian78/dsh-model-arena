/**
 * 宿主端集成测试：真起一个 HTTP 服务，真跑 SSE、真落盘。
 * 运行：node --test harness/host.test.mjs
 */

import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { apply, internals } from "../lib/index.js";
import { bootMockDsh, readSse, startFakeOpenAi } from "./mock-dsh.mjs";

const silent = { warn() {}, info() {}, debug() {}, error() {} };

async function boot({ fakeOpenAi } = {}) {
  const storageDir = await mkdtemp(join(tmpdir(), "arena-test-"));
  const mock = await bootMockDsh({ storageDir, log: silent });
  apply(mock.ctx, { storageDir });
  const api = (path, init) => fetch(`${mock.baseUrl}/model-arena${path}`, init);
  const json = async (path, init) => {
    const res = await api(path, init);
    const body = await res.json();
    return { status: res.status, body };
  };
  return { ...mock, api, json, storageDir, fakeOpenAi };
}

const post = (body) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

test("目录：合并 DSH provider 与自定义模型，未定价如实标记", async () => {
  const app = await boot();
  const { status, body } = await app.json("/state");
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.hasLlm, true);
  assert.equal(body.models.length, 3);
  const chat = body.models.find((m) => m.key === "dsh:deepseek:deepseek-chat");
  assert.equal(chat.label, "DeepSeek Chat");
  assert.equal(chat.priced, false);
  assert.equal(chat.price, null);
  assert.equal(body.archived.length, 0);
  await app.close();
});

test("题库：27 道内置题完整，可加题、删除自建题并持久化", async () => {
  const app = await boot();
  const first = await app.json("/questions");
  assert.equal(first.status, 200);
  assert.equal(first.body.total, 27);
  assert.equal(first.body.builtin, 27);
  assert.equal(first.body.questions.length, 27);
  const pelican = first.body.questions.find((q) => q.id === "q01");
  assert.match(pelican.title, /鹈鹕/);
  assert.ok(pelican.prompt.length > 4000, "完整题面不能被截断");
  assert.ok(first.body.questions.every((q) => q.prompt && q.title && q.type));

  const created = await app.json(
    "/questions",
    post({ title: "自建：三句话解释 CAP", type: "问答", prompt: "用三句话解释 CAP 定理，并给一个反例。" }),
  );
  assert.equal(created.status, 200);
  assert.match(created.body.question.id, /^cq-/);
  assert.equal(created.body.total, 28);
  assert.equal(created.body.custom, 1);

  const again = await app.json("/questions");
  assert.equal(again.body.total, 28);
  assert.equal(again.body.questions[0].title, "自建：三句话解释 CAP");
  const state = await app.json("/state");
  assert.deepEqual(state.body.questionBank, { total: 28, builtin: 27, custom: 1 });

  const bad = await app.json("/questions", post({ title: "", prompt: "" }));
  assert.equal(bad.status, 400);
  const builtinDelete = await app.api(`/questions/q01`, { method: "DELETE" });
  assert.equal(builtinDelete.status, 404);

  const removed = await app.api(`/questions/${created.body.question.id}`, { method: "DELETE" });
  assert.equal(removed.status, 200);
  const final = await app.json("/questions");
  assert.equal(final.body.total, 27);
  assert.equal(final.body.custom, 0);
  await app.close();
});

test("派发：并排流式、计量、失败隔离、自动存档、排名", async () => {
  const app = await boot();
  const res = await app.api(
    "/run",
    post({
      question: "用三句话解释 CAP 定理，并给一个反例。",
      modelKeys: ["dsh:deepseek:deepseek-chat", "dsh:deepseek:deepseek-reasoner", "dsh:local:qwen2.5:7b"],
    }),
  );
  assert.equal(res.status, 200);
  const events = await readSse(res);

  const start = events.find((e) => e.event === "run");
  assert.ok(start, "必须收到 run 事件");
  assert.equal(start.data.entries.length, 3);

  const deltas = events.filter((e) => e.event === "delta");
  assert.ok(deltas.length >= 12, `流式分片应足够多，实际 ${deltas.length}`);
  const reasoning = deltas.filter((d) => d.data.kind === "reasoning");
  assert.ok(reasoning.length >= 4, "reasoner 的思考过程应单独回传");

  const entries = events.filter((e) => e.event === "entry").map((e) => e.data.entry);
  assert.equal(entries.length, 3);
  const chat = entries.find((e) => e.key === "dsh:deepseek:deepseek-chat");
  assert.equal(chat.status, "ok");
  assert.equal(chat.usageSource, "provider");
  assert.equal(chat.usage.totalTokens, 420);
  assert.equal(chat.usage.cacheReadTokens, 40);
  assert.ok(chat.latencyMs >= 0 && chat.durationMs > chat.latencyMs);
  assert.ok(chat.throughput > 0);
  assert.equal(chat.cost, null, "没填单价时不能编造成本");

  const qwen = entries.find((e) => e.key === "dsh:local:qwen2.5:7b");
  assert.equal(qwen.status, "error");
  assert.match(qwen.error, /ECONNREFUSED/);

  const done = events.find((e) => e.event === "run-done");
  assert.ok(done, "必须收到 run-done");
  assert.equal(done.data.ranking.length, 2, "失败的模型不参与排名");
  assert.equal(done.data.entries.find((e) => e.key === "dsh:local:qwen2.5:7b").score.rank, null);
  assert.equal(done.data.totals.pricedModels, 0);
  assert.ok(done.data.totals.tokens >= 990);

  const runs = await app.json("/runs");
  assert.equal(runs.body.runs.length, 1);
  assert.equal(runs.body.runs[0].modelCount, 3);
  assert.equal(runs.body.runs[0].failedCount, 1);
  assert.ok(runs.body.runs[0].champion);

  const detail = await app.json(`/runs/${runs.body.runs[0].id}`);
  assert.match(detail.body.run.entries[0].output, /模拟答卷/);
  await app.close();
});

test("计费：单价 × 互不重叠的 usage，缓存读按输入价兜底", async () => {
  const app = await boot();
  await app.json("/models/overrides", post({ key: "dsh:deepseek:deepseek-chat", price: { in: 2, out: 8 } }));
  const res = await app.api("/run", post({ question: "算钱", modelKeys: ["dsh:deepseek:deepseek-chat"] }));
  const events = await readSse(res);
  const entry = events.find((e) => e.event === "entry").data.entry;
  // (120 输入 + 40 缓存读) × 2 元/M + 260 输出 × 8 元/M = 0.00024 + 0.00016 + 0.00208
  assert.equal(entry.cost, 0.0024);
  assert.equal(entry.price.in, 2);
  const done = events.find((e) => e.event === "run-done");
  assert.equal(done.data.totals.pricedModels, 1);
  assert.equal(done.data.totals.cost, 0.0024);
  await app.close();
});

test("自定义端点：随时加、真流式、成本独立计价、可连通测试", async () => {
  const fake = await startFakeOpenAi();
  const app = await boot();
  const created = await app.json(
    "/models/custom",
    post({
      label: "本地 vLLM",
      provider: "自建",
      baseUrl: fake.url,
      model: "qwen3-32b",
      apiKey: "sk-test-123456",
      price: { in: 1, out: 2 },
    }),
  );
  assert.equal(created.status, 200);
  assert.equal(created.body.model.hasKey, true);
  assert.equal(created.body.model.apiKey, undefined, "API Key 不得回传");
  assert.equal(created.body.models.length, 4);

  const customKey = created.body.models.find((m) => m.source === "custom").key;
  const ping = await app.json(`/models/${encodeURIComponent(customKey)}/test`, post({}));
  assert.equal(ping.body.ok, true);
  assert.match(ping.body.preview, /自定义端点/);

  const res = await app.api("/run", post({ question: "自定义通道", modelKeys: [customKey] }));
  const events = await readSse(res);
  const entry = events.find((e) => e.event === "entry").data.entry;
  assert.equal(entry.status, "ok");
  assert.equal(entry.usage.inputTokens, 80, "prompt 100 里含 20 缓存读，互不重叠");
  assert.equal(entry.usage.cacheReadTokens, 20);
  // 80×1 + 20×1（缓存读兜底）+ 50×2 = 200 / 1e6
  assert.equal(entry.cost, 0.0002);
  assert.match(entry.output || "", /自定义端点/);
  await app.close();
  await fake.close();
});

test("人工打分：只写入档案，不改变手动名次与参考分", async () => {
  const app = await boot();
  const res = await app.api(
    "/run",
    post({ question: "打分", modelKeys: ["dsh:deepseek:deepseek-chat", "dsh:deepseek:deepseek-reasoner"] }),
  );
  const events = await readSse(res);
  const done = events.find((e) => e.event === "run-done").data;
  const runId = done.id;
  const before = done.ranking.map((r) => `${r.key}:${r.rank}`).sort();
  const loser = [...done.ranking].sort((a, b) => b.rank - a.rank)[0].key;
  const autoBefore = done.entries.find((e) => e.key === loser).score.auto;

  const patch = await app.json(`/runs/${runId}/scores`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: loser, manual: 10 }),
  });
  assert.equal(patch.status, 200);
  assert.equal(patch.body.weightsUsed.manual, 0, "名次改手动后，人工分不再占参考分权重");
  assert.deepEqual(
    patch.body.ranking.map((r) => `${r.key}:${r.rank}`).sort(),
    before,
    "人工分不应改变手动名次",
  );

  const stored = await app.json(`/runs/${runId}`);
  const entry = stored.body.run.entries.find((e) => e.key === loser);
  assert.equal(entry.score.manual, 10);
  assert.equal(entry.score.auto, autoBefore, "参考分不受人工分影响");
  await app.close();
});

test("思考强度：逐个模型下发，自定义端点按方言落参数", async () => {
  const app = await boot();
  const fake = await startFakeOpenAi();
  const added = await app.json("/models/custom", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ label: "思考测试", model: "gpt-5.1", baseUrl: fake.url, apiKey: "k" }),
  });
  const key = `custom:${added.body.model.id}:${added.body.model.model}`;
  const res = await app.api(
    "/run",
    post({ question: "思考强度测试", modelKeys: [key], thinking: { [key]: "high" } }),
  );
  const done = (await readSse(res)).find((e) => e.event === "run-done").data;
  assert.equal(done.entries[0].thinking, "high");
  assert.equal(fake.bodies.at(-1).reasoning_effort, "high");

  const qwen = await app.json("/models/custom", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ label: "Qwen 思考", model: "qwen3-32b", baseUrl: fake.url, apiKey: "k" }),
  });
  const qkey = `custom:${qwen.body.model.id}:${qwen.body.model.model}`;
  await readSse(
    await app.api("/run", post({ question: "关闭思考", modelKeys: [qkey], thinking: { [qkey]: "off" } })),
  );
  assert.equal(fake.bodies.at(-1).enable_thinking, false);
  assert.equal(fake.bodies.at(-1).reasoning_effort, undefined);

  // 非法档位回落到 auto，不塞参数
  await readSse(await app.api("/run", post({ question: "非法档", modelKeys: [key], thinking: { [key]: "很用力" } })));
  assert.equal(fake.bodies.at(-1).reasoning_effort, undefined);
  const stored = await app.json(`/runs?limit=1`);
  await app.close();
  await fake.close();
});

test("手动排名：拖拽顺序落档，总榜冠军跟着走", async () => {
  const app = await boot();
  const res = await app.api(
    "/run",
    post({ question: "排序测试", modelKeys: ["dsh:deepseek:deepseek-chat", "dsh:deepseek:deepseek-reasoner"] }),
  );
  const events = await readSse(res);
  const done = events.find((e) => e.event === "run-done").data;
  assert.equal(done.order.length, 2);

  const [first, second] = done.order;
  const patched = await app.json(`/runs/${done.id}/ranking`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ order: [second, first] }),
  });
  assert.equal(patched.status, 200);
  assert.deepEqual(patched.body.order, [second, first]);
  assert.equal(patched.body.entries[0].key, second);
  assert.equal(patched.body.entries[0].manualRank, 1);
  assert.equal(patched.body.summary.champion.key, second);
  assert.equal(patched.body.leaderboard.find((r) => r.key === second).wins, 1);

  const stored = await app.json(`/runs/${done.id}`);
  assert.deepEqual(stored.body.run.order, [second, first]);

  // 非法 key 被忽略，缺的自动补到末尾
  const messy = await app.json(`/runs/${done.id}/ranking`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ order: ["不存在", first] }),
  });
  assert.deepEqual(messy.body.order, [first, second]);
  await app.close();
});

test("存档：导出 md/csv/json，删除后总榜同步", async () => {
  const app = await boot();
  const res = await app.api("/run", post({ question: "导出测试\n第二行", modelKeys: ["dsh:deepseek:deepseek-chat"] }));
  const events = await readSse(res);
  const runId = events.find((e) => e.event === "run-done").data.id;

  const md = await fetch(`${app.baseUrl}/model-arena/runs/${runId}/export?format=md`).then((r) => r.text());
  assert.match(md, /## 题目/);
  assert.match(md, /## 答卷/);
  assert.match(md, /导出测试/);

  const csv = await fetch(`${app.baseUrl}/model-arena/runs/${runId}/export?format=csv`).then((r) => r.text());
  assert.match(csv, /名次,模型,来源/);
  assert.doesNotMatch(csv, /人工分/);
  assert.match(csv, /DeepSeek Chat/);

  const jsonRun = await fetch(`${app.baseUrl}/model-arena/runs/${runId}/export?format=json`).then((r) => r.json());
  assert.equal(jsonRun.id, runId);

  await readSse(await app.api("/run", post({ question: "第二场", modelKeys: ["dsh:deepseek:deepseek-reasoner"] })));
  const lb = await app.json("/state");
  assert.equal(lb.body.leaderboard.length, 2);

  const del = await app.json(`/runs/${runId}`, { method: "DELETE" });
  assert.equal(del.status, 200);
  assert.equal(del.body.archived.length, 1);
  await app.close();
});

test("中止：正在跑的场次可以停，停下来的成绩标记 aborted 且仍落档", async () => {
  const app = await boot();
  const controller = new AbortController();
  const res = await app.api(
    "/run",
    { ...post({ question: "长跑", modelKeys: ["dsh:deepseek:deepseek-chat"] }), signal: controller.signal },
  );
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let runId = "";
  while (!runId) {
    const { value } = await reader.read();
    buf += decoder.decode(value, { stream: true });
    const m = buf.match(/event: run\ndata: (\{.*\})/);
    if (m) runId = JSON.parse(m[1]).id;
  }
  const abortRes = await app.json("/run/abort", post({ runId }));
  assert.equal(abortRes.body.ok, true);

  let tail = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    tail += decoder.decode(value, { stream: true });
  }
  const events = await readSse(new Response(tail));
  const entry = events.find((e) => e.event === "entry")?.data.entry;
  assert.equal(entry.status, "aborted");
  const runs = await app.json("/runs");
  assert.equal(runs.body.runs.length, 1);
  await app.close();
});

test("模型管理：覆盖启停与单价、删除自定义模型", async () => {
  const fake = await startFakeOpenAi();
  const app = await boot();
  const created = await app.json(
    "/models/custom",
    post({ label: "临时端点", baseUrl: fake.url, model: "tmp-model", price: { in: 0.5, out: 1 } }),
  );
  const id = created.body.model.id;
  const customKey = created.body.models.find((m) => m.customId === id).key;

  const patched = await app.json(`/models/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ label: "改名端点", price: { in: 3, out: 6 }, enabled: false }),
  });
  assert.equal(patched.status, 200);
  const after = patched.body.models.find((m) => m.key === customKey);
  assert.equal(after.label, "改名端点");
  assert.equal(after.enabled, false);
  assert.equal(after.price.in, 3);

  const disabledRun = await app.api("/run", post({ question: "停用的模型", modelKeys: [customKey] }));
  assert.equal(disabledRun.status, 400);

  const del = await app.json(`/models/${id}`, { method: "DELETE" });
  assert.equal(del.body.models.length, 3);
  await app.close();
  await fake.close();
});
test("评委：非参赛、只评结果、人评前封存、提交后揭示", async () => {
  const fake = await startFakeOpenAi();
  const app = await boot();
  const created = await app.json(
    "/models/custom",
    post({ label: "评委场考生", baseUrl: fake.url, model: "judge-runner", apiKey: "sk-test", price: { in: 1, out: 2 } }),
  );
  const customKey = created.body.models.find((m) => m.source === "custom").key;

  const rejected = await app.json(
    "/run",
    post({ question: "评委不能参赛", modelKeys: ["dsh:deepseek:deepseek-chat"], judgeKey: "dsh:deepseek:deepseek-chat" }),
  );
  assert.equal(rejected.status, 400);
  assert.match(rejected.body.error, /不能同时参赛/);

  const testCommand = `node -e "const fs=require('fs');const s=fs.readFileSync('answer.md','utf8');process.exit(s.includes('模拟答卷')?0:1)"`;
  const res = await app.api(
    "/run",
    post({
      question: "用三句话解释 CAP。",
      modelKeys: ["dsh:deepseek:deepseek-chat", customKey],
      judgeKey: "dsh:deepseek:deepseek-reasoner",
      testCommand,
    }),
  );
  assert.equal(res.status, 200);
  const events = await readSse(res);
  const objectiveRows = events.filter((e) => e.event === "objective-row").map((e) => e.data.row);
  assert.equal(objectiveRows.length, 2);
  assert.equal(objectiveRows.filter((r) => r.status === "pass").length, 1);
  assert.equal(objectiveRows.filter((r) => r.status === "fail").length, 1);

  const done = events.find((e) => e.event === "run-done").data;
  assert.equal(done.judge.status, "done");
  assert.equal(done.judge.sealed, true);
  assert.equal(done.judge.result, undefined, "run-done 不得提前泄露评委分数");
  assert.equal(done.objective.configured, true);
  assert.equal(done.objective.passed, 1);
  assert.equal(done.objective.failed, 1);
  assert.ok(done.entries.every((e) => e.objective), "每个有效答卷都应带客观测试结果");

  const before = await app.json(`/runs/${done.id}`);
  assert.equal(before.body.run.judge.sealed, true);
  assert.equal(before.body.run.judge.result, undefined, "未提交人评前详情页也不能泄露");
  assert.equal(before.body.run.comparison, null);

  const reversed = done.order.slice().reverse();
  const review = await app.json(`/runs/${done.id}/review`, post({ order: reversed }));
  assert.equal(review.status, 200);
  assert.equal(review.body.judge.sealed, false);
  assert.ok(review.body.judge.result);
  assert.equal(review.body.judge.result.entries.length, 2);
  assert.deepEqual(review.body.order, reversed);
  assert.equal(review.body.run.humanReviewedAt !== null, true);
  assert.ok(review.body.comparison);
  assert.equal(typeof review.body.comparison.topMatch, "boolean");

  const after = await app.json(`/runs/${done.id}`);
  assert.equal(after.body.run.judge.sealed, false);
  assert.ok(after.body.run.judge.result);
  assert.ok(after.body.run.comparison);

  await app.close();
  await fake.close();
});

test("客观测试：题目自带命令、答案写入 answer.md、失败不影响人评", async () => {
  const app = await boot();
  const created = await app.json(
    "/questions",
    post({
      title: "带测试的自建题",
      type: "代码",
      prompt: "写点包含“模拟答卷”的内容。",
      testCommand: `node -e "const fs=require('fs');const s=fs.readFileSync('answer.md','utf8');process.exit(s.includes('模拟答卷')?0:1)"`,
    }),
  );
  assert.equal(created.status, 200);
  assert.match(created.body.question.testCommand, /answer\.md/);

  const res = await app.api(
    "/run",
    post({ questionId: created.body.question.id, question: created.body.question.prompt, modelKeys: ["dsh:deepseek:deepseek-chat"] }),
  );
  const events = await readSse(res);
  const done = events.find((e) => e.event === "run-done").data;
  assert.equal(done.objective.configured, true);
  assert.equal(done.objective.status, "done");
  assert.equal(done.entries[0].objective.status, "pass");
  assert.equal(done.entries[0].score.manualScored, false);
  await app.close();
});

test("3.x 兼容：ping 报告版本/API，路由带 auth，本机判定兼容无 socket", async () => {
  const app = await boot();
  const route = app.routes.find((r) => r.kind === "prefix" && r.path === "/model-arena");
  assert.ok(route, "插件应注册 /model-arena 前缀路由");
  assert.equal(route.auth, "anonymous", "3.x 路由应显式放开 Peer，改由插件做本机校验");

  const ping = await app.json("/ping");
  assert.equal(ping.status, 200);
  assert.equal(ping.body.ok, true);
  assert.equal(ping.body.api, 3);
  assert.equal(ping.body.version, "0.6.0");
  assert.match(ping.body.compat, /<4\.0\.0/);
  assert.match(ping.body.node, /^v\d+\./);

  assert.equal(internals.isLocalRequest({ socket: { remoteAddress: "127.0.0.1" } }), true);
  assert.equal(internals.isLocalRequest({ socket: { remoteAddress: "::1" } }), true);
  assert.equal(internals.isLocalRequest({ socket: {} }), true, "桌面 IPC 合成请求没有 socket 地址");
  assert.equal(internals.isLocalRequest({}), true, "没有 socket 的进程内请求");
  assert.equal(internals.isLocalRequest({ socket: { remoteAddress: "203.0.113.9" } }), false);
  assert.equal(internals.isLocalRequest({ socket: { remoteAddress: "::ffff:8.8.8.8" } }), false);
  await app.close();
});
