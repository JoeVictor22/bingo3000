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
