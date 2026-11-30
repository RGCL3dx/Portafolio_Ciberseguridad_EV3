# Aplicaci贸n vulnerable de referencia (legacy)

> **ADVERTENCIA:** este directorio contiene c贸digo **deliberadamente vulnerable**.
> Su 煤nico prop贸sito es evidenciar la l铆nea base de la revisi贸n de seguridad de
> la Evaluaci贸n Parcial N掳3 (OCY1102). **No debe ejecutarse en producci贸n ni
> exponerse a redes p煤blicas.**

## Uso previsto

1. Sirve como evidencia del estado "antes" de la revisi贸n.
2. Sus dependencias antiguas se auditan con `npm audit` para demostrar la
   gesti贸n de vulnerabilidades de terceros.
3. Cada hallazgo est谩 mapeado a su correcci贸n en la aplicaci贸n segura
   (`/app`) y en `docs/03-revision-seguridad.md`.

## Vulnerabilidades incluidas

| # | Vulnerabilidad | CWE | Endpoint |
|---|----------------|-----|----------|
| 1 | SQL Injection | CWE-89 | `GET /api/login` |
| 2 | XSS reflejado | CWE-79 | `GET /api/hello` |
| 3 | Command Injection | CWE-78 | `GET /api/ping` |
| 4 | Path Traversal | CWE-22 | `GET /api/download` |
| 5 | SSRF | CWE-918 | `GET /api/fetch` |
| 6 | Secretos hardcodeados | CWE-798 | `server.js` |
| 7 | JWT sin restricci贸n de algoritmo | CWE-347 | `GET /api/me` |
| 8 | Prototype Pollution | CWE-1321 | `GET /api/preferences` |
| 9 | IDOR | CWE-639 | `GET /api/notes/:id` |
| 10 | XSS almacenado | CWE-79 | `POST /api/users` |
| 11 | Hash d茅bil (MD5) | CWE-916 | `POST /api/users` |
| 12 | Fuga de informaci贸n por errores | CWE-209 | varios |
| 13 | CORS permisivo | CWE-942 | `app.use(cors())` |
| 14 | Ausencia de rate limiting | CWE-307 | login |
| 15 | Ausencia de cabeceras de seguridad | CWE-693 | aplicaci贸n |
| 16 | Dependencias obsoletas | CWE-1104 | `package.json` |

## Ejecutar la auditor铆a de dependencias

```bash
cd legacy/vulnerable-app
npm install --package-lock-only --ignore-scripts
npm audit --json > ../../reports/dependency/legacy-audit.json
```

El resultado se conserva como evidencia en `reports/dependency/`.

## Ejecuci髇 aislada para pruebas de seguridad

```bash
docker build -t securenotes-legacy:local legacy/vulnerable-app
docker run -d --name securenotes-legacy --network securenotes_securenet \
  -p 127.0.0.1:3200:3001 securenotes-legacy:local

LEGACY_BASE_URL=http://127.0.0.1:3200 \
LEGACY_INTERNAL_URL=http://127.0.0.1:3001 \
node scripts/legacy-exploit-demo.mjs

ZAP_TARGET=http://securenotes-legacy:3001 \
ZAP_REPORT_DIR=reports/zap-legacy \
ZAP_NETWORK=securenotes_securenet \
node scripts/zap-scan.mjs baseline
```

Resultados reales:

- Explotaci髇 controlada: **6/7** vulnerabilidades reproducidas.
- ZAP baseline: **0 altas, 2 medias, 2 bajas, 1 informativa**.
- Hallazgo adicional: ca韉a del proceso por promesa no capturada (CWE-248).

Los reportes quedan en `reports/zap-legacy/`. Detener y eliminar el contenedor:

```bash
docker rm -f securenotes-legacy
```
