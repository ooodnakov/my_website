export { VirtualFileSystem, type FileType, type VfsNode, type VfsStat } from "./vfs";
export { Shell } from "./shell";
export { parseCommand } from "./parser";
export { completeInput, type CompletionResult } from "./completion";
export {
  ansi,
  builtinCommandDefinitions,
  createCommandRegistry,
  formatEzaListing,
  formatNamedList,
  osc8Link,
  parseEzaOptions,
  portfolioCopy,
  writeClipboardText,
  type EzaOptions,
} from "./commands";
export {
  BuiltinCommandProvider,
  createDefinitionLookup,
  type TerminalCommandProvider,
  type TerminalCommandRequest,
} from "./providers";
export { WasmCommandProvider } from "./wasmCommands";
export type {
  CommandContext,
  CommandDefinition,
  CommandRegistry,
  CommandResult,
  CommandRuntime,
  ParsedCommand,
  ShellState,
} from "./types";
