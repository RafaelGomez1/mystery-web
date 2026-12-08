#!/usr/bin/env bash
# Installs project-scoped Claude Code skills into ./.claude/skills (this repo only).
# Each source repo is pinned to a reviewed commit. To upgrade: bump the SHA, re-run, review the diff.
# Usage: scripts/install-skills.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/.claude/skills"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$DEST"

# fetch <owner/repo> <sha>  -> clones into $WORK/<owner_repo>
fetch() {
  local dir="$WORK/${1//\//_}"
  git clone -q --filter=blob:none --no-checkout "https://github.com/$1.git" "$dir"
  git -C "$dir" checkout -q "$2"
}

# install <owner/repo> <path-in-repo> [dest-name]
install_skill() {
  local src="$WORK/${1//\//_}/$2" name="${3:-$(basename "$2")}"
  [ -f "$src/SKILL.md" ] || { echo "missing SKILL.md: $1/$2" >&2; exit 1; }
  rm -rf "$DEST/$name"
  cp -R "$src" "$DEST/$name"
  echo "installed $name  <- $1/$2"
}

fetch nateherkai/scroll-craft              75d81f74e83692add18cd7a8a8e078b8a887a579
fetch mattpocock/skills                    c31e1691f9d22911b0819d8bf8e4624fdf190a9f
fetch anthropics/skills                    c82f95bc9d46711013adb11f692bcd915f559ce0
fetch pbakaus/impeccable                   2c8eadfe116fd49e53ac8bc7e0b90495758335e5
fetch vercel-labs/agent-skills             5a37a6329fbad3666c3207392a6a7c0110e92efb

# Retired (impeccable leads design now; they interfered with it). Remove stale copies on re-run.
rm -rf "$DEST/ui-ux-pro-max" "$DEST/frontend-design"

install_skill nateherkai/scroll-craft              plugins/nateherk-design/skills/scroll-craft
install_skill mattpocock/skills                    skills/productivity/grill-me
install_skill mattpocock/skills                    skills/productivity/grilling   # grill-me delegates to this
install_skill anthropics/skills                    skills/webapp-testing
install_skill pbakaus/impeccable                   .claude/skills/impeccable
install_skill vercel-labs/agent-skills             skills/web-design-guidelines
install_skill vercel-labs/agent-skills             skills/react-best-practices vercel-react-best-practices  # react-review wraps this

# Project-owned skills live in ./harness/skills (versioned with the repo) and are copied as-is.
for s in "$ROOT"/harness/skills/*/; do
  name="$(basename "$s")"
  rm -rf "$DEST/$name"
  cp -R "$s" "$DEST/$name"
  echo "installed $name  <- harness/skills/$name"
done

# baseline-ui (ibelick/ui-skills) is NOT in that GitHub repo; it is served from the ui-skills.com
# registry. Add it manually once reviewed:  .claude/skills/baseline-ui/SKILL.md

echo "Done. Skills in $DEST:"; ls "$DEST"
