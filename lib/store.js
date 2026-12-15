/**
 * dsh-model-arena — 持久化层。
 *
 * 单个 JSON 文件（默认 $DSH_HOME/model-arena/arena.json）：
 *   { version, settings, customModels, overrides, customQuestions, runs[] }
 * 写入走 "临时文件 + rename"，进程被杀不会留下半个 JSON；读坏文件先备份再重建，
 * 绝不静默丢档。
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile, copyFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import { normalizePrice, normalizeWeights } from "./core.js";

export const STATE_VERSION = 1;
export const MAX_RUNS = 200;
export const MAX_CUSTOM_QUESTIONS = 500;
export const MAX_PROMPT_CHARS = 50_000;
export const MAX_TEST_COMMAND = 2_000;

export function dshHome() {
  const fromEnv = process.env.DSH_HOME;
  if (fromEnv && String(fromEnv).trim()) return String(fromEnv).trim();
  return join(homedir(), ".dsh");
}

export function arenaDir(custom) {
  if (custom && String(custom).trim()) return String(custom).trim();
  return join(dshHome(), "model-arena");
}

export function stateFile(dir) {
  return join(dir, "arena.json");
}

export const DEFAULT_SETTINGS = Object.freeze({
  maxTokens: 2048,
  temperature: 0.7,
  concurrency: 4,
  timeoutMs: 180_000,
  currency: "CNY",
  weights: { manual: 0, speed: 0.45, cost: 0.35, completeness: 0.2 },
  defaultAnonymous: true,
  showReference: true,
});

export function defaultState() {
  return {
    version: STATE_VERSION,
    createdAt: new Date().toISOString(),
    settings: { ...DEFAULT_SETTINGS, weights: { ...DEFAULT_SETTINGS.weights } },
    customModels: [],
    overrides: {},
    customQuestions: [],
    runs: [],
  };
}

const clampNum = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

export function sanitizeSettings(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    maxTokens: Math.round(clampNum(s.maxTokens, 16, 200_000, DEFAULT_SETTINGS.maxTokens)),
    temperature: clampNum(s.temperature, 0, 2, DEFAULT_SETTINGS.temperature),
    concurrency: Math.round(clampNum(s.concurrency, 1, 12, DEFAULT_SETTINGS.concurrency)),
    timeoutMs: Math.round(clampNum(s.timeoutMs, 5_000, 1_800_000, DEFAULT_SETTINGS.timeoutMs)),
    currency: typeof s.currency === "string" && s.currency.trim() ? s.currency.trim() : "CNY",
    weights: normalizeWeights(s.weights),
    defaultAnonymous: s.defaultAnonymous !== false,
    showReference: s.showReference !== false,
  };
}

export function sanitizeCustomModel(raw) {
  if (!raw || typeof raw !== "object") return null;
  const baseUrl = String(raw.baseUrl || "").trim();
  const model = String(raw.model || "").trim();
  if (!baseUrl || !model) return null;
  const id = String(raw.id || "").trim() || `c_${hash(`${baseUrl}|${model}|${Date.now()}`).slice(0, 8)}`;
  return {
    id,
    label: String(raw.label || "").trim() || model,
    provider: String(raw.provider || "").trim() || "custom",
    baseUrl,
    model,
    apiKey: typeof raw.apiKey === "string" ? raw.apiKey : "",
    price: normalizePrice(raw.price),
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export function sanitizeQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title || "").trim().slice(0, 120);
  const prompt = String(raw.prompt || "").trim().slice(0, MAX_PROMPT_CHARS);
  if (!title || !prompt) return null;
  const type = String(raw.type || "").trim().slice(0, 40) || "自定义";
  const id = /^cq-[a-z0-9-]+$/.test(String(raw.id || "")) ? raw.id : "";
  if (!id) return null;
  return {
    id,
    title,
    type,
    prompt,
    note: String(raw.note || "").trim().slice(0, 500),
    testCommand: String(raw.testCommand || "").trim().slice(0, MAX_TEST_COMMAND),
    source: "custom",
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export function sanitizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== "object") return base;
  const state = {
    version: STATE_VERSION,
    createdAt: raw.createdAt || base.createdAt,
    settings: sanitizeSettings(raw.settings),
    customModels: Array.isArray(raw.customModels)
      ? raw.customModels.map(sanitizeCustomModel).filter(Boolean)
      : [],
    overrides: {},
    customQuestions: Array.isArray(raw.customQuestions)
      ? raw.customQuestions.map(sanitizeQuestion).filter(Boolean).slice(0, MAX_CUSTOM_QUESTIONS)
      : [],
    runs: Array.isArray(raw.runs) ? raw.runs.filter((r) => r && r.id && Array.isArray(r.entries)) : [],
  };
  for (const [key, value] of Object.entries(raw.overrides || {})) {
    if (!value || typeof value !== "object") continue;
    state.overrides[key] = {
      enabled: value.enabled !== false,
      price: normalizePrice(value.price),
      label: typeof value.label === "string" && value.label.trim() ? value.label.trim() : undefined,
    };
  }
  if (state.runs.length > MAX_RUNS) {
    state.runs = [...state.runs]
      .sort((a, b) => String(b.startedAt || "").localeCompare(String(a.startedAt || "")))
      .slice(0, MAX_RUNS);
  }
  return state;
}

export function hash(text) {
  return createHash("sha256").update(String(text)).digest("hex");
}

/** 每个目录一条写串行链，避免并发 PATCH 把文件写坏。 */
const writeChains = new Map();

export async function loadState(dir, log = console) {
  const file = stateFile(dir);
  if (!existsSync(file)) return defaultState();
  try {
    const raw = JSON.parse(await readFile(file, "utf8"));
    return sanitizeState(raw);
  } catch (error) {
    try {
      const backup = `${file}.corrupt-${Date.now()}.bak`;
      await copyFile(file, backup);
      log?.warn?.(`[dsh-model-arena] 状态文件损坏，已备份到 ${backup}：${String(error?.message || error)}`);
    } catch {
      /* 备份失败也不能挡住启动 */
    }
    return defaultState();
  }
}

export async function saveState(dir, state, log = console) {
  const prev = writeChains.get(dir) || Promise.resolve();
  const task = prev.catch(() => {}).then(async () => {
    await mkdir(dir, { recursive: true });
    const file = stateFile(dir);
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    const payload = JSON.stringify(sanitizeState(state), null, 2);
    await writeFile(tmp, payload, "utf8");
    await rename(tmp, file);
    return file;
  });
  writeChains.set(dir, task);
  task.catch((error) => log?.warn?.(`[dsh-model-arena] 保存失败：${String(error?.message || error)}`));
  return task;
}

export function maskKey(apiKey) {
  const key = String(apiKey || "");
  if (!key) return "";
  if (key.length <= 6) return "*".repeat(key.length);
  return `${key.slice(0, 3)}…${key.slice(-3)}`;
}