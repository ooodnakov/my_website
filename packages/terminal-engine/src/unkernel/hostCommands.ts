import type { CommandsOption, HostCommand, HostCommandContext } from "unkernel";
import type { VirtualFileSystem } from "../fallback/vfs";
import {
  ansi,
  formatEzaListing,
  formatNamedList,
  osc8Link,
  portfolioCopy,
  writeClipboardText,
} from "../fallback/commands";
import { openSafeTerminalLink } from "../links";
import type { Language } from "../types";

const { red, yellow, dim, green } = ansi;

export interface HostRuntimeInfo {
  distroName: string;
  shellPath: string;
  hasEza: boolean;
  mountPath: string;
}

export interface HostCommandDeps {
  getVfs: () => VirtualFileSystem;
  getLang: () => Language;
  openUrl?: (url: string) => boolean;
  writeClipboard?: (text: string) => Promise<boolean>;
  getRuntimeInfo?: () => HostRuntimeInfo;
}

const linuxTourCopy: Record<Language, string[]> = {
  en: [
    yellow("Tour"),
    dim("Runtime: real Linux kernel (unkernel WASM) + zsh + portfolio mounts."),
    "1. about        Read the short homepage README (or: cat ~/README.md)",
    "2. links        Show primary CV, PDF, archive, vCard, and email links",
    "3. projects     Explore project files, then run open <project>.txt",
    "4. cv           Show the compact CV summary",
    "5. contact      Show best ways to reach me (or: copy-contact)",
    "6. linux        Real shell! Try: uname -a, cat site.json | jq -r .hero.title, eza -la",
    dim("Tip: Oh My Zsh-style shortcuts, real pipes, vim, and clickable OSC-8 links all work."),
  ],
  ru: [
    yellow("Тур"),
    dim("Среда: настоящее ядро Linux (unkernel WASM) + zsh + файлы портфолио."),
    "1. about        Короткий README главной страницы (или: cat ~/README.md)",
    "2. links        Главные ссылки: CV, PDF, архив, vCard, почта",
    "3. projects     Проекты; затем open <project>.txt",
    "4. cv           Краткое CV",
    "5. contact      Контакты (или: copy-contact)",
    "6. linux        Настоящий Linux! Попробуй: uname -a, cat site.json | jq -r .hero.title, eza -la",
    dim("Подсказка: работают пайпы, vim, eza, jq и кликабельные OSC-8 ссылки."),
  ],
};

async function writeStderr(ctx: HostCommandContext, message: string): Promise<void> {
  const writer = ctx.stderr.getWriter();
  try {
    await writer.write(message.endsWith("\n") ? message : `${message}\n`);
  } finally {
    writer.releaseLock();
  }
}

function normalizeToVfsPath(rawTarget: string, cwd: string, mountPath: string): string {
  const trimmed = rawTarget.trim();
  if (!trimmed || trimmed === ".") {
    return stripMountPrefix(cwd, mountPath);
  }

  const normalizedMount = mountPath.replace(/\/+$/, "");
  if (trimmed === "~") return "/";
  if (trimmed.startsWith("~/")) return `/${trimmed.slice(2)}`;

  for (const prefix of [normalizedMount, "/home/user/portfolio", "/home/user", "/root"]) {
    if (!prefix) continue;
    if (trimmed === prefix) return "/";
    if (trimmed.startsWith(`${prefix}/`)) return trimmed.slice(prefix.length) || "/";
  }

  if (trimmed.startsWith("/")) return trimmed;

  const base = stripMountPrefix(cwd, mountPath);
  return base === "/" ? `/${trimmed}` : `${base.replace(/\/+$/, "")}/${trimmed}`;
}

function stripMountPrefix(guestPath: string, mountPath: string): string {
  const normalizedMount = mountPath.replace(/\/+$/, "");
  for (const prefix of [normalizedMount, "/home/user/portfolio", "/home/user", "/root"]) {
    if (!prefix) continue;
    if (guestPath === prefix) return "/";
    if (guestPath.startsWith(`${prefix}/`)) return guestPath.slice(prefix.length) || "/";
  }
  return "/";
}

