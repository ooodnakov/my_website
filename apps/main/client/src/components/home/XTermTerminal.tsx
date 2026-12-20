import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import "@xterm/xterm/css/xterm.css";

import {
  createTerminalSession,
  openSafeTerminalLink,
  terminalTheme,
  type ITerminalSession,
  type TerminalRuntimeDetail,
  type TerminalRuntimeMode,
} from "@mysite/terminal-engine";
import { homeContent, type Language } from "@/data/home";

interface XTermTerminalProps {
  lang: Language;
  onRuntimeChange?: (mode: TerminalRuntimeMode, detail?: TerminalRuntimeDetail) => void;
}

export interface XTermTerminalHandle {
  runCommand: (command: string) => boolean;
}

const TERMINAL_FONT_FAMILY =
  '"Meslo Nerd Font Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

interface XtermCellMetrics {
  width: number;
  height: number;
}

function getXtermCellMetrics(term: Terminal): XtermCellMetrics | null {
  const core = (
    term as unknown as {
      _core?: { _renderService?: { dimensions?: { css?: { cell?: XtermCellMetrics } } } };
    }
  )._core;
  const cell = core?._renderService?.dimensions?.css?.cell;
  if (!cell || cell.width <= 0 || cell.height <= 0) return null;
  return cell;
}

function fitTerminalWithoutScrollbar(
  term: Terminal,
  fitAddon: FitAddon,
  container: HTMLDivElement,
): void {
  const cell = getXtermCellMetrics(term);
  if (!cell || !term.element) {
    fitAddon.fit();
    return;
  }

  const parentStyle = window.getComputedStyle(container);
  const innerWidth = Math.max(0, parseFloat(parentStyle.width) || container.clientWidth);
  const innerHeight = Math.max(0, parseFloat(parentStyle.height) || container.clientHeight);
  const elemStyle = window.getComputedStyle(term.element);
  const availWidth =
    innerWidth -
    (parseFloat(elemStyle.paddingLeft) || 0) -
    (parseFloat(elemStyle.paddingRight) || 0);
  const availHeight =
    innerHeight -
    (parseFloat(elemStyle.paddingTop) || 0) -
    (parseFloat(elemStyle.paddingBottom) || 0);

  const cols = Math.max(2, Math.floor(availWidth / cell.width));
  const rows = Math.max(1, Math.floor(availHeight / cell.height));

  if (Number.isFinite(cols) && Number.isFinite(rows) && (term.cols !== cols || term.rows !== rows)) {
    const core = (term as unknown as { _core?: { _renderService?: { clear?: () => void } } })._core;
    core?._renderService?.clear?.();
    term.resize(cols, rows);
  }
}

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

interface BootStepDef {
  id: "kernel" | "rootfs" | "shell";
  en: string;
  ru: string;
}

const BOOT_STEPS: readonly BootStepDef[] = [
  { id: "kernel", en: "Boot Linux 7.x WASM kernel", ru: "Запуск WASM-ядра Linux 7.x" },
  { id: "rootfs", en: "Mount Alpine 3.24 EROFS & portfolio", ru: "Монтирование Alpine 3.24 и портфолио" },
  { id: "shell", en: "Start interactive zsh session", ru: "Запуск интерактивного zsh" },
];

function getBootStepIndex(stage?: string): number {
  switch (stage) {
    case "mount":
      return 1;
    case "shell":
      return 2;
    case "ready":
      return 3;
    default:
      return 0;
  }
}

function localizeBootStage(lang: Language, detail?: TerminalRuntimeDetail): string {
  const stage = detail?.stage;
  const rawLabel = detail?.label ?? "";
  if (lang === "ru") {
    if (stage === "download") {
      const pctMatch = /\((\d+%)\)/.exec(rawLabel);
      return pctMatch ? `загрузка ядра (${pctMatch[1]})...` : "загрузка ядра...";
    }
    if (stage === "worker") return "запуск воркера...";
    if (stage === "compile") return "компиляция WASM-ядра...";
    if (stage === "compiled" || stage === "memory" || stage === "instantiate") return "инициализация памяти ядра...";
    if (stage === "start") return "запуск Linux...";
    if (stage === "mount") return "монтирование файловой системы...";
    if (stage === "shell") return "запуск zsh и промпта...";
    return "инициализация Linux...";
  }
  return rawLabel || "booting Linux...";
}

