# 04 · Pruebas dinámicas con OWASP ZAP

## 1. Objetivo

Validar la aplicación **en ejecución** para detectar problemas que el análisis
estático no ve: cabeceras, cookies, configuración del servidor, exposición de
información, CSRF, redirecciones y comportamiento ante entradas maliciosas.

## 2. Modalidades usadas

| Modalidad | Script | Tipo | Uso |
|-----------|--------|------|-----|
| Baseline | `zap-baseline.py` | Pasivo | Cada build / Pull Request |
| Full | `zap-full-scan.py` | Activo | Solo staging, antes de release |
| Automation Framework | `zap/automation.yaml` | Pasivo + activo + auth | Escaneo autenticado programado |

El pipeline de Jenkins ejecuta **baseline** por defecto y permite **full** por
parámetro (`ZAP_MODE`). GitHub Actions ejecuta baseline con
`zaproxy/action-baseline`.

## 3. Ejecución local

```bash
# 1. Levantar staging
docker compose up -d --build
node scripts/wait-for.mjs http://127.0.0.1:3000/healthz 120

# 2. Escaneo baseline
node scripts/zap-scan.mjs baseline

# 3. Escaneo activo (solo staging)
node scripts/zap-scan.mjs full
```

El script `scripts/zap-scan.mjs`:

1. Selecciona el target: `http://host.docker.internal:3000` en Windows,
   `http://127.0.0.1:3000` con `--network host` en Linux.
2. Monta `reports/zap/` como `/zap/wrk`.
3. Aplica `zap/rules.tsv` (reglas y excepciones justificadas).
4. Ejecuta el contenedor oficial `ghcr.io/zaproxy/zaproxy:stable`.
5. Invoca `scripts/zap-gate.mjs` para fallar el pipeline si hay riesgo alto.

## 4. Quality gate

`scripts/zap-gate.mjs` analiza el JSON y cuenta alertas por `riskcode`:

| Riesgo | Código | Acción |
|--------|--------|--------|
| Alto | 3 | **Falla el pipeline** |
| Medio | 2 | Falla si `ZAP_FAIL_ON_MEDIUM=true` |
| Bajo | 1 | Se reporta, no bloquea |
| Informativo | 0 | Se reporta |

## 5. Resultado real de la última ejecución

Comando:

```text
node scripts/zap-scan.mjs baseline
```

Salida (resumen):

```text
FAIL-NEW: 0   FAIL-INPROG: 0   WARN-NEW: 0   WARN-INPROG: 0
INFO: 0       IGNORE: 1       PASS: 67
OWASP ZAP: 0 altas, 0 medias, 0 bajas, 1 informativas
[OK] ZAP no reporta hallazgos de riesgo Alto.
```

Artefactos generados (no versionados por tamaño, reproducibles con el comando):

- `reports/zap/zap-report.html` — reporte navegable para el informe.
- `reports/zap/zap-report.json` — insumo del quality gate.
- `reports/zap/zap-report.md` — resumen legible.

### 5.1 Reglas aprobadas (67 PASS)

Entre las verificaciones que pasaron se incluyen:

- `Cookie No HttpOnly Flag` (10010) y `Cookie Without Secure Flag` (10011).
- `Cookie without SameSite Attribute` (10054).
- `Content Security Policy (CSP) Header Not Set` (10038) y `CSP` (10055).
- `Anti-clickjacking Header` (10020).
- `X-Content-Type-Options Header Missing` (10021).
- `Strict-Transport-Security Header` (10035) — presente en la configuración.
- `Server Leaks Information via X-Powered-By` (10037).
- `Absence of Anti-CSRF Tokens` (10202).
- `Information Disclosure - Debug Error Messages` (10023).
- `Directory Browsing` (10033) y `Source Code Disclosure` (10099).
- `Vulnerable JS Library` (10003).
- `Application Error Disclosure` (90022).
- `Loosely Scoped Cookie` (90033).

### 5.2 Único hallazgo informativo

| Regla | Nombre | Riesgo | Instancias | Decisión |
|-------|--------|--------|------------|----------|
| 10049 | Non-Storable Content | Informativo | 4 | **Ignorado con justificación** |

Motivo: la aplicación envía `Cache-Control: no-store` en respuestas de API,
errores y documentos estáticos para impedir que proxies o navegadores almacenen
datos de sesión. El propio control genera la alerta; no representa una debilidad.

La excepción está declarada en [`zap/rules.tsv`](../zap/rules.tsv) y aplicada en
la ejecución (`IGNORE: 1`).

### 5.3 Escaneo sobre el código vulnerable (línea base)

