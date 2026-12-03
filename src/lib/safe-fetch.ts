import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { isIP } from "node:net";

const MAX_REDIRECTS = 10;

function normalizeHost(hostname: string): string {
  let host = hostname.toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  while (host.endsWith(".")) host = host.slice(0, -1);
  return host;
}

function isPrivateIPv4(parts: number[]): boolean {
  const [a, b, c] = parts;
  return (
    a === 0 ||
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

function expandIPv6(addr: string): number[] | null {
  let a = addr.split("%")[0];
  const v4 = a.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const p = v4[1].split(".").map(Number);
    a = a.slice(0, -v4[1].length) + ((p[0] << 8) | p[1]).toString(16) + ":" + ((p[2] << 8) | p[3]).toString(16);
  }
  const halves = a.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 0) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g)) ? groups : null;
}

/** True for loopback, private, link-local, CGNAT, multicast, reserved and unspecified IP literals. */
export function isPrivateAddress(address: string): boolean {
  const host = normalizeHost(address);
  const family = isIP(host);
  if (family === 4) return isPrivateIPv4(host.split(".").map(Number));
  if (family !== 6) return true;
  const g = expandIPv6(host);
  if (!g) return true;
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d), which also covers :: and ::1
    return isPrivateIPv4([g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255]);
  }
  // ::ffff:0:a.b.c.d (SIIT), 64:ff9b::/96 (NAT64) and 2002::/16 (6to4) embed IPv4 addresses that
  // gateways can route to internal hosts; nothing we fetch needs them
  if (g.slice(0, 4).every((x) => x === 0) && g[4] === 0xffff && g[5] === 0) return true;
  if (g[0] === 0x64 && g[1] === 0xff9b) return true;
  if (g[0] === 0x2002) return true;
  return (
    (g[0] & 0xfe00) === 0xfc00 || // unique local
    (g[0] & 0xffc0) === 0xfe80 || // link-local
    (g[0] & 0xffc0) === 0xfec0 || // site-local (deprecated)
    (g[0] & 0xff00) === 0xff00 // multicast
  );
}

function isBlockedHostname(host: string): boolean {
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata" ||
    host === "metadata.google.internal" ||
    host === "instance-data"
  );
}

/** Cheap synchronous check: http(s) only, no blocked names, no private IP literals. */
export function isSafeExternalUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = normalizeHost(parsed.hostname);
    if (!host || isBlockedHostname(host)) return null;
    if (isIP(host) && isPrivateAddress(host)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Resolves the hostname and rejects it when any address is private. DNS rebinding between this check and the connect is not covered. */
async function resolvesToPublicAddress(url: URL, signal?: AbortSignal): Promise<boolean> {
  const host = normalizeHost(url.hostname);
  if (isIP(host)) return !isPrivateAddress(host);
  try {
    // lookup() takes no AbortSignal, so race it against the caller's timeout
    const addrs = await new Promise<LookupAddress[]>((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      lookup(host, { all: true }).then(resolve, reject);
    });
    return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    return false;
  }
}

export interface SafeFetchInit {
  signal?: AbortSignal;
  method?: string;
  cache?: RequestCache;
  /** Receives each URL in the redirect chain, so credentials can be scoped by hostname. */
  headers: (url: URL) => Record<string, string>;
}

/** fetch that checks the URL before every hop and follows at most 10 redirects itself. Returns null when a hop is unsafe. */
export async function safeFetch(
  rawUrl: string,
  init: SafeFetchInit
): Promise<{ res: Response; finalUrl: string } | null> {
  let current = isSafeExternalUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!current || !(await resolvesToPublicAddress(current, init.signal))) return null;
    const res = await fetch(current.toString(), {
      method: init.method,
      signal: init.signal,
      cache: init.cache,
      redirect: "manual",
      headers: init.headers(current),
    });
    if (res.status < 300 || res.status >= 400) return { res, finalUrl: current.toString() };
    const location = res.headers.get("location");
    await res.body?.cancel().catch(() => {});
    if (!location) return { res, finalUrl: current.toString() };
    current = isSafeExternalUrl(new URL(location, current).toString());
  }
  return null;
}
