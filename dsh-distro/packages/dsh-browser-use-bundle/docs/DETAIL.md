# 浏览器操作（Browser Use）

给 agent 一条自己的浏览器通道：打开页面、点击、填表、读取 DOM，并把页面截图作为普通图片结果交给模型。

## 这个 bundle 装了什么

| 行 id | 包 | 作用 |
|---|---|---|
| `browser-use` | `@deepseek-ai/dsh-browser-use` | 互斥的 provider 注册服务（本身不提供工具） |
| `browser-use-playwright` | `@deepseek-ai/dsh-experimental-browser-use-playwright-mcp` | **默认启用**：通过 Playwright MCP 驱动 Chromium |
| `browser-use-chrome-devtools` | `@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp` | **默认禁用**：通过 Chrome DevTools MCP 驱动 Chrome |

## 互斥规则

同一时刻只能注册一个 browser-use provider。启用第二个会让该行加载失败并报出已注册的 provider 名。切换方式：把要用的行 `disabled: true` 改掉，同时禁用另一行，然后重启 DSH。

## 当前配置

```yaml
- id: browser-use-playwright
  name: '@deepseek-ai/dsh-experimental-browser-use-playwright-mcp'
  config:
    mode: launch
    headless: true
```

- `mode: launch`：每个 Session 自己起一个浏览器；改成 `attach` 并给 `endpoint` 可接管已开的浏览器（保留登录态与标签页）。
- `headless: false`：想看着它操作时改这个。
- `executablePath`：默认省略，由 Playwright/Chrome 在 macOS、Linux 与 Windows 上自动探测浏览器路径；如需指定自定义浏览器可显式设置。
- `toolCallTimeoutMs`：单次 MCP 调用超时，默认沿用 MCP 客户端。

## 模型看到什么

工具名形如 `mcp__playwright-mcp__<tool>`，沿用上游描述与 schema。截图走正常工具结果管线，**需要挂载附件存储且当前路由声明 image 输入**，否则只收到 MCP 的图片诊断文本。

## 注意

- 浏览器会在 Session 初始化时连接并跨轮保留；重载后是全新运行态，cookie 不恢复。
- 浏览器状态按 Session 隔离，其他 Session 直连会失败。
- 想彻底关掉：在 Plugins 里禁用本 bundle，或把三行都设为 `disabled: true`。
