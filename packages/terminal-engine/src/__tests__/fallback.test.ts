import { describe, expect, test } from "bun:test";
import { VirtualFileSystem } from "../fallback/vfs";
import { completeInput } from "../fallback/completion";
import { createCommandRegistry } from "../fallback/commands";
import { parseCommand } from "../fallback/parser";
import { isSafeTerminalLink } from "../links";
import { Shell } from "../fallback/shell";
import { WasmCommandProvider } from "../fallback/wasmCommands";
import type { ShellState } from "../fallback/types";
import { testPortfolioContent } from "./fixtures";

const state: ShellState = {
  history: [],
  user: "user",
  host: "main",
  branch: "main",
  shell: "zsh",
  theme: "powerlevel10k",
};

const stripTerminalControls = (value: string) =>
  value
    .replace(/\x1b\]8;;.*?(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");

describe("links", () => {
  const linkBase = "https://example.com/en";

  test("allows safe relative, http, https, and mailto URIs", () => {
    for (const uri of [
      "/cv/en",
      "../cv/ru",
      "./cv",
      "#contact",
      "//example.com/cv/en",
      "https://external.example/project",
      "http://external.example",
      "mailto:user@example.com",
    ]) {
      expect(isSafeTerminalLink(uri, linkBase)).toBe(true);
    }
  });

  test("rejects unsafe schemes, protocol-relative external hosts, and control chars", () => {
    for (const uri of [
      "",
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,test",
      "file:///etc/passwd",
      "ftp://example.com",
      "//external.example/cv",
      "\\\\external.example/cv",
      " https://example.com",
      "java\nscript:alert(1)",
      "https://[invalid",
    ]) {
      expect(isSafeTerminalLink(uri, linkBase)).toBe(false);
    }
  });
});

describe("fallback parser, VFS, completion, and commands", () => {
  test("parses quoted and mixed-case commands", () => {
    expect(parseCommand("open 'cv.txt'").args).toEqual(["cv.txt"]);
    expect(parseCommand("  PROJECTS  ").command).toBe("projects");
  });

  test("registers expected command aliases and WASM commands", () => {
    const registry = createCommandRegistry();
    expect(registry.get("tour")).toBeTruthy();
    expect(registry.get("resume")).toBe(registry.get("cv"));
    expect(registry.get("email")).toBe(registry.get("contact"));
    expect(registry.get("copy-email")).toBe(registry.get("copy-contact"));
    expect(registry.get("gh")).toBe(registry.get("github"));
    expect(registry.get("omz")).toBe(registry.get("plugins"));
    expect(registry.get("zsh")).toBe(registry.get("plugins"));
    expect(registry.get("ls")).not.toBe(registry.get("eza"));
    expect(registry.get("ll")).toBe(registry.get("eza"));

    const wasmProvider = new WasmCommandProvider();
    const shellRegistry = createCommandRegistry(wasmProvider.commands);
    expect(shellRegistry.get("wasm")).toBeTruthy();
    expect(shellRegistry.get("jq")).toBeTruthy();
  });

  test("VFS builds localized portfolio tree and supports mutations + language switch", () => {
    const vfs = new VirtualFileSystem("en", testPortfolioContent);
    expect(vfs.readFile("/README.md").includes("────")).toBe(false);
    expect(vfs.resolvePath("/contact/gh.txt")).toBeTruthy();
    expect(vfs.findUrl("gh.txt")).toBe("https://github.com/ooodnakov");
    expect(vfs.readFile("/site.json")).toContain("hero");
    expect(vfs.readFile("/projects/lemma.txt")).toContain("Role:");
    expect(vfs.readFile("/projects/lemma.txt")).toContain("Impact:");
    expect(vfs.readFile("/projects/lemma.txt")).toContain("Artifact:");

    expect(vfs.makeDirectory("/tmp/nested", { parents: true })).toBe("");
    expect(vfs.makeDirectory("/tmp/nested")).toBe(
      "mkdir: cannot create directory /tmp/nested: File exists",
    );
    expect(vfs.writeFile("/tmp/nested/copy.json", vfs.readFile("/site.json"))).toBe("");
    expect(vfs.writeFile("/tmp/nested/.", "bad")).toBe("write: /tmp/nested/.: invalid path");
    expect(vfs.resolvePath("/tmp/nested/copy.json")).toBeTruthy();
    expect(vfs.remove("/tmp/nested/copy.json")).toBe("");
    expect(vfs.remove("/tmp/nested")).toBe("rm: cannot remove /tmp/nested: Is a directory");
    expect(vfs.remove("/tmp", { recursive: true })).toBe("");

    vfs.changeDirectory("/projects");
    vfs.setLang("ru");
    expect(vfs.getPwd()).toBe("/projects");
    expect(vfs.readFile("/README.md")).toContain("Аналитика");
  });

  test("tab completion resolves commands and virtual paths", () => {
    const registry = createCommandRegistry();
    const wasmProvider = new WasmCommandProvider();
    const shellRegistry = createCommandRegistry(wasmProvider.commands);
    const vfs = new VirtualFileSystem("en", testPortfolioContent);

    expect(completeInput("to", registry, vfs).replacement).toBe("tour");
    expect(completeInput("wa", shellRegistry, vfs).replacement).toBe("wasm");
    expect(completeInput("open /cont", registry, vfs).replacement).toBe("open /contact/");
  });

  test("portfolio commands return expected output and OSC-8 links", async () => {
    const registry = createCommandRegistry();
    const vfs = new VirtualFileSystem("en", testPortfolioContent);

    const tour = await registry.get("tour")!.execute({ raw: "tour", args: [], vfs, state, registry, lang: "en" });
    expect(tour.lines?.some((line) => line.includes("links"))).toBe(true);

    const contact = await registry.get("contact")!.execute({ raw: "contact", args: [], vfs, state, registry, lang: "en" });
    expect(contact.lines?.some((line) => line.includes("github.com/ooodnakov"))).toBe(true);

    const copied = await registry.get("copy-contact")!.execute({ raw: "copy-contact", args: [], vfs, state, registry, lang: "en" });
    expect(copied.lines?.some((line) => line.includes("ooodnakov@yandex.ru"))).toBe(true);

    const github = await registry.get("github")!.execute({ raw: "github", args: [], vfs, state, registry, lang: "en" });
    expect(github.openUrl).toBe("https://github.com/ooodnakov");

    const classicListing = await registry.get("ls")!.execute({ raw: "ls /projects", args: ["/projects"], vfs, state, registry, lang: "en" });
    const modernListing = await registry.get("eza")!.execute({ raw: "eza -la /projects", args: ["-la", "/projects"], vfs, state, registry, lang: "en" });
    expect(classicListing.lines?.some((line) => line.includes("\x1b]8;;https://"))).toBe(true);
    expect(modernListing.lines?.some((line) => line.includes("Permissions"))).toBe(true);
    expect(modernListing.lines?.some((line) => line.includes("") || line.includes(""))).toBe(true);
  });

  test("a command matches full eza preset and validates options", () => {
    const registry = createCommandRegistry();
    const listingVfs = new VirtualFileSystem("en", testPortfolioContent);
    const fixtureDir = listingVfs.resolvePath("/")!;
    fixtureDir.children![".hidden"] = { type: "file", name: ".hidden", content: "secret", parent: fixtureDir };
    fixtureDir.children!["-draft"] = { type: "file", name: "-draft", content: "draft", parent: fixtureDir };
    fixtureDir.children!["same.txt"] = { type: "file", name: "same.txt", content: "same", parent: fixtureDir, owner: "alex", group: "alex", gitStatus: "modified" };
    fixtureDir.children!["different.txt"] = { type: "file", name: "different.txt", content: "different", parent: fixtureDir, owner: "alex", group: "writers", gitStatus: "added", url: "https://example.com/file" };
    fixtureDir.children!["with space.txt"] = { type: "file", name: "with space.txt", content: "space", parent: fixtureDir };
    fixtureDir.children!["large.bin"] = { type: "file", name: "large.bin", size: 2 * 1024 * 1024, mtime: "17 Jun 2020", parent: fixtureDir };
    listingVfs.makeDirectory("/empty");

    const runListing = (line: string) => {
      const parsed = parseCommand(line);
      return registry.get(parsed.command)!.execute({
        raw: line,
        args: parsed.args,
        vfs: listingVfs,
        state,
        registry,
        lang: "en",
      }) as { lines?: string[]; exitCode?: number };
    };

    const defaultListing = runListing("a");
    const expandedListing = runListing(
      "eza -lah --git --color-scale all -g --smart-group --icons always --hyperlink auto",
    );
    expect(defaultListing.lines).toEqual(expandedListing.lines);
    expect(
      defaultListing.lines?.filter((line) => stripTerminalControls(line).includes(".hidden")).length,
    ).toBe(1);
    expect(runListing("a -- -draft /projects").lines).toContain("-draft:");
    expect(runListing("a --icons=invalid").exitCode).toBe(2);
    expect(runListing("a --hyperlink=invalid").exitCode).toBe(2);
    expect(runListing("a --color-scale=invalid").exitCode).toBe(2);
    expect(runListing("a --icons auto --hyperlink automatic --color-scale size,age /projects").exitCode).toBeUndefined();
  });

  test("Shell handles reverse-i-search, history persistence, and dispose", () => {
    const terminalWrites: string[] = [];
    let terminalFocuses = 0;
    let disposed = false;
    const fakeTerminal = {
      write: (value: string) => terminalWrites.push(value),
      writeln: (value: string) => terminalWrites.push(`${value}\n`),
      clear: () => terminalWrites.push("<clear>"),
      onKey: () => ({ dispose: () => { disposed = true; } }),
      focus: () => { terminalFocuses += 1; },
    };

    const shell = new Shell(fakeTerminal as never, new VirtualFileSystem("en", testPortfolioContent));
    (shell as any).state.history = ["about", "projects", "contact"];
    (shell as any).currentInput = "draft";
    (shell as any).startReverseSearch();
    (shell as any).handleReverseSearchKey("p", { key: "p", altKey: false, ctrlKey: false, metaKey: false } as KeyboardEvent);
    expect((shell as any).currentInput).toBe("projects");
    (shell as any).handleReverseSearchKey("", { key: "Escape", altKey: false, ctrlKey: false, metaKey: false } as KeyboardEvent);
    expect((shell as any).currentInput).toBe("draft");

    expect(shell.submitCommand("", false)).toBe(true);
    expect(terminalFocuses).toBe(0);
    expect(shell.submitCommand("plugins")).toBe(true);
    expect(terminalFocuses).toBe(1);

    shell.dispose();
    expect(disposed).toBe(true);
    expect(shell.submitCommand("about")).toBe(false);
  });

  test("WasmCommandProvider executes cp/mv edge cases and jq-wasm", async () => {
    const registry = createCommandRegistry();
    const wasmProvider = new WasmCommandProvider();
    const vfs = new VirtualFileSystem("en", testPortfolioContent);

    const cpSelf = await wasmProvider.execute({
      raw: "cp /site.json /site.json",
      parsed: parseCommand("cp /site.json /site.json"),
      vfs,
      state,
      registry,
    });
    expect(cpSelf.exitCode).toBe(1);
    expect(cpSelf.lines?.some((line) => line.includes("same file"))).toBe(true);

    const jqResult = await wasmProvider.execute({
      raw: "jq -r .hero.title /site.json",
      parsed: parseCommand("jq -r .hero.title /site.json"),
      vfs: new VirtualFileSystem("en", testPortfolioContent),
      state,
      registry,
    });
    expect(jqResult.exitCode).toBe(0);
    expect(jqResult.lines?.[0]).toContain("bat index.txt");
  });
});
