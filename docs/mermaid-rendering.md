# Mermaid 渲染

修改图表渲染、主题或构建环境时阅读本文。Markdown 插件链见 [Remark / Rehype](remark-plugins.md)，文章语法见 [WRITING.md](../WRITING.md)。

## 两种渲染路径

| 条件                      | 输出与运行方式                                                                                                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GITHUB_ACTIONS` 为非空值 | [rehype-mermaid-fast.ts](../src/utils/rehype-mermaid-fast.ts) 在构建 / Markdown 处理阶段生成 `<picture>`，包含亮 / 暗 SVG data URI；页面不注入客户端 Mermaid 渲染脚本 |
| 未设置 `GITHUB_ACTIONS`   | 保留原始 Mermaid 代码块，由客户端回退脚本按需加载 Mermaid 并渲染 SVG，结果缓存于内存与 `localStorage`                                                                 |

判断依据是环境变量，不是构建命令或托管平台名称。当前 GitHub Actions 的预览与生产部署上传预构建产物，因此走第一条路径；本地构建及其他构建环境默认走第二条路径。预览已有产物时，其渲染方式由构建产物决定。

## 构建期缓存与浏览器池

- [mermaid-cache.ts](../src/utils/mermaid-cache.ts)：按缓存版本、Mermaid 包版本、图表源码及亮 / 暗主题配置生成 SHA-256 键，原子读写 `tmp/mermaid-cache/`（支持 `MERMAID_CACHE_DIR` 覆盖，并校验路径位于项目或系统 `tmp` 目录内）。
- [mermaid-browser-pool.ts](../src/utils/mermaid-browser-pool.ts)：仅在缓存未命中时启动单个复用的 Chromium 与预热 Page，直接加载压缩版 `mermaid/dist/mermaid.min.js`，在同一页面内串行完成亮 / 暗批量渲染并在空闲约 1.5 秒后自动关闭。
- [rehype-mermaid-fast.ts](../src/utils/rehype-mermaid-fast.ts)：提供「内存缓存 → 并发去重（in-flight）→ 磁盘缓存 → 浏览器池」三级查找；命中缓存时零浏览器启动开销。CI 与部署 workflow 会缓存 `tmp/mermaid-cache`。

## 修改入口

- [astro.config.ts](../astro.config.ts)：构建期条件、`rehypeMermaidFast` 配置和浏览器启动参数。`MERMAID_CHROMIUM_EXECUTABLE_PATH` 可指定 Chrome / Chromium 可执行文件。
- [Layout.astro](../src/layouts/Layout.astro)：按相同环境条件注入 [mermaid-dev-preview.ts](../src/scripts/mermaid-dev-preview.ts)。
- [mermaidTheme.ts](../src/utils/mermaidTheme.ts)：两条路径共享的主题变量。
- [mermaid-client-cache.ts](../src/utils/mermaid-client-cache.ts)：客户端内存 LRU + `localStorage` 双层缓存与 ID 重写工具。
- [toggle-theme.ts](../src/scripts/toggle-theme.ts)：同步页面主题与构建期图片的 `media` 条件，并派发 `theme-changed`。
- [global.css](../src/styles/global.css)：图表尺寸和回退容器样式。

构建期输出初始使用 `<source media="(prefers-color-scheme: dark)">`；主题脚本随后将暗色 source 的 `media` 改为 `all` 或 `none`，跟随站内主题。

客户端回退读取页面 `data-theme`，监听 `theme-changed` 响应主题切换。首次渲染优先处理接近视口的图表并按源码去重；缓存全部命中时直接同步写入 SVG，不再加载 Mermaid 运行时。仅当 Mermaid 运行时已在内存中加载时，才会在浏览器空闲时后台预热另一套主题的缓存，避免为预热额外下载运行时。进行中的绘制若在完成前遇到新主题或页面切换会立即中止并对齐到最后一次选择。

回退脚本在 `astro:page-load` 收集代码块；没有图表时不加载 Mermaid。原始代码块会保留到对应 SVG 就绪。模块加载失败时源码仍在页面上；语法错误继续显示错误信息和源码。

## 环境与验证

构建期路径在未命中磁盘缓存时需要可启动的浏览器。当前 [ci.yml](../.github/workflows/ci.yml)、[deploy-preview.yml](../.github/workflows/deploy-preview.yml) 和 [deploy-production.yml](../.github/workflows/deploy-production.yml) 使用 runner 的 `/usr/bin/google-chrome`，并在构建前检查可执行文件，同时通过 `actions/cache` 恢复 `tmp/mermaid-cache`。调整 runner 时同步检查浏览器路径，不要假定已安装 Playwright 自带浏览器。预览和生产另外安装 `fonts-noto-cjk`；没有 `Noto Sans CJK SC` 时，中文图表会按回退字体的字宽写入 SVG。安装与镜像回退见 [部署指南](deployment.md#工作流职责)。

[mermaid-rendering.spec.ts](../tests/mermaid-rendering.spec.ts) 按相同环境变量选择测试分支：构建期分支检查 SVG 图片、尺寸、暗色资源、窄视口灯箱和客户端 Mermaid 请求；本地分支检查回退渲染、缓存命中零请求与主题切换。

本地默认检查：

```bash
pnpm exec playwright test tests/mermaid-rendering.spec.ts
```

需要验证 GitHub Actions 路径时，先确认浏览器可用，再对构建和浏览器测试同时设置 `GITHUB_ACTIONS=1`；自定义浏览器时同时提供 `MERMAID_CHROMIUM_EXECUTABLE_PATH`。默认 Playwright 配置启动开发服务器，验证的是 Markdown 渲染路径；`pnpm build:strict` 另行验证站点产物构建。不要把本地回退测试当作构建期路径的证明。

只调整配色或缓存工具函数时，可先运行 `pnpm test:unit tests/unit/mermaid-theme.spec.ts tests/unit/mermaid-cache.spec.ts tests/unit/rehype-mermaid-fast.spec.ts tests/unit/mermaid-client-cache.spec.ts`，再按视觉影响检查相应图表。仅文档修改无需运行浏览器或构建。
