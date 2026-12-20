import type { CommandContext, CommandDefinition, CommandRegistry, CommandResult } from "./types";
import type { VirtualFileSystem } from "./vfs";
import type { Language } from "../types";
import { FASTFETCH_FACE_LOGO } from "./faceLogo";

// eslint-disable-next-line no-control-regex
const ANSI_CSI_RE = /\x1b\[[0-9;]*m/g;
const FACE_LOGO_WIDTH = FASTFETCH_FACE_LOGO.reduce(
  (max, line) => Math.max(max, line.replace(ANSI_CSI_RE, "").length),
  0,
);

export const ansi = {
  green: (s: string) => `\x1b[1;32m${s}\x1b[0m`,
  blue: (s: string) => `\x1b[1;34m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[1;33m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[38;5;246m${s}\x1b[0m`,
  cyan: (s: string) => `\x1b[1;36m${s}\x1b[0m`,
};

const { green, blue, red, yellow, dim, cyan } = ansi;

// OSC 8 links are understood by modern terminals (including xterm.js). This
// keeps the familiar CLI output while making URL-backed virtual files tappable.
export const osc8Link = (label: string, url?: string) =>
  url ? `\x1b]8;;${url}\x07${label}\x1b]8;;\x07` : label;

export async function writeClipboardText(text: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const portfolioCopy = {
  en: {
    tour: [
      yellow("Tour"),
      dim("Shell: zsh + Oh My Zsh + powerlevel10k-inspired prompt."),
      "1. about        Read the short homepage README",
      "2. links        Show primary CV, PDF, archive, vCard, and email links",
      "3. projects     Explore project files, then run open <project>.txt",
      "4. cv           Show the compact CV summary",
      "5. contact      Show best ways to reach me",
      "6. wasm         Inspect browser WASM tools; try jq -r .hero.title /site.json",
      dim("Tip: Tab completes commands and paths. Ctrl+R searches command history."),
    ],
    start: [
      "Try: tour",
      "Try: links",
      "Try: wasm",
      "Try: jq -r .hero.title /site.json",
      "Try: contact",
    ],
    contact: "Best contact routes",
    copyContactCopied: "Copied contact to clipboard:",
    copyContactFallback: "Clipboard unavailable; select this contact:",
    openHint: (name: string) => dim(`  run: open ${name}`),
  },
  ru: {
    tour: [
      yellow("Тур"),
      dim("Shell: zsh + Oh My Zsh + prompt в стиле powerlevel10k."),
      "1. about        Короткий README главной страницы",
      "2. links        Главные ссылки: CV, PDF, архив, vCard, почта",
      "3. projects     Проекты; затем open <project>.txt",
      "4. cv           Краткое CV",
      "5. contact      Контакты",
      "6. wasm         WASM-инструменты браузера; попробуй jq -r .hero.title /site.json",
      dim("Подсказка: Tab дополняет команды и пути. Ctrl+R ищет по истории."),
    ],
    start: [
      "Попробуй: tour",
      "Попробуй: links",
      "Попробуй: wasm",
      "Попробуй: jq -r .hero.title /site.json",
      "Попробуй: contact",
    ],
    contact: "Лучшие способы связи",
    copyContactCopied: "Контакт скопирован в буфер:",
    copyContactFallback: "Буфер недоступен; выделите контакт:",
    openHint: (name: string) => dim(`  команда: open ${name}`),
  },
};

function text(ctx: CommandContext, path: string): string | null {
  const content = ctx.vfs.readFile(path);
  return content.startsWith("cat:") ? null : content;
}

function lines(ctx: CommandContext, path: string): string[] | string {
  const content = ctx.vfs.readFile(path);
  if (content.startsWith("cat:")) return content;
  return content.split("\n");
}

export function formatNamedList(vfs: VirtualFileSystem, lang: Language, path: string): string[] {
  const stats = vfs.listStats(path);
  if (typeof stats === "string") return [red(stats)];
  return stats.map((item) => {
    const styled =
      item.type === "dir"
        ? blue(`${item.name}/`)
        : item.executable
          ? green(item.name)
          : item.name;
    const label = osc8Link(styled, item.url);
    return item.url
      ? `${label} -> ${item.url}\n${portfolioCopy[lang].openHint(item.name)}`
      : label;
  });
}

function listNamed(ctx: CommandContext, path: string): string[] {
  return formatNamedList(ctx.vfs, ctx.lang, path);
}

export type EzaOptions = {
  long: boolean;
  all: boolean;
  header: boolean;
  git: boolean;
  group: boolean;
  smartGroup: boolean;
  icons: boolean;
  hyperlinks: boolean;
  colorScale: ("all" | "age" | "size")[];
  targets: string[];
};

export function parseEzaOptions(
  args: readonly string[],
  defaults: Partial<EzaOptions> = {},
): EzaOptions | string {
  const options: EzaOptions = {
    long: false,
    all: false,
    header: false,
    git: false,
    group: false,
    smartGroup: false,
    icons: true,
    hyperlinks: true,
    colorScale: [],
    targets: [],
    ...defaults,
  };
  let endOptions = false;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (endOptions) {
      options.targets.push(arg);
      continue;
    }
    if (arg === "--") {
      endOptions = true;
      continue;
    }

    let valueFlag: "--icons" | "--hyperlink" | "--color-scale" | undefined;
    let value: string | undefined;
    if (arg === "--icons" || arg === "--hyperlink" || arg === "--color-scale") {
      valueFlag = arg;
      value = args[i + 1];
      if (value === undefined || value.startsWith("-")) {
        return `eza: option '${arg}' requires a valid value`;
      }
      i += 1;
    } else if (
      arg.startsWith("--icons=") ||
      arg.startsWith("--hyperlink=") ||
      arg.startsWith("--color-scale=")
    ) {
      const separator = arg.indexOf("=");
      valueFlag = arg.slice(0, separator) as typeof valueFlag;
      value = arg.slice(separator + 1);
      if (!value) return `eza: option '${valueFlag}' requires a valid value`;
    }
    if (valueFlag && value !== undefined) {
      if (valueFlag === "--icons" || valueFlag === "--hyperlink") {
        if (!["always", "auto", "automatic", "never"].includes(value)) {
          return `eza: invalid value '${value}' for '${valueFlag}' (expected always, auto, automatic, or never)`;
        }
        if (valueFlag === "--icons") options.icons = value !== "never";
        else options.hyperlinks = value !== "never";
      } else {
        const fields: EzaOptions["colorScale"] = [];
        for (const field of value.split(",")) {
          if (field !== "all" && field !== "age" && field !== "size") {
            return `eza: invalid value '${value}' for '--color-scale' (expected all, age, or size)`;
          }
          fields.push(field);
        }
        options.colorScale = fields;
      }
      continue;
    }

    if (arg === "--git") {
      options.git = true;
      continue;
    }
    if (arg === "--no-git") {
      options.git = false;
      continue;
    }
    if (arg === "--smart-group") {
      options.smartGroup = true;
      continue;
    }
    if (arg === "--no-icons") {
      options.icons = false;
      continue;
    }
    if (arg === "--no-hyperlink") {
      options.hyperlinks = false;
      continue;
    }
    if (arg === "--header") {
      options.header = true;
      continue;
    }
    if (arg.startsWith("-") && arg !== "-") {
      for (const flag of arg.slice(1)) {
        if (flag === "l") options.long = true;
        else if (flag === "a") options.all = true;
        else if (flag === "h") options.header = true;
        else if (flag === "g") options.group = true;
        else return `eza: unknown option '-${flag}'`;
      }
      continue;
    }
    options.targets.push(arg);
  }
  return options;
}

function scaleColor(value: number): (s: string) => string {
  return value >= 1024 * 1024
    ? (s) => `\x1b[1;31m${s}\x1b[0m`
    : value >= 1024
      ? yellow
      : green;
}

function ageColor(mtime: string): (s: string) => string {
  const age = Date.now() - Date.parse(mtime);
  return age < 0 || age < 30 * 24 * 60 * 60 * 1000
    ? green
    : age < 365 * 24 * 60 * 60 * 1000
      ? yellow
      : (s) => `\x1b[1;31m${s}\x1b[0m`;
}

function ezaListingPath(
  vfs: VirtualFileSystem,
  target: string,
  options: EzaOptions,
): CommandResult {
  const resolved = vfs.resolvePath(target);
  if (!resolved) {
    return { lines: [red(`eza: cannot access '${target}': No such file or directory`)], exitCode: 2 };
  }
  const raw = vfs.listStats(target);
  if (typeof raw === "string") return { lines: [red(raw.replace(/^ls:/, "eza:"))], exitCode: 2 };
  const stats = raw.filter((item) => options.all || !item.name.startsWith("."));
  const displayName = (item: (typeof stats)[number]) => {
    const icon =
      item.type === "dir"
        ? ""
        : item.executable
          ? ""
          : item.name.endsWith(".json")
            ? ""
            : item.name.endsWith(".md")
              ? ""
              : "";
    const plainName = item.type === "dir" ? `${item.name}/` : item.name;
    const colored =
      item.type === "dir" ? blue(plainName) : item.executable ? green(plainName) : cyan(plainName);
    return `${options.icons ? `${dim(icon)} ` : ""}${osc8Link(colored, options.hyperlinks ? item.url : undefined)}`;
  };
  const permissionsWidth = Math.max("Permissions".length, ...stats.map((s) => s.mode.length));
  const sizeWidth = Math.max("Size".length, ...stats.map((s) => String(s.size).length));
  const modifiedWidth = Math.max("Modified".length, ...stats.map((s) => s.mtime.length));
  const ownerWidth = Math.max("Owner".length, ...stats.map((s) => (s.owner ?? "-").length));
  const groupWidth = Math.max("Group".length, ...stats.map((s) => (s.group ?? "-").length));
  const gitWidth = Math.max("Git".length, ...stats.map((s) => (s.gitStatus ?? "-").length));
  const headers = [
    "Permissions",
    "Size",
    "Modified",
    "Owner",
    ...(options.group ? ["Group"] : []),
    ...(options.git ? ["Git"] : []),
    "Name",
  ];
  const headerLine = `${dim(headers[0].padEnd(permissionsWidth))}  ${dim(headers[1].padStart(sizeWidth))}  ${dim(headers[2].padEnd(modifiedWidth))}  ${dim(headers[3].padEnd(ownerWidth))}${options.group ? `  ${dim(headers[4].padEnd(groupWidth))}` : ""}${options.git ? `  ${dim(headers[options.group ? 5 : 4].padEnd(gitWidth))}` : ""}  ${dim("Name")}`;
  const output = stats.map((s) => {
    const group =
      s.owner && s.group && s.owner === s.group && options.smartGroup ? "" : (s.group ?? "-");
    const scaleSize = options.colorScale.includes("all") || options.colorScale.includes("size");
    const scaleAge = options.colorScale.includes("all") || options.colorScale.includes("age");
    const size = String(s.size).padStart(sizeWidth);
    const scaledSize = scaleSize ? scaleColor(s.size)(size) : size;
    const modifiedValue = s.mtime.padEnd(modifiedWidth);
    const modified = scaleAge ? ageColor(s.mtime)(modifiedValue) : modifiedValue;
    const git = options.git ? (s.gitStatus ?? "-") : "";
    return `${dim(s.mode.padEnd(permissionsWidth))}  ${scaledSize}  ${modified}  ${(s.owner ?? "-").padEnd(ownerWidth)}${options.group ? `  ${group.padEnd(groupWidth)}` : ""}${options.git ? `  ${git.padEnd(gitWidth)}` : ""}  ${displayName(s)}`;
  });
  const resultLines = options.long
    ? [...(options.header ? [headerLine] : []), ...output]
    : options.header
      ? [dim("Name"), stats.map(displayName).join("   ")]
      : [stats.map(displayName).join("   ")];
  return { lines: resultLines };
}

export function formatEzaListing(
  vfs: VirtualFileSystem,
  args: readonly string[],
  defaults: Partial<EzaOptions> = {},
): CommandResult {
  const options = parseEzaOptions(args, defaults);
  if (typeof options === "string") return { lines: [red(options)], exitCode: 2 };
  const targets = options.targets.length ? options.targets : ["."];
  const resultLines: string[] = [];
  let exitCode: number | undefined;
  for (const target of targets) {
    if (targets.length > 1) resultLines.push(`${target}:`);
    const listing = ezaListingPath(vfs, target, options);
    resultLines.push(...(listing.lines ?? []));
    if (listing.exitCode) exitCode = listing.exitCode;
  }
  return { lines: resultLines, exitCode };
}

function ezaListing(
  ctx: CommandContext,
  args: string[],
  defaults: Partial<EzaOptions> = {},
): CommandResult {
  return formatEzaListing(ctx.vfs, args, defaults);
}

export const builtinCommandDefinitions: CommandDefinition[] = [
  {
    name: "start",
    aliases: ["guide"],
    category: "session",
    summary: "Show quick-start suggestions",
    usage: "start",
    execute: (ctx) => ({ lines: portfolioCopy[ctx.lang].start }),
  },
  {
    name: "tour",
    category: "session",
    summary: "Take a guided portfolio tour",
    usage: "tour",
    examples: ["tour"],
    execute: (ctx) => ({ lines: portfolioCopy[ctx.lang].tour }),
  },
  {
    name: "help",
    category: "session",
    summary: "Show available commands",
    usage: "help [command]",
    examples: ["help", "help grep"],
    execute: (ctx) => {
      const requested = ctx.args[0];
      if (requested) {
        const cmd = ctx.registry.get(requested);
        if (!cmd) return { lines: [red(`help: no help topics match '${requested}'`)] };
        return {
          lines: [
            yellow(cmd.name),
            cmd.summary,
            `usage: ${cmd.usage}`,
            ...(cmd.aliases?.length ? [`aliases: ${cmd.aliases.join(", ")}`] : []),
            ...(cmd.examples?.length ? ["examples:", ...cmd.examples.map((e) => `  ${e}`)] : []),
          ],
        };
      }
      const byCategory = ctx.registry.all().reduce<Record<string, CommandDefinition[]>>((acc, cmd) => {
        (acc[cmd.category] ??= []).push(cmd);
        return acc;
      }, {});
      return {
        lines: Object.entries(byCategory).flatMap(([category, cmds]) => [
          yellow(category),
          ...cmds.map((cmd) => `  ${green(cmd.name.padEnd(10))} ${cmd.summary}`),
        ]),
      };
    },
  },
  {
    name: "man",
    category: "session",
    summary: "Show detailed command manual",
    usage: "man <command>",
    examples: ["man ls"],
    execute: (ctx) => {
      const cmd = ctx.registry.get(ctx.args[0] ?? "");
      if (!cmd) return { lines: [red("man: missing or unknown command")] };
      return {
        lines: [
          yellow("NAME"),
          `  ${cmd.name} - ${cmd.summary}`,
          yellow("SYNOPSIS"),
          `  ${cmd.usage}`,
          yellow("DESCRIPTION"),
          `  ${cmd.description ?? cmd.summary}`,
          ...(cmd.aliases?.length ? [yellow("ALIASES"), `  ${cmd.aliases.join(", ")}`] : []),
          ...(cmd.examples?.length
            ? [yellow("EXAMPLES"), ...cmd.examples.map((e) => `  ${e}`)]
            : []),
        ],
      };
    },
  },
  {
    name: "clear",
    category: "session",
    summary: "Clear terminal screen",
    usage: "clear",
    execute: () => ({ clear: true }),
  },
  {
    name: "plugins",
    aliases: ["omz", "zsh"],
    category: "session",
    summary: "Show enabled zsh-style plugins",
    usage: "plugins",
    execute: (ctx) => ({
      lines: [
        yellow("zsh runtime"),
        `shell: ${ctx.state.shell}`,
        `theme: ${ctx.state.theme}`,
        "plugins: git, autosuggestions, syntax-highlighting, history-substring-search, fzf-tab, zoxide, eza",
        dim("Aliases: ll/la -> eza-style ls, fd -> find, bat/less -> cat, gh -> github."),
      ],
    }),
  },
  {
    name: "history",
    category: "session",
    summary: "Show command history",
    usage: "history",
    execute: (ctx) => ({
      lines: ctx.state.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`),
    }),
  },
  {
    name: "pwd",
    category: "filesystem",
    summary: "Print working directory",
    usage: "pwd",
    execute: (ctx) => ({ lines: [ctx.vfs.getPwd()] }),
  },
  {
    name: "cd",
    category: "filesystem",
    summary: "Change directory",
    usage: "cd [dir]",
    examples: ["cd projects", "cd .."],
    execute: (ctx) => {
      const err = ctx.vfs.changeDirectory(ctx.args[0] || "/");
      return err ? { lines: [red(err)] } : {};
    },
  },
  {
    name: "ls",
    category: "filesystem",
    summary: "List directory contents (classic)",
    usage: "ls [-la] [dir]",
    examples: ["ls", "ls -la projects"],
    execute: (ctx) => {
      const long = ctx.raw.includes("-l") || ctx.raw.includes("-a");
      const target = ctx.args.find((a) => !a.startsWith("-")) || ".";
      const stats = ctx.vfs.listStats(target);
      if (typeof stats === "string") return { lines: [red(stats)] };
      const classicName = (s: (typeof stats)[number]) =>
        osc8Link(
          s.type === "dir" ? blue(`${s.name}/`) : s.executable ? green(s.name) : s.name,
          s.url,
        );
      if (long) {
        return {
          lines: stats.map(
            (s) => `${s.mode} ${String(s.size).padStart(5)} ${s.mtime} ${classicName(s)}`,
          ),
        };
      }
      return { lines: [stats.map(classicName).join("  ")] };
    },
  },
  {
    name: "eza",
    aliases: ["ll", "la"],
    category: "filesystem",
    summary: "List files with icons and metadata",
    usage: "eza [-la] [path]",
    examples: ["eza", "ll projects"],
    execute: (ctx) => {
      const long =
        ["ll", "la"].includes(ctx.raw.trim().split(/\s+/)[0]) ||
        ctx.args.some((arg) => /^-[^-]/.test(arg) && /[la]/.test(arg));
      return ezaListing(ctx, ctx.args, { long, header: long });
    },
  },
  {
    name: "a",
    category: "filesystem",
    summary: "List files with the full eza long-listing preset",
    usage: "a [eza options] [path...]",
    description:
      "Lists the browser-only virtual filesystem using `eza -lah --git --color-scale all -g --smart-group --icons always --hyperlink auto` defaults. Additional arguments follow these defaults and may override icons, hyperlinks, or Git display. Paths may be quoted; use -- before a path beginning with a dash. Ownership and Git data are optional virtual metadata, never host filesystem or repository state.",
    examples: ["a", "a projects", "a --no-icons --no-hyperlink /projects", "a -- '-drafts'"],
    execute: (ctx) =>
      ezaListing(ctx, ctx.args, {
        long: true,
        all: true,
        header: true,
        git: true,
        colorScale: ["all"],
        group: true,
        smartGroup: true,
        icons: true,
        hyperlinks: true,
      }),
  },
  {
    name: "tree",
    category: "filesystem",
    summary: "Print recursive directory tree",
    usage: "tree [dir]",
    execute: (ctx) => {
      const start = ctx.args[0] || ".";
      const walked = ctx.vfs.walk(start);
      if (typeof walked === "string") return { lines: [red(walked)] };
      const root = ctx.vfs.stat(start);
      const rootPath = root?.path ?? "/";
      return {
        lines: walked.map((s) => {
          const depth = Math.max(
            0,
            s.path.replace(rootPath, "").split("/").filter(Boolean).length,
          );
          const name = s.name === "/" ? "/" : s.type === "dir" ? `${s.name}/` : s.name;
          return `${"  ".repeat(depth)}${s.type === "dir" ? blue(name) : name}`;
        }),
      };
    },
  },
  {
    name: "find",
    aliases: ["fd"],
    category: "filesystem",
    summary: "Find virtual files by name",
    usage: "find [dir] [pattern]",
    examples: ["find / txt"],
    execute: (ctx) => {
      const dir = ctx.args[0] && !ctx.args[0].startsWith("-") ? ctx.args[0] : "/";
      const pattern = ctx.args[1] ?? "";
      const walked = ctx.vfs.walk(dir);
      if (typeof walked === "string") return { lines: [red(walked)] };
      return { lines: walked.filter((s) => s.path.includes(pattern)).map((s) => s.path) };
    },
  },
  {
    name: "cat",
    aliases: ["bat", "less"],
    category: "text",
    summary: "Print file contents",
    usage: "cat <file>",
    execute: (ctx) => {
      if (!ctx.args[0]) return { lines: [red("cat: missing file operand")] };
      const content = ctx.vfs.readFile(ctx.args[0]);
      return { lines: [content.startsWith("cat:") ? red(content) : content] };
    },
  },
  {
    name: "head",
    category: "text",
    summary: "Print first lines of a file",
    usage: "head [-n N] <file>",
    execute: (ctx) => {
      const nIndex = ctx.args.indexOf("-n");
      const parsedN = nIndex >= 0 ? Number(ctx.args[nIndex + 1]) : 10;
      const n = Number.isNaN(parsedN) ? 10 : Math.max(0, parsedN);
      const file = ctx.args.find((arg, i) =>
        nIndex >= 0 ? arg !== "-n" && i !== nIndex + 1 : true,
      );
      if (!file) return { lines: [red("head: missing file operand")] };
      const out = lines(ctx, file);
      return { lines: typeof out === "string" ? [red(out)] : out.slice(0, n) };
    },
  },
  {
    name: "tail",
    category: "text",
    summary: "Print last lines of a file",
    usage: "tail [-n N] <file>",
    execute: (ctx) => {
      const nIndex = ctx.args.indexOf("-n");
      const parsedN = nIndex >= 0 ? Number(ctx.args[nIndex + 1]) : 10;
      const n = Number.isNaN(parsedN) ? 10 : Math.max(0, parsedN);
      const file = ctx.args.find((arg, i) =>
        nIndex >= 0 ? arg !== "-n" && i !== nIndex + 1 : true,
      );
      if (!file) return { lines: [red("tail: missing file operand")] };
      const out = lines(ctx, file);
      return { lines: typeof out === "string" ? [red(out)] : n === 0 ? [] : out.slice(-n) };
    },
  },
  {
    name: "grep",
    category: "text",
    summary: "Search file text",
    usage: "grep <pattern> <file>",
    execute: (ctx) => {
      const [pattern, file] = ctx.args;
      if (!pattern || !file) return { lines: [red("grep: usage: grep <pattern> <file>")] };
      const out = lines(ctx, file);
      if (typeof out === "string") return { lines: [red(out)] };
      return { lines: out.filter((line) => line.toLowerCase().includes(pattern.toLowerCase())) };
    },
  },
  {
    name: "wc",
    category: "text",
    summary: "Count lines, words, and bytes",
    usage: "wc <file>",
    execute: (ctx) => {
      const file = ctx.args[0];
      if (!file) return { lines: [red("wc: missing file operand")] };
      const content = text(ctx, file);
      if (content == null) return { lines: [red(`wc: ${file}: No such file or directory`)] };
      const lineCount = (content.match(/\n/g) || []).length;
      const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
      const byteCount = content.length;
      return { lines: [`${lineCount} ${wordCount} ${byteCount} ${file}`] };
    },
  },
  {
    name: "sort",
    category: "text",
    summary: "Sort file lines",
    usage: "sort <file>",
    execute: (ctx) => {
      if (!ctx.args[0]) return { lines: [red("sort: missing file operand")] };
      const out = lines(ctx, ctx.args[0]);
      return { lines: typeof out === "string" ? [red(out)] : [...out].sort() };
    },
  },
  {
    name: "uniq",
    category: "text",
    summary: "Remove repeated adjacent lines",
    usage: "uniq <file>",
    execute: (ctx) => {
      if (!ctx.args[0]) return { lines: [red("uniq: missing file operand")] };
      const out = lines(ctx, ctx.args[0]);
      if (typeof out === "string") return { lines: [red(out)] };
      return { lines: out.filter((line, i) => i === 0 || line !== out[i - 1]) };
    },
  },
  {
    name: "echo",
    category: "text",
    summary: "Print text",
    usage: "echo [text]",
    execute: (ctx) => ({ lines: [ctx.args.join(" ")] }),
  },
  {
    name: "date",
    category: "system",
    summary: "Print current date",
    usage: "date",
    execute: () => ({ lines: [new Date().toString()] }),
  },
  {
    name: "whoami",
    category: "system",
    summary: "Print current user",
    usage: "whoami",
    execute: (ctx) => ({ lines: [ctx.state.user] }),
  },
  {
    name: "hostname",
    category: "system",
    summary: "Print host name",
    usage: "hostname",
    execute: (ctx) => ({ lines: [ctx.state.host] }),
  },
  {
    name: "sudo",
    category: "system",
    summary: "Deny superuser access",
    usage: "sudo <command>",
    execute: () => ({
      lines: [red("user is not in the sudoers file. This incident will be reported.")],
    }),
  },
  {
    name: "fastfetch",
    aliases: ["ff"],
    category: "system",
    summary: "Display system and runtime summary",
    usage: "fastfetch",
    execute: (ctx) => {
      const info = [
        `${yellow(`${ctx.state.user}@${ctx.state.host}`)}`,
        dim("-------------------------"),
        `${green("OS:")} Browser Fallback Shell`,
        `${green("Host:")} dnakov.ooo`,
        `${green("Shell:")} ${ctx.state.shell} (${ctx.state.theme})`,
        `${green("Theme:")} Gruvbox Dark`,
        `${green("Terminal:")} xterm.js`,
        `${green("Lang:")} ${ctx.lang.toUpperCase()}`,
      ];
      const infoOffset = Math.max(0, Math.floor((FASTFETCH_FACE_LOGO.length - info.length) / 2));
      const lines = FASTFETCH_FACE_LOGO.map((logoLine, idx) => {
        const visibleLen = logoLine.replace(ANSI_CSI_RE, "").length;
        const pad = " ".repeat(Math.max(0, FACE_LOGO_WIDTH - visibleLen) + 3);
        const right = info[idx - infoOffset] ?? "";
        return right ? ` ${logoLine}\x1b[0m${pad}${right}` : ` ${logoLine}\x1b[0m`;
      });
      return { lines };
    },
  },
  {
    name: "open",
    category: "portfolio",
    summary: "Open a URL-backed virtual file",
    usage: "open <path|name>",
    examples: ["open cv.txt", "open gh.txt"],
    execute: (ctx) => {
      const target = ctx.args[0];
      if (!target) return { lines: [red("open: missing target")] };
      const url = ctx.vfs.findUrl(target);
      if (!url) return { lines: [red(`open: ${target}: no URL associated with target`)] };
      return { lines: [`Opening ${url}`], openUrl: url };
    },
  },
  {
    name: "about",
    category: "portfolio",
    summary: "Show README/about content",
    usage: "about",
    execute: (ctx) => ({ lines: [ctx.vfs.readFile("/README.md")] }),
  },
  {
    name: "cv",
    aliases: ["resume"],
    category: "portfolio",
    summary: "Show CV summary",
    usage: "cv",
    execute: (ctx) => ({
      lines: [ctx.vfs.readFile("/cv.txt"), portfolioCopy[ctx.lang].openHint("cv.txt")],
    }),
  },
  {
    name: "projects",
    category: "portfolio",
    summary: "List projects",
    usage: "projects",
    execute: (ctx) => ({ lines: listNamed(ctx, "/projects") }),
  },
  {
    name: "socials",
    category: "portfolio",
    summary: "List social profiles",
    usage: "socials",
    execute: (ctx) => ({ lines: listNamed(ctx, "/socials") }),
  },
  {
    name: "contact",
    aliases: ["email"],
    category: "portfolio",
    summary: "List contact routes",
    usage: "contact",
    execute: (ctx) => ({
      lines: [yellow(portfolioCopy[ctx.lang].contact), ...listNamed(ctx, "/contact")],
    }),
  },
  {
    name: "copy-contact",
    aliases: ["copy-email"],
    category: "portfolio",
    summary: "Copy the primary email contact",
    usage: "copy-contact",
    execute: async (ctx) => {
      const mailUrl =
        ctx.vfs.findUrl("mail.txt") ??
        ctx.vfs.findUrl("почта.txt") ??
        "mailto:ooodnakov@yandex.ru";
      const contact = mailUrl.replace(/^mailto:/, "");
      const copied = await writeClipboardText(contact);
      return {
        lines: [
          yellow(
            copied
              ? portfolioCopy[ctx.lang].copyContactCopied
              : portfolioCopy[ctx.lang].copyContactFallback,
          ),
          contact,
        ],
      };
    },
  },
  {
    name: "github",
    aliases: ["gh"],
    category: "portfolio",
    summary: "Open GitHub profile",
    usage: "github",
    execute: (ctx) => {
      const url = ctx.vfs.findUrl("gh.txt") ?? ctx.vfs.findUrl("github.txt");
      return url
        ? { lines: [`Opening ${url}`], openUrl: url }
        : { lines: [red("github: profile URL not found")] };
    },
  },
  {
    name: "links",
    category: "portfolio",
    summary: "List quick links",
    usage: "links",
    execute: (ctx) => ({ lines: listNamed(ctx, "/quicklinks") }),
  },
  {
    name: "archive",
    category: "portfolio",
    summary: "List archive entries",
    usage: "archive",
    execute: (ctx) => ({ lines: listNamed(ctx, "/archive") }),
  },
];

export function createCommandRegistry(extraDefinitions: CommandDefinition[] = []): CommandRegistry {
  const definitions = [...builtinCommandDefinitions, ...extraDefinitions];
  const lookup = new Map<string, CommandDefinition>();
  for (const def of definitions) {
    lookup.set(def.name, def);
    def.aliases?.forEach((alias) => lookup.set(alias, def));
  }
  return {
    all: () => definitions,
    get: (name: string) => lookup.get(name.toLowerCase()),
    names: () => Array.from(lookup.keys()),
  };
}
