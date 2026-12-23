/*
 * Testes sem dependências: `node tests/run.js` (ou `npm test`).
 * Cobrem a lógica pura (js/game.js) e a persistência (js/storage.js).
 */
'use strict';

var assert = require('assert');
var G = require('../js/game.js');
var S = require('../js/storage.js');

var passed = 0;
var failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok  ' + name);
  } catch (e) {
    failed++;
    console.log('  FALHOU  ' + name + '\n        ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n        ') : e));
  }
}

/** RNG determinístico: sempre pega o primeiro restante. */
function firstRng() { return 0; }

console.log('game.js');

test('validateSettings aceita o padrão e rejeita fora dos limites', function () {
  assert.ok(G.validateSettings({ totalBalls: 75, intervalSec: 5 }).ok);
  assert.ok(G.validateSettings({ totalBalls: '90', intervalSec: '2.5' }).ok);
  assert.ok(!G.validateSettings({ totalBalls: 9, intervalSec: 5 }).ok);
  assert.ok(!G.validateSettings({ totalBalls: 201, intervalSec: 5 }).ok);
  assert.ok(!G.validateSettings({ totalBalls: 75.5, intervalSec: 5 }).ok);
  assert.ok(!G.validateSettings({ totalBalls: 75, intervalSec: 0 }).ok);
  assert.ok(!G.validateSettings({ totalBalls: 75, intervalSec: 121 }).ok);
  assert.ok(!G.validateSettings({ totalBalls: 'abc', intervalSec: 5 }).ok);
});

test('createGame lança erro com configuração inválida', function () {
  assert.throws(function () { G.createGame({ totalBalls: 3, intervalSec: 5 }); });
});

test('sorteia todas as pedras sem repetir, depois retorna null', function () {
  var g = G.createGame({ totalBalls: 30, intervalSec: 5 });
  var seen = {};
  for (var i = 0; i < 30; i++) {
    var n = G.drawNext(g);
    assert.ok(n >= 1 && n <= 30, 'fora do intervalo: ' + n);
    assert.ok(!seen[n], 'repetido: ' + n);
    seen[n] = true;
  }
  assert.ok(G.isExhausted(g));
  assert.strictEqual(G.drawNext(g), null);
  assert.strictEqual(g.drawn.length, 30);
  assert.strictEqual(g.drawnAt.length, 30);
});

test('RNG injetável torna o sorteio determinístico', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  assert.strictEqual(G.drawNext(g, firstRng), 1);
  assert.strictEqual(G.drawNext(g, firstRng), 2);
  assert.deepStrictEqual(G.remaining(g), [3, 4, 5, 6, 7, 8, 9, 10]);
});

test('undoLast remove a última pedra e ela volta a ficar disponível', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g, firstRng);
  G.drawNext(g, firstRng);
  assert.strictEqual(G.undoLast(g), 2);
  assert.deepStrictEqual(g.drawn, [1]);
  assert.strictEqual(g.drawnAt.length, 1);
  assert.ok(G.remaining(g).indexOf(2) >= 0);
  G.undoLast(g);
  assert.strictEqual(G.undoLast(g), null);
});

test('ageOf: 0 para o último, crescente para os anteriores, -1 se não saiu', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g, firstRng); // 1
  G.drawNext(g, firstRng); // 2
  G.drawNext(g, firstRng); // 3
  assert.strictEqual(G.ageOf(g, 3), 0);
  assert.strictEqual(G.ageOf(g, 1), 2);
  assert.strictEqual(G.ageOf(g, 9), -1);
});

test('bingo confirmado e alarme falso ficam registrados', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g, firstRng);
  G.callBingo(g, 'false');
  G.drawNext(g, firstRng);
  G.callBingo(g, 'confirmed');
  assert.strictEqual(g.bingos.length, 2);
  assert.deepStrictEqual(g.bingos.map(function (b) { return [b.atBall, b.outcome, b.lastNumber]; }),
    [[1, 'false', 1], [2, 'confirmed', 2]]);
  assert.strictEqual(G.confirmedBingos(g), 1);
});

test('jogo encerrado não sorteia nem desfaz', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g);
  G.finishGame(g, 'finished', 123);
  assert.strictEqual(g.status, 'finished');
  assert.strictEqual(g.endedAt, 123);
  assert.strictEqual(G.drawNext(g), null);
  assert.strictEqual(G.undoLast(g), null);
});

