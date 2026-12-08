// Música ambiental original, generada con Web Audio (se ejecuta en el navegador).
// renderMusic(segundos) -> Promise<AudioBuffer> estéreo 48 kHz
window.renderMusic = async function renderMusic(dur) {
  const SR = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // Cadena maestra: compresor suave y volumen general con fundidos
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.4;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, 0);
  master.gain.linearRampToValueAtTime(1.0, 4);
  master.gain.setValueAtTime(1.0, Math.max(4, dur - 6));
  master.gain.linearRampToValueAtTime(0, dur);
  comp.connect(master).connect(ctx.destination);

  // Reverb: respuesta al impulso de ruido con caída exponencial
  const rev = ctx.createConvolver();
  const irLen = SR * 4, ir = ctx.createBuffer(2, irLen, SR);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < irLen; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / irLen, 3.2);
  }
  rev.buffer = ir;
  const revGain = ctx.createGain(); revGain.gain.value = 0.55;
  rev.connect(revGain).connect(comp);

  // Delay con realimentación para el arpegio (corchea con puntillo a 72 bpm)
  const beat = 60 / 72;
  const delay = ctx.createDelay(2); delay.delayTime.value = beat * 0.75;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2600;
  delay.connect(dlp).connect(fb).connect(delay);
  const delayOut = ctx.createGain(); delayOut.gain.value = 0.45;
  dlp.connect(delayOut); delayOut.connect(comp); delayOut.connect(rev);

  // Re mayor: Dmaj9 – Bm7(11) – Gmaj9 – A6sus/A
  const ACORDES = [
    { bajo: 38, pad: [62, 66, 69, 73, 76] },
    { bajo: 35, pad: [62, 66, 69, 71, 76] },
    { bajo: 43, pad: [59, 62, 66, 69, 74] },
    { bajo: 45, pad: [61, 64, 66, 69, 74] },
  ];
  const chordLen = beat * 8; // dos compases por acorde

  // Pad: osciladores levemente desafinados, filtro con LFO lento
  const padBus = ctx.createBiquadFilter();
  padBus.type = 'lowpass'; padBus.frequency.value = 1400; padBus.Q.value = 0.4;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 500;
  lfo.connect(lfoAmt).connect(padBus.frequency); lfo.start(0);
  const padGain = ctx.createGain(); padGain.gain.value = 0.16;
  padBus.connect(padGain); padGain.connect(comp); padGain.connect(rev);

  for (let t = 0, i = 0; t < dur; t += chordLen, i++) {
    const ch = ACORDES[i % ACORDES.length];
    const ini = Math.max(0, t - 0.8), fin = Math.min(dur, t + chordLen + 1.6);
    for (const nota of ch.pad) {
      for (const det of [-6, 5]) {
        const o = ctx.createOscillator();
        o.type = det < 0 ? 'triangle' : 'sawtooth';
        o.frequency.value = hz(nota); o.detune.value = det;
        const g = ctx.createGain();
        const nivel = det < 0 ? 0.09 : 0.035;
        g.gain.setValueAtTime(0, ini);
        g.gain.linearRampToValueAtTime(nivel, ini + 1.8);
        g.gain.setValueAtTime(nivel, Math.max(ini + 1.8, fin - 2.2));
        g.gain.linearRampToValueAtTime(0, fin);
        o.connect(g).connect(padBus);
        o.start(ini); o.stop(fin + 0.05);
      }
    }
    // Bajo: seno suave
    const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = hz(ch.bajo);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, ini); bg.gain.linearRampToValueAtTime(0.2, ini + 1.2);
    bg.gain.setValueAtTime(0.2, Math.max(ini + 1.2, fin - 1.8)); bg.gain.linearRampToValueAtTime(0, fin);
    b.connect(bg).connect(comp);
    b.start(ini); b.stop(fin + 0.05);
  }

  // Arpegio tipo campana: entra a los 8 s y se va en los últimos 10 s
  const arpIni = 8, arpFin = dur - 10;
  for (let t = arpIni, n = 0; t < arpFin; t += beat / 2, n++) {
    if (rnd() < 0.38) continue;
    const ch = ACORDES[Math.floor(t / chordLen) % ACORDES.length];
    const nota = ch.pad[Math.floor(rnd() * ch.pad.length)] + 12;
    const vel = (0.05 + rnd() * 0.04) * Math.min(1, (t - arpIni) / 6) * Math.min(1, (arpFin - t) / 6);
    for (const [tipo, mult, amp] of [['sine', 1, 1], ['sine', 2, 0.25], ['triangle', 1, 0.35]]) {
      const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = hz(nota) * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * amp, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      const pan = ctx.createStereoPanner(); pan.pan.value = rnd() * 1.2 - 0.6;
      o.connect(g).connect(pan);
      pan.connect(comp); pan.connect(delay); pan.connect(rev);
      o.start(t); o.stop(t + 1.7);
    }
  }

  return ctx.startRendering();
};
