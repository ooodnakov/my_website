# Portfolio Alpine zsh configuration

# Preserve /run/kw/bin first on PATH so unkernel host commands take priority.
case ":$PATH:" in
  *":$HOME/.local/bin:"*) ;;
  *) PATH="$HOME/.local/bin:$PATH" ;;
esac
case ":$PATH:" in
  *":/run/kw/bin:"*) ;;
  *) PATH="/run/kw/bin:$PATH" ;;
esac
export PATH

export LANG="${LANG:-C.UTF-8}"
export LC_ALL="${LC_ALL:-C.UTF-8}"
export EDITOR="vim"
export PAGER="less"

# History
HISTFILE="${HOME}/.zsh_history"
HISTSIZE=1000
SAVEHIST=1000
setopt APPEND_HISTORY
setopt SHARE_HISTORY
setopt HIST_IGNORE_DUPS
setopt HIST_IGNORE_SPACE
setopt AUTO_CD
setopt INTERACTIVE_COMMENTS
setopt PROMPT_SUBST

# Fast completion (skip slow compaudit check on startup)
autoload -Uz compinit
compinit -C -d "${HOME}/.zcompdump" 2>/dev/null || true

# Emacs keybindings + xterm navigation keys
bindkey -e
bindkey '^[[H' beginning-of-line
bindkey '^[[F' end-of-line
bindkey '^[[1~' beginning-of-line
bindkey '^[[4~' end-of-line
bindkey '^[[3~' delete-char
bindkey '^[[1;5C' forward-word
bindkey '^[[1;5D' backward-word

# Gruvbox / Powerlevel10k-inspired prompt: zsh user@main %~ ❯
PROMPT='%F{142}%Bzsh%b%f %F{214}%n%f%F{245}@%f%F{142}main%f %F{109}%~%f %F{142}%B❯%b%f '

# Modern listing aliases
alias a='eza -lah --git --color-scale all -g --smart-group --icons always --hyperlink auto'
alias ll='eza -la'
alias la='eza -la'
