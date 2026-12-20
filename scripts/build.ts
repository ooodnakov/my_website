import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";

const repoRoot = path.resolve(import.meta.dir, "..");
const distPublic = path.join(repoRoot, "dist", "public");
const mainRoot = path.join(repoRoot, "apps", "main");
const cvRoot = path.join(repoRoot, "apps", "cv-site");
const legacyRoot = path.join(repoRoot, "apps", "legacy_rewored");

const COMPRESSIBLE_EXTS = new Set([
  ".wasm",
  ".js",
  ".mjs",
  ".css",
  ".svg",
  ".json",
  ".html",
  ".htm",
]);
const MIN_COMPRESS_BYTES = 512;
const LARGE_ASSET_BYTES = 2 * 1024 * 1024;

function parseArgs(argv: string[]) {
  let only: "main" | "cv" | "legacy" | null = null;
  let compress = true;

  for (const arg of argv) {
    if (arg.startsWith("--only=")) {
      const value = arg.slice("--only=".length);
      if (value === "main" || value === "cv" || value === "legacy") {
        only = value;
      } else {
        throw new Error(`Invalid --only target: ${value} (expected main, cv, or legacy)`);
      }
    } else if (arg === "--no-compress") {
      compress = false;
    }
  }

  return { only, compress };
}

async function runStep(label: string, cmd: string[], cwd: string): Promise<void> {
  const start = performance.now();
  const proc = Bun.spawn(cmd, {
    cwd,
    env: { ...process.env, NODE_ENV: "production" },
    stdout: "pipe",
    stderr: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  const elapsed = ((performance.now() - start) / 1000).toFixed(2);
  if (exitCode !== 0) {
    if (stdout.trim()) console.error(`[${label}] stdout:\n${stdout.trimEnd()}`);
    if (stderr.trim()) console.error(`[${label}] stderr:\n${stderr.trimEnd()}`);
    throw new Error(`[${label}] failed with exit code ${exitCode}`);
  }

  console.log(`[build] ${label} finished in ${elapsed}s`);
}

async function walkFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

async function precompressDirectory(rootDir: string) {
  const start = performance.now();
  const files = await walkFiles(rootDir);

  let compressedCount = 0;
  let rawBytes = 0;
  let brBytes = 0;
  let gzBytes = 0;

  for (const filePath of files) {
    const ext = path.extname(filePath).toLowerCase();
    // Explicitly skip .erofs (served via HTTP Range requests) and non-compressible types.
    if (ext === ".erofs" || !COMPRESSIBLE_EXTS.has(ext)) {
      continue;
    }

    const fileStat = await stat(filePath);
    if (fileStat.size < MIN_COMPRESS_BYTES) {
      continue;
    }

    const raw = await readFile(filePath);
    const brQuality = raw.byteLength > LARGE_ASSET_BYTES ? 6 : 9;
    const br = zlib.brotliCompressSync(raw, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: brQuality,
      },
    });
    const gz = zlib.gzipSync(raw, { level: 9 });

    let wrote = false;
    if (br.byteLength < raw.byteLength) {
      await writeFile(`${filePath}.br`, br);
      brBytes += br.byteLength;
      wrote = true;
    } else {
      brBytes += raw.byteLength;
    }

    if (gz.byteLength < raw.byteLength) {
      await writeFile(`${filePath}.gz`, gz);
      gzBytes += gz.byteLength;
      wrote = true;
    } else {
      gzBytes += raw.byteLength;
    }

    if (wrote) {
      compressedCount++;
      rawBytes += raw.byteLength;
    }
  }

  const elapsed = ((performance.now() - start) / 1000).toFixed(2);
  const kb = (n: number) => `${(n / 1024).toFixed(1)} KiB`;
  console.log(
    `[compress] ${compressedCount} files (${kb(rawBytes)} raw -> ${kb(gzBytes)} gz, ${kb(brBytes)} br) in ${elapsed}s`,
  );
}

async function buildAll() {
  const { only, compress } = parseArgs(process.argv.slice(2));
  const totalStart = performance.now();

  const buildMain = !only || only === "main";
  const buildCv = !only || only === "cv";
  const buildLegacy = !only || only === "legacy";

  if (!only) {
    await rm(distPublic, { recursive: true, force: true });
  }
  await mkdir(distPublic, { recursive: true });

  // Run all requested app builds in parallel into disjoint output directories.
  const tasks: Array<Promise<void>> = [];

  if (buildMain) {
    tasks.push(
      runStep(
        "apps/main",
        [
          process.execPath,
          "x",
          "--bun",
          "vite",
          "build",
          "--outDir",
          distPublic,
          "--emptyOutDir=false",
        ],
        mainRoot,
      ),
    );
  }

  if (buildCv) {
    tasks.push(
      runStep(
        "apps/cv-site",
        [process.execPath, "x", "--bun", "vite", "build", "--base=/cv/", "--outDir=dist"],
        cvRoot,
      ),
    );
  }

  if (buildLegacy) {
    tasks.push(
      runStep("apps/legacy_rewored", [process.execPath, "run", "build"], legacyRoot),
    );
  }

  await Promise.all(tasks);

  // Assemble sub-app builds into dist/public/{cv,legacy}.
  if (buildCv) {
    const cvTarget = path.join(distPublic, "cv");
    await rm(cvTarget, { recursive: true, force: true });
    await cp(path.join(cvRoot, "dist"), cvTarget, { recursive: true });
  }

  if (buildLegacy) {
    const legacyTarget = path.join(distPublic, "legacy");
    await rm(legacyTarget, { recursive: true, force: true });
    await cp(path.join(legacyRoot, "dist"), legacyTarget, { recursive: true });
  }

  if (compress) {
    const targetDir =
      only === "cv"
        ? path.join(distPublic, "cv")
        : only === "legacy"
          ? path.join(distPublic, "legacy")
          : distPublic;
    await precompressDirectory(targetDir);
  }

  const totalElapsed = ((performance.now() - totalStart) / 1000).toFixed(2);
  console.log(`[build] unified build complete in ${totalElapsed}s -> ${distPublic}`);
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
