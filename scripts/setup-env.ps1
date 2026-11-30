# Genera un archivo .env local con secretos aleatorios.
# Uso: .\scripts\setup-env.ps1 [-Force]
param(
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $root '.env'

if ((Test-Path $envPath) -and -not $Force) {
  Write-Host "El archivo .env ya existe. Use -Force para sobrescribirlo."
  exit 0
}

function New-Secret([int]$bytes) {
  $buffer = New-Object byte[] $bytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $rng.GetBytes($buffer)
  } finally {
    $rng.Dispose()
  }
  return [Convert]::ToBase64String($buffer).Replace('+', '-').Replace('/', '_').TrimEnd('=')
}

function New-StrongPassword {
  $raw = (New-Secret 32) -replace '[^A-Za-z0-9]', ''
  return ($raw + 'aA1!')
}

$jwtSecret = New-Secret 48
$csrfSecret = New-Secret 32
$adminPassword = New-StrongPassword
$grafanaPassword = New-StrongPassword
$jenkinsPassword = New-StrongPassword

$content = @"
# Archivo generado automáticamente por scripts/setup-env.ps1
# No versionar. Contiene secretos locales.
NODE_ENV=production
JWT_SECRET=$jwtSecret
CSRF_SECRET=$csrfSecret
DB_PATH=/app/data/securenotes.db
CORS_ORIGINS=http://localhost:3000
COOKIE_SECURE=false
TRUST_PROXY=false
RATE_LIMIT_ENABLED=true
LOG_LEVEL=info
SEED_ADMIN_EMAIL=admin@securenotes.local
SEED_ADMIN_PASSWORD=$adminPassword
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=$grafanaPassword
JENKINS_ADMIN_ID=admin
JENKINS_ADMIN_PASSWORD=$jenkinsPassword
"@

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($envPath, $content, $utf8NoBom)
Write-Host "Archivo .env creado en $envPath"
Write-Host "Guarde las credenciales de administrador y Grafana en un gestor de secretos."
