// Hojas de miniaturas de un video: node sheet.js video.webm cadaSeg [desde] [hasta] [ancho]
const { chromium } = require('playwright-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const [file, every = '6', from = '0', to = '9999', w = '480'] = process.argv.slice(2);
const srv = http.createServer((req, res) => {
  if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<body style="margin:0;background:#111"></body>'); }
  const stat = fs.statSync(file);
  const range = req.headers.range;
  const type = file.endsWith('.mp4') ? 'video/mp4' : 'video/webm';
  if (range) {
    const [s, e] = range.replace('bytes=', '').split('-');
    const start = +s, end = e ? +e : stat.size - 1;
    res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Content-Type': type });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': type, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  }
}).listen(0);

(async () => {
  const port = srv.address().port;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto('http://127.0.0.1:' + port + '/');
  const res = await page.evaluate(async ({ url, every, from, to, w }) => {
    const v = document.createElement('video');
    v.src = url; v.muted = true; v.preload = 'auto';
    await new Promise((r) => (v.onloadedmetadata = r));
    // webm de Playwright: la duración se conoce recién al buscar al final
    if (!isFinite(v.duration)) { v.currentTime = 1e9; await new Promise((r) => (v.ontimeupdate = r)); v.ontimeupdate = null; }
    const dur = v.duration, times = [];
    for (let t = from; t <= Math.min(to, dur - 0.1); t += every) times.push(t);
    const h = Math.round(w * v.videoHeight / v.videoWidth), cols = Math.floor(1600 / w);
    const urls = [];
    for (let s = 0; s < times.length; s += cols * 4) {
      const chunk = times.slice(s, s + cols * 4);
      const c = document.createElement('canvas');
      c.width = cols * w; c.height = Math.ceil(chunk.length / cols) * (h + 22);
      const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < chunk.length; i++) {
        v.currentTime = chunk[i];
        await new Promise((r) => (v.onseeked = r));
        const x = (i % cols) * w, y = Math.floor(i / cols) * (h + 22);
        g.drawImage(v, x, y + 22, w - 4, h - 4);
        g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.fillText(chunk[i].toFixed(1) + 's', x + 4, y + 16);
      }
      urls.push(c.toDataURL('image/jpeg', 0.85));
    }
    return { dur, size: [v.videoWidth, v.videoHeight], urls };
  }, { url: `http://127.0.0.1:${port}/v`, every: +every, from: +from, to: +to, w: +w });
  const base = path.join(path.dirname(file), 'sheet');
  res.urls.forEach((u, i) => fs.writeFileSync(`${base}_${i + 1}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
  console.log('duración', res.dur.toFixed(1), 's | tamaño', res.size.join('x'), '| hojas', res.urls.length);
  await browser.close(); srv.close();
})();
