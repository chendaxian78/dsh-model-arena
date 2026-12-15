/**
 * dsh-model-arena — 模型接入层。
 *
 * 两条通道，同一套流式回调：
 *   1. `dsh`  —— 复用 DSH 已配好的 provider 凭证，走 ctx.llm.stream()；
 *   2. `custom` —— 用户随时添加的 OpenAI 兼容端点（baseUrl + key + model id），
 *      不依赖 DSH 的 provider 配置，因此"随时加模型"不需要重启 DSH。
 *
 * 两边都只用提供方返回的 usage 作为计费锚点；拿不到时估算并标记 estimated。
 */

import { estimateTokens, normalizePrice, normalizeUsage, round } from "./core.js";

export function getLlm(ctx) {
  try {
    return ctx.get?.("llm") ?? ctx.llm ?? null;
  } catch {
    return null;
  }
}

export function modelKey(source, provider, model) {
  return source === "custom" ? `custom:${provider}:${model}` : `dsh:${provider}:${model}`;
}

const labelOfModel = (m, fallback) =>
  String(m?.name || m?.label || m?.displayName || m?.title || m?.id || fallback || "").trim();

/**
 * 合并 DSH 目录与自定义模型，套用用户覆盖（启停 / 单价 / 显示名）。
 * DSH 侧任何 provider 报错都只跳过它，不让整张目录塌掉。
 */
export async function buildCatalog(ctx, state, log = console) {
  const models = [];
  const llm = getLlm(ctx);
  const seen = new Set();

  if (llm && typeof llm.listProviders === "function") {
    let providers = [];
    try {
      providers = (await llm.listProviders()) || [];
    } catch (error) {
      log?.warn?.(`[dsh-model-arena] listProviders 失败：${String(error?.message || error)}`);
      providers = [];
    }
    for (const provider of providers) {
      const providerId = String(provider?.id || "").trim();
      if (!providerId) continue;
      let list = [];
      try {
        list = (await llm.listModels(providerId)) || [];
      } catch (error) {
        log?.warn?.(`[dsh-model-arena] ${providerId} 模型列表失败：${String(error?.message || error)}`);
        continue;
      }
      for (const m of list) {
        const modelId = String(m?.id || "").trim();
        if (!modelId) continue;
        const key = modelKey("dsh", providerId, modelId);
        if (seen.has(key)) continue;
        seen.add(key);
        models.push({
          key,
          source: "dsh",
          provider: providerId,
          providerLabel: String(provider?.name || providerId),
          model: modelId,
          label: labelOfModel(m, modelId),
          contextWindow: Number(m?.contextWindow || m?.contextLength || 0) || null,
          available: true,
        });
      }
    }
  }

  for (const custom of state?.customModels || []) {
    const key = modelKey("custom", custom.id, custom.model);
    if (seen.has(key)) continue;
    seen.add(key);
    models.push({
      key,
      source: "custom",
      provider: custom.id,
      providerLabel: custom.provider || "自定义",
      model: custom.model,
      label: custom.label || custom.model,
      contextWindow: null,
      available: true,
      endpoint: custom.baseUrl,
      hasKey: Boolean(custom.apiKey),
      keyHint: custom.apiKey ? `…${String(custom.apiKey).slice(-4)}` : "",
    });
  }

  const overrides = state?.overrides || {};
  const customById = new Map((state?.customModels || []).map((c) => [c.id, c]));

  return models
    .map((m) => {
      const customModel = m.source === "custom" ? customById.get(m.provider) : null;
      const override = overrides[m.key] || null;
      const basePrice = customModel?.price ?? null;
      const price = override && "price" in override ? override.price : basePrice;
      const enabled = override ? override.enabled !== false : m.source === "custom" ? customModel?.enabled !== false : true;
      return {
        ...m,
        label: override?.label || m.label,
        price: normalizePrice(price),
        priced: normalizePrice(price) !== null,
        enabled,
        customId: customModel?.id,
        baseUrl: customModel?.baseUrl,
        apiKey: customModel?.apiKey,
      };
    })
    .sort((a, b) => {
      if (a.source !== b.source) return a.source === "dsh" ? -1 : 1;
      if (a.providerLabel !== b.providerLabel) return a.providerLabel.localeCompare(b.providerLabel);
      return a.label.localeCompare(b.label);
    });
}

export function findModel(catalog, key) {
  return (catalog || []).find((m) => m.key === key) || null;
}

/* ------------------------------------------------------------------ */
/* 通道 1：DSH llm                                                      */
/* ------------------------------------------------------------------ */

