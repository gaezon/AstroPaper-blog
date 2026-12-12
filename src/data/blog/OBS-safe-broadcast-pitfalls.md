---
author: Gaazeon
pubDatetime: 2025-06-22T20:00:00.000+08:00
modDatetime: 2026-12-12T08:38:00+08:00
title: "OBS 直播声音延迟与爆音排查：20 秒安全播出延时为何炸音频？双机 OBS 解决方案"
slug: OBS-safe-broadcast-pitfalls
featured: false
draft: false
tags:
  - 直播
description: "OBS 直播要延时 20 秒，怎样让声音和画面一起送到观众端？从一次直播爆音的实测说起，介绍如何在发送端开启直播延时，通过内网 RTMP 或 SRT 把音视频送到第二台 OBS，在播出端静音或切换备用画面，并从观众端检查音画同步和实际延时。"
originalTitle: OBS 直播声音延迟与爆音排查：20 秒安全播出延时为何炸音频？双机 OBS 解决方案
---

要让观众晚 20 秒看到直播，在发送端 OBS 的**设置 → 高级 → 直播延时**里启用延时，填 **20 秒**。如果还需要人工干预，就把这路延时流通过内网送到第二台 OBS。导播看实时画面，发现问题后，在对应片段到达第二台 OBS 前静音或切到备用场景。

## 背景：为什么国内直播必须做「安全播出」

在抖音、快手、淘宝直播等国内平台，直播间会被 AI 与人工双重审核，稍有不慎就可能触发秒封。因此，大多数机构都会预留 **20 秒以上的延时**，给后台运营同事留出 `DUMP/MUTE` 的反应时间。某大厂的电竞直播，为了规避风险，甚至有高达 2 分钟的延时。虽然这常被观众诟病「播出画面比实时对局慢太多」，但对于商业公司而言，给最后把关的人留出充足的反应时间来处理可能违规声音或画面，其重要性远超被观众吐槽画面延迟。

## 前言：一个价值 20 秒的翻车现场

没有专业的延时机，但却想在 OBS 里实现 20 秒「安全延时」，应该如何做呢？

### 初步尝试：天真地以为滤镜能搞定一切

经过一番寻找，计划是使用 OBS 自带的 `Video Delay (Async)` 滤镜，来实现

```text
滤镜 → 视频延迟（异步）（Video Delay (Async)）
延迟：20000 ms
```

