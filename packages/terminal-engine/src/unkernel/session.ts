import type { IDisposable, Terminal } from "@xterm/xterm";
import type { BootProgress, KernelHandle, Pty } from "unkernel";
import { Shell } from "../fallback/shell";
import { VirtualFileSystem } from "../fallback/vfs";
import type {
  ITerminalSession,
  Language,
  PortfolioContentMap,
  RunCommandOptions,
  TerminalRuntimeDetail,
  TerminalRuntimeMode,
} from "../types";
import { getShellOverride, supportsUnkernel } from "./detect";
import { resolveDistro, type DistroFetcher, type ResolvedDistro } from "./distro";
import { PortfolioFsBridge } from "./fsBridge";
import {
  createFallbackEzaHostCommand,
  createHostCommands,
  type HostCommandDeps,
  type HostRuntimeInfo,
} from "./hostCommands";

export interface TerminalSessionOptions {
  term: Terminal;
  lang: Language;
  content: PortfolioContentMap;
  distroManifestUrl?: string;
  bootTimeoutMs?: number;
  preferWorker?: boolean;
  onModeChange?: (mode: TerminalRuntimeMode, detail?: TerminalRuntimeDetail) => void;
  openUrl?: (url: string) => boolean;
  writeClipboard?: (text: string) => Promise<boolean>;
  search?: string;
  fetcher?: DistroFetcher;
}

const DEFAULT_BOOT_TIMEOUT_MS = 25_000;

interface GuestProbe {
  homeDir: string;
  zshPath: string;
  hasEza: boolean;
  existingZshrc: string;
}

const GUEST_PROBE_SCRIPT = [
  'HOME_DIR="${HOME:-/root}"',
  'ZSH_PATH="$(command -v zsh 2>/dev/null || true)"',
  'EZA_PATH="$(command -v eza 2>/dev/null || true)"',
  'printf "__KW_HOME__=%s\\n__KW_ZSH__=%s\\n__KW_EZA__=%s\\n__KW_ZSHRC_START__\\n" "$HOME_DIR" "$ZSH_PATH" "$EZA_PATH"',
  'cat "$HOME_DIR/.zshrc" 2>/dev/null || true',
  'printf "\\n__KW_ZSHRC_END__\\n"',
].join("\n");

function parseGuestProbe(stdout: string): GuestProbe {
  const homeMatch = stdout.match(/^__KW_HOME__=(.*)$/m);
  const zshMatch = stdout.match(/^__KW_ZSH__=(.*)$/m);
  const ezaMatch = stdout.match(/^__KW_EZA__=(.*)$/m);
  const zshrcMatch = stdout.match(/__KW_ZSHRC_START__\r?\n([\s\S]*?)\r?\n__KW_ZSHRC_END__/);

  return {
    homeDir: homeMatch?.[1]?.trim() || "/home/user",
    zshPath: zshMatch?.[1]?.trim() || "",
    hasEza: Boolean(ezaMatch?.[1]?.trim()),
    existingZshrc: zshrcMatch?.[1] ?? "",
  };
}

function formatProgressLabel(progress: BootProgress): string {
  switch (progress.stage) {
    case "worker":
      return "starting worker...";
    case "download": {
      if (progress.total && progress.total > 0) {
        const pct = Math.min(100, Math.round((progress.loaded / progress.total) * 100));
        return `downloading kernel (${pct}%)...`;
      }
      return "downloading kernel...";
    }
    case "compile":
      return "compiling kernel...";
    case "compiled":
      return `compiled in ${Math.round(progress.ms)}ms, booting...`;
    case "memory":
      return "allocating memory...";
    case "instantiate":
      return "starting kernel...";
    case "start":
      return "booting Linux...";
    default:
      return "booting Linux...";
  }
}

function formatProgressPercent(progress: BootProgress): number {
  switch (progress.stage) {
    case "worker":
      return 12;
    case "download": {
      if (progress.total && progress.total > 0) {
        const ratio = Math.min(1, Math.max(0, progress.loaded / progress.total));
        return Math.round(15 + ratio * 35);
      }
      return 28;
    }
    case "compile":
      return 55;
    case "compiled":
      return 64;
    case "memory":
      return 68;
    case "instantiate":
      return 74;
    case "start":
      return 80;
    default:
      return 40;
  }
}

function isSupportFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { stage?: string; message?: string };
  if (candidate.stage === "support") return true;
  const message = candidate.message?.toLowerCase() ?? "";
  return message.includes("jspi") || message.includes("suspending");
}

function shortErrorReason(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message.split("\n")[0].slice(0, 96);
  }
  return "boot failed";
}

export class TerminalSession implements ITerminalSession {
  private _mode: TerminalRuntimeMode = "booting";
  private readonly options: TerminalSessionOptions;
  private lang: Language;
  private disposed = false;
  private started = false;
  private bootAbort: AbortController | null = null;

  // Fallback state
  private fallbackVfs: VirtualFileSystem | null = null;
  private fallbackShell: Shell | null = null;

  // Unkernel state
  private vm: KernelHandle | null = null;
  private pty: Pty | null = null;
  private ptyReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private dataDisposable: IDisposable | null = null;
  private fsBridge: PortfolioFsBridge | null = null;
  private runtimeInfo: HostRuntimeInfo = {
    distroName: "portfolio-alpine",
    shellPath: "/bin/zsh",
    hasEza: false,
    mountPath: "/home/user",
  };
  private lastCols = 80;
  private lastRows = 24;

  constructor(options: TerminalSessionOptions) {
    this.options = options;
    this.lang = options.lang;
    this.lastCols = Math.max(20, options.term.cols || 80);
    this.lastRows = Math.max(8, options.term.rows || 24);
  }

  public get mode(): TerminalRuntimeMode {
    return this._mode;
  }

  private setMode(mode: TerminalRuntimeMode, detail?: TerminalRuntimeDetail) {
    this._mode = mode;
    if (!this.disposed) {
      if (this.options.term.options) {
        this.options.term.options.disableStdin = mode === "booting";
      }
      this.options.onModeChange?.(mode, detail);
    }
  }

  private writeStatusLine(_message: string) {
    // Boot progress is surfaced via structured onModeChange("booting", detail)
    // so the terminal UI can display a clean overlay without polluting the PTY.
  }

  private clearStatusLine() {
    if (this.disposed) return;
    this.options.term.write("\r\x1b[K");
  }

  private writeLinuxWelcome(distroName: string, shellPath: string) {
    if (this.disposed) return;
    const shellName = shellPath.split("/").pop() || "sh";
    const lines =
      this.lang === "ru"
        ? [
            `\x1b[1;32mLinux запущен в браузере (unkernel · ${distroName} · ${shellName}).\x1b[0m`,
            `\x1b[38;5;246mБыстрый старт: ff, tour, links, cv, projects, contact, apk add tree, uname -a, cat site.json | jq -r .hero.title\x1b[0m`,
          ]
        : [
            `\x1b[1;32mLinux booted in browser (unkernel · ${distroName} · ${shellName}).\x1b[0m`,
            `\x1b[38;5;246mQuick start: ff, tour, links, cv, projects, contact, apk add tree, uname -a, cat site.json | jq -r .hero.title\x1b[0m`,
          ];
    for (const line of lines) {
      this.options.term.write(`${line}\r\n`);
    }
  }

  private startFallback(reason?: string, showNotice = false) {
    if (this.disposed) return;
    this.cleanupUnkernel();
    if (showNotice) {
      this.clearStatusLine();
      const suffix = reason ? ` (${reason})` : "";
      this.options.term.write(
        `\x1b[38;5;246m[unkernel] unavailable${suffix} — switched to JS fallback shell.\x1b[0m\r\n\r\n`,
      );
    }
    this.fallbackVfs = new VirtualFileSystem(this.lang, this.options.content);
    this.fallbackShell = new Shell(this.options.term, this.fallbackVfs);
    this.setMode("fallback", { reason });
  }

