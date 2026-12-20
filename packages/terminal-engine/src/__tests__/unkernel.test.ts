import { describe, expect, test } from "bun:test";
import { MemoryFs, type HostCommandContext } from "unkernel";
import { getShellOverride, hasWebAssemblyJspi, supportsUnkernel } from "../unkernel/detect";
import { resolveDistro } from "../unkernel/distro";
import { PortfolioFsBridge } from "../unkernel/fsBridge";
import { createFallbackEzaHostCommand, createHostCommands } from "../unkernel/hostCommands";
import { createTerminalSession } from "../unkernel/session";
import { isSafeTerminalLink } from "../links";
import { testPortfolioContent } from "./fixtures";

function makeFakeHostCtx(
  name: string,
  args: string[] = [],
  cwd = "/home/user",
): { ctx: HostCommandContext; stderrChunks: string[] } {
  const stderrChunks: string[] = [];
  const stdoutChunks: string[] = [];
  const ctx: HostCommandContext = {
    name,
    args,
    env: { HOME: "/home/user", USER: "user" },
    cwd,
    pid: 42,
    uid: 1000,
    gid: 1000,
    isTTY: { stdin: true, stdout: true, stderr: true },
    cols: 100,
    rows: 30,
    stdin: new ReadableStream({ start(c) { c.close(); } }),
    stdout: new WritableStream({
      write(chunk) {
        stdoutChunks.push(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk));
      },
    }),
    stderr: new WritableStream({
      write(chunk) {
        stderrChunks.push(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk));
      },
    }),
    signal: new AbortController().signal,
  };
  return { ctx, stderrChunks };
}

describe("supportsUnkernel & URL overrides", () => {
  test("detects JSPI capability from WebAssembly object", () => {
    expect(hasWebAssemblyJspi({ Suspending: function Suspending() {} })).toBe(true);
    expect(hasWebAssemblyJspi({})).toBe(false);
    expect(hasWebAssemblyJspi(null)).toBe(false);
  });

  test("honors ?shell=fallback and ?shell=linux overrides", () => {
    const withJspi = { Suspending: function Suspending() {} };
    const withoutJspi = {};

    expect(getShellOverride("?shell=fallback")).toBe("fallback");
    expect(getShellOverride("?foo=1&shell=linux")).toBe("linux");
    expect(getShellOverride("?foo=1")).toBeNull();

    expect(supportsUnkernel({ search: "?shell=fallback", webAssembly: withJspi })).toBe(false);
    expect(supportsUnkernel({ search: "?shell=linux", webAssembly: withoutJspi })).toBe(true);
    expect(supportsUnkernel({ search: "", webAssembly: withJspi })).toBe(true);
    expect(supportsUnkernel({ search: "", webAssembly: withoutJspi })).toBe(false);
  });
});

