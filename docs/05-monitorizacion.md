# 05 · Monitorización con Prometheus y Grafana

## 1. Objetivo

Detectar en tiempo cercano al real:

- Caídas o degradación del servicio.
- Intentos de fuerza bruta y bloqueos por rate limiting.
- Intentos de CSRF, IDOR, path traversal y otros abusos.
- Errores 5xx y latencia anómala.
- Estado de la base de datos y de los targets de Prometheus.

## 2. Arquitectura de observabilidad

```mermaid
flowchart LR
  APP[SecureNotes API<br/>/metrics] -->|scrape 15s| P[Prometheus 3]
  P -->|PromQL| G[Grafana 11]
  P -->|alert rules| A[Alertas]
  G --> D[Dashboard SecureNotes]
```

| Servicio | Imagen | Puerto host | Configuración |
|----------|--------|-------------|---------------|
| `prometheus` | `prom/prometheus:v3.1.0` | `9090` | `monitoring/prometheus/` |
| `grafana` | `grafana/grafana:11.5.2` | `3001` | `monitoring/grafana/` |
| `app` | `securenotes-api:local` | `3000` | `/metrics` |

Prometheus y Grafana solo se publican en `127.0.0.1`/localhost mediante Docker
Compose y viven en una red interna (`securenet`).

## 3. Métricas expuestas por la API

| Métrica | Tipo | Etiquetas | Uso |
|---------|------|-----------|-----|
| `http_requests_total` | Counter | `method`, `route`, `status` | Tráfico y errores |
| `http_request_duration_seconds` | Histogram | `method`, `route`, `status` | Latencia p50/p95 |
| `auth_attempts_total` | Counter | `result` (`success`/`failure`) | Fuerza bruta |
| `rate_limit_hits_total` | Counter | `scope` | Abuso y bloqueos |
| `security_events_total` | Counter | `type`, `severity` | Eventos de seguridad |
| `auth_active_sessions` | Gauge | — | Sesiones emitidas |
| `nodejs_*` | Varios | — | CPU, memoria, event loop, GC |

Diseño: se usa la **ruta de plantilla** (`req.route.path`) y no la URL cruda, para
evitar alta cardinalidad. No se incluyen emails, tokens ni datos personales.

### 3.1 Eventos de seguridad registrados

| `type` | `severity` | Origen |
|--------|------------|--------|
| `user_registered` | info | Registro exitoso |
| `login_success` | info | Login correcto |
| `login_failed` | warn | Credenciales inválidas |
| `rate_limit_exceeded` | warn | Bloqueo por rate limiting |
| `csrf_rejected` | warn | Token CSRF ausente o inválido |
| `authz_denied` | warn | Acceso a recurso ajeno o rol insuficiente |
| `path_traversal_blocked` | warn | Intento de salir del directorio |
| `command_injection_blocked` | warn | Host inválido en lookup |
| `admin_audit_viewed` | info | Consulta de auditoría |

## 4. Dashboard de Grafana

Provisionado automáticamente en la carpeta **SecureNotes**:

- UID: `securenotes-security`
- Título: `SecureNotes — Seguridad y Operación`
- Fuente: Prometheus (`monitoring/grafana/provisioning/datasources/prometheus.yml`)

Paneles principales:

| Panel | Consulta | Interpretación |
|-------|----------|----------------|
| Disponibilidad | `up{job="securenotes"}` | 1 = servicio arriba |
| Peticiones por estado | `sum by (status) (rate(http_requests_total[5m]))` | Tráfico y errores |
| Latencia p95 | `histogram_quantile(0.95, ...)` | Degradación |
| Intentos de login | `rate(auth_attempts_total[5m])` | Fuerza bruta |
| Bloqueos por rate limit | `rate(rate_limit_hits_total[5m])` | Abuso |
| Eventos de seguridad | `sum by (type) (rate(security_events_total[5m]))` | Ataques y rechazos |
| Sesiones activas | `auth_active_sessions` | Actividad |
| Memoria / CPU | `nodejs_*` | Salud del proceso |

## 5. Reglas de alerta

Definidas en [`monitoring/prometheus/alerts.yml`](../monitoring/prometheus/alerts.yml):

