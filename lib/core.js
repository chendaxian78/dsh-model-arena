/**
 * dsh-model-arena — 纯逻辑层：Token 估算、计费、客观指标归一、综合排名、跨场榜单。
 *
 * 这一层不碰 I/O、不依赖 DSH 上下文，便于单独测试与被客户端复用（预览页也用它）。
 */

export const CURRENCY = "CNY";

/** 中日韩字符 + 全角标点：按字计 token，比英文更省。 */
const CJK_CHARS = /[\u2E80-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/g;

/**
 * 拿不到提供方 usage 时的兜底估算（明确标记为 estimated）。
 * 中文约 1.2 字/token，其余约 3.8 字符/token，这是保守中位值，不是计费依据。
 */
export function estimateTokens(text) {
  const s = typeof text === "string" ? text : "";
  if (!s) return 0;
  const cjk = (s.match(CJK_CHARS) || []).length;
  const rest = Math.max(0, s.length - cjk);
  return Math.max(1, Math.round(cjk / 1.2 + rest / 3.8));
}

/** 把任意来源的 usage 收敛成互不重叠的四个计数。 */
export function normalizeUsage(usage) {
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0);
  const input = n(usage?.inputTokens);
  const output = n(usage?.outputTokens);
  const cacheRead = n(usage?.cacheReadTokens);
  const cacheWrite = n(usage?.cacheWriteTokens);
  return {
    inputTokens: input,
    outputTokens: output,
    cacheReadTokens: cacheRead,
    cacheWriteTokens: cacheWrite,
    totalTokens: n(usage?.totalTokens) || input + output + cacheRead + cacheWrite,
  };
}

/** 单价：元 / 百万 token。未填（null/undefined/负数）即视为未定价。 */
export function normalizePrice(price) {
  if (!price || typeof price !== "object") return null;
  const pick = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const num = Number(v);
    return Number.isFinite(num) && num >= 0 ? num : null;
  };
  const inPrice = pick(price.in);
  const outPrice = pick(price.out);
  if (inPrice === null && outPrice === null) return null;
  return {
    in: inPrice ?? 0,
    out: outPrice ?? 0,
    cacheRead: pick(price.cacheRead),
    cacheWrite: pick(price.cacheWrite),
    currency: price.currency || CURRENCY,
  };
}

export function isPriced(price) {
  return normalizePrice(price) !== null;
}

/**
 * 单次调用成本。缓存读/写未单独定价时按输入价计（不臆造折扣）。
 * 未定价返回 null —— 调用方据此把该模型排除出成本评分，而不是假装成本为 0。
 */
export function costOf(usage, price) {
  const p = normalizePrice(price);
  if (!p) return null;
  const u = normalizeUsage(usage);
  const cacheRead = p.cacheRead ?? p.in;
  const cacheWrite = p.cacheWrite ?? p.in;
  const total =
    u.inputTokens * p.in +
    u.cacheReadTokens * cacheRead +
    u.cacheWriteTokens * cacheWrite +
    u.outputTokens * p.out;
  return round(total / 1e6, 6);
}

export function round(value, digits = 2) {
  if (!Number.isFinite(Number(value))) return 0;
  const f = 10 ** digits;
  return Math.round(Number(value) * f) / f;
}

/** 权重收敛到 0..1，不归一（归一在每条成绩里按可用指标做）。 */
export function normalizeWeights(weights) {
  const w = weights || {};
  const pick = (v, d) => {
    const num = Number(v);
    if (!Number.isFinite(num) || num < 0) return d;
    return Math.min(1, num);
  };
  return {
    manual: pick(w.manual, 0),
    speed: pick(w.speed, 0.45),
    cost: pick(w.cost, 0.35),
    completeness: pick(w.completeness ?? w.stability, 0.2),
  };
}

/** min-max 归一；null 值保留 null（该模型该项不参与评分）。 */
function minMax(list, higherIsBetter) {
  const values = list.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (!values.length) return () => null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  return (value) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    if (max === min) return 100;
    const t = (value - min) / (max - min);
    return round((higherIsBetter ? t : 1 - t) * 100, 1);
  };
}

export function throughputOf(entry) {
  const out = Number(entry?.usage?.outputTokens) || 0;
  const duration = Number(entry?.durationMs) || 0;
  const latency = Number(entry?.latencyMs) || 0;
  const generation = Math.max(1, duration - (latency > 0 ? latency : duration * 0.3));
  if (!out || !duration) return 0;
  return round(out / (generation / 1000), 1);
}

/**
 * 一场考试的打分与排名。
 *
 * - manual（人工 0-10）×10 → 0-100：只要本场有人打过分，就整场启用；没打分的按 5 分中性计，
 *   避免「没评就先赢」；
 * - speed = TTFT 分（越快越高）与吐字速度分的均值；
 * - cost = 同场成本 min-max 反向（未定价模型不参与）；
 * - completeness = 正常收尾 100 / 触顶截断 60；
 * 每条成绩按自身可用指标重新归一权重，所以缺项不会把总分拉低。
 */
