export {
  getShellOverride,
  hasWebAssemblyJspi,
  supportsUnkernel,
  type ShellOverride,
  type UnkernelDetectOptions,
} from "./detect";
export {
  resolveDistro,
  type DistroFetcher,
  type DistroManifest,
  type ResolvedDistro,
  type ResolveDistroOptions,
} from "./distro";
export {
  DEFAULT_PROFILE,
  DEFAULT_ZSHRC,
  PortfolioFsBridge,
  type ShellConfigSeed,
} from "./fsBridge";
export {
  createFallbackEzaHostCommand,
  createHostCommands,
  type HostCommandDeps,
  type HostRuntimeInfo,
} from "./hostCommands";
export {
  createTerminalSession,
  TerminalSession,
  type TerminalSessionOptions,
} from "./session";
