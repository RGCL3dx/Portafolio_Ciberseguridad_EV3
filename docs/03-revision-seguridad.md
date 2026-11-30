# 03 · Revisión de seguridad, hallazgos y correcciones

## 1. Metodología

La revisión combinó técnicas **estáticas**, **dinámicas** y de **cadena de
suministro**, aplicadas sobre dos artefactos:

| Artefacto | Rol | Ubicación |
|-----------|-----|-----------|
| `legacy/vulnerable-app` | Línea base insegura (evidencia del "antes") | Express 4.16, JWT 8.5, MySQL, EJS |
| `app` | Versión remediada (el "después") | Express 5.3, JWT 9.0, SQLite, Zod |

Controles aplicados:

1. **Revisión manual de código** guiada por OWASP Top 10 (2021) y CWE.
2. **SCA** (Software Composition Analysis): `npm audit` sobre ambos proyectos.
3. **SAST**: ESLint con `eslint-plugin-security`, Semgrep (OWASP Top 10, Node,
   secretos) y Gitleaks.
4. **DAST**: OWASP ZAP baseline/full sobre la aplicación desplegada.
5. **Pruebas de seguridad automatizadas**: 25 casos en Node Test Runner.
6. **Escaneo de contenedor**: Trivy sobre la imagen final.

## 2. Hallazgos y correcciones

Severidad según CVSS/OWASP. Cada hallazgo tiene una prueba o control que impide
su regresión.

