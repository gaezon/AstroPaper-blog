import { EventEmitter } from "node:events";
import type { ClientRequest, IncomingMessage } from "node:http";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import {
  extractImageUrl,
  isSafeIPAddress,
  isSafeURL,
  probeRemoteImageSize,
  resolveSafeAddress,
  scanMarkdownContent,
  type HostLookupFn,
  type SafeRequestFn,
} from "../../scripts/fetch-image-sizes";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

function createMockRequestFn(
  handler: (
    protocol: "http:" | "https:",
    options: Parameters<SafeRequestFn>[1],
    socket: EventEmitter & { remoteAddress?: string },
    emitResponse: (response: {
      statusCode: number;
      headers?: Record<string, string>;
      body?: Buffer;
      socketRemoteAddress?: string;
    }) => void
  ) => void
): SafeRequestFn {
  return (protocol, options, callback) => {
    const req = new EventEmitter() as EventEmitter & ClientRequest;
    const socket = new EventEmitter() as EventEmitter & {
      remoteAddress?: string;
    };

    req.destroy = vi.fn(() => req);
    req.end = vi.fn(() => {
      queueMicrotask(() => {
        req.emit("socket", socket);
        handler(protocol, options, socket, response => {
          const stream = new PassThrough() as PassThrough & IncomingMessage;
          stream.statusCode = response.statusCode;
          stream.headers = response.headers ?? {};
          const resSocket = ("socketRemoteAddress" in response
            ? { remoteAddress: response.socketRemoteAddress }
            : socket) as unknown as IncomingMessage["socket"];
          stream.socket = resSocket;

          callback(stream);
          if (response.body) {
            stream.end(response.body);
          } else {
            stream.end();
          }
        });
      });
      return req;
    });

    return req;
  };
}

