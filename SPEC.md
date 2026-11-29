# SaveTheReview — Especificación para construir el MVP

> **Para el agente que construye la app.** Este documento es la fuente de verdad. Leelo completo antes de empezar.
> Contexto de producto (opcional): `../fichas/06-savethereview-feedback-antes-de-publicar.md` y `../fichas/00-plataforma-base-propia.md`.

---

## 0. Reglas que no se negocian

1. **No se usa Thalamus Core, el SDK de Thalamus ni ningún servicio de Thalamus.** No hay integraciones con ellos, ni MCP `thalamus-docs`, ni `doc.thalamus.global`. Si algún documento del brainstorm (`contexto-brainstorm-thalamus.md`, `arquitectura-final-*.md`, `profundizacion-*.md`) dice lo contrario, **no aplica**: no lo uses como guía. Todo se desarrolla nativamente con el stack de este documento.
2. **Nada de review gating.** La invitación a dejar reseña pública (Google) se muestra **igual a todos**, sin importar el puntaje. **Nunca se ofrece incentivo** a cambio de una reseña pública. El puntaje solo decide si se abre un caso interno de recuperación. Tiene que haber un test que lo verifique (ver 9.2).
3. **Trabajá en el entorno local** (XAMPP en Windows) y en la carpeta indicada en la sección 2. No toques nada fuera de esa carpeta, salvo crear la base de datos nueva.
4. **Construí la app completa siguiendo las etapas de la sección 10** sin pedir confirmación entre etapas. Hacé un commit de git al terminar cada una. Pará y preguntá solo si estás bloqueado (por ejemplo, MySQL apagado o una versión de PHP incompatible).
5. Los valores de configuración que este documento marca como "por defecto" pueden cambiar después: **no los hardcodees**, ponelos en configuración o en la base.

## 1. Qué es la app

Un negocio (restaurante, local, franquicia) pone un **QR por sucursal**. El cliente lo escanea, califica su experiencia en una sola pantalla y opcionalmente deja un comentario y un contacto.

- Si la calificación es **baja**, se abre automáticamente un **caso de recuperación** asignado al encargado de esa sucursal, y se le avisa por mail. El encargado contacta al cliente, registra lo que hizo y cierra el caso.
- **A todos los clientes** se les muestra la misma pantalla final: un agradecimiento y, si la sucursal tiene configurado su link de Google, una invitación neutral a contar su experiencia ahí.
- El **dueño** ve un panel con métricas: calificaciones, promedio, casos abiertos y resueltos, tasa de recuperación y motivos de queja más frecuentes.

## 2. Entorno y estructura

| Ítem | Valor |
|---|---|
| Sistema | Windows + XAMPP (Apache + MySQL/MariaDB). El usuario enciende XAMPP si hace falta. |
| Carpeta raíz | `C:\xampp\htdocs\savethereview\` (si XAMPP está en otra ruta, usá su `htdocs`) |
| Backend | `savethereview\backend\` (Laravel) |
| Frontend | `savethereview\frontend\` (Angular) |
| Base de datos | **Nueva**: `savethereview`, charset `utf8mb4`, collation `utf8mb4_unicode_ci`. Usuario por defecto de XAMPP (`root`, sin contraseña) salvo que el usuario indique otro. Sin tocar otras bases. |
| Base de tests | SQLite en memoria si `pdo_sqlite` está habilitado; si no, una base `savethereview_test` en MySQL. |
| Git | Repositorio en la carpeta raíz, con `.gitignore` adecuado (`vendor`, `node_modules`, `.env`, etc.). |

**Cómo se ejecuta en local:**
- API: `php artisan serve` → `http://localhost:8000`. Alternativa: servirla con Apache desde `backend/public`. Elegí la opción más simple y documentala.
- Frontend: `ng serve` → `http://localhost:4200`, con proxy `/api` → API.
- Colas y scheduler: driver de colas `database`; en local, `php artisan queue:work` y `php artisan schedule:work`.
- Mail en local: `MAIL_MAILER=log`, para que los mails queden en `storage/logs`.