export const XTermTerminal = forwardRef<XTermTerminalHandle, XTermTerminalProps>(
  function XTermTerminal({ lang, onRuntimeChange }, ref) {
    const terminalRef = useRef<HTMLDivElement>(null);
    const sessionRef = useRef<ITerminalSession | null>(null);
    const termInstanceRef = useRef<Terminal | null>(null);
    const onRuntimeChangeRef = useRef(onRuntimeChange);
    onRuntimeChangeRef.current = onRuntimeChange;

    const [runtimeMode, setRuntimeMode] = useState<TerminalRuntimeMode>("booting");
    const [bootDetail, setBootDetail] = useState<TerminalRuntimeDetail>({
      stage: "init",
      progress: 6,
      label: "booting Linux...",
    });
    const [showOverlay, setShowOverlay] = useState(true);
    const [spinnerIdx, setSpinnerIdx] = useState(0);

    const isBooting = runtimeMode === "booting";

    useEffect(() => {
      if (!isBooting) {
        const hideTimer = window.setTimeout(() => setShowOverlay(false), 240);
        return () => window.clearTimeout(hideTimer);
      }
      setShowOverlay(true);
      const interval = window.setInterval(() => {
        setSpinnerIdx((i) => (i + 1) % SPINNER_FRAMES.length);
      }, 85);
      return () => window.clearInterval(interval);
    }, [isBooting]);

    useImperativeHandle(
      ref,
      () => ({
        runCommand: (command: string) => sessionRef.current?.runCommand(command) ?? false,
      }),
      [],
    );

    useEffect(() => {
      if (!terminalRef.current) return;

      const openSafeLink = (uri: string) => {
        openSafeTerminalLink(uri, window.location.href);
      };

      const fontSize = window.matchMedia("(max-width: 640px)").matches ? 12 : 14;
      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: "bar",
        cursorWidth: 2,
        fontFamily: TERMINAL_FONT_FAMILY,
        fontSize,
        lineHeight: 1,
        letterSpacing: 0,
        scrollback: 2000,
        smoothScrollDuration: 100,
        theme: terminalTheme,
        convertEol: false,
        disableStdin: true,
        linkHandler: {
          // Xterm otherwise discards relative and mailto OSC-8 links before activation.
          // Every URI still passes through the application's allowlist above.
          allowNonHttpProtocols: true,
          activate: (_event, uri) => openSafeLink(uri),
        },
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);

      const webLinksAddon = new WebLinksAddon((_event, uri) => openSafeLink(uri));
      term.loadAddon(webLinksAddon);

      const container = terminalRef.current;
      term.open(container);
      fitTerminalWithoutScrollbar(term, fitAddon, container);

      const copySelectionToClipboard = () => {
        const selection = term.getSelection();
        if (!selection) return;
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(selection).catch(() => {});
        }
      };

      const pasteFromClipboardApi = () => {
        if (term.options.disableStdin) return;
        if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
          void navigator.clipboard
            .readText()
            .then((text) => {
              if (text && !term.options.disableStdin) {
                term.paste(text);
              }
            })
            .catch(() => {});
        }
      };

      // Support standard terminal and OS clipboard shortcuts across EN/RU keyboard layouts.
      term.attachCustomKeyEventHandler((event) => {
        const isKeyC = event.code === "KeyC" || event.key.toLowerCase() === "c";
        const isKeyV = event.code === "KeyV" || event.key.toLowerCase() === "v";
        const isInsert = event.code === "Insert" || event.key === "Insert";

        // Copy: Ctrl+Shift+C or Ctrl+Insert always copy selection without sending SIGINT.
        if (
          event.ctrlKey &&
          !event.altKey &&
          !event.metaKey &&
          ((event.shiftKey && isKeyC) || (!event.shiftKey && isInsert))
        ) {
          if (event.type === "keydown") {
            event.preventDefault();
            if (term.hasSelection()) {
              copySelectionToClipboard();
              term.clearSelection();
            }
          }
          return false;
        }

        // Smart Copy: Ctrl+C copies when text is selected; sends ^C (SIGINT) otherwise.
        if (event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey && isKeyC) {
          if (term.hasSelection()) {
            if (event.type === "keydown") {
              event.preventDefault();
              copySelectionToClipboard();
              term.clearSelection();
            }
            return false;
          }
          return true;
        }

        // macOS Cmd+C: let browser native copy event run on xterm when text is selected.
        if (event.metaKey && !event.ctrlKey && !event.altKey && isKeyC) {
          return !term.hasSelection();
        }

        // Paste: Ctrl+V / Cmd+V — let the browser fire its native `paste` event into xterm's
        // built-in paste handler (avoids permission prompts and double-pasting).
        if (
          ((event.ctrlKey && !event.shiftKey && !event.metaKey) ||
            (event.metaKey && !event.ctrlKey)) &&
          !event.altKey &&
          isKeyV
        ) {
          if (term.options.disableStdin && event.type === "keydown") {
            event.preventDefault();
          }
          return false;
        }

        // Terminal Paste: Ctrl+Shift+V or Shift+Insert (browsers typically don't emit `paste`).
        if (
          event.shiftKey &&
          !event.altKey &&
          !event.metaKey &&
          ((event.ctrlKey && isKeyV) || (!event.ctrlKey && isInsert))
        ) {
          if (event.type === "keydown") {
            event.preventDefault();
            pasteFromClipboardApi();
          }
          return false;
        }

        return true;
      });

      const blockPasteWhileBooting = (event: ClipboardEvent) => {
        if (term.options.disableStdin) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      };
      container.addEventListener("paste", blockPasteWhileBooting, true);

      termInstanceRef.current = term;

      const session = createTerminalSession({
        term,
        lang,
        content: homeContent,
        onModeChange: (mode, detail) => {
          setRuntimeMode(mode);
          if (detail) {
            setBootDetail((prev) => ({
              ...prev,
              ...detail,
              progress: Math.max(prev.progress ?? 0, detail.progress ?? prev.progress ?? 0),
            }));
          }
          onRuntimeChangeRef.current?.(mode, detail);
        },
      });
      sessionRef.current = session;
      void session.start();

      let resizeFrame = 0;
      const handleResize = () => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => {
          if (terminalRef.current?.isConnected) {
            fitTerminalWithoutScrollbar(term, fitAddon, terminalRef.current);
            session.resize(term.cols, term.rows);
          }
        });
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
      window.addEventListener("resize", handleResize);
      window.visualViewport?.addEventListener("resize", handleResize);

      // Re-measure xterm's CharSizeService + DOM renderer _widthCache once
      // Meslo Nerd Font Mono WOFF2 finishes loading. clearTextureAtlas() alone
      // does not clear DomRenderer._widthCache or recompute defaultSpacing,
      // which otherwise leaves spaces wider than other glyphs and pushes RPROMPT
      // off-screen.
      let disposed = false;
      const remeasureWithLoadedFonts = () => {
        if (disposed || !terminalRef.current?.isConnected) return;
        term.options.fontFamily = `${TERMINAL_FONT_FAMILY}, sans-serif`;
        term.options.fontFamily = TERMINAL_FONT_FAMILY;
        term.clearTextureAtlas();
        fitTerminalWithoutScrollbar(term, fitAddon, terminalRef.current);
        session.resize(term.cols, term.rows);
        term.refresh(0, Math.max(0, term.rows - 1));
      };

      if (typeof document !== "undefined" && document.fonts) {
        void Promise.all([
          document.fonts.load(`400 ${fontSize}px "Meslo Nerd Font Mono"`),
          document.fonts.load(`700 ${fontSize}px "Meslo Nerd Font Mono"`),
          document.fonts.ready,
        ])
          .catch(() => {})
          .finally(() => {
            remeasureWithLoadedFonts();
          });
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(resizeFrame);
        resizeObserver.disconnect();
        container.removeEventListener("paste", blockPasteWhileBooting, true);
        window.removeEventListener("resize", handleResize);
        window.visualViewport?.removeEventListener("resize", handleResize);
        session.dispose();
        sessionRef.current = null;
        term.dispose();
        termInstanceRef.current = null;
      };
    }, []); // Run once on mount

    // Update language live without rebooting the guest VM
    useEffect(() => {
      sessionRef.current?.setLang(lang);
    }, [lang]);

    const runMobileCommand = (command: string) => {
      if (isBooting) return false;
      return sessionRef.current?.runCommand(command, { focus: false }) ?? false;
    };
    const focusTerminal = () => {
      if (isBooting) return;
      termInstanceRef.current?.focus();
      terminalRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };

    const bootStepIndex = getBootStepIndex(bootDetail.stage);
    const bootPercent = Math.min(100, Math.max(6, isBooting ? (bootDetail.progress ?? 12) : 100));
    const bootStatusText = localizeBootStage(lang, bootDetail);

    return (
      <div className="terminal-workspace bg-[#282828]">
        <div
          className="terminal-surface relative"
          onClick={focusTerminal}
          role="application"
          aria-busy={isBooting}
          aria-label={lang === "ru" ? "Интерактивный терминал" : "Interactive terminal"}
        >
          <div ref={terminalRef} className="h-full w-full" />
          {showOverlay ? (
            <div
              className={`terminal-boot-overlay${isBooting ? "" : " is-fading"}`}
              data-testid="terminal-boot-overlay"
              role="status"
              aria-live="polite"
              onClick={(event) => event.stopPropagation()}
              onMouseDown={(event) => event.preventDefault()}
            >
              <div className="terminal-boot-card">
                <div className="terminal-boot-head">
                  <span className="terminal-boot-spinner" aria-hidden="true">
                    {isBooting ? SPINNER_FRAMES[spinnerIdx] : "✓"}
                  </span>
                  <div className="min-w-0">
                    <div className="terminal-boot-title">
                      {lang === "ru" ? "Загрузка Linux в браузере" : "Booting Linux in browser"}
                    </div>
                    <div className="terminal-boot-meta">
                      unkernel · aarch64 · Alpine 3.24 + zsh
                    </div>
                  </div>
                </div>

                <div className="terminal-boot-track" aria-hidden="true">
                  <div
                    className="terminal-boot-fill"
                    style={{ width: `${bootPercent}%` }}
                  />
                </div>

                <ol className="terminal-boot-steps">
                  {BOOT_STEPS.map((step, index) => {
                    const state =
                      !isBooting || index < bootStepIndex
                        ? "done"
                        : index === bootStepIndex
                          ? "active"
                          : "pending";
                    return (
                      <li key={step.id} className={`terminal-boot-step is-${state}`}>
                        <span className="terminal-boot-step-icon" aria-hidden="true">
                          {state === "done"
                            ? "✓"
                            : state === "active"
                              ? SPINNER_FRAMES[spinnerIdx]
                              : "·"}
                        </span>
                        <span>{lang === "ru" ? step.ru : step.en}</span>
                      </li>
                    );
                  })}
                </ol>

                <div className="terminal-boot-foot">
                  <span className="truncate">{bootStatusText}</span>
                  <span className="tabular-nums text-[#fabd2f]">{bootPercent}%</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <div
          className="terminal-mobile-bar"
          aria-label={
            lang === "ru" ? "Быстрые команды терминала" : "Terminal quick commands"
          }
        >
          {["a", "ls", "eza", "links", "clear"].map((command) => (
            <button
              key={command}
              type="button"
              disabled={isBooting}
              onClick={() => runMobileCommand(command)}
            >
              {command}
            </button>
          ))}
          <button
            type="button"
            disabled={isBooting}
            className="terminal-keyboard-button"
            onClick={focusTerminal}
            aria-label={lang === "ru" ? "Открыть клавиатуру" : "Open keyboard"}
          >
            <span aria-hidden="true">⌨</span> {lang === "ru" ? "ввод" : "type"}
          </button>
        </div>
      </div>
    );
  },
);