export function scoreRun(entries, weights) {
  const ws = normalizeWeights(weights);
  const list = (entries || []).map((e) => ({
    ...e,
    usage: normalizeUsage(e.usage),
    score: { ...(e.score || {}) },
  }));
  const ok = list.filter((e) => e.status === "ok");
  const failed = list.filter((e) => e.status !== "ok");

  for (const e of list) {
    e.throughput = e.throughput || throughputOf(e);
  }

  if (!ok.length) {
    for (const e of list) {
      e.score = { ...e.score, manual: e.score?.manual ?? null, auto: null, composite: null, rank: null };
    }
    return { entries: list, ranking: [], weightsUsed: {} };
  }

  const hasManual = ok.some((e) => typeof e.score?.manual === "number");
  const hasCost = ok.some((e) => typeof e.cost === "number");
  const ttftScore = minMax(ok.map((e) => e.latencyMs ?? e.durationMs), false);
  const tputScore = minMax(ok.map((e) => e.throughput), true);
  const costScore = minMax(ok.map((e) => (typeof e.cost === "number" ? e.cost : null)), false);

  for (const e of ok) {
    const rawManual = typeof e.score?.manual === "number" ? e.score.manual : null;
    const manual = rawManual !== null ? rawManual : hasManual ? 5 : null;
    const speedParts = [ttftScore(e.latencyMs ?? e.durationMs), tputScore(e.throughput)].filter(
      (v) => typeof v === "number",
    );
    const speed = speedParts.length ? round(speedParts.reduce((a, b) => a + b, 0) / speedParts.length, 1) : null;
    const cost = typeof e.cost === "number" ? costScore(e.cost) : null;
    const completeness = e.finishKind === "max-tokens" ? 60 : 100;

    const parts = [];
    if (manual !== null) parts.push({ key: "manual", value: round(manual * 10, 1), weight: ws.manual });
    if (speed !== null) parts.push({ key: "speed", value: speed, weight: ws.speed });
    if (cost !== null) parts.push({ key: "cost", value: cost, weight: ws.cost });
    parts.push({ key: "completeness", value: completeness, weight: ws.completeness });

    const usable = parts.filter((p) => p.weight > 0);
    const weightSum = usable.reduce((a, b) => a + b.weight, 0);
    const composite = weightSum
      ? round(usable.reduce((a, b) => a + b.value * b.weight, 0) / weightSum, 1)
      : null;

    const autoParts = usable.filter((p) => p.key !== "manual");
    const autoWeight = autoParts.reduce((a, b) => a + b.weight, 0);

    e.score = {
      ...e.score,
      manual: rawManual,
      manualScored: rawManual !== null,
      manualUsed: manual,
      speed,
      cost: cost ?? null,
      completeness,
      auto: autoWeight ? round(autoParts.reduce((a, b) => a + b.value * b.weight, 0) / autoWeight, 1) : null,
      composite,
      weightsUsed: Object.fromEntries(usable.map((p) => [p.key, p.weight])),
      manualIncluded: manual !== null,
    };
  }

  for (const e of failed) {
    e.score = { ...e.score, auto: null, composite: null, completeness: 0, rank: null };
  }

  const ranking = [...ok].sort((a, b) => {
    const d = (b.score.composite ?? -1) - (a.score.composite ?? -1);
    if (Math.abs(d) > 0.05) return d;
    const ca = typeof a.cost === "number" ? a.cost : Infinity;
    const cb = typeof b.cost === "number" ? b.cost : Infinity;
    if (ca !== cb) return ca - cb;
    return (a.durationMs || Infinity) - (b.durationMs || Infinity);
  });
  ranking.forEach((e, i) => {
    e.score.rank = i + 1;
  });

  const weightsUsed = {
    manual: hasManual ? ws.manual : 0,
    speed: ws.speed,
    cost: hasCost ? ws.cost : 0,
    completeness: ws.completeness,
  };

  return {
    entries: list,
    ranking: ranking.map((e) => ({
      key: e.key,
      label: e.label,
      rank: e.score.rank,
      composite: e.score.composite,
    })),
    weightsUsed,
  };
}

export function totalOf(entries) {
  let cost = 0;
  let priced = 0;
  let tokens = 0;
  for (const e of entries || []) {
    const u = normalizeUsage(e.usage);
    tokens += u.totalTokens;
    if (typeof e.cost === "number") {
      cost += e.cost;
      priced += 1;
    }
  }
  return { cost: round(cost, 6), pricedModels: priced, tokens };
}

