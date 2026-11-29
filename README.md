# SaveTheReview

Un negocio pone un **QR por sucursal**. El cliente lo escanea y califica su experiencia en una sola pantalla. Si la calificación es baja, se abre un **caso de recuperación** asignado al encargado de la sucursal, que recibe un mail. El dueño ve un panel con métricas.

**Nada de review gating:** la pantalla final y la invitación a Google son las mismas para cualquier puntaje, y nunca se ofrecen incentivos. El puntaje solo decide si se abre un caso interno. Un test lo verifica (`PublicRatingTest::test_public_response_is_identical_for_low_and_high_scores`).

La especificación completa está en [SPEC.md](SPEC.md).

---

## Requisitos y versiones usadas

| Herramienta | Versión en este equipo | Notas |
|---|---|---|
| XAMPP (Apache + MariaDB) | MariaDB 10.4.22 | Instalado en `E:\xampp` |
| PHP | 8.0.15 (el de XAMPP) | Extensiones: `pdo_mysql`, `pdo_sqlite`, `gd`, `mbstring`, `openssl`, `fileinfo`, `zip` |
| Composer | 2.7.4 | |
| Node / npm | 20.11.0 / 10.2.4 | |
| **Laravel** | **9.52** | Última versión compatible con PHP 8.0 (ver "Decisiones") |
| **Angular / Angular Material** | **17.3** | Última versión compatible con Node 20.11.0 (ver "Decisiones") |
| Laravel Sanctum | 3.x | Tokens Bearer |
| endroid/qr-code | 4.x | QR en PNG y SVG |
| Chart.js | 4.x | Gráfico del panel |

## Estructura

```
savethereview/
├── backend/    API Laravel (REST JSON bajo /api/v1)
├── frontend/   App Angular (standalone components + signals + Material)
├── SPEC.md     Especificación
└── CLAUDE.md   Instrucciones para agentes
```

## Puesta en marcha

### 1. Base de datos

Con XAMPP encendido (MySQL), crear la base:

```powershell
E:\xampp\mysql\bin\mysql.exe -uroot -e "CREATE DATABASE IF NOT EXISTS savethereview CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

### 2. Backend

```powershell
cd backend
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed
```

Variables propias del `.env` (todas tienen valor por defecto en `.env.example`):

| Variable | Para qué sirve |
|---|---|
| `FRONTEND_URL` | Base de los links de los QR (`{FRONTEND_URL}/r/{token}`) y de los mails |
| `CORS_ALLOWED_ORIGINS` | Orígenes permitidos (separados por coma). Local: `http://localhost:4200` |
| `IP_HASH_SALT` | Sal para guardar el hash de la IP (nunca se guarda la IP en claro). **Cambiala.** |
| `PUBLIC_RATINGS_PER_HOUR` | Límite de calificaciones por hora por IP y sucursal (5) |
| `SANCTUM_EXPIRATION_MINUTES` | Vencimiento de los tokens de sesión (10080 = 7 días) |
| `ESCALATION_CRON` | Frecuencia del comando de escalamiento (`*/5 * * * *`) |
| `DEFAULT_LOW_SCORE_THRESHOLD`, `DEFAULT_ESCALATION_MINUTES`, `DEFAULT_COMPANY_TIMEZONE` | Valores con los que se crea cada empresa nueva. Después se editan en la pantalla de Configuración (quedan en la base). |
| `QUEUE_CONNECTION=database`, `CACHE_DRIVER=database`, `MAIL_MAILER=log` | Colas y caché en MySQL; los mails quedan en `backend/storage/logs/laravel.log` |

### 3. Frontend

```powershell
cd frontend
npm install
```

## Cómo levantar todo en local

Cuatro terminales:

```powershell
cd backend; php artisan serve
```

```powershell
cd backend; php artisan queue:work
```

```powershell
cd backend; php artisan schedule:work
```

```powershell
cd frontend; npx ng serve
```

- API: <http://localhost:8000/api/v1/health>
- App: <http://localhost:4200> (el dev server de Angular hace proxy de `/api` a `localhost:8000`, ver `frontend/proxy.conf.json`)
- Los mails (caso nuevo, caso escalado) se envían por la cola: sin `queue:work` quedan pendientes en la tabla `jobs`.
- Para escalar a mano sin esperar al scheduler: `php artisan cases:escalate`.

## Tests

```powershell
cd backend; php artisan test
```

```powershell
cd frontend; npx ng test --watch=false --browsers=ChromeHeadless
```

- Backend: 55 feature tests con PHPUnit sobre SQLite en memoria (`phpunit.xml`). Cubren autenticación, aislamiento entre empresas, permisos de encargados, creación y asignación de casos, umbrales, transiciones de estado, primera respuesta, escalamiento, throttle, honeypot, tokens inactivos, métricas del panel y el **test anti review gating**.
- Frontend: 15 tests unitarios (Karma + Jasmine) de `AuthService`, interceptores y helpers.
- Formato: `./vendor/bin/pint` (PHP) y `npx ng lint` (ESLint).

## Usuarios de demo

Solo para uso local (los crea `php artisan migrate:fresh --seed`). Contraseña de todos: `password`.

| Mail | Rol | Empresa |
|---|---|---|
| `owner@demo.test` | Dueño | Parrilla Don Tito |
| `palermo@demo.test` | Encargada de Palermo | Parrilla Don Tito |
| `centro@demo.test` | Encargado de Centro | Parrilla Don Tito |
| `owner@cafe.test` | Dueña | Café Ejemplo (para probar aislamiento) |
| `recoleta@cafe.test` | Encargada de Recoleta | Café Ejemplo |

