/*
 * Bingo 3000 — interface (DOM, teclado, timer do modo automático, som/voz).
 * Regras do jogo ficam em game.js; persistência em storage.js.
 */
(function () {
  'use strict';

  var G = window.BingoGame;
  var store = window.BingoStorage.create();

  /** Quantos números anteriores aparecem na faixa (RF-27). */
  var LAST_LIST_SIZE = 10;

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
    btnUndo: $('btn-undo'), btnMusic: $('btn-music'), btnSound: $('btn-sound'), btnVoice: $('btn-voice'), btnBingo: $('btn-bingo'),
    btnNew: $('btn-new'), btnHistory: $('btn-history'), btnHelp: $('btn-help'), btnFullscreen: $('btn-fullscreen'),
    btnTheme: $('btn-theme'), themeLabel: $('theme-label'), stage: $('stage'), btnStrip: $('btn-strip'),
    dlgCheck: $('dlg-check'), checkInfo: $('check-info'), checkInput: $('check-input'), checkError: $('check-error'),
    checkList: $('check-list'), checkStatus: $('check-status'), checkBoard: $('check-board'),
    checkFalse: $('check-false'), checkConfirm: $('check-confirm'),
    checkTie: $('check-tie'),
    dlgTie: $('dlg-tie'), tieInfo: $('tie-info'), tieField: $('tie-field'), tieInput: $('tie-input'),
    tieError: $('tie-error'), tieList: $('tie-list'), tieStatus: $('tie-status'),
    tieAgain: $('tie-again'), tieClose: $('tie-close'), tieDraw: $('tie-draw'),
    dlgBingo: $('dlg-bingo'), bingoInfo: $('bingo-info'),
    bingoEnd: $('bingo-end'), bingoContinue: $('bingo-continue'), histBingos: $('hist-bingos'),
    dlgHistory: $('dlg-history'), histList: $('hist-list'), histEmpty: $('hist-empty'),
    histListWrap: $('hist-list-wrap'), histDetail: $('hist-detail'), histBack: $('hist-back'),
    histDetailTitle: $('hist-detail-title'), histDetailInfo: $('hist-detail-info'),
    histBoard: $('hist-board'), histOrder: $('hist-order'),
    histExport: $('hist-export'), histClear: $('hist-clear'),
    dlgHelp: $('dlg-help'),
    btnTutorial: $('btn-tutorial'), dlgTutorial: $('dlg-tutorial'), tutorialGrid: $('tutorial-grid'),
    dlgConfirm: $('dlg-confirm'), confirmMsg: $('confirm-msg'), confirmOk: $('confirm-ok'), confirmCancel: $('confirm-cancel'),
    toast: $('toast')
  };

  var settings = Object.assign(
    {
      totalBalls: G.DEFAULTS.totalBalls, intervalSec: G.DEFAULTS.intervalSec, autoStart: false, sound: true, voice: false, music: false,
      // O tema inicial já foi decidido pelo script no <head> (settings.theme ou prefers-color-scheme).
      theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark',
      stripPosition: 'top'
    },
    store.loadSettings()
  );
  if (settings.theme !== 'light' && settings.theme !== 'dark') settings.theme = 'dark';
  if (settings.stripPosition !== 'bottom') settings.stripPosition = 'top';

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

  /** Toca um efeito de sounds.js (beep, tada, money, sad), se o som estiver ligado (RF-53). */
  function sound(name) {
    if (!settings.sound || !window.BingoSounds) return;
    window.BingoSounds.play(name);
  }

  /**
   * Música de fundo (RF-54): toca só com um jogo em andamento na tela e settings.music ligado.
   * Chamado a cada render, então liga/desliga sozinha ao começar, encerrar ou sair do jogo.
   */
  function syncMusic() {
    if (!window.BingoSounds) return;
    var want = !!settings.music && isPlaying() && !el.gameView.hidden;
    if (window.BingoSounds.isMusicOn() !== want) window.BingoSounds.music(want);
  }

  // O navegador só libera áudio depois de um gesto (clique/tecla): destrava no primeiro.
  ['pointerdown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () { if (window.BingoSounds) window.BingoSounds.unlock(); }, true);
  });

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

  /** Luminosidade de "tinta" do matiz no tema claro (contraste >= 4,5:1 com branco). Em cache. */
  var inkCache = {};
  function ink(h) {
    if (!(h in inkCache)) inkCache[h] = G.inkLightness(h);
    return inkCache[h] + '%';
  }

  /** Estilo inline com a cor de um número: matiz e tinta do tema claro. */
  function colorStyle(h) { return '--h:' + h + ';--ink:' + ink(h); }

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
      var h = G.hueFor(n, total);
      c.style.setProperty('--h', h);
      c.style.setProperty('--ink', ink(h));
      c.innerHTML = '<span class="n">' + n + '</span>';
      frag.appendChild(c);
      cells[n] = c;
    }

    if (layout.letters) {
      for (var r = 0; r < layout.rows; r++) {
        var lab = document.createElement('div');
        lab.className = 'cell label';
        lab.textContent = 'BINGO'.charAt(r);
        var rh = G.rowHue(r * layout.cols + 1, layout.cols, total);
        lab.style.setProperty('--h', rh);
        lab.style.setProperty('--ink', ink(rh));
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
        cls = 'cell ' + G.cellState(age);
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
      el.current.style.setProperty('--ink', ink(G.hueFor(n, total)));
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
      // O anterior mais recente ganha destaque (maior e com contorno), para quem perdeu a última chamada.
      return '<li class="chip' + (idx === 0 ? ' prev-latest' : '') + '" style="' + colorStyle(G.hueFor(x, total)) + ';--age:' + (idx + 1) + '"' +
        (idx === 0 ? ' title="Número anterior"' : '') + '>' + label(x, total) + '</li>';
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
    el.btnMusic.setAttribute('aria-pressed', String(!!settings.music));
    syncMusic();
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
    sound('beep');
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

  function toggleMusic() {
    if (!window.BingoSounds) return;
    settings.music = !settings.music; saveSettings(); renderToggles();
    toast(settings.music ? (isPlaying() ? 'Música ligada' : 'Música ligada: toca durante o jogo') : 'Música desligada');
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

  /** Números digitados na conferência em andamento (RF-35). */
  var checkNums = [];
  var checkCells = [];

  function bingo() {
    if (!isPlaying() || game.drawn.length === 0 || anyDialogOpen()) return;
    if (auto.mode === 'running') pauseAuto();
    var n = G.lastNumber(game);
    checkNums = [];
    tie = newTie();
    lastTie = null;
    el.checkInfo.textContent = 'Pedra nº ' + game.drawn.length + ' · última: ' + label(n, game.totalBalls);
    el.checkInput.value = '';
    el.checkError.textContent = '';
    checkCells = buildBoard(el.checkBoard, game.totalBalls);
    game.drawn.forEach(function (x) { checkCells[x].classList.add('past'); });
    renderCheck();
    sound('tada');
    speak('Bingo!');
    var done = openDialog(el.dlgCheck);
    el.checkInput.focus();
    done.then(function (choice) {
      var result = G.checkNumbers(game, checkNums);
      if (choice === 'confirm') confirmBingo(result);
      else falseAlarm(result);
    });
  }

  function renderCheck() {
    var r = G.checkNumbers(game, checkNums);
    var drawn = {};
    r.ok.forEach(function (x) { drawn[x] = true; });
    el.checkList.innerHTML = checkNums.map(function (x) {
      var ok = !!drawn[x];
      return '<li class="check-item ' + (ok ? 'ok' : 'missing') + '" style="' + colorStyle(G.hueFor(x, game.totalBalls)) + '">' +
        '<span class="mark" aria-hidden="true">' + (ok ? '✓' : '✗') + '</span>' +
        '<strong>' + label(x, game.totalBalls) + '</strong>' +
        '<span class="why">' + (ok ? 'sorteado' : 'não sorteado') + '</span>' +
        '<button type="button" class="rm" data-rm="' + x + '" aria-label="Remover ' + x + '">✕</button></li>';
    }).join('');
    for (var x = 1; x <= game.totalBalls; x++) {
      checkCells[x].classList.toggle('checked', checkNums.indexOf(x) >= 0);
    }
    var all = checkNums.length > 0 && r.allDrawn;
    if (!checkNums.length) el.checkStatus.textContent = 'Nenhum número conferido. Dá para confirmar assim mesmo (conferência manual).';
    else if (all) el.checkStatus.textContent = 'Tudo certo! ' + r.ok.length + ' de ' + checkNums.length + ' sorteados.';
    else el.checkStatus.textContent = r.ok.length + ' de ' + checkNums.length + ' sorteados · faltam: ' +
      r.missing.map(function (m) { return label(m, game.totalBalls); }).join(', ');
    el.checkStatus.className = 'check-status' + (all ? ' all' : r.missing.length ? ' bad' : '');
    // A ação principal acompanha o resultado (RF-36).
    var bad = r.missing.length > 0;
    el.checkConfirm.classList.toggle('primary', !bad);
    el.checkFalse.classList.toggle('primary', bad);
  }

  function addCheckText(text) {
    var r = G.mergeNumbers(checkNums, text, game.totalBalls);
    checkNums = r.numbers;
    var msgs = [];
    if (r.invalid.length) msgs.push('Fora de 1 a ' + game.totalBalls + ': ' + r.invalid.join(', ') + '.');
    if (r.repeated.length) msgs.push('Já na lista: ' + r.repeated.join(', ') + '.');
    el.checkError.textContent = msgs.join(' ');
    renderCheck();
  }

  function toggleCheckNumber(n) {
    var i = checkNums.indexOf(n);
    if (i >= 0) checkNums.splice(i, 1); else checkNums.push(n);
    el.checkError.textContent = '';
    renderCheck();
  }

  function tryConfirmCheck() {
    var r = G.checkNumbers(game, checkNums);
    if (!r.missing.length) { el.dlgCheck.close('confirm'); return; }
    confirmDialog('Faltam ' + r.missing.length + ' número(s) que não foram sorteados. Confirmar o bingo mesmo assim?')
      .then(function (ok) {
        if (ok) el.dlgCheck.close('confirm');
        else el.checkInput.focus();
      });
  }

  el.checkInput.addEventListener('keydown', function (e) {
    var k = e.key;
    var empty = el.checkInput.value.trim() === '';
    if (k === 'Enter' || k === ' ' || k === ',') {
      e.preventDefault();
      // Enter segurado (ex.: ao voltar do desempate) não confirma o bingo.
      if (empty) { if (k === 'Enter' && !e.repeat) tryConfirmCheck(); return; }
      addCheckText(el.checkInput.value);
      el.checkInput.value = '';
    } else if (k === 'Backspace' && empty && checkNums.length) {
      e.preventDefault();
      checkNums.pop();
      renderCheck();
    }
  });
  // Colar uma lista inteira ("7 12 33") também funciona.
  el.checkInput.addEventListener('input', function () {
    var v = el.checkInput.value;
    if (/[^0-9]/.test(v)) {
      var tail = /[0-9]$/.test(v) ? v.match(/[0-9]+$/)[0] : '';
      addCheckText(v.slice(0, v.length - tail.length));
      el.checkInput.value = tail;
    }
  });
  el.checkList.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rm]');
    if (b) { toggleCheckNumber(Number(b.dataset.rm)); el.checkInput.focus(); }
  });
  el.checkBoard.addEventListener('click', function (e) {
    var c = e.target.closest('.cell');
    if (!c || c.classList.contains('label')) return;
    var n = checkCells.indexOf(c);
    if (n > 0) toggleCheckNumber(n);
    el.checkInput.focus();
  });
  el.checkConfirm.addEventListener('click', tryConfirmCheck);
  el.checkFalse.addEventListener('click', function () { el.dlgCheck.close('false'); });

  // ------------------------------------------------------------------ desempate (RF-39)

  /** Desempate da conferência aberta; não altera as pedras do jogo. shown = pedras já reveladas. */
  function newTie() { return { names: [], results: null, shown: 0, timer: 0 }; }
  var tie = newTie();
  /** Último desempate sorteado nesta conferência: é gravado com o bingo ou alarme falso. */
  var lastTie = null;

  function tieWinnerText(results, total) {
    var w = G.tiebreakWinner(results);
    return '🏆 ' + w.name + ' venceu o desempate com a pedra ' + label(w.number, total);
  }

  function openTie() {
    if (el.dlgTie.open) return;
    // Fechou no meio da revelação? O resultado já estava sorteado: aparece inteiro ao reabrir.
    clearTimeout(tie.timer);
    if (tie.results) tie.shown = tie.results.length;
    el.tieInfo.textContent = 'Pedras de 1 a ' + game.totalBalls + ' · a maior vence';
    el.tieInput.value = '';
    el.tieError.textContent = '';
    renderTie();
    openDialog(el.dlgTie);
    (tie.results ? el.tieClose : el.tieInput).focus();
  }

  el.dlgTie.addEventListener('close', function () {
    if (el.dlgTie.open) return; // `close` é assíncrono: a janela pode já ter sido reaberta
    clearTimeout(tie.timer);
    el.checkInput.focus();
  });

  function renderTie() {
    var total = game.totalBalls;
    var finished = !!tie.results && tie.shown >= tie.results.length;
    var winner = finished ? G.tiebreakWinner(tie.results) : null;
    el.tieList.innerHTML = '';
    tie.names.forEach(function (name, i) {
      var li = document.createElement('li');
      var who = document.createElement('strong');
      who.textContent = name; // texto digitado: nunca via innerHTML
      li.appendChild(who);
      if (!tie.results) {
        var rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'rm';
        rm.dataset.rm = i;
        rm.textContent = '✕';
        rm.setAttribute('aria-label', 'Remover ' + name);
        li.appendChild(rm);
      } else {
        var ball = document.createElement('span');
        var shown = i < tie.shown;
        ball.className = 'chip' + (shown ? '' : ' waiting');
        if (shown) {
          var n = tie.results[i].number;
          ball.setAttribute('style', colorStyle(G.hueFor(n, total)) + ';--age:0');
          ball.textContent = label(n, total);
          if (i === tie.shown - 1 && !finished) ball.classList.add('pop');
        } else ball.textContent = '?';
        li.appendChild(ball);
        if (winner === tie.results[i]) li.className = 'winner';
      }
      el.tieList.appendChild(li);
    });
    el.tieStatus.className = 'check-status' + (finished ? ' all' : '');
    el.tieStatus.textContent = finished
      ? '🏆 ' + winner.name + ' venceu com a pedra ' + label(winner.number, total) + '!'
      : tie.results ? 'Sorteando…'
        : tie.names.length < 2 ? 'Adicione pelo menos 2 pessoas.' : tie.names.length + ' pessoas no desempate.';
    el.tieField.hidden = !!tie.results;
    el.tieDraw.hidden = !!tie.results;
    el.tieDraw.disabled = tie.names.length < 2;
    el.tieAgain.hidden = !finished;
    el.tieClose.classList.toggle('primary', finished);
  }

  function addTieNames(text) {
    var r = G.mergeNames(tie.names, text, game.totalBalls);
    tie.names = r.names;
    var msgs = [];
    if (r.repeated.length) msgs.push('Já na lista: ' + r.repeated.join(', ') + ' (use um sobrenome ou apelido para diferenciar).');
    if (r.overflow.length) msgs.push('Máximo de ' + game.totalBalls + ' pessoas (uma pedra para cada).');
    el.tieError.textContent = msgs.join(' ');
    renderTie();
  }

  function drawTie() {
    if (tie.results) return;
    // Um nome digitado e ainda não adicionado também entra no sorteio.
    if (el.tieInput.value.trim()) {
      addTieNames(el.tieInput.value);
      el.tieInput.value = '';
      if (el.tieError.textContent) { el.tieInput.focus(); return; }
    }
    var results = G.drawTiebreak(tie.names, game.totalBalls);
    if (!results) { el.tieError.textContent = 'Adicione pelo menos 2 pessoas para desempatar.'; el.tieInput.focus(); return; }
    el.tieError.textContent = '';
    tie.results = results;
    lastTie = results;
    tie.shown = 0;
    renderTie();
    el.tieClose.focus();
    // Revela uma pedra por vez; com muita gente, acelera para não passar de ~10 s.
    var step = Math.min(1100, 10000 / results.length);
    function reveal() {
      tie.shown++;
      renderTie();
      sound('beep');
      if (tie.shown < results.length) { tie.timer = setTimeout(reveal, step); return; }
      var w = G.tiebreakWinner(results);
      sound('tada');
      speak(w.name + ' venceu o desempate com a pedra ' + label(w.number, game.totalBalls).replace(' ', ', '));
    }
    tie.timer = setTimeout(reveal, step);
  }

  el.tieInput.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    var text = el.tieInput.value;
    var empty = text.trim() === '';
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (!empty) { addTieNames(text); el.tieInput.value = ''; }
      else if (e.key === 'Enter' && !e.repeat) drawTie();
    } else if (e.key === 'Backspace' && text === '' && !e.repeat && tie.names.length) {
      e.preventDefault();
      tie.names.pop();
      el.tieError.textContent = '';
      renderTie();
    }
  });
  el.tieList.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rm]');
    if (!b) return;
    tie.names.splice(Number(b.dataset.rm), 1);
    el.tieError.textContent = '';
    renderTie();
    el.tieInput.focus();
  });
  el.tieDraw.addEventListener('click', drawTie);
  el.tieAgain.addEventListener('click', function () {
    tie = newTie();
    renderTie();
    el.tieInput.focus();
  });
  el.checkTie.addEventListener('click', openTie);
  el.dlgCheck.addEventListener('keydown', function (e) {
    if (e.key.toLowerCase() !== 'd' || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (!e.repeat) openTie();
  });

  function confirmBingo(result) {
    G.callBingo(game, 'confirmed', null, result, lastTie);
    persistGame();
    sound('money');
    var n = G.lastNumber(game);
    el.bingoInfo.textContent = 'Na pedra nº ' + game.drawn.length + ' (última: ' + label(n, game.totalBalls) + ')' +
      (result.checked.length ? ' · ' + result.checked.length + ' números conferidos.' : '.') +
      (lastTie ? ' ' + tieWinnerText(lastTie, game.totalBalls) + '.' : '');
    render();
    openDialog(el.dlgBingo).then(function (choice) {
      if (choice === 'end') {
        endGame('finished');
        toast('Bingo confirmado! Jogo salvo no histórico.');
      } else {
        toast('Bingo registrado. ' + (auto.mode === 'paused' ? 'P para retomar o automático.' : 'Espaço para continuar.'));
      }
      render();
    });
  }

  function falseAlarm(result) {
    G.callBingo(game, 'false', null, result, lastTie);
    persistGame();
    sound('sad');
    toast('Alarme falso registrado.' + (auto.mode === 'paused' ? ' P para retomar.' : ''));
    render();
  }

  function endGame(status) {
    if (!game) return;
    stopAuto();
    G.finishGame(game, status);
    if (game.drawn.length > 0) store.archive(game);
    store.clearCurrent();
    render();
  }

  // ------------------------------------------------------------------ tema e faixa

  var THEME_LABEL = { dark: 'noturno', light: 'claro' };

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', settings.theme);
    el.themeLabel.textContent = THEME_LABEL[settings.theme];
  }

  function toggleTheme() {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    saveSettings();
    applyTheme();
    toast('Tema ' + THEME_LABEL[settings.theme] + (settings.theme === 'light' ? ' (projetor)' : ''));
  }

  function applyStrip() {
    el.stage.setAttribute('data-strip', settings.stripPosition);
  }

  function toggleStrip() {
    settings.stripPosition = settings.stripPosition === 'top' ? 'bottom' : 'top';
    saveSettings();
    applyStrip();
    toast('Últimos números ' + (settings.stripPosition === 'top' ? 'em cima' : 'embaixo') + ' da cartela');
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
    syncMusic();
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
  el.dlgBingo.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'c') { e.preventDefault(); el.dlgBingo.close('continue'); }
  });

  el.confirmOk.addEventListener('click', function () { el.dlgConfirm.close('ok'); });
  el.confirmCancel.addEventListener('click', function () { el.dlgConfirm.close('cancel'); });

  // Botões "fechar" genéricos e clique no fundo escuro.
  Array.prototype.forEach.call(document.querySelectorAll('dialog'), function (dlg) {
    dlg.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { dlg.close(); return; }
      // Bingo, conferência e desempate não fecham com clique fora: seria um alarme falso por acidente.
      if (e.target !== dlg || dlg === el.dlgBingo || dlg === el.dlgCheck || dlg === el.dlgTie) return;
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
      // Vencedor(es) de desempate já na lista, sem precisar abrir a cartela.
      g.bingos.forEach(function (b) {
        if (b.outcome !== 'confirmed' || !Array.isArray(b.tiebreak) || !b.tiebreak.length) return;
        var w = document.createElement('div');
        w.textContent = tieWinnerText(b.tiebreak, g.totalBalls);
        li.querySelector('.hist-meta').appendChild(w);
      });
      li.querySelector('[data-view]').addEventListener('click', function () { showHistoryDetail(g); });
      li.querySelector('[data-del]').addEventListener('click', function () {
        store.removeFromHistory(g.id);
        renderHistoryList();
        toast('Jogo excluído do histórico');
      });
      el.histList.appendChild(li);
    });
  }

  /** Bloco do desempate (RF-39) de um bingo no histórico. Nomes são texto digitado: só textContent. */
  function historyTie(results, total) {
    var winner = G.tiebreakWinner(results);
    var box = document.createElement('div');
    box.className = 'hist-tie';
    var title = document.createElement('strong');
    title.textContent = tieWinnerText(results, total);
    box.appendChild(title);
    var list = document.createElement('div');
    list.className = 'hist-check';
    results.slice().sort(function (a, b) { return b.number - a.number; }).forEach(function (r) {
      var item = document.createElement('span');
      item.className = 'hist-tie-item' + (r === winner ? ' winner' : '');
      item.appendChild(document.createTextNode(r.name + ' '));
      var ball = document.createElement('span');
      ball.className = 'chip mini';
      ball.setAttribute('style', colorStyle(G.hueFor(r.number, total)) + ';--age:0');
      ball.textContent = label(r.number, total);
      item.appendChild(ball);
      list.appendChild(item);
    });
    box.appendChild(list);
    return box;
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

    // Conferências dos bingos (RF-38); jogos da v1.0 não têm `checked`.
    el.histBingos.innerHTML = g.bingos.map(function (b) {
      var head = (b.outcome === 'confirmed' ? '✓ Bingo confirmado' : '✗ Alarme falso') + ' na pedra nº ' + b.atBall;
      if (!b.checked) return '<li class="' + b.outcome + '"><strong>' + head + '</strong></li>';
      var miss = {};
      (b.missing || []).forEach(function (m) { miss[m] = true; });
      var nums = b.checked.map(function (x) {
        return '<span class="chip mini' + (miss[x] ? ' miss' : '') + '" style="' + colorStyle(G.hueFor(x, g.totalBalls)) + ';--age:0"' +
          ' title="' + (miss[x] ? 'não sorteado' : 'sorteado') + '">' + (miss[x] ? '✗ ' : '') + x + '</span>';
      }).join('');
      return '<li class="' + b.outcome + '"><strong>' + head + '</strong> · ' +
        (b.checked.length ? b.checked.length + ' conferidos' + (b.missing && b.missing.length ? ', ' + b.missing.length + ' faltando' : '') : 'sem números conferidos') +
        (nums ? '<div class="hist-check">' + nums + '</div>' : '') + '</li>';
    }).join('');

    g.bingos.forEach(function (b, i) {
      if (Array.isArray(b.tiebreak) && b.tiebreak.length) {
        el.histBingos.children[i].appendChild(historyTie(b.tiebreak, g.totalBalls));
      }
    });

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
      return '<li class="chip' + (bingoAt[i + 1] ? ' bingo-mark' : '') + '" style="' + colorStyle(G.hueFor(n, g.totalBalls)) +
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

  // ------------------------------------------------------------------ tutorial "como ganhar"

  /** Monta uma mini cartela 5x5 de exemplo com o padrão destacado. */
  function tutorialCard(pattern) {
    var fig = document.createElement('figure');
    fig.className = 'tutorial-item';
    var card = document.createElement('div');
    card.className = 'tcard';
    card.setAttribute('aria-hidden', 'true');
    'BINGO'.split('').forEach(function (letter, c) {
      var h = document.createElement('span');
      h.className = 'tcell head';
      h.textContent = letter;
      h.setAttribute('style', colorStyle(G.rowHue(c * 15 + 1, 15, 75)));
      card.appendChild(h);
    });
    G.SAMPLE_CARD.forEach(function (n, i) {
      var cell = document.createElement('span');
      var marked = pattern.cells.indexOf(i) >= 0;
      cell.className = 'tcell' + (n === null ? ' free' : '') + (marked ? ' marked' : '');
      if (n === null) cell.innerHTML = '★<small>LIVRE</small>';
      else {
        cell.textContent = n;
        cell.setAttribute('style', colorStyle(G.hueFor(n, 75)));
      }
      card.appendChild(cell);
    });
    var cap = document.createElement('figcaption');
    var need = G.numbersToMark(pattern, true);
    var usesFree = need < pattern.cells.length;
    cap.innerHTML = '<strong>' + pattern.title + '</strong><span>' + pattern.text + '</span>' +
      '<span class="tutorial-count">' + (usesFree
        ? 'Marque <b>' + need + ' números</b> + o LIVRE'
        : 'Marque <b>' + need + ' números</b>') + '</span>';
    fig.appendChild(card);
    fig.appendChild(cap);
    return fig;
  }

  function openTutorial() {
    if (anyDialogOpen()) return;
    if (!el.tutorialGrid.childElementCount) {
      var frag = document.createDocumentFragment();
      G.winPatterns().forEach(function (p) { frag.appendChild(tutorialCard(p)); });
      el.tutorialGrid.appendChild(frag);
    }
    // O automático não sorteia escondido atrás do tutorial.
    var wasRunning = auto.mode === 'running';
    if (wasRunning) pauseAuto();
    openDialog(el.dlgTutorial).then(function () { if (wasRunning) resumeAuto(); });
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
    'm': toggleMusic,
    'n': newGame,
    'h': openHistory,
    'g': openTutorial,
    't': toggleTheme,
    'l': toggleStrip,
    'f': toggleFullscreen,
    '?': openHelp
  };
  // Atalhos que só fazem sentido com um jogo na tela.
  var GAME_ONLY = [' ', 'ArrowRight', 'b', 'a', 'p', 'u', 'Backspace', '+', '=', '-', '_'];

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Com um diálogo aberto, Espaço nunca deve "clicar" no botão focado por reflexo.
    // No campo de nomes do desempate ele é digitação normal ("Maria Silva").
    if (anyDialogOpen()) {
      if (e.key === ' ' && e.target !== el.tieInput) e.preventDefault();
      return;
    }

    var t = e.target;
    // Checkbox não é "digitação": T e L continuam valendo com ele focado.
    var typing = t && ((t.tagName === 'INPUT' && t.type !== 'checkbox') ||
      t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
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
  onClick(el.btnMusic, toggleMusic);
  onClick(el.btnBingo, bingo);
  onClick(el.btnNew, newGame);
  onClick(el.btnHistory, openHistory);
  onClick(el.btnHelp, openHelp);
  onClick(el.btnTutorial, openTutorial);
  onClick(el.btnTheme, toggleTheme);
  onClick(el.btnStrip, toggleStrip);

  onClick(el.btnFullscreen, toggleFullscreen);
  el.setupForm.addEventListener('submit', startGame);
  Array.prototype.forEach.call(document.querySelectorAll('[data-balls]'), function (b) {
    b.addEventListener('click', function () { el.inBalls.value = b.dataset.balls; });
  });

  // ------------------------------------------------------------------ início

  applyTheme();
  applyStrip();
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
