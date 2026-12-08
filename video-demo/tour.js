// Graba el recorrido de SaveTheReview (sin audio). Uso: node tour.js
// Necesita la API (localhost:8000), el frontend (localhost:4200) y MySQL con los datos de demo
// recién cargados (php artisan migrate:fresh --seed). Ver README.md.
const { chromium } = require('playwright-core');
const { execFileSync } = require('child_process');
const http = require('http');
const path = require('path');
const fs = require('fs');

const APP = 'http://localhost:4200/';
const API = 'http://localhost:8000/api/v1';
const BACKEND = path.join(__dirname, '..', 'backend');
const OUT = path.join(__dirname, 'out');
const OVERLAY = fs.readFileSync(path.join(__dirname, 'overlay.js'), 'utf8');
// Usuarios de demo de database/seeders/DemoSeeder.php (datos ficticios)
const DUENO = { email: 'owner@demo.test', pass: 'password' };
const ENCARGADA = { email: 'palermo@demo.test', pass: 'password' };
// Cliente ficticio que califica durante la grabación
const CLIENTE = { nombre: 'Laura Méndez', mail: 'laura.mendez@example.com', tel: '+54 9 11 5555-0101' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let page, mouse = { x: 800, y: 450 };

async function ensureOverlay() {
  await page.evaluate(OVERLAY);
  await page.evaluate(() => { window.__tourManual = true; window.__tour.montar(); });
}
const T = (fn, arg) => page.evaluate(fn, arg);

const loc = (target) => (typeof target === 'string' ? page.locator(target).first() : target);
async function moveTo(target, { dur = 750, dx = 0, dy = 0 } = {}) {
  const l = loc(target);
  await l.scrollIntoViewIfNeeded();
  await sleep(120);
  const b = await l.boundingBox();
  const x = b.x + b.width / 2 + dx, y = b.y + b.height / 2 + dy;
  const steps = Math.max(12, Math.round(dur / 16));
  const x0 = mouse.x, y0 = mouse.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const px = x0 + (x - x0) * e, py = y0 + (y - y0) * e;
    await page.mouse.move(px, py);
    await T(([a, b]) => window.__tour && window.__tour.cursorAt(a, b), [px, py]);
    await sleep(dur / steps);
  }
  mouse = { x, y };
  return l;
}
async function click(target, opts) {
  await moveTo(target, opts);
  await sleep(180);
  await T(([a, b]) => window.__tour.ripple(a, b), [mouse.x, mouse.y]);
  await page.mouse.down(); await sleep(90); await page.mouse.up();
  await sleep(350);
}
async function type(target, text, delay = 70) {
  await click(target);
  await page.keyboard.type(text, { delay });
  await sleep(250);
}
async function spot(target, pad = 10) {
  const h = await loc(target).elementHandle();
  await page.evaluate(([el, p]) => window.__tour.spot(el, p), [h, pad]);
}
const unspot = () => T(() => window.__tour.unspot());
async function cap(chip, title, text, ms = 4200, side = 'right') {
  await T((o) => window.__tour.caption(o), { chip, title, text, ms, side });
  await sleep(ms);
}
const hideCap = () => T(() => window.__tour.hideCaption());
async function card(o, ms) {
  await T(() => window.__tour.cursorVisible(false));
  await T((x) => window.__tour.card(x), o);
  await sleep(ms);
  await T(() => window.__tour.hideCard());
  await sleep(900);
  await T(() => window.__tour.cursorVisible(true));
}
const acento = (a) => T((x) => window.__tour.acento(x), a);

async function login({ email, pass }, destino) {
  await page.goto(APP + 'login', { waitUntil: 'networkidle' });
  await ensureOverlay();
  await type('input[formcontrolname="email"]', email, 55);
  await type('input[formcontrolname="password"]', pass, 55);
  await click('button[type="submit"]');
  await page.waitForURL('**/' + destino);
  await page.waitForLoadState('networkidle');
  await ensureOverlay();
  await sleep(700);
}
async function logout() {
  await click('mat-toolbar button[mat-button]');
  await sleep(500);
  await click(page.locator('button[mat-menu-item]', { hasText: 'Cerrar sesión' }));
  await page.waitForURL('**/login');
}
async function nav(texto) {
  await click(page.locator('mat-nav-list a', { hasText: texto }));
  await page.waitForLoadState('networkidle');
  await sleep(900);
}

