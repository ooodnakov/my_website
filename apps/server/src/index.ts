import fs from "node:fs";
import path from "node:path";

export interface ServerOptions {
  port?: number;
  hostname?: string;
  publicDir?: string;
  legacySourceDir?: string;
  enableWisp?: boolean;
  apkMirrorOrigin?: string;
}

const DEFAULT_APK_MIRROR_ORIGIN = "https://dl-cdn.alpinelinux.org";
// Strict allowlist: only official Alpine aarch64 package indexes and signed .apk archives.
const APK_MIRROR_PATH_RE =
  /^\/apk-mirror\/(alpine\/v\d+\.\d+\/(?:main|community)\/aarch64\/(?:APKINDEX\.tar\.gz|[A-Za-z0-9._+-]+\.apk))$/;

interface WispSocketData {
  path: string;
}

const DEFAULT_PUBLIC_DIR = path.resolve(import.meta.dir, "../../../dist/public");
const DEFAULT_LEGACY_SOURCE_DIR = path.resolve(
  import.meta.dir,
  "../../legacy_rewored/legacy_old/files",
);

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".erofs": "application/octet-stream",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".vcf": "text/vcard; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
};

const COMPRESSIBLE_EXTS = new Set([
  ".wasm",
  ".js",
  ".mjs",
  ".css",
  ".html",
  ".htm",
  ".json",
  ".svg",
  ".txt",
  ".xml",
]);

const LEGACY_REDIRECTS = new Map<string, string>([
  ["/archive", "/legacy/"],
  ["/archive/", "/legacy/"],
  ["/legacy/archive", "/legacy/"],
  ["/legacy/archive/", "/legacy/"],
  ["/projects", "/legacy/archive/projects/"],
  ["/projects/", "/legacy/archive/projects/"],
  ["/events", "/legacy/archive/events/"],
  ["/events/", "/legacy/archive/events/"],
  ["/gallery", "/legacy/archive/gallery/"],
  ["/gallery/", "/legacy/archive/gallery/"],
  ["/counter", "/legacy/archive/counter/"],
  ["/counter/", "/legacy/archive/counter/"],
  ["/video", "/legacy/archive/video/"],
  ["/video/", "/legacy/archive/video/"],
  ["/link", "/legacy/archive/link/"],
  ["/link/", "/legacy/archive/link/"],
  ["/files", "/legacy/archive/files/"],
  ["/files/", "/legacy/archive/files/"],
  ["/legacy/projects", "/legacy/archive/projects/"],
  ["/legacy/projects/", "/legacy/archive/projects/"],
  ["/legacy/events", "/legacy/archive/events/"],
  ["/legacy/events/", "/legacy/archive/events/"],
  ["/legacy/gallery", "/legacy/archive/gallery/"],
  ["/legacy/gallery/", "/legacy/archive/gallery/"],
  ["/legacy/counter", "/legacy/archive/counter/"],
  ["/legacy/counter/", "/legacy/archive/counter/"],
  ["/legacy/video", "/legacy/archive/video/"],
  ["/legacy/video/", "/legacy/archive/video/"],
  ["/legacy/link", "/legacy/archive/link/"],
  ["/legacy/link/", "/legacy/archive/link/"],
  ["/legacy/files", "/legacy/archive/files/"],
  ["/legacy/files/", "/legacy/archive/files/"],
]);

const LEGACY_FILE_ROUTES: Record<
  string,
  { fileName: string; contentType?: string; disposition?: string }
