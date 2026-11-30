# 01 · Arquitectura de la solución

## 1. Contexto

La empresa **SecureDev** necesita incorporar seguridad en todas las etapas del
ciclo de vida del desarrollo. La auditoría interna detectó cuatro problemas:

1. Falta de pruebas de seguridad automatizadas en el pipeline.
2. Gestión deficiente de dependencias y actualizaciones.
3. Documentación y trazabilidad insuficientes para auditorías.
4. Monitorización inadecuada del entorno de producción.

La solución implementa un pipeline **CI/CD** con Jenkins y Docker, análisis
estático y dinámico, gestión de dependencias con Dependabot y observabilidad con
Prometheus/Grafana.

## 2. Vista general

```mermaid
flowchart TB
  subgraph Desarrollo
    DEV[Desarrollador]
    GH[GitHub + Dependabot]
  end

  subgraph CI["Jenkins (CI/CD)"]
    CHECKOUT[Checkout]
    SCA[SCA: npm audit]
    SAST[SAST: ESLint, Semgrep, Gitleaks]
    TESTS[Pruebas + cobertura]
    BUILD[Build imagen Docker]
    TRIVY[Trivy imagen]
    DEPLOY[Deploy staging]
    DAST[OWASP ZAP]
  end

  subgraph Staging["Stack Docker"]
    APP[SecureNotes API]
    DB[(SQLite)]
    PROM[Prometheus]
    GRAF[Grafana]
  end

  DEV -->|push / PR| GH
  GH -->|webhook / polling| CHECKOUT
  CHECKOUT --> SCA --> SAST --> TESTS --> BUILD --> TRIVY --> DEPLOY --> DAST
  DEPLOY --> APP
  APP --> DB
  APP -->|/metrics| PROM
  PROM --> GRAF
  PROM -->|alertas| GRAF
  DAST -->|reportes| GH
```

## 3. Componentes

| Componente | Responsabilidad | Tecnología |
|------------|-----------------|------------|
| API SecureNotes | Autenticación, notas, auditoría, métricas | Node.js 24 · Express 5 |
| Base de datos | Persistencia de usuarios, notas y auditoría | SQLite (`node:sqlite`) |
| Jenkins | Orquestación del pipeline y quality gates | Jenkins LTS + JCasC |
| Docker | Empaquetado y despliegue reproducible | Multi-stage, usuario no root |
| OWASP ZAP | Pruebas dinámicas de seguridad | Baseline / Full / Automation |
| Prometheus | Recolección y evaluación de métricas | Prometheus 3 |
| Grafana | Visualización y alertas | Grafana 11 |
| Dependabot | Actualización de dependencias | GitHub |
| GitHub Actions | CI complementario y CodeQL | GitHub |

## 4. Límites de confianza

```mermaid
flowchart LR
  U[Usuario / Navegador] -->|HTTPS| W[Proxy / TLS]
  W -->|HTTP interno| A[API]
  A --> D[(SQLite)]
  A -->|métricas| P[Prometheus]
  P --> G[Grafana]
  J[Jenkins] -->|Docker socket| H[Host Docker]
  Z[ZAP] -->|HTTP staging| A
```

- **Zona pública:** usuario y proxy TLS.
- **Zona de aplicación:** API y base de datos, sin exposición directa de SQLite.
- **Zona de observabilidad:** Prometheus y Grafana en red Docker interna.
- **Zona CI/CD:** Jenkins con acceso al socket Docker (privilegio alto, aislado).

## 5. Endpoints de la API

| Método | Ruta | Autenticación | Descripción |
|--------|------|---------------|-------------|
| GET | `/healthz` | No | Liveness |
| GET | `/readyz` | No | Readiness + base de datos |
| GET | `/metrics` | No (red interna) | Métricas Prometheus |
| GET | `/api/auth/csrf` | No | Emite token CSRF firmado |
| POST | `/api/auth/register` | CSRF | Registro con política de contraseña |
| POST | `/api/auth/login` | CSRF + rate limit | Login, cookie de sesión |
| POST | `/api/auth/logout` | Sesión + CSRF | Cierre de sesión |
| GET | `/api/auth/me` | Sesión | Datos del usuario actual |
| GET | `/api/notes` | Sesión | Notas del propietario |
| POST | `/api/notes` | Sesión + CSRF | Crear nota sanitizada |
| GET | `/api/notes/:id` | Sesión + ownership | Obtener nota propia |
| PUT | `/api/notes/:id` | Sesión + CSRF + ownership | Actualizar nota propia |
| DELETE | `/api/notes/:id` | Sesión + CSRF + ownership | Eliminar nota propia |
| GET | `/api/admin/audit` | Rol admin | Eventos de auditoría |
| GET | `/api/admin/stats` | Rol admin | Estadísticas |
| GET | `/api/tools/lookup` | Sesión | Resolución DNS sin shell |
| GET | `/api/tools/reports` | Sesión | Descarga confinada a `reports/` |

