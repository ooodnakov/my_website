import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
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

export const XTermTerminal = forwardRef<XTermTerminalHandle, XTermTerminalProps>(
  function XTermTerminal({ lang, onRuntimeChange }, ref) {
    const terminalRef = useRef<HTMLDivElement>(null);
    const sessionRef = useRef<ITerminalSession | null>(null);
    const termInstanceRef = useRef<Terminal | null>(null);
    const onRuntimeChangeRef = useRef(onRuntimeChange);
    onRuntimeChangeRef.current = onRuntimeChange;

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

      termInstanceRef.current = term;

      const session = createTerminalSession({
        term,
        lang,
        content: homeContent,
        onModeChange: (mode, detail) => {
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

    const runMobileCommand = (command: string) =>
      sessionRef.current?.runCommand(command, { focus: false });
    const focusTerminal = () => {
      termInstanceRef.current?.focus();
      terminalRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };

    return (
      <div className="terminal-workspace bg-[#282828]">
        <div
          className="terminal-surface"
          onClick={focusTerminal}
          role="application"
          aria-label={lang === "ru" ? "Интерактивный терминал" : "Interactive terminal"}
        >
          <div ref={terminalRef} className="h-full w-full" />
        </div>
        <div
          className="terminal-mobile-bar"
          aria-label={
            lang === "ru" ? "Быстрые команды терминала" : "Terminal quick commands"
          }
        >
          {["a", "ls", "eza", "links", "clear"].map((command) => (
            <button key={command} type="button" onClick={() => runMobileCommand(command)}>
              {command}
            </button>
          ))}
          <button
            type="button"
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
