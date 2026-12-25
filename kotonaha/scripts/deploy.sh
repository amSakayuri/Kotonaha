#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
umask 077
config=.env.deploy

fail() {
  echo "$*" >&2
  exit 1
}

init_config() {
  local origin=$1 password auth_secret subscription_secret
  [[ $origin =~ ^https://[a-z0-9.-]+(:[0-9]+)?$ ]] || fail "请使用 HTTPS 站点地址，例如 https://blog.example.com"
  password=$(openssl rand -hex 32)
  auth_secret=$(openssl rand -hex 32)
  subscription_secret=$(openssl rand -hex 32)
  (
    set -C
    cat > "$config" <<EOF
PUBLIC_SITE_URL=$origin
POSTGRES_PASSWORD=$password
BETTER_AUTH_SECRET=$auth_secret
SUBSCRIPTION_SECRET=$subscription_secret
BLOG_NAME=Kotonaha
GISCUS_REPO=
GISCUS_CATEGORY=Announcements
MEILISEARCH_URL=
MEILISEARCH_API_KEY=
EOF
  )
  echo "已创建 $config，请将密钥另存到安全位置。"
}

compose() {
  docker compose -p kotonaha --env-file "$config" -f compose.yaml "$@"
}

check_sources() {
  local path
  for path in app/layout.tsx 'app/(site)/page.tsx' app/admin/page.tsx \
    components/markdown.tsx lib/api/public.ts server/index.mts prisma/schema.prisma \
    scripts/giscus.ts scripts/admin-create.mts Dockerfile .dockerignore compose.yaml; do
    [[ -f $path ]] || fail "缺少 $PWD/$path，请同步完整的 kotonaha/ 应用目录，检查文件名大小写后重试。"
  done
}

backup() {
  local file
  mkdir -p backups
  file=$(mktemp "backups/$(date -u +%Y%m%dT%H%M%SZ)-XXXXXXXX")
  if compose exec -T db pg_dump -U kotonaha -d kotonaha -Fc > "$file" &&
     compose exec -T db pg_restore --list < "$file" > /dev/null; then
    mv "$file" "$file.dump"
    echo "已备份数据库到 $file.dump"
  else
    echo "备份或校验失败，临时文件为 $file。" >&2
    return 1
  fi
}

deploy() {
  compose build --pull api
  compose run --no-deps --rm -T api node --input-type=module -e '
    import { readServerConfig } from "./dist/server/config.mjs";
    readServerConfig();
  '
  compose up -d --wait --wait-timeout 120 --no-recreate db
  # Verify the configured password against the existing volume before downtime.
  compose run --no-deps --rm -T api node --input-type=module -e '
    import { Client } from "pg";
    const db = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
    await db.connect();
    await db.end();
  '
  compose stop web api
  trap 'echo "发布中断，请检查服务状态和备份。恢复步骤见 docs/deployment.md。" >&2' ERR
  backup
  compose run --no-deps --rm -T api pnpm db:migrate
  compose up -d --no-deps --no-build --pull never --wait --wait-timeout 120 api
  compose up -d --no-deps --no-build --pull never --wait --wait-timeout 120 web
  curl -fsS --max-time 15 http://127.0.0.1:3000/api/v1/home -o /dev/null
  curl -fsS --max-time 15 http://127.0.0.1:3000/admin/login -o /dev/null
  echo "发布完成。首次部署请运行 bash scripts/deploy.sh admin 初始化管理员。"
}

action=${1:-deploy}
case "$action" in
  init)
    [[ $# == 2 ]] || fail "用法：bash scripts/deploy.sh init https://blog.example.com"
    init_config "$2"
    exit 0 ;;
  deploy|backup|admin|status|logs|check) ;;
  *) fail "用法：bash scripts/deploy.sh [init HTTPS地址|check|deploy|admin|backup|status|logs]" ;;
esac
[[ $# -le 1 ]] || fail "参数过多。"
if [[ $action == check || $action == deploy ]]; then
  check_sources
fi
[[ -f $config ]] || fail "请先运行 bash scripts/deploy.sh init https://你的域名"
for tool in docker flock curl; do
  command -v "$tool" > /dev/null || fail "缺少命令 $tool"
done
unset POSTGRES_PASSWORD BETTER_AUTH_SECRET PUBLIC_SITE_URL SUBSCRIPTION_SECRET BLOG_NAME
unset GISCUS_REPO GISCUS_CATEGORY MEILISEARCH_URL MEILISEARCH_API_KEY MEILISEARCH_INDEX API_TRUST_PROXY
docker compose version
compose config --quiet
case "$action" in
  status) compose ps -a ;;
  logs) compose logs --tail 100 -f ;;
  check) docker info > /dev/null ;;
  *)
    # update.sh 已在拉取代码前锁定配置，沿用同一文件描述符。
    if [[ ! /dev/fd/9 -ef $config ]]; then
      exec 9< "$config"
    fi
    flock -n 9 || fail "已有部署或维护操作在执行。"
    case "$action" in
      deploy) deploy ;;
      backup) backup ;;
      admin) compose exec api pnpm exec tsx scripts/admin-create.mts ;;
    esac ;;
esac
