import { readFile, realpath, stat } from "node:fs/promises";
import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import path from "node:path";
import sharp from "sharp";
import { feedIssueLabels, type FeedImageCheck, type FeedIssueCode } from "./feed-report";

const MAX_BYTES = 16_000_000;
const MAX_PIXELS = 64_000_000;
const TIMEOUT = 8_000;
const MIME: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const extensions: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

class ImageCheckError extends Error {
  constructor(public code: FeedIssueCode, message: string = feedIssueLabels[code]) { super(message); }
}

const privateV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) privateV4.addSubnet(network, prefix);
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const specialV6 = new BlockList();
specialV6.addSubnet("2001:db8::", 32, "ipv6");
specialV6.addSubnet("2001::", 32, "ipv6");
specialV6.addSubnet("2002::", 16, "ipv6");

export function isPublicImageAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !privateV4.check(address);
  return family === 6 && globalV6.check(address, "ipv6") && !specialV6.check(address, "ipv6");
}

function checkedUrl(value: string | URL) {
  let url: URL;
  try { url = new URL(value); } catch { throw new ImageCheckError("image_url"); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash ||
      (url.port && !["80", "443"].includes(url.port))) throw new ImageCheckError("image_url");
  return url;
}

export type RemoteFeedImage = { body: Buffer; contentType: string };

// DNS проверяется перед каждым переходом. Соединение использует уже проверенный IP.
export async function readPublicFeedImage(input: URL): Promise<RemoteFeedImage> {
  let url = checkedUrl(input);
  const deadline = Date.now() + TIMEOUT;
  for (let redirect = 0; redirect <= 3; redirect++) {
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    let timer: ReturnType<typeof setTimeout> | undefined;
    const addresses = await Promise.race([
      isIP(hostname) ? Promise.resolve([{ address: hostname, family: isIP(hostname) }]) : dns.lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new ImageCheckError("image_timeout")), Math.max(1, deadline - Date.now())); }),
    ]).finally(() => clearTimeout(timer));
    if (!addresses.length || addresses.some(entry => !isPublicImageAddress(entry.address))) throw new ImageCheckError("image_private");
    const pinned = addresses[0];
    const result = await new Promise<RemoteFeedImage | { redirect: string }>((resolve, reject) => {
      const request = (url.protocol === "https:" ? https : http).request(url, {
        method: "GET", agent: false, family: pinned.family,
        lookup: (_hostname, _options, callback) => callback(null, pinned.address, pinned.family),
        headers: { "User-Agent": "TOPHITT-FeedImageCheck/1.0", Accept: "image/*", "Accept-Encoding": "identity" },
      }, response => {
        const status = response.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
          response.destroy();
          resolve({ redirect: response.headers.location });
          return;
        }
        if (status !== 200) { response.destroy(); reject(new ImageCheckError("image_http", "HTTP " + status)); return; }
        const contentType = (response.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
        if (!Object.values(MIME).includes(contentType) || (response.headers["content-encoding"] && response.headers["content-encoding"] !== "identity")) {
          response.destroy(); reject(new ImageCheckError("image_type")); return;
        }
        if (Number(response.headers["content-length"]) > MAX_BYTES) {
          response.destroy(); reject(new ImageCheckError("image_too_large")); return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) { response.destroy(); reject(new ImageCheckError("image_too_large")); }
          else chunks.push(chunk);
        });
        response.on("error", reject);
        response.on("aborted", () => reject(new ImageCheckError("image_network")));
        response.on("end", () => resolve({ body: Buffer.concat(chunks), contentType }));
      });
      const requestTimer = setTimeout(() => request.destroy(new ImageCheckError("image_timeout")), Math.max(1, deadline - Date.now()));
      request.on("error", reject);
      request.on("close", () => clearTimeout(requestTimer));
      request.end();
    });
    if (!("redirect" in result)) return result;
    url = checkedUrl(new URL(result.redirect, url));
  }
  throw new ImageCheckError("image_http", "Слишком много перенаправлений фотографии");
}

function inside(root: string, filename: string) {
  const relative = path.relative(root, filename);
  return relative !== "" && relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}

