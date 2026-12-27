#!/usr/bin/env bash
# Reproducible builder for portfolio-alpine.erofs (Alpine 3.24 aarch64 for unkernel).
#
# Extends pithings/unkernel's stock alpine.erofs (preserving /sbin/init, /etc/inittab,
# doas/sudo, user uid 1000, /usr/bin/glimmer, and kw-* scripts) with aarch64 packages
# (zsh, eza, jq, vim, git, curl, ncurses-terminfo-base) and portfolio zsh config,
# then repacks as an EROFS image labelled `kwroot` with unkernel's KWDISTRO header.
#
# Usage:
#   scripts/distro/build-portfolio-erofs.sh [--native] [--out <dir>] [--cache <dir>]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

UNKERNEL_RELEASE="${UNKERNEL_RELEASE:-v0.3.0-261211-8c60aa6}"
ALPINE_VERSION="${ALPINE_VERSION:-3.24.4}"
ALPINE_BRANCH="v${ALPINE_VERSION%.*}"
STOCK_ALPINE_URL="https://github.com/pithings/unkernel/releases/download/${UNKERNEL_RELEASE}/alpine.erofs"
STOCK_ALPINE_SHA256="562fe5903b78ff621cb06ba89c16a07a62eb951fbbad3a2873975a09541c28bc"
STOCK_ALPINE_IMAGE="alpine-3.24.4-7709c4a26075de90"
STOCK_ALPINE_SIZE="4046848"
THIRD_PARTY_URL="https://github.com/pithings/unkernel/releases/download/${UNKERNEL_RELEASE}/THIRD-PARTY.md"

DISTRO_NAME="portfolio-alpine"
PACKAGES="${PORTFOLIO_PACKAGES:-zsh eza jq vim git curl fastfetch bat ripgrep fd sd fzf zoxide delta btop tree ncurses-terminfo-base}"
EPOCH="${SOURCE_DATE_EPOCH:-1765411200}"
PREFETCH_WHOLE_MAX=16777216

NATIVE=0
OUT_DIR="${REPO_ROOT}/apps/main/client/public/linux"
CACHE_DIR="${REPO_ROOT}/.cache/distro"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --native) NATIVE=1; shift ;;
    --out) OUT_DIR="$2"; shift 2 ;;
    --cache) CACHE_DIR="$2"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

has_native_tools() {
  command -v apk >/dev/null 2>&1 || return 1
  command -v mkfs.erofs >/dev/null 2>&1 || return 1
  command -v fsck.erofs >/dev/null 2>&1 || return 1
  command -v python3 >/dev/null 2>&1 || return 1
  command -v curl >/dev/null 2>&1 || return 1
  mkfs.erofs --version 2>&1 | grep -qi zstd || return 1
}

if [[ "$NATIVE" -ne 1 ]] && ! has_native_tools; then
  if command -v docker >/dev/null 2>&1; then
    echo "Host lacks native apk + zstd-enabled erofs-utils; building via Docker..."
    mkdir -p "$OUT_DIR" "$CACHE_DIR"
    docker build --target builder -t mysite-distro-builder:local -f "${SCRIPT_DIR}/Dockerfile.distro" "$REPO_ROOT"
    docker run --rm \
      -v "${OUT_DIR}:/out" \
      -v "${CACHE_DIR}:/cache" \
      -e "UNKERNEL_RELEASE=${UNKERNEL_RELEASE}" \
      -e "ALPINE_VERSION=${ALPINE_VERSION}" \
      -e "PORTFOLIO_PACKAGES=${PACKAGES}" \
      -e "SOURCE_DATE_EPOCH=${EPOCH}" \
      mysite-distro-builder:local \
      /workspace/scripts/distro/build-portfolio-erofs.sh --native --out /out --cache /cache
    exit 0
  fi
  echo "Error: need either (apk + zstd-enabled erofs-utils + python3) or docker." >&2
  exit 1
fi

mkdir -p "$OUT_DIR" "$CACHE_DIR"

STOCK_EROFS="${CACHE_DIR}/alpine-${UNKERNEL_RELEASE}.erofs"
THIRD_PARTY_CACHE="${CACHE_DIR}/THIRD-PARTY-${UNKERNEL_RELEASE}.md"

