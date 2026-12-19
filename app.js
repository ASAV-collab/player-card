(function () {
  'use strict';
  var KEY = 'ace_player_card_v1';

  var ICONS = {
    shield: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/><path d="M12 5.5l1.2 2.6 2.8.3-2.1 1.9.6 2.8L12 11.7l-2.5 1.4.6-2.8L8 8.4l2.8-.3z" fill="rgba(0,0,0,.35)"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/><path d="M8 12l2.8 2.8L16.5 9" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="7" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="1.5"/><text x="12" y="16.5" text-anchor="middle" font-size="11" font-weight="800" fill="rgba(0,0,0,.5)">$</text></svg>',
    crown: '<svg viewBox="0 0 24 24"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z"/></svg>',
    flame: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.2 1-3.5 2-4.5.2 1.5 1 2.3 2 2.5C10.5 8 11 5 12 2z"/></svg>',
    snowflake: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><g class="sf"><path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10"/><path d="M9.5 4.5L12 6.5l2.5-2M9.5 19.5L12 17.5l2.5 2"/></g></svg>',
    wheel: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3" fill="rgba(0,0,0,.4)"/><g stroke="rgba(0,0,0,.4)" stroke-width="2"><path d="M12 9V2.5M14.6 13.5l6 3M9.4 13.5l-6 3"/></g></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-8-4.9-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.1-8 11-8 11z"/></svg>'
  };
  var EMOJIS = ['🛡️','✅','🪙','👑','🔥','❄️','🚗','❤️','🏠','🎓','💼','⭐','🏆','💪','🎯','💰','🐶','🎮'];

  function defaults() {
    var b = function (name, icon, color) { return { id: uid(), name: name, icon: icon, emoji: '', color: color, unlocked: false, unlockedAt: null }; };
    return {
      trainerName: 'ACE', bank: 0, cash: 0, savingsGoal: 10000, lastUpdated: null,
      badges: [
        b('DMV / License', 'shield', 'blue'), b('Debt Free', 'check', 'emerald'),
        b('$5K Saved', 'coin', 'silver'), b('$10K Saved', 'crown', 'gold'),
        b('HVAC School', 'flame', 'orange'), b('EPA 608', 'snowflake', 'teal'),
        b('Own Ride', 'wheel', 'red'), b('Start a Family', 'heart', 'purple')
      ]
    };
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      var d = JSON.parse(raw), base = defaults();
      if (!d || typeof d !== 'object') return base;
      return {
        trainerName: typeof d.trainerName === 'string' && d.trainerName.trim() ? d.trainerName : base.trainerName,
        bank: num(d.bank), cash: num(d.cash),
        savingsGoal: d.savingsGoal == null ? base.savingsGoal : num(d.savingsGoal),
        lastUpdated: d.lastUpdated || null,
        badges: Array.isArray(d.badges) ? d.badges.map(function (x) {
          return { id: x.id || uid(), name: String(x.name || 'Badge'), icon: x.icon || '', emoji: x.emoji || '', color: x.color || 'gold', unlocked: !!x.unlocked, unlockedAt: x.unlockedAt || null };
        }) : base.badges
      };
    } catch (e) { return defaults(); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function touch() { state.lastUpdated = new Date().toISOString(); save(); render(); }

  var state = load();
  var $ = function (id) { return document.getElementById(id); };

  function money(n) {
    var neg = n < 0; n = Math.abs(n);
    return (neg ? '-' : '') + '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function shortMoney(n) {
    return (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: Math.abs(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function fmtDay(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function levelFor(n, total) {
    var names = ['ROOKIE', 'TRAINER', 'CHALLENGER', 'ACE', 'ELITE', 'CHAMPION'];
    if (total > 0 && n >= total) return 'LV. ' + (n + 1) + ' · MASTER';
    return 'LV. ' + (n + 1) + ' · ' + names[Math.min(n, names.length - 1)];
  }

  function render() {
    var total = state.bank + state.cash;
    var unlocked = state.badges.filter(function (b) { return b.unlocked; }).length;
    $('trainerName').textContent = state.trainerName;
    $('level').textContent = levelFor(unlocked, state.badges.length);
    $('badgeCount').textContent = 'BADGES ' + unlocked + '/' + state.badges.length;
    $('bankAmt').textContent = money(state.bank);
    $('cashAmt').textContent = money(state.cash);
    $('totalAmt').textContent = money(total);
    var goal = state.savingsGoal;
    var pct = goal > 0 ? Math.max(0, Math.min(100, total / goal * 100)) : (total > 0 ? 100 : 0);
    $('goalNums').textContent = shortMoney(total) + ' / ' + shortMoney(goal) + ' · ' + Math.round(pct) + '%';
    $('barFill').style.width = pct + '%';
    var left = goal - total;
    $('goalLeft').textContent = goal <= 0 ? 'Tap to set a savings goal' : (left > 0 ? shortMoney(left) + ' to go · tap to change goal' : '🎉 Goal reached! · tap to change goal');
    $('updated').textContent = 'Last updated: ' + (state.lastUpdated ? fmtDate(state.lastUpdated) : '—');

    var g = $('grid');
    if (!state.badges.length) { g.innerHTML = '<div class="empty">No badges yet. Tap <b>+ Add Badge</b> to add one.</div>'; return; }
    g.innerHTML = state.badges.map(function (b) {
      var icon = b.emoji ? esc(b.emoji) : (ICONS[b.icon] || ICONS.shield);
      return '<button type="button" class="badge' + (b.unlocked ? ' on' : '') + '" data-id="' + esc(b.id) + '">' +
        '<span class="bicon">' + icon + '</span>' +
        '<span class="bname">' + esc(b.name) + '</span>' +
        (b.unlocked
          ? '<span class="bstat">UNLOCKED</span>' + (b.unlockedAt ? '<span class="bdate">★ ' + esc(fmtDay(b.unlockedAt)) + '</span>' : '')
          : '<span class="bstat">LOCKED</span>') +
        '</button>';
    }).join('');
  }

  // ---- Modals ----
  var openModal = null;
  function show(id, focusId) {
    var m = $(id); m.hidden = false; openModal = m;
    document.body.style.overflow = 'hidden';
    if (focusId) setTimeout(function () { var f = $(focusId); f.focus(); if (f.select) f.select(); }, 60);
  }
  function close() {
    if (!openModal) return;
    openModal.hidden = true; openModal = null; document.body.style.overflow = '';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  document.querySelectorAll('.overlay').forEach(function (ov) {
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.hasAttribute('data-close')) close(); });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  // Name
  $('btnEditName').addEventListener('click', function () { $('inName').value = state.trainerName; show('mName', 'inName'); });
  function saveName() {
    var v = $('inName').value.trim();
    if (v) state.trainerName = v;
    touch(); close();
  }
  $('saveName').addEventListener('click', saveName);
  $('inName').addEventListener('keydown', function (e) { if (e.key === 'Enter') saveName(); });

  // Money
  function parseMoney(s) {
    s = String(s).replace(/[$,\s]/g, '');
    if (s === '' || s === '-' || s === '.') return 0;
    var n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }
  function openMoney(focus) {
    $('inBank').value = state.bank.toFixed(2);
    $('inCash').value = state.cash.toFixed(2);
    $('inGoal').value = state.savingsGoal.toFixed(2).replace(/\.00$/, '');
    $('moneyErr').hidden = true;
    show('mMoney', focus || 'inBank');
  }
  $('btnEditMoney').addEventListener('click', function () { openMoney('inBank'); });
  $('tileBank').addEventListener('click', function () { openMoney('inBank'); });
  $('tileCash').addEventListener('click', function () { openMoney('inCash'); });
  $('tileTotal').addEventListener('click', function () { openMoney('inBank'); });
  $('goalBtn').addEventListener('click', function () { openMoney('inGoal'); });
  $('saveMoney').addEventListener('click', function () {
    var b = parseMoney($('inBank').value), c = parseMoney($('inCash').value), g = parseMoney($('inGoal').value);
    if (isNaN(b) || isNaN(c) || isNaN(g)) { $('moneyErr').hidden = false; return; }
    state.bank = b; state.cash = c; state.savingsGoal = Math.max(0, g);
    touch(); close();
  });

  // Badge
  var editingId = null, badgeUnlocked = false, badgeEmoji = '', isNew = false;
  function buildPicker() {
    $('emojiPick').innerHTML = '<button type="button" data-e="" title="Default icon">◆</button>' +
      EMOJIS.map(function (e) { return '<button type="button" data-e="' + e + '">' + e + '</button>'; }).join('');
  }
  buildPicker();
  function syncEmoji() {
    $('inBadgeEmoji').value = badgeEmoji;
    $('emojiPick').querySelectorAll('button').forEach(function (btn) { btn.classList.toggle('sel', btn.dataset.e === badgeEmoji); });
  }
  function syncStatus() {
    $('segLocked').className = 'seg-btn' + (badgeUnlocked ? '' : ' sel lock');
    $('segUnlocked').className = 'seg-btn' + (badgeUnlocked ? ' sel unlock' : '');
  }
  $('emojiPick').addEventListener('click', function (e) {
    var btn = e.target.closest('button'); if (!btn) return;
    badgeEmoji = btn.dataset.e; syncEmoji();
  });
  $('inBadgeEmoji').addEventListener('input', function () { badgeEmoji = this.value.trim(); });
  $('segLocked').addEventListener('click', function () { badgeUnlocked = false; syncStatus(); });
  $('segUnlocked').addEventListener('click', function () { badgeUnlocked = true; syncStatus(); });

  function openBadge(id) {
    var b = id ? state.badges.find(function (x) { return x.id === id; }) : null;
    isNew = !b; editingId = b ? b.id : null;
    $('mBadgeT').textContent = isNew ? 'Add Badge' : 'Edit Badge';
    $('inBadgeName').value = b ? b.name : '';
    badgeEmoji = b ? (b.emoji || '') : '⭐';
    badgeUnlocked = b ? b.unlocked : false;
    $('delBadge').hidden = isNew;
    $('delConfirm').hidden = true;
    syncEmoji(); syncStatus();
    show('mBadge', isNew ? 'inBadgeName' : null);
  }
  $('btnAddBadge').addEventListener('click', function () { openBadge(null); });
  $('grid').addEventListener('click', function (e) {
    var el = e.target.closest('.badge'); if (el) openBadge(el.dataset.id);
  });
  $('saveBadge').addEventListener('click', function () {
    var name = $('inBadgeName').value.trim() || 'New Badge';
    badgeEmoji = $('inBadgeEmoji').value.trim();
    var now = new Date().toISOString();
    if (isNew) {
      state.badges.push({ id: uid(), name: name, icon: 'shield', emoji: badgeEmoji, color: 'gold', unlocked: badgeUnlocked, unlockedAt: badgeUnlocked ? now : null });
    } else {
      var b = state.badges.find(function (x) { return x.id === editingId; });
      if (b) {
        b.name = name; b.emoji = badgeEmoji;
        if (badgeUnlocked && !b.unlocked) b.unlockedAt = now;
        if (!badgeUnlocked) b.unlockedAt = null;
        b.unlocked = badgeUnlocked;
      }
    }
    touch(); close();
  });
  $('delBadge').addEventListener('click', function () { $('delConfirm').hidden = false; });
  $('delNo').addEventListener('click', function () { $('delConfirm').hidden = true; });
  $('delYes').addEventListener('click', function () {
    state.badges = state.badges.filter(function (x) { return x.id !== editingId; });
    touch(); close();
  });

  render();
})();
