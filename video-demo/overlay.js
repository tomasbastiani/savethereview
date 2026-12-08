// Capa de presentación inyectada en cada página durante la grabación.
(() => {
  // Solo en la ventana principal: el teléfono de la parte del cliente es un iframe
  if (window.__tour || window.top !== window) return;

  const css = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
  #tour-root, #tour-root * { box-sizing: border-box; font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; }
  #tour-root { position: fixed; inset: 0; pointer-events: none; z-index: 2147483000; }

  /* Cursor */
  #tour-cursor { position: fixed; left: 0; top: 0; width: 26px; height: 26px; z-index: 2147483647;
    transform: translate(-3px,-2px); transition: opacity .3s; filter: drop-shadow(0 3px 6px rgba(0,0,0,.35)); }
  .tour-ripple { position: fixed; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%;
    border: 3px solid rgba(99,102,241,.9); background: rgba(99,102,241,.18); z-index: 2147483646;
    animation: tourRipple .6s ease-out forwards; }
  @keyframes tourRipple { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.6); opacity: 0 } }

  /* Tarjeta explicativa */
  #tour-caption { position: fixed; left: 48px; bottom: 48px; max-width: 580px; padding: 24px 28px 26px;
    border-radius: 20px; color: #fff; background: linear-gradient(135deg, rgba(15,23,42,.88), rgba(30,41,59,.82));
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    border: 1px solid rgba(255,255,255,.12); box-shadow: 0 24px 60px rgba(15,23,42,.35);
    opacity: 0; transform: translateY(24px) scale(.98); transition: opacity .5s ease, transform .6s cubic-bezier(.2,.9,.25,1); }
  #tour-caption.show { opacity: 1; transform: none; }
  #tour-caption.right { left: auto; right: 40px; }
  #tour-caption .chip { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700;
    letter-spacing: .08em; text-transform: uppercase; padding: 6px 12px; border-radius: 999px; margin-bottom: 14px;
    background: var(--accent-soft); color: var(--accent-text); }
  #tour-caption .chip i { width: 7px; height: 7px; border-radius: 50%; background: var(--accent-text); }
  #tour-caption.right { right: 48px; }
  #tour-caption h3 { margin: 0 0 10px; font-size: 30px; line-height: 1.2; font-weight: 800; letter-spacing: -.02em; }
  #tour-caption p { margin: 0; font-size: 19px; line-height: 1.5; color: rgba(226,232,240,.92); font-weight: 400; }
  #tour-caption .bar { position: absolute; left: 26px; right: 26px; bottom: 12px; height: 3px; border-radius: 3px;
    background: rgba(255,255,255,.12); overflow: hidden; }
  #tour-caption .bar b { display: block; height: 100%; width: 0; background: linear-gradient(90deg, var(--accent-a), var(--accent-b)); }
  #tour-caption .line > span { display: inline-block; opacity: 0; transform: translateY(8px);
    animation: tourWord .45s forwards cubic-bezier(.2,.9,.25,1); }
  @keyframes tourWord { to { opacity: 1; transform: none } }

  /* Resaltado */
  #tour-spot { position: fixed; border-radius: 16px; opacity: 0;
    box-shadow: 0 0 0 4px rgba(99,102,241,.95), 0 0 0 10px rgba(99,102,241,.25), 0 0 0 100vmax rgba(15,23,42,.38);
    transition: all .6s cubic-bezier(.2,.9,.25,1); }
  #tour-spot.show { opacity: 1; }

  /* Pantallas de título */
  #tour-card { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; flex-direction: column;
    color: #fff; text-align: center; opacity: 0; transition: opacity .8s ease; overflow: hidden;
    background: radial-gradient(1200px 700px at 15% 10%, #4f46e5 0%, transparent 60%),
                radial-gradient(1000px 700px at 90% 90%, #0ea5e9 0%, transparent 55%),
                linear-gradient(135deg, #0f172a, #1e1b4b 55%, #0c4a6e); }
  #tour-card.show { opacity: 1; }
  #tour-card .blob { position: absolute; width: 520px; height: 520px; border-radius: 50%; filter: blur(80px); opacity: .45;
    animation: tourFloat 14s ease-in-out infinite alternate; }
  #tour-card .b1 { background: #6366f1; left: -120px; top: -140px; }
  #tour-card .b2 { background: #06b6d4; right: -160px; bottom: -180px; animation-delay: -6s; }
  @keyframes tourFloat { to { transform: translate(120px, 80px) scale(1.15) } }
  #tour-card .logo { width: 84px; height: 84px; border-radius: 24px; display: flex; align-items: center; justify-content: center;
    font-weight: 800; font-size: 32px; background: linear-gradient(135deg, #f472b6, #e11d48); box-shadow: 0 20px 50px rgba(225,29,72,.45);
    margin-bottom: 28px; position: relative; }
  #tour-card .kicker { font-size: 15px; font-weight: 700; letter-spacing: .3em; text-transform: uppercase; color: #a5b4fc; margin-bottom: 18px; position: relative; }
  #tour-card h1 { font-size: 76px; line-height: 1.05; margin: 0; font-weight: 800; letter-spacing: -.035em; position: relative; }
  #tour-card h1 em { font-style: normal; background: linear-gradient(90deg, #a5b4fc, #67e8f9); -webkit-background-clip: text; background-clip: text; color: transparent; }
  #tour-card .sub { margin-top: 20px; font-size: 21px; color: rgba(226,232,240,.85); max-width: 760px; line-height: 1.5; position: relative; }
  #tour-card .items { display: flex; gap: 14px; margin-top: 34px; position: relative; flex-wrap: wrap; justify-content: center; }
  #tour-card .items span { padding: 10px 18px; border-radius: 999px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.18); font-size: 16px; font-weight: 600; }
  #tour-card .anim { opacity: 0; transform: translateY(26px); animation: tourWord .9s forwards cubic-bezier(.2,.9,.25,1); }

  /* Indicador de sección */
  #tour-chapter { position: fixed; top: 22px; right: 26px; display: flex; align-items: center; gap: 10px; padding: 9px 16px 9px 12px;
    border-radius: 999px; background: rgba(15,23,42,.78); color: #fff; font-size: 14px; font-weight: 600;
    backdrop-filter: blur(10px); box-shadow: 0 10px 30px rgba(15,23,42,.25); opacity: 0; transform: translateY(-10px); transition: all .5s; }
  #tour-chapter.show { opacity: 1; transform: none; }
  #tour-chapter i { width: 9px; height: 9px; border-radius: 50%; background: var(--accent-text); box-shadow: 0 0 0 4px var(--accent-soft); }
  `;

  const ACENTOS = {
    cliente:   { a: '#fbbf24', b: '#f472b6', soft: 'rgba(251,191,36,.2)',  text: '#fcd34d' },
    encargado: { a: '#34d399', b: '#22d3ee', soft: 'rgba(52,211,153,.18)', text: '#6ee7b7' },
    dueno:     { a: '#818cf8', b: '#22d3ee', soft: 'rgba(129,140,248,.2)', text: '#a5b4fc' },
  };

  // Logo de las portadas: el corazón de SaveTheReview
  const LOGO = '<svg viewBox="0 0 24 24" width="44" height="44"><path fill="#fff" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
  let root, cursor, caption, spot, card, chapter;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function montar() {
    if (document.getElementById('tour-root')) return;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    root = document.createElement('div');
    root.id = 'tour-root';
    root.innerHTML = `
      <div id="tour-spot"></div>
      <div id="tour-chapter"><i></i><span></span></div>
      <div id="tour-caption"><div class="chip"><i></i><span></span></div><h3 class="line"></h3><p class="line"></p><div class="bar"><b></b></div></div>
      <div id="tour-card"></div>
      <svg id="tour-cursor" viewBox="0 0 24 24"><path d="M4 2.5l15 8.6-6.6 1.6 3.9 7.2-2.9 1.6-3.9-7.3L4.6 19z" fill="#fff" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    document.body.appendChild(root);
    cursor = root.querySelector('#tour-cursor');
    caption = root.querySelector('#tour-caption');
    spot = root.querySelector('#tour-spot');
    card = root.querySelector('#tour-card');
    chapter = root.querySelector('#tour-chapter');
    const pos = window.__tourCursor || { x: 640, y: 400 };
    cursor.style.left = pos.x + 'px';
    cursor.style.top = pos.y + 'px';
    acento(window.__tourAcento || 'cliente');
  }

  document.addEventListener('mousemove', (e) => {
    window.__tourCursor = { x: e.clientX, y: e.clientY };
    if (cursor) { cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px'; }
  }, true);
  document.addEventListener('mousedown', (e) => {
    if (!root || window.__tourManual) return;
    const r = document.createElement('div');
    r.className = 'tour-ripple';
    r.style.left = e.clientX + 'px';
    r.style.top = e.clientY + 'px';
    root.appendChild(r);
    setTimeout(() => r.remove(), 700);
  }, true);

  function acento(nombre) {
    window.__tourAcento = nombre;
    const a = ACENTOS[nombre];
    if (!root) return;
    for (const [k, v] of Object.entries({ '--accent-a': a.a, '--accent-b': a.b, '--accent-soft': a.soft, '--accent-text': a.text })) {
      root.style.setProperty(k, v);
    }
  }

  const palabras = (txt, delay0 = 0) =>
    txt.split(' ').map((w, i) => `<span style="animation-delay:${delay0 + i * 0.035}s">${w}</span>`).join(' ');

  async function caption_({ chip, title, text, ms = 4000, side = 'left' }) {
    montar();
    caption.classList.remove('show');
    await sleep(caption.dataset.on ? 350 : 0);
    caption.classList.toggle('right', side === 'right');
    caption.querySelector('.chip span').textContent = chip || '';
    caption.querySelector('.chip').style.display = chip ? '' : 'none';
    caption.querySelector('h3').innerHTML = palabras(title);
    caption.querySelector('p').innerHTML = palabras(text || '', 0.25);
    const bar = caption.querySelector('.bar b');
    bar.style.transition = 'none';
    bar.style.width = '0';
    caption.dataset.on = '1';
    requestAnimationFrame(() => {
      caption.classList.add('show');
      requestAnimationFrame(() => { bar.style.transition = `width ${ms}ms linear`; bar.style.width = '100%'; });
    });
  }

  function hideCaption() { if (caption) { caption.classList.remove('show'); delete caption.dataset.on; } }

  function spot_(sel, pad = 10) {
    montar();
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!el) { spot.classList.remove('show'); return false; }
    const r = el.getBoundingClientRect();
    Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    spot.classList.add('show');
    return true;
  }

  function unspot() { if (spot) spot.classList.remove('show'); }

  function card_({ kicker, title, sub, items = [], logo = true }) {
    montar();
    card.innerHTML = `<div class="blob b1"></div><div class="blob b2"></div>
      ${logo ? `<div class="logo anim" style="animation-delay:.1s">${LOGO}</div>` : ''}
      ${kicker ? `<div class="kicker anim" style="animation-delay:.25s">${kicker}</div>` : ''}
      <h1 class="anim" style="animation-delay:.4s">${title}</h1>
      ${sub ? `<div class="sub anim" style="animation-delay:.65s">${sub}</div>` : ''}
      ${items.length ? `<div class="items">${items.map((t, i) => `<span class="anim" style="animation-delay:${0.9 + i * 0.12}s">${t}</span>`).join('')}</div>` : ''}`;
    card.style.pointerEvents = 'auto';
    requestAnimationFrame(() => card.classList.add('show'));
  }

  function hideCard() { if (card) { card.classList.remove('show'); card.style.pointerEvents = 'none'; } }

  function chapter_(txt) {
    montar();
    if (!txt) { chapter.classList.remove('show'); return; }
    chapter.querySelector('span').textContent = txt;
    chapter.classList.add('show');
  }

  function cursorVisible(v) { montar(); cursor.style.opacity = v ? '1' : '0'; }
  function cursorAt(x, y) { montar(); window.__tourCursor = { x, y }; cursor.style.left = x + 'px'; cursor.style.top = y + 'px'; }
  function ripple(x, y) {
    montar();
    const r = document.createElement('div');
    r.className = 'tour-ripple';
    r.style.left = x + 'px';
    r.style.top = y + 'px';
    root.appendChild(r);
    setTimeout(() => r.remove(), 700);
  }

  window.__tour = { montar, acento, caption: caption_, hideCaption, spot: spot_, unspot, card: card_, hideCard, chapter: chapter_, cursorVisible, cursorAt, ripple };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
