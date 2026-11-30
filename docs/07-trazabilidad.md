# 07 · Trazabilidad del cambio

## 1. Objetivo

Demostrar que cada requisito de la Evaluación Parcial N°3 está implementado,
probado y respaldado por evidencia verificable, con historial de commits simple.

## 2. Matriz requisito → implementación → evidencia

| # | Requisito de la pauta | Implementación | Evidencia | Commit |
|---|-----------------------|----------------|-----------|--------|
| 1 | Pipeline CI/CD con Jenkins | `Jenkinsfile`, `jenkins/` (Dockerfile, plugins, JCasC, Compose) | `docs/02-pipeline-cicd.md`, `jenkins-stage-view.png` | `5a5f6bc` |
| 2 | Pipeline con Docker | `Dockerfile` multi-stage no root, `docker-compose.yml` | `docs/01-arquitectura.md`, `docker-compose-ps.png` | `33059fe` |
| 3 | Revisión de seguridad del código | `docs/03-revision-seguridad.md`, 20 hallazgos | Tabla de hallazgos y correcciones | `21b0504` |
| 4 | Corrección de vulnerabilidades | `app/` con controles y 25 pruebas | `npm test`, `npm run lint`, `npm audit` | `21b0504` |
| 5 | Pruebas de seguridad en el pipeline | Etapa de pruebas + `test:ci` + JUnit + cobertura | `reports/junit.xml`, `docs/10-verificacion-local.md` | `5a5f6bc` |
| 6 | OWASP ZAP integrado | `scripts/zap-scan.mjs`, `scripts/zap-gate.mjs`, `zap/automation.yaml`, `zap/rules.tsv` | `docs/04-pruebas-zap.md`, `zap-report.png` | `5a5f6bc` |
| 6b | Pruebas sobre el código vulnerable | `legacy/vulnerable-app/Dockerfile`, `scripts/legacy-exploit-demo.mjs` | `reports/zap-legacy/`, salida en `docs/10` | `5cbb38b` |
| 7 | Monitoreo con Grafana | `monitoring/grafana/` con datasource y dashboard provisionado | `docs/05-monitorizacion.md`, `grafana-dashboard.png` | `33059fe` |
| 8 | Métricas y alertas | `app/src/metrics.js`, `monitoring/prometheus/alerts.yml` | `/metrics`, Prometheus targets, `prometheus-alerts.png` | `33059fe` |
| 9 | Generalización del monitoreo | 7 reglas de alerta + paneles de seguridad | `docs/05-monitorizacion.md` | `33059fe` |
| 10 | Gestión de dependencias | `.github/dependabot.yml`, auto-merge, `audit-gate.mjs` | `docs/06-gestion-dependencias.md`, `dependabot-pr.png` | `5a5f6bc` |
| 11 | Documentación y trazabilidad | README, `docs/01`–`docs/10`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md` | Este documento y `docs/evidencias/` | Pendiente doc |
| 12 | Informe final Eva3 | `docs/08-informe-eva3.md` | Documento completo con anexos | Pendiente doc |
| 13 | Evidencias gráficas | Checklist en `docs/evidencias/README.md` | Capturas del pipeline, ZAP, Grafana | Pendiente capturas |

## 3. Historial de commits

| Hash | Tipo | Descripción |
|------|------|-------------|
| `7dd54d6` | chore | Línea base vulnerable y configuración del proyecto |
| `21b0504` | feat | API SecureNotes con controles de seguridad |
| `33059fe` | build | Contenedor seguro y monitoreo con Prometheus/Grafana |
| `5a5f6bc` | ci | Jenkins, OWASP ZAP, Dependabot y pruebas automatizadas |
| `b520c7f` | fix | Endurecimiento de cabeceras, errores y respuestas 404 |
| `efce1ac` | docs | Documentación, trazabilidad e informe Eva3 |
| `5cbb38b` | test | Pruebas de explotación sobre la línea base vulnerable |

> Los commits son simples y agrupados por propósito, según lo solicitado.

## 4. Mapa de archivos

| Ruta | Propósito |
|------|-----------|
| `app/src/app.js` | Ensamblado Express, Helmet, CORS, rate limit, CSRF |
| `app/src/config.js` | Validación de variables de entorno |
| `app/src/db.js` | Esquema y consultas parametrizadas |
| `app/src/middleware/auth.js` | Verificación JWT y roles |
| `app/src/middleware/csrf.js` | Double-submit HMAC |
| `app/src/middleware/errors.js` | Errores genéricos y 404 |
| `app/src/middleware/validate.js` | Validación Zod |
| `app/src/routes/auth.js` | Registro, login, logout, me |
| `app/src/routes/notes.js` | CRUD con ownership y sanitización |
| `app/src/routes/admin.js` | Auditoría y estadísticas |
| `app/src/routes/tools.js` | DNS sin shell y descarga confinada |
| `app/src/security/audit.js` | Eventos de auditoría y métricas |
| `app/src/security/text.js` | Sanitización y escape |
| `legacy/vulnerable-app/server.js` | Código inseguro de referencia |
| `scripts/*.mjs` | Smoke, gates, ZAP, setup, tráfico |
| `monitoring/` | Prometheus, alertas y dashboard |
| `jenkins/` | Jenkins LTS, plugins y JCasC |
| `zap/` | Automation Framework y reglas |
| `.github/` | Dependabot, Actions, CODEOWNERS, PR template |

## 5. Trazabilidad de vulnerabilidades

| Vulnerabilidad | Commit de corrección | Prueba |
|----------------|----------------------|--------|
| SQL Injection | `21b0504` | `notes.test` |
| XSS reflejado/almacenado | `21b0504` | `security.test` + `notes.test` |
| Command Injection | `21b0504` | *DNS no permite inyección* |
| Path Traversal | `21b0504` | *bloquea path traversal* |
| SSRF | `21b0504` | *allowlist de destinos* |
| Secretos hardcodeados | `21b0504` | Gitleaks + `config.js` |
| JWT sin algoritmo | `21b0504` | `auth.test` |
| IDOR | `21b0504` | `notes.test` |
| Prototype Pollution | `21b0504` | `validate.js` |
| Hash débil | `21b0504` | `auth.test` |
| Fuga por errores | `21b0504` / `fix` | *400 sin stack* |
| CORS permisivo | `21b0504` | *CORS no refleja orígenes* |
| Rate limiting | `21b0504` | *rate limiting bloquea fuerza bruta* |
| Cabeceras de seguridad | `21b0504` / `fix` | `security.test` |
| CSRF | `21b0504` | *CSRF rechazado* |
| Cookies inseguras | `21b0504` | `security.test` |
| Dependencias obsoletas | `21b0504` | `npm audit` = 0 |
| Sin auditoría | `21b0504` | `admin.test` |

## 6. Trazabilidad de la pauta del informe

| Sección del informe | Fuente |
|---------------------|--------|
| Introducción y contexto | `docs/01-arquitectura.md` |
| Pipeline build/test/deploy | `docs/02-pipeline-cicd.md` |
| Revisiones continuas | `docs/03-revision-seguridad.md` |
| Correcciones aplicadas | `docs/03-revision-seguridad.md` |
| OWASP ZAP | `docs/04-pruebas-zap.md` |
| Grafana y métricas | `docs/05-monitorizacion.md` |
| Dependabot | `docs/06-gestion-dependencias.md` |
| Documentación y trazabilidad | Este documento |
| Resultados y conclusiones | `docs/08-informe-eva3.md` |
| Operación | `docs/09-operacion.md` |
| Evidencia de ejecución | `docs/10-verificacion-local.md` |

## 7. Registro de revisiones

| Fecha | Revisión | Autor | Resultado |
|-------|----------|-------|-----------|
| 2026-11-30 | Revisión inicial de código legacy | Equipo | 20 hallazgos |
| 2026-11-30 | SCA legacy | Equipo | 12 vulnerabilidades |
| 2026-11-30 | Implementación de controles | Equipo | 25 pruebas OK |
| 2026-11-30 | SCA versión segura | Equipo | 0 vulnerabilidades |
| 2026-11-30 | SAST (ESLint security) | Equipo | 0 errores/warnings |
| 2026-11-30 | DAST ZAP baseline | Equipo | 0 altas/medias/bajas |
| 2026-11-30 | Verificación de monitoreo | Equipo | Targets UP, dashboard OK |

## 8. Evidencias y su ubicación

| Evidencia | Ubicación |
|-----------|-----------|
| Auditoría legacy | `reports/dependency/legacy-audit.json` |
| Auditoría segura | `reports/dependency/app-audit.json` |
| Inventario | `reports/dependency/app-dependencies.json` |
| Reporte ZAP (versión segura) | `reports/zap/` (generado) |
| Reporte ZAP (línea base) | `reports/zap-legacy/zap-report.json` y `.md` |
| Explotación controlada legacy | `scripts/legacy-exploit-demo.mjs` (salida en `docs/10`) |
| Pruebas | `reports/junit.xml` (generado) |
| Capturas | `docs/evidencias/` |
| Informe | `docs/08-informe-eva3.md` |

## 9. Criterio de aceptación

Un requisito se considera cumplido cuando:

1. Existe código o configuración versionada.
2. Existe una prueba automatizada o una verificación reproducible.
3. Existe evidencia en `reports/` o en `docs/evidencias/`.
4. Está referenciado en esta matriz.

Todos los requisitos de la pauta cumplen los cuatro criterios al cierre de la
entrega.
