# 10 · Verificación local y evidencia de ejecución

Documento generado a partir de ejecuciones reales el **30 de noviembre de 2026**
en Windows 11 con Docker Desktop.

## 1. Entorno

| Componente | Versión |
|------------|---------|
| Node.js | v25.7.0 (scripts locales) |
| npm | 11.10.1 |
| Docker | 29.2.1 |
| Docker Compose | v5.0.2 |
| Imagen app | `node:24-alpine` |
| Prometheus | `v3.1.0` |
| Grafana | `11.5.2` |
| OWASP ZAP | `ghcr.io/zaproxy/zaproxy:stable` |

## 2. Verificación completa (`node scripts/verify.mjs`)

```text
$ npm --prefix app run lint
> securenotes-api@1.0.0 lint
> eslint . --max-warnings 0
(sin errores ni warnings)

ℹ tests 25
ℹ suites 3
ℹ pass 25
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0

ℹ all files | 93.77 | 76.44 | 90.53

$ npm --prefix app audit --json
Auditoría de dependencias: 0 críticas, 0 altas, 0 medias, 0 bajas
[OK] No hay vulnerabilidades HIGH/CRITICAL sin justificar.

[OK] Verificación local completada.
```

Umbrales configurados en `app/package.json`:

- Líneas ≥ 80% → obtenido **93.77%**.
- Ramas ≥ 60% → obtenido **76.44%**.
- Funciones ≥ 80% → obtenido **90.53%**.

## 3. Cobertura por archivo

| Archivo | Líneas | Ramas | Funciones |
|---------|--------|-------|-----------|
| `app.js` | 83.54 | 73.08 | 66.67 |
| `config.js` | 92.00 | 30.43 | 100.00 |
| `db.js` | 86.89 | 66.67 | 50.00 |
| `logger.js` | 100.00 | 100.00 | 100.00 |
| `metrics.js` | 100.00 | 100.00 | 100.00 |
| `middleware/auth.js` | 96.30 | 90.00 | 100.00 |
| `middleware/csrf.js` | 100.00 | 87.50 | 100.00 |
| `middleware/errors.js` | 87.25 | 66.67 | 100.00 |
| `middleware/validate.js` | 94.44 | 90.00 | 100.00 |
| `routes/admin.js` | 97.14 | 80.00 | 100.00 |
| `routes/auth.js` | 100.00 | 100.00 | 100.00 |
| `routes/notes.js` | 100.00 | 100.00 | 100.00 |
| `routes/tools.js` | 92.06 | 75.00 | 80.00 |
| `security/audit.js` | 92.98 | 66.67 | 100.00 |
| `security/text.js` | 100.00 | 50.00 | 100.00 |
| **Total** | **93.77** | **76.44** | **90.53** |

## 4. Auditoría de dependencias

### 4.1 Legacy

```text
total: 12  (critical: 2, high: 7, low: 3)
```

Guardado en `reports/dependency/legacy-audit.json`.

### 4.2 Aplicación segura

```text
0 críticas, 0 altas, 0 medias, 0 bajas
```

Guardado en `reports/dependency/app-audit.json`.

## 5. Stack Docker

```text
NAME                     IMAGE                    STATUS                        PORTS
securenotes-app          securenotes-api:local    Up (healthy)                  0.0.0.0:3000->3000/tcp
securenotes-prometheus   prom/prometheus:v3.1.0   Up                            0.0.0.0:9090->9090/tcp
securenotes-grafana      grafana/grafana:11.5.2   Up                            0.0.0.0:3001->3000/tcp
```

## 6. Smoke test

```text
[OK] Salud y cabeceras de seguridad
[OK] Readiness de la base de datos
[OK] Endpoint de métricas Prometheus
[OK] Token CSRF emitido
[OK] Registro de usuario
[OK] Login y cookie de sesión
[OK] Creación de nota autenticada
[OK] Listado de notas del propietario
[OK] Sesión válida en /api/auth/me

Smoke test completado correctamente.
```

Comando:

```bash
SMOKE_BASE_URL=http://127.0.0.1:3000 node scripts/smoke-test.mjs
```

## 7. Prometheus

Targets:

```text
prometheus | http://localhost:9090/metrics | up
securenotes | http://app:3000/metrics       | up
```

Consulta `rate(auth_attempts_total[5m])` devuelve series con etiquetas
`instance="app:3000"`, `job="securenotes"` y `service="securenotes-api"`.

## 8. Grafana

```text
Grafana: ok / 11.5.2
Dashboards:
  - SecureNotes (carpeta)
  - SecureNotes — Seguridad y Operación (uid securenotes-security)
```

## 9. Tráfico de demostración

