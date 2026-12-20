# Custom `portfolio-alpine.erofs` Distro Pipeline

Builds and manages the read-only EROFS Linux root filesystem booted by [`unkernel`](https://github.com/pithings/unkernel) in the browser terminal.

## Contents

- `build-portfolio-erofs.sh`: Reproducible Linux/WSL/Docker builder that extends `unkernel`'s stock Alpine 3.24.4 (`aarch64`) image with `zsh`, `eza`, `jq`, `vim`, `git`, `curl`, and `ncurses-terminfo-base`, configures `/home/user/.zshrc` and `/etc/zsh/*` with `/run/kw/bin` first on `$PATH`, sets `user`'s login shell to `/bin/zsh`, repacks with `mkfs.erofs` (`-L kwroot`, `zstd` level 15, 128 KiB clusters + fragments), and writes unkernel's 128-byte `KWDISTRO` prefetch header.
- `Dockerfile.distro`: Multi-stage Alpine 3.24 container with `erofs-utils 1.9.4` (compiled with `--enable-lz4 --with-libzstd`) for CI and non-Alpine hosts (including WSL).
- `fetch-distro.ts`: Bun helper that preserves an existing `portfolio-alpine.erofs` or falls back to downloading & SHA-256 verifying `unkernel`'s stock `alpine.erofs` + `THIRD-PARTY.md` and generating `apps/main/client/public/linux/distro.json`.
- `rootfs/`: Zsh configuration files overlaid into the guest root filesystem (`/etc/zsh/zprofile`, `/etc/zsh/zshrc`, `/home/user/.zshrc`).

## Building `portfolio-alpine.erofs`

On Linux or Windows (via WSL with Docker):

```bash
bash scripts/distro/build-portfolio-erofs.sh
```

Or directly with Docker BuildKit:

```bash
docker build --target artifact \
  --output type=local,dest=apps/main/client/public/linux \
  -f scripts/distro/Dockerfile.distro .
```

## Fetching Stock Fallback Distro (No Docker Required)

If you haven't built `portfolio-alpine.erofs` locally:

```bash
bun run scripts/distro/fetch-distro.ts
```

This downloads `alpine.erofs` + `THIRD-PARTY.md` from the pinned `unkernel` release, verifies SHA-256 against `distros.json`, and updates `apps/main/client/public/linux/distro.json`.

## Git Policy

`*.erofs` binary images are gitignored in `apps/main/client/public/linux/.gitignore`. Only `distro.json` and `THIRD-PARTY.md` are committed to git; CI/Docker builds or local developers generate/fetch the `.erofs` image into `apps/main/client/public/linux/`.

## `distro.json` Schema

```json
{
  "name": "portfolio-alpine",
  "url": "/linux/portfolio-alpine.erofs",
  "fallbackUrl": "/linux/alpine.erofs",
  "shell": "/bin/zsh",
  "image": "portfolio-alpine-3.24.4-<hash16>",
  "size": 12345678,
  "sha256": "<64-hex>",
  "unkernelRelease": "v0.3.0-261211-8c60aa6",
  "fallbackImage": "alpine-3.24.4-7709c4a26075de90",
  "fallbackSize": 4046848,
  "fallbackSha256": "562fe5903b78ff621cb06ba89c16a07a62eb951fbbad3a2873975a09541c28bc"
}
```
