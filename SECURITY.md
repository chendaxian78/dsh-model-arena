# 安全策略

## 支持范围

| 版本 | 支持 |
| --- | --- |
| 0.6.x | 是 |
| < 0.6 | 否，请先升级 |

## 报告漏洞

请使用 GitHub 仓库的 **Security → Report a vulnerability**（Security Advisory）私下报告，不要开公开 Issue。

报告时请提供：

- 影响的版本与 DSH 客户端版本；
- 复现步骤与最小样例；
- 影响范围（本机数据、密钥、远程访问、命令执行等）。

不要在报告里粘贴真实 API Key、完整 `arena.json` 或带 token 的日志；如必须提供，请先脱敏。

## 本项目的安全边界

- 插件默认只允许回环地址访问 `/model-arena/*`；跨机使用需显式 `allowRemote: true`。
- 自定义端点的 API Key 明文存放在 `$DSH_HOME/model-arena/arena.json`，与 DSH 自身凭证同一信任边界。
- 客观测试 runner 不是容器隔离，命令拥有当前用户权限；只应运行可信题目。
- 客户端不加载远程脚本，不向第三方上报题目、答卷或用量。