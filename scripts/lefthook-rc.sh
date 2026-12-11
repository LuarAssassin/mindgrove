em_top="$(git rev-parse --show-toplevel 2>/dev/null)" || em_top=""
em_lefthook="${em_top:+$em_top/node_modules/lefthook/bin/index.js}"

em_pick() {
  for em_candidate in "$@"; do
    if [ -f "$em_candidate" ]; then
      em_lefthook="$em_candidate"
      return 0
    fi
  done
  return 1
}

case "$(uname -s 2>/dev/null)" in
  MINGW* | MSYS* | CYGWIN*)
    if [ -n "$em_top" ]; then
      case "$(uname -m 2>/dev/null)" in
        aarch64 | arm64) em_arch="arm64" ;;
        x86_64 | amd64) em_arch="x64" ;;
        *) em_arch="*" ;;
      esac
      em_pick "$em_top"/node_modules/lefthook-windows-"$em_arch"/bin/lefthook.exe ||
        em_pick "$em_top"/node_modules/.bun/lefthook-windows-"$em_arch"@*/node_modules/lefthook-windows-"$em_arch"/bin/lefthook.exe ||
        em_pick "$em_top"/node_modules/lefthook-windows-*/bin/lefthook.exe ||
        em_pick "$em_top"/node_modules/.bun/lefthook-windows-*/node_modules/lefthook-windows-*/bin/lefthook.exe ||
        em_pick "$em_top/node_modules/.bin/lefthook.exe" ||
        true
      unset em_arch
    fi
    ;;
esac

unset -f em_pick
unset em_candidate em_top

if [ ! -f "$em_lefthook" ]; then
  echo "every-mind: lefthook is missing in this worktree; run bun install at repo root." >&2
  exit 1
fi
export LEFTHOOK_BIN="$em_lefthook"
unset em_lefthook
