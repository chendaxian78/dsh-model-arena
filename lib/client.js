/* 由 scripts/build-client.mjs 生成；改动请改 src/client/*.js 后重新构建。 */

/* ================= 00-base.js ================= */
/**
 * dsh-model-arena — browser half（DSH Web Client 端）。
 *
 * 结构：本文件由 scripts/build-client.mjs 把 src/client/*.js 按文件名顺序拼成
 * 一个 IIFE，交给 DSH 的 __ModuleLoader__。这样源码可以分片维护，运行时仍是单文件。
 *
 * UI 只做三件事：
 *   1. 选题、选模型、开考（POST /run，自己解析 SSE）；
 *   2. 并排渲染每个模型的答卷、计时、token、花费，并允许人工打分；
 *   3. 管模型、看存档、看总榜。
 * 所有数字都来自宿主端落档的那一份，前端不做二次口径。
 */

window.__ModuleLoader__.load({
  id: "dsh-model-arena",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const h = React.createElement;
    const { useState, useEffect, useRef, useMemo, useCallback } = React;

    const API = "/model-arena";
    const PANEL_ID = "model-arena";
    const STORE_KEY = "dsh-model-arena:draft:v1";

    /* ------------------------------ 格式化 ------------------------------ */

    const money = (v) => {
      if (v === null || v === undefined) return "未定价";
      if (typeof v !== "number") return "—";
      if (v === 0) return "¥0";
      if (v < 0.01) return `¥${v.toFixed(5)}`;
      return `¥${v.toFixed(2)}`;
    };

    const dur = (ms) => {
      if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return "—";
      const n = Number(ms);
      if (n < 1000) return `${Math.max(0, Math.round(n))}ms`;
      if (n < 60_000) return `${(n / 1000).toFixed(1)}s`;
      const m = Math.floor(n / 60_000);
      return `${m}m${String(Math.round((n % 60_000) / 1000)).padStart(2, "0")}s`;
    };

    const count = (n) => {
      if (n === null || n === undefined) return "—";
      const v = Number(n) || 0;
      if (v >= 100_000) return `${Math.round(v / 1000)}k`;
      if (v >= 10_000) return `${(v / 1000).toFixed(1)}k`;
      return String(v);
    };

    const clock = (iso) => {
      if (!iso) return "—";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "—";
      const p = (x) => String(x).padStart(2, "0");
      return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    };

    const tokensOf = (usage) =>
      usage ? (Number(usage.totalTokens) || 0) : 0;

    /* ------------------------------ 通信 ------------------------------ */

    async function api(path, init) {
      const options = { credentials: "same-origin", ...(init || {}) };
      const headers = { ...(options.headers || {}) };
      if (options.body && !headers["content-type"]) headers["content-type"] = "application/json";
      options.headers = headers;
      const res = await fetch(`${API}${path}`, options);
      const text = await res.text();
      let data = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { ok: false, error: text.slice(0, 300) };
        }
      }
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `请求失败（HTTP ${res.status}）`);
      }
      return data;
    }

    const post = (path, body, method = "POST") =>
      api(path, { method, body: JSON.stringify(body || {}) });

    const getQuestions = () => api("/questions");
    const createQuestion = (payload) => post("/questions", payload);
    const deleteQuestion = (id) => api(`/questions/${encodeURIComponent(id)}`, { method: "DELETE" });

    /** 解析宿主端的 SSE（POST 流，不能用 EventSource）。 */
    async function streamRun(payload, { signal, onEvent }) {
      const res = await fetch(`${API}/run`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal,
        credentials: "same-origin",
      });
      if (!res.ok || !res.body) {
        let detail = "";
        try {
          detail = (await res.text()).slice(0, 300);
        } catch {
          /* ignore */
        }
        throw new Error(detail || `开考失败（HTTP ${res.status}）`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const dispatch = (block) => {
        let event = "message";
        const dataLines = [];
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith(":")) continue;
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        if (!dataLines.length) return;
        let data = {};
        try {
          data = JSON.parse(dataLines.join("\n"));
        } catch {
          return;
        }
        onEvent(event, data);
      };

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index = buffer.indexOf("\n\n");
        while (index >= 0) {
          dispatch(buffer.slice(0, index));
          buffer = buffer.slice(index + 2);
          index = buffer.indexOf("\n\n");
        }
      }
      if (buffer.trim()) dispatch(buffer);
    }

    /* ------------------------------ 样式 ------------------------------ */

    const CSS = String.raw`
.ma-root{
  --ma-bg:#080a0f; --ma-panel:#11151e; --ma-panel-2:#151a25; --ma-panel-3:#1a2030;
  --ma-line:rgba(255,255,255,.085); --ma-line-2:rgba(255,255,255,.16);
  --ma-text:#e9ecf3; --ma-muted:#8d96ab; --ma-dim:#5f6879;
  --ma-accent:#6d8bff; --ma-accent-2:#a78bfa; --ma-good:#35d39a; --ma-warn:#f6c667; --ma-bad:#ff6b81;
  --ma-mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,"JetBrains Mono",monospace;
  position:relative; min-height:100%; box-sizing:border-box;
  padding:20px 22px 46px; color:var(--ma-text); font-size:13.5px; line-height:1.55;
  font-family:"Inter","PingFang SC","Microsoft YaHei",system-ui,-apple-system,sans-serif;
  background:
    radial-gradient(900px 480px at 8% -6%, rgba(109,139,255,.16), transparent 62%),
    radial-gradient(760px 420px at 96% -10%, rgba(167,139,250,.14), transparent 60%),
    linear-gradient(180deg,#0a0d13 0%, #080a0f 42%, #080a0f 100%);
  overflow-x:hidden;
}
.ma-root *{box-sizing:border-box}
.ma-root ::-webkit-scrollbar{width:9px;height:9px}
.ma-root ::-webkit-scrollbar-thumb{background:rgba(255,255,255,.13);border-radius:99px;border:2px solid transparent;background-clip:content-box}
.ma-root ::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.24);background-clip:content-box}

.ma-shell{max-width:1680px;margin:0 auto;display:flex;flex-direction:column;gap:14px}

/* ---------- 头部 ---------- */
.ma-head{display:flex;align-items:flex-start;gap:18px;flex-wrap:wrap}
.ma-brand{display:flex;gap:12px;align-items:center;min-width:230px}
.ma-logo{width:40px;height:40px;border-radius:12px;flex:0 0 auto;position:relative;
  background:linear-gradient(140deg,rgba(109,139,255,.95),rgba(167,139,250,.9));
  box-shadow:0 8px 24px -8px rgba(109,139,255,.7), inset 0 1px 0 rgba(255,255,255,.4)}
.ma-logo::after{content:"";position:absolute;inset:11px;border-radius:5px;
  border:2px solid rgba(9,12,18,.85);border-right-color:transparent;transform:rotate(-18deg)}
.ma-title{font-size:19px;font-weight:700;letter-spacing:.2px;margin:0;display:flex;align-items:center;gap:8px}
.ma-title span{font-size:10px;font-weight:600;letter-spacing:.14em;color:var(--ma-dim);text-transform:uppercase;
  border:1px solid var(--ma-line);border-radius:5px;padding:2px 5px}
.ma-sub{margin:2px 0 0;color:var(--ma-muted);font-size:12px}
.ma-pills{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto;align-items:center}
.ma-pill{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:99px;
  border:1px solid var(--ma-line);background:rgba(255,255,255,.03);color:var(--ma-muted);font-size:11.5px;white-space:nowrap}
.ma-pill b{color:var(--ma-text);font-weight:600;font-variant-numeric:tabular-nums}
.ma-pill i{width:6px;height:6px;border-radius:50%;background:var(--ma-good);box-shadow:0 0 0 3px rgba(53,211,154,.14)}
.ma-actions{display:flex;gap:8px;flex-wrap:wrap}

/* ---------- 按钮 ---------- */
.ma-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 13px;
  border-radius:9px;border:1px solid var(--ma-line-2);background:rgba(255,255,255,.045);color:var(--ma-text);
  font-size:12.5px;font-weight:500;cursor:pointer;white-space:nowrap;transition:.16s ease;font-family:inherit}
.ma-btn:hover{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.28)}
.ma-btn:active{transform:translateY(1px)}
.ma-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
.ma-btn-primary{background:linear-gradient(135deg,#6d8bff,#8b6df0);border-color:transparent;color:#fff;
  box-shadow:0 10px 24px -12px rgba(109,139,255,.95)}
.ma-btn-primary:hover{background:linear-gradient(135deg,#7d98ff,#9a7cf6);border-color:transparent}
.ma-btn-danger{color:#ffd9df;border-color:rgba(255,107,129,.4);background:rgba(255,107,129,.12)}
.ma-btn-danger:hover{background:rgba(255,107,129,.2)}
.ma-btn-tiny{height:24px;padding:0 8px;font-size:11px;border-radius:7px}
.ma-btn-ghost{border-color:transparent;background:transparent;color:var(--ma-muted)}
.ma-btn-ghost:hover{color:var(--ma-text);background:rgba(255,255,255,.06)}

/* ---------- 通用面板 ---------- */
.ma-panel{background:linear-gradient(180deg,rgba(23,28,40,.92),rgba(15,19,27,.94));
  border:1px solid var(--ma-line);border-radius:15px;box-shadow:0 18px 50px -34px rgba(0,0,0,.9);
  backdrop-filter:blur(12px)}

/* ---------- 题目区 ---------- */
.ma-composer{padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.ma-composer-row{display:flex;gap:14px;align-items:stretch}
.ma-textarea{flex:1;min-height:78px;max-height:260px;resize:vertical;border-radius:11px;padding:11px 13px;
  border:1px solid var(--ma-line-2);background:rgba(6,9,14,.75);color:var(--ma-text);
  font-family:inherit;font-size:13.5px;line-height:1.65;outline:none;transition:.16s}
.ma-textarea::placeholder{color:var(--ma-dim)}
.ma-textarea:focus{border-color:rgba(109,139,255,.65);box-shadow:0 0 0 3px rgba(109,139,255,.14)}
.ma-composer-side{width:186px;flex:0 0 auto;display:flex;flex-direction:column;gap:8px;justify-content:flex-end}
.ma-composer-side .ma-btn-primary{height:48px;font-size:13.5px;font-weight:600;flex-direction:column;gap:2px;line-height:1.25}
.ma-composer-side .ma-btn-primary small{font-size:10.5px;font-weight:600;opacity:.92}
.ma-hint{color:var(--ma-dim);font-size:11px;text-align:center}
.ma-hint kbd{font-family:var(--ma-mono);border:1px solid var(--ma-line);border-bottom-width:2px;
  border-radius:4px;padding:0 3px;font-size:10px;color:var(--ma-muted)}

/* ---------- 模型选择 ---------- */
.ma-picker{display:flex;flex-direction:column;gap:9px;border-top:1px dashed var(--ma-line);padding-top:11px}
.ma-group{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
.ma-group-label{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--ma-dim);
  min-width:74px;flex:0 0 auto}
.ma-chip{display:inline-flex;align-items:center;gap:7px;height:29px;padding:0 10px;border-radius:8px;
  border:1px solid var(--ma-line);background:rgba(255,255,255,.025);color:var(--ma-muted);
  font-size:12px;cursor:pointer;transition:.15s;font-family:inherit}
.ma-chip:hover{border-color:var(--ma-line-2);color:var(--ma-text)}
.ma-chip[data-on="1"]{border-color:rgba(109,139,255,.55);background:rgba(109,139,255,.14);color:#eef2ff;
  box-shadow:inset 0 0 0 1px rgba(109,139,255,.16)}
.ma-chip i{width:6px;height:6px;border-radius:50%;background:var(--ma-dim);flex:0 0 auto}
.ma-chip[data-on="1"] i{background:var(--ma-good);box-shadow:0 0 0 3px rgba(53,211,154,.12)}
.ma-chip em{font-style:normal;font-family:var(--ma-mono);font-size:10px;color:var(--ma-dim)}
.ma-chip[data-on="1"] em{color:#b9c4ff}
.ma-chip em.warn{color:rgba(246,198,103,.8)}

/* ---------- 高级参数 ---------- */
.ma-adv{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end;border-top:1px dashed var(--ma-line);padding-top:11px}
.ma-field{display:flex;flex-direction:column;gap:4px;min-width:96px}
.ma-field label{font-size:10.5px;color:var(--ma-dim);letter-spacing:.04em}
.ma-input,.ma-select{height:30px;border-radius:8px;border:1px solid var(--ma-line);background:rgba(6,9,14,.7);
  color:var(--ma-text);padding:0 9px;font-family:inherit;font-size:12px;outline:none;transition:.15s}
.ma-input:focus,.ma-select:focus{border-color:rgba(109,139,255,.6);box-shadow:0 0 0 3px rgba(109,139,255,.12)}
.ma-input.wide{width:100%}
.ma-field.grow{flex:1;min-width:240px}
.ma-adv-note{margin-left:auto;color:var(--ma-dim);font-size:11px;max-width:420px;text-align:right}

/* ---------- 空态引导 ---------- */
.ma-intro{overflow:hidden;padding:0}
.ma-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:1px;background:var(--ma-line)}
.ma-step{padding:18px 18px 20px;background:linear-gradient(180deg,rgba(24,29,42,.72),rgba(14,18,26,.94))}
.ma-step em{font-style:normal;font-family:var(--ma-mono);font-size:11px;letter-spacing:.12em;color:var(--ma-accent)}
.ma-step b{display:block;margin:7px 0 6px;font-size:13.5px;font-weight:650}
.ma-step p{margin:0;color:var(--ma-muted);font-size:12px;line-height:1.75}
.ma-intro-foot{display:flex;align-items:center;gap:10px;padding:12px 16px;border-top:1px solid var(--ma-line);
  color:var(--ma-dim);font-size:11.5px;flex-wrap:wrap}
.ma-intro-foot .ma-actions{margin-left:auto}

/* ---------- 工具条 ---------- */
.ma-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:11px 15px}
.ma-toolbar h2{margin:0;font-size:14px;font-weight:650;display:flex;align-items:center;gap:8px}
.ma-toolbar-meta{display:flex;gap:14px;flex-wrap:wrap;color:var(--ma-muted);font-size:11.5px}
.ma-toolbar-meta b{color:var(--ma-text);font-family:var(--ma-mono);font-weight:600}
.ma-toolbar .ma-actions{margin-left:auto}
.ma-tag{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:5px;font-size:10.5px;
  border:1px solid var(--ma-line);color:var(--ma-dim);background:rgba(255,255,255,.03)}
.ma-tag.live{color:#c8fff0;border-color:rgba(53,211,154,.4);background:rgba(53,211,154,.12)}
.ma-tag.arch{color:#dfe3ff;border-color:rgba(109,139,255,.4);background:rgba(109,139,255,.12)}

/* ---------- 考场网格 ---------- */
.ma-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:13px;align-items:stretch}
.ma-card{display:flex;flex-direction:column;min-height:270px;overflow:hidden;position:relative;
  background:linear-gradient(180deg,rgba(24,29,42,.96),rgba(14,18,26,.97));
  border:1px solid var(--ma-line);border-radius:14px;box-shadow:0 20px 44px -34px #000}
.ma-card[data-status="error"],.ma-card[data-status="aborted"]{border-color:rgba(255,107,129,.28)}
.ma-card[data-rank="1"]{border-color:rgba(246,198,103,.5);box-shadow:0 0 0 1px rgba(246,198,103,.16),0 24px 50px -34px #000}
.ma-card-head{display:flex;align-items:center;gap:9px;padding:10px 12px 9px;border-bottom:1px solid var(--ma-line)}
.ma-rank-badge{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;flex:0 0 auto;
  font-family:var(--ma-mono);font-size:12px;font-weight:700;color:#12141b;background:#3a4256}
.ma-card[data-rank="1"] .ma-rank-badge{background:linear-gradient(140deg,#ffd977,#f0a93c);box-shadow:0 0 16px -4px rgba(246,198,103,.8)}
.ma-card[data-rank="2"] .ma-rank-badge{background:linear-gradient(140deg,#e3e9f5,#9fadc4)}
.ma-card[data-rank="3"] .ma-rank-badge{background:linear-gradient(140deg,#e9b48a,#bd7b4c)}
.ma-card-title{min-width:0;flex:1}
.ma-card-title b{display:block;font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ma-card-title small{display:block;color:var(--ma-dim);font-size:10.5px;font-family:var(--ma-mono);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ma-src{flex:0 0 auto;font-size:10px;letter-spacing:.03em;color:var(--ma-dim);border:1px solid var(--ma-line);
  border-radius:5px;padding:1px 5px}
.ma-metrics{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid var(--ma-line);
  background:rgba(255,255,255,.017)}
.ma-metric{padding:7px 9px;border-right:1px solid var(--ma-line);min-width:0}
.ma-metric:last-child{border-right:none}
.ma-metric span{display:block;font-size:9.5px;color:var(--ma-dim);letter-spacing:.04em;text-transform:uppercase}
.ma-metric b{display:block;font-family:var(--ma-mono);font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ma-metric b.muted{color:var(--ma-dim);font-weight:500}
.ma-answer{flex:1;padding:11px 13px;overflow:auto;max-height:430px;min-height:130px;position:relative}
.ma-answer-text{margin:0;white-space:pre-wrap;word-break:break-word;font-size:12.5px;line-height:1.72;color:#dde2ef}
.ma-reason{border:1px solid rgba(167,139,250,.26);background:rgba(167,139,250,.07);border-radius:9px;
  padding:7px 9px;margin-bottom:9px;color:#cfc4f7;font-size:11.5px;line-height:1.6}
.ma-reason summary{cursor:pointer;color:#b7a8f5;font-size:10.5px;letter-spacing:.05em;list-style:none}
.ma-reason summary::-webkit-details-marker{display:none}
.ma-reason pre{margin:6px 0 0;white-space:pre-wrap;font-family:inherit;font-size:11.5px;color:#c9c0ee}
.ma-caret{display:inline-block;width:7px;height:15px;margin-left:2px;vertical-align:-2px;
  background:linear-gradient(180deg,#8b9dff,#a78bfa);animation:ma-blink 1s steps(2) infinite;border-radius:1px}
@keyframes ma-blink{0%,100%{opacity:1}50%{opacity:.15}}
.ma-skel{display:flex;flex-direction:column;gap:8px}
.ma-skel i{display:block;height:9px;border-radius:5px;background:linear-gradient(90deg,rgba(255,255,255,.06),rgba(255,255,255,.14),rgba(255,255,255,.06));
  background-size:200% 100%;animation:ma-shimmer 1.4s linear infinite}
@keyframes ma-shimmer{to{background-position:-200% 0}}
.ma-error{margin:0;font-size:12px;color:#ffc2cb;background:rgba(255,107,129,.1);
  border:1px solid rgba(255,107,129,.3);border-radius:9px;padding:9px 10px;white-space:pre-wrap;word-break:break-word}
.ma-card-foot{display:flex;align-items:center;gap:10px;padding:8px 12px;border-top:1px solid var(--ma-line);
  background:rgba(255,255,255,.017)}
.ma-score{display:flex;align-items:center;gap:7px;flex:1;min-width:0}
.ma-score label{font-size:10.5px;color:var(--ma-dim);letter-spacing:.04em;white-space:nowrap}
.ma-slider{-webkit-appearance:none;appearance:none;width:100%;height:4px;border-radius:99px;
  background:linear-gradient(90deg,rgba(109,139,255,.85),rgba(167,139,250,.85)) no-repeat, rgba(255,255,255,.1);
  background-size:var(--fill,0%) 100%;outline:none;cursor:pointer}
.ma-slider::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;border-radius:50%;
  background:#fff;border:2px solid #8b9dff;box-shadow:0 0 0 3px rgba(109,139,255,.2);cursor:pointer}
.ma-slider::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #8b9dff}
.ma-score-val{font-family:var(--ma-mono);font-size:12px;font-weight:700;color:#dfe4ff;min-width:26px;text-align:right}
.ma-auto{font-size:10.5px;color:var(--ma-dim);white-space:nowrap}
.ma-auto b{color:var(--ma-muted);font-family:var(--ma-mono)}

.ma-status{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:var(--ma-muted)}
.ma-dot{width:6px;height:6px;border-radius:50%;background:var(--ma-dim)}
.ma-status[data-s="running"] .ma-dot{background:var(--ma-accent);animation:ma-pulse 1.1s ease-in-out infinite}
.ma-status[data-s="ok"] .ma-dot{background:var(--ma-good)}
.ma-status[data-s="error"] .ma-dot{background:var(--ma-bad)}
.ma-status[data-s="aborted"] .ma-dot{background:var(--ma-warn)}
@keyframes ma-pulse{0%,100%{box-shadow:0 0 0 0 rgba(109,139,255,.5)}50%{box-shadow:0 0 0 4px rgba(109,139,255,0)}}

/* ---------- 排名 ---------- */
.ma-rank{padding:0;overflow:hidden}
.ma-rank-head{display:flex;align-items:center;gap:12px;padding:12px 15px;border-bottom:1px solid var(--ma-line);flex-wrap:wrap}
.ma-rank-head h2{margin:0;font-size:14px;font-weight:650}
.ma-rank-head .ma-weights{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.ma-weight{font-size:10.5px;color:var(--ma-muted);border:1px solid var(--ma-line);border-radius:6px;padding:2px 7px;background:rgba(255,255,255,.025)}
.ma-weight b{color:var(--ma-text);font-family:var(--ma-mono)}
.ma-table-wrap{overflow-x:auto}
.ma-table{width:100%;border-collapse:collapse;font-size:12px;min-width:820px}
.ma-table th{font-size:10px;letter-spacing:.07em;text-transform:uppercase;color:var(--ma-dim);font-weight:600;
  text-align:left;padding:8px 12px;border-bottom:1px solid var(--ma-line);white-space:nowrap}
.ma-table td{padding:9px 12px;border-bottom:1px solid rgba(255,255,255,.045);vertical-align:middle}
.ma-table tr:last-child td{border-bottom:none}
.ma-table tbody tr:hover{background:rgba(255,255,255,.028)}
.ma-table td.num{font-family:var(--ma-mono);font-variant-numeric:tabular-nums;white-space:nowrap}
.ma-table .model{display:flex;align-items:center;gap:8px;min-width:170px;overflow:hidden}
.ma-table .model b{font-weight:600;font-size:12px;display:block}
.ma-table .model small{color:var(--ma-dim);font-family:var(--ma-mono);font-size:10px;display:block}
.ma-table th:nth-child(2){width:28%}
.ma-medal{width:20px;height:20px;border-radius:6px;display:grid;place-items:center;font-family:var(--ma-mono);
  font-size:11px;font-weight:700;background:#2a3244;color:#c8d0e4;flex:0 0 auto}
.ma-medal.g1{background:linear-gradient(140deg,#ffd977,#eda23a);color:#231a06}
.ma-medal.g2{background:linear-gradient(140deg,#e6ecf8,#a4b2c8);color:#1a2030}
.ma-medal.g3{background:linear-gradient(140deg,#e8b489,#bb7a4a);color:#231608}
.ma-composite{font-family:var(--ma-mono);font-size:13px;font-weight:700;color:#e8ecff}
.ma-note{margin:0;padding:9px 15px 12px;color:var(--ma-dim);font-size:11px;line-height:1.6;border-top:1px solid var(--ma-line)}
.ma-empty{padding:34px 20px;text-align:center;color:var(--ma-muted)}
.ma-empty h3{margin:0 0 6px;font-size:14px;color:var(--ma-text)}
.ma-empty p{margin:0 auto;max-width:460px;font-size:12px;line-height:1.7}
.ma-empty .ma-actions{justify-content:center;margin-top:14px}

/* ---------- 抽屉 / 弹窗 ---------- */
.ma-scrim{position:fixed;inset:0;background:rgba(3,5,9,.66);backdrop-filter:blur(3px);z-index:9990;
  display:flex;justify-content:flex-end;animation:ma-fade .16s ease}
@keyframes ma-fade{from{opacity:0}to{opacity:1}}
.ma-drawer{width:min(560px,94vw);height:100%;display:flex;flex-direction:column;background:#0d1017;
  border-left:1px solid var(--ma-line-2);box-shadow:-30px 0 80px -30px #000;animation:ma-slide .18s ease}
@keyframes ma-slide{from{transform:translateX(26px);opacity:.6}to{transform:none;opacity:1}}
.ma-drawer-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--ma-line)}
.ma-drawer-head h2{margin:0;font-size:14.5px;font-weight:650;flex:1}
.ma-drawer-body{flex:1;overflow:auto;padding:12px 14px 26px}
.ma-tabs{display:flex;gap:6px;padding:0 0 10px}
.ma-tab{height:28px;padding:0 11px;border-radius:8px;border:1px solid transparent;background:transparent;
  color:var(--ma-muted);font-size:12px;cursor:pointer;font-family:inherit}
.ma-tab:hover{color:var(--ma-text);background:rgba(255,255,255,.05)}
.ma-tab[data-on="1"]{color:#eef1ff;background:rgba(109,139,255,.16);border-color:rgba(109,139,255,.4)}

.ma-run-row{padding:11px 12px;border:1px solid var(--ma-line);border-radius:11px;margin-bottom:9px;
  background:rgba(255,255,255,.022);transition:.15s}
.ma-run-row:hover{border-color:var(--ma-line-2);background:rgba(255,255,255,.04)}
.ma-run-top{display:flex;align-items:center;gap:8px;margin-bottom:5px}
.ma-run-top b{font-size:12.5px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-run-top span{font-size:10.5px;color:var(--ma-dim);font-family:var(--ma-mono)}
.ma-run-meta{display:flex;gap:12px;flex-wrap:wrap;color:var(--ma-muted);font-size:11px}
.ma-run-meta b{color:var(--ma-text);font-weight:600}
.ma-run-actions{display:flex;gap:6px;margin-top:8px}

.ma-modal-scrim{position:fixed;inset:0;background:rgba(3,5,9,.7);backdrop-filter:blur(4px);z-index:9995;
  display:grid;place-items:center;padding:22px;animation:ma-fade .16s ease}
.ma-modal{width:min(860px,96vw);max-height:88vh;display:flex;flex-direction:column;background:#0d1017;
  border:1px solid var(--ma-line-2);border-radius:16px;box-shadow:0 50px 120px -40px #000;overflow:hidden}
.ma-modal-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--ma-line)}
.ma-modal-head h2{margin:0;font-size:14.5px;font-weight:650;flex:1}
.ma-modal-body{padding:14px 16px 20px;overflow:auto}
.ma-rowline{display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid var(--ma-line);
  border-radius:10px;margin-bottom:8px;background:rgba(255,255,255,.02);flex-wrap:wrap}
.ma-rowline .grow{flex:1;min-width:160px}
.ma-rowline b{font-size:12.5px;display:block}
.ma-rowline small{color:var(--ma-dim);font-size:10.5px;font-family:var(--ma-mono);display:block;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:420px}
.ma-price{display:flex;align-items:center;gap:4px;font-size:10.5px;color:var(--ma-dim)}
.ma-price-tag{font-size:9.5px;color:var(--ma-dim);letter-spacing:.05em}
.ma-price input{width:62px;height:26px;border-radius:7px;border:1px solid var(--ma-line);background:rgba(6,9,14,.7);
  color:var(--ma-text);padding:0 6px;font-family:var(--ma-mono);font-size:11px;outline:none}
.ma-price input:focus{border-color:rgba(109,139,255,.6)}
.ma-switch{position:relative;width:34px;height:19px;border-radius:99px;background:rgba(255,255,255,.13);
  border:none;cursor:pointer;flex:0 0 auto;transition:.16s;padding:0}
.ma-switch::after{content:"";position:absolute;top:2.5px;left:2.5px;width:14px;height:14px;border-radius:50%;
  background:#fff;transition:.16s}
.ma-switch[data-on="1"]{background:rgba(109,139,255,.85)}
.ma-switch[data-on="1"]::after{transform:translateX(15px)}
.ma-form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin:4px 0 12px}
.ma-form-grid .ma-field{min-width:0}
.ma-form-grid .ma-field.grow{grid-column:1/-1}
.ma-section-title{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--ma-dim);
  margin:16px 0 8px;display:flex;align-items:center;gap:8px}
.ma-section-title::after{content:"";height:1px;flex:1;background:var(--ma-line)}

/* ---------- 提示 ---------- */
.ma-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:9999;
  background:rgba(18,22,32,.98);border:1px solid var(--ma-line-2);color:var(--ma-text);
  padding:9px 15px;border-radius:10px;font-size:12px;box-shadow:0 20px 40px -20px #000;
  display:flex;align-items:center;gap:8px;max-width:min(560px,92vw);animation:ma-rise .18s ease}
@keyframes ma-rise{from{transform:translate(-50%,8px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
.ma-toast[data-kind="error"]{border-color:rgba(255,107,129,.45);color:#ffc9d1}
.ma-toast[data-kind="ok"]{border-color:rgba(53,211,154,.4)}
.ma-banner{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;font-size:11.5px;
  border:1px solid rgba(246,198,103,.32);background:rgba(246,198,103,.09);color:#f4dca4}
.ma-banner button{margin-left:auto}
.ma-kv{display:flex;gap:6px;flex-wrap:wrap;color:var(--ma-dim);font-size:11px}
.ma-kv span{background:rgba(255,255,255,.03);border:1px solid var(--ma-line);border-radius:6px;padding:2px 7px}
.ma-kv b{color:var(--ma-muted);font-family:var(--ma-mono);font-weight:600}

/* ---------- 编号 / 盲评 / 卡片操作 ---------- */
.ma-no{flex:0 0 auto;min-width:26px;height:22px;padding:0 5px;border-radius:6px;display:inline-grid;place-items:center;
  font-family:var(--ma-mono);font-size:11px;font-weight:700;letter-spacing:.04em;color:#c9d3ff;
  border:1px solid rgba(109,139,255,.42);background:rgba(109,139,255,.13)}
.ma-no.small{min-width:22px;height:19px;font-size:10px;color:var(--ma-muted);border-color:var(--ma-line);
  background:rgba(255,255,255,.04)}
.ma-pos{flex:0 0 auto;font-family:var(--ma-mono);font-size:10.5px;font-weight:700;color:#cfd6ea;
  border:1px solid var(--ma-line);border-radius:6px;padding:1px 6px;background:rgba(255,255,255,.04)}
.ma-pos[data-r="1"]{color:#241a06;border-color:transparent;background:linear-gradient(140deg,#ffd977,#eda23a)}
.ma-pos[data-r="2"]{color:#161c28;border-color:transparent;background:linear-gradient(140deg,#e6ecf8,#a4b2c8)}
.ma-pos[data-r="3"]{color:#231608;border-color:transparent;background:linear-gradient(140deg,#e8b489,#bb7a4a)}
.ma-card-actions{display:flex;align-items:center;gap:4px;justify-content:flex-end;padding:5px 10px;
  border-bottom:1px solid var(--ma-line);background:rgba(255,255,255,.012)}
.ma-icon-btn{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 6px;border-radius:6px;
  border:1px solid transparent;background:transparent;color:var(--ma-dim);font-size:10.5px;font-family:inherit;
  cursor:pointer;transition:.14s}
.ma-icon-btn:hover:not(:disabled){color:var(--ma-text);background:rgba(255,255,255,.07);border-color:var(--ma-line)}
.ma-icon-btn:disabled{opacity:.35;cursor:not-allowed}
.ma-anon-toggle{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--ma-dim);margin-right:2px}
.ma-chip-no{font-family:var(--ma-mono);font-size:9.5px;color:#9fb0ff;border:1px solid rgba(109,139,255,.38);
  border-radius:4px;padding:0 3px;line-height:1.5}

/* ---------- 马克down 答卷 ---------- */
.ma-md{font-size:12.5px;line-height:1.74;color:#dde2ef;word-break:break-word}
.ma-md > *:first-child{margin-top:0}
.ma-md h1,.ma-md h2,.ma-md h3,.ma-md h4{margin:14px 0 6px;line-height:1.4;font-weight:650;color:#f0f3fb}
.ma-md h1{font-size:16px}.ma-md h2{font-size:14.5px}.ma-md h3{font-size:13.5px}.ma-md h4{font-size:12.5px}
.ma-md p{margin:0 0 9px;white-space:pre-wrap}
.ma-md ul,.ma-md ol{margin:0 0 9px;padding-left:19px}
.ma-md li{margin:2px 0}
.ma-md li > p{margin:0}
.ma-md a{color:#9fb0ff;text-decoration:underline;text-underline-offset:2px}
.ma-md strong{color:#fff;font-weight:650}
.ma-md code{font-family:var(--ma-mono);font-size:11px;background:rgba(109,139,255,.13);color:#cdd7ff;
  border:1px solid rgba(109,139,255,.18);border-radius:4px;padding:0 4px}
.ma-md blockquote{margin:0 0 9px;padding:6px 10px;border-left:2px solid rgba(167,139,250,.55);
  background:rgba(167,139,250,.07);border-radius:0 7px 7px 0;color:#cfc7ee}
.ma-md blockquote p{margin:0}
.ma-md hr{border:none;border-top:1px solid var(--ma-line);margin:12px 0}
.ma-md-table{overflow-x:auto;margin:0 0 10px;border:1px solid var(--ma-line);border-radius:8px}
.ma-md-table table{border-collapse:collapse;width:100%;font-size:11.8px}
.ma-md-table th,.ma-md-table td{padding:6px 9px;border-bottom:1px solid var(--ma-line);text-align:left;vertical-align:top}
.ma-md-table th{background:rgba(255,255,255,.04);color:var(--ma-muted);font-weight:600;font-size:11px;white-space:nowrap}
.ma-md-table tr:last-child td{border-bottom:none}
.ma-stream{margin:0;white-space:pre-wrap;word-break:break-word;font-family:inherit;font-size:12.5px;
  line-height:1.72;color:#dde2ef}
.ma-code{margin:0 0 10px;border:1px solid var(--ma-line);border-radius:9px;overflow:hidden;background:rgba(6,9,14,.72)}
.ma-code-head{display:flex;align-items:center;gap:8px;padding:5px 9px;border-bottom:1px solid var(--ma-line);
  background:rgba(255,255,255,.035);font-family:var(--ma-mono);font-size:10px;color:var(--ma-dim);letter-spacing:.06em;text-transform:uppercase}
.ma-code-copy{margin-left:auto;border:none;background:transparent;color:var(--ma-muted);font-size:10px;
  font-family:inherit;cursor:pointer;padding:2px 5px;border-radius:5px}
.ma-code-copy:hover{background:rgba(255,255,255,.08);color:var(--ma-text)}
.ma-code pre{margin:0;padding:10px 11px;overflow:auto;max-height:420px}
.ma-code code{font-family:var(--ma-mono);font-size:11.3px;line-height:1.62;color:#cfe0ff;background:none;
  border:none;padding:0;white-space:pre}
.ma-ref{font-size:10.5px;color:var(--ma-dim);white-space:nowrap}
.ma-ref b{color:var(--ma-muted);font-family:var(--ma-mono)}
.ma-ref.muted{opacity:.7}

/* ---------- 单卡最大化：沉浸式全屏 ---------- */
.ma-focus{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;overflow:hidden;padding:0;
  border:0;border-radius:0;box-shadow:none;backdrop-filter:none;
  background:radial-gradient(1200px 600px at 50% -10%,#131a27 0%,#0a0d13 55%,#080b10 100%)}
.ma-focus-head{display:flex;align-items:center;gap:9px;padding:12px max(18px,calc((100vw - 1040px)/2));
  border-bottom:1px solid var(--ma-line);background:rgba(10,13,19,.72);backdrop-filter:blur(10px);flex-wrap:wrap}
.ma-focus-head .ma-card-title{flex:1;min-width:160px}
.ma-focus-head .ma-card-title b{font-size:14px}
.ma-focus-nav{display:flex;align-items:center;gap:5px;margin-left:auto}
.ma-focus .ma-metrics{margin:0 max(18px,calc((100vw - 1040px)/2));border:0;border-bottom:1px solid var(--ma-line);
  background:transparent;padding:0}
.ma-focus .ma-metric{padding:12px 28px 12px 0;background:transparent;border-right:0}
.ma-focus .ma-metric b{font-size:14px}
.ma-focus-body{flex:1;overflow:auto;min-height:0;padding:30px max(22px,calc((100vw - 1000px)/2)) 40px;
  scroll-behavior:smooth}
.ma-focus-body .ma-md{font-size:13.5px;line-height:1.85}
.ma-focus-body .ma-md h1,.ma-focus-body .ma-md h2,.ma-focus-body .ma-md h3{margin-top:1.5em}
.ma-focus .ma-card-foot{margin:0;padding:10px max(22px,calc((100vw - 1000px)/2));
  border-top:1px solid var(--ma-line);background:rgba(10,13,19,.72);backdrop-filter:blur(10px)}
.ma-focus::before{content:"";position:fixed;inset:0;pointer-events:none;
  background:radial-gradient(900px 340px at 50% 0,rgba(124,108,255,.06),transparent 70%)}

/* ---------- 手动排名表 ---------- */
.ma-rank-hint{margin-left:8px;font-size:10.5px;font-weight:400;color:var(--ma-dim)}
.ma-rank-table td{user-select:none}
.ma-rank-row{cursor:grab}
.ma-rank-row:active{cursor:grabbing}
.ma-rank-row[data-drag="1"]{opacity:.45}
.ma-rank-row[data-over="1"]{box-shadow:inset 0 2px 0 0 var(--ma-accent)}
.ma-drag-cell{color:var(--ma-dim);padding-right:0!important}
.ma-row-tools{display:flex;align-items:center;gap:2px}
.ma-row-tools .ma-icon-btn{padding:0 4px}

/* ---------- 设置开关 ---------- */
.ma-switch-row{display:flex;align-items:center;gap:14px;padding:9px 0;border-bottom:1px dashed var(--ma-line)}
.ma-switch-row:last-of-type{border-bottom:none}
.ma-switch-copy{flex:1;min-width:0}
.ma-switch-copy b{display:block;font-size:12.5px;font-weight:600}
.ma-switch-copy span{display:block;color:var(--ma-dim);font-size:11px;line-height:1.6;margin-top:2px}

/* ---------- 思考强度 / 流程提示 ---------- */
.ma-think{margin-top:9px;padding:8px 10px;border:1px solid var(--ma-line);border-radius:9px;
  background:rgba(255,255,255,.018)}
.ma-think-title{display:flex;align-items:center;gap:8px;font-size:10.5px;color:var(--ma-muted);font-weight:600}
.ma-think-title span{color:var(--ma-dim);opacity:.75;font-weight:400}
.ma-think-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:6px;margin-top:6px}
.ma-think-item{display:flex;align-items:center;gap:6px;min-width:0;font-size:11px;color:var(--ma-muted);
  border:1px solid var(--ma-line);border-radius:7px;padding:3px 6px 3px 8px;background:rgba(255,255,255,.02)}
.ma-think-item span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ma-think-no{font-style:normal;font-family:var(--ma-mono);font-size:9.5px;color:var(--ma-accent);letter-spacing:.04em;flex:0 0 auto}
.ma-think-item .ma-select{width:64px;height:23px;font-size:11px;padding:0 3px;flex:0 0 auto}
.ma-think-tag{font-size:9.5px;color:#cbbaff;border:1px solid rgba(167,139,250,.38);background:rgba(167,139,250,.12);
  border-radius:5px;padding:1px 5px;white-space:nowrap;flex:0 0 auto}
.ma-medal.pending{background:transparent;border:1px dashed var(--ma-line-2);color:var(--ma-dim)}
.ma-flow{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:2px 4px;color:var(--ma-dim);font-size:11.5px}
.ma-flow-step{display:inline-flex;align-items:center;gap:6px}
.ma-flow-step em{font-style:normal;font-family:var(--ma-mono);font-size:10px;color:var(--ma-accent);letter-spacing:.08em}
.ma-flow .ma-btn{margin-left:auto}

/* ---------- 轻量化：密度收紧 ---------- */
.ma-root{padding:16px 18px 40px}
.ma-shell{gap:11px}
.ma-logo{width:34px;height:34px;border-radius:10px}
.ma-logo::after{inset:9px}
.ma-title{font-size:17px}
.ma-sub{font-size:11.5px}
.ma-btn{height:30px;padding:0 11px;font-size:12px;border-radius:8px}
.ma-btn-tiny{height:24px;font-size:11px;border-radius:7px}
.ma-pill{height:24px;font-size:11px}
.ma-composer{padding:12px 14px;gap:10px}
.ma-card-head{padding:8px 10px 7px;gap:7px}
.ma-card-actions{padding:3px 8px;gap:2px}
.ma-metric{padding:6px 8px}
.ma-answer{padding:9px 11px;max-height:420px}
.ma-card-foot{padding:6px 10px}
.ma-rank-head{padding:10px 13px}
.ma-table th{padding:7px 10px}
.ma-table td{padding:7px 10px}
.ma-note{padding:7px 13px 9px;font-size:10.5px;line-height:1.55}
.ma-adv-note{flex:1 0 100%;max-width:none;text-align:left;margin-left:0;font-size:10.5px}
.ma-focus-body{padding:30px max(22px,calc((100vw - 1000px)/2)) 40px}

/* ---------- 题库 ---------- */
.ma-qhead{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.ma-qlabel{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--ma-dim);font-weight:600}
.ma-qhint{margin-left:auto;font-size:10.5px;color:var(--ma-dim)}
.ma-bank{width:min(900px,96vw)}
.ma-bank .ma-modal-body{padding-top:4px}
.ma-bank-tools{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.ma-bank-tools .ma-input{flex:1}
.ma-qfilter{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:9px}
.ma-qchip{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 10px;border-radius:999px;
  border:1px solid var(--ma-line);background:transparent;color:var(--ma-muted);font-size:11px;cursor:pointer}
.ma-qchip em{font-style:normal;font-family:var(--ma-mono);font-size:9.5px;color:var(--ma-dim)}
.ma-qchip[data-on="1"]{border-color:rgba(124,108,255,.55);background:rgba(124,108,255,.14);color:#d9d4ff}
.ma-qchip[data-on="1"] em{color:#b9b1ff}
.ma-qlist{display:flex;flex-direction:column;gap:5px;max-height:42vh;overflow:auto;padding-right:3px}
.ma-qrow{display:grid;grid-template-columns:42px 1fr auto;align-items:center;gap:10px;padding:8px 10px;
  border:1px solid var(--ma-line);border-radius:8px;background:rgba(255,255,255,.014);cursor:pointer}
.ma-qrow:hover,.ma-qrow:focus-visible{border-color:rgba(124,108,255,.5);background:rgba(124,108,255,.07);outline:none}
.ma-qno{font-family:var(--ma-mono);font-size:10px;color:var(--ma-dim);letter-spacing:.04em;text-align:center}
.ma-qmain{min-width:0}
.ma-qmain b{display:block;font-size:12.5px;font-weight:600;color:#e6eaf5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ma-qmain small{display:block;margin-top:2px;font-size:10.5px;color:var(--ma-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ma-quse{font-size:10.5px;color:var(--ma-dim);white-space:nowrap}
.ma-qrow:hover .ma-quse{color:#b9b1ff}
.ma-qempty{padding:26px 10px;text-align:center;color:var(--ma-dim);font-size:11.5px}
.ma-qform{border:1px dashed var(--ma-line-2);border-radius:9px;padding:10px 11px;margin-bottom:10px;background:rgba(255,255,255,.02)}
.ma-qform-text{height:120px;min-height:90px;padding:8px 9px;line-height:1.6;resize:vertical;font-family:inherit}
.ma-qform-foot{display:flex;align-items:center;gap:7px}
.ma-qform-foot .ma-hint{margin-right:auto}
.ma-form-error{color:var(--ma-danger);font-size:11px;margin:2px 0 8px}
.ma-qfoot{display:flex;align-items:center;gap:8px;padding:8px 18px 12px;border-top:1px solid var(--ma-line);
  color:var(--ma-dim);font-size:10.5px}
.ma-qfoot .ma-btn{margin-left:auto}

/* ---------- 评委席与客观测试 ---------- */
.ma-field-note{display:block;margin-top:4px;color:var(--ma-dim);font-size:10.5px;line-height:1.45}
.ma-judge-pick{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 11px;border:1px solid var(--ma-line);
  border-radius:10px;background:var(--ma-panel-2)}
.ma-judge-copy{display:flex;flex-direction:column;gap:2px;min-width:220px;flex:1}
.ma-judge-copy strong{font-size:12px;font-weight:600}
.ma-judge-copy small{color:var(--ma-dim);font-size:10.5px;line-height:1.45}
.ma-judge-pick .ma-select{min-width:210px;max-width:340px}
.ma-test-badge{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 6px;border-radius:5px;
  border:1px solid var(--ma-line-2);font-size:9.5px;white-space:nowrap;flex:0 0 auto;font-family:var(--ma-mono)}
.ma-test-badge[data-s="pass"]{color:#0b7a55;border-color:rgba(14,159,110,.36);background:#e9f8f1}
.ma-test-badge[data-s="fail"]{color:#a3283f;border-color:rgba(214,69,93,.36);background:#fdecef}
.ma-test-badge[data-s="error"],.ma-test-badge[data-s="invalid"]{color:#8a5a10;border-color:rgba(183,121,31,.34);background:#fff8e8}
.ma-test-badge[data-s="pending"],.ma-test-badge[data-s="running"]{color:var(--ma-muted)}
.ma-judge-panel{padding:14px 16px;display:flex;flex-direction:column;gap:11px}
.ma-judge-head{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.ma-judge-icon{width:27px;height:27px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;
  color:var(--ma-accent);background:rgba(79,109,245,.1);border:1px solid rgba(79,109,245,.22)}
.ma-judge-head h2{margin:0;font-size:13px;display:flex;align-items:center;gap:7px}
.ma-judge-ref{font-size:9.5px;font-weight:500;color:var(--ma-dim);border:1px solid var(--ma-line);border-radius:5px;padding:1px 5px}
.ma-judge-meta{margin-left:auto;display:flex;gap:10px;flex-wrap:wrap;color:var(--ma-dim);font-size:10.5px}
.ma-judge-summary{border:1px solid var(--ma-line);border-radius:10px;padding:10px 12px;background:var(--ma-panel-2)}
.ma-judge-summary p{margin:0;font-size:12px;line-height:1.65;color:var(--ma-text)}
.ma-judge-flags{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}
.ma-judge-flag{font-size:10px;color:var(--ma-muted);border:1px solid var(--ma-line);border-radius:99px;padding:2px 7px;background:var(--ma-panel)}
.ma-judge-flag[data-ok="1"]{color:#0b7a55;border-color:rgba(14,159,110,.3);background:#e9f8f1}
.ma-judge-table{table-layout:fixed;min-width:860px}
.ma-judge-table th:first-child,.ma-judge-table td:first-child{width:280px}
.ma-judge-table td{vertical-align:top}
.ma-judge-table .ma-judge-comment{font-size:11px;color:var(--ma-muted);line-height:1.5;word-break:break-word}
.ma-judge-table .ma-judge-comment small{display:block;margin-top:2px;color:var(--ma-warn);font-size:10px}
.ma-judge-rank{font-family:var(--ma-mono);font-size:11.5px;color:var(--ma-text)}
.ma-judge-rank.judge{color:var(--ma-accent)}
.ma-judge-score{font-family:var(--ma-mono);font-size:13px;color:var(--ma-text)}
.ma-judge-note{margin:0;color:var(--ma-dim);font-size:10.5px;line-height:1.55}
.ma-judge-error{display:flex;align-items:center;gap:7px;padding:9px 11px;border:1px solid rgba(214,69,93,.28);
  border-radius:9px;background:#fdecef;color:#a3283f;font-size:11.5px}
.ma-judge-state{display:inline-flex;align-items:center;gap:5px;color:var(--ma-accent);font-size:11px;
  border:1px solid rgba(79,109,245,.3);background:rgba(79,109,245,.08);border-radius:99px;padding:3px 8px}
.ma-judge-state.done{color:#0b7a55;border-color:rgba(14,159,110,.3);background:#e9f8f1}

/* ---------- 浅色主题（默认，唯一主题） ---------- */
.ma-root{
  --ma-bg:#f5f7fb; --ma-panel:#ffffff; --ma-panel-2:#f7f9fd; --ma-panel-3:#eef2f9;
  --ma-line:rgba(22,35,58,.10); --ma-line-2:rgba(22,35,58,.18);
  --ma-text:#1b2437; --ma-muted:#58637a; --ma-dim:#647086;
  --ma-accent:#4a63e8; --ma-accent-2:#6d4fd8; --ma-good:#0e9f6e; --ma-warn:#b7791f; --ma-bad:#d6455d;
  color-scheme:light;
  background:
    radial-gradient(900px 480px at 8% -6%, rgba(79,109,245,.10), transparent 62%),
    radial-gradient(760px 420px at 96% -10%, rgba(124,92,240,.08), transparent 60%),
    linear-gradient(180deg,#f8faff 0%,#f4f6fb 42%,#f4f6fb 100%);
}
.ma-root ::-webkit-scrollbar-thumb{background:rgba(22,35,58,.18)}
.ma-root ::-webkit-scrollbar-thumb:hover{background:rgba(22,35,58,.3)}
.ma-panel{background:#fff;box-shadow:0 16px 40px -32px rgba(23,37,66,.28)}
.ma-logo::after{border-color:rgba(255,255,255,.92);border-right-color:transparent}
.ma-pill{background:#fff}
.ma-btn{background:#fff;color:#2b3650}
.ma-btn:hover{background:#f1f4fb;border-color:rgba(22,35,58,.24)}
.ma-btn-primary{background:linear-gradient(135deg,#4a63e8,#6d4fd8);border-color:transparent;color:#fff;
  box-shadow:0 10px 22px -12px rgba(79,109,245,.8)}
.ma-btn-primary:hover{background:linear-gradient(135deg,#5470f0,#7a5de2);border-color:transparent}
.ma-btn-ghost{background:transparent;color:var(--ma-muted)}
.ma-btn-ghost:hover{color:var(--ma-text);background:#eef2f9}
.ma-btn-danger{color:#b32c44;border-color:rgba(214,69,93,.35);background:#fdf1f3}
.ma-btn-danger:hover{background:#fbe3e7}
.ma-textarea{background:#fff;border-color:rgba(22,35,58,.16)}
.ma-input,.ma-select,.ma-price input{background:#fff;border-color:rgba(22,35,58,.14)}
.ma-textarea:focus,.ma-input:focus,.ma-select:focus{box-shadow:0 0 0 3px rgba(79,109,245,.12)}
.ma-chip{background:#fff;color:#5a657c}
.ma-chip[data-on="1"]{background:#edf1ff;color:#3346c9;border-color:rgba(79,109,245,.5)}
.ma-chip[data-on="1"] em{color:#4c5fd0}
.ma-chip em.warn{color:#a86a12}
.ma-step{background:#fff}
.ma-tag{background:#f3f6fc;color:#66728a}
.ma-tag.live{color:#0b7a55;border-color:rgba(14,159,110,.35);background:#e9f8f1}
.ma-tag.arch{color:#3b4fc4;border-color:rgba(79,109,245,.35);background:#eef2ff}
.ma-card{background:#fff}
.ma-card[data-status="error"],.ma-card[data-status="aborted"]{border-color:rgba(214,69,93,.35)}
.ma-card[data-rank="1"]{border-color:rgba(205,150,40,.55);box-shadow:0 0 0 1px rgba(205,150,40,.14),0 18px 36px -30px rgba(23,37,66,.3)}
.ma-rank-badge{background:#e8edf8;color:#3c4a66}
.ma-metrics{background:#f8fafd}
.ma-answer-text{color:#2a3448}
.ma-reason{border-color:rgba(124,92,240,.22);background:#f7f4ff;color:#5b4f8e}
.ma-reason summary{color:#6a58b8}
.ma-reason pre{color:#564a86}
.ma-skel i{background:linear-gradient(90deg,#eef2f9,#e2e8f4,#eef2f9);background-size:200% 100%}
.ma-error{color:#a3283f;background:#fdf1f3;border-color:rgba(214,69,93,.22)}
.ma-answer,.ma-score{background:#fff}
.ma-score-val{color:#3346c9}
.ma-weight{background:#f6f8fd}
.ma-table tbody tr:hover{background:#f7f9fe}
.ma-medal{background:#e8edf8;color:#4a5872}
.ma-medal.g1{background:linear-gradient(140deg,#ffdf8a,#eda23a);color:#3a2a05}
.ma-medal.g2{background:linear-gradient(140deg,#eef2fa,#b3c0d6);color:#31405c}
.ma-medal.g3{background:linear-gradient(140deg,#f0c7a4,#c98a58);color:#3a2410}
.ma-medal.pending{background:transparent;border-color:rgba(22,35,58,.2);color:#98a2b6}
.ma-composite{color:#2a3550}
.ma-scrim{background:rgba(18,28,48,.35)}
.ma-drawer{background:#fff;box-shadow:-20px 0 60px -40px rgba(17,28,50,.4)}
.ma-tabs .ma-tab{color:#66728a}
.ma-tab:hover{background:#f1f4fb}
.ma-tab[data-on="1"]{color:#3346c9;background:#eef2ff;border-color:rgba(79,109,245,.35)}
.ma-run-row{background:#fbfcff}
.ma-run-row:hover{background:#f5f8ff}
.ma-modal-scrim{background:rgba(18,28,48,.4)}
.ma-modal{background:#fff;box-shadow:0 40px 90px -50px rgba(17,28,50,.5)}
.ma-rowline{background:#f9fbff}
.ma-switch{background:rgba(22,35,58,.2)}
.ma-switch::after{background:#fff;box-shadow:0 1px 3px rgba(17,28,50,.3)}
.ma-toast{background:#fff;box-shadow:0 18px 40px -26px rgba(17,28,50,.4)}
.ma-banner{color:#8a5a10;border-color:rgba(183,121,31,.28);background:#fff8e8}
.ma-kv span{background:#f7f9fd}
.ma-no{color:#3b4fc4;border-color:rgba(79,109,245,.38);background:#eef2ff}
.ma-no.small{color:#66728a;background:#f4f7fc}
.ma-pos{color:#4b5875;background:#f3f6fc}
.ma-icon-btn:hover:not(:disabled){background:#f0f3fa}
.ma-chip-no{color:#4c5fd0;background:#fff}
.ma-md,.ma-md-table td{color:#2a3448}
.ma-md h1,.ma-md h2,.ma-md h3,.ma-md h4{color:#172033}
.ma-md a{color:#3d5bd9}
.ma-md strong{color:#0f1728}
.ma-md code{background:#eef2ff;color:#3346c9}
.ma-md blockquote{background:#f7f5ff;color:#5a4f86;border-left-color:#b9a8f5}
.ma-md-table th{background:#f3f6fc;color:#5b667d}
.ma-md hr{border-color:rgba(22,35,58,.12)}
.ma-code{background:#f7f9fd;border-color:rgba(22,35,58,.12)}
.ma-code-head{background:#eef3fa;color:#66728a}
.ma-code-copy:hover{background:#e4eaf5;color:#1b2437}
.ma-code code{color:#26324a}
.ma-focus{background:radial-gradient(1200px 600px at 50% -10%,#ffffff 0%,#f7f9fd 55%,#f2f5fb 100%)}
.ma-focus-head,.ma-focus .ma-card-foot{background:rgba(255,255,255,.86)}
.ma-focus::before{background:radial-gradient(900px 340px at 50% 0,rgba(79,109,245,.07),transparent 70%)}
.ma-think{background:#f8faff}
.ma-think-item{background:#fff}
.ma-think-tag{color:#5b48b0;border-color:rgba(124,92,240,.32);background:#f1ecff}
.ma-qchip{background:#fff}
.ma-qchip[data-on="1"]{background:#eef2ff;color:#3346c9;border-color:rgba(79,109,245,.45)}
.ma-qchip[data-on="1"] em{color:#4c5fd0}
.ma-qrow{background:#fff}
.ma-qrow:hover,.ma-qrow:focus-visible{background:#f4f7ff;border-color:rgba(79,109,245,.42)}
.ma-qmain b{color:#1b2437}
.ma-qrow:hover .ma-quse{color:#4054c8}
.ma-qform{background:#f9fbff}
.ma-form-error{color:#b32c44}
.ma-qfoot{background:#fbfcff}
.ma-card-actions{background:#fbfcff}
.ma-card[data-rank="1"] .ma-rank-badge{color:#3a2a05}
.ma-rank-head{background:#fbfcff}
.ma-drawer-head,.ma-modal-head{background:#fff}
.ma-toast[data-kind="error"]{color:#a3283f}
.ma-toast[data-kind="ok"]{border-color:rgba(14,159,110,.35)}
.ma-hint kbd{background:#f7f9fd}
.ma-empty{color:#58637a}

@media (max-width:820px){
  .ma-root{padding:14px 12px 40px}
  .ma-composer-row{flex-direction:column}
  .ma-composer-side{width:100%;flex-direction:row;align-items:center;justify-content:space-between}
  .ma-composer-side .ma-btn-primary{height:34px;min-width:140px}
  .ma-pills{width:100%;margin-left:0}
  .ma-grid{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){
  .ma-root *{animation-duration:.001s!important;transition-duration:.001s!important}
}
`;

    function ensureStyles() {
      if (typeof document === "undefined") return;
      if (document.getElementById("dsh-model-arena-style")) return;
      const style = document.createElement("style");
      style.id = "dsh-model-arena-style";
      style.textContent = CSS;
      document.head.appendChild(style);
    }

