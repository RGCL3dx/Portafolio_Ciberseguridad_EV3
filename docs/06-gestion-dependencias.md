# 06 · Gestión de dependencias y Dependabot

## 1. Objetivo

Mantener las dependencias actualizadas, detectar vulnerabilidades conocidas y
reducir la cadena de suministro sin romper la aplicación.

## 2. Estrategia

| Nivel | Herramienta | Frecuencia | Resultado |
|-------|-------------|------------|-----------|
| Desarrollo | `npm audit` + `scripts/verify.mjs` | Cada cambio | Falla ante HIGH/CRITICAL |
| CI | `npm audit` en Jenkins y GitHub Actions | Cada build/PR | Quality gate |
| Repositorio | Dependabot | Semanal (lunes) | Pull Requests agrupados |
| Imagen | Trivy | Cada build | Falla ante HIGH/CRITICAL con fix |
| Revisión | CODEOWNERS + PR template | Cada PR | Aprobación y checklist |

## 3. Configuración de Dependabot

Archivo: [`.github/dependabot.yml`](../.github/dependabot.yml)

| Ecosistema | Directorio | Horario | Grupo |
|------------|------------|---------|-------|
| npm | `/app` | Lunes 06:00 (America/Santiago) | `produccion`, `desarrollo` |
| npm | `/legacy/vulnerable-app` | Lunes 06:15 | `legacy` |
| docker | `/` | Lunes 06:30 | `imagenes` |
| docker | `/jenkins` | Lunes 06:40 | — |
| github-actions | `/` | Lunes 06:45 | `actions` |

Características:

- Límite de 10 PR abiertos por ecosistema.
- Etiquetas `dependencies`, `security`, `docker`, `ci`, `legacy`.
- Prefijos de commit `deps(app)`, `deps(legacy)`, `deps(docker)`, `deps(jenkins)`,
  `deps(actions)`.
- Agrupación de actualizaciones **minor** y **patch** para reducir ruido.
- Las actualizaciones **major** quedan como PR individuales para revisión.

### 3.1 Auto-merge controlado

Workflow: [`.github/workflows/dependabot-auto-merge.yml`](../.github/workflows/dependabot-auto-merge.yml)

- Se ejecuta solo para PR de `dependabot[bot]`.
- Habilita auto-merge **únicamente** para `version-update:semver-patch`.
- Requiere que pasen todos los checks (branch protection).
- En actualizaciones **major** comenta solicitando revisión manual de
  compatibilidad y seguridad.

## 4. Resultados de auditoría

### 4.1 Línea base vulnerable

Evidencia: [`reports/dependency/legacy-audit.json`](../reports/dependency/legacy-audit.json)

```text
total: 12
critical: 2  (ejs, minimist)
high: 7      (axios, body-parser, express, jsonwebtoken, lodash, path-to-regexp, qs)
low: 3       (cookie, send, serve-static)
```

Dependencias declaradas:

```json
{
  "axios": "0.21.1",
  "cors": "2.8.5",
  "ejs": "3.1.6",
  "express": "4.16.0",
  "jsonwebtoken": "8.5.0",
  "lodash": "4.17.15",
  "minimist": "1.2.0",
  "mysql": "2.18.1"
}
```

### 4.2 Versión corregida

Evidencia: [`reports/dependency/app-audit.json`](../reports/dependency/app-audit.json)

```text
total: 0
```

Dependencias principales:

| Paquete | Versión | Rol |
|---------|---------|-----|
| `express` | 5.3.0 | Framework HTTP |
| `helmet` | 8.3.0 | Cabeceras de seguridad |
| `jsonwebtoken` | 9.0.3 | Sesiones firmadas |
| `bcryptjs` | 3.0.3 | Hash de contraseñas |
| `zod` | 4.6.7 | Validación de entrada |
| `sanitize-html` | 2.18.2 | Sanitización XSS |
| `express-rate-limit` | 8.7.5 | Anti fuerza bruta |
| `cors` | 2.8.6 | CORS restringido |
| `pino` / `pino-http` | 10.4.0 / 11.0.0 | Logs estructurados |
| `@prometheus-io/client` | 0.16.1 | Métricas |

