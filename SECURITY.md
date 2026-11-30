# Política de seguridad

## Versiones soportadas

| Versión | Soporte |
|---------|---------|
| `main` | Soporte activo |
| Ramas de feature | Solo mientras estén abiertas |

## Reporte de vulnerabilidades

No abra un issue público para vulnerabilidades de seguridad. Envíe un correo a
`security@securenotes.local` con:

- Descripción y componente afectado.
- Pasos de reproducción y evidencia.
- Impacto estimado (confidencialidad, integridad, disponibilidad).
- Versión o commit afectado.

El equipo confirma recepción en un plazo de 48 horas hábiles y entrega una
evaluación inicial en 5 días hábiles. El plazo objetivo de remediación es:

- Crítica: 7 días.
- Alta: 14 días.
- Media: 30 días.
- Baja: 90 días.

## Controles implementados

- Autenticación con bcrypt (coste 12), JWT HS256 con expiración de 15 minutos.
- Cookies `HttpOnly`, `SameSite=Strict` y `Secure` en producción.
- CSRF double-submit firmado con HMAC.
- Validación de entrada con Zod y consultas SQL parametrizadas.
- Sanitización de HTML y escape de JSON.
- Helmet, CSP, HSTS, `X-Frame-Options: DENY` y `Permissions-Policy`.
- Rate limiting global y específico de login.
- Registro de auditoría y métricas Prometheus.
- Pipeline con SCA, SAST, secret scanning, escaneo de contenedor y DAST.
- Dependabot con auto-merge limitado a parches que pasan CI.

## Manejo de secretos

- Los secretos viven en variables de entorno o en el gestor de credenciales de
  Jenkins/GitHub; nunca en el repositorio.
- `.env` está ignorado por Git. `scripts/setup-env.*` genera secretos aleatorios.
- Rotación recomendada: 90 días para JWT/CSRF y credenciales de servicio.
- Si un secreto se filtra: revocarlo, rotarlo, revisar auditoría y documentar el
  incidente en `docs/05-monitorizacion.md`.

## Divulgación responsable

No se permite explotar vulnerabilidades contra entornos de producción de
terceros. Las pruebas DAST se ejecutan únicamente contra el entorno de staging
desplegado por el pipeline.