/* ================= 10-components.js ================= */
/* ------------------------------ 基础组件 ------------------------------ */

    const ICONS = {
      play: "M8 5.5v13l10-6.5z",
      stop: "M7 7h10v10H7z",
      grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
      archive: "M4 5h16v4H4zM6 9v10h12V9M10 13h4",
      gear: "M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM19.4 15a7.7 7.7 0 000-6l1.6-1.2-1.8-3.1-2 .8a7.6 7.6 0 00-2.6-1.5L14.2 2h-4.4l-.4 2a7.6 7.6 0 00-2.6 1.5l-2-.8L3 7.8 4.6 9a7.7 7.7 0 000 6L3 16.2l1.8 3.1 2-.8a7.6 7.6 0 002.6 1.5l.4 2h4.4l.4-2a7.6 7.6 0 002.6-1.5l2 .8 1.8-3.1z",
      plus: "M12 5v14M5 12h14",
      trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
      download: "M12 4v11M7 11l5 5 5-5M4 20h16",
      close: "M6 6l12 12M18 6L6 18",
      check: "M4 12l5 5L20 6",
      refresh: "M20 12a8 8 0 11-2.4-5.7M20 4v5h-5",
      alert: "M12 3l9 16H3zM12 9v5M12 17.5v.5",
      spark: "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z",
      key: "M14 7a4 4 0 10-3.5 6H12l1 1v2h2v2h2l2-2v-3l-2-2h-2.5",
      external: "M14 4h6v6M20 4l-8 8M18 14v6H4V6h6",
      chevron: "M9 6l6 6-6 6",
      clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
      coin: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v10M9.5 9.5h5M9.5 14.5h5",
      eye: "M2.5 12s3.7-6.5 9.5-6.5S21.5 12 21.5 12 17.8 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
      eyeOff: "M4 4l16 16M10.6 6.2A10 10 0 0112 6c5.8 0 9.5 6 9.5 6a17 17 0 01-3.4 3.9M6.6 8.2C3.9 10 2.5 12 2.5 12S6.2 18.5 12 18.5c1.2 0 2.4-.2 3.4-.7M9.9 9.9a3 3 0 004.2 4.2",
      expand: "M9 4H4v5M15 4h5v5M15 20h5v-5M9 20H4v-5",
      minus: "M5 12h14",
      grip: "M8 9h8M8 12h8M8 15h8",
      up: "M12 19V5M6 11l6-6 6 6",
      down: "M12 5v14M6 13l6 6 6-6",
      copy: "M9 9h9v9H9zM6 15H4V4h11v2",
      book: "M4 5.5A2.5 2.5 0 016.5 3H20v18H6.5A2.5 2.5 0 014 18.5zM4 17.5h16M8 7h8M8 10.5h5",
      judge: "M12 3v18M5 7h14M8 21h8M7 7l-4 7h8zM17 7l-4 7h8z",
      test: "M9 3h6M10 3v6l-4.5 8A2 2 0 007.3 20h9.4a2 2 0 001.8-3L14 9V3M7 13h10",
    };

    function Icon({ name, size = 15 }) {
      const d = ICONS[name] || ICONS.grid;
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: name === "play" || name === "grid" || name === "spark" ? "currentColor" : "none",
          stroke: "currentColor",
          strokeWidth: name === "play" || name === "grid" || name === "spark" ? 0 : 1.7,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
          style: { flex: "0 0 auto" },
        },
        h("path", { d }),
      );
    }

    function Btn({ variant = "default", tiny = false, icon, children, ...rest }) {
      const cls = ["ma-btn"];
      if (variant === "primary") cls.push("ma-btn-primary");
      if (variant === "danger") cls.push("ma-btn-danger");
      if (variant === "ghost") cls.push("ma-btn-ghost");
      if (tiny) cls.push("ma-btn-tiny");
      return h("button", { type: "button", ...rest, className: `${cls.join(" ")} ${rest.className || ""}` },
        icon ? h(Icon, { name: icon, size: tiny ? 12 : 14 }) : null,
        children,
      );
    }

    function StatusDot({ status, label }) {
      const text =
        label ||
        ({ running: "作答中", ok: "已完成", error: "失败", aborted: "已中止", pending: "排队" }[status] || status);
      return h("span", { className: "ma-status", "data-s": status }, h("i", { className: "ma-dot" }), text);
    }

    /** 受控但允许中间态的数字输入：失焦或回车才提交，避免每按一个键就发请求。 */
    function PriceInput({ value, onCommit, placeholder = "—", title }) {
      const [draft, setDraft] = useState(value === null || value === undefined ? "" : String(value));
      useEffect(() => {
        setDraft(value === null || value === undefined ? "" : String(value));
      }, [value]);
      const commit = () => {
        const trimmed = String(draft).trim();
        if (!trimmed) {
          if (value !== null) onCommit(null);
          return;
        }
        const num = Number(trimmed);
        if (!Number.isFinite(num) || num < 0) {
          setDraft(value === null || value === undefined ? "" : String(value));
          return;
        }
        if (num !== value) onCommit(num);
      };
      return h("input", {
        value: draft,
        inputMode: "decimal",
        placeholder,
        title,
        onChange: (e) => setDraft(e.target.value),
        onBlur: commit,
        onKeyDown: (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        },
      });
    }

    function Empty({ title, children, actions }) {
      return h("div", { className: "ma-empty" },
        h("h3", null, title),
        h("p", null, children),
        actions ? h("div", { className: "ma-actions" }, actions) : null,
      );
    }