async function runDshModel(model, request, { signal, onDelta }) {
  const llm = request.llm;
  if (!llm || typeof llm.stream !== "function") {
    throw new Error("当前 DSH 没有可用的模型服务（llm），请改用自定义端点");
  }
  let usage = null;
  let finish = null;
  let text = "";
  let reasoning = "";

  const stream = llm.stream({
    provider: model.provider,
    model: model.model,
    system: request.system || undefined,
    messages: [
      {
        role: "user",
        content: [{ type: "text", text: request.question }],
      },
    ],
    maxTokens: request.maxTokens,
    temperature: request.temperature,
    reasoningEffort: request.reasoningEffort || effortOf(request.thinking),
    signal,
  });

  for await (const chunk of stream) {
    if (!chunk || typeof chunk !== "object") continue;
    if (chunk.type === "text-delta" && chunk.text) {
      text += chunk.text;
      onDelta?.(chunk.text, "text");
    } else if (chunk.type === "reasoning-delta" && chunk.text) {
      reasoning += chunk.text;
      onDelta?.(chunk.text, "reasoning");
    } else if (chunk.type === "usage" && chunk.usage) {
      usage = normalizeUsage(chunk.usage);
    } else if (chunk.type === "finish") {
      finish = chunk.reason || null;
    }
  }

  if (finish && (finish.kind === "error" || finish.kind === "aborted")) {
    const message =
      finish.failure?.message || finish.failure?.code || (finish.kind === "aborted" ? "请求已中止" : "模型调用失败");
    const error = new Error(String(message));
    error.kind = finish.kind;
    throw error;
  }

  return { text, reasoning, usage, finishKind: finish?.kind || "stop" };
}

/* ------------------------------------------------------------------ */
/* 思考强度                                                             */
/* ------------------------------------------------------------------ */

export const THINKING_LEVELS = ["auto", "off", "low", "medium", "high"];

/** 统一档位 → 各家 reasoning 参数：DSH 走 reasoningEffort，自定义端点按模型名挑方言。 */
export function thinkingPayload(modelName, level) {
  const name = String(modelName || "").toLowerCase();
  if (!level || level === "auto") return {};
  const budget = { off: 0, low: 1024, medium: 4096, high: 16384 }[level] ?? 0;

  // 固定思考的推理模型：开了也关不掉，别塞参数惹 400
  if (/deepseek-(reasoner|r1)|(^|[\/\-])r1([-\/]|$)|reasoning|thinking/.test(name) && !/qwen|glm|kimi/.test(name)) {
    return {};
  }
  if (/claude|anthropic/.test(name)) {
    return level === "off" ? {} : { thinking: { type: "enabled", budget_tokens: budget } };
  }
  if (/qwen|qwq|glm|kimi|moonshot|minimax/.test(name)) {
    return level === "off" ? { enable_thinking: false } : { enable_thinking: true, thinking_budget: budget };
  }
  return { reasoning_effort: level === "off" ? "minimal" : level };
}

export function effortOf(level) {
  if (!level || level === "auto") return undefined;
  return level === "off" ? "minimal" : level;
}

/* ------------------------------------------------------------------ */
/* 通道 2：OpenAI 兼容端点                                              */
/* ------------------------------------------------------------------ */

export function chatEndpoint(baseUrl) {
  let url = String(baseUrl || "").trim();
  if (!url) throw new Error("缺少 baseUrl");
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = url.replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(url)) return url;
  if (/\/v\d+$/i.test(url)) return `${url}/chat/completions`;
  return `${url}/v1/chat/completions`;
}

function mapOpenAiUsage(raw) {
  if (!raw) return null;
  const prompt = Number(raw.prompt_tokens || 0);
  const cached = Number(raw.prompt_tokens_details?.cached_tokens || raw.cached_tokens || 0);
  const completion = Number(raw.completion_tokens || 0);
  const reasoning = Number(raw.completion_tokens_details?.reasoning_tokens || 0);
  return normalizeUsage({
    inputTokens: Math.max(0, prompt - cached),
    cacheReadTokens: cached,
    outputTokens: completion,
    reasoningTokens: reasoning,
    totalTokens: Number(raw.total_tokens || 0) || undefined,
  });
}

