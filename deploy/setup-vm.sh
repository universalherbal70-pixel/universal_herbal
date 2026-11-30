#!/usr/bin/env bash
# Runs on the Ubuntu VM after the project files have been copied to /opt/universal-herbal.
set -euo pipefail

PUBLIC_HOST="${1:?usage: setup-vm.sh <public-host>}"
APP_DIR=/opt/universal-herbal

install_docker() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    return
  fi
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y docker.io docker-compose-v2 openssl curl ca-certificates
  systemctl enable --now docker
}

cd "$APP_DIR"
install_docker

umask 077
if [ ! -f deploy/.env.gcp ]; then
  PG_PASSWORD="$(openssl rand -hex 24)"
  JWT_SECRET="$(openssl rand -hex 48)"
  cat > deploy/.env.gcp <<EOF
POSTGRES_PASSWORD=${PG_PASSWORD}
JWT_SECRET=${JWT_SECRET}
PUBLIC_HOST=${PUBLIC_HOST}
PUBLIC_URL=https://${PUBLIC_HOST}
EOF
fi

COMPOSE=(docker compose --env-file deploy/.env.gcp -f deploy/docker-compose.gcp.yml)

echo "==> Starting databases and Redis"
"${COMPOSE[@]}" up -d db mongo redis

echo "==> Applying Prisma migrations"
"${COMPOSE[@]}" run --rm api npm exec --workspace=@herbal/api -- prisma migrate deploy --schema=prisma/schema.prisma

echo "==> Building and starting API, worker, web and Caddy"
"${COMPOSE[@]}" up -d --build api worker web caddy

echo
echo "==> Containers"
"${COMPOSE[@]}" ps
echo
echo "Live link: https://${PUBLIC_HOST}"