Inventario completo:
[`reports/dependency/app-dependencies.json`](../reports/dependency/app-dependencies.json)

### 4.3 Reducción de superficie

| Métrica | Legacy | Segura |
|---------|--------|--------|
| Dependencias directas | 8 | 12 |
| Vulnerabilidades | 12 | 0 |
| Críticas | 2 | 0 |
| Altas | 7 | 0 |
| Motor de plantillas | EJS (ejecuta código) | Ninguno |
| Cliente de BD | `mysql` con SQL concatenado | `node:sqlite` con prepared statements |

La versión segura tiene más dependencias directas porque incorpora controles
(Helmet, Zod, sanitización, rate limiting, métricas), pero **ninguna** con
vulnerabilidades conocidas y sin motores de plantilla en el servidor.

## 5. Quality gate de dependencias

`scripts/audit-gate.mjs`:

1. Lee el JSON de `npm audit`.
2. Cuenta vulnerabilidades por severidad.
3. Aplica excepciones de `security/audit-allowlist.json` (vacía por defecto).
4. Falla si hay HIGH o CRITICAL no justificadas.

```bash
cd app && npm audit --json > ../reports/dependency/app-audit.json
node scripts/audit-gate.mjs reports/dependency/app-audit.json security/audit-allowlist.json
```

Formato de excepción (solo con justificación y fecha):

```json
{
  "package": "ejemplo",
  "reason": "Sin parche disponible; control compensatorio documentado",
  "expires": "2026-12-31"
}
```

## 6. Flujo de actualización

```mermaid
flowchart LR
  D[Dependabot detecta update] --> PR[Pull Request]
  PR --> CI[CI: lint + tests + audit + Trivy]
  CI -->|falla| R[Revisión manual]
  CI -->|pasa y es patch| AM[Auto-merge]
  CI -->|pasa y es minor/major| RV[Revisión + aprobación]
  AM --> M[Merge a main]
  RV --> M
  M --> P[Pipeline Jenkins despliega staging]
```

## 7. Procedimiento de actualización manual

1. Revisar el PR: changelog, notas de seguridad y breaking changes.
2. Ejecutar localmente:

   ```bash
   npm --prefix app ci
   node scripts/verify.mjs
   ```

3. Levantar el stack y ejecutar smoke + ZAP:

   ```bash
   docker compose up -d --build
   node scripts/smoke-test.mjs
   node scripts/zap-scan.mjs baseline
   ```

4. Actualizar `CHANGELOG.md` y `docs/07-trazabilidad.md`.
5. Merge con squash y verificar el pipeline.

## 8. Evidencia para el informe

| Evidencia | Dónde obtenerla |
|-----------|-----------------|
| PR de Dependabot | Pestaña **Pull requests** de GitHub |
| Checks en verde | PR → **Checks** |
| Auto-merge configurado | PR → **Merge when ready** |
| Auditoría legacy | `reports/dependency/legacy-audit.json` |
| Auditoría segura | `reports/dependency/app-audit.json` |
| Trivy | Consola Jenkins / SARIF en GitHub Security |

Capturas sugeridas: `dependabot-pr.png`, `dependabot-checks.png`,
`npm-audit-legacy.png`, `npm-audit-app.png`.

## 9. Política de severidades

| Severidad | Plazo de remediación | Acción |
|-----------|----------------------|--------|
| Crítica | 7 días | Parche o mitigación inmediata; bloquea release |
| Alta | 14 días | Parche planificado; bloquea si es explotable |
| Media | 30 días | Actualización en el siguiente ciclo |
| Baja | 90 días | Se agrupa con mantenimiento |

## 10. Conclusión

- La línea base evidenció **12 vulnerabilidades** en dependencias.
- La versión corregida queda en **0 vulnerabilidades**.
- Dependabot mantiene el ciclo con PR semanales, agrupados y con auto-merge
  limitado a parches que pasan todos los controles.
- Cualquier excepción requiere justificación, fecha de expiración y revisión.
