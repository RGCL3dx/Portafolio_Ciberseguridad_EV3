# 09 · Runbook de operación

## 1. Requisitos

- Docker Engine 24+ con Compose v2.
- Node.js 24+ (solo para scripts locales).
- 4 GB de RAM (8 GB si se ejecuta Jenkins).
- Puertos libres: `3000`, `3001`, `9090`, `8080`.

## 2. Primer arranque

```bash
# 1. Secretos locales
./scripts/setup-env.sh          # Linux/macOS
.\scripts\setup-env.ps1         # Windows PowerShell

# 2. Stack
docker compose up -d --build

# 3. Verificación
node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 120
node scripts/smoke-test.mjs
```

Credenciales:

- Grafana: `admin` / `GRAFANA_ADMIN_PASSWORD` (en `.env`).
- Admin de la API: `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (en `.env`).

## 3. Operación diaria

| Tarea | Comando |
|-------|---------|
| Ver estado | `docker compose ps` |
| Ver logs | `docker compose logs -f --tail=100` |
| Reiniciar API | `docker compose restart app` |
| Recargar Prometheus | `curl -X POST http://127.0.0.1:9090/-/reload` |
| Smoke test | `node scripts/smoke-test.mjs` |
| Métricas | `curl -fsS http://127.0.0.1:3000/metrics` |
| Salud BD | `curl -fsS http://127.0.0.1:3000/readyz` |
| Detener | `docker compose down` |
| Detener y borrar datos | `docker compose down -v` |

## 4. Despliegue

### 4.1 Por Jenkins

1. Job `securenotes-cicd`.
2. **Build with Parameters**.
3. `DEPLOY_STACK=true`, `RUN_DAST=true`, `ZAP_MODE=baseline`.
4. Revisar Stage View y artefactos.

### 4.2 Manual controlado

```bash
git pull --ff-only
docker compose build app
docker compose up -d app
node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 120
node scripts/smoke-test.mjs
node scripts/zap-scan.mjs baseline
```

### 4.3 Rollback

```bash
# Volver a la imagen anterior etiquetada
docker tag securenotes-api:local securenotes-api:failed
docker compose up -d --build app
```

Si el fallo es de datos:

```bash
docker compose down
# restaurar el volumen o el archivo SQLite desde respaldo
docker compose up -d
```

## 5. Respuesta a incidentes

```text
1. Detectar      → alerta Prometheus / panel Grafana
2. Triar         → security_events_total por type y severity
3. Correlacionar → logs de app + audit_log
4. Contener      → rate limit, bloqueo de IP, rotación de secretos
5. Erradicar     → corrección + prueba de regresión
6. Recuperar     → pipeline con gates en verde
7. Documentar    → docs/05-monitorizacion.md y 07-trazabilidad.md
```

### 5.1 Fuerza bruta

```bash
curl -fsS 'http://127.0.0.1:9090/api/v1/query?query=rate(auth_attempts_total{result="failure"}[5m])'
docker compose logs app | Select-String "login_failed"
```

Acciones: confirmar `429`, bloquear IP en el proxy, revisar si hubo éxito tras
los fallos.

### 5.2 Posible fuga de secreto

1. Revocar el secreto comprometido.
2. Regenerar `.env` con `setup-env.* -Force`.
3. Reiniciar el stack.
4. Revisar `audit_log` y logs de acceso.
5. Registrar el incidente y la causa raíz.

### 5.3 Caída del servicio

```bash
docker compose ps
docker compose logs --tail=200 app
curl -fsS http://127.0.0.1:3000/healthz
```

Si el healthcheck falla, revisar variables obligatorias (`JWT_SECRET`,
`GRAFANA_ADMIN_PASSWORD`) y espacio en disco.

## 6. Respaldos

| Dato | Ubicación | Frecuencia |
|------|-----------|------------|
| SQLite | volumen `securenotes_data` (`/app/data/securenotes.db`) | Diaria |
| Prometheus | volumen `prometheus_data` | Semanal |
| Grafana | volumen `grafana_data` | Semanal |
| Configuración | repositorio Git | Cada cambio |

```bash
docker run --rm -v securenotes_securenotes_data:/data -v "$PWD/backup:/backup" \
  alpine tar czf /backup/securenotes-$(date +%F).tar.gz -C /data .
```

## 7. Mantenimiento

| Tarea | Frecuencia |
|-------|------------|
| Revisar PR de Dependabot | Semanal |
| Rotar JWT/CSRF | 90 días |
| Revisar alertas y dashboard | Diario |
| Ejecutar ZAP full en staging | Antes de release |
| Actualizar imágenes base | Mensual |
| Revisar retención de Prometheus | Trimestral |

## 8. Solución de problemas

| Síntoma | Causa | Acción |
|---------|-------|--------|
| `JWT_SECRET must be set` | `.env` ausente | Ejecutar `setup-env` |
| App reinicia en bucle | Healthcheck falla | `docker compose logs app` |
| Grafana sin datos | Prometheus caído o target DOWN | Revisar `docker compose ps` y `/api/v1/targets` |
| ZAP no genera reporte | App no responde | `curl /healthz`, revisar red |
| `permission denied` socket Docker | GID incorrecto | Ajustar `DOCKER_GID` |
| `429` inesperado | Rate limit | Esperar ventana o revisar umbral |
| Jenkins no ve el job | JCasC no aplicado | Revisar logs de arranque |

## 9. Contactos y responsables

| Rol | Responsable |
|-----|-------------|
| Seguridad de aplicación | Equipo SecureDev |
| CI/CD | Equipo DevSecOps |
| Operación | Equipo de plataforma |
| Reporte de vulnerabilidades | `security@securenotes.local` |

## 10. Checklist de cierre

- [ ] `docker compose ps` muestra todo `Up (healthy)`.
- [ ] `/healthz`, `/readyz` y `/metrics` responden.
- [ ] Prometheus tiene el target `securenotes` en `up`.
- [ ] Grafana muestra el dashboard `securenotes-security`.
- [ ] Smoke test en verde.
- [ ] ZAP baseline sin hallazgos altos/medios/bajos.
- [ ] `npm audit` = 0.
- [ ] Pipeline Jenkins en `SUCCESS`.