### Versiones
- **Laravel:** la última versión estable. **Antes de instalar, verificá `php -v`**: si el PHP de XAMPP no cumple el mínimo de la última versión de Laravel, usá la última versión de Laravel compatible con ese PHP y anotalo en el README (o avisá al usuario si conviene actualizar PHP).
- **Angular:** la última versión estable compatible con el Node instalado (`node -v`). Si Node no alcanza, avisá.
- Composer y npm: verificá que estén instalados antes de empezar.

## 3. Stack y decisiones técnicas

| Tema | Decisión |
|---|---|
| API | Laravel, API REST JSON bajo `/api/v1` |
| Autenticación | Laravel Sanctum con **tokens Bearer** (API tokens). El frontend guarda el token y lo manda en `Authorization`. |
| Autorización | Policies de Laravel + roles simples en una columna `role` (no hace falta un paquete de permisos) |
| Multi-empresa | Una sola base; columna `company_id` en todas las tablas de negocio, más un **global scope** que filtra por la empresa del usuario logueado. Ningún usuario puede ver datos de otra empresa (con test). |
| Frontend | Angular con componentes standalone, signals, router con guards, HttpClient con interceptor de token y de errores |
| UI | **Angular Material**, responsive. La pantalla pública de calificación es **mobile-first**, liviana y sin login. |
| Idioma y zona | Interfaz en español (es-AR); zona horaria `America/Argentina/Buenos_Aires`; fechas en formato dd/mm/aaaa |
| QR | Generado en el backend (por ejemplo con `endroid/qr-code` o `bacon/bacon-qr-code`), descargable en PNG y SVG |
| Mail | Laravel Notifications por mail, enviadas por cola |
| Tests | Feature tests de la API con PHPUnit o Pest; tests unitarios mínimos en Angular para servicios clave |
| Calidad | Laravel Pint para el formato de PHP y ESLint en Angular; código y nombres de tablas en inglés, textos de UI en español |

## 4. Roles y permisos

| Rol | Qué puede hacer |
|---|---|
| `owner` (dueño) | Todo dentro de su empresa: sucursales, usuarios encargados, configuración, motivos, ver todas las calificaciones y casos, panel completo |
| `manager` (encargado) | Ver y gestionar **solo los casos y calificaciones de sus sucursales**; agregar notas, cambiar el estado, reasignar dentro de su sucursal |
| Cliente (anónimo) | Solo la pantalla pública de calificación, sin cuenta |

Un encargado puede tener una o varias sucursales (tabla pivote).

## 5. Modelo de datos

Todas las tablas de negocio tienen `id`, `created_at` y `updated_at`. Usar foreign keys con índices.

**companies**
- `name`, `slug` (único), `timezone` (por defecto `America/Argentina/Buenos_Aires`)
- `low_score_threshold` (int, por defecto **3**): calificación ≤ este valor = baja
- `escalation_minutes` (int, por defecto **120**)

**users**
- `company_id`, `name`, `email` (único), `password`, `role` (`owner` | `manager`), `is_active` (bool)

**branches** (sucursales)
- `company_id`, `name`, `code` (único dentro de la empresa), `address` (nullable)
- `public_token` (string aleatorio de 32 caracteres, único): **es lo que va en el QR. Nunca el id.**
- `google_review_url` (nullable)
- `low_score_threshold` (nullable; si está vacío se usa el de la empresa)
- `is_active` (bool)

**branch_user** (pivote): `branch_id`, `user_id`

**feedback_reasons** (motivos de queja configurables)
- `company_id`, `label`, `sort_order`, `is_active`
- Seed por defecto para cada empresa nueva: Demora · Atención · Calidad del producto · Precio · Limpieza · Otro

**ratings** (calificaciones)
- `company_id`, `branch_id`
- `score` (tinyint 1–5)
- `comment` (text nullable, máximo 1000)
- `feedback_reason_id` (nullable)
- `contact_name`, `contact_email`, `contact_phone` (nullables)
- `contact_consent` (bool): obligatorio si se dejó algún dato de contacto
- `channel` (`qr` por ahora)
- `is_low` (bool, calculado al guardar con el umbral vigente)
- `ip_hash` (hash con sal de la IP, para limitar abusos; **nunca la IP en claro**), `user_agent` (nullable)