test('letras B-I-N-G-O só no jogo de 75', function () {
  assert.strictEqual(G.letterFor(1, 75), 'B');
  assert.strictEqual(G.letterFor(15, 75), 'B');
  assert.strictEqual(G.letterFor(16, 75), 'I');
  assert.strictEqual(G.letterFor(45, 75), 'N');
  assert.strictEqual(G.letterFor(60, 75), 'G');
  assert.strictEqual(G.letterFor(75, 75), 'O');
  assert.strictEqual(G.letterFor(10, 90), '');
});

test('hueFor fica em [0, 360) e é diferente nas pontas', function () {
  for (var n = 1; n <= 200; n++) {
    var h = G.hueFor(n, 200);
    assert.ok(h >= 0 && h < 360);
  }
  assert.notStrictEqual(G.hueFor(1, 75), G.hueFor(38, 75));
});

test('rowHue: cada letra B-I-N-G-O tem a cor do meio da sua fileira', function () {
  assert.strictEqual(G.rowHue(1, 15, 75), G.hueFor(8, 75));   // B
  assert.strictEqual(G.rowHue(61, 15, 75), G.hueFor(68, 75)); // O
  var hues = [0, 1, 2, 3, 4].map(function (r) { return G.rowHue(r * 15 + 1, 15, 75); });
  assert.strictEqual(new Set(hues).size, 5);
});

test('SAMPLE_CARD: 5x5, centro livre e cada coluna na faixa da sua letra', function () {
  assert.strictEqual(G.SAMPLE_CARD.length, 25);
  assert.strictEqual(G.SAMPLE_CARD[G.FREE_CELL], null);
  G.SAMPLE_CARD.forEach(function (n, i) {
    if (n === null) return;
    assert.strictEqual(G.letterFor(n, 75), 'BINGO'.charAt(i % 5), 'casa ' + i + ' = ' + n);
  });
  var nums = G.SAMPLE_CARD.filter(function (n) { return n !== null; });
  assert.strictEqual(new Set(nums).size, 24);
});

test('winPatterns: horizontal, vertical, diagonal e cartela cheia', function () {
  var p = {};
  G.winPatterns().forEach(function (x) { p[x.id] = x; });
  assert.deepStrictEqual(Object.keys(p), ['horizontal', 'vertical', 'diagonal', 'full']);
  assert.deepStrictEqual(p.horizontal.cells, [5, 6, 7, 8, 9]);
  assert.deepStrictEqual(p.vertical.cells, [2, 7, 12, 17, 22]);
  assert.deepStrictEqual(p.diagonal.cells, [0, 6, 12, 18, 24]);
  assert.strictEqual(p.full.cells.length, 25);
});

test('numbersToMark: a casa livre do centro não precisa ser preenchida', function () {
  var p = {};
  G.winPatterns().forEach(function (x) { p[x.id] = x; });
  assert.strictEqual(G.numbersToMark(p.horizontal, true), 5); // não passa pelo centro
  assert.strictEqual(G.numbersToMark(p.vertical, true), 4);
  assert.strictEqual(G.numbersToMark(p.diagonal, true), 4);
  assert.strictEqual(G.numbersToMark(p.full, true), 24);
  assert.strictEqual(G.numbersToMark(p.full, false), 25);
});

test('boardLayout cobre todos os números', function () {
  [10, 75, 90, 100, 150, 200].forEach(function (t) {
    var l = G.boardLayout(t);
    assert.ok(l.cols * l.rows >= t, 'layout pequeno para ' + t);
  });
  assert.deepStrictEqual(G.boardLayout(75), { cols: 15, rows: 5, letters: true });
});

test('isValidGame rejeita dados corrompidos', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g);
  assert.ok(G.isValidGame(JSON.parse(JSON.stringify(g))));
  assert.ok(!G.isValidGame(null));
  assert.ok(!G.isValidGame({ totalBalls: 10, intervalSec: 5, drawn: [1, 1], bingos: [], status: 'playing' }));
  assert.ok(!G.isValidGame({ totalBalls: 10, intervalSec: 5, drawn: [11], bingos: [], status: 'playing' }));
  assert.ok(!G.isValidGame({ totalBalls: 10, intervalSec: 5, drawn: [], bingos: [], status: 'xyz' }));
});

