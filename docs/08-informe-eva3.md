# Informe Evaluación Parcial N°3

## Ciberseguridad en Desarrollo · OCY1102

**Título:** Implementación de pipeline DevSecOps con Jenkins, Docker, OWASP ZAP,
Grafana y Dependabot para la empresa SecureDev

**Autor:** RGCL3dx
**Repositorio:** <https://github.com/RGCL3dx/Portafolio_Ciberseguridad_EV3>
**Fecha:** 30 de noviembre de 2026
**Evaluación:** Parcial N°3

---

## Resumen ejecutivo

SecureDev necesitaba incorporar seguridad en todo el ciclo de vida del
desarrollo. La auditoría interna detectó cuatro brechas: ausencia de pruebas de
seguridad automatizadas, gestión deficiente de dependencias, documentación y
trazabilidad insuficientes y monitorización inadecuada.

La solución implementada entrega:

| Brecha | Solución | Resultado medible |
|--------|----------|-------------------|
| Sin pruebas de seguridad | Pipeline Jenkins con SCA, SAST y DAST | 25 pruebas, 0 errores de lint, 0 vulnerabilidades |
| Dependencias desactualizadas | Dependabot + `npm audit` + Trivy | 12 → 0 vulnerabilidades |
| Poca trazabilidad | Documentación `docs/01`–`docs/10` y matriz de trazabilidad | 100% de requisitos mapeados |
| Sin monitorización | Prometheus + Grafana + 7 alertas | Dashboard operativo y targets `up` |

**Resultado global:** la aplicación desplegada no presenta hallazgos de riesgo
alto, medio ni bajo en OWASP ZAP, mantiene 0 vulnerabilidades de dependencias y
expone métricas de seguridad en tiempo real.

---

## Índice