describe("resolveDistro manifest resolution", () => {
  test("resolves primary image when HEAD succeeds with non-HTML content-type", async () => {
    const calls: string[] = [];
    const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url === "/linux/distro.json") {
        return new Response(
          JSON.stringify({
            url: "/linux/portfolio-alpine.erofs",
            fallbackUrl: "/linux/alpine.erofs",
            name: "portfolio-alpine",
            shell: "/bin/zsh",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === "/linux/portfolio-alpine.erofs") {
        return new Response(null, {
          status: 200,
          headers: { "content-type": "application/octet-stream", "content-length": "8388608" },
        });
      }
      return new Response(null, { status: 404 });
    };

    const resolved = await resolveDistro({ fetcher });
    expect(resolved.source).toBe("primary");
    expect(resolved.url).toBe("/linux/portfolio-alpine.erofs");
    expect(resolved.name).toBe("portfolio-alpine");
    expect(resolved.shell).toBe("/bin/zsh");
    expect(calls).toEqual(["GET /linux/distro.json", "HEAD /linux/portfolio-alpine.erofs"]);
  });

  test("falls back to fallbackUrl when primary is missing or SPA HTML", async () => {
    const fetcher = async (input: string | URL | Request) => {
      const url = String(input);
      if (url === "/linux/distro.json") {
        return new Response(
          JSON.stringify({
            url: "/linux/portfolio-alpine.erofs",
            fallbackUrl: "/linux/alpine.erofs",
            name: "portfolio-alpine",
            shell: "/bin/zsh",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === "/linux/portfolio-alpine.erofs") {
        // Simulate SPA fallback returning index.html with 200!
        return new Response(null, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      if (url === "/linux/alpine.erofs") {
        return new Response(null, {
          status: 200,
          headers: { "content-type": "application/octet-stream", "content-length": "4194304" },
        });
      }
      return new Response(null, { status: 404 });
    };

    const resolved = await resolveDistro({ fetcher });
    expect(resolved.source).toBe("fallback");
    expect(resolved.url).toBe("/linux/alpine.erofs");
    expect(resolved.name).toBe("alpine");
  });

  test("falls back to built-in busybox base when manifest or both images are absent", async () => {
    const fetcher = async () => new Response("Not found", { status: 404 });
    const resolved = await resolveDistro({ fetcher });
    expect(resolved.source).toBe("builtin");
    expect(resolved.url).toBeUndefined();
    expect(resolved.name).toBe("busybox");
  });
});

describe("PortfolioFsBridge live MemoryFs sync", () => {
  test("populates all portfolio files and live-updates EN <-> RU without wiping user files", () => {
    const bridge = new PortfolioFsBridge("en", testPortfolioContent, new MemoryFs());
    bridge.seedShellConfig({ zshrc: "# custom distro zshrc\nPROMPT='test> '\n" });

    expect(bridge.memoryFs.exists("/README.md")).toBe(true);
    expect(bridge.memoryFs.readText("/README.md")).toContain("Analytics, risk");
    expect(bridge.memoryFs.readText("/cv.txt")).toContain("/cv/en");
    expect(bridge.memoryFs.readText("/site.json")).toContain("bat index.txt");
    expect(bridge.memoryFs.exists("/projects/lemma.txt")).toBe(true);
    expect(bridge.memoryFs.exists("/contact/mail.txt")).toBe(true);
    expect(bridge.memoryFs.exists("/socials/gh.txt")).toBe(true);
    expect(bridge.memoryFs.exists("/quicklinks/cv.txt")).toBe(true);
    expect(bridge.memoryFs.exists("/archive/projects.txt")).toBe(true);
    expect(bridge.memoryFs.readText("/.zshrc")).toContain("# custom distro zshrc");

    // Simulate guest user creating a file in their home dir
    bridge.memoryFs.writeFile("/notes.txt", "my guest note\n");

    // Live language switch EN -> RU
    bridge.setLang("ru");
    expect(bridge.memoryFs.readText("/README.md")).toContain("Аналитика, риски");
    expect(bridge.memoryFs.readText("/cv.txt")).toContain("/cv/ru");
    expect(bridge.memoryFs.exists("/contact/mail.txt")).toBe(false);
    expect(bridge.memoryFs.exists("/contact/почта.txt")).toBe(true);
    // User files and distro .zshrc stay intact
    expect(bridge.memoryFs.readText("/notes.txt")).toBe("my guest note\n");
    expect(bridge.memoryFs.readText("/.zshrc")).toContain("# custom distro zshrc");
  });
});

describe("unkernel Host Commands", () => {
  test("open, copy-contact, github, tour, links, projects, contact, cv, about, plugins, and a work cleanly", async () => {
    const bridge = new PortfolioFsBridge("en", testPortfolioContent, new MemoryFs());
    const openedUrls: string[] = [];
    const copiedTexts: string[] = [];

    const commands = createHostCommands({
      getVfs: () => bridge.vfs,
      getLang: () => bridge.lang,
      openUrl: (url) => {
        if (!isSafeTerminalLink(url, "https://dnakov.ooo/en")) return false;
        openedUrls.push(url);
        return true;
      },
      writeClipboard: async (text) => {
        copiedTexts.push(text);
        return true;
      },
      getRuntimeInfo: () => ({
        distroName: "portfolio-alpine",
        shellPath: "/bin/zsh",
        hasEza: true,
        mountPath: "/home/user",
      }),
    });

    // open (direct, home-prefixed, cwd-relative)
    const openCv = await commands.open(makeFakeHostCtx("open", ["cv.txt"]).ctx);
    expect(openCv).toBe("Opening /cv/en\n");
    expect(openedUrls.at(-1)).toBe("/cv/en");

    const openFromProjects = await commands.open(
      makeFakeHostCtx("open", ["lemma.txt"], "/home/user/projects").ctx,
    );
    expect(openFromProjects).toContain("geogebra.org");

    const missingOpen = makeFakeHostCtx("open", ["does-not-exist.txt"]);
    const missingRes = await commands.open(missingOpen.ctx);
    expect(missingRes).toEqual({ exitCode: 1 });
    expect(missingOpen.stderrChunks.join("")).toContain("no URL associated");

    // copy-contact
    const copyRes = await commands["copy-contact"](makeFakeHostCtx("copy-contact").ctx);
    expect(copyRes).toContain("ooodnakov@yandex.ru");
    expect(copiedTexts).toEqual(["ooodnakov@yandex.ru"]);

    // github
    const ghRes = await commands.github(makeFakeHostCtx("github").ctx);
    expect(ghRes).toContain("https://github.com/ooodnakov");
    expect(openedUrls.at(-1)).toBe("https://github.com/ooodnakov");

    // tour, links, projects, contact, cv, about, plugins
    const tourEn = await commands.tour(makeFakeHostCtx("tour").ctx);
    expect(tourEn).toContain("Tour");
    expect(tourEn).toContain("uname -a");

    const linksOut = await commands.links(makeFakeHostCtx("links").ctx);
    expect(linksOut).toContain("\x1b]8;;/cv/en\x07");

    const projectsOut = await commands.projects(makeFakeHostCtx("projects").ctx);
    expect(projectsOut).toContain("lemma.txt");
    expect(projectsOut).toContain("\x1b]8;;https://www.geogebra.org");

    const contactOut = await commands.contact(makeFakeHostCtx("contact").ctx);
    expect(contactOut).toContain("github.com/ooodnakov");

    const cvOut = await commands.cv(makeFakeHostCtx("cv").ctx);
    expect(cvOut).toContain("T-Bank");

    const aboutOut = await commands.about(makeFakeHostCtx("about").ctx);
    expect(aboutOut).toContain("Analytics, risk");

    const pluginsOut = await commands.plugins(makeFakeHostCtx("plugins").ctx);
    expect(pluginsOut).toContain("portfolio-alpine");

    // a host command preserves OSC-8 links and eza table headers
    const aOut = await commands.a(makeFakeHostCtx("a", ["projects"]).ctx);
    expect(aOut).toContain("Permissions");
    expect(aOut).toContain("Git");
    expect(aOut).toContain("\x1b]8;;https://www.geogebra.org");

    // fallback eza command
    const ezaCmd = createFallbackEzaHostCommand({
      getVfs: () => bridge.vfs,
      getLang: () => bridge.lang,
    });
    const ezaOut = await ezaCmd(makeFakeHostCtx("eza", ["-la", "projects"]).ctx);
    expect(ezaOut).toContain("Permissions");
    expect(ezaOut).toContain("lemma.txt");

    // Live language switch affects host commands immediately
    bridge.setLang("ru");
    const tourRu = await commands.tour(makeFakeHostCtx("tour").ctx);
    expect(tourRu).toContain("Тур");
  });
});

describe("createTerminalSession fallback lifecycle", () => {
  test("boots immediately in fallback mode when ?shell=fallback is set", async () => {
    const writes: string[] = [];
    const modes: string[] = [];
    let disposedKey = false;
    const fakeTerm = {
      cols: 80,
      rows: 24,
      write: (v: string) => writes.push(v),
      writeln: (v: string) => writes.push(`${v}\n`),
      clear: () => writes.push("<clear>"),
      onKey: () => ({ dispose: () => { disposedKey = true; } }),
      onData: () => ({ dispose: () => {} }),
      focus: () => {},
    };

    const session = createTerminalSession({
      term: fakeTerm as never,
      lang: "en",
      content: testPortfolioContent,
      search: "?shell=fallback",
      onModeChange: (mode) => modes.push(mode),
    });

    await session.start();
    expect(session.mode).toBe("fallback");
    expect(modes).toEqual(["fallback"]);
    expect(session.runCommand("about", { focus: false })).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(writes.join("")).toContain("Analytics, risk");

    session.setLang("ru");
    session.dispose();
    expect(disposedKey).toBe(true);
    expect(session.runCommand("about")).toBe(false);
  });
});
