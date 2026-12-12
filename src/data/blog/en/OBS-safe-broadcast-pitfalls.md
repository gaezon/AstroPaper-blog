---
author: Gaazeon
pubDatetime: 2025-06-22T20:00:00.000+08:00
modDatetime: 2026-12-12T08:38:00+08:00
title: "OBS Broadcast Delay: A 20-Second Dual-OBS Setup"
featured: false
draft: false
tags:
  - Live Streaming
description: "Set a 20-second stream delay in OBS, send the feed over RTMP or SRT, and use a second OBS instance to mute audio or switch scenes before going live."
locale: en
originalTitle: OBS 直播声音延迟与爆音排查：20 秒安全播出延时为何炸音频？双机 OBS 解决方案
slug: obs-live-streaming-safe-broadcast-delay-pitfalls
---

For a 20-second broadcast delay, enable **Settings → Advanced → Stream Delay** on the sending OBS and enter **20 seconds**. If you also need time to intervene, send that delayed feed to a second OBS over the LAN. Watch the live source and mute or switch scenes on the second OBS before the incident reaches its output.

## Background: why 'safe broadcast' is required

On Chinese platforms like Douyin, Kuaishou and Taobao Live, streams are reviewed by both AI and human moderators. A single slip can get a room suspended instantly. To mitigate risk, most teams keep a delay of at least **20 seconds** so operators have time to `DUMP/MUTE`. Top esports broadcasts sometimes go as high as 2 minutes. Viewers may complain about latency, but for businesses, giving the last‑mile moderator enough time to react is far more important than shaving a few seconds off the delay.

## A costly failure: the 20-second test

I didn't have a dedicated delay unit, but still wanted a 20‑second delay in OBS. How hard could it be?

### First attempt: assuming a filter could do it all

The plan was to use OBS's built‑in `Video Delay (Async)` filter:

```text
Filter → Video Delay (Async)
Delay  → 20000 ms
```

