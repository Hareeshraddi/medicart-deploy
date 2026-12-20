import dns from "dns/promises";
import net from "net";

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
  if (a !== undefined && a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const norm = ip.toLowerCase();
  if (norm === "::1" || norm === "::") return true;
  if (norm.startsWith("fc") || norm.startsWith("fd")) return true; // ULA
  if (norm.startsWith("fe80")) return true; // link-local
  if (norm.startsWith("::ffff:")) {
    return isPrivateIPv4(norm.slice(7));
  }
  return false;
}

export async function validateSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid external URL");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`Disallowed protocol: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error("Embedded credentials in URL are not allowed");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Local/internal hostnames are blocked by SSRF guard");
  }

  if (net.isIPv4(host) && isPrivateIPv4(host)) {
    throw new Error("Private IPv4 address blocked by SSRF guard");
  }
  if (net.isIPv6(host) && isPrivateIPv6(host)) {
    throw new Error("Private IPv6 address blocked by SSRF guard");
  }

  if (!net.isIP(host)) {
    try {
      const addresses = await dns.lookup(host, { all: true });
      for (const addr of addresses) {
        if (addr.family === 4 && isPrivateIPv4(addr.address)) {
          throw new Error("Resolved to private IPv4 address");
        }
        if (addr.family === 6 && isPrivateIPv6(addr.address)) {
          throw new Error("Resolved to private IPv6 address");
        }
      }
    } catch (err) {
      if ((err as Error).message.includes("private")) throw err;
      // DNS failures will surface on fetch
    }
  }

  return parsed;
}

export async function safeFetchBuffer(
  rawUrl: string,
  options?: {
    timeoutMs?: number;
    maxBytes?: number;
    allowedContentTypes?: string[];
    maxRedirects?: number;
  }
): Promise<{ buffer: Buffer; contentType: string; finalUrl: string }> {
  const timeoutMs = options?.timeoutMs ?? 6000;
  const maxBytes = options?.maxBytes ?? 5 * 1024 * 1024; // 5 MB
  const maxRedirects = options?.maxRedirects ?? 3;

  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const valid = await validateSafeExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(valid.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "MEDICART-Academic-Platform/1.0",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) throw new Error("Redirect missing Location header");
        currentUrl = new URL(location, valid).toString();
        continue;
      }

      if (!response.ok) {
        throw new Error(`Upstream HTTP ${response.status}`);
      }

      const contentType = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
      if (
        options?.allowedContentTypes &&
        options.allowedContentTypes.length > 0 &&
        !options.allowedContentTypes.some((t) => contentType === t || contentType.startsWith(t))
      ) {
        throw new Error(`Disallowed content-type: ${contentType}`);
      }

      const contentLengthHeader = response.headers.get("content-length");
      if (contentLengthHeader && Number(contentLengthHeader) > maxBytes) {
        throw new Error("Remote response exceeds maximum permitted size");
      }

      const reader = response.body?.getReader();
      if (!reader) {
        return { buffer: Buffer.alloc(0), contentType, finalUrl: valid.toString() };
      }

      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          received += value.byteLength;
          if (received > maxBytes) {
            await reader.cancel();
            throw new Error("Remote download exceeded size limit");
          }
          chunks.push(value);
        }
      }

      return {
        buffer: Buffer.concat(chunks.map((c) => Buffer.from(c))),
        contentType,
        finalUrl: valid.toString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error("Too many redirects");
}