**recovery_cases** (casos de recuperación)
- `company_id`, `branch_id`, `rating_id` (único: un caso por calificación)
- `assigned_user_id` (nullable)
- `status`: `open` → `contacted` → `resolved` | `unresolved`
- `first_response_at` (nullable): primera nota o cambio de estado
- `resolved_at` (nullable), `escalated_at` (nullable)
- `resolution_summary` (text nullable)

**case_notes**: `recovery_case_id`, `user_id`, `body` (text)

**case_status_history**: `recovery_case_id`, `user_id` (nullable si fue el sistema), `from_status`, `to_status`

**usage_events** (métricas y facturación futura): `company_id`, `branch_id` (nullable), `user_id` (nullable), `type` (por ejemplo `REVIEW_CAPTURED`, `CASE_OPENED`, `CASE_RESOLVED`, `CASE_ESCALATED`), `payload` (JSON)

Además, las tablas estándar de Laravel: `personal_access_tokens`, `jobs`, `failed_jobs`, `notifications` y `cache`.

## 6. Reglas de negocio

1. **Calificación baja:** `score <= (branch.low_score_threshold ?? company.low_score_threshold)`. Por defecto: 1, 2 o 3 de 5.
2. **Al guardar una calificación:**
   - Se registra el evento `REVIEW_CAPTURED` con `{score, branch_id, channel}`.
   - Si es baja, se crea un `recovery_case` en estado `open`. Se asigna al primer encargado activo de la sucursal (el de menos casos abiertos; si empatan, el de menor id); si no hay encargado, queda sin asignar. Se notifica por mail al asignado, o a los dueños si no hay asignado. Se registra `CASE_OPENED`.
3. **Respuesta pública idéntica:** el endpoint público devuelve la misma estructura y el mismo contenido para cualquier puntaje: mensaje de agradecimiento y `google_review_url` de la sucursal (si existe). Nunca menciona premios ni condiciona nada a la calificación.
4. **Contacto:** todos los campos de contacto son opcionales. Si se completa alguno, `contact_consent` tiene que ser `true` (checkbox: "Acepto que me contacten para resolver mi experiencia").
5. **Estados del caso:** `open → contacted → resolved | unresolved`. También se permite `open → resolved | unresolved`. Cada cambio queda en `case_status_history`. Al pasar a `resolved` o `unresolved`, el `resolution_summary` es obligatorio. Un caso cerrado se puede reabrir solo con rol `owner` (vuelve a `open`).
6. **Primera respuesta:** `first_response_at` se completa con la primera nota o el primer cambio de estado hecho por un usuario.
7. **Escalamiento:** un comando programado cada 5 minutos busca casos `open` sin `first_response_at` que superen `escalation_minutes` y sin `escalated_at`. Notifica por mail a los dueños, completa `escalated_at` y registra `CASE_ESCALATED`.
8. **Anti-abuso:** el endpoint público tiene un límite de **5 calificaciones por hora por IP y sucursal** (throttle de Laravel), un campo honeypot oculto (si viene con datos, se descarta en silencio y se responde igual) y validación estricta.
9. **Sucursal inactiva o token inexistente:** la pantalla pública muestra "Este código ya no está activo" y no guarda nada.
10. **Privacidad:** no se guardan IPs en claro; los datos personales nunca van en URLs; los datos de contacto solo los ven usuarios de esa empresa.

## 7. API (`/api/v1`)

Respuestas JSON. Errores de validación con el formato estándar 422 de Laravel. Listados paginados (`?page=`, `?per_page=`, máximo 100).