export function createFeedImageInspector(options: {
  publicDir?: string; siteUrl?: string; readRemote?: (url: URL) => Promise<RemoteFeedImage>;
} = {}) {
  const publicDir = path.resolve(options.publicDir || path.join(process.cwd(), "public"));
  const site = new URL(options.siteUrl || "https://tophitt.ru");
  const cache = new Map<string, { expires: number; result: Promise<FeedImageCheck> }>();
  const remoteReader = options.readRemote || readPublicFeedImage;
  return async function inspect(address: string): Promise<FeedImageCheck> {
    try {
      const url = checkedUrl(address);
      let cacheKey = url.href;
      let read: () => Promise<RemoteFeedImage>;
      if (url.hostname === site.hostname && !url.port) {
        const relative = decodeURIComponent(url.pathname).replace(/^\/api\/(uploads|static)\//, (_match, kind: string) => kind === "uploads" ? "/uploads/" : "/");
        if (relative.includes("\\") || relative.includes("\0")) throw new ImageCheckError("image_url");
        const filename = path.resolve(publicDir, "." + relative);
        if (!inside(publicDir, filename)) throw new ImageCheckError("image_url");
        const contentType = extensions[path.extname(filename).toLowerCase()];
        if (!contentType) throw new ImageCheckError("image_type");
        let realFile: string;
        let info;
        try {
          realFile = await realpath(filename);
          const realRoot = await realpath(publicDir);
          if (!inside(realRoot, realFile)) throw new ImageCheckError("image_url");
          info = await stat(realFile);
          if (!info.isFile() || !info.size) throw new ImageCheckError("image_missing");
        } catch (error) {
          if (error instanceof ImageCheckError) throw error;
          throw new ImageCheckError("image_missing");
        }
        if (info.size > MAX_BYTES) throw new ImageCheckError("image_too_large");
        cacheKey += "|" + realFile + "|" + info.size + "|" + info.mtimeMs + "|" + info.ctimeMs;
        read = async () => ({ body: await readFile(realFile), contentType });
      } else read = async () => {
        try { return await remoteReader(url); }
        catch (error) { if (error instanceof ImageCheckError) throw error; throw new ImageCheckError("image_network"); }
      };
      const cached = cache.get(cacheKey);
      if (cached && cached.expires > Date.now()) return await cached.result;
      const result = (async (): Promise<FeedImageCheck> => {
        try {
          const { body, contentType } = await read();
          if (body.length > MAX_BYTES) throw new ImageCheckError("image_too_large");
          const decoder = sharp(body, { failOn: "warning", limitInputPixels: MAX_PIXELS, animated: false });
          const metadata = await decoder.metadata();
          if (!metadata.format || !MIME[metadata.format] || MIME[metadata.format] !== contentType) throw new ImageCheckError("image_type");
          if (!metadata.width || !metadata.height) throw new ImageCheckError("image_decode");
          await decoder.timeout({ seconds: 5 }).stats();
          return { url: address, ok: true, message: "Проверено", width: metadata.width, height: metadata.height, bytes: body.length, format: metadata.format };
        } catch (error) {
          const code = error instanceof ImageCheckError ? error.code : "image_decode";
          return { url: address, ok: false, code, message: error instanceof ImageCheckError ? error.message : feedIssueLabels[code] };
        }
      })();
      if (cache.size >= 5_000) cache.delete(cache.keys().next().value!);
      cache.set(cacheKey, { expires: Date.now() + 15 * 60_000, result });
      return await result;
    } catch (error) {
      const code = error instanceof ImageCheckError ? error.code : "image_network";
      return { url: address, ok: false, code, message: error instanceof ImageCheckError ? error.message : feedIssueLabels[code] };
    }
  };
}

export const inspectFeedImage = createFeedImageInspector();

// Ограничивает число декодирований и HTTP-запросов при большом каталоге.
export async function mapFeedRows<T, U>(rows: readonly T[], transform: (row: T) => Promise<U>, concurrency = 4): Promise<U[]> {
  const result: U[] = new Array(rows.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, async () => {
    while (next < rows.length) {
      const index = next++;
      result[index] = await transform(rows[index]);
    }
  }));
  return result;
}
