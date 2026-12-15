/**
 * 模拟 DSH 宿主：一个最小的 ctx（webServer / llm / effect / logger），
 * 一个会流式吐字的假 llm，以及一个假的 OpenAI 兼容端点。
 * 目的：在不安装 DSH 的前提下，把插件宿主端的行为钉死。
 */

import { createServer } from "node:http";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PROVIDERS = [
  { id: "deepseek", name: "DeepSeek" },
  { id: "local", name: "本地 Ollama" },
];

const MODELS = {
  deepseek: [
    { id: "deepseek-chat", name: "DeepSeek Chat", contextWindow: 128000 },
    { id: "deepseek-reasoner", name: "DeepSeek Reasoner", contextWindow: 128000 },
  ],
  local: [{ id: "qwen2.5:7b", name: "Qwen2.5 7B", contextWindow: 32000 }],
};

function createFakeLlm(log = console) {
  return {
    async listProviders() {
      return PROVIDERS;
    },
    async listModels(provider) {
      if (provider === "broken") throw new Error("provider 挂了");
      return MODELS[provider] || [];
    },
    stream(options) {
      const { provider, model, signal } = options || {};
      return {
        async *[Symbol.asyncIterator]() {
          const push = async (text) => {
            if (signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
            await sleep(provider === "local" ? 20 : 35);
          };
          const judge = String(options?.system || "").includes("独立评委");
          if (judge) {
            const prompt = String(options?.messages?.[0]?.content?.[0]?.text || "");
            const slots = [...prompt.matchAll(/^### ([A-Z]+)$/gm)].map((m) => m[1]);
            const scores = slots.map((slot, index) => ({
              slot,
              dimensions: {
                correctness: 90 - index * 4,
                completeness: 86 - index * 3,
                usability: 88 - index * 5,
                clarity: 80 + index,
              },
              strengths: `答卷 ${slot} 覆盖了主要要求。`,
              risks: index === slots.length - 1 ? "细节和边界条件还可以更完整。" : "没有发现致命错误。",
              comment: `第 ${index + 1} 份匿名答卷，结论清楚，证据充分。`,
            }));
            const weight = { correctness: 35, completeness: 25, usability: 25, clarity: 15 };
            const total = (s) => Object.entries(s.dimensions).reduce((sum, [k, v]) => sum + v * weight[k], 0) / 100;
            const ranking = [...scores].sort((a, b) => total(b) - total(a)).map((s) => s.slot);
            const payload = JSON.stringify({
              summary: "四份答卷都能给结论；前两份证据更完整，后两份在边界条件上偏弱。",
              confidence: "medium",
              scores,
              ranking,
            });
            yield { type: "block-start", index: 0, blockType: "text" };
            for (const piece of payload.match(/[\s\S]{1,160}/g) || []) {
              await push(piece);
              yield { type: "text-delta", index: 0, text: piece };
            }
            yield { type: "block-end", index: 0, block: { type: "text", text: payload } };
            yield {
              type: "usage",
              usage: { inputTokens: 900, outputTokens: 360, cacheReadTokens: 0, totalTokens: 1260 },
            };
            yield { type: "finish", reason: { kind: "stop" } };
            return;
          }
          const text =
            provider === "deepseek" && model === "deepseek-reasoner"
              ? "先算一遍：3 个模型并行，取最长耗时作为本场墙钟。\n结论见下。"
              : `【${provider}/${model}】这是模拟答卷：先给结论，再列三点依据，最后一句风险提示。`;
          yield { type: "block-start", index: 0, blockType: "text" };

          if (model === "deepseek-reasoner") {
            for (const piece of ["思", "考", "中", "…"]) {
              await push(piece);
              yield { type: "reasoning-delta", index: 1, text: piece };
            }
          }

          if (model === "qwen2.5:7b") {
            await push("半");
            yield { type: "text-delta", index: 0, text: "半" };
            throw new Error("connect ECONNREFUSED 127.0.0.1:11434");
          }

          for (const piece of text.match(/.{1,6}/gu) || []) {
            await push(piece);
            yield { type: "text-delta", index: 0, text: piece };
          }
          yield { type: "block-end", index: 0, block: { type: "text", text } };
          yield {
            type: "usage",
            usage:
              model === "deepseek-reasoner"
                ? { inputTokens: 150, outputTokens: 420, cacheReadTokens: 0, totalTokens: 570 }
                : { inputTokens: 120, outputTokens: 260, cacheReadTokens: 40, totalTokens: 420 },
          };
          yield { type: "finish", reason: { kind: "stop" } };
          log?.debug?.(`fake llm done ${provider}/${model}`);
        },
      };
    },
  };
}

export async function startFakeOpenAi({ port = 0, fail = false } = {}) {
  const bodies = [];
  const server = createServer(async (req, res) => {
    if (fail) {
      res.statusCode = 429;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: { message: "rate limited by fake provider" } }));
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    let parsed = {};
    try {
      parsed = JSON.parse(body || "{}");
    } catch {
      /* ignore */
    }
    bodies.push(parsed);
    res.statusCode = 200;
    res.setHeader("content-type", "text/event-stream; charset=utf-8");
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
    const pieces = ["【自定义端点】", "收到题目：", String(parsed.model || "unknown"), "；", "这是流式作答。"];
    for (const piece of pieces) {
      send({ choices: [{ delta: { content: piece }, index: 0 }] });
      await sleep(15);
    }
    send({
      choices: [{ delta: {}, index: 0, finish_reason: "stop" }],
      usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150, prompt_tokens_details: { cached_tokens: 20 } },
    });
    res.write("data: [DONE]\n\n");
    res.end();
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address();
  return {
    url: `http://127.0.0.1:${address.port}`,
    bodies,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export async function bootMockDsh({ storageDir, log = console } = {}) {
  const routes = [];
  const llm = createFakeLlm(log);
  const disposers = [];

  const ctx = {
    logger: log,
    get(name) {
      return name === "llm" ? llm : undefined;
    },
    get llm() {
      return llm;
    },
    webServer: {
      register(entry) {
        routes.push(entry);
        const dispose = () => {
          const index = routes.indexOf(entry);
          if (index >= 0) routes.splice(index, 1);
        };
        disposers.push(dispose);
        return dispose;
      },
    },
    effect(fn) {
      const dispose = fn();
      if (typeof dispose === "function") disposers.push(dispose);
      return dispose;
    },
  };

  const server = createServer((req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const match = routes.find((r) => r.kind === "prefix" && url.pathname.startsWith(r.path));
    if (!match) {
      res.statusCode = 404;
      res.end("not found");
      return;
    }
    Promise.resolve(match.handler(req, res)).catch((error) => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end(String(error));
      }
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    ctx,
    routes,
    storageDir,
    close: async () => {
      for (const dispose of disposers) {
        try {
          dispose();
        } catch {
          /* ignore */
        }
      }
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export async function readSse(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const events = [];
  let done = false;
  while (!done) {
    const { value, done: eof } = await reader.read();
    if (eof) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\n\n/);
    buffer = parts.pop() || "";
    for (const part of parts) {
      let event = "message";
      const dataLines = [];
      for (const line of part.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length) {
        const raw = dataLines.join("\n");
        try {
          events.push({ event, data: JSON.parse(raw) });
        } catch {
          events.push({ event, data: raw });
        }
      }
    }
  }
  return events;
}