describe("fetch-image-sizes SSRF protection", () => {
  it.each([
    "https://img.gaazeon.com/2025/04/example.avif",
    "http://cdn.example.org/assets/photo.png?width=800",
    "https://8.8.8.8/image.png",
    "https://[2001:4860:4860::8888]/logo.png",
  ])("allows public HTTP(S) image URL %s", url => {
    expect(isSafeURL(url)).toBe(true);
  });

  it.each([
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "ftp://example.com/image.png",
    "https://user:pass@example.com/image.png",
    "http://localhost/secret.png",
    "http://localhost./secret.png",
    "http://api.localhost/secret.png",
    "http://nas.local/secret.png",
    "http://127.0.0.1/secret.png",
    "http://127.1.2.3:8080/secret.png",
    "http://10.0.0.1/secret.png",
    "http://172.16.0.1/secret.png",
    "http://172.31.255.255/secret.png",
    "http://192.168.1.1/secret.png",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/internal.png",
    "http://0.0.0.0/secret.png",
    "http://0/secret.png",
    "http://2130706433/secret.png",
    "http://0x7f000001/secret.png",
    "http://[::1]/secret.png",
    "http://[::]/secret.png",
    "http://[fe80::1]/secret.png",
    "http://[fc00::1]/secret.png",
    "http://[fd12:3456::1]/secret.png",
    "http://[::ffff:127.0.0.1]/secret.png",
    "http://[::ffff:10.0.0.1]/secret.png",
    "http://[::ffff:169.254.169.254]/secret.png",
  ])("blocks unsafe or internal URL %s", url => {
    expect(isSafeURL(url)).toBe(false);
  });

  it("allows public CGNAT-adjacent non-reserved IPv4 addresses", () => {
    expect(isSafeURL("https://172.32.0.1/image.png")).toBe(true);
    expect(isSafeURL("https://100.128.0.1/image.png")).toBe(true);
  });

  it("extracts URLs from angle-bracket and titled Markdown image syntax", () => {
    expect(extractImageUrl('https://img.gaazeon.com/a.avif "Title"')).toBe(
      "https://img.gaazeon.com/a.avif"
    );
    expect(extractImageUrl('<https://img.gaazeon.com/b.avif> "Title"')).toBe(
      "https://img.gaazeon.com/b.avif"
    );
    expect(extractImageUrl("")).toBeNull();
  });

  it("filters out unsafe SSRF URLs when scanning markdown content", () => {
    const markdown = [
      "![ok](https://img.gaazeon.com/ok.avif)",
      "![loopback](http://127.0.0.1/admin.png)",
      "![metadata](http://169.254.169.254/latest/meta-data/)",
      "![mapped](http://[::ffff:127.0.0.1]/internal.png)",
      "![relative](/assets/local.png)",
      "![angle](<https://cdn.example.com/chart.png> 'Chart')",
    ].join("\n");

    expect(scanMarkdownContent(markdown)).toEqual([
      "https://img.gaazeon.com/ok.avif",
      "https://cdn.example.com/chart.png",
    ]);
  });

  describe("isSafeIPAddress", () => {
    it.each([
      "93.184.216.34",
      "8.8.8.8",
      "172.32.0.1",
      "100.128.0.1",
      "2001:4860:4860::8888",
      "2606:4700:4700::1111",
    ])("allows public IP %s", ip => {
      expect(isSafeIPAddress(ip)).toBe(true);
    });

    it.each([
      "0.0.0.0",
      "10.0.0.1",
      "100.64.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.168.1.1",
      "198.18.0.1",
      "224.0.0.1",
      "::",
      "::1",
      "fe80::1",
      "fc00::1",
      "fd12:3456::1",
      "ff02::1",
      "fe80::1%eth0",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "::127.0.0.1",
      "64:ff9b::10.0.0.1",
      "2002:7f00:0001::1",
      "not-an-ip",
    ])("blocks private, reserved, or embedded-private IP %s", ip => {
      expect(isSafeIPAddress(ip)).toBe(false);
    });
  });

  describe("resolveSafeAddress & network probing SSRF checks", () => {
    it("blocks hostnames resolving to internal IPs before making an HTTP request", async () => {
      const requestFn = vi.fn<SafeRequestFn>();
      const lookup: HostLookupFn = async () => [
        { address: "169.254.169.254", family: 4 },
      ];

      await expect(
        resolveSafeAddress(new URL("https://img.example.com/a.png"), lookup)
      ).rejects.toThrow(/Unsafe DNS resolution/);

      await expect(
        probeRemoteImageSize("https://img.example.com/a.png", {
          lookup,
          requestFn,
        })
      ).rejects.toThrow(/Unsafe DNS resolution/);
      expect(requestFn).not.toHaveBeenCalled();
    });

    it("blocks multi-record DNS responses if any returned record is private", async () => {
      const requestFn = vi.fn<SafeRequestFn>();
      const lookup: HostLookupFn = async () => [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.1", family: 4 },
      ];

      await expect(
        probeRemoteImageSize("https://img.example.com/dual.png", {
          lookup,
          requestFn,
        })
      ).rejects.toThrow(/Unsafe DNS resolution/);
      expect(requestFn).not.toHaveBeenCalled();
    });

    it("blocks redirects targeting internal IPs or unsafe protocols", async () => {
      const requestCalls: string[] = [];
      const lookup: HostLookupFn = async hostname => {
        if (hostname === "public.example.com") {
          return [{ address: "93.184.216.34", family: 4 }];
        }
        if (hostname === "rebind.example.com") {
          return [{ address: "10.0.0.5", family: 4 }];
        }
        return [{ address: "93.184.216.35", family: 4 }];
      };

      const literalRedirectFn = createMockRequestFn(
        (_protocol, options, socket, emitResponse) => {
          requestCalls.push(String(options.hostname));
          socket.remoteAddress = "93.184.216.34";
          emitResponse({
            statusCode: 302,
            headers: { location: "http://169.254.169.254/latest/meta-data/" },
          });
        }
      );

      await expect(
        probeRemoteImageSize("https://public.example.com/cover.png", {
          lookup,
          requestFn: literalRedirectFn,
        })
      ).rejects.toThrow(/Unsafe image URL blocked/);
      expect(requestCalls).toEqual(["public.example.com"]);

      requestCalls.length = 0;
      const dnsRedirectFn = createMockRequestFn(
        (_protocol, options, socket, emitResponse) => {
          requestCalls.push(String(options.hostname));
          socket.remoteAddress = "93.184.216.34";
          emitResponse({
            statusCode: 302,
            headers: { location: "https://rebind.example.com/secret.png" },
          });
        }
      );

      await expect(
        probeRemoteImageSize("https://public.example.com/cover.png", {
          lookup,
          requestFn: dnsRedirectFn,
        })
      ).rejects.toThrow(/Unsafe DNS resolution/);
      expect(requestCalls).toEqual(["public.example.com"]);

      const schemeRedirectFn = createMockRequestFn(
        (_protocol, _options, socket, emitResponse) => {
          socket.remoteAddress = "93.184.216.34";
          emitResponse({
            statusCode: 301,
            headers: { location: "file:///etc/passwd" },
          });
        }
      );

      await expect(
        probeRemoteImageSize("https://public.example.com/cover.png", {
          lookup,
          requestFn: schemeRedirectFn,
        })
      ).rejects.toThrow(/Unsafe image URL blocked/);
    });

    it("rejects sockets connecting to an unsafe remoteAddress despite public DNS", async () => {
      const lookup: HostLookupFn = async () => [
        { address: "93.184.216.34", family: 4 },
      ];

      const sneakyConnectFn = createMockRequestFn(
        (_protocol, options, socket, emitResponse) => {
          // Verify pinned lookup returns pre-validated public IP in both modes
          const lookupOpt = options.lookup;
          expect(typeof lookupOpt).toBe("function");
          lookupOpt?.("public.example.com", { all: true }, (err, addresses) => {
            expect(err).toBeNull();
            expect(addresses).toEqual([
              { address: "93.184.216.34", family: 4 },
            ]);
          });
          lookupOpt?.("public.example.com", {}, (err, address, family) => {
            expect(err).toBeNull();
            expect(address).toBe("93.184.216.34");
            expect(family).toBe(4);
          });

          socket.remoteAddress = "::ffff:127.0.0.1";
          socket.emit("connect");
          emitResponse({
            statusCode: 200,
            body: PNG_1X1,
            socketRemoteAddress: "::ffff:127.0.0.1",
          });
        }
      );

      await expect(
        probeRemoteImageSize("https://public.example.com/cover.png", {
          lookup,
          requestFn: sneakyConnectFn,
        })
      ).rejects.toThrow(/Blocked unsafe remote address/);
    });

    it("follows safe redirects within maxRedirects and returns probed image dimensions", async () => {
      const lookup: HostLookupFn = async () => [
        { address: "93.184.216.34", family: 4 },
      ];
      let hop = 0;

      const safeRedirectFn = createMockRequestFn(
        (_protocol, options, socket, emitResponse) => {
          hop++;
          socket.remoteAddress = "93.184.216.34";
          if (hop === 1) {
            expect(options.servername).toBe("img.example.com");
            emitResponse({
              statusCode: 302,
              headers: { location: "/cdn/final.png" },
            });
            return;
          }

          expect(options.path).toBe("/cdn/final.png");
          emitResponse({
            statusCode: 200,
            body: PNG_1X1,
          });
        }
      );

      await expect(
        probeRemoteImageSize("https://img.example.com/initial.png", {
          lookup,
          requestFn: safeRedirectFn,
          maxRedirects: 2,
        })
      ).resolves.toEqual({ width: 1, height: 1 });

      hop = 0;
      await expect(
        probeRemoteImageSize("https://img.example.com/initial.png", {
          lookup,
          requestFn: safeRedirectFn,
          maxRedirects: 0,
        })
      ).rejects.toThrow(/Exceeded maximum redirects/);
    });
  });
});