  public async start(): Promise<void> {
    if (this.started || this.disposed) return;
    this.started = true;

    const override = getShellOverride(this.options.search);
    if (!supportsUnkernel({ search: this.options.search })) {
      const reason = override === "fallback" ? "forced via ?shell=fallback" : "WebAssembly JSPI unavailable";
      this.startFallback(reason, false);
      return;
    }

    this.setMode("booting", { stage: "init", progress: 6, label: "booting Linux..." });
    this.writeStatusLine("booting Linux...");

    const abortController = new AbortController();
    this.bootAbort = abortController;
    const timeoutMs = this.options.bootTimeoutMs ?? DEFAULT_BOOT_TIMEOUT_MS;
    const bootTimer = setTimeout(() => abortController.abort(), timeoutMs);

    try {
      const [unkernel, resolvedDistro] = await Promise.all([
        import("unkernel"),
        resolveDistro({
          manifestUrl: this.options.distroManifestUrl,
          fetcher: this.options.fetcher,
        }),
      ]);

      if (this.disposed) return;

      this.fsBridge = new PortfolioFsBridge(
        this.lang,
        this.options.content,
        new unkernel.MemoryFs(),
      );

      const hostCommandDeps: HostCommandDeps = {
        getVfs: () => this.fsBridge!.vfs,
        getLang: () => this.lang,
        openUrl: this.options.openUrl,
        writeClipboard: this.options.writeClipboard,
        getRuntimeInfo: () => this.runtimeInfo,
      };
      const commands = createHostCommands(hostCommandDeps);

      const vm = await this.bootKernelWithRetries(
        unkernel.createKernel,
        resolvedDistro,
        commands,
        abortController.signal,
      );

      if (this.disposed) {
        void vm.stop().catch(() => {});
        return;
      }

      this.vm = vm;
      this.setMode("booting", { stage: "mount", progress: 86, label: "mounting portfolio..." });
      this.writeStatusLine("mounting portfolio...");

      let probe: GuestProbe = {
        homeDir: resolvedDistro.url ? "/home/user" : "/root",
        zshPath: resolvedDistro.shell === "/bin/zsh" ? "/bin/zsh" : "",
        hasEza: false,
        existingZshrc: "",
      };

      try {
        const probeResult = await vm.exec("sh", ["-c", GUEST_PROBE_SCRIPT], {
          timeout: 10_000,
          signal: abortController.signal,
        });
        if (probeResult.stdout) {
          probe = parseGuestProbe(probeResult.stdout);
        }
      } catch {
        // Proceed with defaults if probe fails on minimal image
      }

      if (this.disposed) return;

      this.fsBridge.seedShellConfig({ zshrc: probe.existingZshrc });

      let mountPath = probe.homeDir;
      try {
        await vm.mount(mountPath, this.fsBridge.memoryFs, { timeout: 10_000 });
      } catch {
        mountPath = "/home/user/portfolio";
        await vm.mount(mountPath, this.fsBridge.memoryFs, { timeout: 10_000 });
      }

      if (this.disposed) return;

      const shellPath = probe.zshPath || (resolvedDistro.shell === "/bin/zsh" ? "" : resolvedDistro.shell || "/bin/sh");
      const effectiveDistroName = vm.distro ? resolvedDistro.name : "busybox";
      this.runtimeInfo = {
        distroName: effectiveDistroName,
        shellPath: shellPath || "/bin/sh",
        hasEza: probe.hasEza,
        mountPath,
      };

      // Only register host fallback `eza` if the guest does not ship a real `eza` binary.
      if (!probe.hasEza) {
        try {
          await vm.addCommand("eza", createFallbackEzaHostCommand(hostCommandDeps), {
            timeout: 5_000,
          });
        } catch {
          // Non-fatal if guest does not support dynamic addCommand
        }
      }

      if (this.disposed) return;

      this.clearStatusLine();
      this.setMode("booting", { stage: "shell", progress: 94, label: "starting zsh..." });
      this.writeLinuxWelcome(this.runtimeInfo.distroName, this.runtimeInfo.shellPath);

      await this.spawnShellPty(vm, probe.zshPath || undefined, mountPath);

      if (this.disposed) return;

      this.setMode("linux", {
        stage: "ready",
        progress: 100,
        distroName: this.runtimeInfo.distroName,
        shellPath: this.runtimeInfo.shellPath,
        transport: vm.transport,
      });
    } catch (error) {
      if (this.disposed) return;
      const reason = abortController.signal.aborted
        ? "boot timed out"
        : shortErrorReason(error);
      this.startFallback(reason, true);
    } finally {
      clearTimeout(bootTimer);
      this.bootAbort = null;
    }
  }