| Alerta | Expresión | Para | Severidad |
|--------|-----------|------|-----------|
| `SecureNotesDown` | `up{job="securenotes"} == 0` | 1m | critical |
| `HighErrorRate` | 5xx / total > 5% | 5m | critical |
| `BruteForceSuspected` | fallos de login > 0.5/s | 2m | warning |
| `RateLimitSpike` | bloqueos > 1/s | 5m | warning |
| `SecurityEventSpike` | eventos warn+ > 2/s | 5m | warning |
| `HighLatencyP95` | p95 > 1s | 10m | warning |
| `CsrfOrAuthzFailures` | CSRF/IDOR/traversal > 0.2/s | 5m | warning |

## 6. Evidencia real de funcionamiento

### 6.1 Contenedores

```text
NAME                     IMAGE                    STATUS
securenotes-app          securenotes-api:local    Up (healthy)
securenotes-prometheus   prom/prometheus:v3.1.0   Up
securenotes-grafana      grafana/grafana:11.5.2   Up
```

### 6.2 Targets de Prometheus

```text
prometheus | http://localhost:9090/metrics | up
securenotes | http://app:3000/metrics       | up
```

### 6.3 Dashboard provisionado

```text
Grafana: ok / 11.5.2
Dashboards:
  - SecureNotes (carpeta)
  - SecureNotes — Seguridad y Operación (uid securenotes-security)
```

### 6.4 Métricas tras generar tráfico de demostración

Salida real de `/metrics`:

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

### 6.5 Consulta PromQL

```text
rate(auth_attempts_total[5m])
→ success = 0, failure = 0 (ventana sin tráfico reciente)
```

El target responde con las etiquetas `instance="app:3000"`, `job="securenotes"` y
`service="securenotes-api"`, confirmando el scrape correcto.

## 7. Generación de tráfico para demostración

```bash
node scripts/generate-demo-traffic.mjs
```

El script produce, contra **staging**:

1. Registro y login de un usuario de demostración.
2. Intento de path traversal (`../../etc/passwd`).
3. Intento de command injection (`127.0.0.1; whoami`).
4. Seis logins fallidos consecutivos (el sexto recibe `429`).
5. Acceso sin sesión y login sin token CSRF.

Resultado real:

```text
login de demostración: HTTP 200
path traversal bloqueado: HTTP 400
command injection bloqueado: HTTP 400
login fallido 1..5: HTTP 401
login fallido 6: HTTP 429
notas sin sesión: HTTP 401
login sin CSRF: HTTP 403
recurso inexistente: HTTP 404
```

> **Solo para staging.** No ejecutar contra producción: provoca bloqueos de
> rate limiting y eventos de auditoría.

## 8. Procedimiento ante incidentes

1. **Detectar:** alerta de Prometheus o panel en rojo en Grafana.
2. **Triar:** revisar `security_events_total` por `type` y `severity`.
3. **Correlacionar:** `docker compose logs app` y tabla `audit_log`.
4. **Contener:**
   - Fuerza bruta: confirmar rate limiting y bloquear IP en el proxy.
   - CSRF/IDOR: revisar tokens y ownership; rotar secretos si hay sospecha.
   - Caída: reiniciar el servicio y revisar healthcheck.
5. **Erradicar:** corregir la causa, agregar prueba de regresión.
6. **Recuperar:** desplegar por pipeline con todos los gates en verde.
7. **Documentar:** registrar el incidente en este documento y en
   `docs/07-trazabilidad.md`.

### 8.1 Ejemplo de registro de incidente

| Campo | Ejemplo |
|-------|---------|
| ID | INC-2026-001 |
| Fecha | 2026-11-30 |
| Detección | `BruteForceSuspected` en Prometheus |
| Evidencia | `auth_attempts_total{result="failure"}` en aumento |
| Acción | Rate limiting confirmado; IP bloqueada en proxy |
| Estado | Cerrado |
| Mejora | Ajuste de umbral y prueba de regresión |

## 9. Operación

```bash
# Levantar observabilidad
docker compose up -d prometheus grafana

# Ver logs
docker compose logs -f app prometheus grafana

# Recargar reglas de Prometheus
curl -X POST http://127.0.0.1:9090/-/reload

# Validar configuración
docker compose config
```

## 10. Retención y capacidad

- Prometheus conserva 15 días por defecto (`--storage.tsdb.retention.time`).
- El volumen `prometheus_data` persiste entre reinicios.
- Para retención mayor, ajustar el flag y el tamaño del volumen.
- Grafana usa `grafana_data` para dashboards y usuarios locales.