/* ================= 15-markdown.js ================= */
/* ------------------------------ 多类型答卷渲染 ------------------------------ */

    /**
     * 轻量 Markdown 渲染：标题 / 列表 / 表格 / 代码块 / 引用 / 链接 / 行内代码。
     * 不用 dangerouslySetInnerHTML，全部走 React 节点，答卷里出现 HTML 也不会被执行。
     * 流式过程中由调用方降级成纯文本，避免每个 delta 都重新解析整篇。
     */

    function mdInline(text, base) {
      const nodes = [];
      const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]+\]\([^)\s]+\))/g;
      let last = 0;
      let match;
      let index = 0;
      while ((match = re.exec(text))) {
        if (match.index > last) nodes.push(text.slice(last, match.index));
        const token = match[0];
        if (token.startsWith("`")) {
          nodes.push(h("code", { key: `${base}-c${index}` }, token.slice(1, -1)));
        } else if (token.startsWith("**")) {
          nodes.push(h("strong", { key: `${base}-b${index}` }, token.slice(2, -2)));
        } else {
          const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
          nodes.push(
            h(
              "a",
              { key: `${base}-a${index}`, href: link[2], target: "_blank", rel: "noreferrer noopener" },
              link[1],
            ),
          );
        }
        last = match.index + token.length;
        index += 1;
      }
      if (last < text.length) nodes.push(text.slice(last));
      return nodes;
    }

    function CodeBlock({ lang, code, label }) {
      const [copied, setCopied] = useState(false);
      return h(
        "div",
        { className: "ma-code" },
        h(
          "div",
          { className: "ma-code-head" },
          h("span", null, label || lang || "code"),
          h(
            "button",
            {
              type: "button",
              className: "ma-code-copy",
              onClick: () => {
                try {
                  navigator.clipboard?.writeText(code);
                } catch {
                  /* 剪贴板不可用就算了 */
                }
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              },
            },
            copied ? "已复制" : "复制",
          ),
        ),
        h("pre", null, h("code", null, code)),
      );
    }

    const MD_TABLE_ROW = /^\s*\|.*\|\s*$/;
    const MD_TABLE_SEP = /^\s*\|?[\s:-]+\|[\s:|-]*$/;
    const MD_BLOCK_START = /^(```|#{1,4}\s|>\s?|\s*[-*+]\s+|\s*\d+[.)]\s+|---|\*\*\*)/;

    function renderMarkdown(text) {
      const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
      const out = [];
      let i = 0;
      let key = 0;

      while (i < lines.length) {
        const line = lines[i];

        if (/^```/.test(line)) {
          const lang = line.slice(3).trim();
          const buffer = [];
          i += 1;
          while (i < lines.length && !/^```/.test(lines[i])) {
            buffer.push(lines[i]);
            i += 1;
          }
          i += 1;
          out.push(h(CodeBlock, { key: key++, lang, code: buffer.join("\n") }));
          continue;
        }

        if (!line.trim()) {
          i += 1;
          continue;
        }

        const heading = /^(#{1,4})\s+(.*)$/.exec(line);
        if (heading) {
          const level = Math.min(4, heading[1].length);
          out.push(h(`h${level}`, { key: key++ }, mdInline(heading[2], `h${key}`)));
          i += 1;
          continue;
        }

        if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
          out.push(h("hr", { key: key++ }));
          i += 1;
          continue;
        }

        if (/^\s*>\s?/.test(line)) {
          const buffer = [];
          while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
            buffer.push(lines[i].replace(/^\s*>\s?/, ""));
            i += 1;
          }
          out.push(
            h("blockquote", { key: key++ }, h("p", null, mdInline(buffer.join("\n"), `q${key}`))),
          );
          continue;
        }

        if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
          const ordered = /^\s*\d+[.)]\s+/.test(line);
          const pattern = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/;
          const items = [];
          while (i < lines.length && pattern.test(lines[i])) {
            items.push(lines[i].replace(pattern, ""));
            i += 1;
          }
          const tag = ordered ? "ol" : "ul";
          out.push(
            h(
              tag,
              { key: key++ },
              items.map((item, index) => h("li", { key: index }, mdInline(item, `li${key}-${index}`))),
            ),
          );
          continue;
        }

        if (MD_TABLE_ROW.test(line) && i + 1 < lines.length && MD_TABLE_SEP.test(lines[i + 1])) {
          const cells = (row) =>
            row
              .replace(/^\s*\|/, "")
              .replace(/\|\s*$/, "")
              .split("|")
              .map((cell) => cell.trim());
          const header = cells(line);
          i += 2;
          const rows = [];
          while (i < lines.length && MD_TABLE_ROW.test(lines[i])) {
            rows.push(cells(lines[i]));
            i += 1;
          }
          out.push(
            h(
              "div",
              { key: key++, className: "ma-md-table" },
              h(
                "table",
                null,
                h(
                  "thead",
                  null,
                  h("tr", null, header.map((cell, index) => h("th", { key: index }, mdInline(cell, `th${key}-${index}`)))),
                ),
                h(
                  "tbody",
                  null,
                  rows.map((row, rowIndex) =>
                    h(
                      "tr",
                      { key: rowIndex },
                      row.map((cell, cellIndex) =>
                        h("td", { key: cellIndex }, mdInline(cell, `td${key}-${rowIndex}-${cellIndex}`)),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          );
          continue;
        }

        const buffer = [line];
        i += 1;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !MD_BLOCK_START.test(lines[i]) &&
          !MD_TABLE_ROW.test(lines[i])
        ) {
          buffer.push(lines[i]);
          i += 1;
        }
        out.push(h("p", { key: key++ }, mdInline(buffer.join("\n"), `p${key}`)));
      }

      return out;
    }

    /** 答卷渲染：JSON 高亮兜底 + Markdown；流式中降级纯文本。 */
    function RichText({ text, streaming }) {
      const value = String(text || "");
      const trimmed = value.trim();

      if (!streaming && trimmed && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
        try {
          const parsed = JSON.parse(trimmed);
          return h(CodeBlock, { lang: "json", code: JSON.stringify(parsed, null, 2), label: "JSON" });
        } catch {
          /* 不是合法 JSON，按 Markdown 走 */
        }
      }

      if (streaming) {
        return h("pre", { className: "ma-stream" }, value, h("span", { className: "ma-caret" }));
      }

      return h("div", { className: "ma-md" }, renderMarkdown(value));
    }

/* ================= 20-cards.js ================= */
/* ------------------------------ 题目与选题 ------------------------------ */

    function Composer({ open, onToggle, draft, setDraft, models, selected, setSelected, running, onStart, onStop, onOpenModels, onOpenBank, onSaveCurrent, bankCount, preview }) {
      const enabled = models.filter((m) => m.enabled) || [];
      const groups = [];
      for (const model of enabled) {
        let group = groups.find((g) => g.label === model.providerLabel);
        if (!group) {
          group = { label: model.providerLabel, models: [] };
          groups.push(group);
        }
        group.models.push(model);
      }
      const unpriced = selected
        .map((key) => models.find((m) => m.key === key))
        .filter((m) => m && !m.priced).length;

      const toggle = (key) => {
        const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
        if (draft.judgeKey === key) setDraft({ ...draft, judgeKey: "" });
        setSelected(next);
      };

      if (!open) {
        return h(
          "section",
          { className: "ma-panel ma-composer" },
          h(
            "div",
            { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
            h("span", { className: "ma-tag" }, "本题"),
            h(
              "div",
              {
                style: {
                  flex: "1",
                  minWidth: "200px",
                  color: "#3d4a63",
                  fontSize: "12.5px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                },
                title: draft.question,
              },
              draft.question || "（还没写题目）",
            ),
            h("span", { className: "ma-kv" }, h("span", null, h("b", null, selected.length), " 个模型")),
            h(Btn, { tiny: true, icon: "refresh", onClick: onToggle }, "改题 / 换模型"),
          ),
        );
      }

      return h(
        "section",
        { className: "ma-panel ma-composer" },
        h(
          "div",
          { className: "ma-qhead" },
          h("span", { className: "ma-qlabel" }, "题目"),
          h(
            Btn,
            { tiny: true, variant: "ghost", icon: "book", onClick: onOpenBank, title: "从题库选题，也可以加题" },
            `题库${bankCount ? ` · ${bankCount}` : ""}`,
          ),
          h(
            Btn,
            { tiny: true, variant: "ghost", icon: "plus", disabled: !draft.question.trim(), onClick: onSaveCurrent },
            "存为题目",
          ),
          h("span", { className: "ma-qhint" }, "选题和加题都在题库里；选中题目会填进下面的题目框"),
        ),
        h(
          "div",
          { className: "ma-composer-row" },
          h("textarea", {
            className: "ma-textarea",
            value: draft.question,
            placeholder: "把要考同一道题写在这里：可以是一道数学题、一段代码需求、一份写作任务……\nCtrl / ⌘ + Enter 直接开考。",
            onChange: (e) => setDraft({ ...draft, question: e.target.value }),
            onKeyDown: (e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                onStart();
              }
            },
          }),
          h(
            "div",
            { className: "ma-composer-side" },
            h(
              "div",
              { className: "ma-hint" },
              `${draft.question.length} 字 · 约 ${Math.max(1, Math.round(draft.question.length / 1.6))} tokens / 模型`,
            ),
            running
              ? h(Btn, { variant: "danger", onClick: onStop, icon: "stop" }, "中止本场")
              : h(
                  Btn,
                  { variant: "primary", onClick: onStart, disabled: !draft.question.trim() || !selected.length },
                  h("span", null, "开始考试"),
                  h("small", null, draft.judgeKey ? `${selected.length} 名考生 + 1 评委` : `${selected.length} 名考生并排作答`),
                ),
          ),
        ),
        h(
          "div",
          { className: "ma-picker" },
          h(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "8px" } },
            h("span", { className: "ma-group-label" }, "考生 · 模型（按勾选顺序编号）"),
            h(
              "span",
              { style: { marginLeft: "auto", display: "flex", gap: "6px" } },
              h(Btn, { variant: "ghost", tiny: true, onClick: () => setSelected(enabled.filter((m) => m.priced).slice(0, 4).map((m) => m.key)) }, "选前 4 个"),
              h(Btn, { variant: "ghost", tiny: true, onClick: () => setSelected([]) }, "清空"),
            ),
          ),
          groups.length
            ? groups.map((group) =>
                h(
                  "div",
                  { className: "ma-group", key: group.label },
                  h("span", { className: "ma-group-label" }, group.label),
                  group.models.map((model) => {
                    const at = selected.indexOf(model.key);
                    return h(
                      "button",
                      {
                        type: "button",
                        key: model.key,
                        className: "ma-chip",
                        "data-on": at >= 0 ? "1" : "0",
                        title: `${model.provider}/${model.model}${model.priced ? "" : " · 未定价"}`,
                        onClick: () => toggle(model.key),
                      },
                      h("i"),
                      at >= 0 ? h("span", { className: "ma-chip-no" }, String(at + 1).padStart(2, "0")) : null,
                      model.label,
                      h(
                        "em",
                        { className: model.priced ? "" : "warn" },
                        model.priced ? `¥${model.price.in}/${model.price.out}` : "未定价",
                      ),
                    );
                  }),
                ),
              )
            : h("div", { className: "ma-hint", style: { textAlign: "left" } }, "还没有可用模型，点右上角「模型管理」添加。"),
          unpriced > 0
            ? h(
                "div",
                { className: "ma-banner" },
                h(Icon, { name: "alert", size: 14 }),
                h("span", null, `${unpriced} 个所选模型未定价：token 照常计量，但成本只影响参考分，不影响你排的名次。`),
                h(Btn, { variant: "ghost", tiny: true, onClick: onOpenModels }, "去定价"),
              )
            : null,
        ),
        selected.length
          ? h(
              "div",
              { className: "ma-think" },
              h(
                "div",
                { className: "ma-think-title" },
                "思考强度",
                h("span", null, "每个模型独立设置 · 自动 = 不干预"),
              ),
              h(
                "div",
                { className: "ma-think-grid" },
                selected.map((key, index) => {
                  const model = models.find((m) => m.key === key) || {};
                  return h(
                    "label",
                    { className: "ma-think-item", key },
                    h("em", { className: "ma-think-no" }, String(index + 1).padStart(2, "0")),
                    h("span", { title: model.label }, model.label || key),
                    h(
                      "select",
                      {
                        className: "ma-select",
                        "aria-label": `${model.label || key} 的思考强度`,
                        value: draft.thinking?.[key] || "auto",
                        onChange: (e) =>
                          setDraft({ ...draft, thinking: { ...(draft.thinking || {}), [key]: e.target.value } }),
                      },
                      [["auto", "自动"], ["off", "关"], ["low", "低"], ["medium", "中"], ["high", "高"]].map(([value, label]) =>
                        h("option", { value, key: value }, label),
                      ),
                    ),
                  );
                }),
              ),
            )
          : null,
        h(
          "div",
          { className: "ma-judge-pick" },
          h(
            "div",
            { className: "ma-judge-copy" },
            h("strong", null, "评委（可选，不参赛）"),
            h("small", null, "只评最终结果；你提交人评前，评委分数和排序不会显示。"),
          ),
          h(
            "select",
            {
              className: "ma-select",
              "aria-label": "选择评委模型",
              value: draft.judgeKey || "",
              onChange: (e) => setDraft({ ...draft, judgeKey: e.target.value }),
            },
            h("option", { value: "" }, "不设评委"),
            enabled
              .filter((m) => !selected.includes(m.key))
              .map((m) => h("option", { value: m.key, key: m.key }, `${m.label} · ${m.providerLabel}`)),
          ),
        ),
        h(
          "details",
          { className: "ma-adv-wrap" },
          h(
            "summary",
            {
              style: {
                cursor: "pointer",
                color: "var(--ma-dim)",
                fontSize: "11.5px",
                paddingTop: "9px",
                listStyle: "none",
              },
            },
            "高级参数 ▾",
          ),
          h(
            "div",
            { className: "ma-adv" },
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "温度"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 0,
                max: 2,
                step: 0.1,
                value: draft.temperature,
                onChange: (e) => setDraft({ ...draft, temperature: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "maxTokens"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 16,
                max: 200000,
                step: 128,
                value: draft.maxTokens,
                onChange: (e) => setDraft({ ...draft, maxTokens: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "并发"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 1,
                max: 12,
                value: draft.concurrency,
                onChange: (e) => setDraft({ ...draft, concurrency: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "超时（秒）"),
              h("input", {
                className: "ma-input",
                type: "number",
                min: 5,
                max: 1800,
                step: 10,
                value: draft.timeoutSec,
                onChange: (e) => setDraft({ ...draft, timeoutSec: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field grow" },
              h("label", null, "系统提示（可选，对所有模型一致）"),
              h("input", {
                className: "ma-input wide",
                value: draft.system,
                placeholder: "例：你是资深后端工程师，先给结论再给代码。",
                onChange: (e) => setDraft({ ...draft, system: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-field grow" },
              h("label", null, "客观测试命令（可选，答卷写入 answer.md）"),
              h("input", {
                className: "ma-input wide",
                value: draft.testCommand || "",
                placeholder: '例：node -e "const fs=require(\'fs\');..."；只允许 node / python3 / pytest',
                onChange: (e) => setDraft({ ...draft, testCommand: e.target.value }),
              }),
              h("small", { className: "ma-field-note" }, "命令在本机临时目录执行，只跑你信任的题目；失败不会自动改你的名次。"),
            ),
            h(
              "div",
              { className: "ma-field" },
              h("label", null, "场次标题（可选）"),
              h("input", {
                className: "ma-input",
                value: draft.title,
                placeholder: "默认取题目首行",
                onChange: (e) => setDraft({ ...draft, title: e.target.value }),
              }),
            ),
            h(
              "div",
              { className: "ma-adv-note" },
              "同一份题目与系统提示原样发给每个模型；温度、maxTokens、超时一致，只有模型与思考强度不同。",
            ),
          ),
        ),
        preview
          ? h(
              "div",
              { className: "ma-banner", style: { borderColor: "rgba(79,109,245,.3)", background: "#eef2ff", color: "#3346c9" } },
              h(Icon, { name: "spark", size: 14 }),
              h("span", null, "预览模式：出题、排名、存档都真跑，但答卷与用量由本地模拟器生成，不会请求任何模型。"),
            )
          : null,
      );
    }

/* ------------------------------ 答卷卡片 ------------------------------ */

    const pad2 = (value) => String(value).padStart(2, "0");

    const THINKING_LABEL = { auto: "自动", off: "关", low: "低", medium: "中", high: "高" };

    function ObjectiveBadge({ objective, compact = false }) {
      if (!objective) return null;
      const label =
        objective.status === "pass"
          ? "测试通过"
          : objective.status === "fail"
            ? "测试未过"
            : objective.status === "error"
              ? "测试异常"
              : objective.status === "invalid"
                ? "命令无效"
                : "测试中";
      const title = objective.error
        ? `${label}：${objective.error}`
        : `${label}${typeof objective.exitCode === "number" ? ` · exit ${objective.exitCode}` : ""}`;
      return h(
        "span",
        { className: "ma-test-badge", "data-s": objective.status, title },
        h(Icon, { name: "test", size: compact ? 10 : 11 }),
        label,
      );
    }

    function ResultCard({ entry, run, tick, no, position, ranked, anon, revealed, showReference, onReveal, onHide, onMaximize }) {
      const running = entry.status === "running" || entry.status === "pending";
      const startedAt = run?.startedAtMs || 0;
      const elapsed = entry.durationMs || (running && startedAt ? tick - startedAt : null);
      const total = tokensOf(entry.usage);
      const hidden = anon && !revealed;
      const title = hidden ? `模型 ${pad2(no)}` : entry.label;
      const subtitle = hidden ? "身份已隐藏 · 阅后揭晓" : `${entry.provider}/${entry.model}`;

      return h(
        "article",
        { className: "ma-card", "data-status": entry.status, "data-rank": position || "" },
        h(
          "div",
          { className: "ma-card-head" },
          h("span", { className: "ma-no", title: `编号 ${pad2(no)}` }, pad2(no)),
          h(
            "div",
            { className: "ma-card-title" },
            h("b", { title }, title),
            h("small", { title: `${entry.provider}/${entry.model}` }, subtitle),
          ),
          position && ranked ? h("span", { className: "ma-pos", "data-r": position }, `#${position}`) : null,
          entry.thinking && entry.thinking !== "auto"
            ? h("span", { className: "ma-think-tag", title: "本场思考强度" }, `思考·${THINKING_LABEL[entry.thinking] || entry.thinking}`)
            : null,
          h(StatusDot, { status: entry.status }),
          h(ObjectiveBadge, { objective: entry.objective }),
        ),
        h(
          "div",
          { className: "ma-card-actions" },
          anon
            ? h(
                "button",
                {
                  type: "button",
                  className: "ma-icon-btn",
                  title: revealed ? "重新隐藏身份" : "揭晓这个模型是谁",
                  onClick: onReveal,
                },
                h(Icon, { name: revealed ? "eyeOff" : "eye", size: 14 }),
              )
            : null,
          h(
            "button",
            { type: "button", className: "ma-icon-btn", title: "最大化看这份答卷", "aria-label": "最大化", onClick: onMaximize },
            h(Icon, { name: "expand", size: 14 }),
          ),
          h(
            "button",
            { type: "button", className: "ma-icon-btn", title: "从并排视图隐藏这个面板", "aria-label": "隐藏面板", onClick: onHide },
            h(Icon, { name: "minus", size: 14 }),
          ),
        ),
        h(
          "div",
          { className: "ma-metrics" },
          h(
            "div",
            { className: "ma-metric", title: "首字延迟：从请求发出到收到第一个 token" },
            h("span", null, "首字"),
            h("b", { className: entry.latencyMs === null ? "muted" : "" }, entry.latencyMs === null ? (running ? "…" : "—") : dur(entry.latencyMs)),
          ),
          h(
            "div",
            { className: "ma-metric", title: "总用时：从发出请求到流结束" },
            h("span", null, "用时"),
            h("b", null, elapsed === null || elapsed === undefined ? "—" : dur(elapsed)),
          ),
          h(
            "div",
            { className: "ma-metric", title: "输入 / 输出 / 合计 tokens" },
            h("span", null, "tokens"),
            h("b", null, total ? count(total) : running ? "…" : "—"),
          ),
          h(
            "div",
            { className: "ma-metric", title: entry.priced === false ? "未定价" : "按单价折算" },
            h("span", null, "花费"),
            h("b", { className: entry.cost === null ? "muted" : "" }, entry.cost === null ? "未定价" : money(entry.cost)),
          ),
        ),
        h(
          "div",
          { className: "ma-answer" },
          entry.reasoning
            ? h(
                "details",
                { className: "ma-reason", open: running },
                h("summary", null, `思考过程 · ${entry.reasoning.length} 字`),
                h("pre", null, entry.reasoning),
              )
            : null,
          entry.status === "error" || entry.status === "aborted"
            ? h("pre", { className: "ma-error" }, entry.error || "调用失败")
            : entry.output
              ? h(RichText, { text: entry.output, streaming: running })
              : running
                ? h(
                    "div",
                    { className: "ma-skel" },
                    h("i", { style: { width: "76%" } }),
                    h("i", { style: { width: "92%" } }),
                    h("i", { style: { width: "64%" } }),
                    h("i", { style: { width: "84%" } }),
                    h("i", { style: { width: "44%" } }),
                  )
                : h("p", { className: "ma-answer-text", style: { color: "var(--ma-dim)" } }, "（空）"),
          entry.usageSource === "estimated" && entry.status === "ok"
            ? h(
                "div",
                { style: { marginTop: "8px", fontSize: "10.5px", color: "var(--ma-warn)" } },
                "提供方没回 usage，上述 token 为估算值（只影响参考分）",
              )
            : null,
        ),
        h(
          "div",
          { className: "ma-card-foot" },
          showReference
            ? h(
                "span",
                { className: "ma-ref", title: "客观参考分：速度 + 成本 + 完整度加权，不含人工判断，也不决定名次" },
                "参考 ",
                h("b", null, entry.score?.auto === null || entry.score?.auto === undefined ? "—" : entry.score.auto),
              )
            : h("span", { className: "ma-ref muted" }, "参考分已隐藏"),
          h(
            "span",
            { style: { marginLeft: "auto", display: "flex", gap: "6px" } },
            entry.throughput ? h("span", { className: "ma-auto" }, h("b", null, entry.throughput.toFixed(1)), " 字/s") : null,
            h(
              Btn,
              {
                tiny: true,
                variant: "ghost",
                icon: "copy",
                disabled: !entry.output,
                onClick: () => {
                  try {
                    navigator.clipboard?.writeText(entry.output || "");
                  } catch {
                    /* 忽略 */
                  }
                },
              },
              "复制",
            ),
          ),
        ),
      );
    }

