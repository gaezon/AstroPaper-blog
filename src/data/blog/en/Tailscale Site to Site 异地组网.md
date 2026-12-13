---
author: Gaazeon
pubDatetime: 2024-03-25T09:33:00+08:00
modDatetime: 2026-12-12T08:38:00+08:00
title: "Tailscale on OpenWrt: Connect Two LANs Site to Site"
homeTitle: "Bringing two networks together"
homeIntro: "I wanted to reach my NAS from another network. Could I run Tailscale on just the two routers?"
featured: true
draft: false
tags:
  - Self-hosting
description: "Connect two OpenWrt LANs with Tailscale. Install with apk or opkg, advertise both subnets, set return routes and check for a direct connection."
locale: en
originalTitle: Tailscale Site to Site 点对点两台 OpenWrt 异地组网教程
slug: tailscale-site-to-site-openwrt-p2p
---

I wanted to reach my home NAS from campus without installing Tailscale on every computer. Each OpenWrt router advertises its own LAN and accepts the other site's route. A relay can carry the traffic while you troubleshoot a direct connection.

## 1. Install Tailscale on both routers

Choose **one** command for your [OpenWrt version](https://openwrt.org/docs/guide-user/additional-software/apk).

```sh
# OpenWrt 25.12+
apk update && apk add tailscale
```

```sh
# OpenWrt 24.10 and earlier
opkg update && opkg install tailscale
```

Enable and start the service on both routers.

```sh
/etc/init.d/tailscale enable
/etc/init.d/tailscale start
```

## 2. Advertise each LAN

Use two non-overlapping subnets. Check that IPv4 forwarding is enabled (`sysctl net.ipv4.ip_forward` returns `1`) and that the OpenWrt firewall permits the intended traffic between the LAN and `tailscale0`. These examples assume a fresh setup. Follow the login link on each router to join the same tailnet.

```sh
# A (10.0.0.2)
tailscale up --advertise-routes=10.0.0.0/20 --accept-routes --snat-subnet-routes=false
```

```sh
# B (10.118.48.2)
tailscale up --advertise-routes=10.118.48.0/20 --accept-routes --snat-subnet-routes=false
```

In **Machines → Edit route settings**, approve each advertised subnet. Check the tailnet access policy separately for the hosts and ports you need in each direction. Disabling SNAT preserves the original LAN address, so replies need a route back to that subnet.

## 3. Check the return path

If OpenWrt is already the default gateway at a site, skip the extra route there. Otherwise add the corresponding route **on that site's default gateway**, pointing to the local OpenWrt device. These Linux commands are temporary. Save the route in the gateway configuration to survive a reboot.

```sh
# Gateway at A
ip route add 10.118.48.0/20 via 10.0.0.2
```

```sh
# Gateway at B
ip route add 10.0.0.0/20 via 10.118.48.2
```

![OpenWrt static route example](https://img.gaazeon.com/2024/05/openwrt202405042119416.avif)

## 4. Test LAN access and check for P2P

From a computer at A, open a permitted service on a host at B by its LAN IP. Repeat in reverse. If only the routers can communicate, check forwarding, return routes, access policies and the destination host's firewall.

Run `tailscale ping <peer-tailscale-ip>` on a router. An initial relay response can switch to a direct address. If it stays relayed, run `tailscale netcheck` on both sides. Allowing inbound traffic on [Tailscale's UDP port](https://tailscale.com/docs/reference/faq/firewall-ports) (default `41641`) on one reachable router can help with restrictive NAT. Most setups need no manual port opening.

## Troubleshooting & FAQ

- **`tailscale status` reports `NeedsLogin`**: Re-authenticate with `tailscale up` and open the printed URL, then enable **Disable key expiry** for router nodes in the Tailscale admin console. If it resets on reboot, verify Tailscale's state directory is stored on persistent flash rather than tmpfs.
- **OpenWrt + OpenClash / Exit Node traffic conflicts**: If you run OpenClash or another transparent proxy alongside a Tailscale Exit Node on OpenWrt, add `100.64.0.0/10` and both site LAN CIDRs to the proxy bypass / direct-route list so Fake-IP DNS and tproxy rules do not hijack site-to-site or tailnet traffic.
- **What self-hosted services work well over this site-to-site link?**: Once both LANs are routed, you can access home services directly by private IP—such as a [self-hosted Karakeep bookmark archive](/en/posts/self-host-hoarder-replace-cubox/) or [a Qinglong automation container with Sentry tracking stripped](/en/posts/remove-tracking-qinglong/).

## References

1. [OpenWrt Wiki — Tailscale](https://openwrt.org/docs/guide-user/services/vpn/tailscale/start)
2. [Tailscale — Site‑to‑site networking](https://tailscale.com/kb/1214/site-to-site)
