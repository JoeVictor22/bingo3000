/*
 * Bingo 3000 — persistência no cliente (localStorage).
 *
 * Chaves (prefixo "bingo3000:"):
 *   settings  -> { totalBalls, intervalSec, autoStart, sound, voice, music, theme, stripPosition }
 *   current   -> jogo em andamento (formato de BingoGame.createGame)
 *   history   -> array de jogos encerrados, mais recente primeiro
 *
 * Se o localStorage não estiver disponível (modo privado, file:// bloqueado),
 * cai para memória: o app funciona, mas não guarda entre recargas.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.BingoStorage = api;
  }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var PREFIX = 'bingo3000:';
  var HISTORY_LIMIT = 100;

  function memoryBackend() {
    var data = {};
    return {
      persistent: false,
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; }
    };
  }

  function defaultBackend() {
    try {
      var ls = root && root.localStorage;
      if (!ls) return memoryBackend();
      var probe = PREFIX + '__probe';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch (e) {
      return memoryBackend();
    }
  }

  function create(backend, validateGame) {
    var be = backend || defaultBackend();
    var isValid = validateGame || (root && root.BingoGame && root.BingoGame.isValidGame) ||
      function () { return true; };

    function read(key, fallback) {
      try {
        var raw = be.getItem(PREFIX + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    }

    function write(key, value) {
      try {
        be.setItem(PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false; // cota excedida etc.
      }
    }

    function loadHistory() {
      var h = read('history', []);
      return Array.isArray(h) ? h.filter(function (g) { return isValid(g); }) : [];
    }

    return {
      persistent: be.persistent !== false,

      loadSettings: function () {
        var s = read('settings', {});
        return s && typeof s === 'object' ? s : {};
      },
      saveSettings: function (s) { return write('settings', s); },

      loadCurrent: function () {
        var g = read('current', null);
        return g && isValid(g) ? g : null;
      },
      saveCurrent: function (g) { return write('current', g); },
      clearCurrent: function () { be.removeItem(PREFIX + 'current'); },

      loadHistory: loadHistory,

      /** Guarda (ou atualiza, pelo id) um jogo no topo do histórico. */
      archive: function (game) {
        var h = loadHistory().filter(function (g) { return g.id !== game.id; });
        h.unshift(game);
        if (h.length > HISTORY_LIMIT) h.length = HISTORY_LIMIT;
        return write('history', h);
      },
      removeFromHistory: function (id) {
        return write('history', loadHistory().filter(function (g) { return g.id !== id; }));
      },
      clearHistory: function () { be.removeItem(PREFIX + 'history'); },

      exportAll: function () {
        return {
          app: 'bingo3000',
          exportedAt: new Date().toISOString(),
          settings: read('settings', {}),
          current: read('current', null),
          history: loadHistory()
        };
      }
    };
  }

  return { create: create, memoryBackend: memoryBackend, PREFIX: PREFIX, HISTORY_LIMIT: HISTORY_LIMIT };
});
