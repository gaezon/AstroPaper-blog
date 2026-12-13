---
author: Gaazeon
pubDatetime: 2024-09-15T10:06:57.000+08:00
modDatetime: 2026-12-09T09:45:00.000+08:00
title: 修改 docker-compose 配置移除青龙面板 sentry.io 跟踪 js 代码
homeTitle: "拦截记录里总有同一个域名"
homeIntro: "顺着 AdGuard Home 里反复出现的请求，我找到了青龙面板上报错误的地方，也找到了关掉它的办法。"
featured: false
draft: false
tags:
  - 自托管
  - 隐私
description: 解答 o1098464.ingest.sentry.io 与 ingest.sentry.io 是什么域名，并给出修改 docker-compose 配置与启动脚本彻底移除青龙面板 Sentry 跟踪代码的完整方案，解决 AdGuardHome 高频拦截与无效 DNS 请求。
slug: remove-tracking-qinglong
originalTitle: 修改 docker-compose 配置移除青龙面板 sentry.io 跟踪 js 代码
---

修改 docker-compose 配置以移除青龙面板的 sentry.io 跟踪 JS 代码。青龙面板有跟踪参数，AdGuardHome 频繁拦截 o1098464.ingest.sentry.io 的域名。本文将教你如何通过修改 docker-compose 配置和 sh 脚本来阻止青龙面板发送跟踪请求。

## 前言

青龙面板（截止本文 20240915 青龙面板的最新版本号为 `2.17.11`）使用 Sentry 来跟踪错误日志，但作者未提供让用户自行选择关闭的选项，导致家里的 AdGuardHome 总是拦截 o1098464.ingest.sentry.io，使其在拦截排行中位居首位，显得不太美观。同时，频繁的 DNS 请求也会消耗小主机的性能。

![adguardhome 拦截排名.avif](https://img.gaazeon.com/2024/09/202409151035933.avif)

GitHub issue 上有老哥给出了[解决方案](https://github.com/whyour/qinglong/issues/2001)，但是没有给出具体的操作步骤，本文将教你如何通过修改 docker-compose 配置和 sh 脚本，使用更优雅的方法在启动时阻止青龙面板发送跟踪请求。

## `ingest.sentry.io` / `o1098464.ingest.sentry.io` 是什么域名？

很多用户在 AdGuardHome 或路由器 DNS 日志里看到 `o1098464.ingest.sentry.io`、`ingest.us.sentry.io` 或 `ingest.sentry.io` 高频刷屏时会担心是不是异常木马请求。实际上，**`*.ingest.sentry.io` 与 `*.ingest.us.sentry.io` 是开源错误监控平台 Sentry 的遥测上报入口域名**，前面的 `o1098464` 是对应项目在 Sentry 上的组织 ID（这里正是青龙面板内置的前端错误收集配置）。

虽然直接用 AdGuardHome 把该域名拉黑也能阻断请求，但前端脚本仍会不断重连产生大量无效 DNS 查询日志；通过下面修改启动脚本的方式从容器内部直接禁用 `Sentry.init`，可以从源头消除噪音（如果你也在做家庭服务器去遥测与数据私有化，还可以参考我用开源方案替代商业剪藏的 [自建 Karakeep 取代 Cubox 实践](/posts/hoarder-app-replace-cubox/)）。

## 修改 docker-compose.yml 文件

1. 创建名为 `remove-tracking.sh` 的 shell 脚本，在 `docker-compose.yml` 同一目录下

```sh
#!/bin/sh

# 检查文件是否已修改
if grep -q "return;" /ql/static/build/loaders/sentry.js; then
    echo "File already modified, starting normally"
    # 执行原始入口点命令
    exec ./docker/docker-entrypoint.sh
else
    echo "File not modified, applying changes and restarting"
    # 修改文件
    sed -i '/Sentry\.init/ s/^/return;/' /ql/static/build/loaders/sentry.js

    # 获取当前容器 ID
    CONTAINER_ID=$(cat /proc/self/cgroup | grep "docker" | sed 's/^.*\///' | tail -n 1)

    # 重启容器
    docker restart $CONTAINER_ID

    # 退出当前进程，让 Docker 重新启动容器
    exit 0
fi
```

2. 更新 docker-compose 配置，添加如下 `entrypoint` 字段

```yml
version: "3"

services:
  web:
    image: whyour/qinglong:latest
    volumes:
      - ./ql/data:/ql/data
      - ./remove-tracking.sh:/ql/remove-tracking.sh
    ports:
      - "5700:5700"
    restart: unless-stopped
    entrypoint: ["/bin/sh", "/remove-tracking.sh"]
```

`docker-compose up -d` 启动容器后，青龙面板将不再发送跟踪请求。

## 参考

1. [Github｜一直在发送dns请求 · Issue #2001](https://github.com/whyour/qinglong/issues/2001)
