/*
 * Bingo 3000 — interface (DOM, teclado, timer do modo automático, som/voz).
 * Regras do jogo ficam em game.js; persistência em storage.js.
 */
(function () {
  'use strict';

  var G = window.BingoGame;
  var store = window.BingoStorage.create();

  /** Quantos sorteios um número continua "recente" (cor viva que vai apagando). */
  var RECENT_WINDOW = 6;
  /** Quantos números anteriores aparecem na lista lateral. */
  var LAST_LIST_SIZE = 12;

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    setupView: $('setup-view'), gameView: $('game-view'),
    setupForm: $('setup-form'), inBalls: $('in-balls'), inInterval: $('in-interval'),
    inAuto: $('in-auto'), setupError: $('setup-error'), storageHint: $('storage-hint'),
    btnStart: $('btn-start'),
    current: $('current'), currentNum: $('current-num'), currentLetter: $('current-letter'),
    countDrawn: $('count-drawn'), countTotal: $('count-total'),
    autoProgress: $('auto-progress'), autoStatus: $('auto-status'),
    finishedBanner: $('finished-banner'), lastList: $('last-list'), board: $('board'),
    btnNext: $('btn-next'), btnAuto: $('btn-auto'), btnPause: $('btn-pause'),
    btnSlower: $('btn-slower'), btnFaster: $('btn-faster'), intervalLabel: $('interval-label'),
    btnUndo: $('btn-undo'), btnSound: $('btn-sound'), btnVoice: $('btn-voice'), btnBingo: $('btn-bingo'),
    btnNew: $('btn-new'), btnHistory: $('btn-history'), btnHelp: $('btn-help'), btnFullscreen: $('btn-fullscreen'),
    dlgBingo: $('dlg-bingo'), bingoInfo: $('bingo-info'),
    bingoEnd: $('bingo-end'), bingoContinue: $('bingo-continue'), bingoFalse: $('bingo-false'),
    dlgHistory: $('dlg-history'), histList: $('hist-list'), histEmpty: $('hist-empty'),
    histListWrap: $('hist-list-wrap'), histDetail: $('hist-detail'), histBack: $('hist-back'),
    histDetailTitle: $('hist-detail-title'), histDetailInfo: $('hist-detail-info'),
    histBoard: $('hist-board'), histOrder: $('hist-order'),
    histExport: $('hist-export'), histClear: $('hist-clear'),
    dlgHelp: $('dlg-help'),
    dlgConfirm: $('dlg-confirm'), confirmMsg: $('confirm-msg'), confirmOk: $('confirm-ok'), confirmCancel: $('confirm-cancel'),
    toast: $('toast')
  };

  var settings = Object.assign(
    { totalBalls: G.DEFAULTS.totalBalls, intervalSec: G.DEFAULTS.intervalSec, autoStart: false, sound: true, voice: false },
    store.loadSettings()
  );

  var game = null;
  /** mode: 'off' | 'running' | 'paused' */
  var auto = { mode: 'off', timer: 0, raf: 0, nextAt: 0, cycleMs: 0, remainingMs: 0 };
  var boardCells = [];
  var lastShown = null;

  // ------------------------------------------------------------------ utilidades

  function saveSettings() { store.saveSettings(settings); }
  function persistGame() { if (game && game.status === 'playing') store.saveCurrent(game); }

  var toastTimer = 0;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2600);
  }

  function fmtDate(ms) {
    return new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  function fmtDuration(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    var mm = (h ? String(m).padStart(2, '0') : String(m)) + ':' + String(r).padStart(2, '0');
    return h ? h + ':' + mm : mm;
  }

  function fmtSec(sec) {
    return (Math.round(sec * 10) / 10).toLocaleString('pt-BR') + ' s';
  }

  function label(n, total) {
    var l = G.letterFor(n, total);
    return l ? l + ' ' + n : String(n);
  }

  function anyDialogOpen() {
    return !!document.querySelector('dialog[open]');
  }

  function isPlaying() { return !!game && game.status === 'playing'; }

  // ------------------------------------------------------------------ som e voz

  var audioCtx = null;
  function beep() {
    if (!settings.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var t = audioCtx.currentTime;
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(660, t);
      o.frequency.exponentialRampToValueAtTime(990, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start(t);
      o.stop(t + 0.4);
    } catch (e) { /* sem áudio: ignora */ }
  }

  function speak(text) {
    if (!settings.voice || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'pt-BR';
      window.speechSynthesis.speak(u);
    } catch (e) { /* ignora */ }
  }

  // ------------------------------------------------------------------ cartela

  /** Monta a grade de números em `container`. Retorna array indexado pelo número. */
  function buildBoard(container, total) {
    var layout = G.boardLayout(total);
    var cells = [];
    container.innerHTML = '';
    container.style.setProperty('--cols', layout.cols + (layout.letters ? 1 : 0));
    container.style.setProperty('--rows', layout.rows);
    var frag = document.createDocumentFragment();

    function addCell(n) {
      var c = document.createElement('div');
      c.className = 'cell';
      c.style.setProperty('--h', G.hueFor(n, total));
      c.innerHTML = '<span class="n">' + n + '</span>';
      frag.appendChild(c);
      cells[n] = c;
    }

    if (layout.letters) {
      for (var r = 0; r < layout.rows; r++) {
        var lab = document.createElement('div');
        lab.className = 'cell label';
        lab.textContent = 'BINGO'.charAt(r);
        frag.appendChild(lab);
        for (var k = 1; k <= layout.cols; k++) addCell(r * layout.cols + k);
      }
    } else {
      for (var n = 1; n <= total; n++) addCell(n);
    }
    container.appendChild(frag);
    return cells;
  }

  function updateBoard(cells, g) {
    var order = {};
    g.drawn.forEach(function (n, i) { order[n] = i; });
    var last = g.drawn.length - 1;
    for (var n = 1; n <= g.totalBalls; n++) {
      var c = cells[n];
      var i = order[n];
      var cls;
      if (i === undefined) {
        cls = 'cell';
        c.style.removeProperty('--age');
      } else {
        var age = last - i;
        cls = 'cell ' + (age === 0 ? 'latest' : age < RECENT_WINDOW ? 'recent' : 'called');
        c.style.setProperty('--age', age);
      }
      // Só troca a classe se mudou: assim a animação de "acabou de sair" não reinicia à toa.
      if (c.className !== cls) c.className = cls;
    }
  }

  // ------------------------------------------------------------------ render

  function render() {
    if (!game) return;
    var n = G.lastNumber(game);
    var total = game.totalBalls;

    // número atual
    if (n === null) {
      el.current.classList.add('empty');
      el.currentNum.textContent = '–';
      el.currentLetter.textContent = '';
    } else {
      el.current.classList.remove('empty');
      el.current.style.setProperty('--h', G.hueFor(n, total));
      el.currentNum.textContent = n;
      el.currentLetter.textContent = G.letterFor(n, total);
    }
    if (n !== lastShown) {
      el.current.classList.remove('pop');
      void el.current.offsetWidth; // reinicia a animação
      if (n !== null) el.current.classList.add('pop');
      lastShown = n;
    }

    el.countDrawn.textContent = game.drawn.length;
    el.countTotal.textContent = total;

    // lista de anteriores (sem o atual)
    var prev = game.drawn.slice(Math.max(0, game.drawn.length - 1 - LAST_LIST_SIZE), game.drawn.length - 1).reverse();
    el.lastList.innerHTML = prev.map(function (x, idx) {
      return '<li class="chip" style="--h:' + G.hueFor(x, total) + ';--age:' + (idx + 1) + '">' + label(x, total) + '</li>';
    }).join('');

    updateBoard(boardCells, game);

    // controles
    var playing = isPlaying();
    var exhausted = G.isExhausted(game);
    el.btnNext.disabled = !playing || exhausted;
    el.btnUndo.disabled = !playing || game.drawn.length === 0;
    el.btnBingo.disabled = !playing || game.drawn.length === 0;
    el.btnAuto.disabled = !playing || exhausted;
    el.btnPause.disabled = !playing || exhausted;
    el.btnAuto.classList.toggle('on', auto.mode !== 'off');
    el.btnAuto.firstChild.textContent = auto.mode === 'off' ? 'Automático ' : 'Automático ✓ ';
    el.btnPause.firstChild.textContent = auto.mode === 'paused' ? 'Retomar ' : auto.mode === 'running' ? 'Pausar ' : 'Iniciar ';
    el.intervalLabel.textContent = fmtSec(settings.intervalSec);
    el.finishedBanner.hidden = playing;
    el.gameView.classList.toggle('finished', !playing);
    renderToggles();
    renderAutoStatus();
  }

  function renderToggles() {
    el.btnSound.setAttribute('aria-pressed', String(!!settings.sound));
    el.btnVoice.setAttribute('aria-pressed', String(!!settings.voice));
  }

  function renderAutoStatus() {
    var txt;
    if (!game) txt = '';
    else if (!isPlaying()) txt = 'Jogo encerrado';
    else if (G.isExhausted(game)) txt = 'Todas as pedras foram sorteadas';
    else if (auto.mode === 'running') txt = 'Automático — próximo em ' + Math.ceil(Math.max(0, auto.nextAt - Date.now()) / 1000) + ' s';
    else if (auto.mode === 'paused') txt = 'Automático pausado — P para retomar';
    else txt = 'Modo manual — Espaço para sortear';
    if (el.autoStatus.textContent !== txt) el.autoStatus.textContent = txt;
    el.autoStatus.dataset.mode = auto.mode;
  }

  // ------------------------------------------------------------------ modo automático

  function intervalMs() { return settings.intervalSec * 1000; }

  function progressLoop() {
    cancelAnimationFrame(auto.raf);
    var frac = 0;
    if (auto.mode === 'running') frac = 1 - Math.max(0, auto.nextAt - Date.now()) / auto.cycleMs;
    else if (auto.mode === 'paused') frac = 1 - auto.remainingMs / auto.cycleMs;
    el.autoProgress.style.transform = 'scaleX(' + Math.min(1, Math.max(0, frac)) + ')';
    renderAutoStatus();
    if (auto.mode === 'running') auto.raf = requestAnimationFrame(progressLoop);
  }

  function schedule(ms) {
    clearTimeout(auto.timer);
    auto.cycleMs = intervalMs();
    auto.nextAt = Date.now() + ms;
    auto.timer = setTimeout(autoTick, ms);
    progressLoop();
  }

  function autoTick() {
    if (auto.mode !== 'running') return;
    if (draw() !== null && auto.mode === 'running') schedule(intervalMs());
  }

  function startAuto() {
    if (!isPlaying() || G.isExhausted(game)) return;
    auto.mode = 'running';
    // Ao ligar, já sorteia na hora se ainda não saiu nenhuma pedra; senão espera um intervalo.
    if (game.drawn.length === 0) { draw(); if (auto.mode === 'running') schedule(intervalMs()); }
    else schedule(intervalMs());
    render();
  }

  function pauseAuto() {
    if (auto.mode !== 'running') return;
    auto.mode = 'paused';
    auto.remainingMs = Math.max(0, auto.nextAt - Date.now());
    clearTimeout(auto.timer);
    progressLoop();
    render();
  }

  function resumeAuto() {
    if (auto.mode !== 'paused' || !isPlaying()) return;
    auto.mode = 'running';
    schedule(auto.remainingMs > 0 ? auto.remainingMs : intervalMs());
    render();
  }

  function stopAuto() {
    auto.mode = 'off';
    clearTimeout(auto.timer);
    cancelAnimationFrame(auto.raf);
    el.autoProgress.style.transform = 'scaleX(0)';
    render();
  }

  function setInterval_(sec) {
    var v = Math.min(G.LIMITS.maxInterval, Math.max(G.LIMITS.minInterval, Math.round(sec * 2) / 2));
    if (v === settings.intervalSec) return;
    settings.intervalSec = v;
    saveSettings();
    if (game && game.status === 'playing') { game.intervalSec = v; persistGame(); }
    if (auto.mode === 'running') schedule(intervalMs());
    else if (auto.mode === 'paused') { auto.cycleMs = intervalMs(); auto.remainingMs = Math.min(auto.remainingMs, auto.cycleMs); }
    toast('Intervalo: ' + fmtSec(v));
    render();
  }

  // ------------------------------------------------------------------ ações

  function draw() {
    if (!isPlaying()) return null;
    var n = G.drawNext(game);
    if (n === null) {
      stopAuto();
      toast('Todas as pedras já foram sorteadas.');
      return null;
    }
    persistGame();
    beep();
    speak(label(n, game.totalBalls).replace(' ', ', '));
    if (G.isExhausted(game)) {
      auto.mode = 'off';
      clearTimeout(auto.timer);
      cancelAnimationFrame(auto.raf);
      el.autoProgress.style.transform = 'scaleX(0)';
      toast('Última pedra! Todas as ' + game.totalBalls + ' foram sorteadas.');
    }
    render();
    return n;
  }

  function next() {
    if (!game) return;
    if (!isPlaying()) { toast('Jogo encerrado — pressione N para um novo jogo.'); return; }
    var n = draw();
    if (n !== null && auto.mode === 'running') schedule(intervalMs()); // reinicia a contagem
  }

  function toggleAuto() {
    if (!isPlaying()) return;
    if (auto.mode === 'off') { startAuto(); toast('Modo automático a cada ' + fmtSec(settings.intervalSec)); }
    else { stopAuto(); toast('Modo manual'); }
  }

  function togglePause() {
    if (!isPlaying()) return;
    if (auto.mode === 'running') { pauseAuto(); toast('Pausado'); }
    else if (auto.mode === 'paused') { resumeAuto(); toast('Retomado'); }
    else { startAuto(); toast('Modo automático a cada ' + fmtSec(settings.intervalSec)); }
  }

  function undo() {
    if (!isPlaying()) return;
    var n = G.undoLast(game);
    if (n === null) return;
    persistGame();
    if (auto.mode === 'running') schedule(intervalMs());
    toast('Desfeito: ' + label(n, game.totalBalls));
    render();
  }

  function toggleSound() {
    settings.sound = !settings.sound; saveSettings(); renderToggles();
    toast(settings.sound ? 'Som ligado' : 'Som desligado');
  }

  function toggleVoice() {
    if (!('speechSynthesis' in window)) { toast('Este navegador não suporta voz.'); return; }
    settings.voice = !settings.voice; saveSettings(); renderToggles();
    toast(settings.voice ? 'Voz ligada' : 'Voz desligada');
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      var p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(function () { toast('Tela cheia indisponível.'); });
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }

  // ------------------------------------------------------------------ BINGO

  function bingo() {
    if (!isPlaying() || game.drawn.length === 0) return;
    if (auto.mode === 'running') pauseAuto();
    var n = G.lastNumber(game);
    el.bingoInfo.textContent = 'Na pedra nº ' + game.drawn.length + ' (última: ' + label(n, game.totalBalls) + '). Confira a cartela do jogador.';
    speak('Bingo!');
    openDialog(el.dlgBingo).then(function (choice) {
      if (choice === 'end') {
        G.callBingo(game, 'confirmed');
        endGame('finished');
        toast('Bingo confirmado! Jogo salvo no histórico.');
      } else if (choice === 'continue') {
        G.callBingo(game, 'confirmed');
        persistGame();
        toast('Bingo registrado. ' + (auto.mode === 'paused' ? 'P para retomar o automático.' : 'Espaço para continuar.'));
      } else {
        G.callBingo(game, 'false');
        persistGame();
        toast('Alarme falso registrado. ' + (auto.mode === 'paused' ? 'P para retomar.' : ''));
      }
      render();
    });
  }

  function endGame(status) {
    if (!game) return;
    stopAuto();
    G.finishGame(game, status);
    if (game.drawn.length > 0) store.archive(game);
    store.clearCurrent();
    render();
  }

  // ------------------------------------------------------------------ telas

  function showSetup() {
    el.gameView.hidden = true;
    el.setupView.hidden = false;
    el.inBalls.value = settings.totalBalls;
    el.inInterval.value = settings.intervalSec;
    el.inAuto.checked = !!settings.autoStart;
    el.setupError.hidden = true;
    el.storageHint.hidden = store.persistent;
    el.btnStart.focus();
  }

  function showGame() {
    el.setupView.hidden = true;
    el.gameView.hidden = false;
    boardCells = buildBoard(el.board, game.totalBalls);
    lastShown = G.lastNumber(game);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    render();
  }

  function startGame(e) {
    if (e) e.preventDefault();
    var v = G.validateSettings({ totalBalls: el.inBalls.value, intervalSec: el.inInterval.value });
    if (!v.ok) {
      el.setupError.textContent = v.errors.join(' ');
      el.setupError.hidden = false;
      return;
    }
    settings.totalBalls = v.value.totalBalls;
    settings.intervalSec = v.value.intervalSec;
    settings.autoStart = el.inAuto.checked;
    saveSettings();
    game = G.createGame(v.value);
    persistGame();
    showGame();
    if (settings.autoStart) startAuto();
  }

  function newGame() {
    if (anyDialogOpen()) return;
    if (!isPlaying() || game.drawn.length === 0) {
      stopAuto();
      if (game && game.status === 'playing') store.clearCurrent();
      game = null;
      showSetup();
      return;
    }
    var wasRunning = auto.mode === 'running';
    if (wasRunning) pauseAuto();
    confirmDialog('Encerrar o jogo atual (' + game.drawn.length + ' pedras sorteadas)? Ele será salvo no histórico.')
      .then(function (ok) {
        if (!ok) { if (wasRunning) resumeAuto(); return; }
        endGame(G.confirmedBingos(game) > 0 ? 'finished' : 'interrupted');
        game = null;
        showSetup();
      });
  }

  // ------------------------------------------------------------------ diálogos

  /** Abre um <dialog>; resolve com o `returnValue` ao fechar. */
  function openDialog(dlg) {
    return new Promise(function (resolve) {
      dlg.returnValue = '';
      function onClose() {
        dlg.removeEventListener('close', onClose);
        resolve(dlg.returnValue);
      }
      dlg.addEventListener('close', onClose);
      dlg.showModal();
    });
  }

  function confirmDialog(msg) {
    el.confirmMsg.textContent = msg;
    return openDialog(el.dlgConfirm).then(function (v) { return v === 'ok'; });
  }

  el.bingoEnd.addEventListener('click', function () { el.dlgBingo.close('end'); });
  el.bingoContinue.addEventListener('click', function () { el.dlgBingo.close('continue'); });
  el.bingoFalse.addEventListener('click', function () { el.dlgBingo.close('false'); });
  el.dlgBingo.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'c') { e.preventDefault(); el.dlgBingo.close('continue'); }
    else if (k === 'x') { e.preventDefault(); el.dlgBingo.close('false'); }
  });

  el.confirmOk.addEventListener('click', function () { el.dlgConfirm.close('ok'); });
  el.confirmCancel.addEventListener('click', function () { el.dlgConfirm.close('cancel'); });

  // Botões "fechar" genéricos e clique no fundo escuro.
  Array.prototype.forEach.call(document.querySelectorAll('dialog'), function (dlg) {
    dlg.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { dlg.close(); return; }
      if (e.target !== dlg || dlg === el.dlgBingo) return;
      var r = dlg.getBoundingClientRect(); // clique no fundo escuro (fora da caixa)
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    });
  });

  // ------------------------------------------------------------------ histórico

  var STATUS_LABEL = { finished: 'Encerrado', interrupted: 'Interrompido', playing: 'Em andamento' };

  function openHistory() {
    if (anyDialogOpen()) return;
    renderHistoryList();
    el.histDetail.hidden = true;
    el.histListWrap.hidden = false;
    openDialog(el.dlgHistory);
  }

  function renderHistoryList() {
    var h = store.loadHistory();
    el.histEmpty.hidden = h.length > 0;
    el.histClear.disabled = h.length === 0;
    el.histList.innerHTML = '';
    h.forEach(function (g) {
      var li = document.createElement('li');
      var confirmed = G.confirmedBingos(g);
      var dur = g.endedAt ? fmtDuration(g.endedAt - g.startedAt) : '–';
      li.innerHTML =
        '<div class="hist-main">' +
          '<strong>' + fmtDate(g.startedAt) + '</strong>' +
          '<span class="tag ' + g.status + '">' + (STATUS_LABEL[g.status] || g.status) + '</span>' +
        '</div>' +
        '<div class="hist-meta">' +
          g.drawn.length + ' de ' + g.totalBalls + ' pedras · ' +
          confirmed + ' bingo' + (confirmed === 1 ? '' : 's') + ' · duração ' + dur +
        '</div>' +
        '<div class="hist-actions">' +
          '<button type="button" data-view>Ver cartela</button>' +
          '<button type="button" data-del aria-label="Excluir">Excluir</button>' +
        '</div>';
      li.querySelector('[data-view]').addEventListener('click', function () { showHistoryDetail(g); });
      li.querySelector('[data-del]').addEventListener('click', function () {
        store.removeFromHistory(g.id);
        renderHistoryList();
        toast('Jogo excluído do histórico');
      });
      el.histList.appendChild(li);
    });
  }

  function showHistoryDetail(g) {
    el.histListWrap.hidden = true;
    el.histDetail.hidden = false;
    el.histDetailTitle.textContent = 'Jogo de ' + fmtDate(g.startedAt);
    var bingos = g.bingos.map(function (b) {
      return (b.outcome === 'confirmed' ? 'bingo' : 'alarme falso') + ' na pedra nº ' + b.atBall;
    });
    el.histDetailInfo.textContent =
      (STATUS_LABEL[g.status] || g.status) + ' · ' + g.drawn.length + ' de ' + g.totalBalls + ' pedras' +
      (g.endedAt ? ' · duração ' + fmtDuration(g.endedAt - g.startedAt) : '') +
      (bingos.length ? ' · ' + bingos.join(', ') : '');

    var cells = buildBoard(el.histBoard, g.totalBalls);
    var order = {};
    g.drawn.forEach(function (n, i) { order[n] = i + 1; });
    for (var n = 1; n <= g.totalBalls; n++) {
      if (order[n]) {
        cells[n].className = 'cell past';
        cells[n].insertAdjacentHTML('beforeend', '<small class="ord">' + order[n] + 'º</small>');
      }
    }
    var bingoAt = {};
    g.bingos.forEach(function (b) { if (b.outcome === 'confirmed') bingoAt[b.atBall] = true; });
    el.histOrder.innerHTML = g.drawn.map(function (n, i) {
      return '<li class="chip' + (bingoAt[i + 1] ? ' bingo-mark' : '') + '" style="--h:' + G.hueFor(n, g.totalBalls) +
        ';--age:0" title="' + (i + 1) + 'º">' + label(n, g.totalBalls) + '</li>';
    }).join('');
  }

  el.histBack.addEventListener('click', function () {
    el.histDetail.hidden = true;
    el.histListWrap.hidden = false;
  });

  el.histClear.addEventListener('click', function () {
    el.dlgHistory.close();
    confirmDialog('Apagar todo o histórico de jogos? Isso não pode ser desfeito.').then(function (ok) {
      if (ok) { store.clearHistory(); toast('Histórico apagado'); }
      openHistory();
    });
  });

  el.histExport.addEventListener('click', function () {
    var data = JSON.stringify(store.exportAll(), null, 2);
    var blob = new Blob([data], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bingo3000-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  });

  function openHelp() {
    if (anyDialogOpen()) return;
    openDialog(el.dlgHelp);
  }

  // ------------------------------------------------------------------ teclado

  var SHORTCUTS = {
    ' ': next, 'ArrowRight': next,
    'b': bingo,
    'a': toggleAuto,
    'p': togglePause,
    'u': undo, 'Backspace': undo,
    '+': function () { setInterval_(settings.intervalSec + 1); },
    '=': function () { setInterval_(settings.intervalSec + 1); },
    '-': function () { setInterval_(settings.intervalSec - 1); },
    '_': function () { setInterval_(settings.intervalSec - 1); },
    's': toggleSound,
    'v': toggleVoice,
    'n': newGame,
    'h': openHistory,
    'f': toggleFullscreen,
    '?': openHelp
  };
  // Atalhos que só fazem sentido com um jogo na tela.
  var GAME_ONLY = [' ', 'ArrowRight', 'b', 'a', 'p', 'u', 'Backspace', '+', '=', '-', '_'];

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Com um diálogo aberto, Espaço nunca deve "clicar" no botão focado por reflexo.
    if (anyDialogOpen()) {
      if (e.key === ' ') e.preventDefault();
      return;
    }

    var t = e.target;
    var typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if (typing) {
      if (e.key === 'Escape') t.blur();
      return;
    }

    if (!el.setupView.hidden && e.key === 'Enter') { e.preventDefault(); startGame(); return; }

    var key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var fn = SHORTCUTS[key];
    if (!fn) return;
    if (GAME_ONLY.indexOf(key) >= 0 && el.gameView.hidden) return;
    e.preventDefault();
    if (e.repeat && key !== '+' && key !== '-' && key !== '=' && key !== '_') return; // segurar Espaço não dispara vários sorteios
    fn();
  });

  // ------------------------------------------------------------------ cliques

  function onClick(btn, fn) {
    btn.addEventListener('click', function (e) {
      fn();
      // Tira o foco para o próximo Espaço não "clicar" de novo neste botão.
      if (e.detail > 0 && e.currentTarget.blur) e.currentTarget.blur();
    });
  }

  onClick(el.btnNext, next);
  onClick(el.btnAuto, toggleAuto);
  onClick(el.btnPause, togglePause);
  onClick(el.btnUndo, undo);
  onClick(el.btnSlower, function () { setInterval_(settings.intervalSec + 1); });
  onClick(el.btnFaster, function () { setInterval_(settings.intervalSec - 1); });
  onClick(el.btnSound, toggleSound);
  onClick(el.btnVoice, toggleVoice);
  onClick(el.btnBingo, bingo);
  onClick(el.btnNew, newGame);
  onClick(el.btnHistory, openHistory);
  onClick(el.btnHelp, openHelp);
  onClick(el.btnFullscreen, toggleFullscreen);
  el.setupForm.addEventListener('submit', startGame);
  Array.prototype.forEach.call(document.querySelectorAll('[data-balls]'), function (b) {
    b.addEventListener('click', function () { el.inBalls.value = b.dataset.balls; });
  });

  // ------------------------------------------------------------------ início

  var saved = store.loadCurrent();
  if (saved && saved.status === 'playing') {
    game = saved;
    settings.intervalSec = game.intervalSec || settings.intervalSec;
    showGame();
    if (game.drawn.length) toast('Jogo anterior restaurado (' + game.drawn.length + ' pedras). Espaço continua, A liga o automático.');
  } else {
    showSetup();
  }
})();
