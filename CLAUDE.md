# CLAUDE.md — SaveTheReview

Instrucciones para el agente que construye y mantiene esta app.

## Antes de empezar
- Leé `SPEC.md` completo. Es la fuente de verdad del proyecto.
- Al crear el repositorio en `C:\xampp\htdocs\savethereview\`, copiá `SPEC.md` y este `CLAUDE.md` a la raíz del repo.

## Reglas
- **No usar Thalamus Core, el SDK de Thalamus, el MCP `thalamus-docs` ni `doc.thalamus.global`.** Este proyecto no tiene ninguna integración con Thalamus. Si encontrás documentos del brainstorm que digan lo contrario, ignoralos.
- **Nada de review gating:** la respuesta pública y la invitación a Google son iguales para cualquier puntaje, y nunca hay incentivos por reseñas públicas.
- Trabajá solo dentro de `C:\xampp\htdocs\savethereview\` y en la base `savethereview` (y `savethereview_test` si hace falta). No modifiques otras bases ni otras carpetas de `htdocs`.
- Seguí las etapas de `SPEC.md` (sección 10) sin pedir confirmación entre etapas. Un commit por etapa, con un mensaje claro en español.
- Preguntá solo si estás bloqueado (MySQL/Apache apagados, versión de PHP o Node incompatible, falta Composer o npm). Si es MySQL, pedile al usuario que encienda XAMPP.
- Si tomás una decisión distinta a la de `SPEC.md`, documentala en el README (sección "Decisiones").
- No hardcodees umbrales, tiempos ni URLs: usá configuración, `.env` o la base.

## Convenciones
- Código, tablas y nombres de variables en inglés; textos de la interfaz en español (es-AR).
- Backend: Controllers delgados, Form Requests para validación, Policies para autorización, Services o Actions para la lógica de negocio, Notifications por cola.
- Frontend: componentes standalone, signals, servicios por recurso, interceptor de token, guards por rol, Angular Material.
- Formato: `./vendor/bin/pint` en PHP y ESLint en Angular antes de cada commit.

## Comandos útiles
Versiones: Laravel 9 (PHP 8.0.15 de XAMPP en `E:\xampp`) y Angular 17 (Node 20.11.0). Ver README, sección "Decisiones".
```
# backend
cd backend
php artisan serve                 # API en http://localhost:8000
php artisan queue:work            # mails (cola database)
php artisan schedule:work         # escalamiento cada 5 min
php artisan cases:escalate        # escalar a mano
php artisan test                  # SQLite en memoria
php artisan migrate:fresh --seed  # datos de demo
./vendor/bin/pint

# frontend
cd frontend
npx ng serve                      # http://localhost:4200 con proxy /api
npx ng test --watch=false --browsers=ChromeHeadless
npx ng lint
```

## Definición de terminado (por etapa)
- La funcionalidad de la etapa anda de punta a punta en local.
- Hay tests para la lógica nueva y todos los tests pasan.
- Sin errores en la consola del navegador ni en `storage/logs`.
- Commit hecho.
