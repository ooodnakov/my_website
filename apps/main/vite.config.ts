import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "node:fs";
import path from "node:path";
import { metaImagesPlugin } from "./vite-plugin-meta-images";

const repoRoot = path.resolve(import.meta.dirname, "../..");

const DEV_MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".vcf": "text/vcard; charset=utf-8",
  ".woff2": "font/woff2",
  ".parquet": "application/octet-stream",
};

const DEV_REDIRECTS = new Map<string, string>([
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

const DEV_LEGACY_FILES: Record<string, { name: string; type: string; disposition?: string }> = {
  "/cv-pdf/en": { name: "CV.pdf", type: "application/pdf" },
  "/cv-pdf/en/": { name: "CV.pdf", type: "application/pdf" },
  "/cv-pdf/ru": { name: "CVRU.pdf", type: "application/pdf" },
  "/cv-pdf/ru/": { name: "CVRU.pdf", type: "application/pdf" },
  "/vcard": {
    name: "odnakov_vcard.vcf",
    type: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
  "/vcard/": {
    name: "odnakov_vcard.vcf",
    type: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
  "/vcard/828869858": {
    name: "odnakov_vcard.vcf",
    type: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
  "/vcard/828869858/": {
    name: "odnakov_vcard.vcf",
    type: "text/vcard; charset=utf-8",
    disposition: 'inline; filename="odnakov_vcard.vcf"',
  },
};

function sendStaticFile(
  res: import("node:http").ServerResponse,
  filePath: string,
  contentType?: string,
  disposition?: string,
) {
  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader("Content-Type", contentType ?? DEV_MIME[ext] ?? "application/octet-stream");
  if (disposition) res.setHeader("Content-Disposition", disposition);
  fs.createReadStream(filePath).pipe(res);
}

function resolveUnder(baseDir: string, rel: string): string | null {
  const base = path.resolve(baseDir);
  const target = path.resolve(base, rel.replace(/^\/+/, ""));
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}

function subpagesDevPlugin(): Plugin {
  const cvDir = path.resolve(repoRoot, "dist/public/cv");
  const legacyDir = path.resolve(repoRoot, "dist/public/legacy");
  const legacySourceFilesDir = path.resolve(repoRoot, "apps/legacy_rewored/legacy_old/files");

  return {
    name: "subpages-dev-middleware",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== "GET" && req.method !== "HEAD")) return next();
        const url = new URL(req.url, "http://localhost");
        let pathname: string;
        try {
          pathname = decodeURIComponent(url.pathname);
        } catch {
          return next();
        }

        const apkMatch =
          /^\/apk-mirror\/(alpine\/v\d+\.\d+\/(?:main|community)\/aarch64\/(?:APKINDEX\.tar\.gz|[A-Za-z0-9._+-]+\.apk))$/.exec(
            pathname,
          );
        if (apkMatch) {
          void fetch(`https://dl-cdn.alpinelinux.org/${apkMatch[1]}`, {
            method: req.method,
            redirect: "follow",
          })
            .then(async (upstream) => {
              res.statusCode = upstream.status;
              const ct = upstream.headers.get("content-type");
              if (ct) res.setHeader("Content-Type", ct);
              const cl = upstream.headers.get("content-length");
              if (cl) res.setHeader("Content-Length", cl);
              if (req.method === "HEAD") {
                res.end();
                return;
              }
              const buf = Buffer.from(await upstream.arrayBuffer());
              res.end(buf);
            })
            .catch(() => {
              res.statusCode = 502;
              res.end("Bad Gateway");
            });
          return;
        }

        const redirect = DEV_REDIRECTS.get(pathname);
        if (redirect) {
          res.statusCode = 302;
          res.setHeader("Location", redirect);
          res.end();
          return;
        }

        const legacyFile = DEV_LEGACY_FILES[pathname];
        if (legacyFile) {
          const candidates = [
            path.join(legacyDir, "files", legacyFile.name),
            path.join(legacyDir, "archive", "files", legacyFile.name),
            path.join(legacySourceFilesDir, legacyFile.name),
          ];
          const found = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
          if (found) {
            sendStaticFile(res, found, legacyFile.type, legacyFile.disposition);
            return;
          }
        }

        if (pathname === "/cv" || pathname.startsWith("/cv/")) {
          const rel = pathname === "/cv" ? "" : pathname.slice(3);
          const candidate = resolveUnder(cvDir, rel);
          if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            sendStaticFile(res, candidate);
            return;
          }
          const cvIndex = path.join(cvDir, "index.html");
          if (fs.existsSync(cvIndex)) {
            sendStaticFile(res, cvIndex, "text/html; charset=utf-8");
            return;
          }
        }

        if (pathname === "/legacy" || pathname.startsWith("/legacy/")) {
          const rel = pathname === "/legacy" ? "" : pathname.slice(7);
          const candidate = resolveUnder(legacyDir, rel);
          if (candidate && fs.existsSync(candidate)) {
            const stat = fs.statSync(candidate);
            if (stat.isFile()) {
              sendStaticFile(res, candidate);
              return;
            }
            if (stat.isDirectory()) {
              const dirIndex = path.join(candidate, "index.html");
              if (fs.existsSync(dirIndex)) {
                if (!pathname.endsWith("/")) {
                  res.statusCode = 301;
                  res.setHeader("Location", `${pathname}/${url.search}`);
                  res.end();
                  return;
                }
                sendStaticFile(res, dirIndex, "text/html; charset=utf-8");
                return;
              }
            }
          }
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    metaImagesPlugin(),
    subpagesDevPlugin(),
  ],
  optimizeDeps: {
    exclude: ["unkernel"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
      "@mysite/terminal-engine": path.resolve(repoRoot, "packages/terminal-engine/src"),
    },
  },
  css: {
    postcss: {
      plugins: [],
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(repoRoot, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: "0.0.0.0",
    allowedHosts: true,
    fs: {
      strict: true,
      allow: [repoRoot],
      deny: ["**/.*"],
    },
  },
});
