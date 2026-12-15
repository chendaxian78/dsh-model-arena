# 贡献指南

## 开发环境

- Node.js >= 20
- DSH `>=0.2.1-rc.1 <4.0.0`（真机联调用）
- Python 3 + Playwright + Chromium（浏览器回归用）

```bash
git clone https://github.com/chendaxian78/dsh-model-arena.git
cd dsh-model-arena
npm test                 # 宿主测试，无第三方依赖
cd harness && npm install && cd ..
npm run build:client     # 改 src/client/*.js 后必须重建
npm run build:preview    # 生成 docs/preview.html
npm run test:browser
```

## 提交

- 一个 PR 只做一件事。
- 提交信息使用 `feat:` / `fix:` / `docs:` / `test:` / `chore:` 前缀。
- 改了 `src/client/` 必须提交重建后的 `lib/client.js`；CI 会检查两者是否一致。
- 不提交 `node_modules`、`*.tgz`、`*.zip`、本机 `arena.json`、真实 API Key 或任何个人路径。

## PR 检查清单

- [ ] `npm test` 通过
- [ ] 涉及界面时 `npm run test:browser` 通过
- [ ] 没有新增第三方运行时依赖（当前为零依赖）
- [ ] README / CHANGELOG 已同步（若行为变化）
- [ ] 没有把厂商密钥、内部地址、个人邮箱写进代码或测试

## 安全问题

请通过 GitHub Security Advisory 私下报告，不要先开公开 Issue。不要在 Issue 里贴真实 API Key、完整存档或带 token 的日志。