### Públicos (sin autenticación)
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/public/branches/{public_token}` | Nombre de la empresa y la sucursal, logo si existe, lista de motivos activos |
| POST | `/public/branches/{public_token}/ratings` | Crea una calificación. Body: `score`, `comment?`, `feedback_reason_id?`, `contact_name?`, `contact_email?`, `contact_phone?`, `contact_consent?`, `website` (honeypot). Respuesta igual para todos: `{ message, google_review_url }` |

### Autenticación
| Método | Ruta | Descripción |
|---|---|---|
| POST | `/auth/register` | Crea empresa + usuario `owner` + motivos por defecto. Body: `company_name`, `name`, `email`, `password` |
| POST | `/auth/login` | Devuelve token + usuario |
| POST | `/auth/logout` | Revoca el token |
| GET | `/auth/me` | Usuario, rol, empresa, sucursales asignadas |

### Dueño (`owner`)
| Método | Ruta | Descripción |
|---|---|---|
| GET/PUT | `/company` | Ver y editar la empresa (nombre, umbral, minutos de escalamiento) |
| CRUD | `/branches` | Sucursales; `POST /branches/{id}/regenerate-token` invalida el QR anterior |
| GET | `/branches/{id}/qr?format=png\|svg` | Descarga el QR que apunta a `{FRONTEND_URL}/r/{public_token}` |
| CRUD | `/users` | Encargados: alta con contraseña inicial, asignación de sucursales, activar o desactivar |
| CRUD | `/feedback-reasons` | Motivos de queja |

### Dueño y encargado (filtrado por permisos)
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/ratings` | Filtros: `branch_id`, `from`, `to`, `score`, `is_low` |
| GET | `/cases` | Filtros: `status`, `branch_id`, `assigned_user_id`, `from`, `to` |
| GET | `/cases/{id}` | Detalle: calificación, contacto, notas, historial de estados |
| POST | `/cases/{id}/notes` | Agrega una nota |
| PATCH | `/cases/{id}/status` | Body: `status`, `resolution_summary?` |
| PATCH | `/cases/{id}/assign` | Body: `user_id` (dentro de la sucursal) |
| GET | `/dashboard?from=&to=&branch_id=` | Métricas de la sección 8.4 |

## 8. Pantallas (Angular)

### 8.1 Pública: calificar (`/r/:token`), mobile-first, sin login
1. Encabezado con el nombre del local y la sucursal.
2. "¿Cómo fue tu experiencia?" con 5 estrellas grandes y táctiles (obligatorio).
3. Al elegir el puntaje, aparecen de forma opcional y **sin cambiar según el puntaje**:
   - motivo (chips con los motivos activos)
   - comentario
   - "¿Querés que te contactemos?": nombre, mail o teléfono, y checkbox de consentimiento
4. Botón "Enviar".
5. **Pantalla final idéntica para todos:** "¡Gracias por tu opinión! Nos ayuda a mejorar." Y si hay `google_review_url`: botón secundario "Contar mi experiencia en Google", sin premio ni condición.
6. Estados: cargando, token inválido o inactivo, error de red (con botón para reintentar) y límite de envíos alcanzado.

### 8.2 Autenticación
Login, registro de empresa y logout. Si el token vence, vuelve al login.

### 8.3 Panel interno (layout con menú lateral)
- **Casos** (pantalla principal para el encargado): lista con filtros por estado y sucursal, estado con colores, antigüedad ("hace 25 min") y marca de "escalado".
- **Detalle del caso:** calificación (estrellas, motivo, comentario), contacto con botones "mailto:" y "tel:" (y WhatsApp `https://wa.me/` si hay teléfono), notas en orden cronológico, cambio de estado (pide el resumen al cerrar), reasignación e historial de estados.
- **Calificaciones:** tabla paginada con filtros.
- **Sucursales** (owner): ABM, descarga del QR, link de Google, umbral propio y regeneración del QR con confirmación.
- **Usuarios** (owner): ABM de encargados y asignación de sucursales.
- **Configuración** (owner): datos de la empresa, umbral por defecto, minutos de escalamiento y motivos.

### 8.4 Panel del dueño (`/dashboard`)
Filtros: período (por defecto los últimos 30 días) y sucursal. Tarjetas e indicadores:
- Total de calificaciones y promedio de puntaje
- Porcentaje de calificaciones bajas
- Casos abiertos, resueltos y no resueltos
- **Tasa de recuperación** = resueltos / (resueltos + no resueltos)
- Tiempo promedio hasta la primera respuesta
- Casos escalados
- Top 5 de motivos en calificaciones bajas
- Gráfico de calificaciones por día (podés usar una librería liviana de gráficos)
- Comparación entre sucursales (tabla)

El texto destacado del panel tiene que verse así: **"Este mes: 40 clientes insatisfechos detectados, 31 recuperados."**

## 9. Calidad, tests y seguridad

