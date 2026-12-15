/**
 * 预览用的「假宿主」：拦截 /model-arena/* 的 fetch，返回与真实宿主同构的数据。
 * 只在 dist/*-预览.html 里使用；插件本体不引用这个文件。
 *
 * 所有答卷与用量都是本地模拟，不会请求任何模型 —— 页面上有明确横幅说明。
 */

(function () {
  const CORE = window.__MA_CORE__;
  window.__MA_PREVIEW__ = true;

  const API = "/model-arena";

  const MODELS = [
    {
      key: "dsh:deepseek:deepseek-chat",
      source: "dsh",
      provider: "deepseek",
      providerLabel: "DeepSeek",
      model: "deepseek-chat",
      label: "DeepSeek V3.2",
      enabled: true,
      price: { in: 2, out: 8 },
      contextWindow: 128000,
    },
    {
      key: "dsh:deepseek:deepseek-reasoner",
      source: "dsh",
      provider: "deepseek",
      providerLabel: "DeepSeek",
      model: "deepseek-reasoner",
      label: "DeepSeek R1",
      enabled: true,
      price: { in: 4, out: 16 },
      contextWindow: 128000,
    },
    {
      key: "dsh:openai:gpt-5.1",
      source: "dsh",
      provider: "openai",
      providerLabel: "OpenAI",
      model: "gpt-5.1",
      label: "GPT-5.1",
      enabled: true,
      price: { in: 9, out: 36 },
      contextWindow: 400000,
    },
    {
      key: "custom:c1:qwen3-32b",
      source: "custom",
      provider: "c1",
      providerLabel: "内网 vLLM",
      model: "qwen3-32b",
      label: "Qwen3-32B（自建）",
      enabled: true,
      price: { in: 0.8, out: 2 },
      contextWindow: 32768,
      endpoint: "http://127.0.0.1:8000/v1",
      hasKey: true,
      keyHint: "…9f2c",
      customId: "c1",
    },
    {
      key: "dsh:doubao:doubao-seed-1.6",
      source: "dsh",
      provider: "doubao",
      providerLabel: "豆包",
      model: "doubao-seed-1.6",
      label: "豆包 Seed 1.6（评委）",
      enabled: true,
      price: { in: 0.8, out: 2 },
      contextWindow: 256000,
    },
  ];

  const state = {
    settings: {
      maxTokens: 2048,
      temperature: 0.7,
      concurrency: 4,
      timeoutMs: 180000,
      currency: "CNY",
      weights: { manual: 0, speed: 0.45, cost: 0.35, completeness: 0.2 },
      defaultAnonymous: true,
      showReference: true,
    },
    models: MODELS.map((m) => ({ ...m })),
    customQuestions: [],
    runs: [],
  };

  const BUILTIN_QUESTIONS = window.__MA_BUILTIN_QUESTIONS__ || [];

  const QUESTION =
    "同一个问题，为什么不同大模型的回答质量差这么多？请给出 3 个具体原因，并指出做模型评测时最容易被忽略的一个变量。";

  const ANSWER = {
    "dsh:deepseek:deepseek-chat": `## 结论

差距主要来自三层，**不是参数量本身**。

### 1. 数据配比与清洗

同样的 token 预算，代码、数学、长文的比例不同，擅长的题就不同。去重和去噪做得好，胡说会明显减少。

### 2. 后训练目标

| 阶段 | 教什么 | 看得见的效果 |
| --- | --- | --- |
| SFT | 格式与流程 | 会不会按题目要求分点 |
| 偏好对齐 | 取舍与边界 | 敢不敢承认不确定 |

### 3. 推理预算

是否允许长思考、是否多次采样再投票，直接决定难题通过率，也直接决定账单。

\`\`\`python
# 同一道题，两次采样结果可能完全不同
answers = [model.sample(q, temperature=0.7) for _ in range(3)]
print(consistency(answers))   # 方差大，说明单次排名不可信
\`\`\`

> 最容易被忽略的变量：解码参数与系统提示是否对齐。temperature、top_p、max_tokens 不一致，测出来的差异有很大一部分不是模型差异。`,
    "dsh:deepseek:deepseek-reasoner":
      `先拆问题：这不是「谁更聪明」，而是「同一道题上，三件事叠在一起」。\n\n第一，知识覆盖不同。中文长尾知识、专有名词、时效性内容，各家的语料来源不一样，答不上来就会编。\n\n第二，对齐策略不同。有的模型被训练成少说废话、先给结论；有的偏向穷举可能性。开放题里前者更像「专家」，后者更像「顾问」。\n\n第三，推理预算与工具不同。允许长思考、允许检索、允许执行代码，和一次性直出，差的是数量级而不是百分比。\n\n最容易被忽略的变量：**评测集的泄漏**。题目如果出现在训练语料里，分数会高得毫无意义；做对比时至少要混入你自己写的、未公开的题。`,
    "dsh:openai:gpt-5.1": `先说结论：模型之间的差距，七成来自数据与后训练，三成来自推理预算和提示质量。

- **数据**：覆盖广度决定「知不知道」，清洗质量决定「会不会编」。
- **后训练**：决定表达风格、拒答边界、以及是否愿意承认不确定。
- **推理预算**：thinking 时长、采样次数、是否调用工具，直接换准确率，也直接换成本。

评测里最容易被忽略的变量是「一致性」：同一模型两次运行的结果方差。

| 做法 | 结论可信度 |
| --- | --- |
| 只跑一次就排名 | 把噪声当实力 |
| 每模型跑 3 次看均值 | 可比较 |

正确做法是每个模型至少跑 3 次，看均值也看波动。`,
    "custom:c1:qwen3-32b":
      `三个原因：\n1. 训练数据不同——中文语料占比高的模型，中文表达更顺。\n2. 对齐方式不同——有的模型更愿意直接回答，有的更爱加免责声明。\n3. 推理预算不同——允许长思考和一次性输出，准确率差距很大。\n\n被忽略的变量：**量化**。同一模型 FP16 和 INT4 的输出质量可能差一档，很多「模型对比」其实在比量化精度。`,
  };

  const REASONING = {
    "dsh:deepseek:deepseek-reasoner":
      "先确认题目要的是「原因 + 被忽略的变量」，不是模型推荐。\n拆成三层：数据、后训练、推理预算，每层给一个可验证的机制。\n被忽略的变量要选一个真正会影响结论的：评测集泄漏比解码参数更致命，但参数不一致更常见，两点都提会超篇幅，取泄漏。\n最后检查：是否给了 3 个原因、是否有具体例子。",
  };

  const PROFILE = {
    "dsh:deepseek:deepseek-chat": { ttft: 420, duration: 3260, input: 320, output: 292 },
    "dsh:deepseek:deepseek-reasoner": { ttft: 1860, duration: 8640, input: 320, output: 648 },
    "dsh:openai:gpt-5.1": { ttft: 760, duration: 5180, input: 324, output: 366 },
    "custom:c1:qwen3-32b": { ttft: 260, duration: 2140, input: 318, output: 208 },
  };

  const enc = new TextEncoder();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function json(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }

  function publicModel(model) {
    const price = model.price || null;
    return {
      ...model,
      priced: Boolean(price),
      price,
      apiKey: undefined,
    };
  }

  function publicJudge(judge) {
    if (!judge) return null;
    if (judge.sealed === false) return judge;
    return {
      key: judge.key,
      label: judge.label,
      provider: judge.provider,
      model: judge.model,
      status: judge.status,
      sealed: true,
      error: judge.error || "",
      createdAt: judge.createdAt,
      generatedAt: judge.generatedAt || "",
      latencyMs: judge.latencyMs || 0,
      durationMs: judge.durationMs || 0,
    };
  }

  const JUDGE_PROFILE = {
    "dsh:deepseek:deepseek-chat": { total: 88, c: 88, m: 86, u: 90, l: 88 },
    "dsh:deepseek:deepseek-reasoner": { total: 92, c: 94, m: 92, u: 89, l: 91 },
    "dsh:openai:gpt-5.1": { total: 90, c: 91, m: 90, u: 90, l: 89 },
    "custom:c1:qwen3-32b": { total: 81, c: 80, m: 82, u: 84, l: 79 },
  };

  function buildJudge(judgeKey, entries, startedAt) {
    const model = state.models.find((m) => m.key === judgeKey);
    if (!model) return null;
    const slots = {};
    entries.forEach((entry, index) => {
      slots[entry.key] = String.fromCharCode(65 + index);
    });
    const resultEntries = entries.map((entry) => {
      const profile = JUDGE_PROFILE[entry.key] || { total: 80, c: 80, m: 80, u: 80, l: 80 };
      return {
        slot: slots[entry.key],
        key: entry.key,
        total: profile.total,
        dimensions: { correctness: profile.c, completeness: profile.m, usability: profile.u, clarity: profile.l },
        strengths: "结构清楚，关键结论能落到具体机制。",
        risks: "部分判断缺少可复现的验证方式。",
        comment: "匿名答卷的可读性与信息密度较好；建议把关键结论配上一个可执行验证。",
      };
    });
    const order = [...resultEntries].sort((a, b) => b.total - a.total).map((entry) => entry.key);
    const usage = CORE.normalizeUsage({ inputTokens: 2400, outputTokens: 620, cacheReadTokens: 0 });
    return {
      key: judgeKey,
      label: model.label,
      provider: model.provider,
      model: model.model,
      status: "done",
      sealed: true,
      error: "",
      createdAt: new Date(new Date(startedAt).getTime() + 300).toISOString(),
      generatedAt: new Date().toISOString(),
      id: "judge_" + Date.now().toString(36),
      slots,
      result: {
        summary:
          "三份答卷都能给出三层原因，但只有一份把「评测集泄漏」与「解码参数不一致」分开讨论。整体差异不大，排序对评分口径敏感，建议把它当参考而不是裁决。",
        confidence: "medium",
        rubric: { correctness: 35, completeness: 25, usability: 25, clarity: 15 },
        entries: resultEntries,
        ranking: order,
        order,
      },
      raw: "（预览：评委 JSON 已省略）",
      usage,
      usageSource: "provider",
      cost: CORE.costOf(usage, model.price),
      latencyMs: 1260,
      durationMs: 2480,
    };
  }

  function withObjective(run, entries, command) {
    if (!command) return { run, entries, objective: null };
    const results = entries.map((entry, index) => ({
      key: entry.key,
      status: index < 2 ? "pass" : "fail",
      passed: index < 2,
      exitCode: index < 2 ? 0 : 1,
      durationMs: 160 + index * 30,
      output: index < 2 ? "ok" : "assertion failed: 缺少边界条件",
      error: "",
    }));
    const objective = {
      configured: true,
      status: results.some((r) => r.status === "fail") ? "partial" : "pass",
      command,
      results,
      passed: results.filter((r) => r.passed).length,
      failed: results.filter((r) => r.status === "fail").length,
      total: results.length,
      error: "",
    };
    const nextEntries = entries.map((entry, index) => ({
      ...entry,
      objective: { ...results[index], configured: true, command },
    }));
    return { run: { ...run, objective, entries: nextEntries }, entries: nextEntries, objective };
  }

  function makeEntry(key, overrides = {}) {
    const thinking = overrides.thinking || "auto";
    const model = state.models.find((m) => m.key === key) || state.models[0];
    const profile = PROFILE[key] || PROFILE["dsh:deepseek:deepseek-chat"];
    const usage = CORE.normalizeUsage({
      inputTokens: profile.input,
      outputTokens: profile.output,
      cacheReadTokens: 0,
    });
    const text = ANSWER[key] || "（预览：这个模型没有预置答卷）";
    const entry = {
      key,
      label: model.label,
      provider: model.provider,
      providerLabel: model.providerLabel,
      model: model.model,
      source: model.source,
      status: "ok",
      output: text,
      reasoning: REASONING[key] || "",
      usage,
      usageSource: "provider",
      price: model.price,
      cost: CORE.costOf(usage, model.price),
      latencyMs: profile.ttft,
      durationMs: profile.duration,
      throughput: Math.round((profile.output / ((profile.duration - profile.ttft) / 1000)) * 10) / 10,
      thinking,
      score: { manual: null },
      ...overrides,
    };
    return entry;
  }

  function buildRun({ id, question, keys, startedAt, manual = {}, thinking = {} }) {
    const entries = keys.map((key) =>
      makeEntry(key, { thinking: thinking[key] || "auto", ...(manual[key] ? { score: { manual: manual[key] } } : {}) }),
    );
    const scored = CORE.scoreRun(entries, state.settings.weights);
    const endedAt = new Date(new Date(startedAt).getTime() + Math.max(...entries.map((e) => e.durationMs))).toISOString();
    return {
      id,
      title: question.split("\n")[0].slice(0, 40),
      question,
      system: "",
      params: { temperature: 0.7, maxTokens: 2048, concurrency: 4 },
      startedAt,
      endedAt,
      durationMs: Math.max(...entries.map((e) => e.durationMs)),
      status: "done",
      entries: scored.entries,
      totals: CORE.totalOf(scored.entries),
      weights: state.settings.weights,
      weightsUsed: scored.weightsUsed,
      order: keys,
    };
  }

  // 预置两场存档，让「总榜」不是空的
  state.runs.unshift(
    buildRun({
      id: "run_preview_2",
      question: "把一个 200 行的 Python 脚本拆成三个模块，并说明拆分的边界。",
      keys: ["dsh:deepseek:deepseek-chat", "dsh:openai:gpt-5.1", "custom:c1:qwen3-32b"],
      startedAt: new Date(Date.now() - 1000 * 60 * 60 * 27).toISOString(),
      manual: { "dsh:deepseek:deepseek-chat": 8, "dsh:openai:gpt-5.1": 7, "custom:c1:qwen3-32b": 5 },
      thinking: { "dsh:deepseek:deepseek-chat": "medium", "dsh:openai:gpt-5.1": "high" },
    }),
    buildRun({
      id: "run_preview_1",
      question: "写一封给客户的道歉邮件：交付延期 5 天，给出补救方案，不要过度承诺。",
      keys: ["dsh:deepseek:deepseek-chat", "dsh:deepseek:deepseek-reasoner"],
      startedAt: new Date(Date.now() - 1000 * 60 * 60 * 52).toISOString(),
      manual: { "dsh:deepseek:deepseek-chat": 9, "dsh:deepseek:deepseek-reasoner": 6 },
    }),
  );

  const aborted = new Set();

  function simulateRun(body) {
    const keys = (body.modelKeys || []).filter((key) => state.models.some((m) => m.key === key));
    const runId = "run_" + Date.now().toString(36);
    const startedAtMs = Date.now();
    const weights = state.settings.weights;
    const judgeKey = String(body.judgeKey || "");
    if (judgeKey && keys.includes(judgeKey)) {
      return json({ ok: false, error: "评委不能同时参赛" }, 400);
    }
    const judgeModel = judgeKey ? state.models.find((m) => m.key === judgeKey) : null;
    const testCommand = String(body.testCommand || "").trim();

    const stream = new ReadableStream({
      async start(controller) {
        let closed = false;
        const send = (event, data) => {
          if (closed) return;
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };

        send("run", {
          id: runId,
          startedAt: new Date(startedAtMs).toISOString(),
          params: { temperature: 0.7, maxTokens: 2048, concurrency: 4, timeoutMs: 180000, currency: "CNY" },
          weights,
          judge: judgeModel
            ? {
                key: judgeModel.key,
                label: judgeModel.label,
                provider: judgeModel.provider,
                model: judgeModel.model,
                status: "pending",
                sealed: true,
                error: "",
                createdAt: new Date().toISOString(),
              }
            : null,
          objective: testCommand ? { configured: true, status: "pending", command: testCommand } : null,
          entries: keys.map((key) => {
            const model = state.models.find((m) => m.key === key);
            return {
              key,
              label: model.label,
              provider: model.provider,
              providerLabel: model.providerLabel,
              model: model.model,
              source: model.source,
              priced: Boolean(model.price),
              thinking: (body.thinking && body.thinking[key]) || "auto",
            };
          }),
        });

        const finished = await Promise.all(
          keys.map(async (key) => {
            const model = state.models.find((m) => m.key === key);
            const profile = PROFILE[key] || PROFILE["dsh:deepseek:deepseek-chat"];
            const text = ANSWER[key] || "（预览：没有预置答卷）";
            const reasoning = REASONING[key] || "";
            const pieces = text.match(/[\s\S]{1,11}/g) || [];
            const total = profile.duration - profile.ttft;
            const gap = Math.max(18, Math.round(total / Math.max(1, pieces.length + (reasoning ? 6 : 0))));

            await sleep(profile.ttft * 0.25);
            if (reasoning) {
              for (const piece of reasoning.match(/[\s\S]{1,9}/g) || []) {
                if (aborted.has(runId)) break;
                send("delta", { key, kind: "reasoning", text: piece });
                await sleep(gap * 0.6);
              }
            }
            for (const piece of pieces) {
              if (aborted.has(runId)) break;
              send("delta", { key, kind: "text", text: piece });
              await sleep(gap);
            }

            const isAborted = aborted.has(runId);
            const entry = makeEntry(key, {
              thinking: (body.thinking && body.thinking[key]) || "auto",
              status: isAborted ? "aborted" : "ok",
              output: isAborted ? text.slice(0, 40) : text,
              latencyMs: profile.ttft,
              durationMs: Math.min(profile.duration, Date.now() - startedAtMs),
              error: isAborted ? "已中止" : null,
            });
            if (isAborted) entry.cost = null;
            send("entry", { entry });
            return entry;
          }),
        );

        const scored = CORE.scoreRun(finished, weights);
        let objectiveResult = { run: null, entries: scored.entries, objective: null };
        if (testCommand) {
          objectiveResult = withObjective({}, scored.entries, testCommand);
          for (const row of objectiveResult.objective.results) {
            send("objective-row", {
              row: { ...row, configured: true, command: testCommand },
              entry: objectiveResult.entries.find((entry) => entry.key === row.key),
            });
            await sleep(90);
          }
          send("objective-done", {
            objective: objectiveResult.objective,
            entries: objectiveResult.entries,
          });
        }
        const fullJudge = judgeModel ? buildJudge(judgeKey, scored.entries, new Date(startedAtMs).toISOString()) : null;
        const run = {
          id: runId,
          title: String(body.title || "").trim() || body.question.split("\n")[0].slice(0, 40),
          question: body.question,
          system: body.system || "",
          params: { temperature: 0.7, maxTokens: 2048, concurrency: 4 },
          startedAt: new Date(startedAtMs).toISOString(),
          endedAt: new Date().toISOString(),
          durationMs: Date.now() - startedAtMs,
          status: "done",
          entries: objectiveResult.entries,
          totals: CORE.totalOf(objectiveResult.entries),
          objective: objectiveResult.objective,
          judge: fullJudge,
          weights,
          weightsUsed: scored.weightsUsed,
          order: keys,
          thinking: body.thinking || {},
        };
        state.runs.unshift(run);
        if (fullJudge) {
          await sleep(520);
          send("judge", { judge: publicJudge(fullJudge) });
        }
        send("run-done", {
          id: run.id,
          endedAt: run.endedAt,
          durationMs: run.durationMs,
          status: run.status,
          totals: run.totals,
          ranking: scored.ranking,
          weightsUsed: scored.weightsUsed,
          order: run.order,
          objective: run.objective,
          judge: publicJudge(run.judge),
          entries: run.entries,
          summary: CORE.summarizeRun(run),
          archived: state.runs.length,
        });
        closed = true;
        controller.close();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" },
    });
  }

  async function handle(method, path, body) {
    const segments = path.split("/").filter(Boolean);

    if (path === "/state" && method === "GET") {
      return json({
        ok: true,
        version: "0.1.0",
        settings: state.settings,
        models: state.models.map(publicModel),
        hasLlm: true,
        archived: state.runs.map((run) => CORE.summarizeRun(run)),
        leaderboard: CORE.buildLeaderboard(state.runs),
        questionBank: {
          total: BUILTIN_QUESTIONS.length + state.customQuestions.length,
          builtin: BUILTIN_QUESTIONS.length,
          custom: state.customQuestions.length,
        },
        storage: { dir: "（预览：内存，不落盘）", file: "（预览）" },
        route: API,
      });
    }

    if (path === "/models" && method === "GET") {
      return json({ ok: true, models: state.models.map(publicModel) });
    }

    if (path === "/models/overrides" && method === "POST") {
      const model = state.models.find((m) => m.key === body.key);
      if (!model) return json({ ok: false, error: "模型不存在" }, 404);
      if ("enabled" in body) model.enabled = body.enabled !== false;
      if ("price" in body) model.price = CORE.normalizePrice(body.price);
      return json({ ok: true, models: state.models.map(publicModel) });
    }

    if (path === "/models/custom" && method === "POST") {
      if (!body.baseUrl || !body.model) return json({ ok: false, error: "baseUrl 与 model 必填" }, 400);
      const id = "c" + (state.models.length + 1);
      const model = {
        key: "custom:" + id + ":" + body.model,
        source: "custom",
        provider: id,
        providerLabel: body.provider || "自定义",
        model: body.model,
        label: body.label || body.model,
        enabled: true,
        price: CORE.normalizePrice(body.price),
        endpoint: body.baseUrl,
        hasKey: Boolean(body.apiKey),
        keyHint: body.apiKey ? "…" + String(body.apiKey).slice(-4) : "",
        customId: id,
      };
      state.models.push(model);
      return json({ ok: true, model: publicModel(model), models: state.models.map(publicModel) });
    }

    if (segments[0] === "models" && segments[2] === "test" && method === "POST") {
      const key = decodeURIComponent(segments[1]);
      const model = state.models.find((m) => m.key === key || m.customId === key);
      if (!model) return json({ ok: false, error: "模型不存在" }, 404);
      await sleep(420);
      const usage = CORE.normalizeUsage({ inputTokens: 24, outputTokens: 2 });
      return json({
        ok: true,
        status: "ok",
        latencyMs: 380 + Math.round(Math.random() * 320),
        durationMs: 720,
        usage,
        usageSource: "provider",
        cost: CORE.costOf(usage, model.price),
        preview: "OK",
      });
    }

    if (segments[0] === "models" && method === "DELETE") {
      const id = segments[1];
      state.models = state.models.filter((m) => m.customId !== id);
      return json({ ok: true, models: state.models.map(publicModel) });
    }

    if (path === "/questions" && method === "GET") {
      return json({
        ok: true,
        questions: [...state.customQuestions, ...BUILTIN_QUESTIONS],
        total: BUILTIN_QUESTIONS.length + state.customQuestions.length,
        builtin: BUILTIN_QUESTIONS.length,
        custom: state.customQuestions.length,
      });
    }

    if (path === "/questions" && method === "POST") {
      const title = String(body.title || "").trim();
      const prompt = String(body.prompt || "").trim();
      if (!title || !prompt) return json({ ok: false, error: "标题与题面都不能为空" }, 400);
      const question = {
        id: "cq-" + Date.now().toString(36),
        title,
        type: String(body.type || "").trim() || "自定义",
        prompt,
        testCommand: String(body.testCommand || "").trim(),
        source: "custom",
        createdAt: new Date().toISOString(),
      };
      state.customQuestions.unshift(question);
      return json({
        ok: true,
        question,
        total: BUILTIN_QUESTIONS.length + state.customQuestions.length,
        custom: state.customQuestions.length,
      });
    }

    if (segments[0] === "questions" && method === "DELETE") {
      const id = decodeURIComponent(segments[1] || "");
      const before = state.customQuestions.length;
      state.customQuestions = state.customQuestions.filter((q) => q.id !== id);
      if (state.customQuestions.length === before) {
        return json({ ok: false, error: "内置题目不能删除，或该题不存在" }, 404);
      }
      return json({
        ok: true,
        total: BUILTIN_QUESTIONS.length + state.customQuestions.length,
        custom: state.customQuestions.length,
      });
    }

    if (path === "/run" && method === "POST") {
      return simulateRun(body);
    }

    if (path === "/run/abort" && method === "POST") {
      aborted.add(body.runId);
      return json({ ok: true, aborted: body.runId });
    }

    if (path === "/settings" && method === "PATCH") {
      state.settings = { ...state.settings, ...body };
      return json({ ok: true, settings: state.settings });
    }

    if (segments[0] === "runs" && segments.length === 1 && method === "GET") {
      return json({ ok: true, runs: state.runs.map((run) => CORE.summarizeRun(run)) });
    }

    if (segments[0] === "runs" && segments[2] === "scores" && method === "PATCH") {
      const run = state.runs.find((r) => r.id === segments[1]);
      if (!run) return json({ ok: false, error: "存档不存在" }, 404);
      const entry = run.entries.find((e) => e.key === body.key);
      if (!entry) return json({ ok: false, error: "该场没有这个模型" }, 404);
      entry.score = { ...entry.score, manual: body.manual === null ? null : Number(body.manual) };
      const scored = CORE.scoreRun(run.entries, state.settings.weights);
      run.entries = scored.entries;
      run.weightsUsed = scored.weightsUsed;
      return json({
        ok: true,
        ranking: scored.ranking,
        weightsUsed: scored.weightsUsed,
        entries: run.entries.map((e) => ({
          key: e.key,
          score: e.score,
          cost: e.cost,
          latencyMs: e.latencyMs,
          durationMs: e.durationMs,
          usage: e.usage,
        })),
        archived: state.runs.map((r) => CORE.summarizeRun(r)),
      });
    }

    if (segments[0] === "runs" && segments[2] === "ranking" && method === "PATCH") {
      const run = state.runs.find((r) => r.id === segments[1]);
      if (!run) return json({ ok: false, error: "存档不存在" }, 404);
      const known = new Set(run.entries.map((e) => e.key));
      const incoming = Array.isArray(body.order) ? body.order.filter((key) => known.has(key)) : [];
      const seen = new Set(incoming);
      run.order = [...incoming, ...run.entries.map((e) => e.key).filter((key) => !seen.has(key))];
      run.manualRankedAt = new Date().toISOString();
      return json({
        ok: true,
        order: run.order,
        entries: CORE.rankEntries(run),
        summary: CORE.summarizeRun(run),
        archived: state.runs.map((r) => CORE.summarizeRun(r)),
        leaderboard: CORE.buildLeaderboard(state.runs),
        questionBank: {
          total: BUILTIN_QUESTIONS.length + state.customQuestions.length,
          builtin: BUILTIN_QUESTIONS.length,
          custom: state.customQuestions.length,
        },
      });
    }

    if (segments[0] === "runs" && segments[2] === "review" && method === "POST") {
      const run = state.runs.find((r) => r.id === segments[1]);
      if (!run) return json({ ok: false, error: "存档不存在" }, 404);
      if (!run.judge) return json({ ok: false, error: "本场没有评委" }, 400);
      if (run.judge.status === "pending" || run.judge.status === "running") {
        return json({ ok: false, error: "评委还没评完" }, 409);
      }
      const known = new Set(run.entries.map((entry) => entry.key));
      const incoming = Array.isArray(body.order) ? body.order.filter((key) => known.has(key)) : [];
      const seen = new Set(incoming);
      run.order = [...incoming, ...run.entries.map((entry) => entry.key).filter((key) => !seen.has(key))];
      run.manualRankedAt = new Date().toISOString();
      run.humanReviewedAt = run.manualRankedAt;
      run.judge.sealed = false;
      return json({
        ok: true,
        run,
        judge: publicJudge(run.judge),
        comparison: null,
        order: run.order,
        entries: CORE.rankEntries(run),
        summary: CORE.summarizeRun(run),
        archived: state.runs.map((r) => CORE.summarizeRun(r)),
        leaderboard: CORE.buildLeaderboard(state.runs),
      });
    }

    if (segments[0] === "runs" && segments[1] && method === "GET") {
      const run = state.runs.find((r) => r.id === segments[1]);
      if (!run) return json({ ok: false, error: "存档不存在" }, 404);
      return json({ ok: true, run: { ...run, judge: publicJudge(run.judge) } });
    }

    if (segments[0] === "runs" && segments[1] && method === "DELETE") {
      state.runs = state.runs.filter((r) => r.id !== segments[1]);
      return json({
        ok: true,
        archived: state.runs.map((r) => CORE.summarizeRun(r)),
        leaderboard: CORE.buildLeaderboard(state.runs),
        questionBank: {
          total: BUILTIN_QUESTIONS.length + state.customQuestions.length,
          builtin: BUILTIN_QUESTIONS.length,
          custom: state.customQuestions.length,
        },
      });
    }

    return json({ ok: false, error: `预览未实现 ${method} ${path}` }, 404);
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : input && input.url ? input.url : "";
    const index = url.indexOf(API);
    if (index < 0) return realFetch(input, init);
    const rest = url.slice(index + API.length);
    const path = rest.split("?")[0] || "/";
    const method = String((init && init.method) || (typeof input === "object" && input.method) || "GET").toUpperCase();
    let body = {};
    if (init && init.body) {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = {};
      }
    }
    await sleep(40);
    try {
      return await handle(method, path, body);
    } catch (error) {
      return json({ ok: false, error: String(error && error.message ? error.message : error) }, 500);
    }
  };

  /* 预填草稿 + 自动开考，让首屏就是一场真实的并排评测 */
  try {
    localStorage.setItem(
      "dsh-model-arena:draft:v1",
      JSON.stringify({
        draft: {
          question: QUESTION,
          system: "",
          title: "模型差异与评测变量",
          judgeKey: "dsh:doubao:doubao-seed-1.6",
          testCommand: 'node -e "process.exit(0)"',
          temperature: 0.7,
          maxTokens: 2048,
          concurrency: 4,
          timeoutSec: 180,
        },
        selected: MODELS.slice(0, 4).map((m) => m.key),
      }),
    );
  } catch {
    /* ignore */
  }

  function autoRun() {
    const button = document.querySelector(".ma-composer-side .ma-btn-primary");
    if (button) {
      button.click();
      return;
    }
    setTimeout(autoRun, 140);
  }

  /*
   * 首屏不自动开考：让人先看到题目区与选题区；点「开始考试」即跑一场模拟。
   * 需要自动演示时在 URL 后加 ?auto=1。
   */
  if (new URLSearchParams(location.search).get("auto") === "1") {
    setTimeout(autoRun, 420);
  }
})();