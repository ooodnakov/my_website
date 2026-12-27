import type { MemoryFs } from "unkernel";
import { VirtualFileSystem, type VfsNode } from "../fallback/vfs";
import type { Language, PortfolioContentMap } from "../types";

export const DEFAULT_ZSHRC = `# Portfolio Alpine zshrc (fallback if guest image has no ~/.zshrc)
export PATH="/run/kw/bin:$HOME/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/lib/kw/bin"
export TERM="xterm-256color"
export LANG="C.UTF-8"

HISTFILE="$HOME/.zsh_history"
HISTSIZE=500
SAVEHIST=500
setopt HIST_IGNORE_DUPS SHARE_HISTORY AUTO_CD PROMPT_SUBST

if (( ! $+functions[_oooconf_precmd] )); then
  PROMPT='%F{242}╭─%K{238} %F{255} %F{246}│ %F{39}%B%~%b %k%F{238}%f'$'\\n''%F{242}╰─%F{76}❯%f '
fi

if command -v eza >/dev/null 2>&1; then
  alias a='eza -lah --git --color-scale all -g --smart-group --icons always --hyperlink'
  alias ll='eza -la --icons always'
  alias la='eza -la --icons always'
else
  alias ll='ls -la'
  alias la='ls -la'
fi
if command -v fastfetch >/dev/null 2>&1; then
  unalias ff 2>/dev/null || true
  ff() {
    if (( $# > 0 )); then
      command fastfetch "$@"
    elif (( \${COLUMNS:-80} < 60 )); then
      command fastfetch --logo-type none
    elif (( \${COLUMNS:-80} < 80 )); then
      command fastfetch --logo-type small
    else
      command fastfetch
    fi
  }
fi
`;

export const DEFAULT_PROFILE = `export PATH="/run/kw/bin:$HOME/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/lib/kw/bin"
export PS1='\\[\\033[1;36m\\]user@main\\[\\033[0m\\] \\[\\033[1;34m\\]\\w\\[\\033[0m\\] \\[\\033[1;32m\\]>\\[\\033[0m\\] '
`;

export interface ShellConfigSeed {
  zshrc?: string;
  profile?: string;
}

function ensureTrailingNewline(value: string): string {
  return value.endsWith("\n") ? value : `${value}\n`;
}

/**
 * Bridges the localized portfolio VirtualFileSystem into an unkernel `MemoryFs`
 * mounted into the Linux guest. Switching language updates the mounted files
 * live in place without rebooting the kernel or wiping user-created files.
 */
export class PortfolioFsBridge {
  public readonly memoryFs: MemoryFs;
  public readonly vfs: VirtualFileSystem;
  private managedFiles = new Set<string>();
  private managedDirs = new Set<string>();

  constructor(lang: Language, contentMap: PortfolioContentMap, memoryFs: MemoryFs) {
    this.vfs = new VirtualFileSystem(lang, contentMap);
    this.memoryFs = memoryFs;
    this.syncFromVfs();
  }

  public get lang(): Language {
    return this.vfs.lang;
  }

  /**
   * Preserves the distro's existing `.zshrc`/`.profile` (or writes clean defaults)
   * into the mounted MemoryFs so mounting on `$HOME` keeps shell configuration intact.
   */
  public seedShellConfig(seed: ShellConfigSeed = {}): void {
    const zshrc = seed.zshrc && seed.zshrc.trim().length > 0 ? seed.zshrc : DEFAULT_ZSHRC;
    const profile = seed.profile && seed.profile.trim().length > 0 ? seed.profile : DEFAULT_PROFILE;
    this.memoryFs.writeFile("/.zshrc", ensureTrailingNewline(zshrc), { mode: 0o644 });
    this.memoryFs.writeFile("/.profile", ensureTrailingNewline(profile), { mode: 0o644 });
  }

  public setLang(lang: Language): void {
    if (this.vfs.lang === lang) return;
    this.vfs.setLang(lang);
    this.syncFromVfs();
  }

  /**
   * Synchronizes the current VFS tree into `memoryFs`, removing stale managed
   * files (e.g., `mail.txt` <-> `почта.txt`) while leaving user files and dotfiles intact.
   */
  public syncFromVfs(): void {
    const nextFiles = new Map<string, { content: string; mode: number }>();
    const nextDirs = new Set<string>();

    const visit = (node: VfsNode, currentPath: string) => {
      if (node.type === "dir") {
        if (currentPath !== "/") nextDirs.add(currentPath);
        if (node.children) {
          for (const child of Object.values(node.children)) {
            const childPath =
              currentPath === "/" ? `/${child.name}` : `${currentPath}/${child.name}`;
            visit(child, childPath);
          }
        }
      } else {
        nextFiles.set(currentPath, {
          content: ensureTrailingNewline(node.content ?? ""),
          mode: node.executable ? 0o755 : 0o644,
        });
      }
    };

    visit(this.vfs.root, "/");

    // Remove portfolio files that no longer exist in the new language (e.g. mail.txt vs почта.txt)
    Array.from(this.managedFiles).forEach((oldFile) => {
      if (!nextFiles.has(oldFile)) {
        try {
          this.memoryFs.rm(oldFile, { force: true });
        } catch {
          // Ignore if guest already removed it
        }
      }
    });

    // Create directories first
    Array.from(nextDirs).forEach((dir) => {
      this.memoryFs.mkdirp(dir, { mode: 0o755 });
    });

    // Write/update all portfolio files
    nextFiles.forEach((entry, filePath) => {
      this.memoryFs.writeFile(filePath, entry.content, { mode: entry.mode });
    });

    // Clean up any managed directories that disappeared and are now empty
    const staleDirs = Array.from(this.managedDirs)
      .filter((dir) => !nextDirs.has(dir))
      .sort((a, b) => b.length - a.length);
    for (const dir of staleDirs) {
      try {
        if (this.memoryFs.exists(dir) && this.memoryFs.list(dir).length === 0) {
          this.memoryFs.rm(dir, { force: true });
        }
      } catch {
        // Leave non-empty user directories intact
      }
    }

    this.managedFiles = new Set(nextFiles.keys());
    this.managedDirs = nextDirs;
  }
}
