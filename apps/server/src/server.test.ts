import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createServer } from "./index";

describe("@mysite/server", () => {
  let tmpRoot: string;
  let publicDir: string;
  let legacySourceDir: string;
  let server: ReturnType<typeof createServer>;
  let baseUrl: string;
  let erofsBytes: Uint8Array;

  function writeFixture(relPath: string, content: string | Uint8Array, base = publicDir) {
    const full = path.join(base, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    return full;
  }

  function writeCompressed(relPath: string, content: string | Uint8Array) {
    const full = writeFixture(relPath, content);
    const raw = typeof content === "string" ? Buffer.from(content) : Buffer.from(content);
    fs.writeFileSync(`${full}.br`, zlib.brotliCompressSync(raw));
    fs.writeFileSync(`${full}.gz`, zlib.gzipSync(raw));
    return full;
  }

  beforeAll(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mysite-server-test-"));
    publicDir = path.join(tmpRoot, "public");
    legacySourceDir = path.join(tmpRoot, "legacy-source-files");

    // Main SPA + assets + fonts + linux distro fixtures
    const mainHtml = "<!doctype html><html><body><div id='root'>MAIN-APP</div></body></html>";
    writeCompressed("index.html", mainHtml);
    writeCompressed(
      "assets/app-123456.js",
      "console.log('hello main bundle " + "x".repeat(1024) + "');",
    );
    writeCompressed(
      "assets/kernel.wasm",
      new Uint8Array(Array.from({ length: 2048 }, (_, i) => i % 251)),
    );
    writeCompressed("assets/styles-abc.css", "body { color: #ebdbb2; } /* " + "a".repeat(600) + " */");
    writeFixture("fonts/meslo-regular.woff2", new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0x00, 0x01]));

    erofsBytes = new Uint8Array(4096);
    for (let i = 0; i < erofsBytes.length; i++) {
      erofsBytes[i] = (i * 31 + 7) & 0xff;
    }
    writeFixture("linux/portfolio-alpine.erofs", erofsBytes);
    writeFixture(
      "linux/distro.json",
      JSON.stringify({
        url: "/linux/portfolio-alpine.erofs",
        fallbackUrl: "/linux/alpine.erofs",
        name: "portfolio-alpine",
        shell: "/bin/zsh",
      }),
    );

    // CV SPA fixtures
    writeCompressed(
      "cv/index.html",
      "<!doctype html><html><body><h1>CV-APP</h1></body></html>",
    );
    writeCompressed("cv/assets/cv-999.js", "console.log('cv bundle " + "y".repeat(800) + "');");

    // Legacy archive fixtures
    writeFixture(
      "legacy/index.html",
      "<!doctype html><html><body><h1>LEGACY-INDEX</h1></body></html>",
    );
    writeFixture(
      "legacy/archive/projects/index.html",
      "<!doctype html><html><body><h1>LEGACY-PROJECTS</h1></body></html>",
    );
    writeFixture("legacy/archive/files/CV.pdf", "%PDF-1.7 EN CV fixture");
    writeFixture("legacy/files/CVRU.pdf", "%PDF-1.7 RU CV fixture");
    writeFixture(
      "odnakov_vcard.vcf",
      "BEGIN:VCARD\nVERSION:3.0\nFN:Aleksandr Odnakov\nEND:VCARD\n",
      legacySourceDir,
    );

    // Secret outside publicDir for traversal tests
    writeFixture("secret.txt", "TOP-SECRET", tmpRoot);

    server = createServer({
      port: 0,
      hostname: "127.0.0.1",
      publicDir,
      legacySourceDir,
      enableWisp: false,
    });
    baseUrl = `http://127.0.0.1:${server.port}`;
  });

  afterAll(() => {
    server.stop(true);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  test("healthcheck responds 200 OK with no-store", async () => {
    const res = await fetch(`${baseUrl}/healthz`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true });

    const headRes = await fetch(`${baseUrl}/healthz`, { method: "HEAD" });
    expect(headRes.status).toBe(200);
    expect(await headRes.text()).toBe("");
  });

  test("serves /linux/*.erofs with full Range support (206 / 416) and immutable caching", async () => {
    // Full GET
    const full = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      headers: { "Accept-Encoding": "br, gzip" },
    });
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("application/octet-stream");
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    expect(full.headers.get("content-encoding")).toBeNull();
    expect(full.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(full.headers.get("cross-origin-embedder-policy")).toBeNull();
    expect(new Uint8Array(await full.arrayBuffer())).toEqual(erofsBytes);

    // First 16 bytes
    const startRange = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      headers: { Range: "bytes=0-15", "Accept-Encoding": "br, gzip" },
    });
    expect(startRange.status).toBe(206);
    expect(startRange.headers.get("content-range")).toBe("bytes 0-15/4096");
    expect(startRange.headers.get("content-length")).toBe("16");
    expect(startRange.headers.get("content-encoding")).toBeNull();
    expect(new Uint8Array(await startRange.arrayBuffer())).toEqual(erofsBytes.slice(0, 16));

    // Middle slice
    const midRange = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      headers: { Range: "bytes=1024-1535" },
    });
    expect(midRange.status).toBe(206);
    expect(midRange.headers.get("content-range")).toBe("bytes 1024-1535/4096");
    expect(new Uint8Array(await midRange.arrayBuffer())).toEqual(erofsBytes.slice(1024, 1536));

    // Open-ended range
    const openEnd = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      headers: { Range: "bytes=4000-" },
    });
    expect(openEnd.status).toBe(206);
    expect(openEnd.headers.get("content-range")).toBe("bytes 4000-4095/4096");
    expect(new Uint8Array(await openEnd.arrayBuffer())).toEqual(erofsBytes.slice(4000));

    // Suffix range
    const suffix = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      headers: { Range: "bytes=-64" },
    });
    expect(suffix.status).toBe(206);
    expect(suffix.headers.get("content-range")).toBe("bytes 4032-4095/4096");
    expect(new Uint8Array(await suffix.arrayBuffer())).toEqual(erofsBytes.slice(4032));

    // HEAD with Range
    const headRange = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      method: "HEAD",
      headers: { Range: "bytes=0-31" },
    });
    expect(headRange.status).toBe(206);
    expect(headRange.headers.get("content-length")).toBe("32");
    expect(await headRange.arrayBuffer()).toHaveProperty("byteLength", 0);

    // Unsatisfiable ranges -> 416
    const oob = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      headers: { Range: "bytes=5000-6000" },
    });
    expect(oob.status).toBe(416);
    expect(oob.headers.get("content-range")).toBe("bytes */4096");

    const inverted = await fetch(`${baseUrl}/linux/portfolio-alpine.erofs`, {
      headers: { Range: "bytes=200-100" },
    });
    expect(inverted.status).toBe(416);
    expect(inverted.headers.get("content-range")).toBe("bytes */4096");
  });

  test("negotiates precompressed .br and .gz for wasm/js/css/html with Vary header", async () => {
    const brWasm = await fetch(`${baseUrl}/assets/kernel.wasm`, {
      headers: { "Accept-Encoding": "gzip, deflate, br" },
    });
    expect(brWasm.status).toBe(200);
    expect(brWasm.headers.get("content-type")).toBe("application/wasm");
    expect(brWasm.headers.get("content-encoding")).toBe("br");
    expect(brWasm.headers.get("vary")).toBe("Accept-Encoding");
    expect(brWasm.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect((await brWasm.arrayBuffer()).byteLength).toBe(2048);

    const gzJs = await fetch(`${baseUrl}/assets/app-123456.js`, {
      headers: { "Accept-Encoding": "gzip" },
    });
    expect(gzJs.status).toBe(200);
    expect(gzJs.headers.get("content-type")).toBe("application/javascript; charset=utf-8");
    expect(gzJs.headers.get("content-encoding")).toBe("gzip");
    expect(gzJs.headers.get("vary")).toBe("Accept-Encoding");
    expect(await gzJs.text()).toContain("hello main bundle");

    // Respects q=0 rejection and falls back to identity
    const identityCss = await fetch(`${baseUrl}/assets/styles-abc.css`, {
      headers: { "Accept-Encoding": "br;q=0, gzip;q=0" },
    });
    expect(identityCss.status).toBe(200);
    expect(identityCss.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect(identityCss.headers.get("content-encoding")).toBeNull();
    expect(identityCss.headers.get("vary")).toBe("Accept-Encoding");

    // Range request skips compression even for compressible .js
    const rangedJs = await fetch(`${baseUrl}/assets/app-123456.js`, {
      headers: { Range: "bytes=0-11", "Accept-Encoding": "br, gzip" },
    });
    expect(rangedJs.status).toBe(206);
    expect(rangedJs.headers.get("content-encoding")).toBeNull();
    expect(await rangedJs.text()).toBe("console.log(");
  });

  test("sets exact MIME and Cache-Control for woff2, distro.json, html, and supports ETag 304", async () => {
    const font = await fetch(`${baseUrl}/fonts/meslo-regular.woff2`);
    expect(font.status).toBe(200);
    expect(font.headers.get("content-type")).toBe("font/woff2");
    expect(font.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");

    const distro = await fetch(`${baseUrl}/linux/distro.json`);
    expect(distro.status).toBe(200);
    expect(distro.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(distro.headers.get("cache-control")).toBe("no-cache");
    const etag = distro.headers.get("etag");
    expect(etag).toBeTruthy();

    const notModified = await fetch(`${baseUrl}/linux/distro.json`, {
      headers: { "If-None-Match": etag! },
    });
    expect(notModified.status).toBe(304);
  });

  test("serves /cv-pdf/* and /vcard* routes with legacy lookup fallback", async () => {
    for (const route of ["/cv-pdf/en", "/cv-pdf/en/"]) {
      const res = await fetch(`${baseUrl}${route}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("application/pdf");
      expect(await res.text()).toBe("%PDF-1.7 EN CV fixture");
    }

    for (const route of ["/cv-pdf/ru", "/cv-pdf/ru/"]) {
      const res = await fetch(`${baseUrl}${route}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("application/pdf");
      expect(await res.text()).toBe("%PDF-1.7 RU CV fixture");
    }

    for (const route of ["/vcard", "/vcard/", "/vcard/828869858", "/vcard/828869858/"]) {
      const res = await fetch(`${baseUrl}${route}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/vcard");
      expect(res.headers.get("content-disposition")).toBe('inline; filename="odnakov_vcard.vcf"');
      expect(await res.text()).toContain("BEGIN:VCARD");
    }
  });

  test("handles /legacy/* 302 archive redirects and static directory serving", async () => {
    const redirects: Array<[string, string]> = [
      ["/legacy/projects", "/legacy/archive/projects/"],
      ["/legacy/projects/", "/legacy/archive/projects/"],
      ["/legacy/events", "/legacy/archive/events/"],
      ["/legacy/events/", "/legacy/archive/events/"],
      ["/legacy/gallery", "/legacy/archive/gallery/"],
      ["/legacy/gallery/", "/legacy/archive/gallery/"],
      ["/legacy/video", "/legacy/archive/video/"],
      ["/legacy/video/", "/legacy/archive/video/"],
    ];

    for (const [from, to] of redirects) {
      const res = await fetch(`${baseUrl}${from}`, { redirect: "manual" });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe(to);
    }

    const legacySlash = await fetch(`${baseUrl}/legacy/`);
    expect(legacySlash.status).toBe(200);
    expect(await legacySlash.text()).toContain("LEGACY-INDEX");

    const legacyNoSlash = await fetch(`${baseUrl}/legacy`, { redirect: "manual" });
    expect(legacyNoSlash.status).toBe(301);
    expect(legacyNoSlash.headers.get("location")).toBe("/legacy/");

    const archiveProjects = await fetch(`${baseUrl}/legacy/archive/projects/`);
    expect(archiveProjects.status).toBe(200);
    expect(await archiveProjects.text()).toContain("LEGACY-PROJECTS");
  });

  test("handles /cv static files and /cv SPA fallback", async () => {
    for (const route of ["/cv", "/cv/", "/cv/en", "/cv/ru", "/cv/nested/path"]) {
      const res = await fetch(`${baseUrl}${route}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      expect(res.headers.get("cache-control")).toBe("no-cache");
      expect(await res.text()).toContain("CV-APP");
    }

    const cvJs = await fetch(`${baseUrl}/cv/assets/cv-999.js`);
    expect(cvJs.status).toBe(200);
    expect(cvJs.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(await cvJs.text()).toContain("cv bundle");

    const missingCvAsset = await fetch(`${baseUrl}/cv/assets/does-not-exist.js`);
    expect(missingCvAsset.status).toBe(404);
  });

  test("handles / SPA fallback while returning 404 for missing binary/distro assets", async () => {
    for (const route of ["/", "/en", "/ru", "/some-spa-page"]) {
      const res = await fetch(`${baseUrl}${route}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      expect(res.headers.get("cache-control")).toBe("no-cache");
      expect(res.headers.get("cross-origin-embedder-policy")).toBeNull();
      expect(await res.text()).toContain("MAIN-APP");
    }

    // Critical for unkernel distro fallback probing: missing .erofs must be 404, never HTML!
    const missingErofs = await fetch(`${baseUrl}/linux/missing.erofs`);
    expect(missingErofs.status).toBe(404);

    const headMissingErofs = await fetch(`${baseUrl}/linux/missing.erofs`, { method: "HEAD" });
    expect(headMissingErofs.status).toBe(404);

    const missingWasm = await fetch(`${baseUrl}/assets/missing.wasm`);
    expect(missingWasm.status).toBe(404);

    // Path traversal blocked
    const traversal = await fetch(`${baseUrl}/%2e%2e/secret.txt`);
    expect(traversal.status).not.toBe(200);

    // Disallowed HTTP methods return 405
    const postRes = await fetch(`${baseUrl}/`, { method: "POST" });
    expect(postRes.status).toBe(405);
    expect(postRes.headers.get("allow")).toBe("GET, HEAD");
  });

  test("gates /wisp/ behind ENABLE_WISP", async () => {
    const disabled = await fetch(`${baseUrl}/wisp/`);
    expect(disabled.status).toBe(503);

    const wispServer = createServer({
      port: 0,
      hostname: "127.0.0.1",
      publicDir,
      legacySourceDir,
      enableWisp: true,
    });
    try {
      const httpAttempt = await fetch(`http://127.0.0.1:${wispServer.port}/wisp/`);
      expect(httpAttempt.status).toBe(426);

      const closeCode = await new Promise<number>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${wispServer.port}/wisp/`);
        ws.addEventListener("close", (ev) => resolve(ev.code));
        ws.addEventListener("error", (err) => reject(err));
      });
      expect(closeCode).toBe(1013);
    } finally {
      wispServer.stop(true);
    }
  });

  test("proxies allowlisted /apk-mirror/ Alpine packages and rejects arbitrary paths", async () => {
    const mockUpstream = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch(req) {
        const { pathname } = new URL(req.url);
        if (pathname === "/alpine/v3.24/main/aarch64/APKINDEX.tar.gz") {
          return new Response("fake-index", {
            status: 200,
            headers: { "Content-Type": "application/gzip" },
          });
        }
        if (pathname === "/alpine/v3.24/community/aarch64/htop-3.3.0-r0.apk") {
          return new Response("fake-apk-bytes", {
            status: 200,
            headers: { "Content-Type": "application/octet-stream" },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    });

    const mirrorServer = createServer({
      port: 0,
      hostname: "127.0.0.1",
      publicDir,
      legacySourceDir,
      apkMirrorOrigin: `http://127.0.0.1:${mockUpstream.port}`,
    });

    try {
      const mirrorBase = `http://127.0.0.1:${mirrorServer.port}`;

      const idxRes = await fetch(`${mirrorBase}/apk-mirror/alpine/v3.24/main/aarch64/APKINDEX.tar.gz`);
      expect(idxRes.status).toBe(200);
      expect(await idxRes.text()).toBe("fake-index");
      expect(idxRes.headers.get("cache-control")).toBe("public, max-age=300");

      const apkRes = await fetch(
        `${mirrorBase}/apk-mirror/alpine/v3.24/community/aarch64/htop-3.3.0-r0.apk`,
      );
      expect(apkRes.status).toBe(200);
      expect(await apkRes.text()).toBe("fake-apk-bytes");
      expect(apkRes.headers.get("cache-control")).toBe("public, max-age=86400, immutable");

      // Disallowed architecture, repo, extension, or traversal must return 404
      for (const badPath of [
        "/apk-mirror/",
        "/apk-mirror/alpine/v3.24/main/x86_64/APKINDEX.tar.gz",
        "/apk-mirror/alpine/v3.24/testing/aarch64/APKINDEX.tar.gz",
        "/apk-mirror/alpine/v3.24/main/aarch64/evil.sh",
        "/apk-mirror/alpine/v3.24/main/aarch64/%2e%2e/secret.apk",
        "/apk-mirror/etc/passwd",
      ]) {
        const res = await fetch(`${mirrorBase}${badPath}`);
        expect(res.status).toBe(404);
      }
    } finally {
      mirrorServer.stop(true);
      mockUpstream.stop(true);
    }
  });
});
