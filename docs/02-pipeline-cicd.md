# 02 · Pipeline CI/CD con Jenkins

## 1. Objetivo

Automatizar **construcción**, **pruebas** y **despliegue** con controles de
seguridad obligatorios, de modo que ninguna versión con vulnerabilidades
conocidas o hallazgos altos llegue a staging.

El pipeline está definido en [`Jenkinsfile`](../Jenkinsfile) (Declarative
Pipeline) y se ejecuta en Jenkins LTS con Docker CLI y Docker Compose.

## 2. Etapas del pipeline

| # | Etapa | Comando principal | Qué valida | Evidencia |
|---|-------|-------------------|------------|-----------|
| 1 | Preparación | `node --version`, `docker compose version` | Herramientas disponibles | Consola Jenkins |
| 2 | Instalación | `npm ci` | Lockfile reproducible | Build log |
| 3 | SCA | `npm audit --json` + `audit-gate.mjs` | 0 HIGH/CRITICAL sin justificar | `reports/dependency/npm-audit.json` |
| 4 | SAST | ESLint security | Patrones inseguros | Consola + `reports/eslint.json` |
| 5 | SAST | Semgrep OWASP Top 10 / Node / Secrets | Vulnerabilidades de código | `reports/semgrep.json` |
| 6 | Secret scan | Gitleaks | Secretos en el repositorio | `reports/gitleaks.json` |
| 7 | Pruebas | `npm run test:ci` | 25 pruebas de seguridad + cobertura | `reports/junit.xml` |
| 8 | Build | `docker build` | Imagen multi-stage no root | Imagen `securenotes:BUILD_NUMBER` |
| 9 | Container scan | Trivy | 0 HIGH/CRITICAL con fix | Consola Jenkins |
| 10 | Deploy | `docker compose up -d --build` | Stack saludable | Contenedores `Up (healthy)` |
| 11 | Smoke | `smoke-test.mjs` | Salud, CSRF, login, notas | Consola |
| 12 | DAST | OWASP ZAP baseline/full | 0 alertas de riesgo alto | `reports/zap/zap-report.html` |
| 13 | Monitoreo | Prometheus/Grafana health + métricas | Observabilidad operativa | Consola |

## 3. Quality gates

El pipeline **falla** si ocurre cualquiera de estos eventos:

- `npm audit` reporta vulnerabilidades HIGH o CRITICAL no incluidas en
  `security/audit-allowlist.json`.
- ESLint encuentra errores o warnings.
- Semgrep detecta reglas de severidad `ERROR`.
- Gitleaks detecta un secreto fuera de la allowlist académica.
- Alguna prueba unitaria o de seguridad falla.
- Cobertura inferior a 80% líneas, 60% ramas o 80% funciones.
- Trivy detecta HIGH/CRITICAL con parche disponible.
- El healthcheck o el smoke test fallan.
- ZAP reporta una alerta de riesgo **Alto** (`riskcode=3`).

## 4. Configuración de Jenkins

### 4.1 Arranque local (Linux / WSL2)

```bash
# Desde la raíz del repositorio
docker compose --env-file .env -f jenkins/docker-compose.yml up -d --build
```

Requisitos:

- Docker socket disponible en `/var/run/docker.sock`.
- `DOCKER_GID` con el GID del socket:

  ```bash
  export DOCKER_GID=$(stat -c '%g' /var/run/docker.sock)
  ```

- Jenkins en <http://localhost:8080>.
- Usuario y contraseña: `JENKINS_ADMIN_ID` / `JENKINS_ADMIN_PASSWORD` de `.env`.

### 4.2 Configuration as Code

[`jenkins/casc/jenkins.yaml`](../jenkins/casc/jenkins.yaml) define:

- Usuario administrador local sin registro público.
- Credenciales globales:
  - `securenotes-jwt-secret`
  - `securenotes-csrf-secret`
  - `securenotes-grafana-admin`
- Job `securenotes-cicd` apuntando a `Jenkinsfile` en la rama `main`.
- Polling SCM cada 5 minutos.

