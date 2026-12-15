/**
 * dsh-model-arena — Host half（DSH 插件宿主端）。
 *
 * 一个工作台能力：同一道题同时派发给 N 个模型，各自计时、计量、计费，
 * 回来后统一打分排名并存档。模型目录由 DSH 已配 provider + 用户自定义端点合并而成，
 * 因此"随时加模型"既可以是 DSH 里加 provider，也可以在这个页面里直接填 baseUrl/key。
 *
 * 只挂一条 prefix 路由 `/model-arena`：
 *   GET    /state                    设置 + 模型目录 + 存档摘要 + 跨场总榜
 *   GET    /models                   仅刷新模型目录
 *   POST   /models/custom            新增自定义模型（OpenAI 兼容端点）
 *   PATCH  /models/:id               修改自定义模型
 *   DELETE /models/:id               删除自定义模型
 *   POST   /models/overrides         启停 / 单价 / 显示名覆盖（DSH 模型也可用）
 *   POST   /models/:id/test          连通测试（真实发一次 16 token 请求）
 *   POST   /run                      SSE：派发、流式回传、结束落档
 *   POST   /run/abort                中止本场
 *   GET    /questions                题库（27 道内置 + 自建）
 *   POST   /questions                新增自定义题目
 *   DELETE /questions/:id            删除自建题目
 *   GET    /runs                     存档列表
 *   GET    /runs/:id                 单场详情（含全文）
 *   PATCH  /runs/:id/scores          人工打分 → 重算参考分
 *   PATCH  /runs/:id/ranking         手动排名（拖拽后的顺序）
 *   DELETE /runs/:id                 删除存档
 *   GET    /runs/:id/export          导出 md / csv / json
 *   GET    /ping                     健康检查
 */

import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

import {
  buildLeaderboard,
  costOf,
  formatDuration,
  formatMoney,
  normalizeUsage,
  orderOf,
  rankEntries,
  scoreRun,
  summarizeRun,
  totalOf,
} from "./core.js";
import { judgeComparison, publicJudge, runJudge } from "./judge.js";
import { objectiveSummary, runObjective } from "./objective.js";
import { BUILTIN_COUNT, BUILTIN_QUESTIONS } from "./questions.js";
import { buildCatalog, chatEndpoint, findModel, getLlm, runOne, THINKING_LEVELS } from "./providers.js";
import {
  arenaDir,
  DEFAULT_SETTINGS,
  loadState,
  maskKey,
  MAX_CUSTOM_QUESTIONS,
  MAX_PROMPT_CHARS,
  MAX_TEST_COMMAND,
  sanitizeCustomModel,
  sanitizeQuestion,
  sanitizeSettings,
  saveState,
  stateFile,
} from "./store.js";

export const name = "dsh-model-arena";
export const inject = ["webServer"];

const ROUTE = "/model-arena";
const VERSION = createRequire(import.meta.url)("../package.json").version;
const MAX_BODY = 512 * 1024;

/* ------------------------------------------------------------------ */
/* HTTP 小工具                                                          */
/* ------------------------------------------------------------------ */

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("请求体过大"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(new Error(`JSON 解析失败：${String(error?.message || error)}`));
      }
    });
    req.on("error", reject);
  });
}

function isLoopback(address) {
  const addr = String(address || "");
  return (
    addr === "::1" ||
    addr === "127.0.0.1" ||
    addr === "::ffff:127.0.0.1" ||
    addr.startsWith("127.")
  );
}

/**
 * 3.x 桌面的 Electron/IPC 桥可能给出没有 socket 的合成请求；这类请求来自本机宿主，
 * 视为本机。真实远程 HTTP 请求一定带 remoteAddress，仍按白名单拦截。
 */
function isLocalRequest(req) {
  const address = req?.socket?.remoteAddress;
  if (!address) return true;
  return isLoopback(address);
}

function pathOf(req) {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  let pathname = url.pathname;
  if (pathname.startsWith(ROUTE)) pathname = pathname.slice(ROUTE.length) || "/";
  if (pathname.length > 1 && pathname.endsWith("/")) pathname = pathname.slice(0, -1);
  return { pathname, query: url.searchParams };
}

/** 路径段里的模型 key 会被 encodeURIComponent，这里逐段解码。 */
function segments(pathname) {
  return pathname
    .split("/")
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
}

/* ------------------------------------------------------------------ */
/* 目录与状态                                                           */
/* ------------------------------------------------------------------ */

function modelView(model, state) {
  const custom = model.source === "custom" ? state.customModels.find((c) => c.id === model.customId) : null;
  return {
    key: model.key,
    source: model.source,
    provider: model.provider,
    providerLabel: model.providerLabel,
    model: model.model,
    label: model.label,
    enabled: model.enabled,
    priced: model.priced,
    price: model.price,
    contextWindow: model.contextWindow,
    available: model.available,
    endpoint: custom ? custom.baseUrl : undefined,
    hasKey: custom ? Boolean(custom.apiKey) : undefined,
    keyHint: custom ? maskKey(custom.apiKey) : undefined,
    customId: model.customId,
  };
}

async function catalogView(ctx, state, log) {
  const catalog = await buildCatalog(ctx, state, log);
  return catalog.map((m) => modelView(m, state));
}

