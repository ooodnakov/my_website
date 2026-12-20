#!/usr/bin/env bun
/**
 * Reproducibly subsets MesloLGSDZNerdFontMono TTF sources into compact WOFF2
 * files under apps/main/client/public/fonts/.
 *
 * Preserves:
 * - Basic Latin + Latin-1 Supplement (U+0020-00FF)
 * - Cyrillic (U+0400-04FF)
 * - General Punctuation (U+2000-206F), Arrows (U+2190-21FF), Keyboard (U+2328)
 * - Box Drawing & Block Elements (U+2500-259F), Geometric Shapes (U+25A0-25FF)
 * - Checkmarks (U+2713-2718), Prompt chevron (U+276F), Angle brackets (U+27E8-27E9)
 * - Powerline & Powerline Extra (U+E0A0-E0D4, incl. U+E0A0 branch glyph)
 * - All Nerd Font icons used across the portfolio UI & terminal commands
 * - All 274 unique Nerd Font icon codepoints used by eza (icons.rs)
 *
 * Usage:
 *   bun run scripts/subset-fonts.ts [--src <dir-with-ttf-files>]
 */

import { existsSync, mkdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(import.meta.dir, "..");
const PUBLIC_FONTS_DIR = join(REPO_ROOT, "apps/main/client/public/fonts");
const CACHE_DIR = join(REPO_ROOT, ".cache/fonts/meslo-v3.3.0");
const NERD_FONTS_URL =
  "https://github.com/ryanoasis/nerd-fonts/releases/download/v3.3.0/Meslo.tar.xz";

const FONT_STEMS = [
  "MesloLGSDZNerdFontMono-Regular",
  "MesloLGSDZNerdFontMono-Bold",
  "MesloLGSDZNerdFontMono-Italic",
  "MesloLGSDZNerdFontMono-BoldItalic",
] as const;

const CORE_RANGES = [
  "U+0020-00FF", // Basic Latin + Latin-1 Supplement (incl. middle dot U+00B7)
  "U+0400-04FF", // Cyrillic
  "U+2000-206F", // General Punctuation (—, –, …, •, quotes)
  "U+2190-21FF", // Arrows
  "U+2328", // Keyboard ⌨
  "U+2500-259F", // Box Drawing & Block Elements (─ │ ┬ ┴ ┼ ▓)
  "U+25A0-25FF", // Geometric Shapes
  "U+2713-2718", // Checkmarks & Crosses (✔ ✘)
  "U+276E-276F", // Heavy Angle Quotation Mark Ornaments ❮ ❯
  "U+27E8-27E9", // Mathematical Angle Brackets ⟨ ⟩
  "U+E0A0-E0D4", // Powerline + Powerline Extra ( U+E0A0,  U+E0B0,  U+E0B2)
];

// All Nerd Font icons referenced in apps/main/client/src (data/home/index.ts & commands.ts)
// plus ooodnakov-config Powerlevel10k prompt icons
const SITE_ICONS = [
  "U+E609", // Markdown 
  "U+E60B", // JSON 
  "U+F015", // Home dir  (p10k)
  "U+F017", // Clock  (p10k time)
  "U+F07B", // Folder 
  "U+F07C", // Open folder  (p10k dir)
  "U+F099", // X/Twitter 
  "U+F09B", // GitHub 
  "U+F0E0", // Mail 
  "U+F0E1", // LinkedIn 
  "U+F126", // Code-fork / git branch 
  "U+F15C", // File text 
  "U+F16A", // YouTube 
  "U+F16D", // Instagram 
  "U+F1A1", // Reddit 
  "U+F1C4", // File PDF 
  "U+F1E8", // Twitch 
  "U+F1FF", // Discord 
  "U+F252", // Hourglass  (p10k command_execution_time)
  "U+F2BD", // User circle / vCard 
  "U+F2C6", // Telegram 
  "U+F300", // Alpine Linux OS icon  (p10k os_icon)
  "U+F489", // Terminal / executable 
  "U+F4C1", // Mastodon 
  "U+F0387", // TikTok 󰎇
];

// All 274 unique Nerd Font icon codepoints from eza src/output/icons.rs
const EZA_ICONS = [
  "U+2371", "U+E256", "U+E271", "U+E275", "U+E28B", "U+E5FA", "U+E5FB",
  "U+E5FC", "U+E5FD", "U+E5FF", "U+E600", "U+E603", "U+E606", "U+E60B",
  "U+E60F", "U+E610", "U+E611", "U+E615", "U+E618", "U+E61C", "U+E61D",
  "U+E61E", "U+E620", "U+E623", "U+E624", "U+E628", "U+E629", "U+E62B",
  "U+E62C", "U+E62D", "U+E62F", "U+E630", "U+E631", "U+E632", "U+E633",
  "U+E634", "U+E637", "U+E64B", "U+E650", "U+E652", "U+E655", "U+E65E",
  "U+E65F", "U+E660", "U+E662", "U+E664", "U+E66E", "U+E673", "U+E674",
  "U+E677", "U+E678", "U+E67A", "U+E67E", "U+E682", "U+E68A", "U+E68B",
  "U+E697", "U+E69B", "U+E6A7", "U+E6A8", "U+E6A9", "U+E6AC", "U+E6AF",
  "U+E6B1", "U+E6B2", "U+E6B4", "U+E702", "U+E706", "U+E707", "U+E70C",
  "U+E70E", "U+E715", "U+E718", "U+E71E", "U+E721", "U+E737", "U+E739",
  "U+E73B", "U+E73D", "U+E749", "U+E74E", "U+E755", "U+E758", "U+E764",
  "U+E768", "U+E76A", "U+E76D", "U+E76F", "U+E775", "U+E777", "U+E77B",
  "U+E77D", "U+E794", "U+E798", "U+E7A7", "U+E7AA", "U+E7AF", "U+E7B1",
  "U+E7B4", "U+E7B5", "U+E7B8", "U+E7BA", "U+E7BB", "U+E7C4", "U+E7C5",
  "U+E81E", "U+E838", "U+E847", "U+E8D1", "U+E8EB", "U+EAB0", "U+EABE",
  "U+EAE6", "U+EAE8", "U+EAFA", "U+EB11", "U+EB29", "U+EB2C", "U+EB9C",
  "U+EBA2", "U+EBBA", "U+EBC4", "U+EBC7", "U+EBC8", "U+EBD1", "U+EBE5",
  "U+EDCA", "U+EE72", "U+EEF1", "U+EEFC", "U+F001", "U+F003", "U+F023",
  "U+F02D", "U+F031", "U+F03D", "U+F073", "U+F076", "U+F09E", "U+F0AC",
  "U+F0AD", "U+F0AE", "U+F0F4", "U+F108", "U+F115", "U+F121", "U+F129",
  "U+F13B", "U+F15B", "U+F15C", "U+F179", "U+F17A", "U+F17C", "U+F18D",
  "U+F1B6", "U+F1C0", "U+F1C1", "U+F1C2", "U+F1C3", "U+F1C4", "U+F1C5",
  "U+F1EA", "U+F1F8", "U+F1FA", "U+F23E", "U+F296", "U+F298", "U+F2D0",
  "U+F303", "U+F30D", "U+F313", "U+F336", "U+F338", "U+F33C", "U+F33D",
  "U+F34B", "U+F34C", "U+F34E", "U+F351", "U+F355", "U+F359", "U+F35A",
  "U+F35B", "U+F362", "U+F363", "U+F364", "U+F367", "U+F369", "U+F36E",
  "U+F370", "U+F373", "U+F375", "U+F378", "U+F379", "U+F37A", "U+F37B",
  "U+F37C", "U+F37F", "U+F410", "U+F43A", "U+F440", "U+F462", "U+F489",
  "U+F48A", "U+F49B", "U+F4AE", "U+F00A2", "U+F00AB", "U+F00BA", "U+F0172",
  "U+F019A", "U+F01A7", "U+F01DA", "U+F01F0", "U+F024C", "U+F024D", "U+F024F",
  "U+F027C", "U+F02A2", "U+F0306", "U+F031B", "U+F035B", "U+F0483", "U+F04C6",
  "U+F0559", "U+F0565", "U+F057C", "U+F05C0", "U+F05CA", "U+F0627", "U+F0673",
  "U+F069D", "U+F06A9", "U+F06D3", "U+F06E2", "U+F072B", "U+F0774", "U+F07E1",
  "U+F0844", "U+F086F", "U+F08AC", "U+F08C0", "U+F08DE", "U+F08F2", "U+F099D",
  "U+F09A5", "U+F0A16", "U+F0A1B", "U+F0A1E", "U+F0AF4", "U+F0B45", "U+F0BC4",
  "U+F0C82", "U+F0CB9", "U+F0DD6", "U+F0EEB", "U+F0F70", "U+F0FCE", "U+F1049",
  "U+F1062", "U+F107B", "U+F10B5", "U+F1106", "U+F1116", "U+F1183", "U+F11F6",
  "U+F121A", "U+F12A7", "U+F1359", "U+F1393", "U+F147B", "U+F179E", "U+F19C3",
  "U+F19FC",
];

const UNICODES = Array.from(
  new Set([...CORE_RANGES, ...SITE_ICONS, ...EZA_ICONS]),
).join(",");

function parseSrcArg(): string | undefined {
  const idx = process.argv.indexOf("--src");
  if (idx !== -1 && process.argv[idx + 1]) {
    return resolve(process.argv[idx + 1]);
  }
  return undefined;
}

function hasAllTtfs(dir: string): boolean {
  return FONT_STEMS.every((stem) => existsSync(join(dir, `${stem}.ttf`)));
}

function runSync(cmd: string[], cwd = REPO_ROOT): void {
  const proc = Bun.spawnSync(cmd, {
    cwd,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (proc.exitCode !== 0) {
    throw new Error(`Command failed (${proc.exitCode}): ${cmd.join(" ")}`);
  }
}

function resolvePyftsubsetCmd(): string[] {
  if (Bun.which("uv")) {
    return ["uv", "run", "--with", "fonttools", "--with", "brotli", "pyftsubset"];
  }
  if (Bun.which("pyftsubset")) {
    return ["pyftsubset"];
  }
  const py = Bun.which("python3") ?? Bun.which("python");
  if (py) {
    return [py, "-m", "fontTools.subset"];
  }
  throw new Error(
    "Neither `uv`, `pyftsubset`, nor `python3` with fontTools+brotli found on PATH.",
  );
}

async function ensureSourceDir(explicitSrc?: string): Promise<string> {
  if (explicitSrc) {
    if (!hasAllTtfs(explicitSrc)) {
      throw new Error(`Missing MesloLGSDZNerdFontMono-*.ttf files in ${explicitSrc}`);
    }
    return explicitSrc;
  }
  if (hasAllTtfs(PUBLIC_FONTS_DIR)) {
    return PUBLIC_FONTS_DIR;
  }
  if (hasAllTtfs(CACHE_DIR)) {
    return CACHE_DIR;
  }

  console.log(`Downloading Meslo Nerd Font v3.3.0 to ${CACHE_DIR}...`);
  mkdirSync(CACHE_DIR, { recursive: true });
  const archive = join(CACHE_DIR, "Meslo.tar.xz");
  const resp = await fetch(NERD_FONTS_URL);
  if (!resp.ok) {
    throw new Error(`Failed to fetch ${NERD_FONTS_URL}: HTTP ${resp.status}`);
  }
  await Bun.write(archive, await resp.arrayBuffer());
  runSync(["tar", "-xJf", archive, "-C", CACHE_DIR]);
  if (!hasAllTtfs(CACHE_DIR)) {
    throw new Error(`Downloaded archive did not contain expected Meslo TTFs in ${CACHE_DIR}`);
  }
  return CACHE_DIR;
}

async function main() {
  const srcDir = await ensureSourceDir(parseSrcArg());
  const pyftsubset = resolvePyftsubsetCmd();
  mkdirSync(PUBLIC_FONTS_DIR, { recursive: true });

  console.log(`Subsetting fonts from ${srcDir} -> ${PUBLIC_FONTS_DIR}`);
  let totalBytes = 0;

  for (const stem of FONT_STEMS) {
    const input = join(srcDir, `${stem}.ttf`);
    const output = join(PUBLIC_FONTS_DIR, `${stem}.woff2`);
    runSync([
      ...pyftsubset,
      input,
      `--unicodes=${UNICODES}`,
      "--flavor=woff2",
      "--layout-features=*",
      "--no-hinting",
      "--desubroutinize",
      `--output-file=${output}`,
    ]);
    const size = statSync(output).size;
    totalBytes += size;
    console.log(`  ${stem}.woff2: ${size.toLocaleString()} bytes (${(size / 1024).toFixed(1)} KiB)`);
  }

  console.log(
    `Total WOFF2 size: ${totalBytes.toLocaleString()} bytes (${(totalBytes / 1024).toFixed(1)} KiB)`,
  );
  if (totalBytes > 400 * 1024) {
    throw new Error(`Subsetted fonts exceeded 400 KiB budget (${totalBytes} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