Para cumplir el requisito de **ejecutar las pruebas de seguridad sobre el código
vulnerable**, la aplicación legacy se empaquetó en una imagen aislada
(`legacy/vulnerable-app/Dockerfile`) y se conectó a la red interna del stack:

```bash
docker build -t securenotes-legacy:local legacy/vulnerable-app
docker run -d --name securenotes-legacy --network securenotes_securenet \
  -p 127.0.0.1:3200:3001 securenotes-legacy:local

ZAP_TARGET=http://securenotes-legacy:3001 \
ZAP_REPORT_DIR=reports/zap-legacy \
ZAP_NETWORK=securenotes_securenet \
node scripts/zap-scan.mjs baseline
```

Resultado real:

```text
FAIL-NEW: 0   FAIL-INPROG: 0   WARN-NEW: 4   WARN-INPROG: 0
INFO: 0       IGNORE: 1       PASS: 63
OWASP ZAP: 0 altas, 2 medias, 2 bajas, 1 informativas
```

| Regla | Nombre | Riesgo | Causa |
|-------|--------|--------|-------|
| 10055 | CSP: Failure to Define Directive with No Fallback | Medio | Sin CSP ni Helmet |
| 10098 | Cross-Domain Misconfiguration | Medio | `cors()` abierto |
| 10037 | Server Leaks Information via `X-Powered-By` | Bajo | Express por defecto |
| 10063 | Permissions Policy Header Not Set | Bajo | Sin cabecera |
| 10049 | Non-Storable Content | Informativo | Sin `Cache-Control` |

Los artefactos quedan en `reports/zap-legacy/` (`zap-report.json` y
`zap-report.md` versionados; HTML regenerable).

> El baseline es un escaneo **pasivo**, por lo que no explota XSS, SQLi ni
> command injection. Esos hallazgos se evidenciaron con el script
> `scripts/legacy-exploit-demo.mjs` (ver `docs/03-revision-seguridad.md`).

Comparación línea base vs versión corregida:

| Métrica | Legacy | Segura |
|---------|--------|--------|
| Riesgo alto | 0 | 0 |
| Riesgo medio | 2 | 0 |
| Riesgo bajo | 2 | 0 |
| Informativo | 1 | 1 (aceptado) |
| PASS | 63 | 67 |
| WARN | 4 | 0 |

## 6. Escaneo autenticado (Automation Framework)

`zap/automation.yaml` define:

- Contexto `securenotes` limitado a `/api/.*` y `/healthz`, excluyendo
  `/metrics` para no generar ruido.
- Autenticación JSON contra `/api/auth/login`.
- Spider, passive scan, active scan y reportes JSON/HTML.

```bash
docker run --rm --network securenotes_securenet \
  -v "$PWD/zap:/zap/wrk:ro" \
  -v "$PWD/reports/zap:/zap/wrk-out:rw" \
  ghcr.io/zaproxy/zaproxy:stable \
  zap.sh -cmd -autorun /zap/wrk/automation.yaml
```

> El escaneo activo puede crear o eliminar recursos. **Nunca** debe ejecutarse
> contra producción.

## 7. Interpretación y remediación

| Alerta típica | Causa | Remediación aplicada |
|---------------|-------|----------------------|
| Falta de CSP | Sin Helmet | `helmet` con `default-src 'none'`, `frame-ancestors 'none'` |
| Cookie sin flags | Cookies por defecto | `HttpOnly`, `SameSite=Strict`, `Secure` en producción |
| Sin anti-CSRF | Formularios sin token | Double-submit HMAC en todos los métodos mutables |
| Fuga de `X-Powered-By` | Express por defecto | `app.disable('x-powered-by')` |
| Mensajes de error verbosos | Stack traces | Manejador central con mensajes genéricos |
| Contenido cacheable | Respuestas sin control | `Cache-Control: no-store` |

## 8. Integración con el pipeline

- **Jenkins:** etapa `DAST - OWASP ZAP`; publica el HTML con `publishHTML` y
  archiva `reports/**`.
- **GitHub Actions:** job `dast` con `zaproxy/action-baseline@v0.14.0` y
  `fail_action: true`.
- **Evidencia:** capturas `jenkins-zap.png` y `zap-report.png` descritas en
  [`evidencias/README.md`](evidencias/README.md).

## 9. Conclusión

La aplicación desplegada **no presenta hallazgos de riesgo alto, medio ni bajo**
en el escaneo baseline. El único resultado informativo está justificado y
registrado. El gate queda configurado para bloquear cualquier regresión de
riesgo alto en builds futuros.
