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

# ooodnakov-config Powerlevel10k prompt is configured in /etc/zsh/zshrc.
# Fallback prompt only if /etc/zsh/zshrc was not loaded.
if (( ! $+functions[_oooconf_precmd] )); then
  PROMPT='%F{242}╭─%K{238} %F{255} %F{246}│ %F{39}%B%~%b %k%F{238}%f'$'\n''%F{242}╰─%F{76}❯%f '
fi

# Modern listing & system aliases
alias a='eza -lah --git --color-scale all -g --smart-group --icons always --hyperlink'
alias ll='eza -la'
alias la='eza -la'
unalias ff 2>/dev/null || true
ff() {
  if (( $# > 0 )); then
    command fastfetch "$@"
  elif (( ${COLUMNS:-80} < 60 )); then
    command fastfetch --logo-type none
  elif (( ${COLUMNS:-80} < 80 )); then
    command fastfetch --logo-type small
  else
    command fastfetch
  fi
}

# Load ooodnakov/zsh-fzf-unified (after compinit so vendored fzf-tab owns Tab cleanly)
if [[ -r /usr/share/zsh/plugins/zsh-fzf-unified/zsh-fzf-unified.plugin.zsh ]]; then
  source /usr/share/zsh/plugins/zsh-fzf-unified/zsh-fzf-unified.plugin.zsh
fi