if [[ ! -f "$STOCK_EROFS" ]] || [[ "$(sha256sum "$STOCK_EROFS" | awk '{print $1}')" != "$STOCK_ALPINE_SHA256" ]]; then
  echo "Downloading stock unkernel alpine.erofs (${UNKERNEL_RELEASE})..."
  curl -fsSL "$STOCK_ALPINE_URL" -o "${STOCK_EROFS}.tmp"
  echo "${STOCK_ALPINE_SHA256}  ${STOCK_EROFS}.tmp" | sha256sum -c -
  mv "${STOCK_EROFS}.tmp" "$STOCK_EROFS"
fi

if [[ ! -f "$THIRD_PARTY_CACHE" ]]; then
  echo "Downloading unkernel THIRD-PARTY.md (${UNKERNEL_RELEASE})..."
  curl -fsSL "$THIRD_PARTY_URL" -o "${THIRD_PARTY_CACHE}.tmp"
  mv "${THIRD_PARTY_CACHE}.tmp" "$THIRD_PARTY_CACHE"
fi

WORKDIR="$(mktemp -d)"
trap 'rm -rf "$WORKDIR"' EXIT
STAGE="${WORKDIR}/rootfs"
mkdir -p "$STAGE"

echo "Extracting stock alpine.erofs..."
fsck.erofs --extract="$STAGE" "$STOCK_EROFS" >/dev/null

echo "Installing Alpine ${ALPINE_VERSION} aarch64 packages: ${PACKAGES}"
# Use the stock image's genuine aarch64 signing keys and keep its /etc/apk/repositories
# unchanged (main-only with lazy community in /etc/kw-apk-lazy).
# shellcheck disable=SC2086
apk \
  --arch aarch64 \
  --root "$STAGE" \
  --keys-dir "${STAGE}/etc/apk/keys" \
  --repository "https://dl-cdn.alpinelinux.org/alpine/${ALPINE_BRANCH}/main" \
  --repository "https://dl-cdn.alpinelinux.org/alpine/${ALPINE_BRANCH}/community" \
  --no-cache \
  add --no-scripts $PACKAGES

rm -rf "${STAGE}/var/cache/apk/"*

# Trim bulky vim documentation, translations, tutor, and rarely-used runtime files
# (~24 MiB unpacked) so the compressed EROFS stays below unkernel's 16 MiB single-fetch
# prefetch threshold while keeping vim fully functional with common syntax highlighting.
for vimdir in "${STAGE}"/usr/share/vim/vim*; do
  if [[ -d "$vimdir" ]]; then
    rm -rf \
      "${vimdir}/doc" \
      "${vimdir}/tutor" \
      "${vimdir}/lang" \
      "${vimdir}/spell" \
      "${vimdir}/keymap" \
      "${vimdir}/print" \
      "${vimdir}/tools" \
      "${vimdir}/macros" \
      "${vimdir}/compiler" \
      "${vimdir}/pack" \
      "${vimdir}/ftplugin" \
      "${vimdir}/indent" \
      "${vimdir}/autoload"
    if [[ -d "${vimdir}/syntax" ]]; then
      find "${vimdir}/syntax" -type f \
        ! -name 'syntax.vim' ! -name 'synload.vim' ! -name 'syncolor.vim' \
        ! -name 'nosyntax.vim' ! -name 'sh.vim' ! -name 'zsh.vim' \
        ! -name 'json.vim' ! -name 'markdown.vim' ! -name 'yaml.vim' \
        ! -name 'toml.vim' ! -name 'vim.vim' ! -name 'diff.vim' \
        ! -name 'gitcommit.vim' ! -name 'conf.vim' ! -name 'dockerfile.vim' \
        ! -name 'javascript.vim' ! -name 'typescript.vim' ! -name 'python.vim' \
        ! -name 'c.vim' ! -name 'rust.vim' ! -name 'go.vim' ! -name 'css.vim' \
        ! -name 'html.vim' \
        -delete
    fi
  fi
done

# Trim PCI hardware IDs (no PCI bus in unkernel) and extra fastfetch example presets
# to keep the compressed EROFS under unkernel's 16 MiB single-fetch prefetch threshold.
rm -rf "${STAGE}/usr/share/hwdata/pci.ids" "${STAGE}/usr/share/fastfetch/presets/examples"

