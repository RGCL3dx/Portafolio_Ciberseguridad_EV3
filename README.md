# SecureNotes · Portafolio de Ciberseguridad EV3

[![DevSecOps CI](https://github.com/RGCL3dx/Portafolio_Ciberseguridad_EV3/actions/workflows/ci.yml/badge.svg)](https://github.com/RGCL3dx/Portafolio_Ciberseguridad_EV3/actions/workflows/ci.yml)

Implementación de un pipeline **DevSecOps** con **Jenkins**, **Docker**,
**OWASP ZAP**, **Prometheus/Grafana** y **Dependabot** para la Evaluación
Parcial N°3 de **Ciberseguridad en Desarrollo (OCY1102)**.

El repositorio contiene:

1. Una aplicación vulnerable de referencia (`legacy/`) usada como línea base.
2. Una API segura (`app/`) que corrige cada vulnerabilidad identificada.
3. Un pipeline CI/CD con controles de seguridad en cada etapa.
4. Monitoreo de seguridad en tiempo real con Grafana.
5. Documentación y trazabilidad completas para auditoría.

> **Advertencia:** `legacy/vulnerable-app` es código deliberadamente inseguro con
> fines académicos. No debe desplegarse ni exponerse a redes públicas.

---

## Índice

| Documento | Contenido |
|-----------|-----------|
| [docs/01-arquitectura.md](docs/01-arquitectura.md) | Arquitectura, componentes, modelo de amenazas |
| [docs/02-pipeline-cicd.md](docs/02-pipeline-cicd.md) | Pipeline Jenkins, etapas, quality gates |
| [docs/03-revision-seguridad.md](docs/03-revision-seguridad.md) | Revisiones, hallazgos y correcciones |
| [docs/04-pruebas-zap.md](docs/04-pruebas-zap.md) | Integración y resultados de OWASP ZAP |
| [docs/05-monitorizacion.md](docs/05-monitorizacion.md) | Grafana, métricas, alertas e incidentes |
| [docs/06-gestion-dependencias.md](docs/06-gestion-dependencias.md) | Dependabot, auditorías y actualizaciones |
| [docs/07-trazabilidad.md](docs/07-trazabilidad.md) | Matriz SDLC, commits y evidencias |
| [docs/08-informe-eva3.md](docs/08-informe-eva3.md) | Informe final formato Eva3 |
| [docs/09-operacion.md](docs/09-operacion.md) | Runbook de operación y respuesta |
| [docs/10-verificacion-local.md](docs/10-verificacion-local.md) | Evidencia de ejecución local |
| [docs/evidencias/README.md](docs/evidencias/README.md) | Checklist de capturas para el informe |

---

## Arquitectura

```mermaid
flowchart LR
  Dev[Desarrollador] -->|git push / PR| GH[GitHub]
  GH -->|webhook / polling| J[Jenkins]
  J --> SCA[npm audit / Dependabot]
  J --> SAST[ESLint security / Semgrep / Gitleaks]
  J --> TEST[Pruebas unitarias y de seguridad]
  J --> BUILD[Build Docker]
  BUILD --> TRIVY[Trivy]
  BUILD --> DEPLOY[Docker Compose staging]
  DEPLOY --> ZAP[OWASP ZAP DAST]
  DEPLOY --> APP[SecureNotes API]
  APP -->|/metrics| PROM[Prometheus]
  PROM --> GRAF[Grafana]
  PROM --> ALERT[Reglas de alerta]
```

| Componente | Tecnología | Puerto local |
|------------|------------|--------------|
| API SecureNotes | Node.js 24, Express 5, SQLite | `3000` |
| Métricas | Prometheus 3 | `9090` |
| Dashboards | Grafana 11 | `3001` |
| Jenkins | Jenkins LTS + Docker CLI | `8080` |
| DAST | OWASP ZAP | — |

---

## Inicio rápido

### Requisitos

- Node.js `>= 24`
- Docker Desktop / Docker Engine con Compose v2
- Git

### 1. Configurar secretos

```bash
# Linux / macOS
./scripts/setup-env.sh

# Windows PowerShell
.\scripts\setup-env.ps1
```

Se crea `.env` con secretos aleatorios. **Nunca** se versiona.

### 2. Verificación local (sin Docker)

```bash
npm --prefix app ci
npm --prefix app run lint
npm --prefix app test
node scripts/verify.mjs
```

### 3. Levantar el stack completo

```bash
docker compose up -d --build
node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 120
node scripts/smoke-test.mjs
```

| Servicio | URL |
|----------|-----|
| API | <http://localhost:3000/healthz> |
| Métricas | <http://localhost:3000/metrics> |
| Prometheus | <http://localhost:9090> |
| Grafana | <http://localhost:3001> (usuario `admin`) |

La contraseña de Grafana está en `.env` (`GRAFANA_ADMIN_PASSWORD`).

### 4. Escaneo OWASP ZAP

```bash
# Baseline pasivo (recomendado en cada build)
node scripts/zap-scan.mjs baseline

# Full activo (solo staging)
node scripts/zap-scan.mjs full
```

Reportes en `reports/zap/`.

### 5. Generar tráfico y eventos de seguridad

```bash
node scripts/generate-demo-traffic.mjs
```

Abre Grafana y observa los paneles de autenticación, rate limiting y eventos de
seguridad.

---

## Pipeline DevSecOps

| Etapa | Herramienta | Quality gate |
|-------|-------------|--------------|
| Instalación | `npm ci` | Lockfile reproducible |
| SCA | `npm audit`, Dependabot | 0 vulnerabilidades HIGH/CRITICAL |
| SAST | ESLint security, Semgrep, Gitleaks | 0 errores / 0 secretos |
| Pruebas | Node Test Runner | 25 pruebas, cobertura ≥ 80% líneas |
| Build | Docker multi-stage | Imagen no root |
| Container scan | Trivy | 0 HIGH/CRITICAL con fix |
| Deploy | Docker Compose | Healthcheck + smoke test |
| DAST | OWASP ZAP | 0 alertas de riesgo alto |
| Monitoreo | Prometheus + Grafana | Targets UP y métricas presentes |

Ver [docs/02-pipeline-cicd.md](docs/02-pipeline-cicd.md) para el detalle.

---

## Seguridad implementada

- Autenticación con **bcrypt** (coste 12) y **JWT HS256** de 15 minutos.
- Cookies `HttpOnly`, `SameSite=Strict`, `Secure` en producción.
- **CSRF** double-submit firmado con HMAC.
- Validación de entrada con **Zod** y **consultas SQL parametrizadas**.
- Sanitización de HTML, escape JSON y **CSP** estricta con Helmet.
- **Rate limiting** global y específico de login.
- Autorización por objeto (anti-IDOR) y roles (`user` / `admin`).
- Registro de auditoría estructurado y métricas Prometheus.
- Dependencias auditadas y actualizadas con Dependabot.

Ver [docs/03-revision-seguridad.md](docs/03-revision-seguridad.md).

---

## Estructura del repositorio

```text
.
├── app/                     API segura + pruebas
├── legacy/vulnerable-app/   Código vulnerable de referencia
├── monitoring/              Prometheus, alertas y dashboard Grafana
├── jenkins/                 Jenkins LTS, plugins y JCasC
├── zap/                     Configuración ZAP Automation Framework
├── scripts/                 Smoke test, gates, setup, verificación
├── reports/                 Evidencia de auditorías y escaneos
├── docs/                    Documentación y trazabilidad
├── .github/                 Dependabot, Actions, CODEOWNERS
├── Jenkinsfile              Pipeline declarativo
├── Dockerfile               Imagen multi-stage no root
└── docker-compose.yml       App + Prometheus + Grafana
```

---

## Comandos útiles

```bash
make install      # npm ci
make lint         # ESLint
make test         # pruebas + cobertura
make verify       # lint + tests + audit gate
make stack-up     # docker compose up
make zap          # ZAP baseline
make smoke        # smoke test
make stack-down   # detener y limpiar volúmenes
```

En Windows sin `make`, use los scripts de `scripts/` o `npm --prefix app ...`.

---

## Entrega

- Informe completo: [docs/08-informe-eva3.md](docs/08-informe-eva3.md)
- Checklist de capturas: [docs/evidencias/README.md](docs/evidencias/README.md)
- Trazabilidad y commits: [docs/07-trazabilidad.md](docs/07-trazabilidad.md)
- Evidencia de ejecución: [docs/10-verificacion-local.md](docs/10-verificacion-local.md)

**Autor:** RGCL3dx · **Asignatura:** OCY1102 Ciberseguridad en Desarrollo ·
**Evaluación:** Parcial N°3