## 6. Modelo de datos

```mermaid
erDiagram
  USERS ||--o{ NOTES : owns
  USERS {
    int id PK
    string email UK
    string password_hash
    string role
    datetime created_at
  }
  NOTES {
    int id PK
    int owner_id FK
    string title
    string content
    datetime created_at
  }
  AUDIT_LOG {
    int id PK
    datetime ts
    string event
    string severity
    string actor
    string ip
    string user_agent
    string details
  }
```

- `users.email` es único y case-insensitive.
- `notes.owner_id` tiene clave foránea con `ON DELETE CASCADE`.
- `audit_log` no tiene FK para conservar evidencia tras eliminar usuarios.
- Índices en `notes.owner_id`, `audit_log.ts` y `audit_log.event`.

## 7. Flujo de autenticación

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant DB as SQLite
  C->>A: GET /api/auth/csrf
  A-->>C: Cookie sn_csrf + token firmado
  C->>A: POST /api/auth/login + X-CSRF-Token
  A->>DB: SELECT por email (prepared statement)
  A->>A: bcrypt.compare
  A-->>C: Cookie sn_session (HttpOnly) + nuevo CSRF
  C->>A: POST /api/notes + ambas cookies + CSRF
  A->>A: Verifica JWT + CSRF + ownership
  A->>DB: INSERT prepared
  A-->>C: 201 Created
```

## 8. Decisiones de diseño

| Decisión | Motivo | Alternativa descartada |
|----------|--------|------------------------|
| SQLite embebido | Sin servicio externo, reproducible en CI | MySQL (más superficie y costo) |
| JWT en cookie HttpOnly | Evita exposición a XSS en `localStorage` | Token en `localStorage` |
| CSRF double-submit firmado | Funciona sin sesión de servidor | `csurf` (deprecado) |
| Zod | Validación declarativa y mensajes seguros | Validación manual |
| Sanitización + JSON escape | Defensa en profundidad XSS | Solo confiar en el frontend |
| Node Test Runner | Sin dependencias de test adicionales | Jest/Vitest |
| Prometheus pull | Estándar de observabilidad | Logs únicamente |
| Dependabot | Integración nativa con GitHub | Renovate |

## 9. Modelo de amenazas (STRIDE)

| Amenaza | Ejemplo | Control |
|---------|---------|---------|
| Spoofing | Robo de sesión | JWT firmado, cookie HttpOnly, expiración 15 min |
| Tampering | Modificar nota ajena | Ownership en cada consulta |
| Repudiation | Negar acción | Auditoría con actor, IP y timestamp |
| Information disclosure | Stack traces, secretos | Errores genéricos, secretos en env |
| Denial of service | Fuerza bruta | Rate limiting y alertas |
| Elevation of privilege | Acceso admin | Roles verificados contra BD |
| XSS | Contenido malicioso | Sanitización, CSP, JSON escape |
| SQL Injection | `' OR 1=1 --` | Consultas parametrizadas + Zod |
| SSRF / Command Injection | URLs/hosts maliciosos | Allowlist, DNS sin shell |
| Supply chain | Dependencia vulnerable | Dependabot, npm audit, Trivy |

## 10. Requisitos de entorno

| Recurso | Mínimo |
|---------|--------|
| CPU | 2 vCPU |
| RAM | 4 GB (8 GB con Jenkins) |
| Disco | 10 GB |
| Docker | 24+ con Compose v2 |
| Node.js | 24+ (solo desarrollo local) |
| Navegador | Chrome/Firefox para Grafana |
