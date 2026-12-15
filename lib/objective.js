/**
 * 客观测试 runner。
 *
 * 边界：
 * - 只跑题目自带或用户手填的一条命令，不自动生成测试；
 * - 不用 shell（自己拆参数），只允许 node / python3 / python / pytest / deno / bun；
 * - 每个考生一个临时目录，答卷写 answer.md / answer.txt，测试只能看到这份结果；
 * - 临时目录、最小环境变量、超时强杀、输出截断；不是容器级隔离，不接不可信题目。
 */

import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, normalize, sep } from "node:path";

import { round } from "./core.js";

export const DEFAULT_TEST_TIMEOUT_MS = 15_000;
export const MAX_TEST_TIMEOUT_MS = 30_000;
export const MAX_TEST_OUTPUT = 8_000;
export const MAX_TEST_COMMAND = 2_000;

const ALLOWED = new Set(["node", "nodejs", "python", "python3", "pytest", "deno", "bun"]);

/** 把一条命令拆成 argv，支持单双引号；不经过 shell。 */
export function splitCommand(input) {
  const source = String(input || "").trim();
  if (!source) throw new Error("测试命令为空");
  if (source.length > MAX_TEST_COMMAND) throw new Error(`测试命令最长 ${MAX_TEST_COMMAND} 字`);
  const args = [];
  let current = "";
  let quote = "";
  let escaped = false;
  for (const ch of source) {
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current) {
        args.push(current);
        current = "";
      }
      continue;
    }
    current += ch;
  }
  if (escaped) throw new Error("测试命令以反斜杠结尾");
  if (quote) throw new Error("测试命令的引号没有闭合");
  if (current) args.push(current);
  if (!args.length) throw new Error("测试命令为空");
  return args;
}

function safeCommand(argv) {
  const raw = String(argv[0] || "");
  if (raw.includes("/") || raw.includes("\\")) {
    throw new Error("测试命令只能写程序名，不能写路径");
  }
  const name = basename(raw).replace(/\.(exe|cmd|bat)$/i, "");
  if (!ALLOWED.has(name.toLowerCase())) {
    throw new Error(`测试命令只允许：${[...ALLOWED].join(" / ")}`);
  }
  if (!argv.length || argv.length > 40) throw new Error("测试命令参数过多");
  for (const arg of argv) {
    if (String(arg).length > 2_000) throw new Error("单个测试参数过长");
    if (String(arg).includes("\0")) throw new Error("测试参数包含非法字符");
  }
  return argv;
}

function safeRelative(name) {
  const raw = String(name || "").replace(/\\/g, "/").trim();
  if (!raw || raw.startsWith("/") || raw.includes("\0")) return "";
  const path = normalize(raw).replace(/\\/g, "/");
  if (path === ".." || path.startsWith("../") || path.includes("/../")) return "";
  if (path.length > 180) return "";
  return path.split("/").filter(Boolean).join(sep);
}

/** 只把最小的环境给测试进程，避免把用户 API Key 带进去。 */
function testEnv(dir) {
  return {
    PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
    HOME: dir,
    TMPDIR: dir,
    LANG: "C.UTF-8",
    LC_ALL: "C.UTF-8",
    TZ: "UTC",
  };
}

async function writeTestFiles(dir, files) {
  const list = Array.isArray(files) ? files.slice(0, 8) : [];
  for (const file of list) {
    const relative = safeRelative(file?.name);
    if (!relative) continue;
    const target = join(dir, relative);
    if (!target.startsWith(dir + sep)) continue;
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, String(file?.content || "").slice(0, 20_000), "utf8");
  }
}

/**
 * 跑一个考生的客观测试。
 * @returns {Promise<{status:'pass'|'fail'|'error'|'invalid',exitCode:number|null,durationMs:number,output:string,error:string|null}>}
 */
