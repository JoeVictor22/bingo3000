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
  var DEFAULTS = { totalBalls: 75, intervalSec: 7 };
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

  /**
   * Registra um pedido de bingo. outcome: 'confirmed' ou 'false' (alarme falso).
   * `check` (opcional) é o resultado de checkNumbers: guarda os números conferidos e os faltantes.
   * `tiebreak` (opcional) é o resultado de drawTiebreak: guarda a pedra de cada pessoa (RF-39).
   */
  function callBingo(game, outcome, now, check, tiebreak) {
    var ev = {
      atBall: game.drawn.length,
      lastNumber: lastNumber(game),
      outcome: outcome === 'confirmed' ? 'confirmed' : 'false',
      at: now || Date.now()
    };
    if (check) {
      ev.checked = check.checked.slice();
      ev.missing = check.missing.slice();
    }
    if (tiebreak) {
      ev.tiebreak = tiebreak.map(function (r) { return { name: r.name, number: r.number }; });
    }
    game.bingos.push(ev);
    return ev;
  }

  /**
   * Extrai números de um texto livre ("1, 5 12"). Retorna os válidos (1..total, sem repetir,
   * na ordem digitada) e os inválidos (como texto, para mostrar ao usuário).
   */
  function parseNumbers(text, total) {
    var tokens = String(text == null ? '' : text).split(/[^0-9]+/).filter(Boolean);
    var numbers = [], invalid = [], seen = {};
    tokens.forEach(function (t) {
      var n = parseInt(t, 10);
      if (n < 1 || n > total) invalid.push(t);
      else if (!seen[n]) { seen[n] = true; numbers.push(n); }
    });
    return { numbers: numbers, invalid: invalid };
  }

  /**
   * Junta números digitados (texto livre) a uma lista de conferência já existente.
   * Retorna a lista nova, os inválidos (fora de 1..total) e os que já estavam na lista.
   */
  function mergeNumbers(list, text, total) {
    var parsed = parseNumbers(text, total);
    var out = list.slice(), repeated = [];
    parsed.numbers.forEach(function (n) {
      if (out.indexOf(n) >= 0) repeated.push(n); else out.push(n);
    });
    return { numbers: out, invalid: parsed.invalid, repeated: repeated };
  }

  /** Confere os números da cartela de um jogador contra os já sorteados. */
  function checkNumbers(game, numbers) {
    var drawn = {};
    game.drawn.forEach(function (n) { drawn[n] = true; });
    var ok = [], missing = [];
    numbers.forEach(function (n) { (drawn[n] ? ok : missing).push(n); });
    return { checked: numbers.slice(), ok: ok, missing: missing, allDrawn: missing.length === 0 };
  }

  // ---- desempate (RF-39): sorteio à parte, que nunca altera as pedras do jogo ----

  var TIE_NAME_MAX = 40;

  /**
   * Junta nomes digitados (separados por vírgula, ponto e vírgula ou quebra de linha) à lista de
   * empatados. Ignora repetidos (sem diferenciar maiúsculas) e o que passar de `max` pessoas,
   * já que cada uma precisa de uma pedra diferente.
   */
  function mergeNames(list, text, max) {
    var out = list.slice(), repeated = [], overflow = [];
    var seen = {};
    out.forEach(function (n) { seen['$' + n.toLowerCase()] = true; });
    String(text == null ? '' : text).split(/[,;\r\n]+/).forEach(function (raw) {
      var name = raw.replace(/\s+/g, ' ').trim().slice(0, TIE_NAME_MAX).trim();
      if (!name) return;
      var key = '$' + name.toLowerCase();
      if (seen[key]) repeated.push(name);
      else if (out.length >= max) overflow.push(name);
      else { seen[key] = true; out.push(name); }
    });
    return { names: out, repeated: repeated, overflow: overflow };
  }

  /**
   * Sorteia uma pedra de 1 a `total` para cada pessoa, sem repetir (logo, nunca há novo empate).
   * Retorna [{ name, number }] na ordem dos nomes, ou null se não houver de 2 a `total` pessoas.
   */
  function drawTiebreak(names, total, rng) {
    if (names.length < 2 || names.length > total) return null;
    var rest = range(1, total, 1);
    return names.map(function (name) {
      return { name: name, number: rest.splice((rng || defaultRng)(rest.length), 1)[0] };
    });
  }

  /** Quem tirou a maior pedra. */
  function tiebreakWinner(results) {
    return results.reduce(function (best, r) { return r.number > best.number ? r : best; });
  }

  /** Quantos sorteios um número continua "recente" (cor viva que vai apagando). */
  var RECENT_WINDOW = 6;

  /**
   * Estado visual de um número sorteado há `age` sorteios (0 = o atual):
   * 'latest', 'recent' (1..3), 'recent far' (4..5, já quase apagado) ou 'called'.
   */
  function cellState(age) {
    if (age === 0) return 'latest';
    if (age < RECENT_WINDOW) return age >= 4 ? 'recent far' : 'recent';
    return 'called';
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

  // ---- contraste (WCAG) — usado para o tema claro, pensado para projetor ----

  /** hsl (h em graus, s e l em %) -> [r, g, b] em 0..1 */
  function hslToRgb(h, s, l) {
    s /= 100; l /= 100;
    var a = s * Math.min(l, 1 - l);
    function f(n) {
      var k = (n + h / 30) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    }
    return [f(0), f(8), f(4)];
  }

  /** Luminância relativa (WCAG 2) de [r, g, b] em 0..1 */
  function luminance(rgb) {
    var c = rgb.map(function (v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  function contrastRatio(lumA, lumB) {
    var hi = Math.max(lumA, lumB), lo = Math.min(lumA, lumB);
    return (hi + 0.05) / (lo + 0.05);
  }

  /**
   * "Tinta" do matiz: maior luminosidade (%) em que hsl(h, s, L) tem contraste >= 4,5:1 com o
   * branco, para qualquer saturação entre 60% e 90%. Serve tanto para texto branco sobre a cor
   * quanto para a cor como texto sobre fundo branco. Amarelos ficam mais escuros, azuis mais claros.
   */
  function inkLightness(h) {
    var best = 50;
    [60, 70, 80, 90].forEach(function (s) {
      var lo = 0, hi = 50;
      for (var i = 0; i < 24; i++) {
        var mid = (lo + hi) / 2;
        if (contrastRatio(1, luminance(hslToRgb(h, s, mid))) >= 4.5) lo = mid; else hi = mid;
      }
      best = Math.min(best, lo);
    });
    return Math.floor(best * 10) / 10;
  }

  // ---- tutorial "como ganhar" (cartela de jogador 5x5, centro livre) ----

  var CARD_SIZE = 5;
  /** Índice (0..24, linha a linha) da casa central, que é LIVRE em cartelas sem número no meio. */
  var FREE_CELL = 12;

  /** Cartela de exemplo: coluna c tem números de 15c+1 a 15c+15; null = casa livre. */
  var SAMPLE_CARD = [
    4, 19, 34, 52, 63,
    11, 22, 41, 49, 70,
    7, 28, null, 57, 66,
    2, 17, 39, 46, 74,
    14, 25, 31, 60, 68
  ];

  function range(from, to, step) {
    var out = [];
    for (var i = from; i <= to; i += step) out.push(i);
    return out;
  }

  /**
   * Padrões de vitória mostrados no tutorial. `cells` são índices da cartela 5x5.
   * Vertical e diagonal passam pelo centro de propósito, para mostrar a casa livre.
   */
  function winPatterns() {
    return [
      { id: 'horizontal', title: 'Horizontal', text: 'Os 5 números de qualquer uma das linhas.', cells: range(5, 9, 1) },
      { id: 'vertical', title: 'Vertical', text: 'Os 5 números de qualquer coluna (B, I, N, G ou O).', cells: range(2, 22, CARD_SIZE) },
      { id: 'diagonal', title: 'Diagonal', text: 'Os 5 números de uma das duas diagonais, de canto a canto.', cells: range(0, 24, CARD_SIZE + 1) },
      { id: 'full', title: 'Cartela cheia', text: 'Todos os números da cartela marcados.', cells: range(0, 24, 1) }
    ];
  }

  /** Quantos números o jogador precisa marcar num padrão, descontando a casa livre se houver. */
  function numbersToMark(pattern, hasFreeCenter) {
    var n = pattern.cells.length;
    return hasFreeCenter && pattern.cells.indexOf(FREE_CELL) >= 0 ? n - 1 : n;
  }

  /** Letra B-I-N-G-O, só no bingo americano de 75 pedras. */
  function letterFor(n, total) {
    if (total !== 75) return '';
    return LETTERS.charAt(Math.floor((n - 1) / 15));
  }

  /** Matiz dominante de uma fileira de `size` números começando em `first`: o do número do meio. */
  function rowHue(first, size, total) {
    return hueFor(first + Math.floor(size / 2), total);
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
    parseNumbers: parseNumbers,
    checkNumbers: checkNumbers,
    mergeNumbers: mergeNumbers,
    mergeNames: mergeNames,
    drawTiebreak: drawTiebreak,
    tiebreakWinner: tiebreakWinner,
    RECENT_WINDOW: RECENT_WINDOW,
    cellState: cellState,
    hslToRgb: hslToRgb,
    luminance: luminance,
    contrastRatio: contrastRatio,
    inkLightness: inkLightness,
    finishGame: finishGame,
    ageOf: ageOf,
    hueFor: hueFor,
    letterFor: letterFor,
    rowHue: rowHue,
    CARD_SIZE: CARD_SIZE,
    FREE_CELL: FREE_CELL,
    SAMPLE_CARD: SAMPLE_CARD,
    winPatterns: winPatterns,
    numbersToMark: numbersToMark,
    boardLayout: boardLayout,
    confirmedBingos: confirmedBingos,
    isValidGame: isValidGame
  };
});