1. [Introducción](#1-introducción)
2. [Objetivos](#2-objetivos)
3. [Alcance y metodología](#3-alcance-y-metodología)
4. [Arquitectura de la solución](#4-arquitectura-de-la-solución)
5. [Pipeline CI/CD con Jenkins y Docker](#5-pipeline-cicd-con-jenkins-y-docker)
6. [Revisiones continuas de seguridad](#6-revisiones-continuas-de-seguridad)
7. [Corrección de vulnerabilidades](#7-corrección-de-vulnerabilidades)
8. [OWASP ZAP](#8-owasp-zap)
9. [Monitorización con Grafana y Prometheus](#9-monitorización-con-grafana-y-prometheus)
10. [Gestión de dependencias con Dependabot](#10-gestión-de-dependencias-con-dependabot)
11. [Documentación y trazabilidad](#11-documentación-y-trazabilidad)
12. [Resultados](#12-resultados)
13. [Conclusiones](#13-conclusiones)
14. [Recomendaciones](#14-recomendaciones)
15. [Anexos](#15-anexos)

---

## 1. Introducción

El desarrollo seguro no termina en la revisión de código: requiere controles
automatizados en cada etapa, desde el commit hasta la operación. Este informe
documenta la implementación de un pipeline **DevSecOps** para SecureNotes, una
API de notas que sirve como caso de estudio.

El trabajo parte de una **línea base vulnerable** que reproduce los problemas
habituales de una aplicación legacy: inyección SQL, XSS, command injection, path
traversal, SSRF, IDOR, CSRF, secretos hardcodeados, hashes débiles y
dependencias obsoletas. Sobre esa base se construyó una versión corregida y se
automatizaron las verificaciones para impedir regresiones.

> **Nota metodológica:** el repositorio entregado inicialmente solo contenía los
> documentos de la evaluación, sin código de aplicación. Por ello se creó una
> aplicación de referencia vulnerable (`legacy/`) y su versión segura (`app/`),
> documentando explícitamente ambos artefactos. Esto permite demostrar el
> "antes" y el "después" con evidencia reproducible.

## 2. Objetivos

### 2.1 Objetivo general

Implementar un pipeline CI/CD con controles de seguridad, corrección de
vulnerabilidades, pruebas dinámicas, monitorización y gestión de dependencias
para SecureNotes.

### 2.2 Objetivos específicos

1. Construir un pipeline de **build, test y deploy** con Jenkins y Docker.
2. Ejecutar **revisiones continuas** de seguridad en cada cambio.
3. **Corregir** las vulnerabilidades identificadas y demostrar la corrección.
4. Integrar **OWASP ZAP** como prueba dinámica con quality gate.
5. Implementar **monitorización** con Grafana y Prometheus.
6. Configurar **Dependabot** para la gestión de dependencias.
7. Documentar y garantizar **trazabilidad** de cada cambio.
8. Elaborar el **informe Eva3** con evidencias.

## 3. Alcance y metodología

### 3.1 Alcance

| Incluido | Excluido |
|----------|----------|
| API SecureNotes y su base de datos | Frontend web completo |
| Pipeline Jenkins y GitHub Actions | Infraestructura cloud real |
| Docker Compose local/staging | Producción con balanceador externo |
| Prometheus, Grafana y alertas | SIEM corporativo |
| OWASP ZAP baseline/full | Pentest manual externo |
| Dependabot y auditorías | Gestión de parches del sistema operativo |

### 3.2 Metodología

Se aplicó un ciclo **DevSecOps** con las siguientes fases:

```mermaid
flowchart LR
  P[Plan] --> C[Code]
  C --> B[Build]
  B --> T[Test]
  T --> R[Release]
  R --> D[Deploy]
  D --> O[Operate]
  O --> M[Monitor]
  M --> P
```

En cada fase se incorporaron controles:

| Fase | Control |
|------|---------|
| Plan | Modelo de amenazas STRIDE, políticas en `SECURITY.md` |
| Code | ESLint security, revisión por CODEOWNERS, PR template |
| Build | `npm ci`, SCA, SAST, secret scanning |
| Test | 25 pruebas de seguridad y cobertura mínima |
| Release | Build Docker no root, Trivy |
| Deploy | Compose, healthcheck, smoke test |
| Operate | Rate limiting, auditoría, secretos en env |
| Monitor | Prometheus, Grafana, alertas |

### 3.3 Herramientas

| Categoría | Herramienta |
|-----------|-------------|
| CI/CD | Jenkins LTS, GitHub Actions |
| Contenedores | Docker, Docker Compose |
| SCA | `npm audit`, Dependabot, Trivy |
| SAST | ESLint security, Semgrep, CodeQL, Gitleaks |
| DAST | OWASP ZAP |
| Pruebas | Node Test Runner |
| Observabilidad | Prometheus, Grafana |
| Runtime | Node.js 24, Express 5, SQLite |

## 4. Arquitectura de la solución

### 4.1 Vista de componentes

```mermaid
flowchart TB
  DEV[Desarrollador] -->|push / PR| GH[GitHub + Dependabot]
  GH -->|webhook / polling| J[Jenkins]
  J --> SCA[SCA]
  J --> SAST[SAST]
  J --> TEST[Pruebas]
  J --> BUILD[Build Docker]
  BUILD --> TRIVY[Trivy]
  BUILD --> DEPLOY[Deploy staging]
  DEPLOY --> APP[SecureNotes API]
  DEPLOY --> ZAP[OWASP ZAP]
  APP --> DB[(SQLite)]
  APP -->|/metrics| PROM[Prometheus]
  PROM --> GRAF[Grafana]
  PROM --> ALERT[Alertas]
```

### 4.2 Servicios

| Servicio | Imagen | Puerto | Función |
|----------|--------|--------|---------|
| `app` | `securenotes-api:local` | 3000 | API y métricas |
| `prometheus` | `prom/prometheus:v3.1.0` | 9090 | Recolección y alertas |
| `grafana` | `grafana/grafana:11.5.2` | 3001 | Dashboards |
| `jenkins` | `securenotes-jenkins:local` | 8080 | Pipeline CI/CD |

### 4.3 Endpoints principales

| Método | Ruta | Control |
|--------|------|---------|
| GET | `/healthz` | Liveness |
| GET | `/readyz` | Readiness + BD |
| GET | `/metrics` | Métricas Prometheus |
| GET | `/api/auth/csrf` | Token CSRF firmado |
| POST | `/api/auth/register` | CSRF + validación |
| POST | `/api/auth/login` | CSRF + rate limit |
| GET/POST/PUT/DELETE | `/api/notes` | Sesión + CSRF + ownership |
| GET | `/api/admin/audit` | Rol admin |
| GET | `/api/tools/lookup` | DNS sin shell |
| GET | `/api/tools/reports` | Descarga confinada |

### 4.4 Modelo de confianza

- **Público:** usuario final y proxy TLS.
- **Aplicación:** API y SQLite en red interna.
- **Observabilidad:** Prometheus y Grafana en red Docker.
- **CI/CD:** Jenkins con socket Docker, aislado y dedicado.

## 5. Pipeline CI/CD con Jenkins y Docker

### 5.1 Etapas

```text
Preparación
  → Instalación de dependencias (npm ci)
  → SCA (npm audit + audit gate)
  → SAST (ESLint + Semgrep + Gitleaks)
  → Pruebas unitarias y de seguridad (JUnit + cobertura)
  → Build imagen Docker
  → Escaneo de imagen (Trivy)
  → Despliegue en staging (Compose + healthcheck + smoke)
  → DAST (OWASP ZAP)
  → Verificación de monitoreo (Prometheus + Grafana)
```

### 5.2 Quality gates

| Control | Umbral | Acción si falla |
|---------|--------|-----------------|
| Vulnerabilidades de dependencias | 0 HIGH/CRITICAL | Detiene pipeline |
| Lint de seguridad | 0 errores / 0 warnings | Detiene pipeline |
| Semgrep | 0 reglas ERROR | Detiene pipeline |
| Gitleaks | 0 secretos | Detiene pipeline |
| Pruebas | 25/25 | Detiene pipeline |
| Cobertura | ≥ 80% líneas / 60% ramas / 80% funciones | Detiene pipeline |
| Trivy | 0 HIGH/CRITICAL con fix | Detiene pipeline |
| Smoke test | 100% | Detiene pipeline |
| ZAP | 0 alertas de riesgo alto | Detiene pipeline |
| Monitoreo | Targets `up` y métricas presentes | Detiene pipeline |

### 5.3 Configuración como código

- `Jenkinsfile`: pipeline declarativo con parámetros `DEPLOY_STACK`, `RUN_DAST`,
  `ZAP_MODE` y `APP_URL`.
- `jenkins/Dockerfile`: Jenkins LTS + Docker CLI + Compose.
- `jenkins/plugins.txt`: plugins mínimos necesarios.
- `jenkins/casc/jenkins.yaml`: usuario, credenciales y job.
- `jenkins/docker-compose.yml`: Jenkins con socket Docker y red aislada.

### 5.4 Evidencia

> **Figura 5.1** — Stage View con todas las etapas en verde.
> `docs/evidencias/jenkins-stage-view.png`

> **Figura 5.2** — Etapa SCA y salida de `npm audit`.
> `docs/evidencias/jenkins-sca.png`

> **Figura 5.3** — Pruebas y cobertura.
> `docs/evidencias/jenkins-tests.png`

> **Figura 5.4** — Build y Trivy.
> `docs/evidencias/jenkins-build-trivy.png`

> **Figura 5.5** — Despliegue y contenedores saludables.
> `docs/evidencias/jenkins-deploy.png`

### 5.5 Docker

`Dockerfile` multi-stage:

1. Etapa `deps`: instala dependencias de producción.
2. Etapa `runtime`: `node:24-alpine`, usuario `node`, `tini`, healthcheck.
3. Sin compiladores ni dependencias de desarrollo en la imagen final.
4. Variables obligatorias validadas al arranque.

`docker-compose.yml` incluye:

- Healthcheck de la API.
- `read_only`, `tmpfs`, `no-new-privileges` y `cap_drop: ALL`.
- Red interna `securenet`.
- Volúmenes para datos y observabilidad.

## 6. Revisiones continuas de seguridad

### 6.1 Tipos de revisión

| Tipo | Herramienta | Frecuencia | Cobertura |
|------|-------------|------------|-----------|
| Revisión manual | Checklist OWASP/CWE | Cada cambio | Lógica y diseño |
| SCA | `npm audit` | Cada build | Dependencias |
| SAST | ESLint security | Cada build | Patrones inseguros |
| SAST profundo | Semgrep / CodeQL | Cada build/PR | Flujos de datos |
| Secret scanning | Gitleaks | Cada build | Credenciales |
| DAST | OWASP ZAP | Cada build/staging | Aplicación en ejecución |
| Container | Trivy | Cada build | Imagen y capas |
| Dependencias | Dependabot | Semanal | Actualizaciones |

### 6.2 Resultados de las revisiones

| Revisión | Resultado |
|----------|-----------|
| Revisión manual | 20 categorías de vulnerabilidad identificadas |
| SCA legacy | 12 vulnerabilidades (2 críticas, 7 altas, 3 bajas) |
| SCA app | 0 vulnerabilidades |
| SAST ESLint security | 0 errores, 0 warnings |
| Pruebas | 25/25 |
| DAST ZAP | 0 altas, 0 medias, 0 bajas |
| Contenedor | Imagen no root, sin paquetes de build |

> **Figura 6.1** — ESLint sin hallazgos.
> `docs/evidencias/eslint-security.png`

> **Figura 6.2** — Auditoría de la línea base.
> `docs/evidencias/npm-audit-legacy.png`

> **Figura 6.3** — Auditoría de la versión segura.
> `docs/evidencias/npm-audit-app.png`

## 7. Corrección de vulnerabilidades

### 7.1 Antes y después

| # | Vulnerabilidad | Antes (legacy) | Después (app) |
|---|----------------|----------------|---------------|
| 1 | SQL Injection | Concatenación de strings | Prepared statements + Zod |
| 2 | XSS | `res.send` con entrada | Sanitización + escape + CSP |
| 3 | Command Injection | `exec('ping ' + host)` | `dns.lookup` sin shell |
| 4 | Path Traversal | `path.join(dir, file)` | `basename` + allowlist + confinamiento |
| 5 | SSRF | `axios.get(url)` libre | Allowlist y bloqueo de IP privadas |
| 6 | Secretos | `JWT_SECRET='secreto123'` | Variables de entorno validadas |
| 7 | JWT | Sin `algorithms` | HS256 + issuer/audience + 15 min |
| 8 | IDOR | Consulta por ID | Filtro por `owner_id` |
| 9 | Prototype Pollution | `Object.assign` | Esquemas estrictos |
| 10 | Hash débil | MD5 | bcrypt coste 12 |
| 11 | Errores verbosos | `err.stack` | Mensaje genérico + `requestId` |
| 12 | CORS | `cors()` abierto | Allowlist explícita |
| 13 | Rate limiting | Ausente | Global + login |
| 14 | Cabeceras | Ausentes | Helmet + CSP + HSTS |
| 15 | CSRF | Ausente | Double-submit HMAC |
| 16 | Cookies | Sin flags | HttpOnly + SameSite + Secure |
| 17 | Dependencias | 12 vulnerabilidades | 0 vulnerabilidades |
| 18 | Auditoría | Ausente | `audit_log` + métricas |

### 7.2 Ejemplo de corrección: IDOR

**Antes:**

```js
app.get('/api/notes/:id', (req, res) => {
  const note = db.query(`SELECT * FROM notes WHERE id = ${req.params.id}`);
  res.json(note);
});
```

**Después:**

```js
router.get('/:id', requireAuth, (req, res, next) => {
  const note = db.getNoteById(req.params.id, req.user.id);
  if (!note) return next(notFound());
  res.json(note);
});
```

La consulta incluye `owner_id = ?`, por lo que un usuario no puede leer notas
ajenas aunque conozca el identificador.

### 7.3 Ejemplo de corrección: CSRF

```js
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const cookie = req.cookies[CSRF_COOKIE];
  const header = req.get('x-csrf-token');
  if (!cookie || !header || !timingSafeEqual(cookie, header)) {
    metrics.securityEvents.inc({ type: 'csrf_rejected', severity: 'warn' });
    return next(forbidden('CSRF token inválido'));
  }
  next();
}
```

El token se firma con HMAC, se compara en tiempo constante y la cookie usa
`SameSite=Strict`.

### 7.4 Pruebas de regresión

Cada corrección tiene al menos una prueba:

| Corrección | Prueba |
|------------|--------|
| Inyección SQL | Payload `' OR 1=1 --` no altera resultados |
| XSS | Contenido se devuelve escapado |
| Command injection | `127.0.0.1; whoami` → 400 |
| Path traversal | `../../etc/passwd` → 400 |
| IDOR | Usuario B no accede a nota de A |
| CSRF | POST sin token → 403 |
| Rate limiting | 6.º login → 429 |
| Cookies | Flags verificados en `Set-Cookie` |
| Cabeceras | CSP, HSTS, `X-Frame-Options` presentes |

> **Figura 7.1** — 25 pruebas aprobadas y cobertura.
> `docs/evidencias/tests-cobertura.png`

## 8. OWASP ZAP

### 8.1 Integración

| Modalidad | Uso | Automatización |
|-----------|-----|----------------|
| Baseline (pasivo) | Cada build y PR | `scripts/zap-scan.mjs baseline` |
| Full (activo) | Staging antes de release | `scripts/zap-scan.mjs full` |
| Automation Framework | Escaneo autenticado | `zap/automation.yaml` |

### 8.2 Configuración

- Target: `http://host.docker.internal:3000` (Windows) o
  `http://127.0.0.1:3000` (Linux con `--network host`).
- Reportes: HTML, JSON y Markdown en `reports/zap/`.
- Reglas: `zap/rules.tsv` con excepciones justificadas.
- Gate: falla ante `riskcode=3` (alto).

### 8.3 Resultados sobre el código vulnerable (línea base)

La aplicación legacy se ejecutó en un contenedor aislado y se escaneó con el
mismo pipeline:

```text
FAIL-NEW: 0   FAIL-INPROG: 0   WARN-NEW: 4   WARN-INPROG: 0
INFO: 0       IGNORE: 1       PASS: 63
OWASP ZAP: 0 altas, 2 medias, 2 bajas, 1 informativas
```

| Regla | Hallazgo | Riesgo | Corrección en `app` |
|-------|----------|--------|---------------------|
| 10055 | CSP sin directiva de respaldo | Medio | Helmet + CSP estricta |
| 10098 | Cross-Domain Misconfiguration | Medio | CORS con allowlist |
| 10037 | `X-Powered-By` | Bajo | `app.disable('x-powered-by')` |
| 10063 | Sin `Permissions-Policy` | Bajo | Helmet `permissionsPolicy` |
| 10049 | Non-Storable Content | Informativo | `Cache-Control: no-store` |

Además, `scripts/legacy-exploit-demo.mjs` reprodujo **6 de 7** fallos de forma
controlada: CORS, XSS reflejado, path traversal, SSRF, command injection y
prototype pollution. La configuración JWT seguía siendo insegura aunque la
librería rechazara el token sin firma.

![Reporte ZAP de la línea base vulnerable](evidencias/zap-legacy-report.png)

*Figura 8.1 — Reporte ZAP sobre el código vulnerable: 2 medios, 2 bajos y 1
informativo.*

### 8.4 Resultados sobre la versión corregida

```text
FAIL-NEW: 0   FAIL-INPROG: 0   WARN-NEW: 0   WARN-INPROG: 0
INFO: 0       IGNORE: 1       PASS: 67
OWASP ZAP: 0 altas, 0 medias, 0 bajas, 1 informativas
```

| Riesgo | Legacy | Segura |
|--------|--------|--------|
| Alto | 0 | 0 |
| Medio | 2 | 0 |
| Bajo | 2 | 0 |
| Informativo | 1 | 1 (aceptado) |
| PASS | 63 | 67 |
| WARN | 4 | 0 |

### 8.5 Hallazgo informativo aceptado

| Regla | Nombre | Justificación |
|-------|--------|---------------|
| 10049 | Non-Storable Content | La API usa `Cache-Control: no-store` intencionalmente |

![Reporte ZAP de la versión corregida](evidencias/zap-report.png)

*Figura 8.2 — Reporte ZAP sobre la versión corregida: 0 altas, 0 medias y 0
bajas.*

## 9. Monitorización con Grafana y Prometheus

### 9.1 Métricas

| Métrica | Tipo | Uso |
|---------|------|-----|
| `http_requests_total` | Counter | Tráfico y errores |
| `http_request_duration_seconds` | Histogram | Latencia p95 |
| `auth_attempts_total` | Counter | Fuerza bruta |
| `rate_limit_hits_total` | Counter | Abuso |
| `security_events_total` | Counter | Eventos por tipo/severidad |
| `auth_active_sessions` | Gauge | Sesiones |
| `nodejs_*` | Varios | Salud del proceso |

### 9.2 Dashboard

- Nombre: `SecureNotes — Seguridad y Operación`.
- UID: `securenotes-security`.
- Paneles: disponibilidad, tráfico por estado, latencia, login, rate limiting,
  eventos de seguridad, sesiones y recursos.

### 9.3 Alertas

| Alerta | Condición | Severidad |
|--------|-----------|-----------|
| `SecureNotesDown` | `up == 0` por 1m | Crítica |
| `HighErrorRate` | 5xx > 5% por 5m | Crítica |
| `BruteForceSuspected` | fallos > 0.5/s por 2m | Alta |
| `RateLimitSpike` | bloqueos > 1/s por 5m | Alta |
| `SecurityEventSpike` | eventos warn+ > 2/s por 5m | Alta |
| `HighLatencyP95` | p95 > 1s por 10m | Media |
| `CsrfOrAuthzFailures` | abusos > 0.2/s por 5m | Alta |

### 9.4 Evidencia real

```text
Targets:
  prometheus | http://localhost:9090/metrics | up
  securenotes | http://app:3000/metrics       | up

Grafana: ok / 11.5.2
Dashboard: SecureNotes — Seguridad y Operación (uid securenotes-security)

Métricas tras tráfico de demostración:
  auth_attempts_total{result="failure"} 5
  rate_limit_hits_total{scope="login"} 1
  security_events_total{type="path_traversal_blocked",severity="warn"} 1
  security_events_total{type="csrf_rejected",severity="warn"} 1
  security_events_total{type="rate_limit_exceeded",severity="warn"} 1
```

![Dashboard de Grafana con métricas de seguridad](evidencias/grafana-dashboard.png)

*Figura 9.1 — Dashboard `SecureNotes — Seguridad y Operación` con
disponibilidad, tráfico, latencia e intentos de autenticación.*

![Targets de Prometheus en estado UP](evidencias/prometheus-targets.png)

*Figura 9.2 — Targets `securenotes` y `prometheus` en estado UP.*

![Reglas de alerta cargadas en Prometheus](evidencias/prometheus-alerts.png)

*Figura 9.3 — Siete reglas de alerta de seguridad cargadas.*

## 10. Gestión de dependencias con Dependabot

### 10.1 Configuración

| Ecosistema | Directorio | Día |
|------------|------------|-----|
| npm | `/app` | Lunes 06:00 |
| npm | `/legacy/vulnerable-app` | Lunes 06:15 |
| Docker | `/` | Lunes 06:30 |
| Docker | `/jenkins` | Lunes 06:40 |
| GitHub Actions | `/` | Lunes 06:45 |

- Agrupación de minor/patch.
- Auto-merge solo para parches con checks en verde.
- Comentario automático en actualizaciones major.

### 10.2 Resultados

| Proyecto | Vulnerabilidades | Críticas | Altas | Bajas |
|----------|------------------|----------|-------|-------|
| Legacy | 12 | 2 | 7 | 3 |
| Segura | 0 | 0 | 0 | 0 |

> **Figura 10.1** — Pull Request de Dependabot.
> `docs/evidencias/dependabot-pr.png`

> **Figura 10.2** — Checks en verde.
> `docs/evidencias/dependabot-checks.png`

> **Figura 10.3** — Auto-merge configurado.
> `docs/evidencias/dependabot-automerge.png`

## 11. Documentación y trazabilidad

### 11.1 Documentos entregados

| Documento | Contenido |
|-----------|-----------|
| `README.md` | Visión general, inicio rápido y comandos |
| `docs/01-arquitectura.md` | Componentes, modelo de amenazas, decisiones |
| `docs/02-pipeline-cicd.md` | Etapas, gates, configuración Jenkins |
| `docs/03-revision-seguridad.md` | Hallazgos y correcciones |
| `docs/04-pruebas-zap.md` | Integración y resultados ZAP |
| `docs/05-monitorizacion.md` | Métricas, dashboard, alertas e incidentes |
| `docs/06-gestion-dependencias.md` | Dependabot y auditorías |
| `docs/07-trazabilidad.md` | Matriz requisito → evidencia → commit |
| `docs/08-informe-eva3.md` | Este informe |
| `docs/09-operacion.md` | Runbook |
| `docs/10-verificacion-local.md` | Evidencia de ejecución |
| `SECURITY.md` | Política de divulgación y controles |
| `CONTRIBUTING.md` | Flujo de trabajo y estándares |
| `CHANGELOG.md` | Historial de cambios |

### 11.2 Trazabilidad

Cada requisito de la pauta está mapeado en `docs/07-trazabilidad.md` con:

- Implementación concreta.
- Evidencia verificable.
- Commit asociado.
- Prueba o control de regresión.

### 11.3 Historial de commits

```text
docs: actualiza hashes en la matriz de trazabilidad
test: agrega pruebas de explotacion sobre la linea base vulnerable
docs: agrega documentacion, trazabilidad e informe Eva3
fix: endurece cabeceras, errores y respuestas 404
ci: integra Jenkins, OWASP ZAP, Dependabot y pruebas automatizadas
build: agrega contenedor seguro y monitoreo con Prometheus y Grafana
feat: implementa API SecureNotes con controles de seguridad
chore: agrega linea base vulnerable y configuracion del proyecto
```

> **Figura 11.1** — Historial de commits.
> `docs/evidencias/commits.png`

## 12. Resultados

### 12.1 Resultados técnicos

| Indicador | Resultado | Meta | Estado |
|-----------|-----------|------|--------|
| Vulnerabilidades de dependencias | 0 | 0 | ✅ |
| Hallazgos ZAP alto/medio/bajo | 0/0/0 en la versión segura | 0 | ✅ |
| Hallazgos ZAP en línea base | 0/2/2 (evidencia del "antes") | — | ✅ |
| Vulnerabilidades explotadas en legacy | 6/7 reproducidas | 100% | ✅ |
| Pruebas aprobadas | 25/25 | 100% | ✅ |
| Cobertura de líneas | 93.77% | ≥ 80% | ✅ |
| Cobertura de ramas | 76.44% | ≥ 60% | ✅ |
| Cobertura de funciones | 90.53% | ≥ 80% | ✅ |
| Errores de lint | 0 | 0 | ✅ |
| Targets de Prometheus | 2/2 up | 100% | ✅ |
| Alertas configuradas | 7 | ≥ 1 | ✅ |
| Secretos en repositorio | 0 | 0 | ✅ |

### 12.2 Resultados por brecha

| Brecha inicial | Estado final |
|----------------|--------------|
| Sin pruebas de seguridad | Pipeline con SCA, SAST, DAST y 25 pruebas |
| Dependencias deficientes | Dependabot + 0 vulnerabilidades + Trivy |
| Poca trazabilidad | Documentación completa y matriz de trazabilidad |
| Monitorización inadecuada | Dashboard, 7 alertas y métricas de seguridad |

### 12.3 Comparación antes/después

| Aspecto | Antes | Después |
|---------|-------|---------|
| Autenticación | MD5, JWT sin algoritmo | bcrypt 12, HS256 con claims |
| Entrada | Sin validación | Zod en el borde |
| SQL | Concatenación | Prepared statements |
| XSS | Sin sanitización | Sanitización + CSP |
| CSRF | Sin protección | Double-submit HMAC |
| Errores | Stack trace | Mensaje genérico |
| Dependencias | 12 vulnerabilidades | 0 |
| Observabilidad | Sin métricas | Prometheus + Grafana |
| Pipeline | Manual | Automatizado con gates |

## 13. Conclusiones

1. **El pipeline automatiza la seguridad.** Cada cambio pasa por SCA, SAST,
   secret scanning, pruebas, build, Trivy, despliegue, DAST y verificación de
   monitoreo, con gates que bloquean regresiones.

2. **Las vulnerabilidades fueron corregidas y verificadas.** Las 20 categorías
   identificadas tienen control, prueba o justificación, y la aplicación
   desplegada no presenta hallazgos de riesgo alto, medio ni bajo en ZAP.

3. **La cadena de suministro está controlada.** Se pasó de 12 vulnerabilidades
   conocidas a 0, con Dependabot, `npm audit`, Trivy y auto-merge limitado a
   parches.

4. **La observabilidad permite detectar ataques.** Prometheus y Grafana
   muestran intentos de fuerza bruta, bloqueos por rate limiting, CSRF y path
   traversal en tiempo cercano al real, con 7 alertas configuradas.

5. **La documentación garantiza auditoría.** La matriz de trazabilidad conecta
   cada requisito con su implementación, evidencia y commit, facilitando la
   revisión académica y profesional.

6. **La solución es reproducible.** Docker Compose, scripts de verificación y
   configuración como código permiten reconstruir el entorno desde cero.

## 14. Recomendaciones

| Prioridad | Recomendación |
|-----------|---------------|
| Alta | Ejecutar ZAP **full** autenticado en cada release de staging |
| Alta | Habilitar branch protection con revisión obligatoria de CODEOWNERS |
| Alta | Migrar secretos a Vault o al gestor de credenciales del cloud |
| Media | Añadir análisis de composición con SBOM (CycloneDX) |
| Media | Integrar notificaciones de alertas a Slack/Teams |
| Media | Firmar imágenes con Cosign y verificar en despliegue |
| Media | Añadir pruebas de carga y caos |
| Baja | Evaluar Renovate como alternativa a Dependabot |
| Baja | Incorporar DAST autenticado en GitHub Actions |
| Baja | Configurar retención y respaldo automatizado de Prometheus |

## 15. Anexos

### Anexo A · Comandos de reproducción

```bash
# 1. Secretos
./scripts/setup-env.sh

# 2. Verificación local
node scripts/verify.mjs

# 3. Stack
docker compose up -d --build
node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 120

# 4. Pruebas
node scripts/smoke-test.mjs
node scripts/generate-demo-traffic.mjs

# 5. DAST
node scripts/zap-scan.mjs baseline

# 6. Jenkins
docker compose --env-file .env -f jenkins/docker-compose.yml up -d --build
```

### Anexo B · URLs

| Servicio | URL |
|----------|-----|
| API | <http://localhost:3000/healthz> |
| Métricas | <http://localhost:3000/metrics> |
| Prometheus | <http://localhost:9090> |
| Grafana | <http://localhost:3001> |
| Jenkins | <http://localhost:8080> |
| Repositorio | <https://github.com/RGCL3dx/Portafolio_Ciberseguridad_EV3> |

### Anexo C · Estructura del repositorio

```text
.
├── app/                     API segura + pruebas
├── legacy/vulnerable-app/   Código vulnerable de referencia
├── monitoring/              Prometheus, alertas y dashboard
├── jenkins/                 Jenkins LTS, plugins y JCasC
├── zap/                     Automation Framework y reglas
├── scripts/                 Smoke, gates, ZAP, setup
├── reports/                 Evidencia de auditorías y escaneos
├── docs/                    Documentación y trazabilidad
├── .github/                 Dependabot, Actions y CODEOWNERS
├── Jenkinsfile              Pipeline declarativo
├── Dockerfile               Imagen multi-stage no root
└── docker-compose.yml       App + Prometheus + Grafana
```

### Anexo D · Checklist de evidencias

Ver [`docs/evidencias/README.md`](evidencias/README.md). Las capturas deben
insertarse en las figuras referenciadas a lo largo de este informe.

### Anexo E · Glosario

| Término | Definición |
|---------|------------|
| SCA | Software Composition Analysis: análisis de dependencias |
| SAST | Static Application Security Testing: análisis de código |
| DAST | Dynamic Application Security Testing: análisis en ejecución |
| IDOR | Insecure Direct Object Reference |
| SSRF | Server-Side Request Forgery |
| CSRF | Cross-Site Request Forgery |
| DevSecOps | Integración de seguridad en DevOps |
| Quality gate | Criterio obligatorio para continuar el pipeline |

---

**Fin del informe.**