# Route guest apk requests over plain HTTP so unkernel's fetchRoutes() can
# proxy dl-cdn.alpinelinux.org through the site's HTTPS /apk-mirror endpoint.
# Package integrity remains cryptographically verified by /etc/apk/keys/*.
sed -i 's|^https://dl-cdn\.alpinelinux\.org/|http://dl-cdn.alpinelinux.org/|g' "${STAGE}/etc/apk/repositories"

# Remove unkernel's busybox wget curl shim now that real /usr/bin/curl is installed.
if [[ -x "${STAGE}/usr/bin/curl" ]] && [[ -f "${STAGE}/usr/local/bin/curl" ]]; then
  rm -f "${STAGE}/usr/local/bin/curl"
fi

# Register /bin/zsh in /etc/shells and set user's default login shell to /bin/zsh.
if ! grep -qx '/bin/zsh' "${STAGE}/etc/shells" 2>/dev/null; then
  echo '/bin/zsh' >> "${STAGE}/etc/shells"
fi
sed -i 's|^\(user:[^:]*:[^:]*:[^:]*:[^:]*:[^:]*:\)/bin/sh$|\1/bin/zsh|' "${STAGE}/etc/passwd"
grep -q '^user:.*:/bin/zsh$' "${STAGE}/etc/passwd" || {
  echo "Error: failed to set user login shell to /bin/zsh in /etc/passwd" >&2
  exit 1
}

# Overlay portfolio zsh, fastfetch, and zsh-fzf-unified files.
install -d -m 755 "${STAGE}/etc/zsh" "${STAGE}/etc/fastfetch" "${STAGE}/usr/share/zsh/plugins"
install -m 644 "${SCRIPT_DIR}/rootfs/etc/zsh/zprofile" "${STAGE}/etc/zsh/zprofile"
install -m 644 "${SCRIPT_DIR}/rootfs/etc/zsh/zshrc" "${STAGE}/etc/zsh/zshrc"
install -m 644 "${SCRIPT_DIR}/rootfs/home/user/.zshrc" "${STAGE}/home/user/.zshrc"
install -m 644 "${SCRIPT_DIR}/rootfs/etc/fastfetch/face.ansi" "${STAGE}/etc/fastfetch/face.ansi"
install -m 644 "${SCRIPT_DIR}/rootfs/etc/fastfetch/config.jsonc" "${STAGE}/etc/fastfetch/config.jsonc"
cp -r "${SCRIPT_DIR}/rootfs/usr/share/zsh/plugins/zsh-fzf-unified" "${STAGE}/usr/share/zsh/plugins/"
chown -R 0:0 "${STAGE}/usr/share/zsh/plugins/zsh-fzf-unified"
chmod 755 "${STAGE}/usr/share/zsh/plugins/zsh-fzf-unified/zsh-fzf-unified-preview"

# Enforce critical permissions and ownership.
if [[ -f "${STAGE}/usr/bin/doas" ]]; then
  chown 0:0 "${STAGE}/usr/bin/doas"
  chmod 4755 "${STAGE}/usr/bin/doas"
fi
if [[ -f "${STAGE}/etc/doas.d/kw-user.conf" ]]; then
  chown 0:0 "${STAGE}/etc/doas.d/kw-user.conf"
  chmod 400 "${STAGE}/etc/doas.d/kw-user.conf"
fi
chown -R 1000:1000 "${STAGE}/home/user"
chmod 700 "${STAGE}/home/user"

# Compute deterministic image id and UUID.
TREE_HASH="$(
  {
    printf '%s\n' "$STOCK_ALPINE_SHA256" "$PACKAGES"
    cat "${SCRIPT_DIR}/rootfs/etc/zsh/zprofile" \
        "${SCRIPT_DIR}/rootfs/etc/zsh/zshrc" \
        "${SCRIPT_DIR}/rootfs/home/user/.zshrc" \
        "${SCRIPT_DIR}/rootfs/etc/fastfetch/face.ansi" \
        "${SCRIPT_DIR}/rootfs/etc/fastfetch/config.jsonc" \
        "${SCRIPT_DIR}/rootfs/usr/share/zsh/plugins/zsh-fzf-unified/zsh-fzf-unified.zsh" \
        "${STAGE}/etc/apk/repositories"
    cat "${STAGE}/etc/apk/world"
  } | sha256sum | cut -c1-16
)"
IMAGE_ID="${DISTRO_NAME}-${ALPINE_VERSION}-${TREE_HASH}"
UUID="$(printf '%s' "$IMAGE_ID" | sha256sum | sed -E 's/^(.{8})(.{4}).(.{3}).(.{3}).(.{12}).*/\1-\2-4\3-8\4-\5/')"

