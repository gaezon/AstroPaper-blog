---
layout: ../layouts/AboutLayout.astro
title: "隐私政策"
description: "Gaazeon 个人技术博客的隐私政策说明：详细解释公开文章阅读下的自托管 Umami 匿名访问统计、Vercel Speed Insights 性能指标采集、Twikoo 评论系统、本地 Pagefind 全文搜索及外部链接的数据处理边界与原则。"
---

Gaazeon 博客是一个公开技术博客。网站内容可匿名阅读，不提供用户账号、付费订阅、私有 API 或登录系统。

## 访问统计

本站在生产环境中使用自托管 Umami 做基础访问统计，用于了解页面访问量和改进内容结构。Umami 会记录页面路径、页面标题、来源页、浏览器语言和屏幕尺寸等访问信息，并生成浏览器、操作系统、设备类型及大致地理位置等匿名统计维度。IP 地址可能在请求处理过程中用于生成匿名会话和计算地理位置，但不会作为统计记录保存。统计不需要你注册账号，也不用于广告定向。默认指标的具体定义见 [Umami 官方文档](https://docs.umami.is/docs/metric-definitions)。

统计服务所使用的 Umami 源码及本站的定制改动已公开在 [gaezon/umami](https://github.com/gaezon/umami)，可以直接查看实现。Umami 的原始统计数据和管理后台不公开；Umami 实例向博客提供的公开文章阅读量接口只返回文章累计阅读量。公开仓库不包含运行实例的环境变量、后台凭据、数据库或原始统计记录。

此外，生产环境还加载 [Vercel Speed Insights](https://vercel.com/docs/speed-insights/privacy-policy)，用于收集 Web Vitals 等页面性能指标。这些性能数据由 Vercel Speed Insights 接收和处理，与本站自托管的 Umami 访问统计分开。

## 评论

部分文章可能加载评论组件。评论服务由本站配置的评论域名提供；如果你主动发表评论，评论内容、昵称和你提交的信息会被用于展示评论和后续交流。

## 搜索

站内搜索基于静态 Pagefind 索引运行。搜索主要在浏览器本地完成，不需要登录。

## 外部链接

文章可能链接到第三方网站。访问第三方网站时，请以对方网站的隐私政策为准。

## 联系

如需询问隐私相关问题，可以通过 [联系页面](/contact/) 找到邮箱。
