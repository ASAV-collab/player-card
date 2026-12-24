(function () {
  'use strict';
  // Sports Live: live scores, play-by-play and highlight clips from ESPN's public feed.
  // Your picks (league, favorite teams, sound) are saved only on this device.
  var KEY = 'sports_live_v1';
  var APP_VERSION = 23;
  var API = 'https://site.api.espn.com/apis/site/v2/sports/';

  var LEAGUES = [
    { k: 'all', name: 'Live', ico: '🔴', all: true },
    { k: 'nba', name: 'NBA', ico: '🏀', path: 'basketball/nba', per: 'Q', reg: 4 },
    { k: 'nfl', name: 'NFL', ico: '🏈', path: 'football/nfl', per: 'Q', reg: 4, football: true },
    { k: 'nhl', name: 'NHL', ico: '🏒', path: 'hockey/nhl', per: 'P', reg: 3 },
    { k: 'mlb', name: 'MLB', ico: '⚾', path: 'baseball/mlb', per: '', reg: 9 },
    { k: 'cfb', name: 'College Football', ico: '🏈', path: 'football/college-football', per: 'Q', reg: 4, football: true },
    { k: 'cbb', name: 'College Basketball', ico: '🏀', path: 'basketball/mens-college-basketball', per: 'H', reg: 2 },
    { k: 'wnba', name: 'WNBA', ico: '🏀', path: 'basketball/wnba', per: 'Q', reg: 4 },
    { k: 'atp', name: 'Tennis (Men)', ico: '🎾', path: 'tennis/atp', tennis: true },
    { k: 'wta', name: 'Tennis (Women)', ico: '🎾', path: 'tennis/wta', tennis: true },
    { k: 'epl', name: 'Premier League', ico: '⚽', path: 'soccer/eng.1', per: '', reg: 2, soccer: true },
    { k: 'ucl', name: 'Champions League', ico: '⚽', path: 'soccer/uefa.champions', per: '', reg: 2, soccer: true },
    { k: 'mls', name: 'MLS', ico: '⚽', path: 'soccer/usa.1', per: '', reg: 2, soccer: true }
  ];
  // ---------- saved settings ----------
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
      return {
        league: 'all', // the app always opens on Live
        favs: Array.isArray(d.favs) ? d.favs.filter(function (x) { return typeof x === 'string'; }) : [],
        sound: d.sound !== false,
        logos: d.logos && typeof d.logos === 'object' ? d.logos : {},
        book: typeof d.book === 'string' ? d.book : '',
        pages: d.pages && typeof d.pages === 'object' ? d.pages : {}
      };
    } catch (e) { return { league: 'all', favs: [], sound: true, logos: {}, book: '', pages: {} }; }
  }
  var prefs = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} }

  var $ = function (id) { return document.getElementById(id); };
  function lg() { return LEAGUES.filter(function (l) { return l.k === prefs.league; })[0]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeUrl(u) { return typeof u === 'string' && /^https:\/\//i.test(u) ? u : ''; }
  function img(u, cls) { u = safeUrl(u); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy"' + (cls ? ' class="' + cls + '"' : '') + '>' : '<span class="logo-ph"></span>'; }
  function isFav(teamId, lk) { return prefs.favs.indexOf((lk || prefs.league) + ':' + teamId) >= 0; }
  function leagueOf(k) { return LEAGUES.filter(function (l) { return l.k === k; })[0]; }

  // ---------- sounds (Web Audio, no files) ----------
  var actx = null;
  function ctx() {
    if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
    if (actx && actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, start, dur, vol, type) {
    var a = ctx(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + start;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function click() { if (prefs.sound) tone(1400, 0, 0.05, 0.08, 'triangle'); }
  function chime() { if (prefs.sound) { tone(880, 0, 0.25, 0.12); tone(1320, 0.12, 0.35, 0.1); } }
  document.addEventListener('click', function (e) { if (e.target.closest('button,a')) click(); }, true);

  function syncSound() {
    $('btnSound').textContent = prefs.sound ? '🔊 Sound' : '🔇 Sound off';
    $('btnSound').classList.toggle('off', !prefs.sound);
    $('btnSound').setAttribute('aria-pressed', prefs.sound ? 'true' : 'false');
  }
  $('btnSound').addEventListener('click', function () { prefs.sound = !prefs.sound; save(); syncSound(); if (prefs.sound) click(); });

  // ---------- fetching ----------
  function getJSON(url) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 12000);
    return fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }, function (err) { clearTimeout(timer); throw err; });
  }

  // ---------- dates ----------
  var dayOffset = 0;
  function dayDate() { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + dayOffset); return d; }
  function ymd(d) { return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); }
  function dayText() {
    if (dayOffset === 0) return 'Today';
    if (dayOffset === -1) return 'Yesterday';
    if (dayOffset === 1) return 'Tomorrow';
    return dayDate().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function clock(d) { return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }

  // ---------- league picker ----------
  function renderLeagues() {
    $('leagues').innerHTML = LEAGUES.map(function (l) {
      return '<button type="button" class="chip' + (l.k === prefs.league ? ' sel' : '') + '" data-k="' + l.k + '"><span class="ico">' + l.ico + '</span>' + esc(l.name) + '</button>';
    }).join('');
    $('leagueName').textContent = lg().name;
    setEmblem();
    var sel = $('leagues').querySelector('.sel');
    if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  // The badge at the top shows the league's own logo from ESPN, or the sport's ball until it loads.
  function setEmblem() {
    var l = lg(), u = safeUrl(prefs.logos[l.k]);
    $('emblem').innerHTML = u ? '<img src="' + esc(u) + '" alt="">' : '<span>' + l.ico + '</span>';
    var im = $('emblem').querySelector('img');
    if (im) im.addEventListener('error', function () { $('emblem').innerHTML = '<span>' + l.ico + '</span>'; });
  }
  function rememberLogo(l, d) {
    var lgs = (d && d.leagues && d.leagues[0] && d.leagues[0].logos) || [];
    var dark = lgs.filter(function (x) { return (x.rel || []).indexOf('dark') >= 0; })[0];
    var u = safeUrl((dark || lgs[0] || {}).href);
    if (u && /ESPN-icon/i.test(u)) u = ''; // ESPN's generic icon isn't the league's logo; use the sport's ball
    if (u !== (prefs.logos[l.k] || '')) { if (u) prefs.logos[l.k] = u; else delete prefs.logos[l.k]; save(); if (l === lg()) setEmblem(); }
  }
  $('leagues').addEventListener('click', function (e) {
    var b = e.target.closest('[data-k]'); if (!b || b.dataset.k === prefs.league) return;
    prefs.league = b.dataset.k; save(); renderLeagues();
    events = []; $('games').innerHTML = '<div class="msg">Loading ' + esc(lg().name) + (lg().tennis ? ' matches' : ' games') + '…</div>';
    loadBoard();
  });
  $('dayPrev').addEventListener('click', function () { dayOffset--; loadBoard(true); });
  $('dayNext').addEventListener('click', function () { dayOffset++; loadBoard(true); });
  $('dayLabel').addEventListener('click', function () { if (dayOffset !== 0) { dayOffset = 0; loadBoard(true); } });

  // ---------- scoreboard ----------
  var events = [], boardBusy = false, lastBoard = null;
  function comp(e) { return (e.competitions && e.competitions[0]) || {}; }
  function side(c, ha) { return (c.competitors || []).filter(function (x) { return x.homeAway === ha; })[0] || (c.competitors || [])[ha === 'home' ? 0 : 1] || {}; }
  function teamName(t) { t = t || {}; return t.shortDisplayName || t.name || t.abbreviation || t.displayName || 'TBD'; }
  function stateOf(e) { return (((comp(e).status || e.status || {}).type) || {}).state || 'pre'; }
  function statusText(e) {
    var st = (comp(e).status || e.status || {}).type || {};
    if (st.state === 'pre') {
      var d = new Date(e.date);
      if (isNaN(d)) return st.shortDetail || 'Scheduled';
      // Same day as the one you're looking at: just the time. Otherwise add the day so late games aren't confusing.
      return sameDay(e.date) ? clock(d) : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + clock(d);
    }
    return st.shortDetail || st.detail || '';
  }
  function broadcasts(c) {
    var out = [];
    (c.broadcasts || []).forEach(function (b) { (b.names || []).forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); }); });
    (c.geoBroadcasts || []).forEach(function (b) { var n = b.media && b.media.shortName; if (n && out.indexOf(n) < 0) out.push(n); });
    return out;
  }
  function highlightsOf(e) {
    var c = comp(e), list = [];
    (c.highlights || []).forEach(function (v) { list.push(v); });
    (c.headlines || []).forEach(function (h) { (h.video || []).forEach(function (v) { if (!list.some(function (x) { return x.id === v.id; })) list.push(v); }); });
    return list;
  }

  function loadBoard(showLoading) {
    $('dayLabel').textContent = dayText();
    if (showLoading) $('games').innerHTML = '<div class="msg">Loading ' + (lg().tennis ? 'matches' : 'games') + '…</div>';
    var league = lg(), off = dayOffset;
    boardBusy = true;
    var req = league.all ? loadAll(off) : getJSON(API + league.path + '/scoreboard?dates=' + ymd(dayDate()));
    return req.then(function (d) {
      if (league !== lg() || off !== dayOffset) return;
      if (league.all) {
        events = d; tennisNote = '';
        if (off !== 0) return;
        // Today's Live tab also looks ahead, so Coming up always has the next games even late at night.
        return loadAhead().then(function (ahead) {
          if (league !== lg() || off !== dayOffset) return;
          var seen = {};
          events.forEach(function (e) { seen[e._lk + ':' + e.id] = 1; });
          ahead.forEach(function (e) { if (!seen[e._lk + ':' + e.id]) { seen[e._lk + ':' + e.id] = 1; events.push(e); } });
        });
      }
      rememberLogo(league, d);
      if (!league.tennis) { events = (d && d.events) || []; tennisNote = ''; return; }
      var m = tennisMatches(d, true);
      if (m.length || off !== 0) { events = m; tennisNote = ''; return; }
      // Nothing on today: show the most recent matches ESPN has, so the page isn't empty between tournaments.
      return getJSON(API + league.path + '/scoreboard').then(function (d2) {
        if (league !== lg() || off !== dayOffset) return;
        events = tennisMatches(d2, false).sort(function (a, b) { return new Date(b.date) - new Date(a.date); }).slice(0, 40);
        tennisNote = events.length ? 'No matches today. Here are the latest results.' : '';
      });
    }).then(function () {
      if (league !== lg() || off !== dayOffset) return;
      lastBoard = new Date();
      renderBoard();
      refreshLiveProbs();
    }).catch(function () {
      if (league !== lg() || off !== dayOffset) return;
      if (!events.length) $('games').innerHTML = '<div class="msg">I couldn\'t load the scores just now. Check your internet and try again.<br><button class="btn gold-btn" type="button" id="retry">Try again</button></div>';
      var r = $('retry'); if (r) r.addEventListener('click', function () { loadBoard(true); });
      $('updated').textContent = 'Couldn\'t refresh · will try again';
    }).then(function () { boardBusy = false; schedule(); });
  }

  // ---------- Live: games on the next days ----------
  var aheadCache = null, aheadAt = 0, aheadDay = '';
  function dayAt(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; }
  function loadAhead() {
    var today = ymd(dayAt(0));
    if (aheadCache && aheadDay === today && Date.now() - aheadAt < 10 * 60 * 1000) return Promise.resolve(aheadCache);
    var found = [], n = 1;
    function step() {
      var day = ymd(dayAt(n));
      return Promise.all(LEAGUES.filter(function (l) { return !l.all; }).map(function (l) {
        return getJSON(API + l.path + '/scoreboard?dates=' + day).then(function (d) {
          var list = l.tennis ? tennisMatches(d, false).filter(function (e) { var t = new Date(e.date); return !isNaN(t) && ymd(t) === day; }) : ((d && d.events) || []);
          list = list.filter(function (e) { return stateOf(e) === 'pre'; });
          list.forEach(function (e) { e._lk = l.k; });
          return list;
        }, function () { return []; });
      })).then(function (lists) {
        found = found.concat.apply(found, lists);
        // Look up to a week ahead, stopping once there's a good handful of games to show.
        if (found.length < 10 && n < 7) { n++; return step(); }
        aheadCache = found; aheadAt = Date.now(); aheadDay = today;
        return found;
      });
    }
    return step();
  }

  // ---------- Live: every league at once ----------
  function loadAll(off) {
    var day = ymd(dayDate());
    return Promise.all(LEAGUES.filter(function (l) { return !l.all; }).map(function (l) {
      return getJSON(API + l.path + '/scoreboard?dates=' + day).then(function (d) {
        rememberLogo(l, d);
        var list = l.tennis ? tennisMatches(d, true) : ((d && d.events) || []);
        list.forEach(function (e) { e._lk = l.k; });
        return list;
      }, function () { return []; }); // one league failing doesn't blank the rest
    })).then(function (lists) {
      var all = [].concat.apply([], lists);
      if (!all.length && lists.every(function (x) { return !x.length; })) {
        // Every request may have failed; let the caller show "couldn't load" if we have nothing at all.
      }
      return all;
    });
  }
  function renderAll() {
    // Live tab shows only games being played and games still to come. Finished games stay in each league's own tab.
    var live = [], soon = [];
    events.forEach(function (e) { var st = stateOf(e); if (st === 'in') live.push(e); else if (st === 'pre') soon.push(e); });
    var byTime = function (a, b) { return new Date(a.date) - new Date(b.date); };
    live.sort(function (a, b) { return favRank(a) - favRank(b) || byTime(a, b); });
    soon.sort(byTime);
    var card = function (e) { return e._lk && leagueOf(e._lk).tennis ? tennisCard(e, true) : gameCard(e, e._lk, true); };
    var html = '';
    html += '<div class="tour-h">Live now' + (live.length ? ' · ' + live.length : '') + '</div>';
    html += live.length ? live.map(card).join('') : '<div class="tour-note">' + (dayOffset === 0 ? 'Nothing is live right now.' : 'Live games show here on game day.') + '</div>';
    if (soon.length) {
      html += '<div class="tour-h">Coming up</div>';
      var lastDay = ymd(dayDate()), shownLater = 0, more = 0;
      soon.forEach(function (e) {
        var t = new Date(e.date), dk = isNaN(t) ? lastDay : ymd(t);
        if (dk !== ymd(dayDate())) { if (shownLater >= 40) { more++; return; } shownLater++; }
        if (dk !== lastDay) { lastDay = dk; html += '<div class="day-h">' + esc(dayHeading(t)) + '</div>'; }
        html += card(e);
      });
      if (more) html += '<div class="tour-note">' + more + ' more later games are in each league\'s tab.</div>';
    } else if (dayOffset === 0) html += '<div class="tour-note">No upcoming games found right now. Each league\'s tab has its full schedule.</div>';
    $('games').innerHTML = html;
  }
  function dayHeading(t) {
    var a = new Date(t); a.setHours(0, 0, 0, 0);
    var b = new Date(); b.setHours(0, 0, 0, 0);
    var diff = Math.round((a - b) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return t.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  }
  function favRank(e) { return (comp(e).competitors || []).some(function (x) { return x.team && isFav(x.team.id, e._lk); }) ? 0 : 1; }

  // ---------- tennis ----------
  var tennisNote = '';
  function sameDay(iso) {
    var d = new Date(iso), t = dayDate();
    return !isNaN(d) && d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate();
  }
  function tennisMatches(d, onlyDay) {
    var out = [];
    ((d && d.events) || []).forEach(function (ev) {
      (ev.groupings || []).forEach(function (gr) {
        (gr.competitions || []).forEach(function (c) {
          if (onlyDay && !sameDay(c.date || c.startDate)) return;
          out.push({ id: c.id, date: c.date || c.startDate, competitions: [c], tour: ev.name || ev.shortName || '', group: (gr.grouping && gr.grouping.displayName) || '' });
        });
      });
    });
    return out;
  }
  function playerName(x) {
    var a = x.athlete;
    if (a) return a.displayName || a.fullName || a.shortName || 'TBD';
    var r = x.roster && (x.roster.athletes || x.roster);
    if (Array.isArray(r) && r.length) return r.map(function (p) { return (p.athlete || p).shortName || (p.athlete || p).displayName; }).filter(Boolean).join(' / ');
    if (Array.isArray(x.athletes)) return x.athletes.map(function (p) { return p.shortName || p.displayName; }).join(' / ');
    return (x.team && (x.team.displayName || x.team.name)) || 'TBD';
  }
  function playerFlag(x) {
    var a = x.athlete || (Array.isArray(x.athletes) && x.athletes[0]) || (x.roster && Array.isArray(x.roster.athletes) && x.roster.athletes[0] && (x.roster.athletes[0].athlete || x.roster.athletes[0]));
    return a && a.flag && a.flag.href;
  }
  function tennisRow(x, s) {
    var rank = x.curatedRank && x.curatedRank.current && x.curatedRank.current < 99 ? x.curatedRank.current : (x.seed || '');
    var sets = (x.linescores || []).map(function (ls) {
      var v = ls.value != null ? Math.round(ls.value) : (ls.displayValue || '');
      return '<span class="set' + (ls.winner ? ' w' : '') + '">' + esc(v) + (ls.tiebreak != null ? '<sup>' + esc(ls.tiebreak) + '</sup>' : '') + '</span>';
    }).join('');
    var cls = s === 'post' ? (x.winner ? ' win' : ' lose') : '';
    return '<div class="t-row' + cls + '">' + img(playerFlag(x)) +
      '<span class="t-name">' + (rank ? '<small>' + esc(rank) + '</small>' : '') + esc(playerName(x)) + '</span>' +
      '<span class="sets">' + sets + '</span></div>';
  }
  function renderTennis() {
    var list = events.slice().sort(function (a, b) {
      var ra = stateOf(a) === 'in' ? 0 : stateOf(a) === 'pre' ? 1 : 2, rb = stateOf(b) === 'in' ? 0 : stateOf(b) === 'pre' ? 1 : 2;
      return ra - rb || (ra === 1 ? new Date(a.date) - new Date(b.date) : new Date(b.date) - new Date(a.date));
    });
    // Keep each tournament and draw (singles, doubles) together, in the order they first appear.
    var heads = [], byHead = {};
    list.forEach(function (e) {
      var h = [e.tour, e.group].filter(Boolean).join(' · ');
      if (!byHead[h]) { byHead[h] = []; heads.push(h); }
      byHead[h].push(e);
    });
    var html = tennisNote ? '<div class="tour-note">' + esc(tennisNote) + '</div>' : '';
    heads.forEach(function (head) {
      html += '<div class="tour-h">' + esc(head) + '</div>';
      byHead[head].forEach(function (e) { html += tennisCard(e); });
    });
    $('games').innerHTML = html;
  }
  function tennisCard(e, withLeague) {
      var c = comp(e), s = stateOf(e), html = '';
      var comps = c.competitors || [];
      var a = comps.filter(function (x) { return x.order === 1; })[0] || comps[0] || {};
      var b = comps.filter(function (x) { return x.order === 2; })[0] || comps[1] || {};
      var st = (c.status && c.status.type) || {};
      var when = s === 'pre' ? statusText(e) : (st.shortDetail || st.detail || '');
      if (tennisNote && s === 'post') { var dd = new Date(e.date); if (!isNaN(dd)) when += ' · ' + dd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
      var round = c.round && c.round.displayName;
      if (round && st.shortDetail && round.toLowerCase() === String(st.shortDetail).toLowerCase()) round = 'Championship';
      var where = c.venue && c.venue.court;
      html += '<div class="game tennis' + (s === 'in' ? ' live' : '') + '">' +
        '<div class="g-status">' + (s === 'in' ? '<span class="live-dot"></span>' : '') + (withLeague ? '<span class="g-lg">' + esc(leagueOf(e._lk).name) + '</span>' : '') + esc([when, round].filter(Boolean).join(' · ')) + '</div>' +
        (withLeague && e.tour ? '<div class="g-foot" style="margin:0 0 4px">' + esc(e.tour) + '</div>' : '') +
        tennisRow(a, s) + tennisRow(b, s) +
        (where && s !== 'post' ? '<div class="g-foot">' + esc(where) + '</div>' : '') + '</div>';
      return html;
  }

  function rankOf(e) {
    var c = comp(e), s = stateOf(e);
    var fav = (c.competitors || []).some(function (x) { return x.team && isFav(x.team.id); });
    return (fav ? 0 : 10) + (s === 'in' ? 0 : s === 'pre' ? 1 : 2);
  }

  function renderBoard() {
    var live = events.filter(function (e) { return stateOf(e) === 'in'; }).length;
    $('updated').textContent = (live ? live + ' live · ' : '') + 'Updated ' + clock(lastBoard || new Date());
    if (lg().all) { renderAll(); return; }
    if (!events.length) {
      $('games').innerHTML = '<div class="msg">No ' + esc(lg().name) + (lg().tennis ? ' matches ' : ' games ') + (dayOffset === 0 ? 'today' : dayOffset === -1 ? 'yesterday' : dayOffset === 1 ? 'tomorrow' : 'on ' + esc(dayText())) + '.<br>Use the arrows to look at other days.</div>';
      return;
    }
    if (lg().tennis) { renderTennis(); return; }
    var list = events.slice().sort(function (a, b) { return rankOf(a) - rankOf(b) || new Date(a.date) - new Date(b.date); });
    $('games').innerHTML = list.map(function (e) { return gameCard(e, prefs.league, false); }).join('');
  }
  function gameCard(e, lk, withLeague) {
      var c = comp(e), s = stateOf(e), away = side(c, 'away'), home = side(c, 'home');
      var fav = [away, home].some(function (x) { return x.team && isFav(x.team.id, lk); });
      var hasVid = highlightsOf(e).length > 0, pk = s !== 'post' ? pickOf(e, lk) : null;
      var foot = '';
      if (c.situation && c.situation.lastPlay && c.situation.lastPlay.text && s === 'in') foot = 'Last play: ' + c.situation.lastPlay.text;
      else if (s === 'in' && c.situation && c.situation.downDistanceText) foot = c.situation.downDistanceText;
      else if (s === 'pre') { var tv = broadcasts(c); foot = (tv.length ? 'On ' + tv.join(', ') : '') + (c.venue && c.venue.fullName ? (tv.length ? ' · ' : '') + c.venue.fullName : ''); }
      else if (s === 'post' && c.headlines && c.headlines[0]) foot = c.headlines[0].shortLinkText || '';
      if (pk && pk.draw && s !== 'post') foot = 'Draw ' + mlText(pk.draw.ml) + (pk.draw.pct != null ? ' · ' + pk.draw.pct + '%' : '') + (foot ? ' · ' + foot : '');
      var L = leagueOf(lk);
      return '<button type="button" class="game' + (s === 'in' ? ' live' : '') + (fav ? ' fav' : '') + '" data-id="' + esc(e.id) + '" data-lk="' + esc(lk) + '">' +
        '<div class="g-status">' + (s === 'in' ? '<span class="live-dot"></span>' : '') + (withLeague && L ? '<span class="g-lg">' + L.ico + ' ' + esc(L.name) + '</span>' : '') + esc(statusText(e)) +
        (hasVid ? '<span class="g-vid">▶ Clips</span>' : '') + '</div>' +
        teamRow(away, s, lk, pk) + whyRow(e, lk, pk, 'away') + teamRow(home, s, lk, pk) + whyRow(e, lk, pk, 'home') +
        (foot ? '<div class="g-foot">' + esc(foot) + '</div>' : '') +
        '</button>';
  }
  // ---------- likely winner (information only, from ESPN's odds feed) ----------
  function mlNum(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return v;
    var t = String(v).trim().toUpperCase();
    if (t === 'EVEN' || t === 'EV') return 100;
    var n = parseFloat(t.replace('+', ''));
    return isNaN(n) ? null : n;
  }
  function mlProb(m) { return m == null ? null : (m < 0 ? -m / (-m + 100) : 100 / (m + 100)); }
  function mlText(m) { return m == null ? '' : (m > 0 ? '+' + m : String(m)); }
  function sideMl(o, k) {
    var ml = o.moneyline && o.moneyline[k];
    var v = ml && ((ml.close && ml.close.odds) || (ml.current && ml.current.odds) || (ml.open && ml.open.odds));
    if (v == null) { var t = o[k + 'TeamOdds']; v = t && (t.moneyLine != null ? t.moneyLine : (t.current && t.current.moneyLine && t.current.moneyLine.american)); }
    return mlNum(v);
  }
  // Live win chance: football has it on the scoreboard; basketball needs the game summary (fetched in the background).
  var probCache = {};
  function scoreOf(x) { var v = x && x.score; v = typeof v === 'object' && v ? v.displayValue : v; var n = parseFloat(v); return isNaN(n) ? null : n; }
  function liveProb(e, lk) {
    var c = comp(e), sp = c.situation && c.situation.lastPlay && c.situation.lastPlay.probability;
    if (sp && sp.homeWinPercentage != null) return { home: sp.homeWinPercentage, away: sp.awayWinPercentage != null ? sp.awayWinPercentage : 1 - sp.homeWinPercentage - (sp.tiePercentage || 0) };
    var pc = probCache[(lk || '') + ':' + e.id];
    return pc && pc.p ? pc.p : null;
  }
  function refreshLiveProbs() {
    var now = Date.now(), want = events.filter(function (e) {
      var lk = e._lk || prefs.league, L = leagueOf(lk);
      if (!L || L.tennis || L.football || stateOf(e) !== 'in' || !/basketball/.test(L.path)) return false;
      var pc = probCache[lk + ':' + e.id];
      return !pc || now - pc.at > 40000;
    }).slice(0, 12);
    if (!want.length) return;
    Promise.all(want.map(function (e) {
      var lk = e._lk || prefs.league, L = leagueOf(lk);
      probCache[lk + ':' + e.id] = { at: now, p: (probCache[lk + ':' + e.id] || {}).p };
      return getJSON(API + L.path + '/summary?event=' + e.id).then(function (d) {
        var wp = d && d.winprobability, last = wp && wp[wp.length - 1];
        if (last && last.homeWinPercentage != null) probCache[lk + ':' + e.id].p = { home: last.homeWinPercentage, away: 1 - last.homeWinPercentage - (last.tiePercentage || 0) };
      }, function () {});
    })).then(function () { if (!game) renderBoard(); });
  }
  function pickOf(e, lk) {
    var c = comp(e), o = c.odds && c.odds[0], s = stateOf(e);
    if (s === 'in') {
      var lp = liveProb(e, e._lk || lk);
      if (lp) {
        var fv = lp.home >= lp.away ? 'home' : 'away';
        return { fav: fv, live: true, home: { ml: null, pct: Math.round(lp.home * 100) }, away: { ml: null, pct: Math.round(lp.away * 100) }, draw: null, src: 'live' };
      }
      var hs = scoreOf(side(c, 'home')), as = scoreOf(side(c, 'away'));
      if (hs != null && as != null && hs !== as) return { fav: hs > as ? 'home' : 'away', live: true, home: { ml: null, pct: null }, away: { ml: null, pct: null }, draw: null, src: 'score' };
    }
    if (!o) return null;
    var h = sideMl(o, 'home'), a = sideMl(o, 'away');
    var d = mlNum((o.drawOdds && o.drawOdds.moneyLine) != null ? o.drawOdds.moneyLine : (o.moneyline && o.moneyline.draw && o.moneyline.draw.close && o.moneyline.draw.close.odds));
    var fav = null;
    if (o.homeTeamOdds && o.homeTeamOdds.favorite) fav = 'home';
    else if (o.awayTeamOdds && o.awayTeamOdds.favorite) fav = 'away';
    else if (h != null && a != null && h !== a) fav = h < a ? 'home' : 'away';
    if (!fav) return null;
    var ph = mlProb(h), pa = mlProb(a), pd = mlProb(d), tot = (ph || 0) + (pa || 0) + (pd || 0);
    var pct = function (p) { return p != null && ph != null && pa != null && tot ? Math.round(p / tot * 100) : null; };
    return { fav: fav, home: { ml: h, pct: pct(ph) }, away: { ml: a, pct: pct(pa) }, draw: d != null ? { ml: d, pct: pct(pd) } : null, by: o.provider && (o.provider.displayName || o.provider.name), src: 'odds' };
  }
  // Short reasons from what the feed actually shows: score and time, live win chance, odds, records.
  function recOf(x, type) {
    var r = (x.records || []).filter(function (y) { return type === 'total' ? (y.type === 'total' || y.name === 'overall') : (y.type === type || y.type === type + 'record' || (type === 'road' && (y.type === 'awayrecord' || y.name === 'Road'))); })[0];
    return r ? r.summary : '';
  }
  function winPct(rec, soccer) {
    var n = String(rec || '').split('-').map(Number);
    if (n.length < 2 || n.some(isNaN)) return null;
    var w = n[0], g = n.reduce(function (a, b) { return a + b; }, 0);
    if (soccer && n.length === 3) return g ? (n[0] * 3 + n[1]) / (g * 3) : null; // soccer is W-D-L
    return g ? w / g : null;
  }
  function whyOf(e, lk, pk, k) {
    var c = comp(e), s = stateOf(e), me = side(c, k), them = side(c, k === 'home' ? 'away' : 'home'), up = pk.fav === k, bits = [];
    var L = leagueOf(e._lk || lk) || {}, soccer = !!L.soccer;
    if (s === 'in') {
      var ms = scoreOf(me), ts = scoreOf(them), when = ((c.status || e.status || {}).type || {}).shortDetail || '';
      if (ms != null && ts != null) bits.push(ms === ts ? 'Tied ' + ms + '-' + ts : (ms > ts ? 'Leads ' : 'Trails ') + ms + '-' + ts);
      if (when) bits.push(when);
      if (pk.src === 'live' && pk[k].pct != null) bits.push('live win chance ' + pk[k].pct + '%');
      return bits.join(' · ');
    }
    bits.push(up ? 'Favored by the odds' : 'Underdog by the odds');
    var mr = recOf(me, 'total'), tr = recOf(them, 'total'), mp = winPct(mr, soccer), tp = winPct(tr, soccer);
    if (mr) bits.push(!soccer && mp != null && tp != null && mp !== tp ? (mp > tp ? 'better record ' : 'worse record ') + mr : 'record ' + mr);
    var hr = recOf(me, k === 'home' ? 'home' : 'road');
    if (hr) bits.push((k === 'home' ? 'home ' : 'away ') + hr);
    else bits.push(k === 'home' ? 'at home' : 'on the road');
    return bits.join(' · ');
  }
  function pickBadge(pk, k) {
    if (!pk) return '';
    var up = pk.fav === k, x = pk[k], bits = [];
    if (x.ml != null) bits.push(mlText(x.ml));
    if (x.pct != null) bits.push(x.pct + '%');
    return '<span class="g-pick ' + (up ? 'up' : 'down') + '" title="' + (up ? 'Favored to win' : 'Underdog') + '">' + (up ? '👍' : '👎') + (bits.length ? ' ' + esc(bits.join(' · ')) : '') + '</span>';
  }
  function whyRow(e, lk, pk, k) {
    if (!pk) return '';
    var w = whyOf(e, lk, pk, k);
    return w ? '<div class="g-why ' + (pk.fav === k ? 'up' : 'down') + '">' + esc(w) + '</div>' : '';
  }
  function teamRow(x, s, lk, pk) {
    var t = x.team || {}, rec = (x.records && x.records[0] && x.records[0].summary) || '';
    var lose = s === 'post' && x.winner === false;
    return '<div class="g-team' + (lose ? ' lose' : '') + '">' + img(t.logo || (t.logos && t.logos[0] && t.logos[0].href)) +
      '<span class="g-name">' + (isFav(t.id, lk) ? '★ ' : '') + esc(teamName(t)) + (rec ? '<small>' + esc(rec) + '</small>' : '') + '</span>' +
      (s !== 'post' && pk ? pickBadge(pk, x.homeAway === 'home' ? 'home' : 'away') : '') +
      '<span class="g-sc">' + (s === 'pre' ? '' : esc(x.score == null ? '' : (typeof x.score === 'object' ? x.score.displayValue : x.score))) + '</span></div>';
  }
  $('games').addEventListener('click', function (e) {
    var b = e.target.closest('.game'); if (!b || b.classList.contains('tennis')) return;
    var ev = events.filter(function (x) { return String(x.id) === b.dataset.id && (!x._lk || x._lk === b.dataset.lk); })[0];
    if (ev) openGame(ev, leagueOf(b.dataset.lk) || lg());
  });

  // ---------- one game ----------
  var game = null; // { ev, league, sum, seen:{}, score:'', tab, filter }
  function openGame(ev, league) {
    game = { ev: ev, league: league || lg(), sum: null, seen: null, score: '', tab: 'plays', filter: 'all', shown: 200 };
    $('listView').hidden = true; $('gameView').hidden = false;
    setTab('plays');
    $('fAll').classList.add('sel'); $('fScore').classList.remove('sel');
    closeBook();
    renderHeader(); $('plays').innerHTML = '<div class="msg">Loading play-by-play…</div>';
    $('videos').innerHTML = ''; $('stats').innerHTML = '';
    var link = ((ev.links || []).filter(function (l) { return (l.rel || []).indexOf('summary') >= 0; })[0] || {}).href;
    $('espnLink').hidden = !safeUrl(link); if (safeUrl(link)) $('espnLink').href = link;
    window.scrollTo(0, 0);
    try { history.pushState({ game: ev.id }, ''); } catch (e) {}
    loadGame();
  }
  function closeGame() {
    game = null; $('gameView').hidden = true; $('listView').hidden = false;
    var v = $('videos').querySelectorAll('video'); for (var i = 0; i < v.length; i++) v[i].pause();
    renderBoard(); schedule();
  }
  $('btnBack').addEventListener('click', function () { if (history.state && history.state.game) history.back(); else closeGame(); });
  window.addEventListener('popstate', function () { if (game) closeGame(); });

  function loadGame() {
    var g = game; if (!g) return;
    return getJSON(API + g.league.path + '/summary?event=' + encodeURIComponent(g.ev.id)).then(function (d) {
      if (g !== game) return;
      g.sum = d || {};
      var hc = hcomp();
      if (hc && hc.status) { comp(g.ev).status = hc.status; }
      if (hc && hc.competitors) {
        hc.competitors.forEach(function (hx) {
          var bx = (comp(g.ev).competitors || []).filter(function (x) { return x.homeAway === hx.homeAway; })[0];
          if (bx && hx.score != null) bx.score = hx.score;
        });
      }
      var sc = scoreKey();
      if (g.score && sc !== g.score) chime();
      g.score = sc;
      renderHeader(); renderPlays(); renderVideos(); renderStats();
      if (!$('bookPanel').hidden && $('bookForm').hidden) renderBook();
    }).catch(function () {
      if (g !== game) return;
      if (!g.sum) $('plays').innerHTML = '<div class="msg">I couldn\'t load this game just now. It\'ll try again in a few seconds.</div>';
    }).then(function () { schedule(); });
  }
  function hcomp() { var h = game && game.sum && game.sum.header; return h && h.competitions && h.competitions[0]; }
  function gcomp() { return hcomp() || comp(game.ev); }
  function scoreKey() { var c = gcomp(); return (c.competitors || []).map(function (x) { return x.homeAway + (typeof x.score === 'object' ? (x.score || {}).displayValue : x.score); }).join('|'); }
  function teamById(id) {
    var c = gcomp(), t = null;
    (c.competitors || []).forEach(function (x) { if (x.team && String(x.team.id) === String(id)) t = x.team; });
    if (!t) (comp(game.ev).competitors || []).forEach(function (x) { if (x.team && String(x.team.id) === String(id)) t = x.team; });
    return t;
  }
  function logoOf(t) { return t ? (t.logo || (t.logos && t.logos[0] && t.logos[0].href)) : ''; }

  function headPick(g, s, bAway, bHome) {
    if (s === 'post') return '';
    var lk = g.league.k, sum = g.sum || {};
    var wp = sum.winprobability, last = wp && wp.length ? wp[wp.length - 1] : null;
    if (s === 'in' && last && last.homeWinPercentage != null) probCache[lk + ':' + g.ev.id] = { at: Date.now(), p: { home: last.homeWinPercentage, away: 1 - last.homeWinPercentage - (last.tiePercentage || 0) } };
    var pk = pickOf(g.ev, lk), out = [];
    var ab = function (bx) { var t = bx.team || {}; return esc(t.abbreviation || teamName(t)); };
    var line = function (k, bx) {
      var x = pk[k], up = pk.fav === k, why = whyOf(g.ev, lk, pk, k), extra = extraWhy(sum, bx, k);
      if (extra) why = why ? why + ' · ' + extra : extra;
      return '<div class="sb-pl ' + (up ? 'up' : 'down') + '"><b>' + (up ? '👍 ' : '👎 ') + ab(bx) + (x.ml != null ? ' ' + esc(mlText(x.ml)) : '') + (x.pct != null ? ' (' + x.pct + '%)' : '') + '</b>' + (why ? '<span>' + esc(why) + '</span>' : '') + '</div>';
    };
    if (pk) {
      out.push(line(pk.fav === 'away' ? 'away' : 'home', pk.fav === 'away' ? bAway : bHome));
      out.push(line(pk.fav === 'away' ? 'home' : 'away', pk.fav === 'away' ? bHome : bAway));
      if (pk.draw) out.push('<div class="sb-pl">Draw ' + esc(mlText(pk.draw.ml)) + (pk.draw.pct != null ? ' (' + pk.draw.pct + '%)' : '') + '</div>');
    }
    if (s === 'pre') { var pr = predictorLine(); if (pr) out.push('<div class="sb-pl">' + pr.replace(/<br>$/, '') + '</div>'); }
    var ser = sum.seasonseries && sum.seasonseries[0] && sum.seasonseries[0].summary;
    if (ser) out.push('<div class="sb-pl">' + esc((sum.seasonseries[0].type === 'head-to-head' ? 'Last meetings: ' : 'This season: ') + ser) + '</div>');
    if (!out.length) return '';
    var src = !pk ? '' : pk.src === 'live' ? 'Live win chance from ESPN.' : pk.src === 'score' ? 'Based on the current score.' : 'Odds from ESPN (' + esc(pk.by || 'sportsbook') + ').';
    return '<div class="sb-pick">' + out.join('') + '<small>' + src + ' Info only, not a sure thing.</small></div>';
  }
  function extraWhy(sum, bx, k) {
    var id = bx.team && bx.team.id, bits = [];
    var lf = (sum.lastFiveGames || []).filter(function (t) { return t.team && String(t.team.id) === String(id); })[0];
    var form = lf && (lf.events || []).map(function (x) { return x.gameResult; }).filter(Boolean).join('');
    if (form) bits.push('last 5 ' + form);
    var inj = (sum.injuries || []).filter(function (t) { return t.team && String(t.team.id) === String(id); })[0];
    var out = inj ? (inj.injuries || []).filter(function (x) { return /out|injured reserve/i.test(x.status || ''); }).length : 0;
    if (out) bits.push(out + ' player' + (out > 1 ? 's' : '') + ' out');
    return bits.join(' · ');
  }
  function renderHeader() {
    var g = game, c = gcomp(), bc = comp(g.ev), st = (c.status || bc.status || {}).type || {}, s = st.state || 'pre';
    var away = side(c, 'away'), home = side(c, 'home');
    var bAway = side(bc, 'away'), bHome = side(bc, 'home');
    function teamBlock(x, bx) {
      var t = Object.assign({}, bx.team || {}, x.team || {}), rec = (bx.records && bx.records[0] && bx.records[0].summary) || (x.record && x.record[0] && x.record[0].summary) || '';
      if (!t.logo) t.logo = logoOf(bx.team) || logoOf(x.team);
      return '<div class="sb-team">' + img(t.logo) + '<span class="sb-abbr">' + esc(t.abbreviation || teamName(t)) + '</span>' +
        (rec ? '<span class="sb-rec">' + esc(rec) + '</span>' : '') +
        '<button type="button" class="star' + (isFav(t.id, game.league.k) ? ' on' : '') + '" data-team="' + esc(t.id) + '" aria-label="Favorite ' + esc(teamName(t)) + '">' + (isFav(t.id, game.league.k) ? '★' : '☆') + '</button></div>';
    }
    function pts(x, bx) { var v = x.score != null ? x.score : bx.score; return esc(typeof v === 'object' ? (v || {}).displayValue : (v == null ? '' : v)); }
    var mid = s === 'pre'
      ? '<div class="sb-pts" style="font-size:22px">' + esc(isNaN(new Date(g.ev.date)) ? statusText(g.ev) : clock(new Date(g.ev.date))) + '</div>'
      : '<div class="sb-pts">' + pts(away, bAway) + '<span class="dash">–</span>' + pts(home, bHome) + '</div>';
    var stTxt = s === 'pre' ? new Date(g.ev.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : (st.shortDetail || st.detail || '');
    var sit = '';
    var situ = (g.sum && g.sum.situation) || bc.situation;
    var latest = g.sum && Array.isArray(g.sum.plays) && g.sum.plays.length ? g.sum.plays[g.sum.plays.length - 1].text : '';
    if (s === 'in' && (situ || latest)) {
      sit = [situ && situ.downDistanceText, latest || (situ && situ.lastPlay && situ.lastPlay.text)].filter(Boolean).join(' · ');
    }
    $('gvScore').innerHTML = '<div class="sb">' + teamBlock(away, bAway) +
      '<div class="sb-mid">' + mid + '<div class="sb-st' + (s === 'in' ? ' live' : '') + '">' + (s === 'in' ? '<span class="live-dot"></span>' : '') + esc(stTxt) + '</div></div>' +
      teamBlock(home, bHome) + '</div>' + (sit ? '<div class="sb-sit">' + esc(sit) + '</div>' : '') + headPick(g, s, bAway, bHome);
    var tv = broadcasts(bc);
    if (s !== 'post') {
      $('gvWatch').hidden = false;
      $('gvWatch').textContent = tv.length ? 'Watch the full game live on ' + tv.join(', ') + '. Follow every play here, and clips show up under Highlights.' : 'Follow every play here. Clips show up under Highlights during and after the game.';
    } else { $('gvWatch').hidden = true; }
  }
  $('gvScore').addEventListener('click', function (e) {
    var b = e.target.closest('.star'); if (!b || !game) return;
    var key = game.league.k + ':' + b.dataset.team, i = prefs.favs.indexOf(key);
    if (i >= 0) prefs.favs.splice(i, 1); else prefs.favs.push(key);
    save(); renderHeader();
  });

  // ---------- your betting site (only links out; never places a bet) ----------
  // Type just a name and the app fills in the site. Anything else is used as a web address.
  var BOOKS = {
    draftkings: 'sportsbook.draftkings.com', dk: 'sportsbook.draftkings.com',
    fanduel: 'sportsbook.fanduel.com', fd: 'sportsbook.fanduel.com',
    betmgm: 'sports.betmgm.com', mgm: 'sports.betmgm.com',
    caesars: 'sportsbook.caesars.com', bet365: 'www.bet365.com',
    fanatics: 'sportsbook.fanatics.com', hardrock: 'hardrock.bet', hardrockbet: 'hardrock.bet',
    betrivers: 'www.betrivers.com', bovada: 'www.bovada.lv'
  };
  function cleanSite(v) {
    v = String(v || '').trim();
    if (!v) return '';
    var key = v.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!/[.\/]/.test(v)) { if (BOOKS[key]) return 'https://' + BOOKS[key]; if (/^[a-z0-9]+$/.test(key) && key.length > 1) v = key + '.com'; }
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) v = 'https://' + v;
    try {
      var u = new URL(v);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      if (!/\./.test(u.hostname) || /\s/.test(u.hostname)) return '';
      return 'https://' + u.host; // only the site itself; any page path you pasted is dropped
    } catch (e) { return ''; }
  }
  // Sportsbooks don't publish addresses for single games, but some have stable league and live pages.
  var BOOK_PAGES = {
    'sportsbook.draftkings.com': { name: 'DraftKings', live: '/live',
      leagues: { nba: '/leagues/basketball/nba', nfl: '/leagues/football/nfl', nhl: '/leagues/hockey/nhl', mlb: '/leagues/baseball/mlb', wnba: '/leagues/basketball/wnba' } },
    'sportsbook.fanduel.com': { name: 'FanDuel', live: '/live',
      leagues: { nba: '/navigation/nba', nfl: '/navigation/nfl', nhl: '/navigation/nhl', mlb: '/navigation/mlb', wnba: '/navigation/wnba', cbb: '/navigation/ncaab', cfb: '/navigation/ncaaf' } }
  };
  function bookPages(host, leagueKey) {
    // Match any address on the book's domain, like fanduel.com or a pasted main-menu link.
    var key = null;
    Object.keys(BOOK_PAGES).forEach(function (h) { var dom = h.split('.').slice(-2).join('.'); if (host === dom || host.slice(-dom.length - 1) === '.' + dom) key = h; });
    var b = key && BOOK_PAGES[key]; if (!b) return null;
    var root = 'https://' + key, lp = b.leagues[leagueKey];
    return { name: b.name, live: root + b.live, league: lp ? root + lp : '' };
  }
  function siteHost(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function predictorLine() {
    var p = game.sum && game.sum.predictor, c = comp(game.ev);
    if (!p || !p.homeTeam || !p.awayTeam) return '';
    var hp = parseFloat(p.homeTeam.gameProjection), ap = parseFloat(p.awayTeam.gameProjection);
    if (isNaN(hp) || isNaN(ap)) return '';
    var name = function (k) { var t = side(c, k).team || {}; return t.abbreviation || teamName(t); };
    var up = hp >= ap ? 'home' : 'away';
    return 'ESPN win chance: ' + (up === 'away' ? '👍 ' : '👎 ') + esc(name('away')) + ' ' + (Math.round(ap * 10) / 10) + '% · ' + (up === 'home' ? '👍 ' : '👎 ') + esc(name('home')) + ' ' + (Math.round(hp * 10) / 10) + '%<br>';
  }
  function oddsLine() {
    var c = comp(game.ev), o = (c.odds && c.odds[0]) || (game.sum && game.sum.pickcenter && game.sum.pickcenter[0]);
    if (!o) { var pr = predictorLine(); return pr ? pr + '<small>From ESPN. Info only.</small>' : ''; }
    var parts = [];
    if (o.details) parts.push(esc(o.details));
    if (o.overUnder != null) parts.push('O/U ' + esc(o.overUnder));
    var a = sideMl(o, 'away'), h = sideMl(o, 'home');
    if (a != null && h != null) parts.push('ML ' + esc(mlText(a)) + ' / ' + esc(mlText(h)));
    var pred = predictorLine();
    if (!parts.length && !pred) return '';
    var by = o.provider && (o.provider.displayName || o.provider.name);
    return (parts.length ? parts.join(' · ') + '<br>' : '') + pred + '<small>Line from ESPN' + (by ? ' (' + esc(by) + ')' : '') + ', may lag the live market. Info only.</small>';
  }
  function renderBook() {
    if (!game) return;
    $('bookLine').innerHTML = oddsLine();
    var lk = game.league.k, lname = game.league.name.replace(/ \(.*\)$/, '');
    var site = cleanSite(prefs.book), editingSite = $('bookForm').dataset.editing === '1';
    var ownLeague = cleanPage(prefs.pages[lk]), ownAll = cleanPage(prefs.pages.all), own = ownLeague || ownAll;
    var editingPage = $('pageForm').dataset.editing === '1';
    // Page link: shown open until you've saved one, then tucked behind "Change my page".
    $('pageForm').hidden = !!own && !editingPage;
    $('pageLbl').textContent = 'Paste your ' + lname + ' page link';
    $('pageSet').hidden = !own || editingPage;
    $('pageSet').textContent = 'Change my page';
    $('pageRemove').hidden = !own;
    // Sportsbook name: only asked for when you open it.
    $('bookForm').hidden = !editingSite;
    $('bookRemove').hidden = !site;
    $('bookChange').textContent = site ? 'Change sportsbook' : 'Or type your sportsbook name';
    var find = '', findTxt = '', open = '', openTxt = '';
    var host = site ? siteHost(site) : '', deep = site ? bookPages(host, lk) : null;
    if (own) {
      // A page you saved yourself always comes first.
      find = own; findTxt = (ownLeague ? 'My ' + lname + ' page' : 'My page') + ' ↗';
      if (deep) { open = deep.live; openTxt = 'Live now ↗'; } else if (site && siteHost(site) !== siteHost(own)) { open = site; openTxt = 'Home page ↗'; }
    } else if (deep) {
      find = deep.league || deep.live; findTxt = (deep.league ? lname : 'Live') + ' on ' + deep.name + ' ↗';
      open = deep.live; openTxt = 'Live now ↗';
    } else if (site) {
      var c = gcomp();
      var away = side(c, 'away').team || side(comp(game.ev), 'away').team || {}, home = side(c, 'home').team || side(comp(game.ev), 'home').team || {};
      var parts = host.split('.'), base = parts.length > 2 && parts[parts.length - 1].length > 2 ? parts.slice(-2).join('.') : host;
      find = 'https://www.google.com/search?q=' + encodeURIComponent('site:' + base + ' ' + teamName(away) + ' vs ' + teamName(home) + ' live odds');
      findTxt = 'This game on ' + base.split('.')[0] + ' ↗';
      open = site; openTxt = 'Home page ↗';
    }
    $('bookSaved').hidden = !find;
    if (find) { $('bookFind').href = find; $('bookFind').textContent = findTxt; }
    $('bookOpen').hidden = !open;
    if (open) { $('bookOpen').href = open; $('bookOpen').textContent = openTxt; }
    $('bookSaved').querySelector('.book-links').style.gridTemplateColumns = open ? '' : '1fr';
  }
  // Your own page for a league keeps its full link (unlike the site, which keeps only the domain).
  function cleanPage(v) {
    v = String(v || '').trim();
    if (!v) return '';
    var m = v.match(/https?:\/\/[^\s<>"']+/i); // a share sheet can add a title before the link
    if (m) v = m[0]; else if (/\s/.test(v)) return '';
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    try { var u = new URL(v); if (!/\./.test(u.hostname)) return ''; u.protocol = 'https:'; return u.href; } catch (e) { return ''; }
  }
  $('pageSet').addEventListener('click', function () {
    if (!game) return;
    $('pageForm').dataset.editing = '1'; $('pageErr').hidden = true;
    $('pageIn').value = prefs.pages[game.league.k] || prefs.pages.all || '';
    $('pageAll').checked = !prefs.pages[game.league.k] && !!prefs.pages.all;
    renderBook(); $('pageIn').focus();
  });
  $('pageForm').addEventListener('submit', function (e) {
    e.preventDefault(); if (!game) return;
    var v = cleanPage($('pageIn').value);
    if (!v) { $('pageErr').hidden = false; return; }
    if ($('pageAll').checked) { prefs.pages.all = v; delete prefs.pages[game.league.k]; } else prefs.pages[game.league.k] = v;
    save(); $('pageErr').hidden = true; $('pageForm').dataset.editing = ''; renderBook();
  });
  $('pageRemove').addEventListener('click', function () {
    if (!game) return;
    if (prefs.pages[game.league.k]) delete prefs.pages[game.league.k]; else delete prefs.pages.all;
    save(); $('pageIn').value = ''; $('pageAll').checked = false; $('pageForm').dataset.editing = ''; renderBook();
  });
  function closeBook() { $('bookPanel').hidden = true; $('btnBook').setAttribute('aria-expanded', 'false'); $('bookForm').dataset.editing = ''; $('pageForm').dataset.editing = ''; }
  $('btnBook').addEventListener('click', function () {
    if (!$('bookPanel').hidden) { closeBook(); return; }
    $('bookPanel').hidden = false; $('btnBook').setAttribute('aria-expanded', 'true');
    $('bookErr').hidden = true; $('bookIn').value = prefs.book || '';
    $('pageErr').hidden = true;
    renderBook();
  });
  $('bookForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = cleanSite($('bookIn').value);
    if (!v) { $('bookErr').hidden = false; return; }
    prefs.book = v; save(); $('bookErr').hidden = true; $('bookForm').dataset.editing = ''; renderBook();
  });
  $('bookChange').addEventListener('click', function () { $('bookForm').dataset.editing = '1'; $('bookIn').value = prefs.book || ''; renderBook(); $('bookIn').focus(); });
  $('bookRemove').addEventListener('click', function () { prefs.book = ''; save(); $('bookIn').value = ''; $('bookForm').dataset.editing = ''; renderBook(); });

  // tabs
  function setTab(t) {
    if (game) game.tab = t;
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('sel', b.dataset.tab === t); });
    $('panePlays').hidden = t !== 'plays'; $('paneVideos').hidden = t !== 'videos'; $('paneStats').hidden = t !== 'stats';
    if (t !== 'videos') { var v = $('videos').querySelectorAll('video'); for (var i = 0; i < v.length; i++) v[i].pause(); }
  }
  document.querySelectorAll('.tab').forEach(function (b) { b.addEventListener('click', function () { setTab(b.dataset.tab); }); });
  $('fAll').addEventListener('click', function () { if (!game) return; game.filter = 'all'; $('fAll').classList.add('sel'); $('fScore').classList.remove('sel'); renderPlays(); });
  $('fScore').addEventListener('click', function () { if (!game) return; game.filter = 'score'; $('fScore').classList.add('sel'); $('fAll').classList.remove('sel'); renderPlays(); });

  // ---------- play-by-play ----------
  function perLabel(p, league) {
    var per = p.period || {}, n = per.number;
    if (league.per && n) return n > league.reg ? (n - league.reg > 1 ? (n - league.reg) + 'OT' : 'OT') : league.per + n;
    if (league.k === 'mlb' && per.type && n) return (per.type === 'Top' ? '▲' : per.type === 'Bottom' ? '▼' : '') + n;
    return per.displayValue || '';
  }
  function normPlays(sum, league) {
    var out = [];
    if (Array.isArray(sum.plays) && sum.plays.length) {
      sum.plays.forEach(function (p) {
        if (!p || !p.text) return;
        out.push({ id: String(p.id || p.sequenceNumber || out.length), time: [perLabel(p, league), p.clock && p.clock.displayValue].filter(Boolean).join(' '),
          text: p.text, scoring: !!p.scoringPlay, team: p.team && p.team.id, away: p.awayScore, home: p.homeScore });
      });
      return out;
    }
    if (league.soccer) {
      var src = (Array.isArray(sum.commentary) && sum.commentary.length) ? sum.commentary : (sum.keyEvents || []);
      src.forEach(function (p, i) {
        var pl = p.play || p;
        var text = p.text || pl.text || (pl.type && pl.type.text);
        if (!text) return;
        out.push({ id: String(p.sequence || pl.id || i), time: (p.time && p.time.displayValue) || (pl.clock && pl.clock.displayValue) || '',
          text: text, scoring: !!pl.scoringPlay, team: pl.team && pl.team.id });
      });
      out.sort(function (a, b) { return Number(a.id) - Number(b.id); });
    }
    return out;
  }
  function scoreStr(p) { return p.away != null && p.home != null ? p.away + '–' + p.home : ''; }
  function playRow(p, isNew) {
    var t = p.team ? teamById(p.team) : null;
    return '<div class="play' + (p.scoring ? ' scoring' : '') + (isNew ? ' new' : '') + '">' +
      '<span class="p-time">' + esc(p.time) + '</span>' + (t ? img(logoOf(t)) : '<span></span>') +
      '<span class="p-text">' + esc(p.text) + (p.scoring && scoreStr(p) ? '<span class="p-score">' + esc(scoreStr(p)) + '</span>' : '') +
      (p.sub ? '<span class="p-sub">' + esc(p.sub) + '</span>' : '') + '</span></div>';
  }

  function renderPlays() {
    var g = game; if (!g || !g.sum) return;
    var first = !g.seen; if (first) g.seen = {};
    var st = ((gcomp().status || {}).type || {}).state;
    var html = '';
    if (g.league.football && g.sum.drives) {
      html = renderDrives(g, first);
    } else {
      var plays = normPlays(g.sum, g.league);
      var shown = g.filter === 'score' ? plays.filter(function (p) { return p.scoring; }) : plays;
      shown = shown.slice().reverse();
      var total = shown.length;
      shown = shown.slice(0, g.shown);
      html = shown.map(function (p) { var n = !first && !g.seen[p.id]; return playRow(p, n); }).join('');
      plays.forEach(function (p) { g.seen[p.id] = 1; });
      if (total > shown.length) html += '<button type="button" class="btn outline-btn more" id="morePlays">Show older plays</button>';
    }
    if (!html) {
      html = '<div class="msg">' + (st === 'pre' ? 'The game hasn\'t started yet. Plays show up here as soon as it does.' :
        g.filter === 'score' ? 'No scoring plays yet.' : 'ESPN doesn\'t have play-by-play for this game.') + '</div>';
    }
    $('plays').innerHTML = html;
    var m = $('morePlays'); if (m) m.addEventListener('click', function () { g.shown += 300; renderPlays(); });
  }

  function renderDrives(g, first) {
    var dv = g.sum.drives, list = (dv.previous || []).slice();
    if (dv.current && !list.some(function (d) { return d.id === dv.current.id; })) list.push(dv.current);
    var curId = dv.current && dv.current.id;
    list.reverse();
    var out = [];
    list.forEach(function (d) {
      var plays = (d.plays || []).filter(function (p) { return p && p.text; }).map(function (p) {
        return { id: String(p.id), time: [perLabel(p, g.league), p.clock && p.clock.displayValue].filter(Boolean).join(' '),
          text: p.text, scoring: !!p.scoringPlay, team: null, away: p.awayScore, home: p.homeScore,
          sub: p.start && (p.start.downDistanceText || p.start.shortDownDistanceText) };
      });
      if (g.filter === 'score') plays = plays.filter(function (p) { return p.scoring; });
      if (!plays.length) return;
      var t = d.team || {}, res = d.displayResult || d.result || '';
      var isCur = d.id === curId && ((gcomp().status || {}).type || {}).state === 'in';
      out.push('<div class="drive"><div class="drive-h">' + img(logoOf(t)) + '<span>' + esc(t.shortDisplayName || t.abbreviation || teamName(t)) +
        (d.description ? ' <small>' + esc(d.description) + '</small>' : '') + '</span>' +
        '<span class="res' + (/touchdown/i.test(res) ? ' td' : '') + '">' + esc(isCur ? 'Driving now' : res) + '</span></div>' +
        plays.slice().reverse().map(function (p) { var n = !first && !g.seen[p.id]; g.seen[p.id] = 1; return playRow(p, n); }).join('') + '</div>');
    });
    return out.join('');
  }

  // ---------- highlights ----------
  function videoSrc(v) {
    var s = v.links && v.links.source;
    if (!s) return '';
    return safeUrl((s.HD && s.HD.href) || s.href || (s.full && s.full.href) || '');
  }
  function renderVideos() {
    var g = game; if (!g || !g.sum) return;
    var list = (g.sum.videos || []).slice();
    highlightsOf(g.ev).forEach(function (v) { if (!list.some(function (x) { return x.id === v.id; })) list.push(v); });
    list = list.filter(function (v) { return videoSrc(v); });
    var st = ((gcomp().status || {}).type || {}).state;
    var key = st + ':' + list.map(function (v) { return v.id; }).join(',');
    if (g.vidKey === key) return; // same clips: leave any open player alone
    g.vidKey = key;
    $('videos').innerHTML = list.length ? '<div class="vids">' + list.map(function (v) {
      var dur = v.duration ? Math.floor(v.duration / 60) + ':' + String(v.duration % 60).padStart(2, '0') : '';
      return '<div class="vid"><button type="button" class="vid-thumb" data-src="' + esc(videoSrc(v)) + '" data-poster="' + esc(safeUrl(v.thumbnail)) + '">' +
        (safeUrl(v.thumbnail) ? '<img src="' + esc(v.thumbnail) + '" alt="" loading="lazy">' : '') +
        '<span class="play-btn">▶</span>' + (dur ? '<span class="dur">' + esc(dur) + '</span>' : '') + '</button>' +
        '<div class="vid-title">' + esc(v.headline || v.description || 'Highlight') + '</div></div>';
    }).join('') + '</div>' : '<div class="msg">' + (st === 'pre' ? 'Highlights show up once the game starts.' :
      'No clips yet. ESPN usually posts highlights during the game and right after it ends.') + '</div>';
    var tab = document.querySelector('.tab[data-tab="videos"]');
    tab.textContent = 'Highlights' + (list.length ? ' (' + list.length + ')' : '');
  }
  $('videos').addEventListener('click', function (e) {
    var b = e.target.closest('.vid-thumb'); if (!b) return;
    var others = $('videos').querySelectorAll('video'); for (var i = 0; i < others.length; i++) others[i].pause();
    var v = document.createElement('video');
    v.controls = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    v.src = b.dataset.src; if (b.dataset.poster) v.poster = b.dataset.poster;
    v.addEventListener('error', function () {
      var m = document.createElement('div'); m.className = 'msg'; m.textContent = 'This clip won\'t play here. It may only be available in some countries.';
      v.replaceWith(m);
    });
    b.replaceWith(v);
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  });

  // ---------- stats ----------
  function renderStats() {
    var g = game; if (!g || !g.sum) return;
    var html = '', c = gcomp(), away = side(c, 'away'), home = side(c, 'home');
    // line score
    var la = away.linescores || [], lh = home.linescores || [];
    if (la.length || lh.length) {
      var n = Math.max(la.length, lh.length), heads = '';
      for (var i = 0; i < n; i++) heads += '<th>' + esc(perLabel({ period: { number: i + 1 } }, g.league) || (i + 1)) + '</th>';
      var row = function (x, ls) {
        var t = x.team || {}, cells = '';
        for (var j = 0; j < n; j++) cells += '<td>' + esc(ls[j] ? (ls[j].displayValue != null ? ls[j].displayValue : ls[j].value) : '') + '</td>';
        var sc = typeof x.score === 'object' ? (x.score || {}).displayValue : x.score;
        return '<tr><td class="t">' + esc(t.abbreviation || teamName(t)) + '</td>' + cells + '<td class="b">' + esc(sc == null ? '' : sc) + '</td></tr>';
      };
      html += '<div class="sect">SCORE BY ' + (g.league.k === 'mlb' ? 'INNING' : 'PERIOD') + '</div><div class="scroll-x"><table class="box"><tr><th></th>' + heads + '<th>T</th></tr>' + row(away, la) + row(home, lh) + '</table></div>';
    }
    // team stats
    var teams = (g.sum.boxscore && g.sum.boxscore.teams) || [];
    if (teams.length === 2) {
      var ta = teams.filter(function (t) { return t.homeAway === 'away'; })[0] || teams[0];
      var th = teams.filter(function (t) { return t.homeAway === 'home'; })[0] || teams[1];
      var sa = ta.statistics || [], rows = '';
      sa.forEach(function (s) {
        var h = (th.statistics || []).filter(function (x) { return x.name === s.name; })[0];
        if (!h || s.displayValue == null) return;
        rows += '<tr><td class="b">' + esc(s.displayValue) + '</td><td class="l">' + esc(s.label || s.abbreviation || s.name) + '</td><td class="b">' + esc(h.displayValue) + '</td></tr>';
      });
      if (rows) html += '<div class="sect">TEAM STATS</div><table class="box"><tr><th>' + esc((ta.team || {}).abbreviation || 'AWAY') + '</th><th></th><th>' + esc((th.team || {}).abbreviation || 'HOME') + '</th></tr>' + rows + '</table>';
    }
    // leaders
    var leaders = g.sum.leaders || [], cards = '';
    leaders.forEach(function (tl) {
      (tl.leaders || []).slice(0, 3).forEach(function (cat) {
        var top = cat.leaders && cat.leaders[0]; if (!top || !top.athlete) return;
        var a = top.athlete, hs = safeUrl(a.headshot && (a.headshot.href || a.headshot));
        cards += '<div class="ldr">' + (hs ? '<img src="' + esc(hs) + '" alt="" loading="lazy">' : img(logoOf(tl.team))) +
          '<div><b>' + esc(a.shortName || a.displayName) + '</b><span>' + esc((cat.displayName || cat.name || '') + ': ' + (top.displayValue || '')) + '</span></div></div>';
      });
    });
    if (cards) html += '<div class="sect">TOP PLAYERS</div><div class="leaders">' + cards + '</div>';
    $('stats').innerHTML = html || '<div class="msg">Stats show up once the game starts.</div>';
  }

  // ---------- auto refresh ----------
  var timer = null;
  function schedule() {
    clearTimeout(timer);
    if (document.hidden) return;
    var wait;
    if (game) {
      var s = ((gcomp().status || {}).type || {}).state;
      wait = s === 'in' ? 12000 : s === 'pre' ? 60000 : 0;
      if (wait) timer = setTimeout(loadGame, wait);
      return;
    }
    var live = events.some(function (e) { return stateOf(e) === 'in'; });
    wait = live ? 20000 : dayOffset === 0 ? 60000 : 0;
    if (wait) timer = setTimeout(function () { if (!boardBusy) loadBoard(); }, wait);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clearTimeout(timer); return; }
    if (game) loadGame(); else loadBoard();
  });

  // ---------- start ----------
  // ---------- stay up to date ----------
  // Phones (and home-screen apps) can keep an old copy of the page for a while. Check for a newer one and reload.
  function checkVersion() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (d && Number(d.v) > APP_VERSION) location.replace(location.pathname + '?v=' + d.v + '&t=' + Date.now());
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkVersion(); });

  $('appVersion').textContent = 'Version ' + APP_VERSION;
  syncSound(); renderLeagues(); loadBoard(true); checkVersion();
})();
