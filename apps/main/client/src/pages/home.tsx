import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TerminalRuntimeDetail, TerminalRuntimeMode } from "@mysite/terminal-engine";
import { useToast } from "@/hooks/use-toast";
import { Language, homeContent } from "@/data/home";
import { Header, Footer } from "@/components/home";
import { XTermTerminal, type XTermTerminalHandle } from "@/components/home/XTermTerminal";
import { applyHomeMetadata } from "@/lib/pageMetadata";

interface HomeProps {
  lang: Language;
}

export default function Home({ lang }: HomeProps) {
  const { toast } = useToast();
  const page = homeContent[lang];
  const nextLang = lang === "en" ? "ru" : "en";
  const quickLinks = page.sections.find((section) => section.type === "quickLinks")?.data as
    | { name: string; url: string; external?: boolean }[]
    | undefined;
  const shortcutLabel = lang === "ru" ? "ссылки" : "shortcuts";
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const [isFullscreen, setFullscreen] = useState(false);
  const [runtimeMode, setRuntimeMode] = useState<TerminalRuntimeMode>("booting");
  const [runtimeDetail, setRuntimeDetail] = useState<TerminalRuntimeDetail | undefined>(undefined);
  const terminalRef = useRef<XTermTerminalHandle>(null);

  const toggleFullscreen = useCallback(() => {
    setFullscreen((prev) => !prev);
  }, []);

  const fullscreenLabel = lang === "ru"
    ? isFullscreen ? "Выйти из полного экрана" : "Развернуть на весь экран"
    : isFullscreen ? "Exit fullscreen" : "Enter fullscreen";

  const handleRuntimeChange = useCallback(
    (mode: TerminalRuntimeMode, detail?: TerminalRuntimeDetail) => {
      setRuntimeMode(mode);
      setRuntimeDetail(detail);
    },
    [],
  );

  const runtimeBadge = useMemo(() => {
    if (runtimeMode === "linux") {
      const shellName = runtimeDetail?.shellPath?.split("/").pop() || "zsh";
      return {
        label: "linux · unkernel",
        status: shellName,
        dotClass: "bg-[#b8bb26] shadow-[0_0_8px_#b8bb26]",
      };
    }
    if (runtimeMode === "fallback") {
      return {
        label: "zsh · fallback",
        status: "fallback",
        dotClass: "bg-[#83a598] shadow-[0_0_8px_#83a598]",
      };
    }
    return {
      label: "booting...",
      status: "booting",
      dotClass: "bg-[#fabd2f] shadow-[0_0_8px_#fabd2f] animate-pulse",
    };
  }, [runtimeMode, runtimeDetail]);

  const paletteCopy = lang === "ru"
    ? { button: "[палитра]", title: "Командная палитра", hint: "Быстрые команды и ссылки", close: "Закрыть", busy: "Терминал занят. Пожалуйста, подождите." }
    : { button: "[palette]", title: "Command palette", hint: "Fast commands and links", close: "Close", busy: "Terminal is busy. Please wait." };
  const paletteCommands = useMemo(() => ["tour", "plugins", "links", "open cv.txt", "projects", "contact", "copy-contact", "github"], []);
  const guidedActions = useMemo(() => lang === "ru"
    ? [
        { label: "тур", command: "tour" },
        { label: "проекты", command: "projects" },
        { label: "CV", command: "open cv.txt" },
        { label: "контакт", command: "contact" },
      ]
    : [
        { label: "tour", command: "tour" },
        { label: "work", command: "projects" },
        { label: "CV", command: "open cv.txt" },
        { label: "contact", command: "contact" },
      ], [lang]);

  useEffect(() => {
    applyHomeMetadata(lang);
  }, [lang]);

  useEffect(() => {
    if (!isPaletteOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isPaletteOpen]);

  useEffect(() => {
    document.body.classList.toggle("terminal-fullscreen-open", isFullscreen);
    if (!isFullscreen) return;
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isPaletteOpen) {
        setFullscreen(false);
      }
    };
    window.addEventListener("keydown", exitOnEscape);
    return () => {
      window.removeEventListener("keydown", exitOnEscape);
    };
  }, [isFullscreen, isPaletteOpen]);

  useEffect(() => {
    return () => {
      document.body.classList.remove("terminal-fullscreen-open");
    };
  }, []);

  const runPaletteCommand = (command: string) => {
    if (terminalRef.current?.runCommand(command)) {
      setPaletteOpen(false);
    } else {
      toast({ duration: 2000, variant: "destructive", title: paletteCopy.busy });
    }
  };

  const copyPageLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({ duration: 2000, className: "bg-[#282828] border-[#928374] text-[#ebdbb2]", title: page.copySuccess });
    } catch {
      toast({ duration: 2000, variant: "destructive", title: page.copyError });
    }
  };

  return (
    <div
      className="min-h-screen bg-[#1d2021] px-2 py-4 sm:px-8 sm:py-8 font-mono text-sm selection:bg-[#fe8019] selection:text-[#282828] flex flex-col"
    >
      <Header lang={lang} nextLang={nextLang} copyPageLink={copyPageLink} />

      <main className="mx-auto w-full max-w-5xl flex-grow flex flex-col justify-center py-4 sm:py-8">

        {/* Terminal Window Decoration */}
        <div
          className={`terminal-window w-full overflow-hidden rounded-xl border border-[#504945] bg-[#282828] shadow-2xl${isFullscreen ? " is-fullscreen" : ""}`}
          data-terminal-mode={runtimeMode}
          data-terminal-fullscreen={isFullscreen ? "true" : "false"}
        >

          {/* Mac-like Window Header */}
          <div className="bg-[#3c3836]/95 px-3 py-2.5 sm:px-4 flex items-center justify-between border-b border-[#504945]">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[#cc241d]"></div>
              <div className="w-3 h-3 rounded-full bg-[#d79921]"></div>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={fullscreenLabel}
                aria-pressed={isFullscreen}
                title={fullscreenLabel}
                className="w-3 h-3 rounded-full bg-[#98971a] transition-colors hover:bg-[#b8bb26] focus:outline-none focus:ring-2 focus:ring-[#b8bb26] focus:ring-offset-1 focus:ring-offset-[#3c3836] cursor-pointer"
              />
            </div>
            <div
              className="flex items-center gap-2 text-[#d5c4a1] text-[11px] sm:text-xs font-semibold"
              data-testid="terminal-runtime-badge"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${runtimeBadge.dotClass}`} aria-hidden="true" />
              {runtimeBadge.label}
            </div>
            <div className="flex items-center justify-end gap-2 sm:w-28 text-[10px] text-[#928374]">
              <span className="hidden sm:inline">{runtimeBadge.status}</span>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={fullscreenLabel}
                aria-pressed={isFullscreen}
                title={fullscreenLabel}
                data-testid="terminal-fullscreen-toggle"
                className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#504945] bg-[#282828]/70 text-[#a89984] transition-colors hover:border-[#b8bb26] hover:text-[#ebdbb2] focus:outline-none focus:ring-1 focus:ring-[#b8bb26] cursor-pointer"
              >
                {isFullscreen ? (
                  <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Actual XTerm */}
          <XTermTerminal
            ref={terminalRef}
            lang={lang}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onRuntimeChange={handleRuntimeChange}
          />

          <div className="border-t border-[#504945] bg-[#282828] px-4 py-3 text-xs text-[#a89984]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[#fabd2f]">{lang === "ru" ? "гость" : "visitor"}</span>
              {guidedActions.map((action) => (
                <button
                  key={action.command}
                  type="button"
                  onClick={() => runPaletteCommand(action.command)}
                  className="min-h-8 rounded border border-[#504945] bg-[#1d2021] px-3 py-1.5 text-[#b8bb26] transition-colors hover:border-[#b8bb26] hover:text-[#ebdbb2] focus:outline-none focus:ring-2 focus:ring-[#b8bb26]"
                  aria-label={lang === "ru" ? `Запустить ${action.command} в терминале` : `Run ${action.command} in terminal`}
                >
                  [{action.label}]
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#504945] bg-[#1d2021] px-4 py-3 text-xs text-[#a89984]">
            <span className="mr-3 text-[#fabd2f]">{shortcutLabel}</span>
            <button
              type="button"
              aria-label="Open command palette"
              onClick={() => setPaletteOpen(true)}
              className="mr-3 text-[#b8bb26] transition-colors hover:text-[#ebdbb2] hover:underline"
            >
              {paletteCopy.button}
            </button>
            {quickLinks?.map((link) => (
              <a
                key={link.name}
                href={link.url}
                target={link.external ? "_blank" : undefined}
                rel={link.external ? "noreferrer" : undefined}
                className="mr-3 text-[#83a598] transition-colors hover:text-[#ebdbb2] hover:underline"
              >
                [{link.name}]
              </a>
            ))}
          </div>

          {isPaletteOpen ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={paletteCopy.title}
              className="border-t border-[#504945] bg-[#282828] p-4 text-xs text-[#ebdbb2]"
            >
              <div className="mb-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[#fabd2f]">{paletteCopy.title}</div>
                  <div className="text-[#928374]">{paletteCopy.hint}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setPaletteOpen(false)}
                  className="text-[#83a598] transition-colors hover:text-[#ebdbb2] hover:underline"
                >
                  [{paletteCopy.close}]
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {paletteCommands.map((command) => (
                  <button
                    key={command}
                    type="button"
                    onClick={() => runPaletteCommand(command)}
                    className="rounded border border-[#504945] bg-[#1d2021] px-3 py-2 text-left text-[#b8bb26] transition-colors hover:border-[#b8bb26] hover:text-[#ebdbb2] focus:outline-none focus:ring-2 focus:ring-[#b8bb26]"
                    aria-label={lang === "ru" ? `Запустить ${command} в терминале` : `Run ${command} in terminal`}
                  >
                    <code>{command}</code>
                  </button>
                ))}
                {quickLinks?.map((link) => (
                  <a
                    key={`palette-${link.name}`}
                    href={link.url}
                    target={link.external ? "_blank" : undefined}
                    rel={link.external ? "noreferrer" : undefined}
                    className="rounded border border-[#504945] bg-[#1d2021] px-3 py-2 text-[#83a598] hover:text-[#ebdbb2] hover:underline"
                  >
                    {link.name}: {link.url}
                  </a>
                ))}
              </div>
            </div>
          ) : null}

        </div>

      </main>

      <div className="mt-auto">
        <Footer />
      </div>
    </div>
  );
}
