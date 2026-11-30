# Evidencias para el informe Eva3

Esta carpeta debe contener las capturas referenciadas por
[`../08-informe-eva3.md`](../08-informe-eva3.md). Use nombres exactos para que el
informe y el repositorio coincidan.

## Checklist de capturas

### Pipeline y construcción

- [ ] `jenkins-stage-view.png` — Stage View con todas las etapas en verde.
- [ ] `jenkins-sca.png` — etapa SCA y salida de `npm audit`.
- [ ] `jenkins-sast.png` — ESLint, Semgrep y Gitleaks.
- [ ] `jenkins-tests.png` — 25 pruebas y cobertura.
- [ ] `jenkins-build-trivy.png` — build de imagen y escaneo Trivy.
- [ ] `jenkins-deploy.png` — despliegue y `docker compose ps`.
- [ ] `jenkins-zap.png` — etapa DAST y reporte publicado.
- [ ] `jenkins-monitoreo.png` — verificación de Prometheus/Grafana.
- [ ] `github-actions.png` — workflow DevSecOps CI en verde.

### Seguridad

- [ ] `npm-audit-legacy.png` — 12 vulnerabilidades de la línea base.
- [ ] `npm-audit-app.png` — 0 vulnerabilidades de la versión segura.
- [ ] `eslint-security.png` — lint sin errores.
- [ ] `tests-cobertura.png` — 25/25 y cobertura.
- [ ] `zap-report.png` — resumen del reporte ZAP.
- [ ] `zap-alertas.png` — detalle de alertas (0 altas/medias/bajas).

### Monitoreo

- [ ] `grafana-login.png` — acceso a Grafana.
- [ ] `grafana-dashboard.png` — dashboard `SecureNotes — Seguridad y Operación`.
- [ ] `grafana-auth.png` — panel de intentos de login y rate limiting.
- [ ] `grafana-security-events.png` — eventos de seguridad por tipo.
- [ ] `prometheus-targets.png` — targets `securenotes` y `prometheus` en `up`.
- [ ] `prometheus-alerts.png` — reglas de alerta cargadas.

### Dependencias y repositorio

- [ ] `dependabot-pr.png` — Pull Request de Dependabot.
- [ ] `dependabot-checks.png` — checks en verde.
- [ ] `dependabot-automerge.png` — auto-merge para parches.
- [ ] `github-security.png` — alertas de seguridad / CodeQL / Trivy.
- [ ] `repo-estructura.png` — estructura del repositorio.
- [ ] `commits.png` — historial de commits simples.

## Cómo obtener cada captura

| Evidencia | Procedimiento |
|-----------|---------------|
| Jenkins | Abrir `http://localhost:8080` → job → Stage View |
| GitHub Actions | GitHub → Actions → DevSecOps CI |
| npm audit | `cd legacy/vulnerable-app && npm audit` y `cd app && npm audit` |
| Tests | `npm --prefix app test` |
| ZAP | Abrir `reports/zap/zap-report.html` |
| Grafana | `http://localhost:3001` → dashboard SecureNotes |
| Prometheus | `http://localhost:9090/targets` y `/alerts` |
| Dependabot | GitHub → Pull requests → filtrar `dependabot` |
| Commits | `git log --oneline --graph` |

## Recomendaciones

- Capture la barra de URL o el título de la ventana para evidenciar el contexto.
- No incluya secretos, tokens ni contraseñas visibles.
- Use formato PNG y resolución legible (mínimo 1280 px de ancho).
- Numere las capturas si el informe lo requiere (`figura-01.png`, etc.).
