---
pubDatetime: 2024-03-25T09:33:00+08:00
modDatetime: 2026-12-09T09:45:00+08:00
title: Tailscale Site to Site 点对点两台 OpenWrt 异地组网教程
description: 两台 OpenWrt 软路由使用 Tailscale 实现 Site-to-Site 点对点异地组网完整教程：详解放行 UDP 41641 端口实现 P2P 直连、开启子网路由、配置两地局域网静态路由互通，以及 NeedsLogin 等常见故障排查方法。
slug: tailscale-site-to-site-connect
featured: true
tags:
  - 自托管
originalTitle: Tailscale Site to Site 点对点两台 OpenWrt 异地组网教程
---

## 前言

因为家里和学校同时放了 2 台 OpenWrt 路由，需要相互组网方便在子网中每一个路由下的客户端不需要下载 tailscale 客户端便能相互访问，参考了网上做法都不对，于是自己写了这个教程。

## 具体做法

此处省略 OpenWrt 安装 tailscale 的具体操作，下面聚焦实现「两地局域网（两个网段）免装客户端直接互通」与「P2P 直连」的三个关键配置。

### 1. 防火墙放行 UDP 41641 端口（实现 P2P 直连）

Tailscale 默认使用 **UDP `41641`** 端口建立 WireGuard 加密隧道并完成 NAT 穿透。若 OpenWrt 防火墙未放行该入站端口，两端往往只能退化为官方 DERP 服务器中继转发，带宽受限且延迟显著升高。

在 OpenWrt LuCI 后台前往 **网络 → 防火墙 → 通信规则（Traffic Rules）** 新建规则，或直接在 `/etc/config/firewall` 中追加：

```ini
config rule
    option name 'Allow-Tailscale-UDP-41641'
    option src 'wan'
    option proto 'udp'
    option dest_port '41641'
    option target 'ACCEPT'
```

修改后执行 `/etc/init.d/firewall restart` 使规则生效。若路由器上层还有光猫或主路由，建议同时做 UDP `41641` 端口转发或将光猫改为桥接模式，以提高 P2P 打洞成功率。

### 2. 开启子网路由（Subnet Routes）并授权

两台 OpenWrt 节点都需要在启动时声明各自局域网网段并接收对端路由（Site-to-Site 场景建议配合 `--snat-subnet-routes=false` 以保留源客户端真实 IP，详见官方文档[^2]）：

```sh
tailscale up --advertise-routes=10.0.0.0/20 --accept-routes --snat-subnet-routes=false
```

若还需要把其中一台路由器作为出口节点（Exit Node），再追加 `--advertise-exit-node`。命令执行后，前往 **Tailscale 管理后台（Admin Console）→ Machines**，在对应节点右侧菜单 **Edit route settings** 中勾选批准声明的子网网段。

### 3. 修改静态路由表（让网段内设备直接互通）

当你希望路由器底下的 NAS、PC、服务器不安装 Tailscale 客户端也能直接访问对端局域网时，需要在两端局域网默认网关（或对应客户端）配置静态路由，将发往 Tailnet（`100.64.0.0/10`）与对端 LAN 网段的流量指向本地运行 Tailscale 的 OpenWrt 旁路由或主路由：

A：10.0.0.0/20 子网，需要添加一条到 tailnet 和远程 10.118.48.0/20 LAN 的静态路由：

```plaintext
ip route add 100.64.0.0/10 via 10.0.0.2
ip route add 10.118.48.0/20 via 10.0.0.2
```

B：同样，10.118.48.0/20 子网，添加一条到 tailnet 和到远程 10.0.0.0/20 LAN 的静态路由：

```plaintext
ip route add 100.64.0.0/10 via 10.118.48.2
ip route add 10.0.0.0/20 via 10.118.48.2
```

![openwrt 静态路由设置例子](https://img.gaazeon.com/2024/05/openwrt202405042119416.avif)

然后两台 OpenWrt 的 `tailscale up` 启动参数中务必保留 `--accept-routes`，例如：

```sh
tailscale up --advertise-routes=10.0.0.0/24,10.0.1.0/24 --accept-routes --advertise-exit-node
```

### 4. 验证是否成功建立 P2P 直连

配置完成后，可在任意一端 OpenWrt SSH 中运行以下命令检查链路状态：

```sh
tailscale status
tailscale ping <对端OpenWrt的Tailscale_IP>
```

若 `tailscale ping` 输出 `pong ... via <公网IP>:41641`（或 `tailscale status` 显示 `direct` 而非 `relay`），即说明两台 OpenWrt 已实现 P2P 点对点直连；若显示 `via relay(...)`，优先检查双端 UDP `41641` 端口与上层光猫 NAT 类型。

## 常见问题排查（FAQ）

**Q：`tailscale status` 显示 `NeedsLogin` 或重启后掉线怎么办？**  
A：`NeedsLogin` 说明当前 OpenWrt 节点尚未完成认证，或重启后 `/var/lib/tailscale` 状态目录未持久化。先执行 `tailscale up` 并打开终端输出的授权 URL 完成登录；若重启后反复回到 `NeedsLogin`，请检查 OpenWrt 固件是否把状态目录放在了内存临时目录中，确保将状态持久化到闪存目录，并在后台确认节点未因 Key 过期失效（可在 Admin Console 中开启 **Disable key expiry**）。

**Q：什么情况下必须在 OpenWrt 里手动添加静态路由？**  
A：如果 Tailscale 本身就跑在两地的主路由上，主路由通常直接掌握本地网段转发；只有当 Tailscale 部署在**旁路由**（例如 `10.0.0.2`）而局域网设备默认网关指向主路由时，才需要在主路由或客户端上添加静态路由，避免去程/回程路由不对称导致能 ping 通网关却无法访问内网服务。

**Q：异地组网打通后常用来访问什么自托管服务？**  
A：两地内网互通后，出门在外或异地办公就可以直接通过内网 IP 访问家里的 NAS 服务，例如我日常用来替代第三方付费剪藏的 [自建 Karakeep（原 Hoarder）剪藏服务](/posts/hoarder-app-replace-cubox/)、排查家中 [青龙面板移除 Sentry 跟踪请求](/posts/remove-tracking-qinglong/) 这类自托管容器的日志，甚至调试跨局域网推流场景（例如 [OBS 安全播出延时与双机推流方案](/posts/OBS-safe-broadcast-pitfalls/) 中的内部流转发）。

## 参考

1. [[OpenWrt Wiki] Tailscale --- [OpenWrt 维基] Tailscale](https://openwrt.org/docs/guide-user/services/vpn/tailscale/start)
2. [[Tailscale] tailscale 官方 site to site 组网说明](https://tailscale.com/kb/1214/site-to-site)
