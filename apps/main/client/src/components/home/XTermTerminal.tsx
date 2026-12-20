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

      const term = new Terminal({
        cursorBlink: true,
        cursorStyle: "bar",
        cursorWidth: 2,
        fontFamily:
          '"Meslo Nerd Font Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: window.matchMedia("(max-width: 640px)").matches ? 12 : 14,
        lineHeight: 1.25,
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

      term.open(terminalRef.current);
      fitAddon.fit();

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
            fitAddon.fit();
            session.resize(term.cols, term.rows);
          }
        });
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(terminalRef.current);
      window.addEventListener("resize", handleResize);
      window.visualViewport?.addEventListener("resize", handleResize);

      // Re-measure cell widths once subsetted WOFF2 fonts finish loading so
      // tabular output (like eza) never drifts from fallback-font metrics.
      let disposed = false;
      if (typeof document !== "undefined" && document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          if (disposed || !terminalRef.current?.isConnected) return;
          term.clearTextureAtlas();
          fitAddon.fit();
          session.resize(term.cols, term.rows);
          term.refresh(0, Math.max(0, term.rows - 1));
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