![obs-video-delay-filter](https://img.gaazeon.com/2025/06/obs-video-delay-filter.avif)

This filter applies to one source[^1]. My mix also included separate audio sources.

> So how should we delay the audio?

### How I tried to delay the audio

Here's what I tried:

1. In **Mixer → Advanced Audio Properties**, set the **Sync Offset** of all outbound audio sources to `20000 ms` to match the video delay.
2. I selected **Monitor and Output** to listen locally.

![obs-audio-sync-offset](https://img.gaazeon.com/2025/06/OBS-audio-sync-offset.avif)

**However, once pushed upstream, the live room soon turned into a disaster: intermittent crackling and unusable audio on the platform side.**

### What the YouTube test showed

When I repeated the test on YouTube with more than ten seconds of video delay, viewers heard crackling almost every time. Local monitoring alone missed it. The old OBS forum discussion about a 960 ms audio buffer[^2] doesn't establish a limit for Video Delay (Async) or explain the distortion in this test.

## How I split the work between two OBS instances

1. **Sender** — Mix audio and video normally. Reset the experimental offsets and filters, then apply Stream Delay to the complete output.
2. **Receiver** — Add the delayed feed as a Media Source and stream to the platform. Set hotkeys to mute that source or switch to a backup scene. Muting the sender won't change material already queued.
3. **Rehearsal** — Clap in view of the camera. Check the clap against the picture on a viewer device, measure the actual delay and rehearse switching away and back. Keep the backup scene on until the unwanted segment has passed.

### Minimal OBS‑only setup: no plugins, make OBS the server

#### Option 1: RTMP — Media Source + `listen=1`[^3]

This is the most compatible approach.

##### RTMP receiver (broadcast OBS)

1. Add a new "**Media Source**" to your scene.
2. **Uncheck** "Local File".
3. Enter the following in the "**Input**" field:

   ```text
   rtmp://0.0.0.0:1935/live/app
   ```

4. In the "**FFmpeg Options**", enter a key parameter:

   ```text
   listen=1
   ```

   After this step, your broadcast machine will be "listening" on port 1935, waiting for the streaming machine to connect.

##### RTMP sender (delay OBS)

1. Open `Settings` → `Stream`.
2. Select "**Custom**" for service.
3. Enter server address `rtmp://<broadcast-machine-IP>:1935/live/app`.
4. Stream key can be left blank or filled arbitrarily.

Then in OBS Settings → Advanced → Stream Delay, enable delay and set it to 20 seconds[^4]

![OBS-Intranet-RTMP-latency](https://img.gaazeon.com/2025/06/OBS-Intranet-RTMP-latency.avif)

Click "**Start Streaming**", and the delayed feed will appear steadily in your broadcast machine's media source.

---

#### Option 2: SRT — built into OBS 25+, lower latency

Since OBS 25.0, SRT is built‑in. Setup is simple, and its UDP nature usually performs better than TCP‑based RTMP on shaky networks.

##### SRT receiver (broadcast OBS)[^5]

```text
Media Source → uncheck Local File
Input = srt://0.0.0.0:6000?mode=listener
```

##### SRT sender (delay OBS)

```text
Settings → Stream → Custom
Server = srt://<broadcast-box IP>:6000?mode=caller
```

Enable **Stream Delay** in Settings → Advanced and set **20 s**.

Click **Start Streaming**; the picture arrives with lower end‑to‑end latency than RTMP.

Diagram (dual‑OBS over RTMP)

```mermaid
graph TD
accDescr: The sender delays the stream by 20 seconds. The receiver can mute it or switch scenes before streaming to the platform.
    subgraph A ["Real-time Machine"]
        A1["OBS Studio<br/>Capture Live Scene"]
        A2["Settings-Advanced-Stream Delay<br/>Enable 20s Delay"]
        A3["Stream Config<br/>rtmp://broadcast-machine-IP:1935/live/app"]
        A1 --> A2
        A2 --> A3
    end

    subgraph B ["Broadcast OBS"]
        B1["OBS Studio<br/>Broadcast Console"]
        B2["Media Source Config<br/>Listen RTMP Internal Stream<br/>listen=1"]
        B3["Mute or switch scenes<br/>Emergency Control"]
        B4["Stream Output<br/>Major Streaming Platforms"]
        B5["Firewall Settings<br/>Open Port 1935"]

        B1 --> B2
        B2 --> B3
        B3 --> B4
        B2 -.-> B5
    end

    C["Final Streaming Platform<br/>YouTube/Bilibili/etc"]

    A3 --> B2
    B4 --> C
```

---

## FAQ

**Q: Can the OBS‑NDI plugin achieve the same effect?**

A: No. NDI is built for real‑time, low‑latency transport. Using it for long LAN delays is the wrong tool for the job.

**Q: Do I need two OBS instances just to delay a stream?**

A: One instance with Stream Delay is enough for a fixed delay. The second gives the operator a place to change the delayed feed before it reaches the platform.

**Q: Should the internal Dual-OBS hop use RTMP or SRT?**

A: On a reliable wired Gigabit LAN, RTMP over TCP (`listen=1`) is a simple starting point; if your capture machine and broadcast machine are connected over lossy Wi-Fi or across sites, switch the internal hop to **SRT** (`mode=listener` / `mode=caller`)[^5] to handle packet recovery better.

---

### Extra notes

#### High-risk words (examples)

- Names/titles of state leaders
- Sensitive political events/slogans
- Minority languages (e.g., Tibetan) — current ASR often misclassifies and flags them

#### High-risk visuals

- Foreign nationals on camera
- Minors on camera
- National/party flags or emblems

Touching any of the above can get a live room suspended instantly. Hence **safe broadcast (delay + active monitoring for DUMP/MUTE)** is effectively mandatory for commercial streaming in China.

## Footnotes

[^1]: [OBS Studio — Video Delay (Async)](https://github.com/obsproject/obs-studio/blob/master/plugins/obs-filters/async-delay-filter.c)

[^2]: [MAX_BUFFERING_TICKS — Artificial Limit to Audio Sync Offset? | OBS 960 ms Audio Buffer Cap Discussion](https://obsproject.com/forum/threads/max_buffering_ticks-artificial-limit-to-audio-sync_offset.54867/)

[^3]: [OBS Forum Discussion "help with media source and rtmp" - Setting `listen=1` in media source makes OBS act as RTMP server](https://obsproject.com/forum/threads/help-with-media-source-and-rtmp.56959/)

[^4]: [OBS Forum Post "Adding a timed delay to my stream" - How to enable Broadcast/Stream Delay in Settings → Broadcast/Advanced](https://obsproject.com/forum/threads/adding-a-timed-delay-to-my-stream.2483/)

[^5]: [OBS Official Knowledge Base "SRT Protocol Streaming Guide" - Usage and meaning of `mode=listener` / `mode=caller` parameters in URLs](https://obsproject.com/kb/srt-protocol-streaming-guide)
