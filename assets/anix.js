/* ==========================================================================
   AnixWeb — клиент. Запросы к API идут через прокси (Layero по умолчанию).
   Гостевой режим (без авторизации).
   ========================================================================== */
(function () {
  'use strict';

  var CFG = {
    BASE: 'https://api-s.anixsekai.com',
    VERSION_CODE: '26111702',
    STATIC_FALLBACK: 'https://s.anixmirai.com',
    IFRAME: 'https://anixmirai.com/iframe?url=',
    UA: 'AnixartApp/11.0 BETA',
    PROXY: 'https://anix-layero-proxy.layero.app',
    AUTO_PROXY: ''
  };

  function stGet(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
  function stSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function stDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  var autoProxy = '';

  async function detectProxy() {
    if (autoProxy) return autoProxy;
    if (!/^https?:$/.test((location.protocol || '').replace(':','')+':')) { CFG.AUTO_PROXY = ''; return ''; }
    if (!location.origin || location.origin === 'null') { CFG.AUTO_PROXY = ''; return ''; }
    try {
      var dir = location.pathname.replace(/[^/]*$/, '');
      var url = location.origin + dir + 'proxy.php';
      var r = await fetch(url, { method: 'GET', cache: 'no-store', credentials: 'omit' });
      var ct = (r.headers.get('content-type') || '').toLowerCase();
      if (ct.indexOf('json') !== -1) {
        var j = null;
        try { j = await r.json(); } catch (e) { j = null; }
        if (j && (j.error === 'bad request' || j.error === 'bad method')) autoProxy = url;
      }
    } catch (e) { autoProxy = ''; }
    CFG.AUTO_PROXY = autoProxy;
    return autoProxy;
  }

  function getProxy() {
    if (autoProxy) return autoProxy;
    var u = String(stGet('anix_proxy', '') || '').trim();
    return u || String(CFG.PROXY || '').trim();
  }
  function setProxy(u) {
    u = String(u == null ? '' : u).trim();
    if (u) stSet('anix_proxy', u); else stDel('anix_proxy');
    return getProxy();
  }

  function buildUrl(path, query) {
    var q = [], k;
    if (query) {
      for (k in query) {
        if (query[k] === undefined || query[k] === null || query[k] === '') continue;
        q.push(encodeURIComponent(k) + '=' + encodeURIComponent(query[k]));
      }
    }
    return path + (q.length ? '?' + q.join('&') : '');
  }

  async function req(method, path, opt) {
    opt = opt || {};
    var fullPath = buildUrl(path, opt.query);
    var proxy = getProxy();
    var viaProxy = !!proxy;
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = null;
    if (ctrl) { timer = setTimeout(function () { ctrl.abort(); }, opt.ms || 25000); }

    var res, txt;
    try {
      if (viaProxy) {
        var payload = { method: method, path: fullPath };
        if (opt.form !== undefined) payload.form = opt.form;
        else if (opt.body !== undefined) payload.body = opt.body;
        if (opt.apiV2) payload.apiV2 = true;
        var popt = {
          method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(payload)
        };
        if (ctrl) popt.signal = ctrl.signal;
        res = await fetch(proxy, popt);
      } else {
        var init = {
          method: method, mode: 'cors', credentials: 'omit', cache: 'no-store',
          headers: { 'Accept': 'application/json' }
        };
        if (opt.body !== undefined) {
          init.headers['Content-Type'] = 'application/json';
          init.body = JSON.stringify(opt.body);
        }
        if (ctrl) init.signal = ctrl.signal;
        res = await fetch(CFG.BASE + fullPath, init);
      }
      txt = await res.text();
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('Anixart не ответил за ' + Math.round((opt.ms || 25000) / 1000) + ' с');
      throw new Error('Сеть недоступна: ' + (e && e.message ? e.message : e));
    } finally {
      if (timer) clearTimeout(timer);
    }

    var data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }

    if (data === null) {
      if (res.ok) return {};
      throw new Error('Anixart вернул некорректный ответ (HTTP ' + res.status + ')');
    }
    return data;
  }

  var api = {
    toggles: function () { return req('GET', '/config/toggles', { query: { version_code: CFG.VERSION_CODE, is_beta: 'true' } }); },
    release: function (id) { return req('GET', '/release/' + id, { query: { extended_mode: 'true' } }); },
    random: function () { return req('GET', '/release/random', { query: { extended_mode: 'true' } }); },
    search: function (q, page) { return req('POST', '/search/releases/' + (page || 0), { body: { query: q, searchBy: 0 } }); },
    filter: function (page, sort, genres) {
      var b = { sort: sort === undefined ? 3 : sort };
      if (genres && genres.length) b.genres = genres;
      return req('POST', '/filter/' + (page || 0), { body: b, query: { extended_mode: 'true' } });
    },
    schedule: function () { return req('GET', '/schedule'); },
    dubbers: function (id) { return req('GET', '/episode/' + id); },
    sources: function (id, dub) { return req('GET', '/episode/' + id + '/' + dub); },
    episodes: function (id, dub, src) { return req('GET', '/episode/' + id + '/' + dub + '/' + src); },
    target: function (id, src, pos) { return req('GET', '/episode/target/' + id + '/' + src + '/' + pos); },
    releaseComments: function (id, page, sort) { return req('GET', '/release/comment/all/' + id + '/' + (page || 0), { query: { sort: sort } }); },
    releaseCommentReplies: function (id, page) { return req('GET', '/release/comment/replies/' + id + '/' + (page || 0)); }
  };

  var staticBaseMem = null;
  function staticBase() {
    if (staticBaseMem) return staticBaseMem;
    var c = stGet('anix_static', null);
    if (c && c.d && (Date.now() - c.t) < 86400000) { staticBaseMem = c.d; return c.d; }
    return CFG.STATIC_FALLBACK;
  }
  async function refreshStatic() {
    try {
      var d = await api.toggles();
      var dom = String((d && d.staticDomain) || '').trim() || CFG.STATIC_FALLBACK;
      if (!/^https?:\/\//i.test(dom)) dom = 'https://' + dom;
      var m = dom.match(/^(https?):\/\/([^\/]+)/i);
      if (!m) return;
      var host = m[2];
      if (host.indexOf('s.') !== 0) host = 's.' + host;
      staticBaseMem = m[1] + '://' + host;
      stSet('anix_static', { d: staticBaseMem, t: Date.now() });
    } catch (e) {}
  }
  function imgUrl(r) {
    if (!r) return '';
    var raw = (typeof r === 'string') ? r : (r.image || r.poster || '');
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    if (raw.indexOf('//') === 0) return 'https:' + raw;
    return staticBase() + '/posters/' + (raw.indexOf('.') > -1 ? raw : raw + '.jpg');
  }

  function absUrl(url) {
    url = String(url || '').trim();
    if (!url) return '';
    if (url.indexOf('//') === 0) return 'https:' + url;
    if (!/^https?:\/\//i.test(url)) return 'https://' + url;
    return url;
  }
  function cleanEmbed(url) {
    var abs = absUrl(url);
    if (!abs) return '';
    var u;
    try { u = new URL(abs); } catch (e) { return ''; }
    u.searchParams.delete('s');
    u.searchParams.delete('ip');
    u.searchParams.delete('d');
    var qs = u.searchParams.toString();
    var clean = u.origin + u.pathname + (qs ? '?' + qs : '');
    if (u.hostname.indexOf('video.sibnet.ru') > -1) return clean;
    return CFG.IFRAME + encodeURIComponent(clean);
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function statusName(r) { var s = r && r.status; return (s && typeof s === 'object') ? (s.name || '') : (s || ''); }
  function num(v, def) { var n = parseInt(v, 10); return isNaN(n) ? def : n; }

  function params() {
    var o = {};
    if (typeof URLSearchParams !== 'undefined') {
      new URLSearchParams(location.search).forEach(function (v, k) { o[k] = v; });
    } else {
      var m, re = /[?&]([^=&]+)=?([^&]*)/g;
      while ((m = re.exec(location.search))) o[decodeURIComponent(m[1])] = decodeURIComponent(m[2]);
    }
    return o;
  }

  window.AnixCore = { CFG: CFG, api: api, esc: esc, imgUrl: imgUrl, cleanEmbed: cleanEmbed, staticBase: staticBase, refreshStatic: refreshStatic, params: params, getProxy: getProxy, setProxy: setProxy, detectProxy: detectProxy };
})();