function resolvePortfolioUrl(
  vfs: VirtualFileSystem,
  target: string,
  cwd: string,
  mountPath: string,
): string | null {
  const normalized = normalizeToVfsPath(target, cwd, mountPath);
  return vfs.findUrl(normalized) ?? vfs.findUrl(target);
}

function formatLines(lines: string[]): string {
  return lines.length ? `${lines.join("\n")}\n` : "";
}

/**
 * Creates the browser-aware unkernel Host Commands (`/run/kw/bin/*`).
 * Note: `eza` is intentionally NOT included here by default so it never shadows
 * real `/usr/bin/eza` on `portfolio-alpine.erofs`; `session.ts` adds `eza`
 * dynamically only when the guest has no native `eza` binary.
 */
export function createHostCommands(deps: HostCommandDeps): CommandsOption {
  const openUrl = deps.openUrl ?? ((url: string) => openSafeTerminalLink(url));
  const copyText = deps.writeClipboard ?? writeClipboardText;
  const runtimeInfo = () =>
    deps.getRuntimeInfo?.() ?? {
      distroName: "portfolio-alpine",
      shellPath: "/bin/zsh",
      hasEza: true,
      mountPath: "/home/user",
    };

  const openCmd: HostCommand = async (ctx) => {
    const target = ctx.args[0];
    if (!target) {
      await writeStderr(ctx, red("open: missing target"));
      return { exitCode: 1 };
    }
    const vfs = deps.getVfs();
    const url = resolvePortfolioUrl(vfs, target, ctx.cwd, runtimeInfo().mountPath);
    if (!url) {
      await writeStderr(ctx, red(`open: ${target}: no URL associated with target`));
      return { exitCode: 1 };
    }
    const opened = openUrl(url);
    if (!opened) {
      await writeStderr(ctx, red(`open: blocked unsafe URL '${url}'`));
      return { exitCode: 1 };
    }
    return `Opening ${url}\n`;
  };

  const copyContactCmd: HostCommand = async () => {
    const vfs = deps.getVfs();
    const lang = deps.getLang();
    const mailUrl =
      vfs.findUrl("mail.txt") ?? vfs.findUrl("почта.txt") ?? "mailto:ooodnakov@yandex.ru";
    const contact = mailUrl.replace(/^mailto:/, "");
    const copied = await copyText(contact);
    const label = copied
      ? portfolioCopy[lang].copyContactCopied
      : portfolioCopy[lang].copyContactFallback;
    return `${yellow(label)}\n${contact}\n`;
  };

  const githubCmd: HostCommand = async (ctx) => {
    const vfs = deps.getVfs();
    const url = vfs.findUrl("gh.txt") ?? vfs.findUrl("github.txt");
    if (!url) {
      await writeStderr(ctx, red("github: profile URL not found"));
      return { exitCode: 1 };
    }
    if (!openUrl(url)) {
      await writeStderr(ctx, red(`github: blocked unsafe URL '${url}'`));
      return { exitCode: 1 };
    }
    return `Opening ${url}\n`;
  };

  const tourCmd: HostCommand = () => formatLines(linuxTourCopy[deps.getLang()]);

  const linksCmd: HostCommand = () =>
    formatLines(formatNamedList(deps.getVfs(), deps.getLang(), "/quicklinks"));

  const projectsCmd: HostCommand = () =>
    formatLines(formatNamedList(deps.getVfs(), deps.getLang(), "/projects"));

  const contactCmd: HostCommand = () => {
    const lang = deps.getLang();
    return formatLines([
      yellow(portfolioCopy[lang].contact),
      ...formatNamedList(deps.getVfs(), lang, "/contact"),
    ]);
  };

  const socialsCmd: HostCommand = () =>
    formatLines(formatNamedList(deps.getVfs(), deps.getLang(), "/socials"));

  const archiveCmd: HostCommand = () =>
    formatLines(formatNamedList(deps.getVfs(), deps.getLang(), "/archive"));

  const cvCmd: HostCommand = () => {
    const vfs = deps.getVfs();
    const lang = deps.getLang();
    const content = vfs.readFile("/cv.txt");
    const cvStat = vfs.stat("/cv.txt");
    const hint = portfolioCopy[lang].openHint("cv.txt");
    const linkedHint = cvStat?.url ? osc8Link(hint, cvStat.url) : hint;
    return `${content}\n${linkedHint}\n`;
  };

  const aboutCmd: HostCommand = () => `${deps.getVfs().readFile("/README.md")}\n`;

  const pluginsCmd: HostCommand = () => {
    const info = runtimeInfo();
    return formatLines([
      yellow("zsh runtime"),
      `kernel: Linux (unkernel WebAssembly)`,
      `distro: ${info.distroName}`,
      `shell: ${info.shellPath}`,
      `tools: ${info.hasEza ? "eza, " : ""}jq, git, vim, host-commands (/run/kw/bin)`,
      "plugins: git, autosuggestions, syntax-highlighting, history-substring-search, eza",
      dim("Host commands: tour, about, links, projects, cv, contact, copy-contact, open, github, a."),
    ]);
  };

  const aCmd: HostCommand = async (ctx) => {
    const vfs = deps.getVfs();
    const mountPath = runtimeInfo().mountPath;
    const mappedArgs = mapListingArgs(ctx.args, ctx.cwd, mountPath);
    const result = formatEzaListing(vfs, mappedArgs, {
      long: true,
      all: true,
      header: true,
      git: true,
      colorScale: ["all"],
      group: true,
      smartGroup: true,
      icons: true,
      hyperlinks: true,
    });
    const out = formatLines(result.lines ?? []);
    if (result.exitCode) {
      await writeStderr(ctx, out);
      return { exitCode: result.exitCode };
    }
    return out;
  };

  return {
    open: openCmd,
    "copy-contact": copyContactCmd,
    "copy-email": copyContactCmd,
    github: githubCmd,
    gh: githubCmd,
    tour: tourCmd,
    links: linksCmd,
    projects: projectsCmd,
    contact: contactCmd,
    email: contactCmd,
    socials: socialsCmd,
    archive: archiveCmd,
    cv: cvCmd,
    resume: cvCmd,
    about: aboutCmd,
    plugins: pluginsCmd,
    a: aCmd,
  };
}