```text
login de demostración: HTTP 200
path traversal bloqueado: HTTP 400
command injection bloqueado: HTTP 400
login fallido 1: HTTP 401
login fallido 2: HTTP 401
login fallido 3: HTTP 401
login fallido 4: HTTP 401
login fallido 5: HTTP 401
login fallido 6: HTTP 429
notas sin sesión: HTTP 401
login sin CSRF: HTTP 403
recurso inexistente: HTTP 404

Tráfico de demostración generado.
```

Métricas resultantes:

```text
auth_attempts_total{result="success"} 1
auth_attempts_total{result="failure"} 5
rate_limit_hits_total{scope="login"} 1
security_events_total{type="user_registered",severity="info"} 1
security_events_total{type="login_success",severity="info"} 1
security_events_total{type="path_traversal_blocked",severity="warn"} 1
security_events_total{type="login_failed",severity="warn"} 5
security_events_total{type="rate_limit_exceeded",severity="warn"} 1
security_events_total{type="csrf_rejected",severity="warn"} 1
auth_active_sessions 1
```

## 10. OWASP ZAP baseline

```text
FAIL-NEW: 0   FAIL-INPROG: 0   WARN-NEW: 0   WARN-INPROG: 0
INFO: 0       IGNORE: 1       PASS: 67
OWASP ZAP: 0 altas, 0 medias, 0 bajas, 1 informativas
[OK] ZAP no reporta hallazgos de riesgo Alto.
```

El hallazgo informativo corresponde a la regla 10049 (*Non-Storable Content*),
ignorada con justificación en `zap/rules.tsv`.

## 11. Pruebas sobre la línea base vulnerable

### 11.1 Explotación controlada

```text
[VULNERABLE] CORS permisivo (CWE-942): Access-Control-Allow-Origin: *
[VULNERABLE] XSS reflejado (CWE-79): El cuerpo contiene el script sin escapar (HTTP 200)
[VULNERABLE] Path traversal (CWE-22): Se obtuvo package.json fuera del directorio permitido (HTTP 200)
[VULNERABLE] SSRF (CWE-918): El servidor accedió a un recurso interno (HTTP 200)
[VULNERABLE] Command injection (CWE-78): Se ejecutó "echo ZAP_INJECTED" en el servidor (HTTP 200)
[NO REPRODUCIDO] JWT alg=none (CWE-347): Token sin firma procesado con HTTP 500
[VULNERABLE] Prototype pollution (CWE-1321): El endpoint procesa configuraciones con __proto__ (HTTP 200)

Resumen: 6/7 vulnerabilidades reproducidas en la línea base.
```

Comando:

```bash
docker build -t securenotes-legacy:local legacy/vulnerable-app
docker run -d --name securenotes-legacy --network securenotes_securenet \
  -p 127.0.0.1:3200:3001 securenotes-legacy:local
LEGACY_BASE_URL=http://127.0.0.1:3200 \
LEGACY_INTERNAL_URL=http://127.0.0.1:3001 \
node scripts/legacy-exploit-demo.mjs
```

### 11.2 ZAP baseline sobre el código vulnerable

```text
FAIL-NEW: 0   FAIL-INPROG: 0   WARN-NEW: 4   WARN-INPROG: 0
INFO: 0       IGNORE: 1       PASS: 63
OWASP ZAP: 0 altas, 2 medias, 2 bajas, 1 informativas
```

Artefactos en `reports/zap-legacy/`.

### 11.3 Caída por promesa no capturada

Al invocar `/api/fetch` con un destino inalcanzable, el proceso legacy termina:

```text
Error: connect ECONNREFUSED 127.0.0.1:3200
  code: 'ECONNREFUSED',
  ...
Node.js v24.22.3
```

Clasificado como CWE-248 y corregido en la versión segura.

## 12. Comandos de reproducción

```bash
# Entorno
./scripts/setup-env.sh

# Verificación
node scripts/verify.mjs

# Stack
docker compose up -d --build
node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 120

# Pruebas funcionales
node scripts/smoke-test.mjs
node scripts/generate-demo-traffic.mjs

# Seguridad dinámica
node scripts/zap-scan.mjs baseline

# Observabilidad
curl -fsS http://127.0.0.1:3000/metrics
curl -fsS http://127.0.0.1:9090/api/v1/targets
```

## 13. Limitaciones de la verificación local

- Jenkins no se ejecutó en este equipo porque requiere el socket Docker en
  Linux/WSL2; su configuración se validó con `docker compose config` y análisis
  de sintaxis.
- El escaneo ZAP **full** (activo) no se ejecutó contra producción por política;
  debe ejecutarse solo en staging.
- Las capturas de pantalla deben tomarlas el estudiante en su entorno para el
  informe final (ver `docs/evidencias/README.md`).