/** 手动排名顺序：优先 run.order，缺的按参考分补齐，保证不丢模型。 */
export function orderOf(run) {
  const entries = run?.entries || [];
  const keys = entries.map((e) => e.key).filter(Boolean);
  const known = new Set(keys);
  const order = (Array.isArray(run?.order) ? run.order : []).filter((key) => known.has(key));
  const seen = new Set(order);
  const rest = [...entries]
    .filter((e) => !seen.has(e.key))
    .sort((a, b) => (a.score?.rank ?? 999) - (b.score?.rank ?? 999));
  return [...order, ...rest.map((e) => e.key)];
}

/** 按手动排名排好序的答卷列表；rank 为手动名次（从 1 起）。 */
export function rankEntries(run) {
  const byKey = new Map((run?.entries || []).map((e) => [e.key, e]));
  return orderOf(run)
    .map((key, index) => {
      const entry = byKey.get(key);
      return entry ? { ...entry, manualRank: index + 1 } : null;
    })
    .filter(Boolean);
}

/** 历史存档列表用的摘要。 */
export function summarizeRun(run) {
  const entries = run?.entries || [];
  const first = rankEntries(run).find((e) => e.status === "ok") || rankEntries(run)[0] || null;
  const champion = first
    ? { key: first.key, label: first.label, composite: first.score?.auto ?? first.score?.composite ?? null }
    : null;
  const failed = entries.filter((e) => e.status !== "ok").length;
  return {
    id: run.id,
    title: run.title,
    question: String(run.question || "").slice(0, 160),
    startedAt: run.startedAt,
    endedAt: run.endedAt,
    status: run.status,
    modelCount: entries.length,
    failedCount: failed,
    champion,
    totals: run.totals || totalOf(entries),
    judge: run.judge
      ? { status: run.judge.status, label: run.judge.label, sealed: run.judge.sealed !== false }
      : null,
    humanReviewedAt: run.humanReviewedAt || null,
    objective: run.objective?.configured
      ? {
          status: run.objective.status,
          passed: run.objective.passed || 0,
          failed: run.objective.failed || 0,
          total: run.objective.total || 0,
        }
      : null,
  };
}

/** 跨场总榜：胜场 → 平均分 → 平均成本。 */
export function buildLeaderboard(runs) {
  const rows = new Map();
  for (const run of runs || []) {
    for (const e of run.entries || []) {
      if (!e?.key) continue;
      if (!rows.has(e.key)) {
        rows.set(e.key, {
          key: e.key,
          label: e.label,
          provider: e.provider,
          model: e.model,
          source: e.source,
          runs: 0,
          ok: 0,
          wins: 0,
          top3: 0,
          compositeSum: 0,
          compositeN: 0,
          manualSum: 0,
          manualN: 0,
          costSum: 0,
          costN: 0,
          durationSum: 0,
          durationN: 0,
          lastAt: null,
        });
      }
      const row = rows.get(e.key);
      row.runs += 1;
      row.lastAt = run.endedAt || run.startedAt || row.lastAt;
      if (e.status === "ok") {
        row.ok += 1;
        const reference = e.score?.auto ?? e.score?.composite;
        if (typeof reference === "number") {
          row.compositeSum += reference;
          row.compositeN += 1;
        }
        if (typeof e.score?.manual === "number") {
          row.manualSum += e.score.manual;
          row.manualN += 1;
        }
        if (typeof e.cost === "number") {
          row.costSum += e.cost;
          row.costN += 1;
        }
        if (typeof e.durationMs === "number") {
          row.durationSum += e.durationMs;
          row.durationN += 1;
        }
      }
      const manualRank = orderOf(run).indexOf(e.key) + 1;
      if (e.status === "ok") {
        if (manualRank === 1) row.wins += 1;
        if (manualRank >= 1 && manualRank <= 3) row.top3 += 1;
      }
    }
  }

  return [...rows.values()]
    .map((r) => ({
      ...r,
      winRate: r.runs ? round((r.wins / r.runs) * 100, 0) : 0,
      avgComposite: r.compositeN ? round(r.compositeSum / r.compositeN, 1) : null,
      avgManual: r.manualN ? round(r.manualSum / r.manualN, 1) : null,
      avgCost: r.costN ? round(r.costSum / r.costN, 6) : null,
      avgDuration: r.durationN ? Math.round(r.durationSum / r.durationN) : null,
    }))
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      const ac = a.avgComposite ?? -1;
      const bc = b.avgComposite ?? -1;
      if (bc !== ac) return bc - ac;
      return a.runs - b.runs;
    });
}

export function formatMoney(value, currency = CURRENCY) {
  if (typeof value !== "number") return "未定价";
  if (value === 0) return `¥0`;
  if (value < 0.01) return `¥${value.toFixed(5)}`;
  return `¥${value.toFixed(2)}`;
}

export function formatDuration(ms) {
  if (!Number.isFinite(Number(ms)) || Number(ms) < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.round((ms % 60_000) / 1000);
  return `${m}m${String(s).padStart(2, "0")}s`;
}