/**
 * Fallback `eza` host command, registered dynamically ONLY when the guest image
 * does not ship a native `/usr/bin/eza` binary (e.g., BusyBox base or stock Alpine).
 */
export function createFallbackEzaHostCommand(deps: HostCommandDeps): HostCommand {
  return async (ctx) => {
    const vfs = deps.getVfs();
    const mountPath = deps.getRuntimeInfo?.().mountPath ?? "/home/user";
    const mappedArgs = mapListingArgs(ctx.args, ctx.cwd, mountPath);
    const long = ctx.args.some((arg) => /^-[^-]/.test(arg) && /[la]/.test(arg));
    const result = formatEzaListing(vfs, mappedArgs, { long, header: long });
    const out = formatLines(result.lines ?? []);
    if (result.exitCode) {
      await writeStderr(ctx, out);
      return { exitCode: result.exitCode };
    }
    return out;
  };
}

function mapListingArgs(args: readonly string[], cwd: string, mountPath: string): string[] {
  const mapped: string[] = [];
  let endOptions = false;
  let hasTarget = false;
  let expectValue = false;

  for (const arg of args) {
    if (expectValue) {
      mapped.push(arg);
      expectValue = false;
      continue;
    }
    if (!endOptions && arg === "--") {
      endOptions = true;
      mapped.push(arg);
      continue;
    }
    if (!endOptions && (arg === "--icons" || arg === "--hyperlink" || arg === "--color-scale")) {
      expectValue = true;
      mapped.push(arg);
      continue;
    }
    if (!endOptions && arg.startsWith("-") && arg !== "-") {
      mapped.push(arg);
      continue;
    }
    hasTarget = true;
    mapped.push(normalizeToVfsPath(arg, cwd, mountPath));
  }

  if (!hasTarget) {
    mapped.push(stripMountPrefix(cwd, mountPath));
  }
  return mapped;
}

export { green };