test('parseNumbers aceita separadores variados, ignora repetidos e separa inválidos', function () {
  var r = G.parseNumbers('7, 12 7;0 80\n33', 75);
  assert.deepStrictEqual(r.numbers, [7, 12, 33]);
  assert.deepStrictEqual(r.invalid, ['0', '80']);
  assert.deepStrictEqual(G.parseNumbers('', 75).numbers, []);
  assert.deepStrictEqual(G.parseNumbers('07', 75).numbers, [7]);
});

test('checkNumbers separa sorteados e faltantes', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g, firstRng); // 1
  G.drawNext(g, firstRng); // 2
  var r = G.checkNumbers(g, [2, 5, 1]);
  assert.deepStrictEqual(r.ok, [2, 1]);
  assert.deepStrictEqual(r.missing, [5]);
  assert.strictEqual(r.allDrawn, false);
  assert.strictEqual(G.checkNumbers(g, [1, 2]).allDrawn, true);
  assert.strictEqual(G.checkNumbers(g, []).allDrawn, true);
});

test('mergeNumbers acrescenta à conferência sem repetir e separa inválidos', function () {
  var r = G.mergeNumbers([7], '12, 7 99', 75);
  assert.deepStrictEqual(r.numbers, [7, 12]);
  assert.deepStrictEqual(r.repeated, [7]);
  assert.deepStrictEqual(r.invalid, ['99']);
  assert.deepStrictEqual(G.mergeNumbers([], '', 75).numbers, []);
});

test('cellState: atual, recentes, quase apagados e antigos', function () {
  assert.strictEqual(G.cellState(0), 'latest');
  assert.strictEqual(G.cellState(1), 'recent');
  assert.strictEqual(G.cellState(3), 'recent');
  assert.strictEqual(G.cellState(4), 'recent far');
  assert.strictEqual(G.cellState(G.RECENT_WINDOW - 1), 'recent far');
  assert.strictEqual(G.cellState(G.RECENT_WINDOW), 'called');
});

test('callBingo guarda a conferência quando informada', function () {
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g, firstRng);
  var ev = G.callBingo(g, 'false', 1, G.checkNumbers(g, [1, 9]));
  assert.deepStrictEqual(ev.checked, [1, 9]);
  assert.deepStrictEqual(ev.missing, [9]);
  assert.strictEqual(G.callBingo(g, 'confirmed').checked, undefined);
});

function hslLum(h, s, l) { return G.luminance(G.hslToRgb(h, s, l)); }

test('hslToRgb e contraste batem com valores conhecidos', function () {
  assert.deepStrictEqual(G.hslToRgb(0, 100, 50).map(Math.round), [1, 0, 0]);
  assert.ok(Math.abs(G.contrastRatio(1, 0) - 21) < 1e-9);
});

// Os valores abaixo espelham as regras [data-theme="light"] de css/style.css. Mudou lá, mude aqui.
test('tema claro: todas as combinações de cor têm contraste >= 4,5:1 (projetor)', function () {
  var WHITE = 1, DARK_TEXT = function (h) { return hslLum(h, 70, 16); };
  for (var h = 0; h < 360; h += 3) {
    var ink = G.inkLightness(h);
    [60, 70, 80, 90].forEach(function (s) {
      assert.ok(G.contrastRatio(WHITE, hslLum(h, s, ink)) >= 4.5, 'texto branco sobre a cor, h=' + h + ' s=' + s);
    });
    [74, 79, 84, 86, 90].forEach(function (l) { // recente "longe", antigo e faixa
      assert.ok(G.contrastRatio(DARK_TEXT(h), hslLum(h, 65, l)) >= 4.5, 'texto escuro sobre tom claro, h=' + h + ' l=' + l);
    });
  }
});

test('desempate: nomes são separados, limpos, sem repetir e limitados', function () {
  var r = G.mergeNames(['Ana'], ' Maria  Silva, ana;João\n,', 75);
  assert.deepStrictEqual(r, { names: ['Ana', 'Maria Silva', 'João'], repeated: ['ana'], overflow: [] });
  assert.deepStrictEqual(G.mergeNames(['A', 'B'], 'C, D', 3), { names: ['A', 'B', 'C'], repeated: [], overflow: ['D'] });
  assert.deepStrictEqual(G.mergeNames([], 'constructor', 5).names, ['constructor']);
});

