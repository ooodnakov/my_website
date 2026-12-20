export interface DistroManifest {
  url?: string;
  fallbackUrl?: string;
  name?: string;
  shell?: string;
  sha256?: string;
}

export interface ResolvedDistro {
  url?: string;
  name: string;
  shell?: string;
  sha256?: string;
  source: "primary" | "fallback" | "builtin";
}

export type DistroFetcher = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export interface ResolveDistroOptions {
  manifestUrl?: string;
  fetcher?: DistroFetcher;
  timeoutMs?: number;
}

const DEFAULT_MANIFEST_URL = "/linux/distro.json";
const DEFAULT_TIMEOUT_MS = 5000;

function isHtmlContentType(response: Response): boolean {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  return contentType.includes("text/html");
}

async function fetchWithTimeout(
  fetcher: DistroFetcher,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function probeImageUrl(
  fetcher: DistroFetcher,
  url: string,
  timeoutMs: number,
): Promise<boolean> {
  try {
    const response = await fetchWithTimeout(
      fetcher,
      url,
      { method: "HEAD", cache: "no-cache" },
      timeoutMs,
    );
    if (!response.ok) return false;
    // SPA fallback servers return 200 text/html for missing static files.
    if (isHtmlContentType(response)) return false;
    const lengthHeader = response.headers.get("content-length");
    if (lengthHeader !== null) {
      const length = Number(lengthHeader);
      if (!Number.isFinite(length) || length <= 0) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the best available unkernel rootfs image from `/linux/distro.json`.
 * Tries `url` (custom portfolio image), then `fallbackUrl` (stock Alpine),
 * and gracefully falls back to unkernel's built-in BusyBox base (`url: undefined`)
 * so the terminal never crashes when no `.erofs` image is hosted.
 */
export async function resolveDistro(
  options: ResolveDistroOptions = {},
): Promise<ResolvedDistro> {
  const manifestUrl = options.manifestUrl ?? DEFAULT_MANIFEST_URL;
  const fetcher = options.fetcher ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const builtinResult: ResolvedDistro = {
    url: undefined,
    name: "busybox",
    shell: "/bin/sh",
    source: "builtin",
  };

  if (!fetcher) return builtinResult;

  let manifest: DistroManifest | null = null;
  try {
    const res = await fetchWithTimeout(
      fetcher,
      manifestUrl,
      { method: "GET", cache: "no-cache" },
      timeoutMs,
    );
    if (res.ok && !isHtmlContentType(res)) {
      const parsed = await res.json();
      if (parsed && typeof parsed === "object") {
        manifest = parsed as DistroManifest;
      }
    }
  } catch {
    manifest = null;
  }

  if (!manifest) return builtinResult;

  const primaryUrl = typeof manifest.url === "string" && manifest.url.trim() ? manifest.url.trim() : undefined;
  const fallbackUrl =
    typeof manifest.fallbackUrl === "string" && manifest.fallbackUrl.trim()
      ? manifest.fallbackUrl.trim()
      : undefined;

  if (primaryUrl && (await probeImageUrl(fetcher, primaryUrl, timeoutMs))) {
    return {
      url: primaryUrl,
      name: manifest.name?.trim() || "portfolio-alpine",
      shell: manifest.shell?.trim() || "/bin/zsh",
      sha256: manifest.sha256,
      source: "primary",
    };
  }

  if (fallbackUrl && fallbackUrl !== primaryUrl && (await probeImageUrl(fetcher, fallbackUrl, timeoutMs))) {
    return {
      url: fallbackUrl,
      name: "alpine",
      shell: "/bin/sh",
      source: "fallback",
    };
  }

  return builtinResult;
}