![obs-video-delay-filter](https://img.gaazeon.com/2025/06/obs-video-delay-filter.avif)

这个滤镜作用于单个来源[^1]，而我的混音里还有独立的音频源。

> 那声音应该如何处理延时呢？

### 声音这一段：我的做法

我当时的尝试流程如下：

1. 在 **混音器 → 高级音频属性** 中，把需要直播出去的各路音频源的「同步偏移 (Sync Offset)」全部填成 `20000 ms`，力求与视频帧保持同一延迟。
2. 在「音频监控」里选择「监听并输出」，在本地监听混音。

![obs-audio-sync-offset](https://img.gaazeon.com/2025/06/OBS-audio-sync-offset.avif)

**然而，推流到远程服务器后，直播开始没多久，直播间瞬间变成事故现场，负责监流的同事反馈间歇性出现噼里啪啦的爆音，直播画面无法使用！**

### 在 YouTube 上复测

我把视频延时拉到 10 秒以上，在 YouTube 反复推流，观众端几乎每次都能听到爆音。只听本地监听，很容易漏掉这个问题。旧版 OBS 论坛里讨论过 960 ms 的音频缓冲[^2]，但这条记录无法证明视频滤镜有同样的上限，也不足以解释这次爆音的原因。

## 双机 OBS 怎么分工

1. **发送端**负责采集和混音。撤掉试验用的滤镜和同步偏移，在输出时对整路音视频开启直播延时。
2. **播出端**用媒体源接收延时流，推送到直播平台。给这个媒体源设置静音快捷键，再准备一个备用场景。此时去发送端静音，已经进队列的声音仍会播出。
3. **开播前演练**时，对着镜头拍手，在观众端核对画面和拍手声，测一下实际延时。再练习一次切走和切回，等需要避开的片段完整走过播出端后再恢复。

### 用 OBS 实现的极简方案：无需插件，OBS 变身推流服务器

#### 方案一：RTMP — 媒体源 + `listen=1`[^3]

这是最经典、兼容性最好的方案。

##### RTMP 接收端 (播出机 OBS)

1. 在场景中添加一个新的「**媒体源**」。
2. **取消勾选**「本地文件」。
3. 在「**输入**」框中填入：

   ```text
   rtmp://0.0.0.0:1935/live/app
   ```

4. 在「**FFmpeg 选项**」中，填入一个关键参数：

   ```text
   listen=1
   ```

   做完这一步，你的播出机就已经在 1935 端口「竖起耳朵」，等待推流机「上门」。

##### RTMP 发送端 (延时机 OBS)

1. 打开 `设置` → `推流`。
2. 服务选「**自定义**」。
3. 服务器地址填写 `rtmp://<播出机 IP>:1935/live/app`。
4. 串流密钥无需填写或随意填写。

接着在 OBS 设置-高级-直播延时，启动延迟，这里设置为 20 秒[^4]

![OBS-Intranet-RTMP-latency](https://img.gaazeon.com/2025/06/OBS-Intranet-RTMP-latency.avif)

点击「**开始推流**」，延时画面就会稳稳地出现在播出机的媒体源里。

---

#### 同理，方案二：SRT — OBS 25+ 内置，更低延迟

自 OBS 25.0 起，官方内置 SRT 协议，配置更简单；其基于 UDP 的特性在网络状况不佳时通常优于基于 TCP 的 RTMP

##### SRT 接收端 (播出机 OBS)[^5]

```text
媒体源 → 取消勾选「本地文件」
输入 = srt://0.0.0.0:6000?mode=listener
```

##### SRT 发送端 (延时机 OBS)

```text
设置 → 推流 → 自定义
服务器 = srt://<播出机 IP>:6000?mode=caller
```

在 OBS 设置-高级-直播延时，启动延迟，设置为 20 秒

同样，点击「**开始推流**」，画面即达，此时使用 SRT 协议的延时画面，会比 RTMP 的延迟更低。

图示（以双机 OBS RTMP 传输为例）

```mermaid
graph TD
accDescr: 发送端将音视频延时 20 秒，播出端接收内网流，可在推向平台前静音或切换场景。
    subgraph A ["实时机 Real-time Machine"]
        A1["OBS Studio 捕捉现场画面"]
        A2["设置-高级-直播延时启动20秒延迟"]
        A3["推流至 rtmp://播出机IP:1935/live/app"]
        A1 --> A2
        A2 --> A3
    end

    subgraph B ["播出机 Broadcast OBS"]
        B1["OBS Studio 导播操作台"]
        B2["媒体源配置监听RTMP内网流 listen=1"]
        B3["静音或切换场景 紧急控制"]
        B4["推流输出各大直播平台"]
        B5["防火墙设置开放1935端口"]

        B1 --> B2
        B2 --> B3
        B3 --> B4
        B2 -.-> B5
    end

    C["最终直播平台 YouTube/Bilibili等"]

    A3 --> B2
    B4 --> C
```

---

## 常见问答 (FAQ)

**Q: 用 OBS-NDI 插件可以实现上述效果吗？**

A: 不可以。NDI 插件只用于**实时传输**，特点就是为了低延迟，用来做局域网内延时，是本末倒置。

**Q: 只想让直播晚 20 秒播出，也需要两台 OBS 吗？**

A: 单台 OBS 开启直播延时就能做到。第二台的作用是让导播有机会在延时流发往平台之前切画面或静音。

**Q: OBS 音频监听（Monitor）有延迟，和直播推流的「安全延时」是一回事吗？**

A: 不是一回事。本地音频监听延迟通常来自声卡采样率/驱动缓冲或蓝牙耳机延时；而商业直播要求的「20 秒以上安全播出延时」是指让直播间观众端整体延后接收推流，同时让导播在本地实时画面中完成切屏或静音拦截。

**Q: 观众端的延时为什么会超过 20 秒？**

A: 20 秒是发送端设置的延时，内网传输、转码和平台播放器缓冲还会增加等待时间。

---

### 补充

#### 直播间高危词汇（举例）

- 「总书记」等党和国家领导人职务/姓名（幽默的是，笔者亲历过就算现场嘉宾说的是，「高举 xxx 同志思想旗帜」，这种正面宣传也可能导致直播间会被封禁）
- 各类敏感政治事件（8²事件）、口号
- 少数民族语言（如藏语）——平台语音识别模型无法及时判别，极易被误判违规

#### 直播间高危画面

- 境外人士出镜
- 未成年人出镜
- 国旗、党旗、国徽、党徽等官方标识

只要踩到以上任意一条，直播间都有被立即封禁的风险。

**安全播出（延时 + 实时监控处理问题声音画面）** 因而成为国内做商业直播的标配。

## Footnotes

[^1]: [OBS Studio — Video Delay (Async)](https://github.com/obsproject/obs-studio/blob/master/plugins/obs-filters/async-delay-filter.c)

[^2]: [MAX_BUFFERING_TICKS — Artificial Limit to Audio Sync Offset? | OBS 960 ms 音频缓冲上限讨论](https://obsproject.com/forum/threads/max_buffering_ticks-artificial-limit-to-audio-sync_offset.54867/)

[^3]: [OBS Forum 讨论 "help with media source and rtmp" 指出 `media source` 中设置 `listen=1` 可使 OBS 充当 RTMP 服务器](https://obsproject.com/forum/threads/help-with-media-source-and-rtmp.56959/)

[^4]: [OBS 论坛帖子 "Adding a timed delay to my stream" 说明在 Settings → Broadcast/Advanced 中可直接启用 Broadcast/Stream Delay](https://obsproject.com/forum/threads/adding-a-timed-delay-to-my-stream.2483/)

[^5]: [OBS 官方知识库《SRT Protocol Streaming Guide》阐述在 URL 中使用 `mode=listener` / `mode=caller` 等参数的写法与含义](https://obsproject.com/kb/srt-protocol-streaming-guide)