/* ------------------------------ 手动排名表 ------------------------------ */

    function RankTable({ run, rows, anon, revealedMap, showReference, weights, numbers, ranked, onReveal, onReorder, onMaximize }) {
      const [dragKey, setDragKey] = useState(null);
      const [overIndex, setOverIndex] = useState(-1);
      const canRank = rows.length > 1;
      const usable = weights || {};

      const commit = (keys) => {
        if (typeof onReorder === "function") onReorder(keys);
      };

      const move = (from, to) => {
        if (to < 0 || to >= rows.length || from === to) return;
        const keys = rows.map((row) => row.key);
        const [picked] = keys.splice(from, 1);
        keys.splice(to, 0, picked);
        commit(keys);
      };

      const drop = (target) => {
        if (!dragKey) return;
        const from = rows.findIndex((row) => row.key === dragKey);
        if (from < 0) return;
        const keys = rows.map((row) => row.key);
        const [picked] = keys.splice(from, 1);
        keys.splice(target, 0, picked);
        setDragKey(null);
        setOverIndex(-1);
        commit(keys);
      };

      return h(
        "section",
        { className: "ma-panel ma-rank" },
        h(
          "div",
          { className: "ma-rank-head" },
          h("h2", null, "本场排名", h("span", { className: "ma-rank-hint" }, "拖拽行，名次由你定")),
          h(
            "div",
            { className: "ma-weights" },
            showReference
              ? [
                  ["速度", usable.speed],
                  ["成本", usable.cost],
                  ["完整", usable.completeness],
                ].map(([label, value]) =>
                  h(
                    "span",
                    { className: "ma-weight", key: label },
                    label,
                    " ",
                    h("b", null, Math.round((value ?? 0) * 100)),
                    "%",
                  ),
                )
              : h("span", { className: "ma-weight" }, "参考分已隐藏"),
          ),
        ),
        h(
          "div",
          { className: "ma-table-wrap" },
          h(
            "table",
            { className: "ma-table ma-rank-table" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                h("th", { style: { width: "34px" } }, ""),
                h("th", { style: { width: "58px" } }, "名次"),
                h("th", { style: { width: "52px" } }, "编号"),
                h("th", null, "模型"),
                h("th", null, "参考分"),
                h("th", null, "首字"),
                h("th", null, "用时"),
                h("th", null, "tokens"),
                h("th", null, "花费"),
                h("th", { style: { width: "104px" } }, "调序 / 揭秘"),
              ),
            ),
            h(
              "tbody",
              null,
              rows.map((entry, index) => {
                const position = index + 1;
                const medalClass = position === 1 ? "g1" : position === 2 ? "g2" : position === 3 ? "g3" : "";
                const hidden = anon && !revealedMap[entry.key];
                const no = numbers?.[entry.key] || index + 1;
                return h(
                  "tr",
                  {
                    key: entry.key,
                    className: "ma-rank-row",
                    draggable: canRank,
                    "data-drag": dragKey === entry.key ? "1" : "0",
                    "data-over": overIndex === index ? "1" : "0",
                    onDragStart: (e) => {
                      setDragKey(entry.key);
                      e.dataTransfer.effectAllowed = "move";
                      try {
                        e.dataTransfer.setData("text/plain", entry.key);
                      } catch {
                        /* 忽略 */
                      }
                    },
                    onDragOver: (e) => {
                      if (!dragKey) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      setOverIndex(index);
                    },
                    onDragLeave: () => setOverIndex((prev) => (prev === index ? -1 : prev)),
                    onDrop: (e) => {
                      e.preventDefault();
                      drop(index);
                    },
                    onDragEnd: () => {
                      setDragKey(null);
                      setOverIndex(-1);
                    },
                  },
                  h(
                    "td",
                    { className: "ma-drag-cell", title: canRank ? "拖拽这一行调整名次" : "" },
                    h(Icon, { name: "grip", size: 14 }),
                  ),
                  h(
                    "td",
                    null,
                    ranked
                      ? h("span", { className: `ma-medal ${medalClass}` }, position)
                      : h("span", { className: "ma-medal pending" }, "·"),
                  ),
                  h("td", { className: "num" }, h("span", { className: "ma-no small" }, pad2(no))),
                  h(
                    "td",
                    null,
                    h(
                      "div",
                      { className: "model" },
                      h(
                        "div",
                        { style: { minWidth: 0 } },
                        h("b", null, hidden ? `模型 ${pad2(no)}` : entry.label),
                        h("small", { title: `${entry.provider}/${entry.model}` }, hidden ? "身份已隐藏" : `${entry.provider}/${entry.model}`),
                        entry.objective ? h(ObjectiveBadge, { objective: entry.objective, compact: true }) : null,
                      ),
                    ),
                  ),
                  h(
                    "td",
                    null,
                    showReference
                      ? h("span", { className: "ma-composite" }, entry.score?.auto ?? "—")
                      : h("span", { style: { color: "var(--ma-dim)" } }, "—"),
                  ),
                  h("td", { className: "num" }, entry.latencyMs ? dur(entry.latencyMs) : "—"),
                  h("td", { className: "num" }, dur(entry.durationMs)),
                  h("td", { className: "num" }, count(tokensOf(entry.usage))),
                  h("td", { className: "num" }, money(entry.cost)),
                  h(
                    "td",
                    null,
                    h(
                      "div",
                      { className: "ma-row-tools" },
                      h(
                        "button",
                        { type: "button", className: "ma-icon-btn", title: "上移一位", disabled: index === 0, onClick: () => move(index, index - 1) },
                        h(Icon, { name: "up", size: 12 }),
                      ),
                      h(
                        "button",
                        { type: "button", className: "ma-icon-btn", title: "下移一位", disabled: index === rows.length - 1, onClick: () => move(index, index + 1) },
                        h(Icon, { name: "down", size: 12 }),
                      ),
                      anon
                        ? h(
                            "button",
                            {
                              type: "button",
                              className: "ma-icon-btn",
                              title: revealedMap[entry.key] ? "重新隐藏" : "揭秘",
                              onClick: () => onReveal(entry.key),
                            },
                            h(Icon, { name: revealedMap[entry.key] ? "eyeOff" : "eye", size: 12 }),
                          )
                        : null,
                      h(
                        "button",
                        { type: "button", className: "ma-icon-btn", title: "最大化", onClick: () => onMaximize(entry.key) },
                        h(Icon, { name: "expand", size: 12 }),
                      ),
                    ),
                  ),
                );
              }),
              rows.length === 0
                ? h("tr", null, h("td", { colSpan: 10 }, h("div", { className: "ma-empty" }, "还没有成绩")))
                : null,
            ),
          ),
        ),
        h(
          "p",
          { className: "ma-note" },
          ranked
            ? "名次由你拖拽 / ↑↓ 决定，松手即落档；参考分只作对照，不参与排位。"
            : "尚未手动排名，当前按编号顺序；拖动任意一行即开始计名次。参考分只作对照。",
        ),
      );
    }