> = {
  "/cv-pdf/en": { fileName: "CV.pdf", contentType: "application/pdf" },
  "/cv-pdf/en/": { fileName: "CV.pdf", contentType: "application/pdf" },
  "/cv-pdf/ru": { fileName: "CVRU.pdf", contentType: "application/pdf" },
  "/cv-pdf/ru/": { fileName: "CVRU.pdf", contentType: "application/pdf" },
  "/vcard": {
    fileName: "odnakov_vcard.vcf",
    contentType: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
  "/vcard/": {
    fileName: "odnakov_vcard.vcf",
    contentType: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
  "/vcard/828869858": {
    fileName: "odnakov_vcard.vcf",
    contentType: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
  "/vcard/828869858/": {
    fileName: "odnakov_vcard.vcf",
    contentType: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
};

function statSafe(filePath: string): fs.Stats | null {
  try {
    return fs.statSync(filePath);
  } catch {
    return null;
  }
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] ?? "application/octet-stream";
}

function resolveCacheControl(pathname: string, filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html" || ext === ".htm" || pathname === "/linux/distro.json") {
    return "no-cache";
  }
  if (
    pathname.startsWith("/assets/") ||
    pathname.startsWith("/cv/assets/") ||
    pathname.startsWith("/legacy/assets/") ||
    (pathname.startsWith("/fonts/") && ext === ".woff2") ||
    (pathname.startsWith("/linux/") && ext === ".erofs")
  ) {
    return "public, max-age=31536000, immutable";
  }
  return "public, max-age=3600";
}

function acceptsEncoding(header: string | null, encoding: "br" | "gzip"): boolean {
  if (!header) return false;
  for (const part of header.split(",")) {
    const [token, ...params] = part.trim().toLowerCase().split(";");
    if (token !== encoding) continue;
    const qParam = params.find((p) => p.trim().startsWith("q="));
    if (!qParam) return true;
    const q = Number.parseFloat(qParam.trim().slice(2));
    return Number.isFinite(q) && q > 0;
  }
  return false;
}

function parseByteRange(
  header: string,
  size: number,
): { start: number; end: number } | "unsatisfiable" | "ignore" {
  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith("bytes=")) {
    return "ignore";
  }
  const spec = trimmed.slice(6).trim();
  // Single byte range only (standard for EROFS / browser partial fetches).
  if (!spec || spec.includes(",")) {
    return "unsatisfiable";
  }
  if (size <= 0) {
    return "unsatisfiable";
  }
  const dashIdx = spec.indexOf("-");
  if (dashIdx === -1) {
    return "unsatisfiable";
  }
  const startRaw = spec.slice(0, dashIdx).trim();
  const endRaw = spec.slice(dashIdx + 1).trim();

  if (startRaw === "") {
    if (!/^\d+$/.test(endRaw)) return "unsatisfiable";
    const suffix = Number.parseInt(endRaw, 10);
    if (suffix <= 0) return "unsatisfiable";
    const start = Math.max(0, size - suffix);
    return { start, end: size - 1 };
  }

  if (!/^\d+$/.test(startRaw)) return "unsatisfiable";
  const start = Number.parseInt(startRaw, 10);
  if (start >= size) return "unsatisfiable";

  if (endRaw === "") {
    return { start, end: size - 1 };
  }
  if (!/^\d+$/.test(endRaw)) return "unsatisfiable";
  const end = Math.min(Number.parseInt(endRaw, 10), size - 1);
  if (end < start) return "unsatisfiable";

  return { start, end };
}

function resolveSafePath(baseDir: string, relPathname: string): string | null {
  if (relPathname.includes("\0")) return null;
  const resolvedBase = path.resolve(baseDir);
  const cleaned = relPathname.replace(/^\/+/, "");
  const resolved = path.resolve(resolvedBase, cleaned);
  if (resolved !== resolvedBase && !resolved.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolved;
}

function hasStaticAssetExtension(pathname: string): boolean {
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  if (!lastSegment.includes(".")) return false;
  const ext = path.extname(lastSegment).toLowerCase();
  return ext !== "" && ext !== ".html" && ext !== ".htm";
}

function serveFile(
  req: Request,
  pathname: string,
  filePath: string,
  overrides?: { contentType?: string; disposition?: string },
): Response {
  const stat = statSafe(filePath);
  if (!stat || !stat.isFile()) {
    return new Response("Not Found", { status: 404 });
  }

  const isHead = req.method === "HEAD";
  const ext = path.extname(filePath).toLowerCase();
  const contentType = overrides?.contentType ?? getMimeType(filePath);
  const cacheControl = resolveCacheControl(pathname, filePath);
  const rangeHeader = req.headers.get("range");

  // Handle HTTP Range requests against the uncompressed file (critical for .erofs).
  if (rangeHeader) {
    const parsed = parseByteRange(rangeHeader, stat.size);
    if (parsed === "unsatisfiable") {
      return new Response(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${stat.size}`,
          "Accept-Ranges": "bytes",
        },
      });
    }
    if (parsed !== "ignore") {
      const length = parsed.end - parsed.start + 1;
      const headers = new Headers({
        "Content-Type": contentType,
        "Content-Length": String(length),
        "Content-Range": `bytes ${parsed.start}-${parsed.end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": cacheControl,
      });
      if (overrides?.disposition) {
        headers.set("Content-Disposition", overrides.disposition);
      }
      const body = isHead ? null : Bun.file(filePath).slice(parsed.start, parsed.end + 1);
      return new Response(body, { status: 206, headers });
    }
  }

  // Negotiate precompressed .br / .gz for compressible assets (never for .erofs).
  let servedPath = filePath;
  let servedStat = stat;
  let encoding: "br" | "gzip" | "identity" = "identity";
  const isCompressible = COMPRESSIBLE_EXTS.has(ext);

  if (isCompressible) {
    const acceptEnc = req.headers.get("accept-encoding");
    if (acceptsEncoding(acceptEnc, "br")) {
      const brPath = `${filePath}.br`;
      const brStat = statSafe(brPath);
      if (brStat?.isFile()) {
        servedPath = brPath;
        servedStat = brStat;
        encoding = "br";
      }
    }
    if (encoding === "identity" && acceptsEncoding(acceptEnc, "gzip")) {
      const gzPath = `${filePath}.gz`;
      const gzStat = statSafe(gzPath);
      if (gzStat?.isFile()) {
        servedPath = gzPath;
        servedStat = gzStat;
        encoding = "gzip";
      }
    }
  }

  const etag = `W/"${encoding}-${servedStat.size.toString(16)}-${Math.trunc(servedStat.mtimeMs).toString(16)}"`;
  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": String(servedStat.size),
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    ETag: etag,
  });

  if (isCompressible) {
    headers.set("Vary", "Accept-Encoding");
  }
  if (encoding !== "identity") {
    headers.set("Content-Encoding", encoding);
  }
  if (overrides?.disposition) {
    headers.set("Content-Disposition", overrides.disposition);
  }

  const ifNoneMatch = req.headers.get("if-none-match");
  if (ifNoneMatch && ifNoneMatch.split(",").some((t) => t.trim() === etag)) {
    headers.delete("Content-Length");
    return new Response(null, { status: 304, headers });
  }

  return new Response(isHead ? null : Bun.file(servedPath), { status: 200, headers });
}

