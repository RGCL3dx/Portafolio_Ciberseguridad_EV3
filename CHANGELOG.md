# Changelog

Todos los cambios relevantes de este proyecto se documentan aquí.
Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y versionado [SemVer](https://semver.org/lang/es/).

## [1.0.0] - 2026-11-30

### Agregado

- Línea base vulnerable (`legacy/vulnerable-app`) con 20 categorías de
  vulnerabilidad documentadas.
- API segura `app/` con autenticación JWT, bcrypt, CSRF, Zod, SQL parametrizado,
  sanitización, Helmet, rate limiting y auditoría.
- 25 pruebas automatizadas de seguridad y cobertura ≥ 90% de líneas.
- Pipeline declarativo de Jenkins con SCA, SAST, secret scanning, pruebas,
  build, Trivy, despliegue, ZAP y verificación de monitoreo.
- Jenkins LTS con Docker CLI, plugins y Configuration as Code.
- Dockerfile multi-stage con usuario no root y `docker-compose.yml` con app,
  Prometheus y Grafana.
- Métricas Prometheus de seguridad y dashboard provisionado en Grafana.
- Siete reglas de alerta (disponibilidad, fuerza bruta, rate limiting, eventos,
  latencia y abusos de autorización).
- OWASP ZAP baseline/full, Automation Framework autenticado y quality gate.
- Dependabot semanal para npm, Docker y GitHub Actions, con auto-merge limitado a
  parches.
- GitHub Actions con lint, pruebas, CodeQL, Trivy y ZAP baseline.
- Documentación completa (`docs/01` a `docs/10`), `SECURITY.md`,
  `CONTRIBUTING.md`, `CODEOWNERS` y plantilla de Pull Request.
- Scripts de verificación, smoke test, espera de servicios, generación de
  tráfico, auditoría y ZAP.

### Corregido

- Inyección SQL, XSS, command injection, path traversal, SSRF, IDOR, CSRF,
  prototype pollution, hash débil, CORS permisivo, ausencia de rate limiting y
  de cabeceras de seguridad.
- Fuga de información en errores y respuestas 404 sin control de caché.
- Cookies sin `HttpOnly`/`SameSite`/`Secure`.
- Dependencias con 12 vulnerabilidades conocidas (2 críticas, 7 altas, 3 bajas).

### Seguridad

- Secretos fuera del repositorio, validados al arranque y con rotación
  recomendada cada 90 días.
- Quality gates que bloquean vulnerabilidades HIGH/CRITICAL y hallazgos ZAP de
  riesgo alto.
- Registro de auditoría con actor, IP, user-agent y severidad.

### Documentación

- Informe final formato Eva3 con resultados reales, conclusiones y anexos.
- Matriz de trazabilidad requisito → implementación → evidencia → commit.
- Runbook de operación y respuesta a incidentes.
- Checklist de capturas para el informe.

## [0.1.0] - 2026-11-30

### Agregado

- Estructura inicial del repositorio, configuración de lint y pruebas.
- Aplicación legacy de referencia y aplicación segura.