/* ------------------------------ 评委席 ------------------------------ */

    function JudgePanel({ run, rows, anon, revealedMap, numbers }) {
      const judge = run?.judge;
      if (!judge || judge.sealed !== false) return null;
      const result = judge.result || null;
      const byKey = new Map((result?.entries || []).map((e) => [e.key, e]));
      const judgeRank = new Map((result?.order || []).map((key, index) => [key, index + 1]));
      const humanRank = new Map((rows || []).map((entry, index) => [entry.key, index + 1]));
      const topHuman = (rows || []).find((entry) => humanRank.get(entry.key) === 1) || null;
      const topJudge = (result?.order || [])[0] || null;
      const topMatch = Boolean(topHuman && topJudge && topHuman.key === topJudge);
      const nameOf = (entry) => {
        if (!entry) return "—";
        const hidden = anon && !revealedMap?.[entry.key];
        return hidden ? `模型 ${pad2(numbers?.[entry.key] || 0)}` : entry.label;
      };
      const confidence = { high: "高", medium: "中", low: "低" }[result?.confidence] || "中";

      return h(
        "section",
        { className: "ma-panel ma-judge-panel" },
        h(
          "div",
          { className: "ma-judge-head" },
          h("span", { className: "ma-judge-icon" }, h(Icon, { name: "judge", size: 16 })),
          h("h2", null, "评委席", h("span", { className: "ma-judge-ref" }, "参考，不改名次")),
          h(
            "div",
            { className: "ma-judge-meta" },
            h("span", null, judge.label || judge.key),
            h("span", null, `置信 ${confidence}`),
            typeof judge.cost === "number" ? h("span", null, `评委成本 ${money(judge.cost)}`) : null,
            h("span", null, judge.usage ? `${count(tokensOf(judge.usage))} tokens` : "—"),
          ),
        ),
        judge.status !== "done"
          ? h(
              "div",
              { className: "ma-judge-error" },
              h(Icon, { name: "alert", size: 14 }),
              h("span", null, `评委未完成：${judge.error || judge.status}`),
            )
          : h(
              "div",
              { className: "ma-judge-body" },
              h(
                "div",
                { className: "ma-judge-summary" },
                h("p", null, result?.summary || "（评委没有写总评）"),
                h(
                  "div",
                  { className: "ma-judge-flags" },
                  h("span", { className: "ma-judge-flag", "data-ok": topMatch ? "1" : "0" }, topMatch ? "评委第一与你一致" : "评委第一与你不同"),
                  h("span", { className: "ma-judge-flag" }, `你的人评第一：${nameOf(topHuman)}`),
                  h("span", { className: "ma-judge-flag" }, `评委第一：${nameOf((rows || []).find((e) => e.key === topJudge))}`),
                ),
              ),
              h(
                "div",
                { className: "ma-table-wrap" },
                h(
                  "table",
                  { className: "ma-table ma-judge-table" },
                  h(
                    "thead",
                    null,
                    h(
                      "tr",
                      null,
                      h("th", null, "考生"),
                      h("th", { style: { width: "72px" } }, "你的人评"),
                      h("th", { style: { width: "72px" } }, "评委排序"),
                      h("th", { style: { width: "72px" } }, "评委分"),
                      h("th", { style: { width: "82px" } }, "客观测试"),
                      h("th", null, "评委评语"),
                    ),
                  ),
                  h(
                    "tbody",
                    null,
                    (rows || []).map((entry) => {
                      const judged = byKey.get(entry.key) || null;
                      const hRank = humanRank.get(entry.key) || null;
                      const jRank = judgeRank.get(entry.key) || null;
                      return h(
                        "tr",
                        { key: entry.key },
                        h(
                          "td",
                          null,
                          h(
                            "div",
                            { className: "model" },
                            h(
                              "div",
                              { style: { minWidth: 0 } },
                              h("b", null, nameOf(entry)),
                              h("small", null, `${entry.provider}/${entry.model}`),
                            ),
                          ),
                        ),
                        h("td", { className: "num" }, h("span", { className: "ma-judge-rank" }, hRank ? `#${hRank}` : "—")),
                        h("td", { className: "num" }, h("span", { className: "ma-judge-rank judge" }, jRank ? `#${jRank}` : "—")),
                        h("td", { className: "num" }, h("b", { className: "ma-judge-score" }, judged?.total ?? "—")),
                        h("td", null, h(ObjectiveBadge, { objective: entry.objective, compact: true })),
                        h(
                          "td",
                          { className: "ma-judge-comment", title: judged?.comment || "" },
                          judged?.comment || "—",
                          judged?.risks ? h("small", null, `风险：${judged.risks}`) : null,
                        ),
                      );
                    }),
                  ),
                ),
              ),
              h(
                "p",
                { className: "ma-judge-note" },
                "评委只看到匿名最终答卷与客观测试，不看模型身份、用时、花费，也不看你的排名；评委结果不计入冠军、胜场和跨场总榜。",
              ),
            ),
      );
    }

/* ------------------------------ 单卡最大化 ------------------------------ */

    function FocusPanel({ entry, no, position, ranked, anon, revealed, showReference, total, onReveal, onPrev, onNext, hasPrev, hasNext, onClose }) {
      const hidden = anon && !revealed;
      const running = entry.status === "running" || entry.status === "pending";

      useEffect(() => {
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
          document.body.style.overflow = previous;
        };
      }, []);
      return h(
        "section",
        { className: "ma-panel ma-focus" },
        h(
          "div",
          { className: "ma-focus-head" },
          h("span", { className: "ma-no" }, pad2(no)),
          h(
            "div",
            { className: "ma-card-title" },
            h("b", null, hidden ? `模型 ${pad2(no)}` : entry.label),
            h("small", null, hidden ? "身份已隐藏 · 阅后揭晓" : `${entry.provider}/${entry.model}`),
          ),
          position && ranked ? h("span", { className: "ma-pos", "data-r": position }, `#${position}`) : null,
          entry.thinking && entry.thinking !== "auto"
            ? h("span", { className: "ma-think-tag" }, `思考·${THINKING_LABEL[entry.thinking] || entry.thinking}`)
            : null,
          h(StatusDot, { status: entry.status }),
          h(ObjectiveBadge, { objective: entry.objective }),
          h(
            "div",
            { className: "ma-focus-nav" },
            anon
              ? h(
                  Btn,
                  { tiny: true, variant: "ghost", icon: revealed ? "eyeOff" : "eye", onClick: onReveal },
                  revealed ? "匿名" : "揭秘",
                )
              : null,
            h(Btn, { tiny: true, variant: "ghost", icon: "up", disabled: !hasPrev, onClick: onPrev }, "上一个"),
            h(Btn, { tiny: true, variant: "ghost", icon: "down", disabled: !hasNext, onClick: onNext }, "下一个"),
            h(Btn, { tiny: true, icon: "close", onClick: onClose }, "退出"),
          ),
        ),
        h(
          "div",
          { className: "ma-metrics" },
          h('div', { className: "ma-metric" }, h("span", null, "首字"), h("b", null, entry.latencyMs === null ? (running ? "…" : "—") : dur(entry.latencyMs))),
          h('div', { className: "ma-metric" }, h("span", null, "用时"), h("b", null, dur(entry.durationMs))),
          h('div', { className: "ma-metric" }, h("span", null, "tokens"), h("b", null, total ? count(total) : "—")),
          h(
            'div',
            { className: "ma-metric" },
            h("span", null, "花费"),
            h("b", { className: entry.cost === null ? "muted" : "" }, entry.cost === null ? "未定价" : money(entry.cost)),
          ),
        ),
        h(
          "div",
          { className: "ma-focus-body" },
          entry.reasoning
            ? h(
                "details",
                { className: "ma-reason", open: running },
                h("summary", null, `思考过程 · ${entry.reasoning.length} 字`),
                h("pre", null, entry.reasoning),
              )
            : null,
          entry.status === "error" || entry.status === "aborted"
            ? h("pre", { className: "ma-error" }, entry.error || "调用失败")
            : entry.output
              ? h(RichText, { text: entry.output, streaming: running })
              : running
                ? h("div", { className: "ma-skel" }, h("i", { style: { width: "72%" } }), h("i", { style: { width: "90%" } }), h("i", { style: { width: "58%" } }))
                : h("p", { className: "ma-answer-text", style: { color: "var(--ma-dim)" } }, "（空）"),
        ),
        h(
          "div",
          { className: "ma-card-foot" },
          showReference
            ? h("span", { className: "ma-ref" }, "参考 ", h("b", null, entry.score?.auto ?? "—"))
            : h("span", { className: "ma-ref muted" }, "参考分已隐藏"),
          entry.throughput ? h("span", { className: "ma-auto" }, h("b", null, entry.throughput.toFixed(1)), " 字/s") : null,
          h(
            "span",
            { style: { marginLeft: "auto" } },
            h(
              Btn,
              {
                tiny: true,
                variant: "ghost",
                icon: "copy",
                disabled: !entry.output,
                onClick: () => {
                  try {
                    navigator.clipboard?.writeText(entry.output || "");
                  } catch {
                    /* 忽略 */
                  }
                },
              },
              "复制完整答卷",
            ),
          ),
        ),
      );
    }

