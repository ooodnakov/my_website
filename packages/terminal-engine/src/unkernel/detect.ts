export type ShellOverride = "linux" | "fallback" | null;

export interface UnkernelDetectOptions {
  search?: string;
  webAssembly?: object | null;
}

export function getShellOverride(search?: string): ShellOverride {
  const rawSearch =
    search !== undefined
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";
  if (!rawSearch) return null;
  const params = new URLSearchParams(rawSearch.startsWith("?") ? rawSearch : `?${rawSearch}`);
  const value = params.get("shell")?.trim().toLowerCase();
  if (value === "fallback" || value === "js") return "fallback";
  if (value === "linux" || value === "unkernel") return "linux";
  return null;
}

export function hasWebAssemblyJspi(
  webAssembly: object | null | undefined = typeof WebAssembly !== "undefined" ? WebAssembly : null,
): boolean {
  return Boolean(webAssembly && "Suspending" in webAssembly);
}

/**
 * Checks whether the current runtime supports booting unkernel (WebAssembly JSPI),
 * respecting URL query overrides (`?shell=fallback` or `?shell=linux`) for testing.
 */
export function supportsUnkernel(options: UnkernelDetectOptions = {}): boolean {
  const override = getShellOverride(options.search);
  if (override === "fallback") return false;
  if (override === "linux") return true;
  return hasWebAssemblyJspi(options.webAssembly);
}
