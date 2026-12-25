#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail() {
  echo "$*" >&2
  exit 1
}

update() {
  local mode=${1:-} changes current target path
  case "$mode" in
    -h|--help)
      echo "用法：bash scripts/update.sh [--check|--redeploy]"
      echo "从 origin/main 快进更新并部署。--check 仅检查，--redeploy 在版本相同时也部署。"
      return ;;
    ''|--check|--redeploy) ;;
    *) fail "未知参数，请运行 bash scripts/update.sh --help" ;;
  esac
  [[ $# -le 1 ]] || fail "参数过多。"
  [[ $(git rev-parse --show-prefix) == kotonaha/ ]] ||
    fail "请在完整的 Kotonaha Git 克隆中运行，源码压缩包不含 Git 历史。"
  [[ $(git branch --show-current) == main ]] || fail "仅允许更新 main 分支。"
  if [[ $mode != --check ]]; then
    [[ -f .env.deploy ]] || fail "缺少 .env.deploy，请先配置生产环境。"
    command -v flock >/dev/null || fail "缺少 flock，请安装 util-linux。"
    exec 9< .env.deploy
    flock -n 9 || fail "已有部署或维护操作在执行。"
  fi

  changes=$(git status --porcelain --untracked-files=normal)
  [[ -z $changes ]] || fail "工作区有本地改动，已停止更新。请检查 git status。"
  git fetch --no-tags origin refs/heads/main
  current=$(git rev-parse HEAD)
  target=$(git rev-parse --verify 'FETCH_HEAD^{commit}')
  git merge-base --is-ancestor "$current" "$target" ||
    fail "本地 main 领先或已分叉，无法快进更新。"
  for path in .env.deploy backups; do
    if git cat-file -e "$target:kotonaha/$path" 2>/dev/null; then
      fail "远端版本包含生产文件 $path，已停止更新。"
    fi
  done
  for path in scripts/deploy.sh scripts/update.sh compose.yaml Dockerfile .dockerignore; do
    git cat-file -e "$target:kotonaha/$path" || fail "远端缺少 $path，无法部署。"
  done

  if [[ $current == "$target" ]]; then
    echo "代码已是最新版本 ${current:0:12}。"
    [[ $mode == --redeploy ]] || return 0
  else
    echo "更新 ${current:0:12} → ${target:0:12}"
    git log --oneline -10 "$current..$target"
    [[ $mode != --check ]] || return 0
    git merge --ff-only --no-overwrite-ignore "$target"
  fi

  echo "开始部署 ${target:0:12}。若部署失败，排查后可用 bash scripts/update.sh --redeploy 重试。"
  exec bash scripts/deploy.sh deploy
}

update "$@"
