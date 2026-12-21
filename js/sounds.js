/*
 * Bingo 3000 — efeitos sonoros sintetizados com Web Audio (sem arquivos de áudio).
 *
 * Por que sintetizar: funciona abrindo index.html direto (file://), não depende de rede
 * e não tem problema de direitos autorais (ver RNF-13 em docs/REQUISITOS.md).
 *
 * API: BingoSounds.play('beep' | 'tada' | 'money' | 'sad'). Um som novo corta o anterior.
 *      BingoSounds.music(true | false) liga/desliga a música de fundo (composição original, em loop).
 *      BingoSounds.unlock() destrava o áudio num gesto do usuário (política de autoplay).
 * Só navegador; o controle de ligado/desligado fica em app.js.
 */
(function (root) {
  'use strict';

  var ctx = null;
  var currentBus = null;

  function getCtx() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    return ctx;
  }

  /** Cria a saída de um som novo e faz fade-out rápido no anterior (RF-53). */
  function newBus(c, volume) {
    if (currentBus) {
      var old = currentBus;
      try {
        old.gain.cancelScheduledValues(c.currentTime);
        old.gain.setValueAtTime(old.gain.value, c.currentTime);
        old.gain.linearRampToValueAtTime(0, c.currentTime + 0.08);
      } catch (e) { /* ignora */ }
      setTimeout(function () { try { old.disconnect(); } catch (e) { /* ignora */ } }, 250);
    }
    var bus = c.createGain();
    bus.gain.value = volume;
    bus.connect(c.destination);
    currentBus = bus;
    return bus;
  }

  /**
   * Uma nota. opts: type, freq, freqEnd (glide), start, dur, attack, release, gain,
   * detune (cents), decay (true = só ataque e queda, tipo sino).
   */
  function tone(c, dest, opts) {
    var o = c.createOscillator();
    var g = c.createGain();
    var t0 = c.currentTime + (opts.start || 0);
    var t1 = t0 + opts.dur;
    var a = opts.attack || 0.01;
    var peak = opts.gain || 0.2;
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(opts.freq, t0);
    if (opts.freqEnd) o.frequency.exponentialRampToValueAtTime(opts.freqEnd, t1);
    if (opts.detune) o.detune.value = opts.detune;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    if (!opts.decay) g.gain.setValueAtTime(peak, Math.max(t0 + a, t1 - (opts.release || 0.1)));
    g.gain.exponentialRampToValueAtTime(0.0001, t1);
    o.connect(g);
    g.connect(dest);
    o.start(t0);
    o.stop(t1 + 0.05);
    return o;
  }

  function noise(c, dest, start, dur, gain, filterType, freq, q) {
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q || 1;
    var g = c.createGain();
    var t0 = c.currentTime + start;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.15, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  function vibrato(c, oscillators, rate, depthCents, start) {
    var lfo = c.createOscillator();
    var depth = c.createGain();
    lfo.frequency.value = rate;
    depth.gain.value = depthCents;
    lfo.connect(depth);
    oscillators.forEach(function (o) { depth.connect(o.detune); });
    lfo.start(c.currentTime + (start || 0));
    lfo.stop(c.currentTime + 4);
  }

  // ------------------------------------------------------------------ sons

  /** Bipe curto a cada número sorteado. */
  function beep(c) {
    var bus = newBus(c, 0.25);
    tone(c, bus, { freq: 660, freqEnd: 990, dur: 0.35, attack: 0.02, gain: 1, decay: true });
  }

  /** "Ta-da!" de fanfarra (RF-50): um acorde curto e um acorde maior sustentado. */
  function tada(c) {
    var bus = newBus(c, 0.32);
    var lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.connect(bus);
    // "ta" — sol maior, curto
    [392, 493.88, 587.33].forEach(function (f) {
      [-8, 8].forEach(function (d) {
        tone(c, lp, { type: 'sawtooth', freq: f, detune: d, dur: 0.17, attack: 0.015, release: 0.06, gain: 0.07 });
      });
    });
    // "da!" — dó maior aberto, sustentado, com vibrato
    var held = [];
    [261.63, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
      [-7, 7].forEach(function (d) {
        held.push(tone(c, lp, {
          type: i === 0 ? 'triangle' : 'sawtooth', freq: f, detune: d, start: 0.21,
          dur: 1.45, attack: 0.03, release: 0.7, gain: i === 0 ? 0.12 : 0.06
        }));
      });
    });
    vibrato(c, held, 5.5, 9, 0.35);
  }

  /** "Ka-ching!" de caixa registradora + moedas (RF-51). */
  function money(c) {
    var bus = newBus(c, 0.45);
    // "ka": dois cliques mecânicos
    noise(c, bus, 0, 0.035, 0.6, 'highpass', 2500, 1);
    noise(c, bus, 0.07, 0.04, 0.5, 'bandpass', 1800, 2);
    tone(c, bus, { type: 'square', freq: 180, freqEnd: 90, start: 0.07, dur: 0.06, gain: 0.15, decay: true });
    // "ching": sino brilhante
    [[2093, 0.22], [2637, 0.14], [3136, 0.12], [4186, 0.06], [5274, 0.04]].forEach(function (p) {
      tone(c, bus, { freq: p[0], start: 0.13, dur: 1.3, attack: 0.004, gain: p[1], decay: true });
    });
    [[1568, 0.12], [2349, 0.08], [3520, 0.05]].forEach(function (p) {
      tone(c, bus, { freq: p[0], start: 0.2, dur: 1.1, attack: 0.004, gain: p[1], decay: true });
    });
    // moedas tilintando
    for (var i = 0; i < 9; i++) {
      var t = 0.3 + Math.random() * 0.75;
      var f = 3200 + Math.random() * 2600;
      tone(c, bus, { freq: f, start: t, dur: 0.14, attack: 0.002, gain: 0.05 + Math.random() * 0.04, decay: true });
      tone(c, bus, { freq: f * 1.51, start: t, dur: 0.09, attack: 0.002, gain: 0.025, decay: true });
    }
  }

  /** "Aaawww" de plateia decepcionada (RF-52): várias vozes descendo de tom, com formantes de "ó". */
  function sad(c) {
    var bus = newBus(c, 0.55);
    var now = c.currentTime;
    var f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter();
    f1.type = 'bandpass'; f1.Q.value = 3.5;
    f2.type = 'bandpass'; f2.Q.value = 5;
    f1.frequency.setValueAtTime(800, now);
    f1.frequency.exponentialRampToValueAtTime(520, now + 1.8);
    f2.frequency.setValueAtTime(1200, now);
    f2.frequency.exponentialRampToValueAtTime(880, now + 1.8);
    var g2 = c.createGain();
    g2.gain.value = 0.6;
    f1.connect(bus);
    f2.connect(g2);
    g2.connect(bus);

    var voices = [];
    for (var i = 0; i < 16; i++) {
      var base = i % 2 ? 150 + Math.random() * 80 : 240 + Math.random() * 110; // vozes graves e agudas
      var start = Math.random() * 0.15;
      var dur = 1.7 + Math.random() * 0.45;
      [f1, f2].forEach(function (dest) {
        voices.push(tone(c, dest, {
          type: 'sawtooth', freq: base, freqEnd: base * 0.74, start: start,
          dur: dur, attack: 0.22, release: 0.75, gain: 0.07
        }));
      });
    }
    vibrato(c, voices, 4.8, 14, 0.2);
    noise(c, bus, 0.05, 1.8, 0.04, 'bandpass', 900, 1.5); // "ar" da plateia
  }


  // ------------------------------------------------------------------ música de fundo (RF-54)
  //
  // Composição original para o app: 8 compassos em dó maior (C, Am, F, G), 120 bpm, com
  // baixo, acordes no contratempo, melodia e percussão leve. Tocada por um agendador com
  // "lookahead": a cada 50 ms agenda as colcheias dos próximos ~0,3 s no relógio do Web Audio.

  var MUSIC_VOLUME = 0.11;
  var DUCK_VOLUME = 0.025;
  var EIGHTH = 0.25; // s por colcheia (120 bpm)
  var SWING = 0.04;  // atraso das colcheias do contratempo

  // MIDI (60 = dó central); 0 = pausa. 8 colcheias por compasso.
  var MELODY = [
    [76, 0, 79, 0, 84, 83, 81, 79],
    [76, 0, 72, 0, 69, 0, 72, 76],
    [77, 0, 81, 0, 84, 0, 81, 77],
    [79, 0, 0, 74, 79, 81, 83, 0],
    [84, 0, 83, 84, 79, 0, 76, 0],
    [81, 0, 79, 81, 76, 0, 72, 0],
    [77, 79, 81, 77, 74, 0, 77, 0],
    [79, 0, 74, 0, 71, 0, 74, 79]
  ];
  var BASS = [[36, 43], [33, 40], [29, 36], [31, 38], [36, 43], [33, 40], [29, 36], [31, 38]];
  var CHORDS = [[60, 64, 67], [57, 60, 64], [57, 60, 65], [55, 59, 62], [60, 64, 67], [57, 60, 64], [57, 60, 65], [55, 59, 62]];
  var STEPS = MELODY.length * 8;

  var music = { on: false, timer: 0, step: 0, nextTime: 0, bus: null, loop: 0, duckUntil: 0 };
  var hatBuffer = null;

  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /** Duração de uma nota da melodia: até a próxima nota (no máximo 3 colcheias). */
  function melodyLen(step) {
    var n = 1;
    while (n < 3) {
      var k = (step + n) % STEPS;
      if (MELODY[Math.floor(k / 8)][k % 8]) break;
      n++;
    }
    return n;
  }

  function hat(c, dest, t, gain) {
    if (!hatBuffer) {
      var len = Math.floor(c.sampleRate * 0.05);
      hatBuffer = c.createBuffer(1, len, c.sampleRate);
      var d = hatBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = hatBuffer;
    f.type = 'highpass';
    f.frequency.value = 7000;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t);
    src.stop(t + 0.06);
  }

  function scheduleStep(c, step, t) {
    var bar = Math.floor(step / 8), e = step % 8;
    var at = function (time) { return time - c.currentTime; };
    if (e % 2) t += SWING;
    var bus = music.bus;
    // percussão: bumbo nos tempos 1 e 3, chimbal em toda colcheia
    if (e === 0 || e === 4) tone(c, bus, { freq: 130, freqEnd: 45, start: at(t), dur: 0.16, attack: 0.003, gain: 0.55, decay: true });
    hat(c, bus, t, e % 2 ? 0.05 : 0.08);
    // baixo: tônica e quinta
    if (e === 0 || e === 4) {
      tone(c, bus, { type: 'triangle', freq: midiHz(BASS[bar][e ? 1 : 0]), start: at(t), dur: EIGHTH * 1.7, attack: 0.01, release: 0.12, gain: 0.5 });
    }
    // acordes curtos no contratempo ("pá")
    if (e === 2 || e === 6) {
      CHORDS[bar].forEach(function (m) {
        tone(c, bus, { type: 'square', freq: midiHz(m), start: at(t), dur: EIGHTH * 0.55, attack: 0.005, release: 0.08, gain: 0.035 });
      });
    }
    // melodia: no segundo loop fica uma oitava abaixo, com timbre mais suave, para variar
    var m = MELODY[bar][e];
    if (m) {
      var alt = music.loop % 2 === 1;
      tone(c, bus, {
        type: alt ? 'triangle' : 'square', freq: midiHz(alt ? m - 12 : m), start: at(t),
        dur: EIGHTH * melodyLen(step) * 0.9, attack: 0.01, release: 0.08, gain: alt ? 0.22 : 0.07
      });
    }
  }

  function musicTick() {
    var c = ctx;
    if (!c || !music.on) return;
    if (music.nextTime < c.currentTime) music.nextTime = c.currentTime + 0.05; // voltou de uma pausa/aba oculta
    while (music.nextTime < c.currentTime + 0.3) {
      scheduleStep(c, music.step, music.nextTime);
      music.nextTime += EIGHTH;
      music.step = (music.step + 1) % STEPS;
      if (music.step === 0) music.loop++;
    }
    // volta ao volume normal depois de um efeito
    if (music.duckUntil && c.currentTime > music.duckUntil) {
      music.duckUntil = 0;
      ramp(music.bus, MUSIC_VOLUME, 0.6);
    }
  }

  function ramp(node, value, secs) {
    var t = ctx.currentTime;
    node.gain.cancelScheduledValues(t);
    node.gain.setValueAtTime(node.gain.value, t);
    node.gain.linearRampToValueAtTime(value, t + secs);
  }

  function setMusic(on) {
    on = !!on;
    if (on === music.on) return;
    try {
      var c = getCtx();
      if (!c) return;
      if (on) {
        music.on = true;
        music.bus = c.createGain();
        music.bus.gain.value = 0.0001;
        music.bus.connect(c.destination);
        ramp(music.bus, MUSIC_VOLUME, 1.2);
        music.step = 0;
        music.loop = 0;
        music.nextTime = c.currentTime + 0.1;
        music.timer = setInterval(musicTick, 50);
        musicTick();
      } else {
        music.on = false;
        clearInterval(music.timer);
        var old = music.bus;
        ramp(old, 0, 0.4);
        setTimeout(function () { try { old.disconnect(); } catch (e) { /* ignora */ } }, 600);
        music.bus = null;
      }
    } catch (e) { music.on = false; }
  }

  /** Abaixa a música enquanto um efeito toca (o efeito dura no máximo ~2 s). */
  function duck(secs) {
    if (!music.on || !music.bus) return;
    ramp(music.bus, DUCK_VOLUME, 0.08);
    music.duckUntil = ctx.currentTime + secs;
  }

  function unlock() {
    if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume();
  }

  var SOUNDS = { beep: beep, tada: tada, money: money, sad: sad };
  var DUCK = { beep: 0.4, tada: 1.9, money: 1.6, sad: 2.2 };

  function play(name) {
    var fn = SOUNDS[name];
    if (!fn) return;
    try {
      var c = getCtx();
      if (c) { duck(DUCK[name]); fn(c); }
    } catch (e) { /* sem áudio: segue em silêncio */ }
  }

  root.BingoSounds = {
    play: play,
    names: Object.keys(SOUNDS),
    music: setMusic,
    isMusicOn: function () { return music.on; },
    unlock: unlock
  };
})(typeof self !== 'undefined' ? self : this);