// ── Datos previos a la grabación (por la API, no se ven en el video) ──────────
async function api(method, url, token, body) {
  const res = await fetch(API + url, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
  return res.headers.get('content-type')?.includes('json') ? res.json() : res.text();
}

// El mailer "log" deja el mail completo en laravel.log: se toma la parte HTML del último aviso de caso
function ultimoMailDeCaso() {
  const log = fs.readFileSync(path.join(BACKEND, 'storage', 'logs', 'laravel.log'), 'utf8');
  const i = log.lastIndexOf('To: palermo@demo.test');
  if (i < 0) throw new Error('No se encontró el mail del caso en laravel.log');
  const parte = log.slice(log.indexOf('Content-Type: text/html', i));
  const m = /\r?\n\r?\n([\s\S]*?)\r?\n--/.exec(parte);
  const qp = m[1].replace(/=\r?\n/g, '');
  const bytes = [];
  for (let k = 0; k < qp.length; k++) {
    if (qp[k] === '=' && /^[0-9A-F]{2}$/.test(qp.slice(k + 1, k + 3))) { bytes.push(parseInt(qp.slice(k + 1, k + 3), 16)); k += 2; }
    else bytes.push(...Buffer.from(qp[k], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

(async () => {
  const { token } = await api('POST', '/auth/login', null, { email: DUENO.email, password: DUENO.pass });
  const { data: sucursales } = await api('GET', '/branches', token);
  const palermo = sucursales.find((b) => b.code === 'PAL');
  const qrSvg = await api('GET', `/branches/${palermo.id}/qr?format=svg`, token);

  const stageHtml = fs.readFileSync(path.join(__dirname, 'stage.html'), 'utf8');
  const srv = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(stageHtml); }).listen(0);
  const STAGE = `http://127.0.0.1:${srv.address().port}/`;

  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--hide-scrollbars'] });
  const ctx = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    recordVideo: { dir: OUT, size: { width: 1600, height: 900 } },
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
  });
  await ctx.addInitScript(OVERLAY);
  page = await ctx.newPage();
  const t0 = Date.now();

  // ── Portada ─────────────────────────────────────────────
  await page.goto(STAGE, { waitUntil: 'networkidle' });
  await ensureOverlay();
  await T((svg) => window.stage.qr(svg), qrSvg);
  await card({ kicker: 'Reseñas · Recuperación de clientes', title: 'SaveTheReview',
    sub: 'Un QR por sucursal para escuchar a cada cliente y recuperar a los insatisfechos antes de que se vayan.' }, 5200);

  // ── Parte 1: el cliente ─────────────────────────────────
  await card({ kicker: 'Parte 1', title: 'La experiencia del <em>cliente</em>', sub: 'Escanea, califica y listo: sin descargar nada ni registrarse.',
    items: ['QR en la mesa', 'Una sola pantalla', 'Contacto opcional'] }, 4600);
  await acento('cliente');
  await T(() => window.stage.show('cliente'));
  await sleep(900);
  await cap('Cliente', 'Un QR en cada mesa', 'Cada sucursal tiene su propio código, listo para imprimir.', 4000);
  await sleep(600);
  await T((url) => window.stage.openPhone(url), palermo.public_url);
  const phone = page.frameLocator('#phone');
  await phone.locator('.stars').waitFor({ timeout: 90000 });
  await sleep(700);
  await cap('Cliente', 'Califica en segundos', 'Una sola pantalla, pensada para el celular.', 3200);
  await moveTo(phone.locator('button.star').nth(4), { dur: 900 });
  await sleep(250);
  await moveTo(phone.locator('button.star').nth(2), { dur: 500 });
  await sleep(250);
  await click(phone.locator('button.star').nth(1), { dur: 500 });
  await sleep(800);
  await cap('Cliente', 'Puede contar qué pasó', 'Motivo, comentario y, si quiere, sus datos para que lo contacten.', 4200);
  await click(phone.locator('mat-chip-option').first());
  await type(phone.locator('textarea[name="comment"]'), 'Tardaron mucho con la comida y nadie nos avisó.', 45);
  await type(phone.locator('input[name="contact_name"]'), CLIENTE.nombre, 55);
  await type(phone.locator('input[name="contact_email"]'), CLIENTE.mail, 40);
  await type(phone.locator('input[name="contact_phone"]'), CLIENTE.tel, 45);
  await click(phone.locator('mat-checkbox'));
  await click(phone.locator('button.send'));
  await phone.locator('.done').waitFor();
  await sleep(600);
  await cap('Cliente', 'La misma respuesta para cualquier puntaje', 'Sin review gating: todos ven este mensaje y la invitación a Google, sin incentivos.', 5200);
  await hideCap();

  // El caso ya se abrió: se procesa la cola para que el mail quede en el log
  execFileSync('php', ['artisan', 'queue:work', '--stop-when-empty'], { cwd: BACKEND, stdio: 'ignore' });
  const mailHtml = ultimoMailDeCaso();
  const { data: casos } = await api('GET', '/cases?per_page=1', token);
  const caso = casos[0];

  // ── Parte 2: la encargada ───────────────────────────────
  await card({ kicker: 'Parte 2', title: 'La encargada <em>recupera</em> al cliente', sub: 'Con una calificación baja se abre un caso para la encargada de la sucursal.',
    items: ['Aviso por mail', 'Datos de contacto', 'Notas e historial'] }, 4800);
  await acento('encargado');
  await T(([s, h]) => window.stage.mail(s, h), [`Nuevo caso de recuperación en Palermo (${caso.rating.score}/5)`, mailHtml]);
  await T(() => window.stage.show('mail'));
  await sleep(900);
  await cap('Encargada', 'Le llega un aviso al instante', 'Con la calificación, el motivo y el comentario del cliente.', 4600);
  await moveTo(page.frameLocator('#mail-body').locator('a.button, a[href*="/casos/"]').first(), { dur: 1000 });
  await sleep(900);
  await hideCap();

  await login(ENCARGADA, 'casos');
  await cap('Encargada', 'Sus casos, el más nuevo arriba', 'Solo ve los de su sucursal, con estado y antigüedad.', 4000);
  const fila = page.locator('tr.mat-mdc-row').first();
  await spot(fila, 6);
  await sleep(1600);
  await unspot();
  await click(fila);
  await page.waitForURL('**/casos/*');
  await page.waitForLoadState('networkidle');
  await ensureOverlay();
  await sleep(900);
  await cap('Encargada', 'Todo lo que necesita para responder', 'Qué pasó y cómo contactar al cliente: mail, teléfono o WhatsApp.', 4800);
  await spot('.contact-actions', 10);
  await sleep(1800);
  await unspot();
  await type('textarea[name="note"]', 'Llamé a Laura, le pedimos disculpas y la invitamos a volver con un postre de regalo.', 32);
  await click(page.locator('button', { hasText: 'Guardar nota' }));
  await sleep(900);
  await click(page.locator('button', { hasText: 'Marcar contactado' }));
  await sleep(1200);
  await cap('Encargada', 'Cada paso queda registrado', 'Las notas y los cambios de estado arman el historial del caso.', 4000);
  await click(page.locator('button', { hasText: 'Marcar resuelto' }));
  await page.locator('mat-dialog-container textarea').waitFor();
  await sleep(500);
  await type('mat-dialog-container textarea', 'Vuelve el sábado con su familia. Quedó conforme con la respuesta.', 32);
  await click(page.locator('mat-dialog-container button', { hasText: 'Cerrar caso' }));
  await sleep(1400);
  await cap('Encargada', 'Cliente recuperado', 'El caso se cierra con un resumen de cómo terminó.', 3800);
  await hideCap();
  await logout();
  await ensureOverlay();

  // ── Parte 3: el dueño ───────────────────────────────────
  await card({ kicker: 'Parte 3', title: 'El dueño ve <em>todo el negocio</em>', sub: 'Métricas de todas las sucursales en un solo panel.',
    items: ['Panel de métricas', 'Sucursales y QR', 'Configuración'] }, 4800);
  await acento('dueno');
  await login(DUENO, 'dashboard');
  await page.locator('mat-card.headline').waitFor({ timeout: 60000 });
  await page.locator('app-ratings-chart canvas').waitFor({ timeout: 60000 });
  await sleep(800);
  await cap('Dueño', 'El resumen del mes', 'Cuántos clientes insatisfechos se detectaron y cuántos se recuperaron.', 4400);
  await spot('mat-card.headline', 8);
  await sleep(1500);
  await spot('.kpis', 10);
  await cap('Dueño', 'Los números que importan', 'Promedio, calificaciones bajas, tasa de recuperación y tiempo de primera respuesta.', 5000);
  await unspot();
  await hideCap();
  await page.evaluate(() => window.scrollBy(0, 0));
  await moveTo('.chart-card', { dur: 900 });
  await spot('.row', 10);
  await cap('Dueño', 'Tendencia y motivos', 'Calificaciones por día y qué genera las experiencias malas.', 4600);
  await unspot();
  await click('mat-select');
  await sleep(500);
  await click(page.locator('mat-option', { hasText: 'Últimos 90 días' }));
  await page.waitForLoadState('networkidle');
  await sleep(1600);
  await hideCap();

  await nav('Sucursales');
  await cap('Dueño', 'Sucursales y encargados', 'Cada sucursal con su encargado, su umbral y el link a Google.', 4000);
  await click(page.locator('button', { hasText: 'QR' }).first());
  await sleep(600);
  await spot('.mat-mdc-menu-panel', 6);
  await cap('Dueño', 'El QR, listo para imprimir', 'En PNG o SVG, y se puede regenerar si hace falta.', 4000);
  await unspot();
  await page.keyboard.press('Escape');
  await sleep(500);
  await hideCap();
  await nav('Configuración');
  await cap('Dueño', 'Reglas a medida', 'Qué puntaje abre un caso y en cuánto tiempo se escala al dueño si nadie responde.', 4800);
  await hideCap();

  // ── Cierre ──────────────────────────────────────────────
  await T(() => window.__tour.cursorVisible(false));
  await T(() => window.__tour.card({ kicker: 'SaveTheReview', title: 'Cada cliente insatisfecho,<br><em>una oportunidad</em>',
    sub: 'Escuchar, responder a tiempo y medir el resultado, sucursal por sucursal.' }));
  await sleep(7500);

  console.log('duración aprox:', Math.round((Date.now() - t0) / 1000), 's');
  const video = page.video();
  await ctx.close();
  await browser.close();
  srv.close();
  fs.renameSync(await video.path(), path.join(OUT, 'recorrido.webm'));
  console.log('ok', path.join(OUT, 'recorrido.webm'));
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