  private async bootKernelWithRetries(
    createKernel: typeof import("unkernel").createKernel,
    resolvedDistro: ResolvedDistro,
    commands: ReturnType<typeof createHostCommands>,
    signal: AbortSignal,
  ): Promise<KernelHandle> {
    const canUseWorker =
      (this.options.preferWorker ?? true) && typeof Worker === "function";

    const apkMirrorBase =
      typeof window !== "undefined" &&
      window.location?.origin &&
      /^https?:\/\//.test(window.location.origin)
        ? `${window.location.origin}/apk-mirror`
        : undefined;

    const net = apkMirrorBase
      ? {
          kind: "net" as const,
          optional: true,
          backend: {
            kind: "wisp" as const,
            servers: [] as string[],
            routes: {
              "dl-cdn.alpinelinux.org": apkMirrorBase,
            },
          },
        }
      : undefined;

    const tryBoot = async (worker: boolean, distroUrl: string | undefined) => {
      return createKernel({
        worker,
        cpus: 1,
        distro: distroUrl,
        net,
        commands,
        consoleSize: { cols: this.lastCols, rows: this.lastRows },
        signal,
        log: () => {},
        onProgress: (progress) => {
          const label = formatProgressLabel(progress);
          this.writeStatusLine(label);
          this.setMode("booting", {
            stage: progress.stage,
            progress: formatProgressPercent(progress),
            label,
          });
        },
      });
    };

    try {
      return await tryBoot(canUseWorker, resolvedDistro.url);
    } catch (firstError) {
      if (this.disposed || signal.aborted || isSupportFailure(firstError)) {
        throw firstError;
      }

      // Retry inline if worker startup failed
      if (canUseWorker) {
        try {
          this.writeStatusLine("retrying inline kernel...");
          return await tryBoot(false, resolvedDistro.url);
        } catch (inlineError) {
          if (this.disposed || signal.aborted || isSupportFailure(inlineError)) {
            throw inlineError;
          }
          // If a distro image failed to load, fall back to built-in BusyBox base
          if (resolvedDistro.url) {
            this.writeStatusLine("retrying built-in Linux base...");
            return await tryBoot(false, undefined);
          }
          throw inlineError;
        }
      }

      // If already inline and distro failed, retry built-in BusyBox base
      if (resolvedDistro.url) {
        this.writeStatusLine("retrying built-in Linux base...");
        return await tryBoot(false, undefined);
      }
      throw firstError;
    }
  }

  private async spawnShellPty(
    vm: KernelHandle,
    zshPath: string | undefined,
    cwd: string,
  ): Promise<void> {
    const env: Record<string, string> = {
      TERM: "xterm-256color",
      LANG: "C.UTF-8",
      PORTFOLIO_LANG: this.lang,
    };

    // Always spawn using the latest measured terminal dimensions (after font/layout updates)
    const spawnCols = Math.max(20, this.options.term.cols || this.lastCols);
    const spawnRows = Math.max(8, this.options.term.rows || this.lastRows);
    this.lastCols = spawnCols;
    this.lastRows = spawnRows;

    const pty = zshPath
      ? await vm.spawn(zshPath, ["-l"], {
          cols: spawnCols,
          rows: spawnRows,
          cwd,
          env,
          timeout: 15_000,
        })
      : await vm.spawn(undefined, undefined, {
          cols: spawnCols,
          rows: spawnRows,
          cwd,
          env,
          timeout: 15_000,
        });

    if (this.disposed) {
      void pty.close().catch(() => {});
      return;
    }

    this.pty = pty;

    // Sync if terminal dimensions changed while vm.spawn() was awaiting
    const latestCols = Math.max(20, this.options.term.cols || this.lastCols);
    const latestRows = Math.max(8, this.options.term.rows || this.lastRows);
    if (latestCols !== spawnCols || latestRows !== spawnRows) {
      this.lastCols = latestCols;
      this.lastRows = latestRows;
      try {
        pty.resize(latestCols, latestRows);
      } catch {
        // Ignore resize race during startup
      }
      try {
        this.vm?.resize(latestCols, latestRows);
      } catch {
        // Ignore resize race during startup
      }
    }

    this.dataDisposable?.dispose();
    this.dataDisposable = this.options.term.onData((data) => {
      if (this.disposed || !this.pty || this._mode === "booting") return;
      void this.pty.write(data).catch(() => {});
    });

    const reader = pty.output.getReader();
    this.ptyReader = reader;
    let firstOutputSettled = false;
    let resolveFirstOutput: () => void = () => {};
    const firstOutputReady = new Promise<void>((resolve) => {
      resolveFirstOutput = resolve;
    });
    const finishFirstOutput = () => {
      if (firstOutputSettled) return;
      firstOutputSettled = true;
      clearTimeout(firstOutputTimer);
      resolveFirstOutput();
    };
    const firstOutputTimer = setTimeout(finishFirstOutput, 5000);
    const promptDecoder = new TextDecoder();
    let bootTranscript = "";

    void (async () => {
      try {
        while (!this.disposed) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.length > 0 && !this.disposed) {
            this.options.term.write(value);
            if (!firstOutputSettled) {
              bootTranscript += promptDecoder.decode(value, { stream: true });
              if (
                bootTranscript.includes("❯") ||
                bootTranscript.includes("╭─") ||
                /[$#>] \s*$/.test(bootTranscript)
              ) {
                finishFirstOutput();
              }
            }
          }
        }
      } catch {
        // Ignore stream cancellation / disposal errors
      } finally {
        finishFirstOutput();
        try {
          reader.releaseLock();
        } catch {
          // Already released
        }
        if (this.ptyReader === reader) this.ptyReader = null;
      }
    })();