La contraseña de Jenkins nunca se escribe en el repositorio: se inyecta desde
`.env` al contenedor y JCasC la consume en el arranque.

### 4.3 Plugins

[`jenkins/plugins.txt`](../jenkins/plugins.txt) declara:

`configuration-as-code`, `credentials-binding`, `docker-workflow`, `git`,
`htmlpublisher`, `job-dsl`, `junit`, `pipeline-stage-view`, `timestamper`,
`ws-cleanup`, `build-timeout`, `ansicolor` y `workflow-aggregator`.

## 5. Parámetros del job

| Parámetro | Default | Descripción |
|-----------|---------|-------------|
| `DEPLOY_STACK` | `true` | Despliega app + Prometheus + Grafana |
| `RUN_DAST` | `true` | Ejecuta ZAP |
| `ZAP_MODE` | `baseline` | `baseline` o `full` (activo) |
| `APP_URL` | `http://127.0.0.1:3000` | URL para smoke test |

## 6. Ejecución manual

1. Abrir Jenkins → job `securenotes-cicd`.
2. **Build with Parameters**.
3. Seleccionar `DEPLOY_STACK=true`, `RUN_DAST=true`, `ZAP_MODE=baseline`.
4. Ejecutar y revisar **Stage View**.

Resultado esperado:

```text
Preparacion                     ✔
Instalacion de dependencias     ✔
SCA - Auditoria de dependencias ✔
SAST - ESLint + Semgrep + Gitleaks ✔
Pruebas unitarias y de seguridad ✔
Build imagen Docker             ✔
Escaneo de imagen con Trivy     ✔
Despliegue en staging           ✔
DAST - OWASP ZAP                ✔
Verificacion de monitoreo       ✔
Finished: SUCCESS
```

## 7. Capturas para el informe

Guardar en `docs/evidencias/`:

| Archivo sugerido | Contenido |
|------------------|-----------|
| `jenkins-stage-view.png` | Stage View con todas las etapas verdes |
| `jenkins-sca.png` | Etapa SCA y salida de `npm audit` |
| `jenkins-sast.png` | ESLint/Semgrep/Gitleaks |
| `jenkins-tests.png` | 25 pruebas y cobertura |
| `jenkins-build.png` | `docker build` y Trivy |
| `jenkins-deploy.png` | `docker compose ps` con healthy |
| `jenkins-zap.png` | Etapa ZAP y reporte publicado |
| `jenkins-monitoreo.png` | Verificación Prometheus/Grafana |

Ver [evidencias/README.md](evidencias/README.md).

## 8. Integración con GitHub Actions

El pipeline de Jenkins se complementa con
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml):

- Lint + pruebas + `npm audit`.
- CodeQL (SAST de GitHub).
- Build + Trivy + SARIF.
- ZAP baseline con contenedor efímero.

Dependabot abre Pull Requests semanales. El workflow
`dependabot-auto-merge.yml` habilita auto-merge **solo para parches** y solo si
todos los checks pasan.

## 9. Solución de problemas

| Síntoma | Causa probable | Acción |
|---------|----------------|--------|
| `permission denied /var/run/docker.sock` | GID incorrecto | Ajustar `DOCKER_GID` y reiniciar Jenkins |
| `JWT_SECRET must be set` | Credencial no creada | Revisar JCasC y logs de arranque |
| ZAP no genera reporte | App no responde | `docker compose ps`, `curl /healthz` |
| Compose falla por variable | `.env` ausente | `./scripts/setup-env.sh` |
| Trivy falla por CVE sin fix | Base image | Revisar `--ignore-unfixed` y actualizar imagen |
| Job no aparece | JCasC no aplicado | Revisar logs `Configuration as Code` |

## 10. Seguridad del propio Jenkins

- No se expone el puerto 50000 fuera de la red local.
- El socket Docker otorga privilegios equivalentes a root: el agente debe ser
  dedicado y no compartirse con jobs no confiables.
- Las credenciales se enmascaran en los logs (`credentials()`).
- El job usa `disableConcurrentBuilds()` y timeout de 45 minutos.
- Se conservan solo 20 builds y 10 artefactos para limitar exposición.