/* ================= 30-modals.js ================= */
/* ------------------------------ 存档抽屉 ------------------------------ */

    function ArchiveDrawer({ archived, leaderboard, onOpen, onDelete, onExport, onClose }) {
      const [tab, setTab] = useState("runs");
      return h(
        "div",
        { className: "ma-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "aside",
          { className: "ma-drawer", role: "dialog", "aria-label": "存档与总榜" },
          h(
            "div",
            { className: "ma-drawer-head" },
            h("h2", null, "存档 · 总榜"),
            h("span", { className: "ma-tag" }, `${archived.length} 场`),
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-drawer-body" },
            h(
              "div",
              { className: "ma-tabs" },
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "runs" ? "1" : "0", onClick: () => setTab("runs") }, "本机存档"),
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "board" ? "1" : "0", onClick: () => setTab("board") }, "跨场总榜"),
            ),
            tab === "runs"
              ? archived.length
                ? archived.map((run) =>
                    h(
                      "div",
                      { className: "ma-run-row", key: run.id },
                      h(
                        "div",
                        { className: "ma-run-top" },
                        h("b", { title: run.title }, run.title || "未命名"),
                        h("span", null, clock(run.startedAt)),
                      ),
                      h(
                        "div",
                        { className: "ma-run-meta" },
                        run.champion
                          ? h("span", null, "冠军 ", h("b", null, run.champion.label), run.champion.composite !== null ? `（${run.champion.composite}）` : "")
                          : h("span", null, "无有效名次"),
                        h("span", null, "· ", h("b", null, run.modelCount), " 模型", run.failedCount ? `（${run.failedCount} 失败）` : ""),
                        h("span", null, "· ", h("b", null, count(run.totals?.tokens)), " tokens"),
                        h("span", null, "· ", h("b", null, money(run.totals?.cost))),
                        run.judge
                          ? h("span", null, "· 评委", h("b", null, run.judge.sealed ? "封存" : "已揭晓"))
                          : null,
                      ),
                      h(
                        "div",
                        { className: "ma-run-actions" },
                        h(Btn, { tiny: true, onClick: () => onOpen(run.id) }, "查看答卷"),
                        h(Btn, { tiny: true, variant: "ghost", onClick: () => onExport(run.id, "md") }, "导出 MD"),
                        h(Btn, { tiny: true, variant: "ghost", onClick: () => onExport(run.id, "csv") }, "导出 CSV"),
                        h(
                          Btn,
                          { tiny: true, variant: "danger", icon: "trash", onClick: () => onDelete(run.id) },
                          "删除",
                        ),
                      ),
                    ),
                  )
                : h(Empty, { title: "还没有存档" }, "每场考试结束后会自动落档到本机，最近 200 场。")
              : leaderboard.length
                ? h(
                    "div",
                    { className: "ma-table-wrap" },
                    h(
                      "table",
                      { className: "ma-table", style: { minWidth: "0", fontSize: "11.5px" } },
                      h(
                        "thead",
                        null,
                        h(
                          "tr",
                          null,
                          h("th", null, "#"),
                          h("th", null, "模型"),
                          h("th", null, "冠军"),
                          h("th", null, "场次"),
                          h("th", null, "胜率"),
                          h("th", null, "均分"),
                          h("th", null, "均成本"),
                        ),
                      ),
                      h(
                        "tbody",
                        null,
                        leaderboard.map((row, index) =>
                          h(
                            "tr",
                            { key: row.key },
                            h("td", null, h("span", { className: `ma-medal ${index === 0 ? "g1" : index === 1 ? "g2" : index === 2 ? "g3" : ""}` }, index + 1)),
                            h(
                              "td",
                              null,
                              h("b", { style: { fontSize: "12px" } }, row.label),
                              h(
                                "div",
                                {
                                  title: `${row.provider}/${row.model}`,
                                  style: {
                                    color: "var(--ma-dim)",
                                    fontSize: "9.5px",
                                    fontFamily: "var(--ma-mono)",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    maxWidth: "168px",
                                  },
                                },
                                `${row.provider}/${row.model}`,
                              ),
                            ),
                            h("td", { className: "num" }, row.wins),
                            h("td", { className: "num" }, row.runs),
                            h("td", { className: "num" }, `${row.winRate}%`),
                            h("td", { className: "num" }, row.avgComposite ?? "—"),
                            h("td", { className: "num" }, money(row.avgCost)),
                          ),
                        ),
                      ),
                    ),
                    h(
                      "p",
                      { className: "ma-note", style: { padding: "10px 0 0" } },
                      "按你手动排出的名次折算胜场（第 1 名记 1 胜），再按参考均分排；只统计已结束的场次。改权重不回算历史分。",
                    ),
                  )
                : h(Empty, { title: "总榜还是空的" }, "跑够几场之后，这里会按你排出的胜场与参考均分排长期名次。"),
          ),
        ),
      );
    }