| # | Vulnerabilidad | CWE | OWASP 2021 | Sev. | Código vulnerable | Corrección en `app` | Verificación |
|---|----------------|-----|------------|------|-------------------|---------------------|--------------|
| 1 | SQL Injection | CWE-89 | A03 | Crítica | Concatenación en `db.query` (`legacy/server.js`) | Sentencias preparadas con parámetros y validación Zod | `notes.test`, revisión de `db.js` |
| 2 | XSS reflejado | CWE-79 | A03 | Alta | `res.send('<h1>Hola ' + name)` | Escape de salida + CSP + `sanitize-html` | `security.test` (headers) |
| 3 | XSS almacenado | CWE-79 | A03 | Alta | Nota guardada y devuelta sin sanear | `sanitizeHtml` al escribir y `escapeJson` al responder | `notes.test` |
| 4 | Command Injection | CWE-78 | A03 | Crítica | `exec('ping ' + host)` | `dns.lookup` sin shell y validación de host | *DNS no permite inyección* |
| 5 | Path Traversal | CWE-22 | A01 | Alta | `fs.readFile(path.join(dir, req.query.file))` | `path.basename`, allowlist y confinamiento al directorio | *bloquea path traversal* |
| 6 | SSRF | CWE-918 | A10 | Alta | `axios.get(req.query.url)` | Allowlist de destinos y bloqueo de IP privadas | *SSRF/allowlist* |
| 7 | Secretos hardcodeados | CWE-798 | A02 | Alta | `JWT_SECRET = 'secreto123'` | Variables de entorno validadas al arranque | `config.js` + Gitleaks |
| 8 | JWT sin algoritmo | CWE-347 | A02 | Alta | `jwt.verify(token, secret)` sin `algorithms` | HS256 fijo, issuer/audience y expiración 15 min | `auth.test` |
| 9 | IDOR | CWE-639 | A01 | Alta | `SELECT * FROM notes WHERE id = ?` sin dueño | Filtro por `owner_id` en lectura/escritura/borrado | `notes.test` |
| 10 | Prototype Pollution | CWE-1321 | A03 | Alta | `Object.assign({}, req.body)` | Esquemas Zod con objetos estrictos | `validate.js` |
| 11 | Hash débil (MD5) | CWE-916 | A02 | Alta | `md5(password)` | `bcryptjs` con coste 12 | `auth.test` |
| 12 | Fuga por errores | CWE-209 | A05 | Media | `res.status(500).send(err.stack)` | Manejador central con mensajes genéricos y `requestId` | *400 sin stack* |
| 13 | CORS permisivo | CWE-942 | A05 | Media | `app.use(cors())` | Allowlist explícita y sin credenciales para orígenes desconocidos | *CORS no refleja orígenes* |
| 14 | Sin rate limiting | CWE-307 | A07 | Alta | Login sin límite | `express-rate-limit` global + login (5 intentos/15 min) | *rate limiting bloquea fuerza bruta* |
| 15 | Sin cabeceras de seguridad | CWE-693 | A05 | Media | Sin Helmet | Helmet, CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Permissions-Policy` | `security.test` |
| 16 | Dependencias obsoletas | CWE-1104 | A06 | Crítica | 12 vulnerabilidades (2 críticas, 7 altas, 3 bajas) | Actualización y reducción de superficie; 0 vulnerabilidades | `npm audit` |
| 17 | Sin CSRF | CWE-352 | A01 | Alta | Formularios sin token | Double-submit HMAC con cookie `SameSite=Strict` | *CSRF rechazado* |
| 18 | Cookies inseguras | CWE-614 | A05 | Media | Cookie sin flags | `HttpOnly`, `Secure` en producción, `SameSite=Strict`, `Path=/` | `security.test` |
| 19 | Fuerza bruta / enumeración | CWE-307 | A07 | Media | Mensajes distintos y sin bloqueo | Mensaje genérico, tiempo constante y rate limit | `auth.test` |
| 20 | Sin auditoría | CWE-778 | A09 | Media | Sin registros | `audit_log` + logs estructurados + métricas | `admin.test` |
| 21 | Caída por promesa no capturada | CWE-248 | A05 | Alta | `await axios.get()` sin `try/catch` | Rutas `async` con `next(error)` y manejador global | `security.test` (DNS) |

## 3. Evidencia de dependencias

### 3.1 Línea base (`legacy/vulnerable-app`)

Salida real de `npm audit --json` guardada en
[`reports/dependency/legacy-audit.json`](../reports/dependency/legacy-audit.json):

```text
total: 12  (critical: 2, high: 7, low: 3)
```

| Paquete | Severidad | Ejemplo de aviso |
|---------|-----------|------------------|
| `ejs@3.1.6` | Crítica | Template injection |
| `minimist@1.2.0` | Crítica | Prototype pollution |
| `express@4.16.0` | Alta | Open redirect / XSS en `redirect()` |
| `jsonwebtoken@8.5.0` | Alta | Bypass de validación de firma |
| `lodash@4.17.15` | Alta | Command injection / prototype pollution |
| `axios@0.21.1` | Alta | SSRF, CSRF, DoS, prototype pollution |
| `body-parser`, `path-to-regexp`, `qs` | Alta | DoS / ReDoS / prototype pollution |
| `cookie`, `send`, `serve-static` | Baja | Caracteres fuera de rango / XSS |

### 3.2 Versión corregida (`app`)

Salida real en
[`reports/dependency/app-audit.json`](../reports/dependency/app-audit.json):

```json
{
  "auditReportVersion": 2,
  "vulnerabilities": {},
  "metadata": { "vulnerabilities": { "total": 0 } }
}
```

Inventario de versiones en
[`reports/dependency/app-dependencies.json`](../reports/dependency/app-dependencies.json).

### 3.3 Explotación controlada de la línea base

La aplicación legacy se ejecutó en un contenedor aislado, accesible solo por
`127.0.0.1:3200` y por la red interna de Docker. El script
[`scripts/legacy-exploit-demo.mjs`](../scripts/legacy-exploit-demo.mjs) reproduce
los fallos sin depender de MySQL:

```text
$ LEGACY_BASE_URL=http://127.0.0.1:3200 \
  LEGACY_INTERNAL_URL=http://127.0.0.1:3001 \
  node scripts/legacy-exploit-demo.mjs

[VULNERABLE] CORS permisivo (CWE-942): Access-Control-Allow-Origin: *
[VULNERABLE] XSS reflejado (CWE-79): El cuerpo contiene el script sin escapar (HTTP 200)
[VULNERABLE] Path traversal (CWE-22): Se obtuvo package.json fuera del directorio permitido (HTTP 200)
[VULNERABLE] SSRF (CWE-918): El servidor accedió a un recurso interno (HTTP 200)
[VULNERABLE] Command injection (CWE-78): Se ejecutó "echo ZAP_INJECTED" en el servidor (HTTP 200)
[NO REPRODUCIDO] JWT alg=none (CWE-347): Token sin firma procesado con HTTP 500
[VULNERABLE] Prototype pollution (CWE-1321): El endpoint procesa configuraciones con __proto__ (HTTP 200)