test('desempate: uma pedra diferente por pessoa, de 1 ao total', function () {
  var names = [];
  for (var i = 0; i < 75; i++) names.push('P' + i);
  var r = G.drawTiebreak(names, 75);
  assert.deepStrictEqual(r.map(function (x) { return x.name; }), names);
  var nums = r.map(function (x) { return x.number; }).sort(function (a, b) { return a - b; });
  nums.forEach(function (n, i) { assert.strictEqual(n, i + 1); });
});

test('desempate: maior pedra vence; exige de 2 pessoas até o total', function () {
  var picks = [10, 60, 4];
  var r = G.drawTiebreak(['Ana', 'Bia', 'Caio'], 75, function () { return picks.shift(); });
  assert.deepStrictEqual(r, [{ name: 'Ana', number: 11 }, { name: 'Bia', number: 62 }, { name: 'Caio', number: 5 }]);
  assert.strictEqual(G.tiebreakWinner(r).name, 'Bia');
  assert.strictEqual(G.drawTiebreak(['Ana'], 75), null);
  assert.strictEqual(G.drawTiebreak(['a', 'b', 'c'], 2), null);
});

test('desempate: fica guardado no bingo, sem mexer nas pedras do jogo', function () {
  var g = G.createGame({ totalBalls: 75, intervalSec: 5 });
  G.drawNext(g, firstRng);
  var r = [{ name: 'Ana', number: 11 }, { name: 'Bia', number: 62 }];
  var ev = G.callBingo(g, 'confirmed', 1, G.checkNumbers(g, [1]), r);
  assert.deepStrictEqual(ev.tiebreak, r);
  assert.deepStrictEqual(g.drawn, [1]);
  assert.ok(!('tiebreak' in G.callBingo(g, 'false', 2)));
  var st = S.create(S.memoryBackend(), G.isValidGame);
  st.archive(G.finishGame(g, 'finished'));
  assert.deepStrictEqual(st.loadHistory()[0].bingos[0].tiebreak, r);
});

console.log('storage.js');

function newStore() {
  return S.create(S.memoryBackend(), G.isValidGame);
}

test('settings vão e voltam', function () {
  var st = newStore();
  assert.deepStrictEqual(st.loadSettings(), {});
  st.saveSettings({ totalBalls: 90, intervalSec: 3 });
  assert.deepStrictEqual(st.loadSettings(), { totalBalls: 90, intervalSec: 3 });
});

test('jogo atual é salvo, restaurado e apagado', function () {
  var st = newStore();
  var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
  G.drawNext(g);
  st.saveCurrent(g);
  assert.deepStrictEqual(st.loadCurrent(), g);
  st.clearCurrent();
  assert.strictEqual(st.loadCurrent(), null);
});

test('histórico: mais recente primeiro, sem duplicar id, com exclusão e limite', function () {
  var st = newStore();
  var a = G.createGame({ totalBalls: 10, intervalSec: 5 });
  var b = G.createGame({ totalBalls: 10, intervalSec: 5 });
  b.id = a.id + 'b';
  st.archive(a);
  st.archive(b);
  st.archive(a); // atualiza e sobe para o topo
  assert.deepStrictEqual(st.loadHistory().map(function (g) { return g.id; }), [a.id, b.id]);
  st.removeFromHistory(a.id);
  assert.deepStrictEqual(st.loadHistory().map(function (g) { return g.id; }), [b.id]);
  for (var i = 0; i < S.HISTORY_LIMIT + 5; i++) {
    var g = G.createGame({ totalBalls: 10, intervalSec: 5 });
    g.id = 'g' + i;
    st.archive(g);
  }
  assert.strictEqual(st.loadHistory().length, S.HISTORY_LIMIT);
  st.clearHistory();
  assert.deepStrictEqual(st.loadHistory(), []);
});

test('JSON corrompido no storage não quebra o app', function () {
  var be = S.memoryBackend();
  be.setItem(S.PREFIX + 'history', '{nao é json');
  be.setItem(S.PREFIX + 'current', '[1,2,3]');
  be.setItem(S.PREFIX + 'settings', 'null');
  var st = S.create(be, G.isValidGame);
  assert.deepStrictEqual(st.loadHistory(), []);
  assert.strictEqual(st.loadCurrent(), null);
  assert.deepStrictEqual(st.loadSettings(), {});
});

console.log('\n' + passed + ' passaram, ' + failed + ' falharam');
process.exit(failed ? 1 : 0);
