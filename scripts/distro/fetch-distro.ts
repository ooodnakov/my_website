#!/usr/bin/env bun
/**
 * Ensures a bootable unkernel Linux distro image and attribution files exist in
 * apps/main/client/public/linux/.
 *
 * Behavior:
 * - Always ensures THIRD-PARTY.md is present (downloaded from pinned unkernel release).
 * - If apps/main/client/public/linux/portfolio-alpine.erofs already exists, inspects its
 *   KWDISTRO header + SHA-256 and writes apps/main/client/public/linux/distro.json pointing
 *   to /linux/portfolio-alpine.erofs (with /bin/zsh).
 * - Otherwise downloads stock alpine.erofs from pithings/unkernel release, verifies its
 *   SHA-256 against the release's distros.json, and writes distro.json pointing to
 *   /linux/alpine.erofs (with /bin/sh).
 *
 * Usage:
 *   bun run scripts/distro/fetch-distro.ts [--force-stock]
 */

import { existsSync, mkdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "../..");
const LINUX_DIR = join(REPO_ROOT, "apps/main/client/public/linux");

const UNKERNEL_RELEASE = process.env.UNKERNEL_RELEASE ?? "v0.3.0-261211-8c60aa6";
const RELEASE_BASE = `https://github.com/pithings/unkernel/releases/download/${UNKERNEL_RELEASE}`;

interface DistrosJsonEntry {
  name: string;
  file: string;
  size: number;
  sha256: string;
  image: string;
}

interface DistrosJson {
  abi: number;
  base: string;
  distros: DistrosJsonEntry[];
}

export interface DistroManifest {
  name: string;
  url: string;
  fallbackUrl: string;
  shell: string;
  image: string;
  size: number;
  sha256: string;
  unkernelRelease: string;
  fallbackImage?: string;
  fallbackSize?: number;
  fallbackSha256?: string;
}

async function sha256File(filePath: string): Promise<string> {
  const hasher = new Bun.CryptoHasher("sha256");
  const file = Bun.file(filePath);
  const reader = file.stream().getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    hasher.update(value);
  }
  return hasher.digest("hex");
}

function parseKwDistroHeader(buf: Uint8Array): { distro: string; image: string; size: number; prefetch: number } | null {
  if (buf.byteLength < 128) return null;
  const magic = new TextDecoder().decode(buf.subarray(0, 8));
  if (magic !== "KWDISTRO") return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const version = dv.getUint32(8, true);
  if (version !== 1) return null;
  const size = Number(dv.getBigUint64(16, true));
  const prefetch = Number(dv.getBigUint64(24, true));
  const decodeCString = (slice: Uint8Array) => {
    const end = slice.indexOf(0);
    return new TextDecoder().decode(end === -1 ? slice : slice.subarray(0, end));
  };
  const distro = decodeCString(buf.subarray(32, 64));
  const image = decodeCString(buf.subarray(64, 128));
  return { distro, image, size, prefetch };
}

async function fetchJson<T>(url: string): Promise<T> {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${resp.status}`);
  }
  return (await resp.json()) as T;
}

async function downloadFile(url: string, dest: string): Promise<void> {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${resp.status}`);
  }
  await Bun.write(dest, await resp.arrayBuffer());
}

async function main() {
  mkdirSync(LINUX_DIR, { recursive: true });
  const forceStock = process.argv.includes("--force-stock");

  const thirdPartyPath = join(LINUX_DIR, "THIRD-PARTY.md");
  if (!existsSync(thirdPartyPath)) {
    console.log(`Downloading THIRD-PARTY.md (${UNKERNEL_RELEASE})...`);
    await downloadFile(`${RELEASE_BASE}/THIRD-PARTY.md`, thirdPartyPath);
  }

  const distrosIndex = await fetchJson<DistrosJson>(`${RELEASE_BASE}/distros.json`);
  const stockAlpine = distrosIndex.distros.find((d) => d.name === "alpine");
  if (!stockAlpine) {
    throw new Error(`alpine entry missing from ${RELEASE_BASE}/distros.json`);
  }

  const customPath = join(LINUX_DIR, "portfolio-alpine.erofs");
  const stockPath = join(LINUX_DIR, "alpine.erofs");
  const manifestPath = join(LINUX_DIR, "distro.json");

  if (!forceStock && existsSync(customPath)) {
    const size = statSync(customPath).size;
    const sha256 = await sha256File(customPath);
    const head = new Uint8Array(await Bun.file(customPath).slice(0, 128).arrayBuffer());
    const header = parseKwDistroHeader(head);

    const manifest: DistroManifest = {
      name: header?.distro || "portfolio-alpine",
      url: "/linux/portfolio-alpine.erofs",
      fallbackUrl: "/linux/alpine.erofs",
      shell: "/bin/zsh",
      image: header?.image || `portfolio-alpine-${sha256.slice(0, 16)}`,
      size,
      sha256,
      unkernelRelease: UNKERNEL_RELEASE,
      fallbackImage: stockAlpine.image,
      fallbackSize: stockAlpine.size,
      fallbackSha256: stockAlpine.sha256,
    };
    await Bun.write(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(
      `Found custom portfolio-alpine.erofs (${(size / 1048576).toFixed(2)} MiB, sha256=${sha256.slice(0, 12)}...). Updated distro.json.`,
    );
    return;
  }

  let needsDownload = true;
  if (existsSync(stockPath)) {
    const existingSha = await sha256File(stockPath);
    if (existingSha === stockAlpine.sha256) {
      needsDownload = false;
      console.log(`Stock alpine.erofs already verified (sha256=${existingSha.slice(0, 12)}...).`);
    } else {
      console.warn(`Stock alpine.erofs checksum mismatch; re-downloading...`);
    }
  }

  if (needsDownload) {
    console.log(
      `Downloading stock alpine.erofs (${(stockAlpine.size / 1048576).toFixed(2)} MiB) from ${UNKERNEL_RELEASE}...`,
    );
    await downloadFile(`${RELEASE_BASE}/${stockAlpine.file}`, stockPath);
    const actualSha = await sha256File(stockPath);
    if (actualSha !== stockAlpine.sha256) {
      throw new Error(
        `SHA-256 mismatch for alpine.erofs: expected ${stockAlpine.sha256}, got ${actualSha}`,
      );
    }
    console.log(`Verified alpine.erofs SHA-256: ${actualSha}`);
  }

  const manifest: DistroManifest = {
    name: "alpine",
    url: "/linux/alpine.erofs",
    fallbackUrl: "/linux/alpine.erofs",
    shell: "/bin/sh",
    image: stockAlpine.image,
    size: stockAlpine.size,
    sha256: stockAlpine.sha256,
    unkernelRelease: UNKERNEL_RELEASE,
    fallbackImage: stockAlpine.image,
    fallbackSize: stockAlpine.size,
    fallbackSha256: stockAlpine.sha256,
  };
  await Bun.write(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Wrote ${manifestPath} pointing to /linux/alpine.erofs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