function storageInfo(dir) {
  return { dir, file: stateFile(dir) };
}

/** 客观测试命令的优先级：本次手填 > 指定的题目自带 > 空。 */
function resolveTestCommand(body, state) {
  if (typeof body?.testCommand === "string") {
    return body.testCommand.trim().slice(0, MAX_TEST_COMMAND);
  }
  if (body?.test && typeof body.test === "object" && typeof body.test.command === "string") {
    return body.test.command.trim().slice(0, MAX_TEST_COMMAND);
  }
  const id = String(body?.questionId || "").trim();
  if (!id) return "";
  const all = [...(state.customQuestions || []), ...BUILTIN_QUESTIONS];
  const question = all.find((q) => q.id === id);
  return String(question?.testCommand || "").trim().slice(0, MAX_TEST_COMMAND);
}

function publicRun(run) {
  if (!run) return run;
  return {
    ...run,
    judge: publicJudge(run.judge, { reveal: false }),
    comparison: judgeComparison(run),
    objectiveSummary: objectiveSummary(run.objective),
  };
}

/* ------------------------------------------------------------------ */
/* SSE                                                                 */
/* ------------------------------------------------------------------ */

function openSse(res) {
  res.statusCode = 200;
  res.setHeader("content-type", "text/event-stream; charset=utf-8");
  res.setHeader("cache-control", "no-cache, no-transform");
  res.setHeader("connection", "keep-alive");
  res.setHeader("x-accel-buffering", "no");
  res.flushHeaders?.();
}

function createSse(res) {
  let closed = false;
  const heartbeat = setInterval(() => {
    if (!closed) {
      try {
        res.write(": ping\n\n");
      } catch {
        /* ignore */
      }
    }
  }, 10_000);
  heartbeat.unref?.();
  return {
    send(event, data) {
      if (closed) return;
      try {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      } catch {
        closed = true;
      }
    },
    end() {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      try {
        res.end();
      } catch {
        /* ignore */
      }
    },
    isClosed() {
      return closed;
    },
    markClosed() {
      closed = true;
      clearInterval(heartbeat);
    },
  };
}

/* ------------------------------------------------------------------ */
/* 并发池                                                              */
/* ------------------------------------------------------------------ */

