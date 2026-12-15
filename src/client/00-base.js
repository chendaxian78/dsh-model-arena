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