Resumen: 6/7 vulnerabilidades reproducidas en la línea base.
```

> `jsonwebtoken@8.5.0` rechaza el token sin firma con `jwt signature is
> required` (HTTP 500), pero la configuración sigue siendo insegura al incluir
> `none` en `algorithms` y no validar emisor/audiencia. En la versión segura se
> fija `algorithms: ['HS256']` y se añaden `issuer`/`audience`.

Además, durante la prueba se observó una **caída del proceso** al invocar
`/api/fetch` con un destino inalcanzable: la promesa de `axios` no se captura y
Node termina con código 1.

```text
Error: connect ECONNREFUSED 127.0.0.1:3200
    at TCPConnectWrap.afterConnect (node:net:2083:16)
  code: 'ECONNREFUSED',
  ...
Node.js v24.22.3
```

Esto se clasifica como **CWE-248** (excepción no capturada) y se corrigió en la
versión segura con rutas `async` envueltas y un manejador global de errores.

## 4. Pruebas de seguridad

`app/test/security.test.js` y `app/test/api.test.js` cubren, entre otros:

| Área | Caso |
|------|------|
| Autenticación | Registro, login, logout, `/me`, contraseña débil, email duplicado |
| Sesión | Cookie `HttpOnly`, `SameSite`, expiración, token inválido |
| CSRF | Rechazo sin token, token inválido, rotación tras login |
| Autorización | Acceso a nota ajena (IDOR), acceso admin sin rol |
| Inyección | SQL parametrizado, comando, path traversal, payloads XSS |
| Entrada | JSON malformado, body sobredimensionado, tipos incorrectos |
| Cabeceras | CSP, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy` |
| CORS | Origen permitido y origen rechazado |
| Rate limiting | Bloqueo tras 5 intentos fallidos |
| Observabilidad | `/metrics` sin datos sensibles, `/healthz`, `/readyz` |

Resultado real: **25 pruebas, 25 aprobadas, 0 fallidas**, cobertura global
**93.77% líneas / 76.44% ramas / 90.53% funciones** (umbral: 80/60/80).

## 5. Hallazgos residuales aceptados

| ID | Hallazgo | Justificación | Mitigación |
|----|----------|---------------|------------|
| R-01 | ZAP 10049 *Non-Storable Content* (informativo) | La API envía `Cache-Control: no-store` de forma intencional | Riesgo aceptado; la cabecera es el control |
| R-02 | `@prometheus-io/client` declara engines `^22 \|\| ^24 \|\| >=26` | Node 25 local solo emite warning; runtime estable y probado | Imagen Docker fija en Node 24 LTS |
| R-03 | SQLite embebido sin cifrado en reposo | Entorno académico y datos no productivos | Volumen Docker aislado y permisos mínimos |
| R-04 | Jenkins con socket Docker | Necesario para construir/desplegar | Jenkins dedicado, sin jobs no confiables, red aislada |

## 6. Cómo reproducir la revisión

```bash
# SCA de la línea base
cd legacy/vulnerable-app
npm install --package-lock-only --ignore-scripts
npm audit --json > ../../reports/dependency/legacy-audit.json

# SCA + SAST + pruebas de la versión segura
cd ../..
node scripts/verify.mjs

# DAST
docker compose up -d --build
node scripts/zap-scan.mjs baseline
```

## 7. Conclusión de la revisión

- Se identificaron **20 categorías de vulnerabilidad** en la línea base, con
  **12 dependencias vulnerables** confirmadas por `npm audit`.
- Todas las categorías tienen una corrección implementada, una prueba asociada o
  un control compensatorio documentado.
- La versión desplegable queda con **0 vulnerabilidades de dependencias**, **0
  hallazgos altos/medios en ZAP** y **0 errores de lint de seguridad**.
- Los riesgos residuales son informativos o de infraestructura controlada y
  están registrados en la tabla anterior.
