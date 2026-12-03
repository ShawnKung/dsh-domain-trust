# 更新日志

本项目遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/) 和 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

## [0.1.8] - 2026-12-04

### 修复

- 适配 DSH 0.2.3 的认证接口，恢复可信 Host 的自动认证，同时兼容旧版 DSH。
- 兼容不完整的代理 secret 配置，避免读取设置时抛出异常。

## [0.1.7] - 2026-11-15

### 修复

- 兼容 DSH 使用的 Fetch 请求头，使可信 Host 的自动认证桥接正常工作。

## [0.1.6] - 2026-10-22

### 修复

- 适配 DSH 0.2 顶部 Plugins 页面，通过 `plugins.row.config` 为 `dsh-domain-trust` 插件行注册配置入口，同时保留旧版 `settings.plugin.item`。
- 配置表单支持 Plugins 页面提供的 `form.state` 和 `form.mutate`，并扩展兼容范围至 DSH `<0.3.0`。
- 未配置 `autoAuthHosts` 时默认信任 `127.0.0.1:3080` 和 `localhost:3080`；显式清空列表仍可关闭自动认证桥接。

## [0.1.5] - 2026-09-28

### 变更

- 迁移到 configForms + volatile schema，兼容 DSH 0.1.7：所有 Config 字段声明为 `.volatile()`，服务端改用 `settings.describe({ redactSecrets: false })` + `settings/document-updated` 事件同步命名空间快照，取代已下线的 `settings.installSection` 流程。
- 前端从 `settingsScope.bind` 迁移至 `configForms.get(NS)`；client `inject` 从 `['slots', 'settingsScope']` 改为 `['slots', 'configForms']`。
- 声明兼容 dsh `>=0.1.7-rc.1 <0.2.0`，`dshReleases` 新增 `0.1.7-rc.1: compatible`、`0.1.7-rc.2: compatible`。
- 将 `@deepseek-ai/schemastery` 从运行依赖迁至 peer + dev 依赖，并升级至 `^3.18.4` 以支持 volatile schema。

## [0.1.4] - 2026-09-09

### 修复

- 将非空 `autoAuthHosts` 作为自动认证桥接的唯一启用条件，避免配置可信 Host 后仍因遗留开关关闭而返回 `401`。
- 从设置卡片移除冗余的自动认证开关；清空可信 Host 列表即可关闭桥接。

## [0.1.3] - 2026-09-09

### 修复

- 正确读取 Host settings 提供的实时配置 getter，避免启用自动认证后仍回退到默认关闭状态。

## [0.1.2] - 2026-09-09

### 修复

- 注册 `dsh-domain-trust` Host settings namespace，让插件配置页能发现并渲染前台设置卡片。
- 自动认证桥接改为读取 settings 中的实时配置。

## [0.1.1] - 2026-09-09

### 新增

- 新增 DSH 前台插件配置卡片，可在 Settings -> Plugins -> Plugin configuration 中配置自动认证桥接、信任 Host 和代理 secret。

## [0.1.0] - 2026-09-09

### 新增

- 为反向代理、端口转发和隧道访问场景注入 Host-owned 前端标记。
- 强制浏览器启动期在线状态，避免误报离线导致 DSH 前端不主动连接。
- 支持显式 Host 白名单下的可选自动认证桥接。
- 支持代理 secret header 作为自动认证桥接的额外入口约束。

### 安全

- 默认不启用自动认证桥接，且没有默认信任 Host。
- 不修改 DSH Web bind host，不自动暴露到 `0.0.0.0`。
- 不自行签发或绕过 DSH 原生 token/cookie 认证。

[0.1.6]: https://github.com/ShawnKung/dsh-domain-trust/compare/v0.1.5...v0.1.6
[0.1.5]: https://github.com/ShawnKung/dsh-domain-trust/compare/v0.1.4...v0.1.5
[0.1.4]: https://github.com/ShawnKung/dsh-domain-trust/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/ShawnKung/dsh-domain-trust/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/ShawnKung/dsh-domain-trust/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/ShawnKung/dsh-domain-trust/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/ShawnKung/dsh-domain-trust/releases/tag/v0.1.0
