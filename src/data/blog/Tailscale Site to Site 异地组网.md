---
pubDatetime: 2024-03-25T09:33:00+08:00
modDatetime: 2026-12-12T08:38:00+08:00
title: Tailscale Site to Site 点对点两台 OpenWrt 异地组网教程
homeTitle: "让两处网络里的电脑彼此看见"
homeIntro: "想从另一处网络打开 NAS 里的文件，能不能只在两台路由器上装 Tailscale？"
description: "家里和学校各有一台 OpenWrt，怎样让两地电脑和 NAS 免装客户端就能互访？本文用两个 /20 网段演示 Tailscale 异地组网，按固件版本选择 apk 或 opkg，分别配置两端子网路由，说明旁路由何时需要静态回程路由，以及如何判断流量走直连还是中继。"
slug: tailscale-site-to-site-connect
featured: true
tags:
  - 自托管
originalTitle: Tailscale Site to Site 点对点两台 OpenWrt 异地组网教程
---

家里和学校各有一台 OpenWrt，我想从学校直接用内网 IP 访问家里的 NAS，又不想给每台电脑都装客户端。做法是让两台路由器各自通告本地网段，并接收对端路由。即使暂时走中继，也可以先验证两地能否互访。

## 1. 在两台 OpenWrt 上安装 Tailscale

根据 [OpenWrt 版本](https://openwrt.org/docs/guide-user/additional-software/apk) 选择下面一条安装命令。

```sh
# OpenWrt 25.12+
apk update && apk add tailscale
```

```sh
# OpenWrt 24.10 及更早版本
opkg update && opkg install tailscale
```

两端都启用并启动服务。

```sh
/etc/init.d/tailscale enable
/etc/init.d/tailscale start
```

## 2. 各自通告本地网段

两地网段不能重叠。先用 `sysctl net.ipv4.ip_forward` 确认 IPv4 转发值为 `1`，并检查 OpenWrt 防火墙是否允许所需流量在 LAN 和 `tailscale0` 之间转发。以下命令适用于初次配置，分别打开登录链接，将两台路由器加入同一个 tailnet。

```sh
# A (10.0.0.2)
tailscale up --advertise-routes=10.0.0.0/20 --accept-routes --snat-subnet-routes=false
```

```sh
# B (10.118.48.2)
tailscale up --advertise-routes=10.118.48.0/20 --accept-routes --snat-subnet-routes=false
```

在管理后台的 **Machines → Edit route settings** 分别批准两端通告的网段。再检查 tailnet 访问策略，按实际需要允许相应方向的主机和端口。关闭 SNAT 后，对端看到的是客户端原始内网 IP，回包也要能找到这个网段。

## 3. 检查回程路由

如果某一端的 OpenWrt 就是默认网关，该端跳过这一步。如果 OpenWrt 是旁路由，在该端的**主路由**上把去往对端网段的下一跳设为本地 OpenWrt。下面是临时的 Linux 路由命令，验证后记得在网关配置中保存。

```sh
# A 端主路由
ip route add 10.118.48.0/20 via 10.0.0.2
```

```sh
# B 端主路由
ip route add 10.0.0.0/20 via 10.118.48.2
```

![OpenWrt 静态路由示例](https://img.gaazeon.com/2024/05/openwrt202405042119416.avif)

## 4. 验证两地互访和 P2P 直连

先用 A 端电脑通过内网 IP 访问 B 端允许访问的服务，再反向验证一次。若只有两台路由器能互通，检查转发、回程路由、访问策略和目标主机防火墙。

在路由器上执行 `tailscale ping <对端的Tailscale_IP>`。最初几次响应可能走中继，随后转为直连。如果一直走中继，在两端运行 `tailscale netcheck` 检查网络环境。多数情况下无需手动开放端口。遇到严格的 NAT 限制时，在有公网可达地址的一端放行 [Tailscale 使用的 UDP 端口](https://tailscale.com/docs/reference/faq/firewall-ports)（默认 `41641`）可能有帮助。

## 常见问题排查（FAQ）

**Q：`tailscale status` 显示 `NeedsLogin` 或重启后掉线怎么办？**  
A：`NeedsLogin` 说明当前 OpenWrt 节点尚未完成认证，或重启后 `/var/lib/tailscale` 状态目录未持久化。先执行 `tailscale up` 并打开终端输出的授权 URL 完成登录；若重启后反复回到 `NeedsLogin`，请检查 OpenWrt 固件是否把状态目录放在了内存临时目录中，确保将状态持久化到闪存目录，并在后台确认节点未因 Key 过期失效（可在 Admin Console 中开启 **Disable key expiry**）。

**Q：什么情况下必须在 OpenWrt 里手动添加静态路由？**  
A：如果 Tailscale 本身就跑在两地的主路由上，主路由通常直接掌握本地网段转发；只有当 Tailscale 部署在**旁路由**（例如 `10.0.0.2`）而局域网设备默认网关指向主路由时，才需要在主路由或客户端上添加静态路由，避免去程/回程路由不对称导致能 ping 通网关却无法访问内网服务。

**Q：异地组网打通后常用来访问什么自托管服务？**  
A：两地内网互通后，出门在外或异地办公就可以直接通过内网 IP 访问家里的 NAS 服务，例如我日常用来替代第三方付费剪藏的 [自建 Karakeep（原 Hoarder）剪藏服务](/posts/hoarder-app-replace-cubox/)、排查家中 [青龙面板移除 Sentry 跟踪请求](/posts/remove-tracking-qinglong/) 这类自托管容器的日志。

## 参考

1. [[OpenWrt Wiki] Tailscale --- [OpenWrt 维基] Tailscale](https://openwrt.org/docs/guide-user/services/vpn/tailscale/start)
2. [[Tailscale] tailscale 官方 site to site 组网说明](https://tailscale.com/kb/1214/site-to-site)
