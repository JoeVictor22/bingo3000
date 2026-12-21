/*
 * Bingo 3000 — regras do jogo (lógica pura, sem DOM).
 *
 * Funciona no navegador (expõe window.BingoGame) e no Node (module.exports),
 * o que permite testar com `node tests/run.js` sem dependências.
 * Mantenha este arquivo compatível com Node 13+: sem `?.` nem `??`.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.BingoGame = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LIMITS = { minBalls: 10, maxBalls: 200, minInterval: 1, maxInterval: 120 };
  var DEFAULTS = { totalBalls: 75, intervalSec: 5 };
  var LETTERS = 'BINGO';

  /** Inteiro aleatório em [0, max). Usa crypto quando disponível (sem viés de módulo). */
  function defaultRng(max) {
    var c = typeof crypto !== 'undefined' && crypto && crypto.getRandomValues ? crypto : null;
    if (c) {
      var buf = new Uint32Array(1);
      var limit = Math.floor(0x100000000 / max) * max;
      do {
        c.getRandomValues(buf);
      } while (buf[0] >= limit);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function uid() {
    return Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
  }

  function validateSettings(input) {
    var errors = [];
    var balls = Number(input && input.totalBalls);
    var interval = Number(input && input.intervalSec);
    if (!Number.isInteger(balls) || balls < LIMITS.minBalls || balls > LIMITS.maxBalls) {
      errors.push('A quantidade de pedras deve ser um número inteiro entre ' +
        LIMITS.minBalls + ' e ' + LIMITS.maxBalls + '.');
    }
    if (!isFinite(interval) || interval < LIMITS.minInterval || interval > LIMITS.maxInterval) {
      errors.push('O intervalo do modo automático deve estar entre ' +
        LIMITS.minInterval + ' e ' + LIMITS.maxInterval + ' segundos.');
    }
    return {
      ok: errors.length === 0,
      errors: errors,
      value: { totalBalls: balls, intervalSec: interval }
    };
  }

  function createGame(opts, now) {
    var v = validateSettings(opts);
    if (!v.ok) throw new Error(v.errors.join(' '));
    return {
      version: 1,
      id: uid(),
      totalBalls: v.value.totalBalls,
      intervalSec: v.value.intervalSec,
      drawn: [],      // números na ordem em que foram sorteados
      drawnAt: [],    // timestamp (ms) de cada sorteio, mesmo índice de drawn
      bingos: [],     // { atBall, lastNumber, outcome: 'confirmed'|'false', at }
      status: 'playing', // 'playing' | 'finished' | 'interrupted'
      startedAt: now || Date.now(),
      endedAt: null
    };
  }

  function remaining(game) {
    var seen = {};
    for (var i = 0; i < game.drawn.length; i++) seen[game.drawn[i]] = true;
    var out = [];
    for (var n = 1; n <= game.totalBalls; n++) if (!seen[n]) out.push(n);
    return out;
  }

  function isExhausted(game) {
    return game.drawn.length >= game.totalBalls;
  }

  function lastNumber(game) {
    return game.drawn.length ? game.drawn[game.drawn.length - 1] : null;
  }

  /** Sorteia a próxima pedra. Muta o jogo. Retorna o número ou null se não há mais. */
  function drawNext(game, rng, now) {
    if (game.status !== 'playing') return null;
    var rest = remaining(game);
    if (!rest.length) return null;
    var n = rest[(rng || defaultRng)(rest.length)];
    game.drawn.push(n);
    game.drawnAt.push(now || Date.now());
    return n;
  }

  /** Desfaz a última pedra. Retorna o número removido ou null. */
  function undoLast(game) {
    if (game.status !== 'playing' || !game.drawn.length) return null;
    game.drawnAt.pop();
    return game.drawn.pop();
  }

  /** Registra um pedido de bingo. outcome: 'confirmed' ou 'false' (alarme falso). */
  function callBingo(game, outcome, now) {
    var ev = {
      atBall: game.drawn.length,
      lastNumber: lastNumber(game),
      outcome: outcome === 'confirmed' ? 'confirmed' : 'false',
      at: now || Date.now()
    };
    game.bingos.push(ev);
    return ev;
  }

  function finishGame(game, status, now) {
    game.status = status === 'interrupted' ? 'interrupted' : 'finished';
    game.endedAt = now || Date.now();
    return game;
  }

  /** Quantos sorteios atrás o número saiu: 0 = último, -1 = não sorteado. */
  function ageOf(game, n) {
    var i = game.drawn.lastIndexOf(n);
    return i < 0 ? -1 : game.drawn.length - 1 - i;
  }

  /** Matiz (0–359) associado ao número: percorre o círculo cromático de 1 até o total. */
  function hueFor(n, total) {
    return Math.round(((n - 1) / total) * 360) % 360;
  }

  /** Letra B-I-N-G-O, só no bingo americano de 75 pedras. */
  function letterFor(n, total) {
    if (total !== 75) return '';
    return LETTERS.charAt(Math.floor((n - 1) / 15));
  }

  function boardLayout(total) {
    if (total === 75) return { cols: 15, rows: 5, letters: true };
    var cols = total <= 100 ? 10 : Math.ceil(Math.sqrt(total * 16 / 9));
    return { cols: cols, rows: Math.ceil(total / cols), letters: false };
  }

  function confirmedBingos(game) {
    return game.bingos.filter(function (b) { return b.outcome === 'confirmed'; }).length;
  }

  /** Confere se um objeto (ex.: vindo do storage) tem formato de jogo válido. */
  function isValidGame(g) {
    if (!g || typeof g !== 'object') return false;
    if (!validateSettings(g).ok) return false;
    if (!Array.isArray(g.drawn) || !Array.isArray(g.bingos)) return false;
    if (['playing', 'finished', 'interrupted'].indexOf(g.status) < 0) return false;
    var seen = {};
    for (var i = 0; i < g.drawn.length; i++) {
      var n = g.drawn[i];
      if (!Number.isInteger(n) || n < 1 || n > g.totalBalls || seen[n]) return false;
      seen[n] = true;
    }
    if (!Array.isArray(g.drawnAt)) g.drawnAt = g.drawn.map(function () { return g.startedAt || 0; });
    return true;
  }

  return {
    LIMITS: LIMITS,
    DEFAULTS: DEFAULTS,
    validateSettings: validateSettings,
    createGame: createGame,
    remaining: remaining,
    isExhausted: isExhausted,
    lastNumber: lastNumber,
    drawNext: drawNext,
    undoLast: undoLast,
    callBingo: callBingo,
    finishGame: finishGame,
    ageOf: ageOf,
    hueFor: hueFor,
    letterFor: letterFor,
    boardLayout: boardLayout,
    confirmedBingos: confirmedBingos,
    isValidGame: isValidGame
  };
});