async function pool(items, limit, worker) {
  const queue = [...items];
  const size = Math.max(1, Math.min(limit || 1, queue.length || 1));
  const runners = Array.from({ length: size }, async () => {
    while (queue.length) {
      const item = queue.shift();
      if (item === undefined) return;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

/* ------------------------------------------------------------------ */
/* 导出                                                                */
/* ------------------------------------------------------------------ */

function csvCell(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportRun(run, format) {
  const revealed = Boolean(run?.judge && run.judge.sealed === false);
  const safeRun = {
    ...run,
    judge: publicJudge(run?.judge, { reveal: revealed }),
    comparison: revealed ? judgeComparison(run) : null,
  };
  const judgeRanks = new Map((revealed ? run.judge?.result?.order || [] : []).map((key, index) => [key, index + 1]));
  const judgeByKey = new Map((revealed ? run.judge?.result?.entries || [] : []).map((e) => [e.key, e]));
  if (format === "json") {
    return { type: "application/json; charset=utf-8", body: JSON.stringify(safeRun, null, 2) };
  }
  if (format === "csv") {
    const judgeRanks = new Map((revealed ? run.judge?.result?.order || [] : []).map((key, index) => [key, index + 1]));
    const judgeScores = new Map((revealed ? run.judge?.result?.entries || [] : []).map((e) => [e.key, e.total]));
    const header = [
      "名次",
      "模型",
      "来源",
      "provider",
      "model",
      "思考",
      "状态",
      "参考分",
      "首字(ms)",
      "总用时(ms)",
      "输出tokens",
      "输入tokens",
      "缓存读tokens",
      "合计tokens",
      "成本(CNY)",
      "客观测试",
      "评委分",
      "评委名次",
      "计量来源",
      "错误",
    ];
    const rows = rankEntries(run).map((e) =>
        [
          e.status === "ok" ? e.manualRank : "",
          e.label,
          e.source,
          e.provider,
          e.model,
          e.thinking || "auto",
          e.status,
          e.score?.auto ?? e.score?.composite ?? "",
          e.latencyMs ?? "",
          e.durationMs ?? "",
          e.usage?.outputTokens ?? 0,
          e.usage?.inputTokens ?? 0,
          e.usage?.cacheReadTokens ?? 0,
          e.usage?.totalTokens ?? 0,
          typeof e.cost === "number" ? e.cost : "",
          e.objective ? `${e.objective.status}${typeof e.objective.exitCode === "number" ? `(${e.objective.exitCode})` : ""}` : "",
          judgeScores.get(e.key) ?? "",
          judgeRanks.get(e.key) ?? "",
          e.usageSource,
          e.error || "",
        ]
          .map(csvCell)
          .join(","),
      );
    return { type: "text/csv; charset=utf-8", body: ["\uFEFF" + header.join(","), ...rows].join("\n") };
  }

  const lines = [
    `# 模型擂台 · ${run.title || "未命名"}`,
    "",
    `- 开始：${run.startedAt}`,
    `- 结束：${run.endedAt || "—"}`,
    `- 参数：temperature=${run.params?.temperature} · maxTokens=${run.params?.maxTokens} · 并发=${run.params?.concurrency}`,
    `- 合计：${(run.entries || []).length} 个模型 · ${formatDuration(run.durationMs)} · ${run.totals?.tokens ?? 0} tokens · ${formatMoney(run.totals?.cost)}`,
    "",
    "## 题目",
    "",
    "```text",
    String(run.question || ""),
    "```",
    "",
    "## 排名（人工排序）",
    "",
    "| 名次 | 模型 | 思考 | 参考分 | 首字 | 总用时 | tokens | 花费 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rankEntries(run).map(
        (e) =>
          `| ${e.status === "ok" ? e.manualRank : "—"} | ${e.label} | ${e.thinking || "auto"} | ${e.score?.auto ?? "—"} | ${
            e.latencyMs ? formatDuration(e.latencyMs) : "—"
          } | ${formatDuration(e.durationMs)} | ${e.usage?.totalTokens ?? 0} | ${formatMoney(e.cost)} |`,
      ),
    "",
    "## 客观测试",
    "",
    run.objective?.configured
      ? `命令：\`${run.objective.command}\` · ${objectiveSummary(run.objective)}`
      : "本题未配置客观测试。",
    "",
    ...(run.objective?.configured
      ? [
          "| 模型 | 结果 | 退出码 | 用时 |",
          "| --- | --- | --- | --- |",
          ...rankEntries(run)
            .filter((e) => e.objective)
            .map(
              (e) =>
                `| ${e.label} | ${e.objective.status} | ${e.objective.exitCode ?? "—"} | ${formatDuration(e.objective.durationMs || 0)} |`,
            ),
          "",
        ]
      : []),
    "## 评委（参考，不参与名次）",
    "",
    !run.judge
      ? "本场未设评委。"
      : run.judge.sealed !== false
        ? "评委结果已封存：提交人评后才会揭示。"
        : run.judge.status !== "done"
          ? `评委未完成：${run.judge.error || run.judge.status}`
          : [
              `评委：${run.judge.label} · ${run.judge.provider}/${run.judge.model}`,
              "",
              `> ${run.judge.result?.summary || "（无总评）"}`,
              "",
              "| 模型 | 人评 | 评委 | 评委分 | 评委评语 |",
              "| --- | --- | --- | --- | --- |",
              ...rankEntries(run)
                .filter((e) => e.status === "ok")
                .map((e) => {
                  const j = judgeByKey.get(e.key);
                  return `| ${e.label} | ${e.manualRank} | ${judgeRanks.get(e.key) ?? "—"} | ${j?.total ?? "—"} | ${String(j?.comment || "").replace(/\|/g, "／").replace(/\n/g, " ")} |`;
                }),
              "",
            ],
    "## 答卷",
    "",
  ];
  for (const e of run.entries || []) {
    lines.push(`### ${e.label}（${e.provider}/${e.model}）`, "");
    if (e.status !== "ok") lines.push(`> 状态：${e.status} · ${e.error || ""}`, "");
    lines.push(String(e.output || "（空）"), "");
  }
  return { type: "text/markdown; charset=utf-8", body: lines.join("\n") };
}

/* ------------------------------------------------------------------ */
/* 插件入口                                                            */
/* ------------------------------------------------------------------ */

export function apply(ctx, config = {}) {
  const log = ctx.logger ?? console;
  const webServer = ctx.webServer;
  if (!webServer || typeof webServer.register !== "function") {
    log.warn?.("[dsh-model-arena] webServer 服务不可用，路由未挂载");
    return;
  }

  const dir = arenaDir(config?.storageDir);
  const allowRemote = config?.allowRemote === true;
  const activeRuns = new Map();

  const load = async () => {
    const state = await loadState(dir, log);
    if (config?.defaults && typeof config.defaults === "object") {
      state.settings = sanitizeSettings({ ...state.settings, ...config.defaults });
    }
    return state;
  };

  const save = async (state) => {
    try {
      await saveState(dir, state, log);
    } catch (error) {
      log.warn?.(`[dsh-model-arena] 落盘失败：${String(error?.message || error)}`);
    }
  };

  /* ---------------------------- 运行一场 ---------------------------- */

  async function handleRun(req, res, state) {
    let body;
    try {
      body = await readJson(req);
    } catch (error) {
      return sendJson(res, 400, { ok: false, error: String(error?.message || error) });
    }

    const question = String(body.question || "").trim();
    if (!question) return sendJson(res, 400, { ok: false, error: "题目不能为空" });

    const requestedKeys = Array.isArray(body.modelKeys) ? body.modelKeys.map(String) : [];
    const catalog = await buildCatalog(ctx, state, log);
    const chosen = requestedKeys.map((key) => findModel(catalog, key)).filter(Boolean);
    const usable = chosen.filter((m) => m.enabled !== false);
    if (!usable.length) {
      return sendJson(res, 400, { ok: false, error: "没有选中可用模型（可能被停用或已被删除）" });
    }

    const judgeKey = String(body.judgeKey || "").trim();
    let judgeModel = null;
    if (judgeKey) {
      judgeModel = findModel(catalog, judgeKey);
      if (!judgeModel || judgeModel.enabled === false) {
        return sendJson(res, 400, { ok: false, error: "评委模型不存在或已被停用" });
      }
      if (usable.some((m) => m.key === judgeKey)) {
        return sendJson(res, 400, { ok: false, error: "评委不能同时参赛，请换一个模型或取消该考生" });
      }
    }
    const testCommand = resolveTestCommand(body, state);

    const settings = sanitizeSettings({ ...state.settings, ...(body.params || {}) });
    const system = String(body.system || "");
    const asked = body.thinking && typeof body.thinking === "object" ? body.thinking : {};
    const thinking = {};
    for (const model of usable) {
      const level = String(asked[model.key] || "auto");
      thinking[model.key] = THINKING_LEVELS.includes(level) ? level : "auto";
    }
    const runId = `run_${Date.now().toString(36)}_${randomUUID().slice(0, 6)}`;
    const startedAtMs = Date.now();
    const controller = new AbortController();
    activeRuns.set(runId, controller);

    const sse = createSse(res);
    const entries = new Map();
    for (const model of usable) {
      entries.set(model.key, {
        key: model.key,
        label: model.label,
        provider: model.provider,
        providerLabel: model.providerLabel,
        model: model.model,
        source: model.source,
        status: "running",
        output: "",
        reasoning: "",
        usage: normalizeUsage({}),
        usageSource: "pending",
        price: model.price,
        thinking: thinking[model.key] || "auto",
        cost: null,
        latencyMs: null,
        durationMs: 0,
        throughput: 0,
        firstTokenAt: null,
        endedAt: null,
        error: null,
        score: { manual: null, auto: null, composite: null, rank: null },
      });
    }

    sse.send("run", {
      id: runId,
      startedAt: new Date(startedAtMs).toISOString(),
      params: {
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        concurrency: settings.concurrency,
        timeoutMs: settings.timeoutMs,
        currency: settings.currency,
      },
      weights: state.settings.weights,
      judge: judgeModel
        ? {
            key: judgeModel.key,
            label: judgeModel.label,
            provider: judgeModel.provider,
            model: judgeModel.model,
            status: "pending",
            sealed: true,
          }
        : null,
      objective: testCommand
        ? { configured: true, status: "pending", command: testCommand }
        : { configured: false, status: "skipped", command: "" },
      entries: [...entries.values()].map((e) => ({
        key: e.key,
        label: e.label,
        provider: e.provider,
        providerLabel: e.providerLabel,
        model: e.model,
        source: e.source,
        priced: Boolean(e.price),
      })),
    });

    let clientGone = false;
    res.on("close", () => {
      if (!sse.isClosed()) {
        clientGone = true;
        controller.abort();
        sse.markClosed();
      }
    });

    const llm = getLlm(ctx);

    try {
      await pool(usable, settings.concurrency, async (model) => {
        const entry = entries.get(model.key);
        const result = await runOne(model, {
          question,
          system,
          temperature: settings.temperature,
          maxTokens: settings.maxTokens,
          timeoutMs: settings.timeoutMs,
          llm,
          signal: controller.signal,
          thinking: thinking[model.key] || "auto",
          onDelta: (text, kind) => {
            if (kind === "text") entry.output += text;
            else entry.reasoning += text;
            sse.send("delta", { key: model.key, kind, text });
          },
        });

        entry.status = result.status;
        entry.output = entry.output || result.text || "";
        entry.reasoning = entry.reasoning || result.reasoning || "";
        entry.usage = result.usage;
        entry.usageSource = result.usageSource;
        entry.latencyMs = result.latencyMs;
        entry.durationMs = result.durationMs;
        entry.throughput = result.throughput;
        entry.endedAt = new Date().toISOString();
        entry.error = result.error;
        entry.cost = result.status === "ok" ? costOf(result.usage, model.price) : null;
        entry.finishKind = result.finishKind;

        sse.send("entry", { entry: publicEntry(entry) });
      });
    } catch (error) {
      log.warn?.(`[dsh-model-arena] 运行异常：${String(error?.message || error)}`);
      sse.send("error", { message: String(error?.message || error) });
    }

    const list = [...entries.values()];
    const scored = scoreRun(list, state.settings.weights);
    const endedAtMs = Date.now();

    const run = {
      id: runId,
      title: String(body.title || "").trim() || question.split("\n")[0].slice(0, 40),
      question,
      system,
      questionId: String(body.questionId || "").trim() || null,
      params: {
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        concurrency: settings.concurrency,
        timeoutMs: settings.timeoutMs,
      },
      startedAt: new Date(startedAtMs).toISOString(),
      endedAt: new Date(endedAtMs).toISOString(),
      durationMs: endedAtMs - startedAtMs,
      status: scored.entries.some((e) => e.status === "ok") ? "done" : "failed",
      entries: scored.entries,
      totals: totalOf(scored.entries),
      weights: state.settings.weights,
      weightsUsed: scored.weightsUsed,
      order: scored.entries.map((e) => e.key),
      thinking,
      storage: "disk",
      objective: testCommand
        ? { configured: true, status: "pending", command: testCommand, results: [], passed: 0, failed: 0, total: 0, error: null }
        : { configured: false, status: "skipped", command: "", results: [], error: null },
      judge: judgeModel
        ? {
            key: judgeModel.key,
            label: judgeModel.label,
            provider: judgeModel.provider,
            model: judgeModel.model,
            status: "pending",
            sealed: true,
            createdAt: new Date().toISOString(),
            result: null,
            slots: [],
            raw: "",
            usage: null,
            cost: null,
            error: null,
          }
        : null,
      humanReviewedAt: null,
    };

    state.runs = [run, ...(state.runs || [])].slice(0, 200);
    await save(state);

    try {
      if (testCommand) {
        run.objective = { ...run.objective, status: "running" };
        await save(state);
        sse.send("objective", { objective: { ...run.objective, results: [] } });
        const objective = await runObjective({
          test: { command: testCommand },
          entries: scored.entries,
          signal: controller.signal,
          onResult: (row) => {
            const entry = scored.entries.find((e) => e.key === row.key);
            if (entry) entry.objective = row;
            sse.send("objective-row", { row, entry: entry ? publicEntry(entry) : null });
          },
        });
        run.objective = objective;
        run.entries = scored.entries;
        await save(state);
        sse.send("objective-done", {
          objective,
          entries: scored.entries.map((e) => publicEntry(e)),
        });
      }

      if (judgeModel) {
        run.judge = {
          ...run.judge,
          status: "running",
        };
        sse.send("judge", { judge: publicJudge(run.judge) });
        const judged = await runJudge({
          model: judgeModel,
          question,
          entries: scored.entries,
          objective: run.objective,
          llm,
          signal: controller.signal,
          timeoutMs: settings.timeoutMs,
          thinking: "off",
        });
        run.judge = {
          key: judgeModel.key,
          label: judgeModel.label,
          provider: judgeModel.provider,
          model: judgeModel.model,
          status: judged.status,
          sealed: true,
          error: judged.error || null,
          createdAt: run.judge?.createdAt || new Date().toISOString(),
          generatedAt: judged.generatedAt || null,
          id: judged.id || null,
          slots: judged.slots || [],
          result: judged.result || null,
          raw: judged.raw || "",
          usage: judged.usage || null,
          usageSource: judged.usageSource || null,
          cost: judged.status === "done" ? costOf(judged.usage, judgeModel.price) : null,
          latencyMs: judged.latencyMs ?? null,
          durationMs: judged.durationMs ?? null,
        };
        await save(state);
        sse.send("judge", { judge: publicJudge(run.judge) });
      }
    } catch (error) {
      log.warn?.(`[dsh-model-arena] 评委/客观测试异常：${String(error?.message || error)}`);
      sse.send("error", { message: String(error?.message || error) });
    } finally {
      activeRuns.delete(runId);
    }

    sse.send("run-done", {
      id: run.id,
      endedAt: run.endedAt,
      durationMs: run.durationMs,
      status: run.status,
      totals: run.totals,
      ranking: scored.ranking,
      weightsUsed: scored.weightsUsed,
      order: run.order,
      entries: scored.entries.map((e) => publicEntry(e)),
      objective: run.objective,
      judge: publicJudge(run.judge),
      summary: summarizeRun(run),
      archived: state.runs.length,
    });
    sse.end();

    if (clientGone) {
      log.warn?.("[dsh-model-arena] 客户端提前断开，本场仍已落档");
    }
  }

  function publicEntry(entry) {
    return {
      key: entry.key,
      label: entry.label,
      provider: entry.provider,
      providerLabel: entry.providerLabel,
      model: entry.model,
      source: entry.source,
      thinking: entry.thinking || "auto",
      status: entry.status,
      output: entry.output || "",
      reasoning: entry.reasoning || "",
      usage: entry.usage,
      usageSource: entry.usageSource,
      cost: entry.cost,
      price: entry.price,
      latencyMs: entry.latencyMs,
      durationMs: entry.durationMs,
      throughput: entry.throughput,
      firstTokenAt: entry.firstTokenAt,
      endedAt: entry.endedAt,
      error: entry.error,
      finishKind: entry.finishKind,
      objective: entry.objective || null,
      score: entry.score,
      reasoningChars: (entry.reasoning || "").length,
    };
  }

  /* ---------------------------- 路由 ------------------------------- */

  const handler = async (req, res) => {
    const { pathname, query } = pathOf(req);
    const parts = segments(pathname);
    const method = (req.method || "GET").toUpperCase();

    if (!allowRemote && !isLocalRequest(req)) {
      return sendJson(res, 403, {
        ok: false,
        error: "模型擂台默认只允许本机访问（会调用付费接口）。远程使用请在插件配置里设 allowRemote: true。",
      });
    }

    try {
      if (!parts.length || (parts.length === 1 && parts[0] === "state")) {
        const state = await load();
        const models = await catalogView(ctx, state, log);
        return sendJson(res, 200, {
          ok: true,
          version: VERSION,
          settings: state.settings,
          models,
          hasLlm: Boolean(getLlm(ctx)),
          archived: (state.runs || []).map(summarizeRun),
          leaderboard: buildLeaderboard(state.runs || []),
          questionBank: {
            total: BUILTIN_COUNT + (state.customQuestions || []).length,
            builtin: BUILTIN_COUNT,
            custom: (state.customQuestions || []).length,
          },
          storage: storageInfo(dir),
          route: ROUTE,
        });
      }

      if (parts[0] === "ping") {
        return sendJson(res, 200, {
          ok: true,
          pong: Date.now(),
          name,
          version: VERSION,
          api: 3,
          node: process.version,
          compat: "dsh>=0.2.1-rc.1 <4.0.0",
        });
      }

      if (parts[0] === "models" && parts.length === 1 && method === "GET") {
        const state = await load();
        return sendJson(res, 200, { ok: true, models: await catalogView(ctx, state, log) });
      }

      if (parts[0] === "models" && parts[1] === "custom" && method === "POST") {
        const state = await load();
        const body = await readJson(req);
        let endpoint = "";
        try {
          endpoint = chatEndpoint(body.baseUrl);
        } catch (error) {
          return sendJson(res, 400, { ok: false, error: String(error?.message || error) });
        }
        const custom = sanitizeCustomModel({
          label: body.label,
          provider: body.provider,
          baseUrl: body.baseUrl,
          model: body.model,
          apiKey: body.apiKey,
          price: body.price,
        });
        if (!custom) return sendJson(res, 400, { ok: false, error: "baseUrl 与 model 必填" });
        if (state.customModels.some((c) => c.baseUrl === custom.baseUrl && c.model === custom.model)) {
          return sendJson(res, 409, { ok: false, error: "同端点同模型已存在" });
        }
        state.customModels.push(custom);
        await save(state);
        return sendJson(res, 200, {
          ok: true,
          model: { ...custom, apiKey: undefined, hasKey: Boolean(custom.apiKey), keyHint: maskKey(custom.apiKey) },
          endpoint,
          models: await catalogView(ctx, state, log),
        });
      }

      if (parts[0] === "models" && parts[1] === "overrides" && method === "POST") {
        const state = await load();
        const body = await readJson(req);
        const key = String(body.key || "");
        if (!key) return sendJson(res, 400, { ok: false, error: "缺少 key" });
        const prev = state.overrides[key] || {};
        state.overrides[key] = {
          enabled: "enabled" in body ? body.enabled !== false : prev.enabled !== false,
          price:
            "price" in body
              ? body.price === null || body.price === ""
                ? null
                : body.price
              : prev.price ?? null,
          label: "label" in body ? (String(body.label || "").trim() || undefined) : prev.label,
        };
        await save(state);
        return sendJson(res, 200, { ok: true, models: await catalogView(ctx, state, log) });
      }

      if (parts[0] === "models" && parts[1] && method === "PATCH") {
        const state = await load();
        const id = parts[1];
        const index = state.customModels.findIndex((c) => c.id === id);
        if (index < 0) return sendJson(res, 404, { ok: false, error: "自定义模型不存在" });
        const body = await readJson(req);
        const current = state.customModels[index];
        const next = sanitizeCustomModel({
          ...current,
          label: "label" in body ? body.label : current.label,
          provider: "provider" in body ? body.provider : current.provider,
          baseUrl: "baseUrl" in body ? body.baseUrl : current.baseUrl,
          model: "model" in body ? body.model : current.model,
          apiKey: "apiKey" in body ? (body.apiKey === null ? "" : body.apiKey) : current.apiKey,
          price: "price" in body ? body.price : current.price,
          enabled: "enabled" in body ? body.enabled : current.enabled,
        });
        if (!next) return sendJson(res, 400, { ok: false, error: "baseUrl 与 model 必填" });
        state.customModels[index] = { ...next, id: current.id };
        await save(state);
        return sendJson(res, 200, {
          ok: true,
          model: { ...next, apiKey: undefined, hasKey: Boolean(next.apiKey), keyHint: maskKey(next.apiKey) },
          models: await catalogView(ctx, state, log),
        });
      }

      if (parts[0] === "models" && parts[1] && method === "DELETE") {
        const state = await load();
        const id = parts[1];
        const before = state.customModels.length;
        state.customModels = state.customModels.filter((c) => c.id !== id);
        if (state.customModels.length === before) {
          return sendJson(res, 404, { ok: false, error: "自定义模型不存在" });
        }
        for (const key of Object.keys(state.overrides)) {
          if (key.startsWith(`custom:${id}:`)) delete state.overrides[key];
        }
        await save(state);
        return sendJson(res, 200, { ok: true, models: await catalogView(ctx, state, log) });
      }

      if (parts[0] === "models" && parts[1] && parts[2] === "test" && method === "POST") {
        const state = await load();
        const catalog = await buildCatalog(ctx, state, log);
        const model = catalog.find((m) => m.key === parts[1] || m.customId === parts[1]);
        if (!model) return sendJson(res, 404, { ok: false, error: "模型不存在" });
        const result = await runOne(model, {
          question: "只回复 OK 两个字母，不要任何其他内容。",
          system: "",
          temperature: 0,
          maxTokens: 16,
          timeoutMs: 30_000,
          llm: getLlm(ctx),
        });
        return sendJson(res, 200, {
          ok: result.status === "ok",
          status: result.status,
          latencyMs: result.latencyMs,
          durationMs: result.durationMs,
          usage: result.usage,
          usageSource: result.usageSource,
          cost: costOf(result.usage, model.price),
          preview: (result.text || "").slice(0, 120),
          error: result.error,
        });
      }

      if (parts[0] === "settings" && method === "PATCH") {
        const state = await load();
        const body = await readJson(req);
        state.settings = sanitizeSettings({ ...state.settings, ...body });
        await save(state);
        return sendJson(res, 200, { ok: true, settings: state.settings });
      }

      if (parts[0] === "questions" && parts.length === 1 && method === "GET") {
        const state = await load();
        return sendJson(res, 200, {
          ok: true,
          questions: [...(state.customQuestions || []), ...BUILTIN_QUESTIONS],
          total: BUILTIN_COUNT + (state.customQuestions || []).length,
          builtin: BUILTIN_COUNT,
          custom: (state.customQuestions || []).length,
        });
      }

      if (parts[0] === "questions" && parts.length === 1 && method === "POST") {
        const body = await readJson(req);
        const title = String(body.title || "").trim();
        const prompt = String(body.prompt || "").trim();
        if (!title || !prompt) return sendJson(res, 400, { ok: false, error: "标题与题面都不能为空" });
        if (prompt.length > MAX_PROMPT_CHARS) {
          return sendJson(res, 400, { ok: false, error: `题面最长 ${MAX_PROMPT_CHARS} 字` });
        }
        const state = await load();
        if ((state.customQuestions || []).length >= MAX_CUSTOM_QUESTIONS) {
          return sendJson(res, 400, { ok: false, error: `自建题目最多 ${MAX_CUSTOM_QUESTIONS} 道` });
        }
        const question = sanitizeQuestion({
          id: `cq-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`,
          title,
          type: body.type,
          prompt,
          note: body.note,
          testCommand: body.testCommand,
        });
        if (!question) return sendJson(res, 400, { ok: false, error: "题目格式不合法" });
        state.customQuestions = [question, ...(state.customQuestions || [])];
        await save(state);
        return sendJson(res, 200, {
          ok: true,
          question,
          total: BUILTIN_COUNT + state.customQuestions.length,
          custom: state.customQuestions.length,
        });
      }

      if (parts[0] === "questions" && parts[1] && method === "DELETE") {
        const id = decodeURIComponent(parts[1]);
        const state = await load();
        const before = (state.customQuestions || []).length;
        state.customQuestions = (state.customQuestions || []).filter((q) => q.id !== id);
        if (state.customQuestions.length === before) {
          return sendJson(res, 404, { ok: false, error: "内置题目不能删除，或该题不存在" });
        }
        await save(state);
        return sendJson(res, 200, { ok: true, total: BUILTIN_COUNT + state.customQuestions.length, custom: state.customQuestions.length });
      }

      if (parts[0] === "run" && parts.length === 1 && method === "POST") {
        const state = await load();
        return await handleRun(req, res, state);
      }

      if (parts[0] === "run" && parts[1] === "abort" && method === "POST") {
        const body = await readJson(req);
        const runId = String(body.runId || "");
        const controller = activeRuns.get(runId);
        if (!controller) return sendJson(res, 404, { ok: false, error: "没有正在运行的场次" });
        controller.abort();
        return sendJson(res, 200, { ok: true, aborted: runId });
      }

      if (parts[0] === "runs" && parts.length === 1 && method === "GET") {
        const state = await load();
        return sendJson(res, 200, {
          ok: true,
          runs: (state.runs || []).map(summarizeRun),
        });
      }

      if (parts[0] === "runs" && parts[1] && parts[2] === "export" && method === "GET") {
        const state = await load();
        const run = (state.runs || []).find((r) => r.id === parts[1]);
        if (!run) return sendJson(res, 404, { ok: false, error: "存档不存在" });
        const format = String(query.get("format") || "md").toLowerCase();
        const { type, body } = exportRun(run, format);
        res.statusCode = 200;
        res.setHeader("content-type", type);
        res.setHeader(
          "content-disposition",
          `attachment; filename="model-arena-${run.id}.${format === "markdown" ? "md" : format}"`,
        );
        res.setHeader("cache-control", "no-store");
        return res.end(body);
      }

      if (parts[0] === "runs" && parts[1] && parts[2] === "scores" && method === "PATCH") {
        const state = await load();
        const run = (state.runs || []).find((r) => r.id === parts[1]);
        if (!run) return sendJson(res, 404, { ok: false, error: "存档不存在" });
        const body = await readJson(req);
        const target = run.entries.find((e) => e.key === body.key);
        if (!target) return sendJson(res, 404, { ok: false, error: "该场没有这个模型" });
        const manual = body.manual === null || body.manual === "" ? null : Number(body.manual);
        if (manual !== null && (!Number.isFinite(manual) || manual < 0 || manual > 10)) {
          return sendJson(res, 400, { ok: false, error: "人工分需在 0–10" });
        }
        target.score = { ...target.score, manual };
        const scored = scoreRun(run.entries, state.settings.weights);
        run.entries = scored.entries;
        run.weightsUsed = scored.weightsUsed;
        await save(state);
        return sendJson(res, 200, {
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
          archived: (state.runs || []).map(summarizeRun),
        });
      }

      if (parts[0] === "runs" && parts[1] && parts[2] === "ranking" && method === "PATCH") {
        const state = await load();
        const run = (state.runs || []).find((r) => r.id === parts[1]);
        if (!run) return sendJson(res, 404, { ok: false, error: "这场存档不存在" });
        const body = await readJson(req);
        const known = new Set((run.entries || []).map((e) => e.key));
        const incoming = Array.isArray(body.order) ? body.order.map(String).filter((key) => known.has(key)) : [];
        const seen = new Set();
        const order = [];
        for (const key of incoming) {
          if (seen.has(key)) continue;
          seen.add(key);
          order.push(key);
        }
        for (const entry of run.entries || []) {
          if (!seen.has(entry.key)) order.push(entry.key);
        }
        run.order = order;
        run.manualRankedAt = new Date().toISOString();
        await save(state);
        return sendJson(res, 200, {
          ok: true,
          order,
          entries: rankEntries(run).map((e) => ({ ...publicEntry(e), manualRank: e.manualRank })),
          summary: summarizeRun(run),
          archived: (state.runs || []).map(summarizeRun),
          leaderboard: buildLeaderboard(state.runs || []),
        });
      }

      if (parts[0] === "runs" && parts[1] && parts[2] === "review" && method === "POST") {
        const state = await load();
        const run = (state.runs || []).find((r) => r.id === parts[1]);
        if (!run) return sendJson(res, 404, { ok: false, error: "存档不存在" });
        if (!run.judge) return sendJson(res, 400, { ok: false, error: "这场没有评委，直接手动排名即可" });
        if (run.judge.status === "pending" || run.judge.status === "running") {
          return sendJson(res, 409, { ok: false, error: "评委还在评阅，完成后再提交人评" });
        }
        const body = await readJson(req);
        const known = new Set((run.entries || []).map((e) => e.key));
        const incoming = Array.isArray(body.order)
          ? body.order.map(String).filter((key) => known.has(key))
          : [];
        const seen = new Set();
        const order = [];
        for (const key of incoming) {
          if (seen.has(key)) continue;
          seen.add(key);
          order.push(key);
        }
        for (const key of orderOf(run)) {
          if (seen.has(key)) continue;
          seen.add(key);
          order.push(key);
        }
        run.order = order;
        run.manualRankedAt = new Date().toISOString();
        run.humanReviewedAt = run.humanReviewedAt || new Date().toISOString();
        if (run.judge && run.judge.sealed !== false) {
          run.judge.sealed = false;
          run.judge.revealedAt = new Date().toISOString();
        }
        await save(state);
        return sendJson(res, 200, {
          ok: true,
          run: publicRun(run),
          judge: publicJudge(run.judge, { reveal: true }),
          comparison: judgeComparison(run),
          order,
          entries: rankEntries(run).map((e) => ({ ...publicEntry(e), manualRank: e.manualRank })),
          summary: summarizeRun(run),
          archived: (state.runs || []).map(summarizeRun),
          leaderboard: buildLeaderboard(state.runs || []),
        });
      }

      if (parts[0] === "runs" && parts[1] && method === "GET") {
        const state = await load();
        const run = (state.runs || []).find((r) => r.id === parts[1]);
        if (!run) return sendJson(res, 404, { ok: false, error: "存档不存在" });
        return sendJson(res, 200, { ok: true, run: publicRun(run) });
      }

      if (parts[0] === "runs" && parts[1] && method === "DELETE") {
        const state = await load();
        const before = state.runs.length;
        state.runs = (state.runs || []).filter((r) => r.id !== parts[1]);
        if (state.runs.length === before) return sendJson(res, 404, { ok: false, error: "存档不存在" });
        await save(state);
        return sendJson(res, 200, {
          ok: true,
          archived: state.runs.map(summarizeRun),
          leaderboard: buildLeaderboard(state.runs),
        });
      }

      return sendJson(res, 404, { ok: false, error: `未知接口 ${method} ${pathname}` });
    } catch (error) {
      log.warn?.(`[dsh-model-arena] ${method} ${pathname} 失败：${String(error?.message || error)}`);
      if (!res.headersSent) {
        return sendJson(res, 500, { ok: false, error: String(error?.message || error) });
      }
      try {
        res.end();
      } catch {
        /* ignore */
      }
    }
  };

  let dispose;
  const route = { kind: "prefix", path: ROUTE, handler };
  try {
    // 3.x 的路由默认 required，桌面端 IPC 请求不一定携带 Peer；
    // 走 anonymous 让请求到达本插件，再由 isLocalRequest + allowRemote 做本机校验。
    dispose = webServer.register({ ...route, auth: "anonymous" });
  } catch (error) {
    // 0.2 不认识 auth 字段时退回最小路由声明；真实错误仍按失败处理。
    try {
      dispose = webServer.register(route);
    } catch (fallbackError) {
      log.warn?.(
        `[dsh-model-arena] 挂载 ${ROUTE} 失败：${String(fallbackError?.message || fallbackError || error?.message || error)}`,
      );
      return;
    }
  }

  ctx.effect(() => {
    for (const controller of activeRuns.values()) {
      try {
        controller.abort();
      } catch {
        /* ignore */
      }
    }
    activeRuns.clear();
    return dispose;
  });
}

/** 供测试与客户端预览共用的默认设置。 */
export const defaults = DEFAULT_SETTINGS;
export const internals = {
  chatEndpoint,
  exportRun,
  pathOf,
  scoreRun,
  findModel,
  buildCatalog,
  isLocalRequest,
};