### 9.1 Tests obligatorios del backend (feature tests)
- Registro y login; acceso denegado sin token.
- **Aislamiento entre empresas:** un usuario de la empresa A no puede leer ni modificar sucursales, calificaciones, casos ni usuarios de la empresa B (404 o 403).
- Un encargado solo ve casos y calificaciones de sus sucursales.
- Una calificación baja crea un caso asignado y envía una notificación (`Notification::fake()`); una calificación alta no crea caso.
- Se respetan el umbral por sucursal y el umbral por defecto de la empresa.
- Transiciones de estado válidas e inválidas; resumen obligatorio al cerrar; reapertura solo con `owner`.
- `first_response_at` se completa con la primera acción.
- El comando de escalamiento escala solo los casos que corresponden y no escala dos veces.
- Throttle del endpoint público y honeypot.
- Token inexistente o sucursal inactiva → no se guarda nada.

### 9.2 Test anti review gating (obligatorio)
Enviar calificaciones con puntaje 1 y 5 a la misma sucursal y verificar que **la respuesta JSON pública sea idéntica** (mismo mensaje, mismo `google_review_url`, mismas claves).

### 9.3 Seguridad
- Contraseñas con hash (bcrypt o argon por defecto de Laravel).
- CORS permitido solo para `http://localhost:4200` en local (configurable por `.env`).
- Validación con Form Requests en todos los endpoints.
- Policies en todos los recursos.
- `.env` fuera de git; `.env.example` completo.

## 10. Etapas (un commit al terminar cada una)

1. **Preparación:** verificar PHP, Composer, Node y npm; crear la estructura de carpetas, git y la base `savethereview`; instalar Laravel y Angular; dejar funcionando "hola mundo" API ↔ frontend con proxy.
2. **Base:** migraciones completas, modelos, global scope multi-empresa, Sanctum, registro, login, logout y `me`; seeders de demo; tests de autenticación y de aislamiento.
3. **Configuración del dueño:** empresa, sucursales (con QR), encargados y motivos; API + pantallas; tests.
4. **Flujo público:** pantalla `/r/:token` + endpoint de calificación + creación automática del caso + mail por cola; throttle y honeypot; tests, incluido el anti review gating.
5. **Gestión de casos:** listado, detalle, notas, estados, asignación e historial; pantallas para el encargado; tests.
6. **Escalamiento:** comando programado + notificación + tests.
7. **Panel del dueño:** endpoint de métricas + dashboard con gráfico; tests de los cálculos.
8. **Cierre:** README, revisión de textos, estados vacíos y errores, Pint y ESLint, todos los tests en verde.

## 11. Datos de demo (seeders)

- Empresa "Parrilla Don Tito" con 2 sucursales: "Palermo" (con `google_review_url` de ejemplo) y "Centro".
- Usuarios (credenciales de prueba, solo para local):
  - `owner@demo.test` / `password` (dueño)
  - `palermo@demo.test` / `password` (encargado de Palermo)
  - `centro@demo.test` / `password` (encargado de Centro)
- Alrededor de 120 calificaciones de los últimos 60 días con distintos puntajes y motivos, y sus casos en distintos estados (algunos escalados), para que el panel se vea con datos.
- Una segunda empresa "Café Ejemplo", con datos propios, para probar el aislamiento.

## 12. Entregables

- App funcionando en `C:\xampp\htdocs\savethereview\`.
- `README.md` en la raíz con:
  - requisitos y versiones usadas
  - cómo crear la base y configurar el `.env`
  - comandos para levantar la API, el frontend, las colas y el scheduler
  - cómo correr los tests
  - usuarios de demo
  - URL de ejemplo de la pantalla pública
  - decisiones tomadas que difieran de este documento y por qué
  - pendientes o ideas para la próxima iteración
- Todos los tests en verde.
- Historial de git con un commit por etapa.

## 13. Fuera de alcance (no construir)

- Integración con Google (API de reseñas o respuestas automáticas).
- Puntos, cupones o fidelización.
- Notificaciones push y app móvil nativa.
- WhatsApp automatizado (solo el link `wa.me` manual en el caso).
- IA y análisis de sentimiento.
- Pagos y facturación.
- Subida de archivos o fotos.
- Cualquier cosa de Thalamus Core o su SDK.
