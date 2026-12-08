/* ==========================================================================
   AnixWeb — представления и роутер. Гостевой режим.
   ========================================================================== */
(function () {
  'use strict';

  var C = window.AnixCore;
  if (!C) return;
  var api = C.api, esc = C.esc;
  var app = null;

  var SORT_LABELS = [[0, 'По умолчанию'], [1, 'По рейтингу'], [2, 'Новинки'], [3, 'Популярное сейчас']];
  var WEEK = [['monday', 'Понедельник'], ['tuesday', 'Вторник'], ['wednesday', 'Среда'],
              ['thursday', 'Четверг'], ['friday', 'Пятница'], ['saturday', 'Суббота'], ['sunday', 'Воскресенье']];
  var GENRES = ["Экшен","Комедия","Драма","Фэнтези","Фантастика","Романтика","Приключения","Ужасы","Триллер","Тайна",
    "Спорт","Сёнен","Сёдзё","Повседневность","Исэкай","Меха","Музыка","Школа","Сверхъестественное","Этти",
    "Боевые искусства","Вампиры","Военное","Гарем","Детектив","Исторический","Гурман","Махо-сёдзё","Мифология","Психологическое",
    "Работа","Самураи","Сёдзё-ай","Сёнен-ай","Сэйнэн","Дзёсей"];

  function stGet(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
  function stSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function num(v, def) { var n = parseInt(v, 10); return isNaN(n) ? def : n; }
  function empty(m) { return '<div class="empty">' + m + '</div>'; }
  function notice(m, k) { return '<div class="notice ' + (k || '') + '">' + m + '</div>'; }
  function errBox(e) { return notice('Ошибка: ' + esc(e && e.message ? e.message : e), 'err'); }

  /* --------------------------- коллекции --------------------------- */
  function getCols() { var v = stGet('anix_collections', {}); return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function setCols(o) { stSet('anix_collections', o); }
  function colCreate(n) { n = String(n || '').trim(); if (!n) return; var c = getCols(); if (!c[n]) { c[n] = []; setCols(c); } }
  function colAdd(n, id) { var c = getCols(); if (!c[n]) c[n] = []; if (c[n].indexOf(id) === -1) c[n].push(id); setCols(c); }
  function colDel(n, id) { var c = getCols(); if (c[n]) { c[n] = c[n].filter(function (x) { return x !== id; }); setCols(c); } }
  function colDrop(n) { var c = getCols(); delete c[n]; setCols(c); }

  /* ------------------------- шапка и меню -------------------------- */
  function renderNav() {
    var nav = document.getElementById('mainNav');
    if (!nav) return;
    var q = C.params(), p = q.p || 'home';
    function a(href, label, active) { return '<a href="' + href + '"' + (active ? ' class="active"' : '') + '>' + label + '</a>'; }
    
    nav.innerHTML = a('index.html', 'Каталог', p === 'home')
      + a('index.html?p=calendar', 'Календарь', p === 'calendar')
      + a('index.html?p=random', 'Случайное', p === 'random')
      + a('index.html?p=genres', 'Жанры', p === 'genres')
      + a('index.html?p=mylists', 'Мои коллекции', p === 'mylists' || p === 'mylist')
      + a('index.html?p=settings', 'Настройки', p === 'settings');
  }

  function wireBurger() {
    var burger = document.getElementById('burgerBtn'), nav = document.getElementById('mainNav');
    if (!burger || !nav) return;
    burger.addEventListener('click', function () {
      burger.classList.toggle('open');
      nav.classList.toggle('open');
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('open') && !nav.contains(e.target) && !burger.contains(e.target)) {
        burger.classList.remove('open');
        nav.classList.remove('open');
      }
    });
  }

  /* --------------------------- страницы ---------------------------- */
  function sortChips(sort) {
    return '<div class="filters">' + SORT_LABELS.map(function (s) {
      return '<a class="chip' + (s[0] === sort ? ' active' : '') + '" href="index.html?p=home&sort=' + s[0] + '">' + s[1] + '</a>';
    }).join(' ') + '</div>';
  }

  async function viewHome(q) {
    var sort = num(q.sort, 3), page = Math.max(0, num(q.page, 0));
    var d = await api.filter(page, sort);
    var items = d.content || [];
    var html = '<div class="page-title">📚 Каталог</div>' + sortChips(sort) +
      (items.length ? '<div class="grid">' + items.map(cardOf).join('') + '</div>' : empty('Ничего не найдено.'));
    if (items.length) {
      html += pagerOf(function (p) { return 'index.html?p=home&sort=' + sort + '&page=' + p; }, page, items.length >= 25);
    }
    return { html: html };
  }

  async function viewGenres() {
    return { html: '<div class="page-title">🎭 Жанры</div>' +
      '<div class="page-sub">Выберите жанр для просмотра каталога</div>' +
      '<div class="filters">' + GENRES.map(function (g) {
        return '<a class="chip" href="index.html?p=filter&genre=' + encodeURIComponent(g.toLowerCase()) + '">' + esc(g) + '</a>';
      }).join(' ') + '</div>' };
  }

  async function viewFilter(q) {
    var genre = (q.genre || '').trim(), page = Math.max(0, num(q.page, 0));
    if (!genre) return { html: empty('Жанр не указан. <a href="index.html?p=genres">Выбрать жанр</a>') };
    var d = await api.filter(page, 0, [genre]);
    var items = d.content || [];
    var title = '<div class="page-title">🎭 ' + esc(genre.charAt(0).toUpperCase() + genre.slice(1)) + '</div>';
    if (!items.length) return { html: title + empty('По жанру «' + esc(genre) + '» ничего не найдено.') };
    return { html: title + '<div class="grid">' + items.map(cardOf).join('') + '</div>' +
      pagerOf(function (p) { return 'index.html?p=filter&genre=' + encodeURIComponent(genre) + '&page=' + p; }, page, items.length >= 25) };
  }

  async function viewSearch(q) {
    var query = (q.q || '').trim(), page = Math.max(0, num(q.page, 0));
    var head = '<div class="page-title">🔍 Результаты</div>';
    if (!query) return { html: head + empty('Введите запрос в поиске выше.') };
    var d = await api.search(query, page);
    var items = d.releases || d.content || [];
    var sub = '<div class="page-sub">По запросу «' + esc(query) + '» найдено: ' + items.length + '</div>';
    if (!items.length) return { html: head + sub + empty('Ничего не найдено.') };
    return { html: head + sub + '<div class="grid">' + items.map(cardOf).join('') + '</div>' +
      pagerOf(function (p) { return 'index.html?p=search&q=' + encodeURIComponent(query) + '&page=' + p; }, page, items.length >= 25) };
  }

  async function viewCalendar() {
    var sched = await api.schedule();
    var today = new Date().getDay();
    var map = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
    var html = '<div class="page-title">📅 Календарь выхода серий</div><div class="filters">';
    html += WEEK.map(function (d) {
      var cnt = (sched[d[0]] || []).length;
      var cls = map[d[0]] === today ? 'chip active' : 'chip';
      return '<a class="' + cls + '" href="#day-' + d[0] + '">' + d[1] + ' (' + cnt + ')</a>';
    }).join(' ');
    html += '</div>';
    html += WEEK.map(function (d) {
      var items = sched[d[0]] || [];
      var out = '<div id="day-' + d[0] + '" class="page-sub" style="margin-top:18px;font-weight:700;color:var(--text)">📌 ' + d[1] + '</div>';
      out += items.length ? '<div class="grid">' + items.map(cardOf).join('') + '</div>'
                          : '<div class="empty" style="padding:14px 0">Нет запланированных релизов.</div>';
      return out;
    }).join('');
    return { html: html };
  }

  async function viewRandom() {
    var d = await api.random();
    if (!d.release) return { html: empty('Не удалось получить случайный релиз.') };
    return releaseView(d.release);
  }

  /* ---------------------- страница релиза ------------------------- */
  function releaseView(r) {
    if (!r) return { html: empty('Релиз не найден.') };
    var id = num(r.id, 0);
    var title = r.title_ru || r.title_original || 'Без названия';
    var orig = r.title_original || '', alt = r.title_alt || '';
    var year = r.year || '?', grade = r.grade || 0;
    var status = (r.status && typeof r.status === 'object') ? (r.status.name || '') : (r.status || '');
    var epR = r.episodes_released || 0, epT = r.episodes_total || 0;
    var fav = r.favorites_count || 0, rating = r.rating || 0;
    var desc = r.description || '';
    var playDisabled = !!r.is_play_disabled;

    var h = '<div class="detail"><div><img class="poster-big" src="' + esc(C.imgUrl(r)) + '" alt=""></div><div>';
    h += '<h1>' + esc(title) + '</h1>';
    if (orig && orig !== title) h += '<div class="orig">' + esc(orig) + '</div>';
    if (alt && alt !== title && alt !== orig) h += '<div class="orig">' + esc(alt) + '</div>';
    h += '<div class="dt"><span class="badge status">' + esc(status) + '</span> <span class="badge grade">★ ' + esc(grade) +
         '</span> <span class="badge">📅 ' + esc(year) + '</span> <span class="badge">👁 ' + esc(fav) + '</span></div>';
    h += '<div class="dt"><span class="k">Эпизоды:</span> ' + esc(epR) + ' / ' + esc(epT || '?') +
         ' &nbsp; <span class="k">Рейтинг:</span> ' + esc(rating) + '</div>';
    var gl = String(r.genres || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (gl.length) h += '<div class="genres">' + gl.map(function (g) { return '<span class="tag">' + esc(g) + '</span>'; }).join('') + '</div>';

    h += '<div class="btn-row" style="margin:10px 0 16px">';
    if (!playDisabled) h += '<a class="btn primary" href="#releasePlayer" onclick="document.getElementById(\'releasePlayer\').scrollIntoView({behavior:\'smooth\'});return false;">▶ Смотреть</a> ';
    h += '<a class="btn" href="https://anixart.app/release/' + id + '" target="_blank" rel="noopener">Открыть в приложении ↗</a></div>';

    // Локальные коллекции
    var cols = getCols(), names = Object.keys(cols);
    if (names.length) {
      h += '<div class="btn-row" style="margin-bottom:14px" id="colAddRow">';
      names.forEach(function (n) {
        var has = cols[n].indexOf(id) > -1;
        h += '<button class="btn sm" data-col="' + esc(n) + '" data-has="' + (has ? '1' : '0') + '">' +
             (has ? '✓ ' : '+ ') + esc(n) + '</button> ';
      });
      h += '</div>';
    } else {
      h += notice('Нет коллекций. Создайте в <a href="index.html?p=mylists">Моих коллекциях</a>, чтобы добавлять сюда аниме.');
    }

    h += desc ? '<div class="desc">' + esc(desc.slice(0, 2000)).replace(/\n/g, '<br>') + '</div>'
              : '<div class="desc" style="color:var(--text-mute)">Описание отсутствует.</div>';
    h += '</div></div>';

    // Плеер
    if (!playDisabled) {
      h += '<div class="release-player" id="releasePlayer" data-id="' + id + '">' +
           '<div class="player-selectors" id="plSels"></div>' +
           '<div class="player-wrap" id="plFrame"><div class="empty">Загрузка плеера…</div></div>' +
           '<div class="player-actions" id="plBtns" style="display: flex; justify-content: space-between; align-items: center; margin-top: 15px; flex-wrap: wrap; gap: 10px;">' +
           '<div id="plLinks"></div>' +
           '<div id="plNav" style="display: flex; gap: 10px;"></div>' +
           '</div>' +
           '</div>';
    }
    
    // Комментарии
    h += '<div class="comments" id="comments" data-id="' + id + '">' +
         '<div class="page-title">💬 Комментарии</div>' +
         '<div id="commentsList"><div class="empty">Загрузка комментариев…</div></div></div>';
         
    return {
      html: h,
      after: function () {
        var row = document.getElementById('colAddRow');
        if (row) {
          row.addEventListener('click', function (e) {
            var b = e.target.closest ? e.target.closest('button[data-col]') : null;
            if (!b) return;
            var n = b.getAttribute('data-col');
            if (b.getAttribute('data-has') === '1') colDel(n, id); else colAdd(n, id);
            b.setAttribute('data-has', b.getAttribute('data-has') === '1' ? '0' : '1');
            b.textContent = (b.getAttribute('data-has') === '1' ? '✓ ' : '+ ') + n;
          });
        }
        var root = document.getElementById('releasePlayer');
        if (root) loadPlayer(root, id, savedState(id), 'embed');
        loadComments(id, 0, false);
      }
    };
  }

  /* ---------------------- комментарии ----------------------------- */
  var CMT_SORT = [[1, 'Новые'], [2, 'Старые'], [3, 'Популярные']];
  var cmtState = { id: 0, page: 0, sort: 3 };

  function fmtDate(ts) {
    if (!ts) return '';
    try { return new Date(ts * 1000).toLocaleString('ru-RU'); } catch (e) { return ''; }
  }
  function cmtVoteOf(c) {
    var v = c && c.vote;
    if (v && typeof v === 'object') return { likes: num(v.likes, 0), dislikes: num(v.dislikes, 0) };
    return { likes: num(c && c.likes, 0), dislikes: num(c && c.dislikes, 0) };
  }
  function cmtProfile(c) {
    var p = (c && c.profile) || {};
    return { login: p.login || ('user' + num(p.id, 0)), av: C.imgUrl(p) };
  }

  function commentItem(c, level) {
    level = level || 0;
    var id = num(c.id, 0);
    var pr = cmtProfile(c);
    var vv = cmtVoteOf(c);
    var msg = c.message || c.text || '';
    if (c.is_deleted) msg = '<i style="color:var(--text-mute)">Комментарий удалён</i>';
    else msg = esc(msg).replace(/\n/g, '<br>');
    
    var h = '<div class="cmt" data-id="' + id + '" style="margin-left:' + (level * 18) + 'px">';
    h += '<div class="cmt-head">';
    h += pr.av ? '<img class="cmt-av" src="' + esc(pr.av) + '" alt="" loading="lazy">' : '<div class="cmt-av ph">' + esc(pr.login.slice(0, 1).toUpperCase()) + '</div>';
    h += '<div class="cmt-meta"><b class="cmt-login">' + esc(pr.login) + '</b>';
    if (c.is_edited) h += ' <span class="cmt-tag">изм.</span>';
    h += '<span class="cmt-date">' + esc(fmtDate(c.timestamp || c.date)) + '</span></div></div>';
    h += '<div class="cmt-body">' + msg + '</div>';
    
    if (!c.is_deleted) {
      h += '<div class="cmt-actions">';
      h += '<span class="cmt-act" style="cursor:default">👍 ' + vv.likes + '</span>';
      h += '<span class="cmt-act" style="cursor:default">👎 ' + vv.dislikes + '</span>';
      var rc = num(c.replies_count, 0) || num(c.replies, 0);
      if (rc) h += '<button class="cmt-act" data-act="replies" data-id="' + id + '">Ответы (' + rc + ')</button>';
      h += '</div>';
    }
    h += '<div class="cmt-replies" id="cmtReplies' + id + '"></div>';
    h += '</div>';
    return h;
  }

  async function loadComments(id, page, append) {
    cmtState.id = id;
    cmtState.page = page || 0;
    var box = document.getElementById('commentsList');
    if (!box) return;
    if (!append) box.innerHTML = '<div class="empty">Загрузка комментариев…</div>';
    var d;
    try { d = await api.releaseComments(id, cmtState.page, cmtState.sort); }
    catch (e) { box.innerHTML = errBox(e); return; }
    var list = (d && (d.comments || d.content)) || [];

    var toolbar = '<div class="cmt-toolbar"><div class="cmt-sorts">' +
      CMT_SORT.map(function (s) { return '<button class="cmt-sort' + (cmtState.sort === s[0] ? ' on' : '') + '" data-sort="' + s[0] + '">' + s[1] + '</button>'; }).join('') +
      '</div><button class="btn sm" data-act="refresh">Обновить</button></div>';
    
    var body = list.length ? list.map(function (c) { return commentItem(c, 0); }).join('')
      : '<div class="empty">Комментариев пока нет.</div>';

    if (append) {
      var old = box.querySelector('.cmt-list');
      if (old) old.insertAdjacentHTML('beforeend', list.map(function (c) { return commentItem(c, 0); }).join(''));
    } else {
      box.innerHTML = toolbar + '<div class="cmt-list">' + body + '</div>';
    }

    var last = list.length ? list[list.length - 1] : null;
    if (!append || last) {
      var moreWrap = document.getElementById('cmtMoreWrap');
      if (moreWrap) moreWrap.remove();
      box.insertAdjacentHTML('beforeend', '<div id="cmtMoreWrap" style="margin-top:12px">' +
        (list.length >= 20 ? '<button class="btn sm" data-act="more">Показать ещё</button>' : '') + '</div>');
    }
    wireComments();
  }

  async function loadReplies(cid) {
    var box = document.getElementById('cmtReplies' + cid);
    if (!box) return;
    if (box.getAttribute('data-open') === '1') { box.innerHTML = ''; box.removeAttribute('data-open'); return; }
    box.innerHTML = '<div class="empty" style="padding:10px 0">Загрузка…</div>';
    var d;
    try { d = await api.releaseCommentReplies(cid, 0); }
    catch (e) { box.innerHTML = errBox(e); return; }
    var list = (d && (d.comments || d.content)) || [];
    box.setAttribute('data-open', '1');
    box.innerHTML = list.length ? list.map(function (c) { return commentItem(c, 1); }).join('')
      : '<div class="empty" style="padding:10px 0">Нет ответов.</div>';
  }

  function wireComments() {
    var box = document.getElementById('commentsList');
    if (!box || box.getAttribute('data-wired') === '1') return;
    box.setAttribute('data-wired', '1');
    box.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      var sort = t.getAttribute('data-sort');
      if (sort) { cmtState.sort = num(sort, 3); loadComments(cmtState.id, 0, false); return; }
      var act = t.getAttribute('data-act');
      if (!act) return;
      if (act === 'more') { loadComments(cmtState.id, cmtState.page + 1, true); return; }
      if (act === 'refresh') { loadComments(cmtState.id, 0, false); return; }
      var id = num(t.getAttribute('data-id'), 0);
      if (act === 'replies') { loadReplies(id); return; }
    });
  }

  /* --------------------------- плеер ------------------------------ */
  function savedState(id) {
    var s = stGet('anix_watch_' + id, null);
    return { dub: num(s && s.dub, 0), src: num(s && s.src, 0), pos: num(s && s.pos, 0) };
  }
  function saveState(id, st) { stSet('anix_watch_' + id, st); }
  function playerUrl(id, st) {
    return 'index.html?p=player&id=' + id + '&dub=' + st.dub + '&src=' + st.src + '&pos=' + st.pos;
  }

  async function loadPlayer(root, id, st, mode) {
    var sels = document.getElementById('plSels');
    var frame = document.getElementById('plFrame');
    var linksBox = document.getElementById('plLinks');
    var navBox = document.getElementById('plNav');
    
    if (!sels || !frame) return;
    frame.innerHTML = '<div class="empty">Загрузка плеера…</div>';

    var dubbers, sources, episodes;
    try {
      dubbers = ((await api.dubbers(id)).types) || [];
    } catch (e) { sels.innerHTML = errBox(e); frame.innerHTML = empty('Плеер недоступен.'); return; }
    if (!dubbers.length) { frame.innerHTML = empty('Нет доступных озвучек.'); return; }
    if (!st.dub || !dubbers.some(function (d) { return +d.id === +st.dub; })) st.dub = +dubbers[0].id;

    try {
      sources = ((await api.sources(id, st.dub)).sources) || [];
    } catch (e) { sels.innerHTML = errBox(e); frame.innerHTML = empty('Плеер недоступен.'); return; }
    if (!sources.length) { frame.innerHTML = empty('Нет источников для выбранной озвучки.'); return; }
    if (!st.src || !sources.some(function (s) { return +s.id === +st.src; })) st.src = +sources[0].id;

    try {
      episodes = ((await api.episodes(id, st.dub, st.src)).episodes) || [];
    } catch (e) { sels.innerHTML = errBox(e); frame.innerHTML = empty('Плеер недоступен.'); return; }
    if (!episodes.length) { frame.innerHTML = empty('Нет серий для этого источника.'); return; }
    if (!st.pos || !episodes.some(function (e) { return +e.position === +st.pos; })) st.pos = +episodes[0].position;

    saveState(id, st);

    function selectFor(label, selId, list, cur, value, text) {
      return '<div class="sel-group"><label>' + label + '</label><select id="' + selId + '">' +
        list.map(function (o) {
          return '<option value="' + esc(value(o)) + '"' + (+value(o) === +cur ? ' selected' : '') + '>' + esc(text(o)) + '</option>';
        }).join('') + '</select></div>';
    }
    sels.innerHTML =
      selectFor('Озвучка', 'plDub', dubbers, st.dub, function (d) { return d.id; },
        function (d) { return (d.name || 'Без названия') + (d.is_sub ? ' [SUB]' : ''); }) +
      selectFor('Источник', 'plSrc', sources, st.src, function (s) { return s.id; }, function (s) { return s.name || 'Без названия'; }) +
      selectFor('Серия', 'plEp', episodes, st.pos, function (e) { return e.position; },
        function (e) { return e.name || ('Серия ' + e.position); });

    function apply(next, navigate) {
      st.dub = num(next.dub, st.dub); st.src = num(next.src, st.src); st.pos = num(next.pos, st.pos);
      saveState(id, st);
      if (navigate) { location.href = playerUrl(id, st); return; }
      loadPlayer(root, id, st, mode);
    }
    var dEl = document.getElementById('plDub'), sEl = document.getElementById('plSrc'), eEl = document.getElementById('plEp');
    if (dEl) dEl.addEventListener('change', function () { apply({ dub: this.value, src: 0, pos: 0 }, mode === 'page'); });
    if (sEl) sEl.addEventListener('change', function () { apply({ dub: dEl ? dEl.value : st.dub, src: this.value, pos: 0 }, mode === 'page'); });
    if (eEl) eEl.addEventListener('change', function () { apply({ dub: dEl ? dEl.value : st.dub, src: sEl ? sEl.value : st.src, pos: this.value }, mode === 'page'); });

    var t;
    try { t = await api.target(id, st.src, st.pos); }
    catch (e) { frame.innerHTML = errBox(e); return; }
    var raw = t.episode && t.episode.url;
    var embed = C.cleanEmbed(raw);
    if (!embed) { frame.innerHTML = empty('Ссылка на серию не найдена.'); return; }

    // Вставляем видео
    frame.innerHTML = '<iframe src="' + esc(embed) + '" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>';

    // Ссылки под плеером
    if (linksBox) {
      linksBox.innerHTML = '<a class="btn sm" href="index.html?p=release&id=' + id + '">← К странице релиза</a> ' +
        '<a class="btn sm" href="' + esc(embed) + '" target="_blank" rel="noopener">Открыть в новой вкладке ↗</a>';
    }

    // Кнопки навигации по сериям (под видео)
    if (navBox) {
      var idx = -1;
      for (var i = 0; i < episodes.length; i++) {
        if (+episodes[i].position === +st.pos) { idx = i; break; }
      }
      var prevBtn = '';
      var nextBtn = '';
      if (idx > 0) {
        prevBtn = '<button class="btn primary" data-ep="' + episodes[idx - 1].position + '">← Предыдущая серия</button>';
      } else {
        prevBtn = '<button class="btn primary" disabled style="opacity: 0.5; cursor: not-allowed;">← Предыдущая серия</button>';
      }
      if (idx > -1 && idx < episodes.length - 1) {
        nextBtn = '<button class="btn primary" data-ep="' + episodes[idx + 1].position + '">Следующая серия →</button>';
      } else {
        nextBtn = '<button class="btn primary" disabled style="opacity: 0.5; cursor: not-allowed;">Следующая серия →</button>';
      }
      navBox.innerHTML = prevBtn + nextBtn;

      var epBtns = navBox.querySelectorAll('button[data-ep]');
      for (var j = 0; j < epBtns.length; j++) {
        epBtns[j].addEventListener('click', function() {
          var newPos = this.getAttribute('data-ep');
          apply({ pos: newPos }, mode === 'page');
        });
      }
    }
  }

  async function viewPlayer(q) {
    var id = num(q.id, 0);
    if (!id) return { html: empty('Неверный ID.') };
    var st = { dub: num(q.dub, 0), src: num(q.src, 0), pos: num(q.pos, 0) };
    if (!st.dub) { var s = savedState(id); st = s; }
    return {
      html: '<div class="page-title">🎬 Плеер</div>' +
            '<div id="playerPage">' +
            '<div class="player-selectors" id="plSels"></div>' +
            '<div class="player-wrap" id="plFrame"><div class="empty">Загрузка плеера…</div></div>' +
            '<div class="player-actions" id="plBtns" style="display: flex; justify-content: space-between; align-items: center; margin-top: 15px; flex-wrap: wrap; gap: 10px;">' +
            '<div id="plLinks"></div>' +
            '<div id="plNav" style="display: flex; gap: 10px;"></div>' +
            '</div>' +
            '</div>',
      after: function () { var r = document.getElementById('playerPage'); if (r) loadPlayer(r, id, st, 'page'); }
    };
  }

  async function viewRelease(q) {
    var id = num(q.id, 0);
    if (!id) return { html: empty('Неверный ID релиза.') };
    var d = await api.release(id);
    if (!d.release) return { html: empty('Релиз ' + id + ' не найден.') };
    return releaseView(d.release);
  }

  /* ------------------------ коллекции ----------------------------- */
  async function viewMylists(q) {
    var cols = getCols();
    if (q.name) {
      var nm = q.name;
      if (!cols[nm]) return { html: empty('Список не найден.') };
      var ids = cols[nm];
      var h = '<div class="page-title">📋 ' + esc(nm) + '</div><div class="page-sub">Всего: ' + ids.length +
        ' · <a href="index.html?p=mylists">← к коллекциям</a></div>';
      if (!ids.length) return { html: h + empty('Список пуст.') };
      var parts = [];
      for (var i = 0; i < ids.length; i++) {
        var rid = num(ids[i], 0);
        try {
          var d = await api.release(rid);
          var r = d.release;
          if (!r) throw new Error('empty');
          parts.push(rowItemOf(r, nm));
        } catch (e) {
          parts.push('<div class="row"><div class="rinfo"><div class="rtitle">ID:' + rid + '</div>' +
            '<div class="rsub">ошибка загрузки</div></div><div class="ractions">' +
            '<button class="btn sm" data-rm="' + esc(nm) + '" data-id="' + rid + '">Удалить</button></div></div>');
        }
      }
      h += '<div class="rows" id="colRows">' + parts.join('') + '</div>';
      return { html: h, after: wireColRows };
    }
    var names = Object.keys(cols);
    var out = '<div class="page-title">📋 Мои коллекции</div>' +
      '<div class="btn-row" style="margin-bottom:16px"><button class="btn primary" id="colNew">➕ Создать коллекцию</button></div>';
    if (!names.length) return { html: out + empty('Пока нет коллекций. Создавайте и добавляйте аниме из карточки релиза.'), after: wireColNew };
    out += '<div class="rows" id="colRows">' + names.map(function (n) {
      return '<div class="row"><div class="rinfo"><div class="rtitle">' + esc(n) + '</div><div class="rsub">' + cols[n].length +
        ' аниме</div></div><div class="ractions">' +
        '<a class="btn sm primary" href="index.html?p=mylists&name=' + encodeURIComponent(n) + '">Открыть</a>' +
        '<button class="btn sm" data-drop="' + esc(n) + '">Удалить</button></div></div>';
    }).join('') + '</div>';
    return { html: out, after: function () { wireColNew(); wireColRows(); } };
  }

  function rowItemOf(r, nm) {
    var id = num(r.id, 0);
    var t = r.title_ru || r.title_original || 'Без названия';
    return '<div class="row"><img class="rposter" src="' + esc(C.imgUrl(r)) + '" alt="" loading="lazy">' +
      '<div class="rinfo"><div class="rtitle">' + esc(t) + '</div><div class="rsub">' + esc(r.year || '?') + ' · ' +
      esc(r.episodes_released || 0) + '/' + esc(r.episodes_total || 0) + ' эп. · ' +
      esc((r.status && typeof r.status === 'object') ? (r.status.name || '') : (r.status || '')) + '</div></div>' +
      '<div class="ractions"><a class="btn sm primary" href="index.html?p=release&id=' + id + '">Открыть</a>' +
      '<button class="btn sm" data-rm="' + esc(nm) + '" data-id="' + id + '">Удалить</button></div></div>';
  }
  function wireColNew() {
    var b = document.getElementById('colNew');
    if (!b) return;
    b.addEventListener('click', function () {
      var n = prompt('Название коллекции:');
      if (n) { colCreate(n); location.href = 'index.html?p=mylists'; }
    });
  }
  function wireColRows() {
    var box = document.getElementById('colRows');
    if (!box) return;
    box.addEventListener('click', function (e) {
      var rm = e.target.closest && e.target.closest('button[data-rm]');
      if (rm) { colDel(rm.getAttribute('data-rm'), num(rm.getAttribute('data-id'), 0)); location.reload(); return; }
      var dr = e.target.closest && e.target.closest('button[data-drop]');
      if (dr) {
        var n = dr.getAttribute('data-drop');
        if (confirm('Удалить коллекцию «' + n + '»?')) { colDrop(n); location.reload(); }
      }
    });
  }

  /* ------------------------ карточки/пейджер ---------------------- */
  function cardOf(r) {
    var id = num(r && r.id, 0);
    var t = (r && (r.title_ru || r.title_original)) || 'Без названия';
    var year = (r && r.year) || '?';
    var ep = ((r && r.episodes_released) || 0) + '/' + ((r && r.episodes_total) || '?');
    var grade = (r && r.grade) || 0;
    return '<div class="card"><a href="index.html?p=release&id=' + id + '">' +
      '<img class="poster" loading="lazy" src="' + esc(C.imgUrl(r)) + '" alt="">' +
      '<div class="meta"><div class="title">' + esc(t) + '</div><div class="info">' + esc(year) + ' · ' + esc(ep) +
      ' сер. <span class="badge grade">★ ' + esc(grade) + '</span></div></div></a></div>';
  }
  function pagerOf(link, page, hasNext) {
    var prev = page > 0 ? '<a href="' + esc(link(page - 1)) + '">← Назад</a>' : '<span>← Назад</span>';
    var next = hasNext ? '<a href="' + esc(link(page + 1)) + '">Вперёд →</a>' : '<span>Вперёд →</span>';
    return '<div class="pager">' + prev + '<span class="cur">' + (page + 1) + '</span>' + next + '</div>';
  }

  /* --------------------------- настройки -------------------------- */
  function viewSettings() {
    var cur = C.getProxy();
    var defaultLayero = 'https://anix-layero-proxy.layero.app';
    var defaultWorkers = 'https://broken-term-6c93.lexypanin35.workers.dev';
    
    var isLayero = (cur === defaultLayero || !cur);
    var isWorkers = (cur === defaultWorkers);
    var isCustom = !isLayero && !isWorkers && cur !== '';

    var html = '<div class="authbox"><h2>⚙️ Настройки</h2>' +
      '<div class="field"><label>Сервер для API (Прокси)</label>' +
      '<div style="margin-bottom: 12px; display: flex; gap: 10px; flex-direction: column;">' +
      '<label style="cursor: pointer; display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">' +
      '<input type="radio" name="proxyType" value="layero" style="width: auto; margin: 0;" ' + (isLayero ? 'checked' : '') + '> Layero (по умолчанию)' +
      '</label>' +
      '<label style="cursor: pointer; display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">' +
      '<input type="radio" name="proxyType" value="workers" style="width: auto; margin: 0;" ' + (isWorkers ? 'checked' : '') + '> Cloudflare Workers' +
      '</label>' +
      '<label style="cursor: pointer; display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">' +
      '<input type="radio" name="proxyType" value="custom" style="width: auto; margin: 0;" ' + (isCustom ? 'checked' : '') + '> Свой сервер' +
      '</label>' +
      '</div>' +
      '<input type="url" id="stProxyCustom" placeholder="https://ваш-сервер.com" value="' + esc(isCustom ? cur : '') + '" style="margin-top: 8px;">' +
      '</div>' +
      '<div class="btn-row"><button class="btn primary" id="stSave">Сохранить</button></div>' +
      '<div id="stMsg"></div></div>';

    html += '<div class="authbox" style="margin-top: 20px;">' +
      '<h3 style="margin-top: 0;">🛠 Как развернуть свой прокси?</h3>' +
      '<p style="font-size: 14px; color: var(--text-dim);">Если Layero или Workers не работают, вы можете развернуть прокси самостоятельно. Для этого подойдет любой хостинг, поддерживающий Node.js или PHP.</p>' +
      
      '<details style="margin-top: 15px; border: 1px solid var(--border); border-radius: 8px; padding: 10px;">' +
      '<summary style="cursor: pointer; font-weight: bold; color: var(--accent);">Код для Cloudflare Worker или Layero (Node.js)</summary>' +
      '<p style="font-size: 12px; color: var(--text-mute); margin-top: 8px;">Этот код можно вставить в Cloudflare Worker или использовать как основу для Node.js приложения (например, на Layero).</p>' +
      '<pre style="background: #0b0e14; padding: 10px; border-radius: 8px; overflow-x: auto; font-size: 12px; margin-top: 10px; max-height: 300px; overflow-y: auto;"><code>export default {\n' +
      '  async fetch(request) {\n' +
      '    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };\n' +
      '    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });\n' +
      '    const { path, method, body, form, apiV2 } = await request.json();\n' +
      '    const headers = new Headers({ "User-Agent": "AnixartApp/11.0 BETA", "Accept": "application/json" });\n' +
      '    if (apiV2) headers.set("Api-Version", "v2");\n' +
      '    let bodyData = null;\n' +
      '    if (form) { headers.set("Content-Type", "application/x-www-form-urlencoded"); bodyData = new URLSearchParams(form).toString(); }\n' +
      '    else if (body) { headers.set("Content-Type", "application/json"); bodyData = JSON.stringify(body); }\n' +
      '    const res = await fetch("https://api-s.anixsekai.com" + path, { method, headers, body: bodyData });\n' +
      '    const text = await res.text();\n' +
      '    return new Response(text, { status: res.status, headers: { ...cors, "Content-Type": "application/json" } });\n' +
      '  }\n' +
      '};</code></pre>' +
      '</details>' +

      '<details style="margin-top: 15px; border: 1px solid var(--border); border-radius: 8px; padding: 10px;">' +
      '<summary style="cursor: pointer; font-weight: bold; color: var(--accent);">Код для PHP-хостинга (proxy.php)</summary>' +
      '<p style="font-size: 12px; color: var(--text-mute); margin-top: 8px;">Загрузите этот файл на любой PHP-хостинг и укажите ссылку на него в поле "Свой сервер" выше.</p>' +
      '<pre style="background: #0b0e14; padding: 10px; border-radius: 8px; overflow-x: auto; font-size: 12px; margin-top: 10px; max-height: 300px; overflow-y: auto;"><code>&lt;?php\n' +
      'header("Access-Control-Allow-Origin: *");\n' +
      'header("Access-Control-Allow-Methods: GET, POST, OPTIONS");\n' +
      'header("Access-Control-Allow-Headers: Content-Type, Api-Version, Accept");\n' +
      'if ($_SERVER["REQUEST_METHOD"] === "OPTIONS") { http_response_code(204); exit; }\n' +
      '$data = json_decode(file_get_contents("php://input"), true);\n' +
      'if (!$data || !isset($data["path"])) { http_response_code(400); echo json_encode(["error" => "bad request"]); exit; }\n' +
      '$ch = curl_init("https://api-s.anixsekai.com" . $data["path"]);\n' +
      'curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n' +
      'curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $data["method"] ?? "GET");\n' +
      'curl_setopt($ch, CURLOPT_HTTPHEADER, ["User-Agent: AnixartApp/11.0 BETA", "Content-Type: application/json"]);\n' +
      'if (isset($data["body"])) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data["body"]));\n' +
      'echo curl_exec($ch);\n' +
      'curl_close($ch);\n' +
      '?&gt;</code></pre>' +
      '</details>' +
      '</div>';

    return {
      html: html,
      after: function () {
        var save = document.getElementById('stSave');
        var msg = document.getElementById('stMsg');
        var radios = document.getElementsByName('proxyType');
        var customInput = document.getElementById('stProxyCustom');

        for (var i = 0; i < radios.length; i++) {
          radios[i].addEventListener('change', function() {
            if (this.value === 'custom') {
              customInput.disabled = false;
              customInput.style.opacity = '1';
            } else {
              customInput.disabled = true;
              customInput.style.opacity = '0.5';
            }
          });
        }
        if (!isCustom && customInput) {
          customInput.disabled = true;
          customInput.style.opacity = '0.5';
        }

        if (save) save.addEventListener('click', function () {
          var selectedType = 'layero';
          for (var i = 0; i < radios.length; i++) {
            if (radios[i].checked) selectedType = radios[i].value;
          }

          var newUrl = '';
          if (selectedType === 'layero') newUrl = defaultLayero;
          else if (selectedType === 'workers') newUrl = defaultWorkers;
          else newUrl = customInput.value.trim();

          if (selectedType === 'custom' && !newUrl) {
            msg.innerHTML = notice('Укажите URL вашего прокси.', 'err');
            return;
          }

          C.setProxy(newUrl);
          msg.innerHTML = notice('Настройки сохранены. Применяем...', 'ok');
          setTimeout(function() { location.reload(); }, 1000);
        });
      }
    };
  }

  /* --------------------------- роутер ----------------------------- */
  var ROUTES = {
    home: viewHome, genres: viewGenres, filter: viewFilter, search: viewSearch,
    calendar: viewCalendar, random: viewRandom, release: viewRelease,
    player: viewPlayer, settings: viewSettings, mylists: viewMylists, mylist: viewMylists
  };

  async function render() {
    app = app || document.getElementById('app');
    if (!app) return;
    var q = C.params();
    var p = q.p || 'home';
    var out;
    try {
      var fn = ROUTES[p];
      out = fn ? await fn(q) : { html: empty('Страница не найдена.') };
    } catch (e) {
      out = { html: errBox(e) };
    }
    app.innerHTML = out.html;
    if (out.after) { try { out.after(); } catch (e) {} }
    document.title = 'AnixWeb — Anixart';
  }

  async function boot() {
    if (C.detectProxy) { try { await C.detectProxy(); } catch (e) {} }
    renderNav();
    wireBurger();
    C.refreshStatic();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
