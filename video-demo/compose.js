// Monta el MP4 final: video grabado (escalado a 1080p, fundidos) + música. Uso:
//   node compose.js out/recorrido.webm salida.mp4 [recorteInicioSeg]
const { chromium } = require('playwright-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const [src, dst, trim = '0'] = process.argv.slice(2);
const files = {
  '/muxer.js': path.join(__dirname, 'node_modules/mp4-muxer/build/mp4-muxer.js'),
  '/music.js': path.join(__dirname, 'music.js'),
};
const srv = http.createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end('<script src="/muxer.js"></script><script src="/music.js"></script><body style="margin:0;background:#000">');
  }
  if (files[req.url]) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return fs.createReadStream(files[req.url]).pipe(res);
  }
  if (req.url === '/save' && req.method === 'POST') {
    const out = fs.createWriteStream(dst);
    req.pipe(out);
    return out.on('finish', () => res.end('ok'));
  }
  const stat = fs.statSync(src), range = req.headers.range;
  if (range) {
    const [s, e] = range.replace('bytes=', '').split('-');
    const start = +s, end = e ? +e : stat.size - 1;
    res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Content-Type': 'video/webm' });
    fs.createReadStream(src, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': 'video/webm', 'Accept-Ranges': 'bytes' });
    fs.createReadStream(src).pipe(res);
  }
}).listen(0);

(async () => {
  const port = srv.address().port;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  page.on('console', (m) => console.log('[page]', m.text()));
  await page.goto(`http://127.0.0.1:${port}/`);
  const r = await page.evaluate(async ({ trim }) => {
    const W = 1920, H = 1080, FPS = 30, FADE = 0.8;
    const v = document.createElement('video');
    v.src = '/video'; v.muted = true; v.preload = 'auto';
    await new Promise((ok) => (v.onloadedmetadata = ok));
    if (!isFinite(v.duration)) { v.currentTime = 1e9; await new Promise((ok) => (v.ontimeupdate = ok)); v.ontimeupdate = null; }
    const total = v.duration - trim;
    v.currentTime = trim; await new Promise((ok) => (v.onseeked = ok));

    const vcfg = { codec: 'avc1.640028', width: W, height: H, bitrate: 6_000_000, framerate: FPS };
    if (!(await VideoEncoder.isConfigSupported(vcfg)).supported) throw new Error('H.264 no soportado');
    let acfg = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }, aCodec = 'aac';
    if (!(await AudioEncoder.isConfigSupported(acfg)).supported) { acfg = { ...acfg, codec: 'opus' }; aCodec = 'opus'; }

    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(),
      video: { codec: 'avc', width: W, height: H, frameRate: FPS },
      audio: { codec: aCodec, sampleRate: 48000, numberOfChannels: 2 },
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => console.log('venc', e) });
    venc.configure(vcfg);
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => console.log('aenc', e) });
    aenc.configure(acfg);

    // Audio: se genera entero y se codifica en bloques de 1024 muestras
    const music = await renderMusic(total);
    const L = music.getChannelData(0), R = music.getChannelData(1);
    let peak = 0, sq = 0;
    for (let i = 0; i < L.length; i++) { const x = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (x > peak) peak = x; sq += L[i] * L[i]; }
    console.log('música: pico', peak.toFixed(3), '| RMS dBFS', (10 * Math.log10(sq / L.length)).toFixed(1));
    for (let i = 0; i < music.length; i += 1024) {
      const n = Math.min(1024, music.length - i), buf = new Float32Array(n * 2);
      buf.set(L.subarray(i, i + n), 0); buf.set(R.subarray(i, i + n), n);
      aenc.encode(new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data: buf }));
    }

    // Video: cada cuadro presentado se dibuja a 1080p y se emite a 30 fps constantes
    const cv = new OffscreenCanvas(W, H), g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    let next = 0, frames = 0;
    const emitHasta = (t) => {
      while (next / FPS <= t && next / FPS < total) {
        const ts = next / FPS;
        const a = Math.min(1, ts / FADE, (total - ts) / FADE);
        g.drawImage(v, 0, 0, W, H);
        if (a < 1) { g.fillStyle = `rgba(0,0,0,${1 - Math.max(0, a)})`; g.fillRect(0, 0, W, H); }
        const f = new VideoFrame(cv, { timestamp: Math.round(ts * 1e6), duration: Math.round(1e6 / FPS) });
        venc.encode(f, { keyFrame: next % (FPS * 2) === 0 });
        f.close(); next++; frames++;
      }
    };
    await new Promise((done) => {
      const cb = (_, meta) => {
        emitHasta(meta.mediaTime - trim);
        if (v.ended || meta.mediaTime >= v.duration - 0.05) return done();
        v.requestVideoFrameCallback(cb);
      };
      v.requestVideoFrameCallback(cb);
      v.onended = () => done();
      v.play();
    });
    emitHasta(total);
    await venc.flush(); await aenc.flush();
    muxer.finalize();
    const buf = muxer.target.buffer;
    await fetch('/save', { method: 'POST', body: buf });
    return { total: total.toFixed(1), frames, mb: (buf.byteLength / 1e6).toFixed(1), aCodec };
  }, { trim: +trim });
  console.log(r);
  await browser.close(); srv.close();
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