export async function runOneTest({ command, files, output, timeoutMs = DEFAULT_TEST_TIMEOUT_MS, signal }) {
  let argv;
  try {
    argv = safeCommand(splitCommand(command));
  } catch (error) {
    return {
      status: "invalid",
      exitCode: null,
      durationMs: 0,
      output: "",
      error: String(error?.message || error),
    };
  }

  const dir = await mkdtemp(join(tmpdir(), "dsh-arena-test-"));
  const started = Date.now();
  const timeout = Math.max(1_000, Math.min(MAX_TEST_TIMEOUT_MS, Number(timeoutMs) || DEFAULT_TEST_TIMEOUT_MS));
  try {
    await writeFile(join(dir, "answer.md"), String(output || ""), "utf8");
    await writeFile(join(dir, "answer.txt"), String(output || ""), "utf8");
    await writeTestFiles(dir, files);

    return await new Promise((resolve) => {
      let child;
      let timer = null;
      let done = false;
      let killedByTimeout = false;
      let outputText = "";

      const finish = (status, exitCode, error = null) => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        signal?.removeEventListener?.("abort", onAbort);
        resolve({
          status,
          exitCode: Number.isInteger(exitCode) ? exitCode : null,
          durationMs: Date.now() - started,
          output: outputText.slice(-MAX_TEST_OUTPUT),
          error,
        });
      };

      const kill = () => {
        if (!child || done) return;
        try {
          if (process.platform !== "win32" && child.pid) process.kill(-child.pid, "SIGKILL");
          else child.kill("SIGKILL");
        } catch {
          try {
            child.kill("SIGKILL");
          } catch {
            /* ignore */
          }
        }
      };

      timer = setTimeout(() => {
        killedByTimeout = true;
        kill();
        finish("error", null, `测试超时（${Math.round(timeout / 1000)}s）`);
      }, timeout);

      const onAbort = () => {
        kill();
        finish("error", null, "测试已中止");
      };
      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }

      try {
        child = spawn(argv[0], argv.slice(1), {
          cwd: dir,
          env: testEnv(dir),
          stdio: ["ignore", "pipe", "pipe"],
          detached: process.platform !== "win32",
          windowsHide: true,
        });
      } catch (error) {
        finish("error", null, String(error?.message || error));
        return;
      }

      const collect = (chunk) => {
        if (outputText.length >= MAX_TEST_OUTPUT) return;
        outputText += chunk.toString("utf8");
      };
      child.stdout?.on("data", collect);
      child.stderr?.on("data", collect);
      child.on("error", (error) => finish("error", null, String(error?.message || error)));
      child.on("close", (code) => {
        if (killedByTimeout) return;
        finish(code === 0 ? "pass" : "fail", code, code === 0 ? null : `退出码 ${code}`);
      });
    });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * 对一张 run 的所有有效答卷跑同一条测试命令。
 * test = { command, files?, timeoutMs? }
 */
export async function runObjective({ test, entries, signal, onResult }) {
  const command = String(test?.command || "").trim();
  if (!command) {
    return { configured: false, status: "skipped", command: "", results: [], error: null };
  }

  const results = [];
  for (const entry of entries || []) {
    if (entry.status !== "ok") continue;
    const result = await runOneTest({
      command,
      files: test?.files,
      output: entry.output,
      timeoutMs: test?.timeoutMs,
      signal,
    });
    const row = { key: entry.key, label: entry.label, ...result };
    entry.objective = result;
    results.push(row);
    onResult?.(row);
  }

  const failed = results.filter((r) => r.status === "fail").length;
  const invalid = results.filter((r) => r.status === "error" || r.status === "invalid").length;
  return {
    configured: true,
    status: invalid === results.length && results.length ? "error" : "done",
    command,
    results,
    error: invalid ? `${invalid} 个测试执行异常` : null,
    passed: results.filter((r) => r.status === "pass").length,
    failed,
    total: results.length,
  };
}

export function objectiveSummary(objective) {
  if (!objective?.configured) return "未配置客观测试";
  if (objective.status === "error") return objective.error || "测试执行异常";
  return `通过 ${objective.passed || 0}/${objective.total || 0}`;
}

export function objectiveScore(objective) {
  if (!objective?.configured || !objective.total) return null;
  return round(((objective.passed || 0) / objective.total) * 100, 1);
}