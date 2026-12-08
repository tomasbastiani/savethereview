# Video de demostración

`savethereview_recorrido.mp4` es el recorrido de la app grabado en local con los datos ficticios de
`backend/database/seeders/DemoSeeder.php` (Parrilla Don Tito) y una clienta inventada que califica durante la grabación.
El MP4 no se versiona (pesa unos 90 MB).

Para regrabarlo, con MySQL, la API (`php artisan serve`) y el frontend (`npx ng serve`) corriendo:

```sh
cd backend && php artisan migrate:fresh --seed && cd ../video-demo
npm install                       # playwright-core y mp4-muxer; usa el Google Chrome instalado
node tour.js                      # graba out/recorrido.webm (sin audio, unos 4 minutos)
node compose.js out/recorrido.webm savethereview_recorrido.mp4 1.2   # 1080p + música, recorta el arranque en blanco
cd ../backend && php artisan migrate:fresh --seed   # borra lo que cargó la grabación
```

- `tour.js`: guion en tres partes (cliente, encargada, dueño). Toma el QR y el link público de la sucursal Palermo por la API,
  procesa la cola para que el mail del caso nuevo quede en `storage/logs/laravel.log` y lo muestra en una bandeja simulada.
- `stage.html`: escenas que no son pantallas de la app (el cartel con el QR, el teléfono con la pantalla pública en un iframe y el mail).
- `overlay.js`: textos animados, cursor, resaltados y portadas. `music.js`: música original generada con Web Audio.
- `sheet.js out/recorrido.webm 6`: miniaturas cada 6 segundos para revisar la grabación.
- La primera carga de cada pantalla con `ng serve` recién levantado tarda: si `tour.js` se corta esperando la pantalla pública, volvé a correrlo.
