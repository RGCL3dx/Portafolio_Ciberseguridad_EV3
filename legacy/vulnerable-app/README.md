# Aplicación vulnerable de referencia (legacy)

> **ADVERTENCIA:** este directorio contiene código **deliberadamente vulnerable**.
> Su único propósito es evidenciar la línea base de la revisión de seguridad de
> la Evaluación Parcial N°3 (OCY1102). **No debe ejecutarse en producción ni
> exponerse a redes públicas.**

## Uso previsto

1. Sirve como evidencia del estado "antes" de la revisión.
2. Sus dependencias antiguas se auditan con `npm audit` para demostrar la
   gestión de vulnerabilidades de terceros.
3. Cada hallazgo está mapeado a su corrección en la aplicación segura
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
| 7 | JWT sin restricción de algoritmo | CWE-347 | `GET /api/me` |
| 8 | Prototype Pollution | CWE-1321 | `GET /api/preferences` |
| 9 | IDOR | CWE-639 | `GET /api/notes/:id` |
| 10 | XSS almacenado | CWE-79 | `POST /api/users` |
| 11 | Hash débil (MD5) | CWE-916 | `POST /api/users` |
| 12 | Fuga de información por errores | CWE-209 | varios |
| 13 | CORS permisivo | CWE-942 | `app.use(cors())` |
| 14 | Ausencia de rate limiting | CWE-307 | login |
| 15 | Ausencia de cabeceras de seguridad | CWE-693 | aplicación |
| 16 | Dependencias obsoletas | CWE-1104 | `package.json` |

## Ejecutar la auditoría de dependencias

```bash
cd legacy/vulnerable-app
npm install --package-lock-only --ignore-scripts
npm audit --json > ../../reports/dependency/legacy-audit.json
```

El resultado se conserva como evidencia en `reports/dependency/`.
