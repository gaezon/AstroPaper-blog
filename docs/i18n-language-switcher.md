# 语言切换器与本地化导航

修改语言链接或移动导航时阅读本文。文章翻译字段与评论映射见[双语文章映射](bilingual-comment-system.md)。

## 实现入口

| 文件                                                                           | 职责                                       |
| ------------------------------------------------------------------------------ | ------------------------------------------ |
| [i18n/config.ts](../src/i18n/config.ts)、[i18n/locales/](../src/i18n/locales/) | `zh-CN` / `en` 配置、展示标签和翻译文案    |
| [i18n/utils.ts](../src/i18n/utils.ts)                                          | 当前语言、翻译读取、默认语言切换 URL       |
| [LanguageSwitcher.astro](../src/components/LanguageSwitcher.astro)             | 输出目标语言的直接链接                     |
| [language-switcher.ts](../src/scripts/language-switcher.ts)                    | 补全 URL 参数并保存语言偏好                |
| [Header.astro](../src/components/Header.astro)                                 | 桌面与移动端容器，向切换器传递页面覆盖路径 |

中文页面无语言前缀，英文页面使用 `/en/`。语言链接带 `data-astro-reload`，执行完整页面导航；站内其他视图切换后，`astro:after-swap` 为新链接绑定点击事件。

## 目标路径的选择

常规页面使用默认 URL 规则，需要特殊目标时传入 `override`；页面通常通过 Header 的 `switchOverride` 传递：

```astro
<LanguageSwitcher override={{ en: "/en/about/", "zh-CN": "/about/" }} />
```

- 文章页：[PostDetails.astro](../src/layouts/PostDetails.astro) 优先从生成的双语映射读取对应语言路径，未命中时按 `originalTitle` 实时查找非草稿译文；仍未命中时，默认逻辑指向目标语言的「暂无译文」页面。因此新增或修改文章配对后需同步运行映射生成并确认目标页面可用。
- [文章列表](../src/components/PostListPage.astro) 优先切到相同页码。目标语言页数不足时，切到目标语言的文章列表首页。
- 标签详情页：[getTagSwitchOverride.ts](../src/utils/getTagSwitchOverride.ts) 处理已翻译 / 共享标签；不存在对应标签时回退到目标语言标签索引。
- 默认 URL 逻辑不检查目标页面是否存在。新增页面、列表分页或路径规则时，应确认对应静态路由及需要的 `switchOverride`，不能只替换语言前缀。
- 当前查询参数与 hash 会在目标 URL 未自带相应部分时补全；「暂无译文」页的目标参数应保持其自身语义。

点击语言链接会保存 `preferred-locale`。首页语言跳转由 [LocaleRedirect.astro](../src/components/LocaleRedirect.astro) 实现，由 [HomePage.astro](../src/components/HomePage.astro) 经 Layout 仅在中文首页启用；修改时同时检查首次打开 `/` 与站内返回首页的行为。

## 交互约束

中文页面显示「English」，英文页面显示「中文」。通过原生链接的 `lang` 和 `hreflang` 标明目标语言，点击或按 Enter 直接切换。若新增语言，需要重新设计目标选择方式，并同步更新路由、内容集合、类型、SEO 和译文映射。

桌面端把搜索放在内容导航之后，主题和语言放在分隔线右侧。手机顶栏直接显示搜索，主题与语言在全屏菜单底部。保留菜单的焦点循环、Escape 关闭和焦点恢复行为。

## 检查范围

使用项目工具链，按改动运行相关检查：

```bash
pnpm exec playwright test tests/i18n.spec.ts tests/language-switcher.spec.ts tests/mobile-nav-layout.spec.ts
```

- [i18n.spec.ts](../tests/i18n.spec.ts)：英文导航、查询参数、标签目标和首页语言偏好。
- [language-switcher.spec.ts](../tests/language-switcher.spec.ts)：站内视图切换后的可用性、键盘导航、可访问名称、缺失译文文案及移动点击。
- 翻译字典 / SEO 变更：补充运行 [i18n-key-parity.spec.ts](../tests/unit/i18n-key-parity.spec.ts) 与 [i18n-seo.spec.ts](../tests/unit/i18n-seo.spec.ts) 对应单元测试。

涉及实际文章配对时，再检查该对中英文页面相互切换，以及无译文文章的回退页；涉及样式时，在桌面 / 移动端和亮 / 暗主题下检查焦点、菜单布局与可读性。仅文档修改无需启动应用测试。
