---
author: Gaazeon
pubDatetime: 2024-03-25T09:33:00+08:00
modDatetime: 2026-12-11T16:45:00.000+08:00
title: "Tailscale on OpenWrt: Site-to-Site Subnet Router & P2P Setup Guide"
featured: true
draft: false
tags:
  - Self-hosting
description: "Install and configure Tailscale on OpenWrt for site-to-site LAN networking: opkg setup, UDP 41641 P2P firewall rules, subnet routing, and static routes."
locale: en
originalTitle: Tailscale Site to Site 点对点两台 OpenWrt 异地组网教程
slug: tailscale-site-to-site-openwrt-p2p
---

## Why I Needed This

I have two OpenWrt routers deployed simultaneously—one at home and one at my university campus. I needed mutual site-to-site network connectivity so that devices under each router's LAN subnet could reach each other directly without installing the Tailscale client on every endpoint. Most guides I found were incomplete or skipped critical firewall and routing steps, so here is a minimal setup that reliably achieves P2P direct connections.

## Steps

### 1. Install Tailscale on OpenWrt

On standard OpenWrt targets with sufficient flash storage, install and enable the official package first:

```sh
opkg update && opkg install tailscale
/etc/init.d/tailscale enable && /etc/init.d/tailscale start
```

> **Low-flash router note**: If your OpenWrt device has limited flash (such as 16 MB SPI NOR), use an external overlay (`extroot`) or a custom image built with Tailscale included via Image Builder / ImmortalWrt.

### 2. Open UDP 41641 and Enable Subnet Routes

The two key requirements for P2P site-to-site connectivity are:

- Allow Tailscale's direct P2P port **UDP `41641`** inbound in your OpenWrt firewall on both routers:

```sh
uci add firewall rule
uci set firewall.@rule[-1].name='Allow-Tailscale-UDP'
uci set firewall.@rule[-1].src='wan'
uci set firewall.@rule[-1].proto='udp'
uci set firewall.@rule[-1].dest_port='41641'
uci set firewall.@rule[-1].target='ACCEPT'
uci commit firewall
/etc/init.d/firewall restart
```

- Enable **subnet routes** for both OpenWrt nodes in the Tailscale admin console.

### Add static routes on both LANs

Assume:

- Site A LAN: `10.0.0.0/20` (router at `10.0.0.2`)
- Site B LAN: `10.118.48.0/20` (router at `10.118.48.2`)
- Tailnet CGNAT range (as used by Tailscale): `100.64.0.0/10`

On Site A, add routes towards the tailnet and the remote LAN via your OpenWrt router:

```plaintext
ip route add 100.64.0.0/10 via 10.0.0.2
ip route add 10.118.48.0/20 via 10.0.0.2
```

On Site B, do the symmetric routes:

```plaintext
ip route add 100.64.0.0/10 via 10.118.48.2
ip route add 10.0.0.0/20 via 10.118.48.2
```

![OpenWrt static route example](https://img.gaazeon.com/2024/05/openwrt202405042119416.avif)

### Start Tailscale with the right flags

Make sure you accept routes from the tailnet on both routers, and that you advertise your local subnets:

```sh
tailscale up \
  --advertise-routes=10.0.0.0/24,10.0.1.0/24 \
  --accept-routes \
  --snat-subnet-routes=false \
  --advertise-exit-node
```

> Use `--snat-subnet-routes=false` in true site-to-site routing if you want remote LAN hosts to see real client source IPs instead of the router's Tailscale IP (make sure the corresponding LAN firewall zones allow forwarding across `tailscale0`).

That’s it. With firewall, subnet routes and the static routes in place, clients behind both OpenWrt routers should be able to talk directly without installing the Tailscale client.

## Troubleshooting & FAQ

- **Verify whether P2P direct connection is active**: Run `tailscale status` or `tailscale ping <remote-tailscale-ip>`. If the output shows `direct` / `via <public-ip>:41641`, UDP hole punching succeeded; if it stays on `via relay(...)`, re-check UDP `41641` inbound firewall rules on both OpenWrt routers and ensure the upstream modem is not blocking symmetric NAT traversal.
- **`tailscale status` reports `NeedsLogin`**: Re-authenticate with `tailscale up` and open the printed URL, then enable **Disable key expiry** for router nodes in the Tailscale admin console. If it resets on reboot, verify Tailscale's state directory is stored on persistent flash rather than tmpfs.
- **OpenWrt + OpenClash / Exit Node traffic conflicts**: If you run OpenClash or another transparent proxy alongside a Tailscale Exit Node on OpenWrt, add `100.64.0.0/10` and both site LAN CIDRs to the proxy bypass / direct-route list so Fake-IP DNS and tproxy rules do not hijack site-to-site or tailnet traffic.
- **What self-hosted services work well over this site-to-site link?**: Once both LANs are bridged, you can access home services directly by private IP—such as a [self-hosted Karakeep bookmark archive](/en/posts/self-host-hoarder-replace-cubox/) or [a Qinglong automation container with Sentry tracking stripped](/en/posts/remove-tracking-qinglong/).

## References

1. [OpenWrt Wiki — Tailscale](https://openwrt.org/docs/guide-user/services/vpn/tailscale/start)
2. [Tailscale — Site‑to‑site networking](https://tailscale.com/kb/1214/site-to-site)
