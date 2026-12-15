/**
 * 把 src/client/*.js 按文件名顺序拼成 lib/client.js（单文件 IIFE）。
 * 为什么要拼：DSH 只加载一个客户端 bundle；源码仍分片维护。
 */

import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, "..", "src", "client");
const outFile = join(here, "..", "lib", "client.js");

const files = (await readdir(srcDir)).filter((f) => f.endsWith(".js")).sort();
if (!files.length) throw new Error("src/client 下没有可拼的文件");

let out = "/* 由 scripts/build-client.mjs 生成；改动请改 src/client/*.js 后重新构建。 */\n";
for (const file of files) {
  const body = await readFile(join(srcDir, file), "utf8");
  out += `\n/* ================= ${file} ================= */\n${body.trimEnd()}\n`;
}

await writeFile(outFile, out, "utf8");
console.log(`[build-client] ${files.length} 个片段 → lib/client.js（${(out.length / 1024).toFixed(1)} KB）`);