    await firstOutputReady;

    void pty.ended
      .then((end) => {
        if (this.disposed || this.pty !== pty || !this.vm) return;
        if (end.type === "exit" || end.type === "signal") {
          this.options.term.write("\r\n\x1b[38;5;246m[session exited — restarting shell...]\x1b[0m\r\n");
          void this.spawnShellPty(this.vm, zshPath, cwd).catch(() => {
            if (!this.disposed) this.startFallback("shell exited", true);
          });
        }
      })
      .catch(() => {});
  }

  public runCommand(command: string, options: RunCommandOptions = {}): boolean {
    if (this.disposed) return false;
    const focus = options.focus ?? true;

    if (this._mode === "fallback" && this.fallbackShell) {
      return this.fallbackShell.submitCommand(command, focus);
    }

    if (this._mode === "linux" && this.pty) {
      const cleaned = command.trim();
      void this.pty.write(`${cleaned}\r`).catch(() => {});
      if (focus) this.options.term.focus();
      return true;
    }

    return false;
  }

  public setLang(lang: Language): void {
    if (this.lang === lang) return;
    this.lang = lang;

    if (this.fallbackVfs && this.fallbackShell) {
      this.fallbackVfs.setLang(lang);
      this.fallbackShell.updateVfs(this.fallbackVfs);
    }

    if (this.fsBridge) {
      this.fsBridge.setLang(lang);
    }
  }

  public resize(cols: number, rows: number): void {
    if (cols <= 0 || rows <= 0) return;
    this.lastCols = cols;
    this.lastRows = rows;
    if (this.pty) {
      try {
        this.pty.resize(cols, rows);
      } catch {
        // Ignore resize race during shutdown
      }
    }
    if (this.vm) {
      try {
        this.vm.resize(cols, rows);
      } catch {
        // Ignore resize race during shutdown
      }
    }
  }

  private cleanupUnkernel() {
    this.dataDisposable?.dispose();
    this.dataDisposable = null;

    if (this.ptyReader) {
      const reader = this.ptyReader;
      this.ptyReader = null;
      void reader.cancel().catch(() => {});
    }

    if (this.pty) {
      const activePty = this.pty;
      this.pty = null;
      void activePty.close().catch(() => {});
    }

    if (this.vm) {
      const activeVm = this.vm;
      this.vm = null;
      void activeVm.stop().catch(() => {});
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.bootAbort?.abort();
    this.bootAbort = null;
    this.cleanupUnkernel();
    this.fallbackShell?.dispose();
    this.fallbackShell = null;
    this.fallbackVfs = null;
    this.fsBridge = null;
  }
}

export function createTerminalSession(options: TerminalSessionOptions): ITerminalSession {
  return new TerminalSession(options);
}