El seeder carga 120 calificaciones de los últimos 60 días para la parrilla (y 25 para el café), con casos en todos los estados y algunos escalados.

## Pantalla pública de ejemplo

Cada sucursal tiene un token aleatorio de 32 caracteres (se regenera en cada `migrate:fresh --seed`). Para obtener la URL:

- Desde la app: **Sucursales → QR → Abrir la pantalla pública**, o
- Desde la base:

```powershell
E:\xampp\mysql\bin\mysql.exe -uroot savethereview -N -e "select concat('http://localhost:4200/r/', public_token) from branches where code='PAL' and company_id=1"
```

Queda con la forma `http://localhost:4200/r/AbC123...` (32 caracteres).

## API (resumen)

Todo bajo `/api/v1`. Errores de validación con el formato 422 estándar de Laravel; listados paginados (`?page=`, `?per_page=`, máximo 100).

| Grupo | Endpoints |
|---|---|
| Público | `GET /public/branches/{token}` · `POST /public/branches/{token}/ratings` |
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` |
| Dueño | `GET/PUT /company` · CRUD `/branches` · `POST /branches/{id}/regenerate-token` · `GET /branches/{id}/qr?format=png\|svg` · CRUD `/users` · CRUD `/feedback-reasons` |
| Dueño y encargado | `GET /ratings` · `GET /cases` · `GET /cases/{id}` · `POST /cases/{id}/notes` · `PATCH /cases/{id}/status` · `PATCH /cases/{id}/assign` · `GET /dashboard` · `GET /feedback-reasons` |

## Decisiones

Diferencias con `SPEC.md` o detalles que la especificación dejaba abiertos:

1. **Laravel 9 y Angular 17, no las últimas versiones.** El PHP de XAMPP es 8.0.15 (la última versión de Laravel pide 8.2 o más) y Node es 20.11.0 (la última de Angular pide 20.19 o más). Se consultó y se eligió seguir con las versiones compatibles. **Ambas ya no reciben parches de seguridad** (`composer audit` muestra advertencias de Laravel 9). Ver "Pendientes".
2. **Ruta:** XAMPP está en `E:\xampp`, así que la app vive en `E:\xampp\htdocs\savethereview\`.
3. **Servidor de la API:** `php artisan serve` (lo más simple; no hay que tocar la configuración de Apache).
4. **Multi-empresa:** global scope por `company_id` usando `Auth::hasUser()` (no dispara la resolución del guard, así se evita una recursión con Sanctum). Los caminos sin usuario (pantalla pública, comandos, mails) filtran de forma explícita.
5. **403 vs 404:** recursos de otra empresa → **404** (el global scope los oculta). Un encargado que pide un caso de otra sucursal de su empresa → **403**.
6. **Umbral de calificación baja:** se acepta de 1 a 4 (con 5 todas las calificaciones abrirían caso).
7. **Asignación:** se puede reasignar a encargados activos de la sucursal **o a los dueños** de la empresa.
8. **Borrado:** una sucursal con calificaciones o un motivo ya usado no se pueden borrar (se piden desactivar), para no perder historial. Un dueño no puede desactivarse a sí mismo; los dueños no se borran desde la API.
9. **Eventos de uso extra:** además de los de la spec se registran `CASE_UNRESOLVED` y `CASE_REOPENED`.
10. **Throttle:** cuentan todos los intentos (también los rechazados por validación). La respuesta 429 es la misma para cualquier puntaje.
11. **Texto destacado del panel:** siempre es del **mes calendario en curso** ("Este mes: X clientes insatisfechos detectados, Y recuperados."), con el filtro de sucursal aplicado; las tarjetas y el gráfico usan el período elegido. "Recuperados" = casos de este mes en estado resuelto.
12. **Panel:** el endpoint `/dashboard` también responde a encargados (filtrado a sus sucursales), pero en la interfaz el panel se muestra solo al dueño.
13. **Logo:** el endpoint público devuelve `logo_url: null` porque la subida de archivos está fuera de alcance.
14. **Vencimiento de sesión:** los tokens vencen a los 7 días (configurable); al vencer, el frontend vuelve al login.
15. **Fechas:** se guardan en la zona `America/Argentina/Buenos_Aires` (`APP_TIMEZONE`). La columna `timezone` de la empresa se guarda pero todavía no cambia cálculos.
16. **Tamaño del frontend:** el panel interno se carga de forma diferida, así la pantalla pública pesa unos 180 kB comprimidos. El budget inicial de Angular se subió a 1 MB (sin comprimir) porque Material y el router ya lo superan.
17. **Métricas** calculadas en PHP sobre las filas filtradas (portables entre MySQL y SQLite); alcanza para los volúmenes del MVP.

## Pendientes e ideas para la próxima iteración

- **Actualizar PHP (8.3+) y Node (22 LTS)** y migrar a Laravel y Angular actuales, que tienen soporte de seguridad.
- Usar la zona horaria de cada empresa en el panel y en los mails.
- Supervisor (o servicio de Windows) para `queue:work` y `schedule:work`; SMTP real para los mails.
- Subida de logo de la empresa para la pantalla pública.
- Índices y agregaciones en SQL para el panel cuando crezcan los volúmenes.
- Tests end-to-end (Playwright) del flujo público y del detalle del caso.
- Exportar calificaciones y casos a CSV.
- Recuperación de contraseña por mail.
