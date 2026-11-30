#!/usr/bin/env bash
# Genera un archivo .env local con secretos aleatorios.
# Uso: ./scripts/setup-env.sh [--force]
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_PATH="$ROOT_DIR/.env"

if [[ -f "$ENV_PATH" && "${1:-}" != "--force" ]]; then
  echo "El archivo .env ya existe. Use --force para sobrescribirlo."
  exit 0
fi

gen_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 48 | tr '+/' '-_' | tr -d '=\n'
  else
    node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  fi
}

gen_password() {
  local raw
  raw="$(gen_secret | tr -dc 'A-Za-z0-9' | head -c 32)"
  printf '%saA1!' "$raw"
}

umask 077
cat > "$ENV_PATH" <<EOF
# Archivo generado automáticamente por scripts/setup-env.sh
# No versionar. Contiene secretos locales.
NODE_ENV=production
JWT_SECRET=$(gen_secret)
CSRF_SECRET=$(gen_secret)
DB_PATH=/app/data/securenotes.db
CORS_ORIGINS=http://localhost:3000
COOKIE_SECURE=false
TRUST_PROXY=false
RATE_LIMIT_ENABLED=true
LOG_LEVEL=info
SEED_ADMIN_EMAIL=admin@securenotes.local
SEED_ADMIN_PASSWORD=$(gen_password)
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=$(gen_password)
JENKINS_ADMIN_ID=admin
JENKINS_ADMIN_PASSWORD=$(gen_password)
EOF

echo "Archivo .env creado en $ENV_PATH"
echo "Guarde las credenciales de administrador y Grafana en un gestor de secretos."
