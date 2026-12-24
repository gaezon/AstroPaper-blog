#!/usr/bin/env bash
# Install the CJK font used when GitHub Actions bakes Mermaid diagrams.
#
# ubuntu-latest already includes Noto Color Emoji and Liberation. It does not
# include fonts-noto-cjk (~61MB). azure.archive.ubuntu.com has delivered that
# package at ~80KB/s, which turned a preview deploy into a 15 minute wait.
# Reuse a cached .deb when possible. On a miss, abandon a mirror that stays
# under the speed floor and try another one.
set -euo pipefail

CACHE_DIR=""
UPDATED=0
# Bytes/sec. A transfer that stays below this for SPEED_TIME seconds is aborted.
# At the floor, 61MB still finishes in about three minutes; the observed stall was ~80KB/s.
readonly SPEED_LIMIT=400000
readonly SPEED_TIME=12

font_family_present() {
  local family="$1"
  fc-list : family | grep -qi -- "$family"
}

cjk_visible() {
  if font_family_present "Noto Sans CJK"; then
    return 0
  fi
  # Package triggers usually refresh fontconfig. Rebuild only if the family
  # is still missing, so the common path does not scan every system font.
  sudo fc-cache -f >/dev/null || return 1
  font_family_present "Noto Sans CJK"
}

apt_update() {
  if ((UPDATED)); then
    return 0
  fi
  echo "Updating APT package lists" >&2
  # stdout joins the deb path when this runs inside a command substitution.
  timeout 120 sudo apt-get update \
    -o Acquire::Retries=3 \
    -o Acquire::http::Timeout=20 \
    -o Acquire::https::Timeout=20 >&2 || {
    echo "apt-get update failed or exceeded 120s" >&2
    return 1
  }
  UPDATED=1
}

cached_deb() {
  find "$CACHE_DIR" -maxdepth 1 -type f -name 'fonts-noto-cjk_*.deb' -print -quit
}

mirror_url() {
  local url="$1"
  local mirror="$2"
  local path
  path="$(printf '%s\n' "$url" | sed -E 's#^[a-z][a-z0-9+.-]*://[^/]+/ubuntu/?##')"
  printf '%s/%s\n' "${mirror%/}" "$path"
}

download_deb() {
  local url="$1"
  local dest="$2"
  local max_time="$3"
  local use_speed_floor="$4"
  local bytes
  # Always non-empty so `set -u` can expand the array on older bash.
  local -a curl_args=(--fail --location --show-error --connect-timeout 10 --max-time "$max_time")
  rm -f "$dest"
  if [[ "$use_speed_floor" == "1" ]]; then
    curl_args+=(--speed-limit "$SPEED_LIMIT" --speed-time "$SPEED_TIME")
  fi
  # Called from `if`, where set -e does not apply. Return on each failure.
  curl "${curl_args[@]}" --output "$dest" "$url" || return 1
  bytes="$(stat -c%s "$dest")" || return 1
  if ((bytes < 1000000)); then
    echo "Downloaded package is unexpectedly small (${bytes} bytes)" >&2
    rm -f "$dest"
    return 1
  fi
  dpkg-deb -I "$dest" >/dev/null || return 1
}

fetch_cjk_deb() {
  apt_update
  local uri_line url filename dest candidate
  uri_line="$(
    apt-get download --print-uris fonts-noto-cjk |
      awk '/fonts-noto-cjk_/{ print; exit }'
  )"
  if [[ -z "$uri_line" ]]; then
    echo "apt did not return a download URI for fonts-noto-cjk" >&2
    return 1
  fi

  read -r url filename _ <<<"$uri_line"
  url="${url//\'/}"
  filename="${filename//\'/}"
  if [[ "$filename" != fonts-noto-cjk_*.deb ]]; then
    echo "Unexpected fonts-noto-cjk package name: $filename" >&2
    return 1
  fi

  dest="$CACHE_DIR/$filename"
  rm -f "$CACHE_DIR"/fonts-noto-cjk_*.deb

  local -a candidates=()
  candidates+=("$url")
  candidates+=("$(mirror_url "$url" "http://archive.ubuntu.com/ubuntu")")
  candidates+=("$(mirror_url "$url" "https://mirrors.kernel.org/ubuntu")")

  local seen=" "
  for candidate in "${candidates[@]}"; do
    if [[ "$seen" == *" $candidate "* ]]; then
      continue
    fi
    seen+="$candidate "
    echo "Fetching fonts-noto-cjk from $candidate" >&2
    if download_deb "$candidate" "$dest" 90 1; then
      printf '%s\n' "$dest"
      return 0
    fi
    echo "Download failed or stayed under ${SPEED_LIMIT} B/s: $candidate" >&2
    rm -f "$dest"
  done

  # Last resort: the original mirror without a speed floor, but capped. A
  # 61MB package at the observed ~80KB/s would take about 12 minutes; failing
  # at 180s is the better preview latency.
  echo "Fast mirrors failed; retrying the original URL for up to 180s" >&2
  if download_deb "$url" "$dest" 180 0; then
    printf '%s\n' "$dest"
    return 0
  fi
  rm -f "$dest"

  echo "Could not download fonts-noto-cjk from any mirror" >&2
  return 1
}

install_deb() {
  local deb="$1"
  if sudo DEBIAN_FRONTEND=noninteractive dpkg -i "$deb"; then
    return 0
  fi
  echo "dpkg failed for $deb; installing it with apt to fix dependencies" >&2
  apt_update || return 1
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "$deb"
}

ensure_baseline_fonts() {
  local -a missing=()
  if ! font_family_present "Noto Color Emoji"; then
    missing+=(fonts-noto-color-emoji)
  fi
  if ! font_family_present "Liberation Sans"; then
    missing+=(fonts-liberation)
  fi
  if ((${#missing[@]} == 0)); then
    return 0
  fi
  echo "Installing system fonts missing from this runner: ${missing[*]}" >&2
  apt_update
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "${missing[@]}"
}

main() {
  CACHE_DIR="${1:-tmp/apt-fonts}"
  mkdir -p "$CACHE_DIR"

  ensure_baseline_fonts

  # Do not rebuild the font cache here. On a fresh runner the family is absent,
  # and fc-cache would only add time before dpkg.
  if font_family_present "Noto Sans CJK"; then
    echo "Noto Sans CJK already installed" >&2
    return 0
  fi

  local deb=""
  deb="$(cached_deb || true)"
  if [[ -n "$deb" ]]; then
    echo "Installing cached $deb" >&2
    if install_deb "$deb" && cjk_visible; then
      return 0
    fi
    echo "Cached fonts-noto-cjk package is unusable; downloading a fresh copy" >&2
    rm -f "$CACHE_DIR"/fonts-noto-cjk_*.deb
  fi

  deb="$(fetch_cjk_deb)"
  install_deb "$deb"
  if ! cjk_visible; then
    echo "fonts-noto-cjk installed but Noto Sans CJK is not visible to fontconfig" >&2
    return 1
  fi
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  main "$@"
fi