function serveStaticInDir(
  req: Request,
  pathname: string,
  baseDir: string,
  relPathname: string,
  search: string,
  redirectDirWithoutSlash: boolean,
): Response | null {
  const candidate = resolveSafePath(baseDir, relPathname);
  if (!candidate) {
    return new Response("Bad Request", { status: 400 });
  }

  const stat = statSafe(candidate);
  if (!stat) return null;

  if (stat.isFile()) {
    return serveFile(req, pathname, candidate);
  }

  if (stat.isDirectory()) {
    const indexPath = path.join(candidate, "index.html");
    const indexStat = statSafe(indexPath);
    if (indexStat?.isFile()) {
      if (redirectDirWithoutSlash && !pathname.endsWith("/")) {
        return new Response(null, {
          status: 301,
          headers: { Location: `${pathname}/${search}` },
        });
      }
      return serveFile(req, pathname, indexPath);
    }
  }

  return null;
}

async function handleApkMirror(
  req: Request,
  pathname: string,
  mirrorOrigin: string,
): Promise<Response> {
  const match = APK_MIRROR_PATH_RE.exec(pathname);
  if (!match) {
    return new Response("Not Found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const upstreamPath = match[1];
  const upstreamUrl = `${mirrorOrigin.replace(/\/+$/, "")}/${upstreamPath}`;
  const upstreamHeaders = new Headers({ "User-Agent": "dnakov-ooo-apk-mirror/1.0" });
  for (const name of ["if-modified-since", "if-none-match", "range"]) {
    const val = req.headers.get(name);
    if (val) upstreamHeaders.set(name, val);
  }

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers: upstreamHeaders,
      redirect: "follow",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return new Response("Bad Gateway", {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const headers = new Headers();
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);
  const acceptRanges = upstream.headers.get("accept-ranges");
  if (acceptRanges) headers.set("Accept-Ranges", acceptRanges);
  const etag = upstream.headers.get("etag");
  if (etag) headers.set("ETag", etag);
  const lastModified = upstream.headers.get("last-modified");
  if (lastModified) headers.set("Last-Modified", lastModified);

  if (upstream.ok) {
    const isIndex = upstreamPath.endsWith("/APKINDEX.tar.gz");
    headers.set(
      "Cache-Control",
      isIndex ? "public, max-age=300" : "public, max-age=86400, immutable",
    );
  } else {
    headers.set("Cache-Control", "no-store");
  }

  return new Response(req.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export function createServer(options: ServerOptions = {}) {
  const port = options.port ?? Number.parseInt(process.env.PORT ?? "5000", 10);
  const hostname = options.hostname ?? process.env.HOST ?? "0.0.0.0";
  const publicDir = path.resolve(
    options.publicDir ?? process.env.PUBLIC_DIR ?? DEFAULT_PUBLIC_DIR,
  );
  const legacySourceDir = path.resolve(
    options.legacySourceDir ?? process.env.LEGACY_SOURCE_DIR ?? DEFAULT_LEGACY_SOURCE_DIR,
  );
  const enableWisp = options.enableWisp ?? process.env.ENABLE_WISP === "1";
  const apkMirrorOrigin =
    options.apkMirrorOrigin ?? process.env.APK_MIRROR_ORIGIN ?? DEFAULT_APK_MIRROR_ORIGIN;

  const cvDir = path.join(publicDir, "cv");
  const legacyDir = path.join(publicDir, "legacy");

  return Bun.serve<WispSocketData>({
    port,
    hostname,
    fetch(req, server) {
      const url = new URL(req.url);
      let pathname: string;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return new Response("Bad Request", { status: 400 });
      }

      // Opt-in Wisp WebSocket upgrade hook for future guest networking.
      if (pathname === "/wisp" || pathname.startsWith("/wisp/")) {
        if (!enableWisp) {
          return Response.json(
            { error: "Wisp relay is disabled", hint: "Set ENABLE_WISP=1 to enable" },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
        if (server.upgrade(req, { data: { path: pathname } })) {
          return undefined;
        }
        return new Response("Upgrade Required", {
          status: 426,
          headers: { Upgrade: "websocket" },
        });
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD" },
        });
      }

      // Healthcheck endpoint.
      if (pathname === "/healthz" || pathname === "/healthz/") {
        return new Response(req.method === "HEAD" ? null : '{"ok":true}', {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      }

      // Narrow read-only Alpine aarch64 package mirror proxy for in-browser `apk add`.
      if (pathname === "/apk-mirror" || pathname.startsWith("/apk-mirror/")) {
        return handleApkMirror(req, pathname, apkMirrorOrigin);
      }

      // Legacy CV PDFs and vCard routes.
      const legacyFile = LEGACY_FILE_ROUTES[pathname];
      if (legacyFile) {
        const candidates = [
          path.join(legacyDir, "files", legacyFile.fileName),
          path.join(legacyDir, "archive", "files", legacyFile.fileName),
          path.join(legacySourceDir, legacyFile.fileName),
        ];
        const found = candidates.find((p) => statSafe(p)?.isFile());
        if (!found) {
          return Response.json(
            { message: `Missing legacy file: ${legacyFile.fileName}` },
            { status: 404 },
          );
        }
        return serveFile(req, pathname, found, {
          contentType: legacyFile.contentType,
          disposition: legacyFile.disposition,
        });
      }

      // Legacy archive 302 redirects.
      const redirectTarget = LEGACY_REDIRECTS.get(pathname);
      if (redirectTarget) {
        return new Response(null, {
          status: 302,
          headers: { Location: redirectTarget },
        });
      }

      // /cv and /cv/* static files + CV SPA fallback.
      if (pathname === "/cv" || pathname.startsWith("/cv/")) {
        const relPath = pathname === "/cv" ? "" : pathname.slice(3);
        const staticRes = serveStaticInDir(req, pathname, cvDir, relPath, url.search, false);
        if (staticRes) return staticRes;
        if (pathname.startsWith("/cv/assets/") || hasStaticAssetExtension(pathname)) {
          return new Response("Not Found", { status: 404 });
        }
        return serveFile(req, pathname, path.join(cvDir, "index.html"));
      }

      // /legacy and /legacy/* static archive files.
      if (pathname === "/legacy" || pathname.startsWith("/legacy/")) {
        const relPath = pathname === "/legacy" ? "" : pathname.slice(7);
        const staticRes = serveStaticInDir(req, pathname, legacyDir, relPath, url.search, true);
        if (staticRes) return staticRes;
        return new Response("Not Found", { status: 404 });
      }

      // Primary static files under publicDir.
      const staticRes = serveStaticInDir(req, pathname, publicDir, pathname, url.search, true);
      if (staticRes) return staticRes;

      // Never return SPA HTML for missing binary/distro/font/asset requests.
      if (
        pathname.startsWith("/linux/") ||
        pathname.startsWith("/assets/") ||
        pathname.startsWith("/fonts/") ||
        hasStaticAssetExtension(pathname)
      ) {
        return new Response("Not Found", { status: 404 });
      }

      // Main SPA fallback.
      return serveFile(req, pathname, path.join(publicDir, "index.html"));
    },
    websocket: {
      open(ws) {
        // Wisp relay protocol hook: enabled only when ENABLE_WISP=1.
        ws.close(1013, "Wisp relay backend not configured");
      },
      message() {},
      close() {},
    },
  });
}

if (import.meta.main) {
  const server = createServer();
  console.log(
    `[server] listening on http://${server.hostname}:${server.port} (public: ${path.resolve(process.env.PUBLIC_DIR ?? DEFAULT_PUBLIC_DIR)})`,
  );
}