async function runCustomModel(model, request, { signal, onDelta }) {
  const endpoint = chatEndpoint(model.baseUrl);
  const headers = { "content-type": "application/json", accept: "text/event-stream" };
  if (model.apiKey) headers.authorization = `Bearer ${model.apiKey}`;

  const messages = [];
  if (request.system) messages.push({ role: "system", content: request.system });
  messages.push({ role: "user", content: request.question });

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      model: model.model,
      messages,
      temperature: request.temperature,
      max_tokens: request.maxTokens,
      stream: true,
      stream_options: { include_usage: true },
      ...thinkingPayload(model.model, request.thinking),
    }),
  });

  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).slice(0, 600);
    } catch {
      /* ignore */
    }
    throw new Error(`HTTP ${response.status} ${response.statusText}${detail ? ` · ${detail}` : ""}`);
  }

  const contentType = String(response.headers.get("content-type") || "").toLowerCase();
  let text = "";
  let reasoning = "";
  let usage = null;
  let finishKind = "stop";

  if (contentType.includes("application/json")) {
    const data = await response.json();
    const choice = data?.choices?.[0];
    text = String(choice?.message?.content || "");
    reasoning = String(choice?.message?.reasoning_content || choice?.message?.reasoning || "");
    usage = mapOpenAiUsage(data?.usage);
    if (text) onDelta?.(text, "text");
    if (choice?.finish_reason === "length") finishKind = "max-tokens";
    return { text, reasoning, usage, finishKind };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleEvent = (payload) => {
    if (!payload || payload === "[DONE]") return true;
    let data;
    try {
      data = JSON.parse(payload);
    } catch {
      return false;
    }
    if (data?.error) {
      throw new Error(String(data.error.message || data.error.code || "提供方返回错误"));
    }
    if (data?.usage) usage = mapOpenAiUsage(data.usage);
    const choice = data?.choices?.[0];
    if (choice) {
      const delta = choice.delta || choice.message || {};
      const piece = typeof delta.content === "string" ? delta.content : "";
      const think = typeof delta.reasoning_content === "string" ? delta.reasoning_content : typeof delta.reasoning === "string" ? delta.reasoning : "";
      if (think) {
        reasoning += think;
        onDelta?.(think, "reasoning");
      }
      if (piece) {
        text += piece;
        onDelta?.(piece, "text");
      }
      if (choice.finish_reason === "length") finishKind = "max-tokens";
    }
    return payload === "[DONE]";
  };

  let done = false;
  while (!done) {
    const { value, done: eof } = await reader.read();
    if (eof) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() || "";
    for (const part of parts) {
      const lines = part.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue;
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        try {
          if (handleEvent(payload)) {
            done = true;
            break;
          }
        } catch (error) {
          try {
            await reader.cancel();
          } catch {
            /* ignore */
          }
          throw error;
        }
      }
      if (done) break;
    }
  }

  return { text, reasoning, usage, finishKind };
}

/* ------------------------------------------------------------------ */
/* 统一执行                                                             */
/* ------------------------------------------------------------------ */

/**
 * 跑一次模型调用，附带计时与计量。
 * @returns {Promise<{status,text,reasoning,usage,usageSource,cost,latencyMs,durationMs,throughput,error}>}
 */
export async function runOne(model, request) {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (request.signal) {
    if (request.signal.aborted) controller.abort();
    else request.signal.addEventListener("abort", onAbort, { once: true });
  }

  const startedAt = Date.now();
  let firstTokenAt = 0;
  let usageReported = false;

  const wrappedDelta = (text, kind) => {
    if (!firstTokenAt && text) firstTokenAt = Date.now();
    request.onDelta?.(text, kind);
  };

  const timer = setTimeout(() => controller.abort(), request.timeoutMs || 180_000);

  try {
    const result =
      model.source === "custom"
        ? await runCustomModel(model, request, { signal: controller.signal, onDelta: wrappedDelta })
        : await runDshModel(model, { ...request, llm: request.llm }, { signal: controller.signal, onDelta: wrappedDelta });

    const endedAt = Date.now();
    usageReported = Boolean(result.usage);
    const usage =
      result.usage ||
      normalizeUsage({
        inputTokens: estimateTokens(`${request.system || ""}\n${request.question}`),
        outputTokens: estimateTokens(result.text),
      });
    const latencyMs = firstTokenAt ? firstTokenAt - startedAt : endedAt - startedAt;
    const durationMs = endedAt - startedAt;
    const generationMs = Math.max(1, durationMs - latencyMs);
    const throughput = usage.outputTokens ? round(usage.outputTokens / (generationMs / 1000), 1) : 0;

    return {
      status: "ok",
      text: result.text,
      reasoning: result.reasoning,
      usage,
      usageSource: usageReported ? "provider" : "estimated",
      latencyMs,
      durationMs,
      throughput,
      finishKind: result.finishKind,
      error: null,
    };
  } catch (error) {
    const endedAt = Date.now();
    const aborted = controller.signal.aborted;
    const message = aborted
      ? request.timeoutMs && endedAt - startedAt >= request.timeoutMs
        ? `超时（${Math.round((request.timeoutMs || 0) / 1000)}s）已中止`
        : "已中止"
      : String(error?.message || error || "模型调用失败");
    return {
      status: aborted ? "aborted" : "error",
      text: "",
      reasoning: "",
      usage: normalizeUsage({}),
      usageSource: "none",
      latencyMs: firstTokenAt ? firstTokenAt - startedAt : null,
      durationMs: endedAt - startedAt,
      throughput: 0,
      error: message,
    };
  } finally {
    clearTimeout(timer);
    if (request.signal) request.signal.removeEventListener?.("abort", onAbort);
  }
}