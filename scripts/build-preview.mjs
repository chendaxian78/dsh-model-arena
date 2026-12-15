/**
 * 生成单文件预览：内联 React 18 UMD + 核心逻辑 + 假宿主 + 客户端 bundle。
 * 输出 docs/preview.html，双击即可打开，不需要 DSH、不需要联网。
 */

import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const docs = join(root, "docs");

const read = (p) => readFile(p, "utf8");

const react = await read(join(root, "harness/node_modules/react/umd/react.production.min.js"));
const reactDom = await read(join(root, "harness/node_modules/react-dom/umd/react-dom.production.min.js"));
const core = await read(join(root, "lib/core.js"));
const { BUILTIN_QUESTIONS } = await import(pathToFileURL(join(root, "lib/questions.js")).href);
const bankJson = JSON.stringify(BUILTIN_QUESTIONS).replace(/</g, "\\u003c");
const mock = await read(join(root, "harness/preview-mock.js"));
const client = await read(join(root, "lib/client.js"));

const coreBody = core.replace(/^export /gm, "");
const coreWrapped = `(function(){\n${coreBody}\nwindow.__MA_CORE__ = { estimateTokens, normalizeUsage, normalizePrice, costOf, scoreRun, totalOf, summarizeRun, buildLeaderboard, formatMoney, formatDuration, throughputOf, normalizeWeights, round, orderOf, rankEntries };\n})();`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>模型擂台 · 预览</title>
<style>
  html,body{margin:0;padding:0;background:#f4f6fb;color:#1b2437;
    font-family:"Inter","PingFang SC","Microsoft YaHei",system-ui,-apple-system,sans-serif}
  #root{min-height:100vh}
  #fallback{padding:40px;color:#58637a;font-size:14px;line-height:1.8;max-width:720px;margin:0 auto}
  #fallback h1{font-size:20px;color:#1b2437}
  #fallback code{color:#4054c8;font-family:ui-monospace,Menlo,monospace}
</style>
</head>
<body>
<div id="root"><div id="fallback"><h1>模型擂台 · 预览</h1><p>这是一个离线预览页。如果长时间空白，说明脚本未执行（部分浏览器对本地脚本有限制时会发生）。</p><p>可以改用 <code>python3 -m http.server</code> 起一个本地服务再打开。</p></div></div>

<script>${react}</script>
<script>${reactDom}</script>
<script>${coreWrapped}</script>
<script>window.__MA_BUILTIN_QUESTIONS__ = ${bankJson};</script>
<script>${mock}</script>
<script>
window.__ModuleLoader__ = {
  load(entry) {
    window.__MA_MODULE_ID__ = entry.id;
    window.__MA_MODULE__ = entry.factory(function require(name) {
      if (name === "react") return window.React;
      if (name === "react-dom") return window.ReactDOM;
      throw new Error("预览里没有模块：" + name);
    });
  },
};
</script>
<script>${client}</script>
<script>
(function () {
  try {
    const registry = [];
    const ctx = {
      slots: {
        inject(name, cb) { return cb(); },
        register(def, component) { registry.push({ def, component }); return function () {}; },
      },
      effect(fn) { return fn(); },
      logger: console,
    };
    const mod = window.__MA_MODULE__;
    if (!mod || typeof mod.apply !== "function") throw new Error("客户端模块未加载");
    mod.apply(ctx);
    const main = registry.find((r) => r.def && r.def.name === "main");
    if (!main) throw new Error("没有注册 main 面板");
    const root = document.getElementById("root");
    root.innerHTML = "";
    ReactDOM.createRoot(root).render(React.createElement(main.component));
    window.__MA_READY__ = true;
  } catch (error) {
    console.error(error);
    document.getElementById("root").innerHTML =
      '<div id="fallback"><h1>预览加载失败</h1><pre style="white-space:pre-wrap;color:#ffc2cb">' +
      String(error && error.stack ? error.stack : error) +
      "</pre></div>";
    window.__MA_ERROR__ = String(error);
  }
})();
</script>
</body>
</html>`;

await mkdir(docs, { recursive: true });
const out = join(docs, "preview.html");
await writeFile(out, html, "utf8");
console.log(`[build-preview] ${out}（${(html.length / 1024).toFixed(0)} KB）`);