printf '%s\n' "$DISTRO_NAME" > "${STAGE}/usr/lib/kw-distro"
printf '%s\n' "$IMAGE_ID" > "${STAGE}/usr/lib/kw-image"

OUT_IMG="${OUT_DIR}/${DISTRO_NAME}.erofs"
TMP_IMG="${OUT_IMG}.tmp"
rm -f "$TMP_IMG"

echo "Packing EROFS image (${IMAGE_ID}, label=kwroot, uuid=${UUID})..."
mkfs.erofs \
  --quiet \
  -L kwroot \
  -U "$UUID" \
  -T "$EPOCH" \
  --mkfs-time \
  -zzstd,level=15 \
  -C131072 \
  -Efragments \
  "$TMP_IMG" \
  "$STAGE"

echo "Verifying EROFS structure..."
fsck.erofs "$TMP_IMG" >/dev/null

IMG_SIZE="$(stat -c %s "$TMP_IMG")"
if [[ "$IMG_SIZE" -le "$PREFETCH_WHOLE_MAX" ]]; then
  PREFETCH="$IMG_SIZE"
else
  PREFETCH=0
fi

echo "Writing unkernel KWDISTRO header (size=${IMG_SIZE}, prefetch=${PREFETCH})..."
python3 - "$TMP_IMG" "$IMG_SIZE" "$PREFETCH" "$DISTRO_NAME" "$IMAGE_ID" <<'PY'
import struct, sys
img, size, prefetch, distro, image = (
    sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]
)
if len(distro.encode()) > 31 or len(image.encode()) > 63:
    sys.exit(f"distro ({distro!r}) or image ({image!r}) exceeds KWDISTRO header limits")
head = struct.pack(
    "<8sIIQQ32s64s",
    b"KWDISTRO", 1, 128, size, prefetch, distro.encode(), image.encode()
)
with open(img, "r+b") as f:
    if f.read(1024).strip(b"\0"):
        sys.exit(f"{img}: first 1024 bytes are not zero; cannot write KWDISTRO header")
    f.seek(0)
    f.write(head)
PY

echo "Re-verifying EROFS image after KWDISTRO header write..."
fsck.erofs "$TMP_IMG" >/dev/null

mv "$TMP_IMG" "$OUT_IMG"
cp "$THIRD_PARTY_CACHE" "${OUT_DIR}/THIRD-PARTY.md"

IMG_SHA256="$(sha256sum "$OUT_IMG" | awk '{print $1}')"

python3 - "${OUT_DIR}/distro.json" "$DISTRO_NAME" "$IMAGE_ID" "$IMG_SIZE" "$IMG_SHA256" \
  "$UNKERNEL_RELEASE" "$STOCK_ALPINE_IMAGE" "$STOCK_ALPINE_SIZE" "$STOCK_ALPINE_SHA256" <<'PY'
import json, sys
out, name, image, size, sha, rel, fb_img, fb_size, fb_sha = sys.argv[1:]
manifest = {
    "name": name,
    "url": f"/linux/{name}.erofs",
    "fallbackUrl": "/linux/alpine.erofs",
    "shell": "/bin/zsh",
    "image": image,
    "size": int(size),
    "sha256": sha,
    "unkernelRelease": rel,
    "fallbackImage": fb_img,
    "fallbackSize": int(fb_size),
    "fallbackSha256": fb_sha,
}
with open(out, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)
    f.write("\n")
PY

echo "Built ${OUT_IMG}: ${IMG_SIZE} bytes ($(awk -v s="$IMG_SIZE" 'BEGIN{printf "%.2f MiB", s/1048576}')), sha256=${IMG_SHA256}"