/* ------------------------------ 模型管理 ------------------------------ */

    function Switch({ on, onClick, title }) {
      return h("button", {
        type: "button",
        className: "ma-switch",
        "data-on": on ? "1" : "0",
        "aria-pressed": on ? "true" : "false",
        title: title || (on ? "已启用" : "已停用"),
        onClick,
      });
    }

    function ModelsModal({ models, hasLlm, busy, onToggle, onPrice, onAdd, onDelete, onTest, onClose }) {
      const [tab, setTab] = useState("dsh");
      const [form, setForm] = useState({ label: "", provider: "", baseUrl: "", model: "", apiKey: "", priceIn: "", priceOut: "" });
      const dshModels = models.filter((m) => m.source === "dsh");
      const customModels = models.filter((m) => m.source === "custom");

      const submit = async () => {
        if (!form.baseUrl.trim() || !form.model.trim()) return;
        const ok = await onAdd({
          label: form.label,
          provider: form.provider,
          baseUrl: form.baseUrl,
          model: form.model,
          apiKey: form.apiKey,
          price: {
            in: form.priceIn === "" ? null : Number(form.priceIn),
            out: form.priceOut === "" ? null : Number(form.priceOut),
          },
        });
        if (ok) setForm({ label: "", provider: "", baseUrl: "", model: "", apiKey: "", priceIn: "", priceOut: "" });
      };

      const row = (model) =>
        h(
          "div",
          { className: "ma-rowline", key: model.key },
          h(Switch, { on: model.enabled, onClick: () => onToggle(model) }),
          h(
            "div",
            { className: "grow" },
            h("b", null, model.label),
            h("small", { title: `${model.provider}/${model.model}` }, `${model.providerLabel} · ${model.model}${model.endpoint ? ` · ${model.endpoint}` : ""}`),
          ),
          model.source === "custom" && !model.hasKey
            ? h("span", { className: "ma-tag", style: { color: "var(--ma-warn)", borderColor: "rgba(246,198,103,.35)" } }, "无 Key")
            : null,
          h(
            "div",
            { className: "ma-price", title: "单价：元 / 百万 token（留空 = 未定价，成本不参与排名）" },
            h("span", { className: "ma-price-tag" }, "入"),
            h(PriceInput, { value: model.price?.in ?? null, onCommit: (v) => onPrice(model, "in", v), title: "输入价 / 百万 token" }),
            h("span", { className: "ma-price-tag" }, "出"),
            h(PriceInput, { value: model.price?.out ?? null, onCommit: (v) => onPrice(model, "out", v), title: "输出价 / 百万 token" }),
            h("span", { className: "ma-price-tag" }, "元/M"),
          ),
          model.source === "custom"
            ? h(
                "div",
                { style: { display: "flex", gap: "6px" } },
                h(Btn, { tiny: true, variant: "ghost", icon: "refresh", disabled: busy === model.key, onClick: () => onTest(model) }, "测试"),
                h(Btn, { tiny: true, variant: "ghost", icon: "trash", onClick: () => onDelete(model) }),
              )
            : h(Btn, { tiny: true, variant: "ghost", icon: "refresh", disabled: busy === model.key, onClick: () => onTest(model) }, "测试"),
        );

      return h(
        "div",
        { className: "ma-modal-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "div",
          { className: "ma-modal", role: "dialog", "aria-label": "模型管理" },
          h(
            "div",
            { className: "ma-modal-head" },
            h("h2", null, "模型管理"),
            h("span", { className: "ma-tag" }, `${models.length} 个`),
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-modal-body" },
            h(
              "div",
              { className: "ma-tabs" },
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "dsh" ? "1" : "0", onClick: () => setTab("dsh") }, `DSH 已有模型 · ${dshModels.length}`),
              h("button", { type: "button", className: "ma-tab", "data-on": tab === "custom" ? "1" : "0", onClick: () => setTab("custom") }, `自定义端点 · ${customModels.length}`),
            ),
            tab === "dsh"
              ? h(
                  "div",
                  null,
                  hasLlm
                    ? null
                    : h(
                        "div",
                        { className: "ma-banner", style: { marginBottom: "10px" } },
                        h(Icon, { name: "alert", size: 14 }),
                        h("span", null, "当前 profile 没有可用的模型服务（llm）。去 DSH 设置里加 provider，或直接用右边的自定义端点。"),
                      ),
                  dshModels.length
                    ? dshModels.map(row)
                    : h(Empty, { title: "DSH 侧还没有模型" }, "在 DSH 设置 → 模型里配好服务商后，这里会自动出现；也可以切到「自定义端点」直接填 baseUrl。"),
                  h(
                    "p",
                    { className: "ma-note", style: { padding: "10px 0 0" } },
                    "单价只用于本页折算成本，不会改变 DSH 的计费；留空即视为未定价，该模型的成本不参与排名。",
                  ),
                )
              : h(
                  "div",
                  null,
                  h(
                    "div",
                    { className: "ma-form-grid" },
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "显示名"),
                      h("input", { className: "ma-input", value: form.label, placeholder: "例：自建 Qwen3-32B", onChange: (e) => setForm({ ...form, label: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "提供方标签"),
                      h("input", { className: "ma-input", value: form.provider, placeholder: "例：内网 vLLM", onChange: (e) => setForm({ ...form, provider: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "模型 ID"),
                      h("input", { className: "ma-input", value: form.model, placeholder: "qwen3-32b", onChange: (e) => setForm({ ...form, model: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "输入价 ¥/M（可空）"),
                      h("input", { className: "ma-input", value: form.priceIn, inputMode: "decimal", placeholder: "2", onChange: (e) => setForm({ ...form, priceIn: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "输出价 ¥/M（可空）"),
                      h("input", { className: "ma-input", value: form.priceOut, inputMode: "decimal", placeholder: "8", onChange: (e) => setForm({ ...form, priceOut: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field grow" },
                      h("label", null, "Base URL（OpenAI 兼容；可写 …/v1 或完整 …/chat/completions）"),
                      h("input", { className: "ma-input wide", value: form.baseUrl, placeholder: "https://api.deepseek.com/v1", onChange: (e) => setForm({ ...form, baseUrl: e.target.value }) }),
                    ),
                    h(
                      "div",
                      { className: "ma-field grow" },
                      h("label", null, "API Key（明文存本机，只在本机使用）"),
                      h("input", { className: "ma-input wide", type: "password", value: form.apiKey, placeholder: "sk-…（本地 Ollama 可留空）", onChange: (e) => setForm({ ...form, apiKey: e.target.value }) }),
                    ),
                  ),
                  h(
                    "div",
                    { style: { display: "flex", gap: "8px", marginBottom: "14px" } },
                    h(Btn, { variant: "primary", icon: "plus", onClick: submit, disabled: !form.baseUrl.trim() || !form.model.trim() }, "添加并立即可用"),
                    h(
                      Btn,
                      {
                        variant: "ghost",
                        onClick: () =>
                          setForm({ label: "本地 Ollama", provider: "本机", baseUrl: "http://127.0.0.1:11434/v1", model: "qwen2.5:7b", apiKey: "", priceIn: "0", priceOut: "0" }),
                      },
                      "填入本地 Ollama 示例",
                    ),
                  ),
                  h("div", { className: "ma-section-title" }, "已添加"),
                  customModels.length
                    ? customModels.map(row)
                    : h(Empty, { title: "还没有自定义端点" }, "填好 baseUrl 与模型 ID 就能用，不需要重启 DSH；Key 只保存在本机 arena.json。"),
                ),
          ),
        ),
      );
    }

/* ------------------------------ 设置 ------------------------------ */

    const bankCat = (question) => {
      const text = `${question.type || ""} ${question.title || ""}`;
      if (/3D|Three|WebGPU|体素/i.test(text)) return "3D";
      if (/SVG/i.test(text)) return "SVG";
      if (/网站|前后端|官网/i.test(text)) return "网站";
      if (/游戏/i.test(text)) return "游戏";
      return "动画";
    };

    const BANK_CATS = [
      ["all", "全部"],
      ["3D", "3D"],
      ["网站", "网站"],
      ["SVG", "SVG"],
      ["动画", "动画"],
      ["游戏", "游戏"],
      ["mine", "我的"],
    ];

    function BankModal({ bank, busy, seed, onPick, onAdd, onDelete, onClose }) {
      const [query, setQuery] = useState("");
      const [filter, setFilter] = useState("all");
      const [error, setError] = useState("");
      const [saving, setSaving] = useState(false);
      const [form, setForm] = useState(
        seed
          ? { title: String(seed).split("\n")[0].slice(0, 40), type: "自定义", prompt: seed, testCommand: "" }
          : null,
      );

      useEffect(() => {
        const onKey = (e) => {
          if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [onClose]);

      const questions = bank?.questions || [];
      const keyword = query.trim().toLowerCase();
      const list = questions.filter((q) => {
        const cat = q.source === "custom" ? "mine" : bankCat(q);
        if (filter !== "all" && cat !== filter) return false;
        if (!keyword) return true;
        return `${q.title} ${q.type} ${q.prompt}`.toLowerCase().includes(keyword);
      });

      const submit = async () => {
        if (!form.title.trim() || !form.prompt.trim()) {
          setError("标题和题面都要填。");
          return;
        }
        setSaving(true);
        setError("");
        const result = await onAdd({ title: form.title, type: form.type, prompt: form.prompt, testCommand: form.testCommand || "" });
        setSaving(false);
        if (result?.ok) {
          setForm(null);
        } else {
          setError(result?.error || "保存失败");
        }
      };

      return h(
        "div",
        { className: "ma-modal-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "div",
          { className: "ma-modal ma-bank", role: "dialog", "aria-label": "题库" },
          h(
            "div",
            { className: "ma-modal-head" },
            h("h2", null, "题库"),
            h("span", { className: "ma-tag" }, `${bank?.total ?? "…"} 道`),
            bank ? h("span", { className: "ma-tag" }, `内置 ${bank.builtin} · 自建 ${bank.custom}`) : null,
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-modal-body" },
            h(
              "div",
              { className: "ma-bank-tools" },
              h("input", {
                className: "ma-input",
                placeholder: "搜题目、类型或题面关键词",
                value: query,
                onChange: (e) => setQuery(e.target.value),
              }),
              h(
                Btn,
                { tiny: true, variant: form ? "ghost" : "primary", icon: form ? "close" : "plus", onClick: () => {
                  setError("");
                  setForm(form ? null : { title: "", type: "", prompt: "", testCommand: "" });
                } },
                form ? "收起" : "新增题目",
              ),
            ),
            h(
              "div",
              { className: "ma-qfilter" },
              BANK_CATS.map(([value, label]) =>
                h(
                  "button",
                  {
                    type: "button",
                    key: value,
                    className: "ma-qchip",
                    "data-on": filter === value ? "1" : "0",
                    onClick: () => setFilter(value),
                  },
                  label,
                  value === "all"
                    ? h("em", null, questions.length)
                    : value === "mine"
                      ? h("em", null, questions.filter((q) => q.source === "custom").length)
                      : null,
                ),
              ),
            ),
            form
              ? h(
                  "div",
                  { className: "ma-qform" },
                  h(
                    "div",
                    { className: "ma-form-grid" },
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "标题"),
                      h("input", {
                        className: "ma-input",
                        value: form.title,
                        placeholder: "例：用三句话解释 CAP",
                        onChange: (e) => setForm({ ...form, title: e.target.value }),
                      }),
                    ),
                    h(
                      "div",
                      { className: "ma-field" },
                      h("label", null, "类型"),
                      h("input", {
                        className: "ma-input",
                        value: form.type,
                        placeholder: "3D / 网站 / SVG / 问答",
                        onChange: (e) => setForm({ ...form, type: e.target.value }),
                      }),
                    ),
                    h(
                      "div",
                      { className: "ma-field", style: { gridColumn: "1/-1" } },
                      h("label", null, "题面（会原样发给每个模型）"),
                      h("textarea", {
                        className: "ma-input ma-qform-text",
                        value: form.prompt,
                        placeholder: "把完整题目贴在这里，支持多行。",
                        onChange: (e) => setForm({ ...form, prompt: e.target.value }),
                      }),
                    ),
                    h(
                      "div",
                      { className: "ma-field", style: { gridColumn: "1/-1" } },
                      h("label", null, "客观测试命令（可选）"),
                      h("input", {
                        className: "ma-input",
                        value: form.testCommand || "",
                        placeholder: '例：node -e "const fs=require(\'fs\');..."；答卷会写成 answer.md',
                        onChange: (e) => setForm({ ...form, testCommand: e.target.value }),
                      }),
                    ),
                  ),
                  error ? h("div", { className: "ma-form-error" }, error) : null,
                  h(
                    "div",
                    { className: "ma-qform-foot" },
                    h("span", { className: "ma-hint" }, `${form.prompt.length} 字`),
                    h(Btn, { tiny: true, variant: "ghost", onClick: () => setForm(null) }, "取消"),
                    h(Btn, { tiny: true, variant: "primary", disabled: saving, onClick: submit }, saving ? "保存中…" : "保存到题库"),
                  ),
                )
              : null,
            !bank && busy
              ? h("div", { className: "ma-qempty" }, "题库加载中…")
              : list.length
                ? h(
                    "div",
                    { className: "ma-qlist" },
                    list.map((q) =>
                      h(
                        "div",
                        {
                          className: "ma-qrow",
                          key: q.id,
                          role: "button",
                          tabIndex: 0,
                          title: "用这道题",
                          onClick: () => onPick(q),
                          onKeyDown: (e) => {
                            if (e.key === "Enter" || e.key === " ") onPick(q);
                          },
                        },
                        h("span", { className: "ma-qno" }, q.source === "custom" ? "自建" : String(q.no || "").padStart(2, "0")),
                        h(
                          "div",
                          { className: "ma-qmain" },
                          h("b", null, q.title),
                          h("small", null, `${q.type || "未分类"}${q.date ? ` · ${q.date}` : ""} · ${q.prompt.length} 字${q.testCommand ? " · 含测试" : ""}`),
                        ),
                        q.source === "custom"
                          ? h(
                              Btn,
                              {
                                tiny: true,
                                variant: "ghost",
                                icon: "trash",
                                title: "删除这道自建题",
                                onClick: (e) => {
                                  e.stopPropagation();
                                  onDelete(q);
                                },
                              },
                            )
                          : h("span", { className: "ma-quse" }, "用这道 →"),
                      ),
                    ),
                  )
                : h("div", { className: "ma-qempty" }, bank ? "没有匹配的题目，换个关键词或自己加一道。" : "题库没加载出来，稍后再试。"),
          ),
          h(
            "div",
            { className: "ma-qfoot" },
            h("span", null, "选中题目会填进题目框；考生仍在出题区勾选。"),
            h(Btn, { tiny: true, variant: "ghost", onClick: onClose }, "关闭"),
          ),
        ),
      );
    }

    function SettingsModal({ settings, onSave, onClose, storage }) {
      const [draft, setDraft] = useState({
        weights: { ...settings.weights },
        maxTokens: settings.maxTokens,
        temperature: settings.temperature,
        concurrency: settings.concurrency,
        timeoutSec: Math.round((settings.timeoutMs || 180000) / 1000),
        defaultAnonymous: settings.defaultAnonymous !== false,
        showReference: settings.showReference !== false,
      });
      const [saving, setSaving] = useState(false);
      const weightKeys = [
        ["speed", "速度"],
        ["cost", "成本"],
        ["completeness", "完整度"],
      ];
      const sum = weightKeys.reduce((acc, [key]) => acc + Number(draft.weights[key] || 0), 0);

      const save = async () => {
        setSaving(true);
        try {
          await onSave({
            weights: draft.weights,
            maxTokens: Number(draft.maxTokens),
            temperature: Number(draft.temperature),
            concurrency: Number(draft.concurrency),
            timeoutMs: Number(draft.timeoutSec) * 1000,
            defaultAnonymous: draft.defaultAnonymous,
            showReference: draft.showReference,
          });
        } finally {
          setSaving(false);
        }
      };

      return h(
        "div",
        { className: "ma-modal-scrim", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          "div",
          { className: "ma-modal", role: "dialog", "aria-label": "擂台设置", style: { width: "min(620px,96vw)" } },
          h(
            "div",
            { className: "ma-modal-head" },
            h("h2", null, "擂台设置"),
            h(Btn, { variant: "ghost", tiny: true, icon: "close", onClick: onClose }),
          ),
          h(
            "div",
            { className: "ma-modal-body" },
            h("div", { className: "ma-section-title" }, "参考分权重（只影响参考分，不决定名次）"),
            weightKeys.map(([key, label]) =>
              h(
                "div",
                { key, style: { display: "flex", alignItems: "center", gap: "12px", marginBottom: "10px" } },
                h("span", { style: { width: "70px", fontSize: "11.5px", color: "var(--ma-muted)" } }, label),
                h("input", {
                  className: "ma-slider",
                  type: "range",
                  min: 0,
                  max: 100,
                  step: 5,
                  value: Math.round((draft.weights[key] || 0) * 100),
                  style: { "--fill": `${Math.round((draft.weights[key] || 0) * 100)}%` },
                  onChange: (e) => setDraft({ ...draft, weights: { ...draft.weights, [key]: Number(e.target.value) / 100 } }),
                }),
                h("span", { className: "ma-score-val" }, Math.round((draft.weights[key] || 0) * 100)),
              ),
            ),
            h(
              "p",
              { className: "ma-note", style: { padding: "2px 0 8px" } },
              `当前合计 ${Math.round(sum * 100)}%；实际计算时按可用指标归一。名次始终由你在排名表里拖拽决定，参考分不参与排位。`,
            ),
            h("div", { className: "ma-section-title" }, "阅卷方式"),
            h(
              "div",
              { className: "ma-switch-row" },
              h(
                "div",
                { className: "ma-switch-copy" },
                h("b", null, "新场次默认盲评"),
                h("span", null, "模型先按编号隐藏身份，看完答卷再逐个揭秘；随时可在本场顶部关掉。"),
              ),
              h("button", {
                type: "button",
                className: "ma-switch",
                "data-on": draft.defaultAnonymous ? "1" : "0",
                "aria-label": "默认盲评",
                onClick: () => setDraft({ ...draft, defaultAnonymous: !draft.defaultAnonymous }),
              }),
            ),
            h(
              "div",
              { className: "ma-switch-row" },
              h(
                "div",
                { className: "ma-switch-copy" },
                h("b", null, "显示参考分"),
                h("span", null, "在卡片与排名表里展示速度 / 成本 / 完整度的客观折算分；关掉后只看你的名次。"),
              ),
              h("button", {
                type: "button",
                className: "ma-switch",
                "data-on": draft.showReference ? "1" : "0",
                "aria-label": "显示参考分",
                onClick: () => setDraft({ ...draft, showReference: !draft.showReference }),
              }),
            ),
            h("div", { className: "ma-section-title" }, "默认参数"),
            h(
              "div",
              { className: "ma-form-grid" },
              h("div", { className: "ma-field" }, h("label", null, "温度"), h("input", { className: "ma-input", type: "number", min: 0, max: 2, step: 0.1, value: draft.temperature, onChange: (e) => setDraft({ ...draft, temperature: e.target.value }) })),
              h("div", { className: "ma-field" }, h("label", null, "maxTokens"), h("input", { className: "ma-input", type: "number", min: 16, max: 200000, value: draft.maxTokens, onChange: (e) => setDraft({ ...draft, maxTokens: e.target.value }) })),
              h("div", { className: "ma-field" }, h("label", null, "并发"), h("input", { className: "ma-input", type: "number", min: 1, max: 12, value: draft.concurrency, onChange: (e) => setDraft({ ...draft, concurrency: e.target.value }) })),
              h("div", { className: "ma-field" }, h("label", null, "超时（秒）"), h("input", { className: "ma-input", type: "number", min: 5, max: 1800, step: 10, value: draft.timeoutSec, onChange: (e) => setDraft({ ...draft, timeoutSec: e.target.value }) })),
            ),
            h("div", { className: "ma-section-title" }, "本机存档"),
            h(
              "div",
              { className: "ma-kv" },
              h("span", null, "目录 ", h("b", null, storage?.dir || "—")),
            ),
            h(
              "div",
              { style: { display: "flex", gap: "8px", marginTop: "16px", justifyContent: "flex-end" } },
              h(Btn, { variant: "ghost", onClick: onClose }, "取消"),
              h(Btn, { variant: "primary", onClick: save, disabled: saving, icon: "check" }, saving ? "保存中…" : "保存"),
            ),
          ),
        ),
      );
    }

/* ================= 40-page.js ================= */
/* ------------------------------ 主页面 ------------------------------ */

    const DEFAULT_DRAFT = {
      question: "",
      thinking: {},
      system: "",
      title: "",
      questionId: "",
      judgeKey: "",
      testCommand: "",
      temperature: 0.7,
      maxTokens: 2048,
      concurrency: 4,
      timeoutSec: 180,
    };

    function readSaved() {
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch {
        return null;
      }
    }

    function mergeEntries(previous, incoming) {
      const map = new Map((previous || []).map((e) => [e.key, e]));
      return (incoming || []).map((entry) => {
        const old = map.get(entry.key) || {};
        const output = (entry.output || "").length >= (old.output || "").length ? entry.output || "" : old.output || "";
        const reasoning =
          (entry.reasoning || "").length >= (old.reasoning || "").length ? entry.reasoning || "" : old.reasoning || "";
        return { ...old, ...entry, output, reasoning };
      });
    }

    function orderKeys(run) {
      const entries = run?.entries || [];
      const known = new Set(entries.map((e) => e.key));
      const order = (Array.isArray(run?.order) ? run.order : []).filter((key) => known.has(key));
      const seen = new Set(order);
      return [...order, ...entries.filter((e) => !seen.has(e.key)).map((e) => e.key)];
    }

    function orderedEntries(run) {
      const map = new Map((run?.entries || []).map((e) => [e.key, e]));
      return orderKeys(run)
        .map((key, index) => {
          const entry = map.get(key);
          return entry ? { ...entry, manualRank: index + 1 } : null;
        })
        .filter(Boolean);
    }

    function RailIcon({ size }) {
      const px = Number(size) || 18;
      return h(
        "svg",
        { width: px, height: px, viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true" },
        h("path", {
          d: "M6 20v-7M12 20V5M18 20v-4",
          stroke: "currentColor",
          strokeWidth: 1.9,
          strokeLinecap: "round",
        }),
        h("path", {
          d: "M3.5 20h17",
          stroke: "currentColor",
          strokeWidth: 1.5,
          strokeLinecap: "round",
          opacity: 0.6,
        }),
      );
    }

    function ArenaPage() {
      const saved = useMemo(readSaved, []);
      const preview = typeof window !== "undefined" && window.__MA_PREVIEW__ === true;

      const [boot, setBoot] = useState(null);
      const [bootError, setBootError] = useState("");
      const [draft, setDraft] = useState({ ...DEFAULT_DRAFT, ...(saved?.draft || {}) });
      const [selected, setSelected] = useState(Array.isArray(saved?.selected) ? saved.selected : []);
      const [run, setRun] = useState(null);
      const [archivedRun, setArchivedRun] = useState(null);
      const [running, setRunning] = useState(false);
      const [composerOpen, setComposerOpen] = useState(true);
      const [anon, setAnon] = useState(true);
      const [revealed, setRevealed] = useState({});
      const [hidden, setHidden] = useState({});
      const [focusKey, setFocusKey] = useState(null);
      const [modal, setModal] = useState(null);
      const [toast, setToast] = useState(null);
      const [busyKey, setBusyKey] = useState("");
      const [bank, setBank] = useState(null);
      const [bankBusy, setBankBusy] = useState(false);
      const [bankSeed, setBankSeed] = useState("");
      const [judgeBusy, setJudgeBusy] = useState(false);
      const [now, setNow] = useState(Date.now());
      const abortRef = useRef(null);
      const toastSeq = useRef(0);
      const anonTouched = useRef(false);

      const say = useCallback((message, kind = "info") => {
        toastSeq.current += 1;
        setToast({ id: toastSeq.current, message, kind });
      }, []);

      useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(null), 4200);
        return () => clearTimeout(timer);
      }, [toast]);

      const refresh = useCallback(async () => {
        try {
          const data = await api("/state");
          setBoot(data);
          setBootError("");
          setSelected((prev) => {
            const keys = new Set(data.models.map((m) => m.key));
            const kept = prev.filter((key) => keys.has(key));
            if (kept.length) return kept;
            if (prev.length) return kept;
            return data.models
              .filter((m) => m.enabled)
              .slice(0, Math.min(3, data.models.filter((m) => m.enabled).length))
              .map((m) => m.key);
          });
          return data;
        } catch (error) {
          setBootError(String(error?.message || error));
          return null;
        }
      }, []);

      useEffect(() => {
        refresh().then((data) => {
          if (!data) return;
          if (!saved?.draft) {
            setDraft((prev) => ({
              ...prev,
              maxTokens: data.settings.maxTokens,
              temperature: data.settings.temperature,
              concurrency: data.settings.concurrency,
              timeoutSec: Math.round((data.settings.timeoutMs || 180000) / 1000),
            }));
          }
        });
      }, [refresh]);

      const loadBank = useCallback(
        async (force = false) => {
          if (bank && !force) return bank;
          setBankBusy(true);
          try {
            const data = await getQuestions();
            setBank(data);
            return data;
          } catch (error) {
            say(String(error?.message || error), "error");
            return null;
          } finally {
            setBankBusy(false);
          }
        },
        [bank, say],
      );

      const openBank = useCallback(
        (seed = "") => {
          setBankSeed(typeof seed === "string" ? seed : "");
          setModal("bank");
          loadBank();
        },
        [loadBank],
      );

      const pickQuestion = useCallback(
        (question) => {
          setDraft((prev) => ({
            ...prev,
            question: question.prompt,
            title: prev.title && prev.title.trim() ? prev.title : question.title,
            questionId: question.id || "",
            testCommand: question.testCommand || "",
          }));
          setModal(null);
          say(`已载入「${question.title}」`, "ok");
        },
        [say],
      );

      const addBankQuestion = useCallback(
        async (payload) => {
          try {
            const data = await createQuestion(payload);
            setBank((prev) => ({
              questions: [data.question, ...(prev?.questions || [])],
              total: data.total,
              builtin: prev?.builtin ?? 27,
              custom: data.custom,
            }));
            say("已加入题库", "ok");
            return { ok: true };
          } catch (error) {
            return { ok: false, error: String(error?.message || error) };
          }
        },
        [say],
      );

      const removeBankQuestion = useCallback(
        async (question) => {
          if (typeof window !== "undefined" && !window.confirm(`从题库删除「${question.title}」？`)) return;
          try {
            const data = await deleteQuestion(question.id);
            setBank((prev) =>
              prev
                ? {
                    ...prev,
                    questions: prev.questions.filter((q) => q.id !== question.id),
                    total: data.total,
                    custom: data.custom,
                  }
                : prev,
            );
            say("已删除", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      useEffect(() => {
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify({ draft, selected }));
        } catch {
          /* 隐私模式下写不了就算了 */
        }
      }, [draft, selected]);

      useEffect(() => {
        if (!running) return undefined;
        const timer = setInterval(() => setNow(Date.now()), 200);
        return () => clearInterval(timer);
      }, [running]);

      useEffect(() => {
        if (!boot?.settings || anonTouched.current) return;
        setAnon(boot.settings.defaultAnonymous !== false);
      }, [boot?.settings]);

      useEffect(() => {
        if (draft.judgeKey && selected.includes(draft.judgeKey)) {
          setDraft((prev) => ({ ...prev, judgeKey: "" }));
        }
      }, [selected, draft.judgeKey]);

      useEffect(() => {
        const onKey = (e) => {
          if (e.key === "Escape") setFocusKey(null);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);

      const models = boot?.models || [];
      const display = archivedRun || run;

      const patchDisplayEntries = useCallback(
        (mapper) => {
          const apply = (prev) => (prev ? { ...prev, entries: prev.entries.map(mapper) } : prev);
          if (archivedRun) setArchivedRun(apply);
          else setRun(apply);
        },
        [archivedRun],
      );

      const start = useCallback(async () => {
        if (running) return;
        const question = String(draft.question || "").trim();
        if (!question) {
          say("先把题目写上", "error");
          return;
        }
        if (!selected.length) {
          say("至少选一个模型", "error");
          return;
        }
        if (draft.judgeKey && selected.includes(draft.judgeKey)) {
          say("评委不能同时参赛，请换一个评委或取消该考生", "error");
          return;
        }
        setArchivedRun(null);
        setComposerOpen(false);
        setRunning(true);
        setNow(Date.now());
        const skeleton = selected.map((key) => {
          const model = models.find((m) => m.key === key) || {};
          return {
            key,
            label: model.label || key,
            provider: model.provider || "",
            providerLabel: model.providerLabel || "",
            model: model.model || "",
            source: model.source || "dsh",
            status: "running",
            output: "",
            reasoning: "",
            usage: null,
            usageSource: "pending",
            latencyMs: null,
            durationMs: null,
            cost: null,
            score: {},
          };
        });
        setRun({ id: "pending", startedAtMs: Date.now(), startedAt: new Date().toISOString(), entries: skeleton, status: "running", ranking: [], totals: null });

        const controller = new AbortController();
        abortRef.current = controller;

        const handle = (event, data) => {
          if (event === "run") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    id: data.id,
                    startedAt: data.startedAt,
                    startedAtMs: new Date(data.startedAt).getTime() || prev.startedAtMs,
                    params: data.params,
                    weights: data.weights,
                    judge: data.judge ?? prev.judge ?? null,
                    objective: data.objective ?? prev.objective ?? null,
                    entries: mergeEntries(prev.entries, data.entries.map((e) => ({ ...e, status: "running" }))),
                  }
                : prev,
            );
          } else if (event === "delta") {
            patchDisplayEntries((entry) =>
              entry.key === data.key
                ? data.kind === "reasoning"
                  ? { ...entry, reasoning: (entry.reasoning || "") + data.text }
                  : { ...entry, output: (entry.output || "") + data.text }
                : entry,
            );
          } else if (event === "entry") {
            patchDisplayEntries((entry) =>
              entry.key === data.entry.key
                ? {
                    ...entry,
                    ...data.entry,
                    output: (data.entry.output || "").length >= (entry.output || "").length ? data.entry.output : entry.output,
                    reasoning:
                      (data.entry.reasoning || "").length >= (entry.reasoning || "").length
                        ? data.entry.reasoning
                        : entry.reasoning,
                  }
                : entry,
            );
          } else if (event === "objective-row") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    entries: prev.entries.map((entry) =>
                      entry.key === data.row.key ? { ...entry, objective: data.row } : entry,
                    ),
                  }
                : prev,
            );
          } else if (event === "objective-done") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    objective: data.objective,
                    entries: mergeEntries(prev.entries, data.entries || []),
                  }
                : prev,
            );
          } else if (event === "judge") {
            setRun((prev) => (prev ? { ...prev, judge: data.judge } : prev));
          } else if (event === "run-done") {
            setRun((prev) =>
              prev
                ? {
                    ...prev,
                    id: data.id,
                    status: data.status,
                    endedAt: data.endedAt,
                    durationMs: data.durationMs,
                    totals: data.totals,
                    ranking: data.ranking,
                    order: data.order || prev.order,
                    weightsUsed: data.weightsUsed,
                    objective: data.objective ?? prev.objective,
                    judge: data.judge ?? prev.judge,
                    entries: mergeEntries(prev.entries, data.entries),
                  }
                : prev,
            );
            refresh();
          } else if (event === "error") {
            say(String(data.message || "运行出错"), "error");
          }
        };

        try {
          await streamRun(
            {
              question,
              system: draft.system || "",
              title: draft.title || "",
              modelKeys: selected,
              judgeKey: draft.judgeKey || "",
              questionId: draft.questionId || "",
              testCommand: draft.testCommand || "",
              thinking: draft.thinking || {},
              params: {
                temperature: Number(draft.temperature),
                maxTokens: Number(draft.maxTokens),
                concurrency: Number(draft.concurrency),
                timeoutMs: Number(draft.timeoutSec) * 1000,
              },
            },
            { signal: controller.signal, onEvent: handle },
          );
        } catch (error) {
          if (error?.name !== "AbortError") say(String(error?.message || error), "error");
        } finally {
          setRunning(false);
          abortRef.current = null;
        }
      }, [draft, models, patchDisplayEntries, refresh, running, say, selected]);

      const stop = useCallback(async () => {
        const id = run?.id;
        if (!id || String(id).startsWith("pending")) {
          abortRef.current?.abort();
          setRunning(false);
          return;
        }
        try {
          await post("/run/abort", { runId: id });
          say("已请求收卷，正在保存成绩…");
        } catch (error) {
          say(String(error?.message || error), "error");
          abortRef.current?.abort();
        }
      }, [run, say]);

      /** 手动排名：先本地生效，再落档；服务端顺序为准。 */
      const reorder = useCallback(
        async (keys) => {
          const target = display;
          if (!target?.id || String(target.id).startsWith("pending")) return;
          const apply = (prev) => (prev ? { ...prev, order: keys } : prev);
          if (archivedRun) setArchivedRun(apply);
          else setRun(apply);
          try {
            const res = await api(`/runs/${target.id}/ranking`, {
              method: "PATCH",
              body: JSON.stringify({ order: keys }),
            });
            const sync = (prev) => (prev && prev.id === target.id ? { ...prev, order: res.order } : prev);
            setRun(sync);
            setArchivedRun(sync);
            setBoot((prev) =>
              prev ? { ...prev, archived: res.archived, leaderboard: res.leaderboard } : prev,
            );
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [archivedRun, display, say],
      );

      /** 人评提交：先落人评顺序，再向宿主请求揭晓已封存的评委。 */
      const submitReview = useCallback(async () => {
        const target = display;
        if (!target?.id || String(target.id).startsWith("pending") || judgeBusy) return;
        setJudgeBusy(true);
        try {
          const res = await post(`/runs/${target.id}/review`, { order: orderKeys(target) });
          const patch = (prev) => (prev && prev.id === target.id ? { ...prev, ...res.run } : prev);
          setRun(patch);
          setArchivedRun(patch);
          setBoot((prev) =>
            prev ? { ...prev, archived: res.archived, leaderboard: res.leaderboard } : prev,
          );
          say(res.judge?.status === "done" ? "评委已揭晓，人评仍是最终名次" : "已提交人评；评委没有完成，请看评委席", res.judge?.status === "done" ? "ok" : "error");
        } catch (error) {
          say(String(error?.message || error), "error");
        } finally {
          setJudgeBusy(false);
        }
      }, [archivedRun, display, judgeBusy, say]);

      const toggleReveal = useCallback((key) => {
        setRevealed((prev) => ({ ...prev, [key]: !prev[key] }));
      }, []);

      const revealAll = useCallback(() => {
        const target = display;
        if (!target) return;
        const all = {};
        for (const entry of target.entries || []) all[entry.key] = true;
        setRevealed(all);
      }, [display]);

      const resetBlind = useCallback(() => setRevealed({}), []);

      const hideEntry = useCallback((key) => setHidden((prev) => ({ ...prev, [key]: true })), []);

      const openRun = useCallback(
        async (id) => {
          try {
            const res = await api(`/runs/${id}`);
            setArchivedRun(res.run);
            setModal(null);
            setComposerOpen(false);
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const removeRun = useCallback(
        async (id) => {
          if (typeof window !== "undefined" && !window.confirm("删除这场存档？不可恢复。")) return;
          try {
            const res = await api(`/runs/${id}`, { method: "DELETE" });
            setBoot((prev) => (prev ? { ...prev, archived: res.archived, leaderboard: res.leaderboard } : prev));
            if (archivedRun?.id === id) setArchivedRun(null);
            say("已删除", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [archivedRun, say],
      );

      const exportRun = useCallback(
        (id, format) => {
          if (!id) return;
          if (preview) {
            say("预览模式不生成文件；装进 DSH 后可导出 MD / CSV");
            return;
          }
        const link = document.createElement("a");
        link.href = `${API}/runs/${id}/export?format=${format}`;
        link.download = `model-arena-${id}.${format}`;
        link.rel = "noopener";
        document.body.appendChild(link);
          link.click();
          link.remove();
        },
        [preview, say],
      );

      const toggleModel = useCallback(
        async (model) => {
          try {
            const res = await post("/models/overrides", { key: model.key, enabled: !model.enabled });
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
            setSelected((prev) => prev.filter((key) => res.models.some((m) => m.key === key && m.enabled)));
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const setPrice = useCallback(
        async (model, field, value) => {
          const price = { in: model.price?.in ?? null, out: model.price?.out ?? null, [field]: value };
          try {
            const res = await post("/models/overrides", { key: model.key, price });
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const addCustom = useCallback(
        async (payload) => {
          try {
            const res = await post("/models/custom", payload);
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
            say("已添加，立即可用", "ok");
            return true;
          } catch (error) {
            say(String(error?.message || error), "error");
            return false;
          }
        },
        [say],
      );

      const deleteCustom = useCallback(
        async (model) => {
          if (!model.customId) return;
          if (typeof window !== "undefined" && !window.confirm(`删除自定义端点「${model.label}」？`)) return;
          try {
            const res = await api(`/models/${model.customId}`, { method: "DELETE" });
            setBoot((prev) => (prev ? { ...prev, models: res.models } : prev));
            say("已删除", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const testModel = useCallback(
        async (model) => {
          setBusyKey(model.key);
          try {
            const res = await post(`/models/${encodeURIComponent(model.key)}/test`, {});
            say(`连通 OK · 首字 ${dur(res.latencyMs)} · ${count(tokensOf(res.usage))} tokens · ${money(res.cost)}`, "ok");
          } catch (error) {
            say(`连通失败：${String(error?.message || error)}`, "error");
          } finally {
            setBusyKey("");
          }
        },
        [say],
      );

      const saveSettings = useCallback(
        async (patch) => {
          try {
            const res = await api("/settings", { method: "PATCH", body: JSON.stringify(patch) });
            setBoot((prev) => (prev ? { ...prev, settings: res.settings } : prev));
            setModal(null);
            say("设置已保存", "ok");
          } catch (error) {
            say(String(error?.message || error), "error");
          }
        },
        [say],
      );

      const duration = display
        ? display.durationMs || (running && display.startedAtMs ? now - display.startedAtMs : null)
        : null;
      const weights = display?.weights || boot?.settings?.weights;
      const totalTokens = display?.totals?.tokens;
      const showReference = display?.showReference ?? boot?.settings?.showReference !== false;
      const judge = display?.judge || null;
      const judgeSealed = Boolean(judge && judge.sealed !== false);
      const judgePending = judge && (judge.status === "pending" || judge.status === "running");
      const ordered = display ? orderedEntries(display) : [];
      const ranked = Boolean(display) && ordered.map((entry) => entry.key).join("|") !== (display.entries || []).map((entry) => entry.key).join("|");
      const rankOf = new Map(ordered.map((entry, index) => [entry.key, index + 1]));
      const numbered = (display?.entries || []).map((entry) => ({ ...entry, manualRank: rankOf.get(entry.key) || 0 }));
      const visible = numbered.filter((entry) => !hidden[entry.key]);
      const hiddenCount = numbered.length - visible.length;
      const numbers = {};
      (display?.entries || []).forEach((entry, index) => {
        numbers[entry.key] = index + 1;
      });
      const focusEntry = visible.find((entry) => entry.key === focusKey) || null;
      const focusIndex = focusEntry ? visible.indexOf(focusEntry) : -1;
      const totalOfEntry = (entry) => tokensOf(entry.usage);

      return h(
        "div",
        { className: "ma-root" },
        h(
          "div",
          { className: "ma-shell" },
          h(
            "header",
            { className: "ma-head" },
            h(
              "div",
              { className: "ma-brand" },
              h("div", { className: "ma-logo" }),
              h(
                "div",
                null,
                h("h1", { className: "ma-title" }, "模型擂台", h("span", null, "arena")),
                h("p", { className: "ma-sub" }, "同一道题 · 编号盲评 · 并排阅卷 · 手动排名 · 计时计费"),
              ),
            ),
            h(
              "div",
              { className: "ma-pills" },
              h("span", { className: "ma-pill" }, h("i"), h("b", null, models.length), " 个模型"),
              h("span", { className: "ma-pill" }, h("b", null, boot?.archived?.length || 0), " 场存档"),
              h(
                "span",
                { className: "ma-pill", title: boot?.storage?.file || "" },
                preview ? "预览模式" : "本机存档",
              ),
            ),
            h(
              "div",
              { className: "ma-actions" },
              h(Btn, { icon: "grid", onClick: () => setModal("models") }, "模型管理"),
              h(Btn, { icon: "archive", onClick: () => setModal("archive") }, "存档 · 总榜"),
              h(Btn, { icon: "gear", onClick: () => setModal("settings") }, "设置"),
            ),
          ),

          bootError
            ? h(
                "div",
                { className: "ma-banner" },
                h(Icon, { name: "alert", size: 14 }),
                h("span", null, `读不到擂台状态：${bootError}`),
                h(Btn, { variant: "ghost", tiny: true, onClick: refresh }, "重试"),
              )
            : null,

          !boot && !bootError
            ? h("section", { className: "ma-panel ma-composer" }, h("div", { className: "ma-skel" }, h("i", { style: { width: "38%" } }), h("i", { style: { width: "76%" } }), h("i", { style: { width: "58%" } })))
            : null,

          boot && models.length === 0
            ? h(
                "section",
                { className: "ma-panel" },
                h(
                  Empty,
                  {
                    title: "还没有可用模型",
                    actions: [
                      h(Btn, { key: "a", variant: "primary", icon: "plus", onClick: () => setModal("models") }, "添加自定义端点"),
                      h(Btn, { key: "b", icon: "refresh", onClick: refresh }, "重新读取 DSH 模型"),
                    ],
                  },
                  "两条路：在 DSH 设置里配好服务商（这里会自动出现），或者在「模型管理 → 自定义端点」直接填 baseUrl、Key 和模型 ID。",
                ),
              )
            : null,

          boot && models.length
            ? h(Composer, {
                open: composerOpen || !display,
                onToggle: () => setComposerOpen(true),
                draft,
                setDraft,
                models,
                selected,
                setSelected,
                running,
                onStart: start,
                onStop: stop,
                onOpenModels: () => setModal("models"),
                onOpenBank: () => openBank(""),
                onSaveCurrent: () => openBank(draft.question),
                bankCount: bank?.total ?? boot?.questionBank?.total ?? 0,
                preview,
              })
            : null,

          boot && models.length && !display
            ? h(
                "div",
                { className: "ma-flow" },
                ["写题", "勾模型 · 自动编号", "开考", "逐个揭秘", "拖排名"].map((label, index) =>
                  h(
                    "span",
                    { className: "ma-flow-step", key: label },
                    h("em", null, String(index + 1).padStart(2, "0")),
                    label,
                  ),
                ),
                boot.archived && boot.archived.length
                  ? h(Btn, { tiny: true, variant: "ghost", onClick: () => openRun(boot.archived[0].id) }, "看最近一场")
                  : null,
              )
            : null,

          display
            ? h(
                "section",
                { className: "ma-panel ma-toolbar" },
                h(
                  "h2",
                  null,
                  "本场",
                  h("span", { className: "ma-tag " + (archivedRun ? "arch" : "live") }, archivedRun ? "存档" : running ? "进行中" : "已结束"),
                ),
                h(
                  "div",
                  { className: "ma-toolbar-meta" },
                  h("span", null, "墙钟 ", h("b", null, dur(duration))),
                  h("span", null, "tokens ", h("b", null, totalTokens ? count(totalTokens) : "—")),
                  h("span", null, "花费 ", h("b", null, money(display.totals?.cost ?? null))),
                  h("span", null, h("b", null, display.entries.filter((e) => e.status === "ok").length), "/", display.entries.length, " 完成"),
                  display.endedAt ? h("span", null, clock(display.endedAt)) : null,
                ),
                h(
                  "div",
                  { className: "ma-actions" },
                  judge
                    ? judgeSealed
                      ? judgePending
                        ? h("span", { className: "ma-judge-state" }, h(Icon, { name: "judge", size: 12 }), "评委评阅中…")
                        : h(
                            Btn,
                            {
                              tiny: true,
                              icon: "judge",
                              variant: "primary",
                              disabled: judgeBusy,
                              onClick: submitReview,
                              title: "先提交你的人评排名，再揭晓评委分数；评委结果不会改你的名次",
                            },
                            judgeBusy ? "揭晓中…" : "提交人评 · 揭晓评委",
                          )
                      : h("span", { className: "ma-judge-state done" }, h(Icon, { name: "judge", size: 12 }), "评委已揭晓")
                    : null,
                  h(
                    "span",
                    { className: "ma-anon-toggle", title: "盲评：先按编号隐藏模型身份，看完答卷再揭秘" },
                    h("span", null, "盲评"),
                    h("button", {
                      type: "button",
                      className: "ma-switch",
                      "data-on": anon ? "1" : "0",
                      "aria-label": "盲评模式",
                      onClick: () => {
                        anonTouched.current = true;
                        setAnon((prev) => !prev);
                      },
                    }),
                  ),
                  anon
                    ? h(
                        Btn,
                        {
                          tiny: true,
                          variant: "ghost",
                          icon: "eye",
                          disabled: ordered.length === 0,
                          onClick: () => (ordered.every((entry) => revealed[entry.key]) ? resetBlind() : revealAll()),
                        },
                        ordered.length && ordered.every((entry) => revealed[entry.key]) ? "恢复匿名" : "全部揭秘",
                      )
                    : null,
                  hiddenCount
                    ? h(
                        Btn,
                        { tiny: true, variant: "ghost", icon: "refresh", onClick: () => setHidden({}) },
                        `已隐藏 ${hiddenCount} · 恢复`,
                      )
                    : null,
                  archivedRun
                    ? h(Btn, { tiny: true, icon: "refresh", onClick: () => { setArchivedRun(null); setComposerOpen(true); } }, "回到本场")
                    : null,
                  h(
                    Btn,
                    {
                      tiny: true,
                      variant: "ghost",
                      icon: "download",
                      disabled: !display.id || String(display.id).startsWith("pending"),
                      onClick: () => exportRun(display.id, "md"),
                    },
                    "导出 MD",
                  ),
                  h(
                    Btn,
                    {
                      tiny: true,
                      variant: "ghost",
                      icon: "play",
                      disabled: running,
                      onClick: () => {
                        if (archivedRun) {
                          setDraft((prev) => ({
                            ...prev,
                            question: archivedRun.question,
                            system: archivedRun.system || "",
                            title: archivedRun.title || "",
                            temperature: archivedRun.params?.temperature ?? prev.temperature,
                            maxTokens: archivedRun.params?.maxTokens ?? prev.maxTokens,
                          }));
                          setSelected(archivedRun.entries.map((e) => e.key).filter((key) => models.some((m) => m.key === key)));
                          setArchivedRun(null);
                          setRun(null);
                          setComposerOpen(true);
                          say("已载入原题与模型，点「开始考试」再跑一场");
                        } else {
                          start();
                        }
                      },
                    },
                    archivedRun ? "用此题重考" : "再考一次",
                  ),
                ),
              )
            : null,

          display && focusEntry
            ? h(FocusPanel, {
                entry: focusEntry,
                no: numbers[focusEntry.key] || focusEntry.manualRank,
                position: focusEntry.manualRank,
                ranked,
                anon,
                revealed: Boolean(revealed[focusEntry.key]),
                showReference,
                total: totalOfEntry(focusEntry),
                onReveal: () => toggleReveal(focusEntry.key),
                hasPrev: focusIndex > 0,
                hasNext: focusIndex >= 0 && focusIndex < visible.length - 1,
                onPrev: () => setFocusKey(visible[Math.max(0, focusIndex - 1)].key),
                onNext: () => setFocusKey(visible[Math.min(visible.length - 1, focusIndex + 1)].key),
                onClose: () => setFocusKey(null),
              })
            : null,

          display && !focusEntry
            ? h(
                "div",
                { className: "ma-grid" },
                visible.map((entry) =>
                  h(ResultCard, {
                    key: entry.key,
                    entry,
                    run: display,
                    tick: now,
                    no: numbers[entry.key] || entry.manualRank,
                    position: entry.manualRank,
                    ranked,
                    anon,
                    revealed: Boolean(revealed[entry.key]),
                    showReference,
                    onReveal: () => toggleReveal(entry.key),
                    onHide: () => hideEntry(entry.key),
                    onMaximize: () => setFocusKey(entry.key),
                  }),
                ),
                visible.length === 0
                  ? h(
                      "div",
                      { className: "ma-panel ma-empty" },
                      h("h3", null, "面板都收起来了"),
                      h("p", null, "点上方「恢复」把隐藏的模型放回并排视图。"),
                      h("div", { className: "ma-actions" }, h(Btn, { tiny: true, icon: "refresh", onClick: () => setHidden({}) }, "全部恢复")),
                    )
                  : null,
              )
            : null,

          display && ordered.length
            ? h(RankTable, {
                run: display,
                rows: ordered,
                anon,
                revealedMap: revealed,
                showReference,
                weights,
                numbers,
                ranked,
                onReveal: toggleReveal,
                onReorder: reorder,
                onMaximize: (key) => setFocusKey(key),
              })
            : null,

          display && judge && !judgeSealed
            ? h(JudgePanel, {
                run: display,
                rows: ordered,
                anon,
                revealedMap: revealed,
                numbers,
              })
            : null,

          display
            ? h(
                "p",
                { className: "ma-note", style: { textAlign: "center", borderTop: "none" } },
                "同题同参：题目、系统提示、温度、maxTokens、超时对每个模型完全一致；只有模型不同。",
              )
            : null,
        ),

        modal === "archive"
          ? h(ArchiveDrawer, {
              archived: boot?.archived || [],
              leaderboard: boot?.leaderboard || [],
              onOpen: openRun,
              onDelete: removeRun,
              onExport: exportRun,
              onClose: () => setModal(null),
            })
          : null,
        modal === "models"
          ? h(ModelsModal, {
              models,
              hasLlm: Boolean(boot?.hasLlm),
              busy: busyKey,
              onToggle: toggleModel,
              onPrice: setPrice,
              onAdd: addCustom,
              onDelete: deleteCustom,
              onTest: testModel,
              onClose: () => setModal(null),
            })
          : null,
        modal === "bank"
          ? h(BankModal, {
              bank,
              busy: bankBusy,
              seed: bankSeed,
              onPick: pickQuestion,
              onAdd: addBankQuestion,
              onDelete: removeBankQuestion,
              onClose: () => setModal(null),
            })
          : null,
        modal === "settings" && boot
          ? h(SettingsModal, {
              settings: boot.settings,
              storage: boot.storage,
              onSave: saveSettings,
              onClose: () => setModal(null),
            })
          : null,
        toast
          ? h(
              "div",
              { className: "ma-toast", "data-kind": toast.kind },
              h(Icon, { name: toast.kind === "error" ? "alert" : "check", size: 14 }),
              h("span", null, toast.message),
            )
          : null,
      );
    }

    class Boundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      render() {
        if (this.state.error) {
          return h(
            "div",
            { className: "ma-root" },
            h(
              "section",
              { className: "ma-panel ma-composer" },
              h("b", null, "模型擂台渲染出错"),
              h("pre", { className: "ma-error", style: { marginTop: "10px" } }, String(this.state.error?.stack || this.state.error)),
              h(Btn, { style: { marginTop: "10px" }, onClick: () => this.setState({ error: null }) }, "重试渲染"),
            ),
          );
        }
        return this.props.children;
      }
    }

/* ------------------------------ 注册 ------------------------------ */

    const inject = ["slots"];

    /**
     * 0.2 → 3.x 的注册适配层：
     * - slots.inject/register 仍是 3.x 的公开契约；
     * - 任一槽位注册失败只影响该入口，不拖垮整个客户端插件；
     * - 返回的 disposer 统一收口，宿主卸载/HMR 时不残留。
     */
    function apply(ctx) {
      ensureStyles();
      const disposers = [];
      const failures = [];

      const mount = (slot, options, component) => {
        try {
          if (!ctx?.slots || typeof ctx.slots.inject !== "function" || typeof ctx.slots.register !== "function") {
            throw new Error("当前客户端没有 ctx.slots.inject/register");
          }
          const off = ctx.slots.inject(slot, () => ctx.slots.register(options, component));
          if (typeof off === "function") disposers.push(off);
        } catch (error) {
          failures.push(`${slot}: ${String(error?.message || error)}`);
          console.error(`[dsh-model-arena] 槽位 ${slot} 注册失败`, error);
        }
      };

      mount(
        "main",
        {
          name: "main",
          key: PANEL_ID,
        },
        () => h(Boundary, null, h(ArenaPage)),
      );

      mount(
        "sidebar.panellist",
        {
          name: "sidebar.panellist",
          id: PANEL_ID,
          order: 8,
          label: () => "模型擂台",
        },
        () => h(RailIcon),
      );

      if (failures.length) {
        console.error(
          `[dsh-model-arena] 客户端 ${failures.length} 个入口未注册；若左侧看不到「模型擂台」，请把这段日志发给开发者：`,
          failures,
        );
      }

      ctx.effect(
        () => () => {
          for (const off of disposers.splice(0)) {
            try {
              off();
            } catch {
              /* 槽位已随宿主折叠，忽略重复释放 */
            }
          }
        },
        "dsh-model-arena: panel lifecycle",
      );
    }

    exports.apply = apply;
    exports.inject = inject;
    exports.PANEL_ID = PANEL_ID;
    exports.ArenaPage = ArenaPage;
    return module.exports;
  },
});
