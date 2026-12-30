/* Jacked Potato: state, saving, screens. Needs plan.js and logic.js.
   Everything is stored on this device (localStorage). Backups are plain JSON files. */
(function () {
  'use strict';
  var L = window.Logic, Plan = window.Plan;
  var TABS = ['today', 'train', 'lifts', 'fuel', 'progress'];
  var WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var PLATE_NAME = { steel: 'Change plate', green: 'Green plate', yellow: 'Yellow plate', blue: 'Blue plate', red: 'Red plate' };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() { return L.dstr(new Date()); }
  function niceDate(s) { var d = L.parseD(s); return MON[d.getMonth()] + ' ' + d.getDate(); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function passWord(n) { return n + ' rest-day pass' + (n === 1 ? '' : 'es'); }

  // ------------------------------------------------------------------ state
  function defaultProfile() {
    return { v: 1, sex: null, heightIn: null, age: null, startWeight: null, startDate: null, job: 1.3, pace: 1,
      goalWeight: null, weeklyGoal: 1000, tiers: {}, lastW: {}, passes: 0, passWeeks: [], sound: true, recapSeen: null, gearSeen: null };
  }
  var S = { profile: defaultProfile(), days: {} };
  var ui = { tab: 'today', fuelDate: today(), active: null, pick: null, newPlateId: null, pendingPlate: null,
    rest: null, lastLevel: null, lastDay: today(), sheetClose: null, shownWk: null, qSeen: null, qPop: {}, drop: null, lidx: null };

  var KEY = 'ltb.v1.local', LSK = { active: 'ltb.active', backupAt: 'ltb.backupAt', hint: 'ltb.installHint' };
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  var saveFailed = false;
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function adopt(data) {
    S.profile = Object.assign(defaultProfile(), (data && data.profile) || {});
    S.days = (data && data.days && typeof data.days === 'object') ? data.days : {};
    for (var d in S.days) fixDay(S.days[d], d);
    ui.lidx = null;
  }
  function saveMirror() { ui.lidx = null; saveFailed = !lsSet(KEY, { profile: S.profile, days: S.days }); paintSync(); }
  function fixDay(x, date) {
    var e = L.emptyDay(date);
    for (var k in e) if (x[k] === undefined) x[k] = e[k];
    x.date = date;
    if (!Array.isArray(x.workouts)) x.workouts = [];
    if (!Array.isArray(x.food)) x.food = [];
    return x;
  }
  function hasData() { return Object.keys(S.days).length > 0 || !!S.profile.startDate; }

  function weightNow() { return L.currentWeight(S, today()); }
  function targetsNow() { return L.targets(S.profile, weightNow()); }
  function getDay(date) { if (!S.days[date]) S.days[date] = L.emptyDay(date); return S.days[date]; }
  function markDay(date) {
    var d = getDay(date);
    if (!d.closed && (date === today() || !d.t)) {
      var t = L.targets(S.profile, L.currentWeight(S, date));
      d.t = L.dayTarget(t);
    }
    return d;
  }
  function markProfile() { if (!S.profile.startDate) S.profile.startDate = today(); }
  function level() { return L.levelInfo(L.totalXP(S)).level; }

  function commit(opts) {
    opts = opts || {};
    awardPass();
    saveMirror();
    ui.news = questNews(opts.quiet);
    render();
    var now = level();
    if (ui.lastLevel != null && now > ui.lastLevel && !opts.quiet) {
      if (L.rankIndex(now) > L.rankIndex(ui.lastLevel) && $('sheet').hidden && $('reward').hidden) evolveSheet(ui.lastLevel, now);
      else toast('Level ' + now + '. ' + L.rankTitle(now) + '.');
    }
    ui.lastLevel = now;
    ui.gearNews = syncGear(opts.quiet);
  }

  // ------------------------------------------------------------------ the potato
  function spud(i, o) { return window.Spud.svg(i, o); }
  function gearNow(st) { var g = {}; L.gear(st || L.stats(S, today())).forEach(function (x) { if (x.earned) g[x.id] = 1; }); return g; }
  // Say so once when a new piece of gear is earned. Returns the names of anything new.
  function syncGear(silent) {
    var seen = S.profile.gearSeen, fresh = [], all = [];
    L.gear(L.stats(S, today())).forEach(function (x) { if (x.earned) { all.push(x.id); if (!seen || seen.indexOf(x.id) < 0) fresh.push(x.name); } });
    if (!fresh.length && seen) return [];
    S.profile.gearSeen = all;
    if (hasData()) lsSet(KEY, { profile: S.profile, days: S.days });
    if (fresh.length && !silent && seen) toast('New gear for your potato: ' + fresh.join(', ') + '.');
    return seen ? fresh : [];
  }
  function evolveHTML(from, to) {
    var a = L.rankIndex(from), b = L.rankIndex(to);
    if (b <= a) return '';
    return '<div class="evo"><div class="evo-pair">' + spud(a, { cls: 'was' }) + '<span aria-hidden="true">&#8594;</span>' + spud(b, { cls: 'now', gear: gearNow() }) + '</div>' +
      '<div><div class="evo-t">Your potato evolved</div><div class="evo-n">' + esc(L.rankTitle(to)) + '</div></div></div>';
  }
  function evolveSheet(from, to) {
    chime(0.1);
    openSheet('<h2>Level ' + to + '</h2><div class="stage evo-stage">' + evolveHTML(from, to) + '</div>' +
      '<p class="sub">Form ' + (L.rankIndex(to) + 1) + ' of ' + L.ranks.length + '. Every rank changes how your potato looks.</p>' +
      '<div class="row-btn"><button class="btn" data-act="sheet-close">Nice</button><button class="btn ghost" data-act="potato">See every form</button></div>');
  }
  function potatoSheet() {
    var st = L.stats(S, today()), li = L.levelInfo(st.xp), cur = L.rankIndex(li.level), R = L.ranks, g = gearNow(st), next = R[cur + 1];
    var h = '<h2>Your potato</h2><div class="stage pot-stage">' + spud(cur, { gear: g, label: 'Your potato, ' + R[cur][1] }) +
      '<div><div class="pot-n">' + esc(R[cur][1]) + '</div><div class="sub">Form ' + (cur + 1) + ' of ' + R.length + ', level ' + li.level + '</div></div></div>';
    if (next) {
      var base = L.xpForLevel(R[cur][0]), goal = L.xpForLevel(next[0]);
      h += '<div><div class="kv"><span>Next form: <strong>' + esc(next[1]) + '</strong></span><span class="sub">level ' + next[0] + '</span></div>' +
        '<div class="meter slim" role="img" aria-label="' + Math.round(100 * (st.xp - base) / (goal - base)) + ' percent of the way to the next form" style="--v:' + (100 * (st.xp - base) / (goal - base)).toFixed(1) + '%"><i class="fill"></i></div>' +
        '<p class="sub">' + fmt(goal - st.xp) + ' XP to go.</p></div>';
    } else h += '<p>Final form. You became the logo.</p>';
    h += '<div class="forms">' + R.map(function (r, i) {
      var got = i <= cur;
      return '<div class="pform' + (i === cur ? ' cur' : '') + (got ? '' : ' lock') + '">' + spud(i, { cls: got ? '' : 'locked', gear: i === cur ? g : null }) +
        '<b>' + esc(r[1]) + '</b><span>' + (i === cur ? 'You are here' : got ? 'Level ' + r[0] : 'Level ' + r[0]) + '</span></div>';
    }).join('') + '</div>';
    h += '<h3>Gear</h3><div class="badges">' + L.gear(st).map(function (x) {
      return '<div class="badge' + (x.earned ? ' got' : '') + '"><b>' + esc(x.name) + '</b><span>' + (x.earned ? 'Wearing it' : esc(x.how)) + '</span></div>';
    }).join('') + '</div><button class="btn" data-act="sheet-close">Done</button>';
    openSheet(h);
  }

  // Tell the person the moment a quest flips to done, whichever screen they are on.
  function questState() {
    var d = L.dayOf(S, today()), view = clone(d);
    if (!view.t) view.t = L.dayTarget(targetsNow());
    return L.questsFor(view);
  }
  function questNews(silent) {
    var q = questState(), now = {}, fresh = [];
    q.list.forEach(function (x) { if (x.done) now[x.id] = 1; });
    if (ui.qSeen && ui.qSeen.date === today()) Object.keys(now).forEach(function (id) { if (!ui.qSeen.ids[id]) fresh.push(id); });
    ui.qSeen = { date: today(), ids: now };
    var news = { list: q.list.filter(function (x) { return fresh.indexOf(x.id) >= 0; }), sweep: q.sweep && fresh.length > 0 };
    fresh.forEach(function (id) { ui.qPop[id] = 1; });
    if (fresh.length && !silent) toast(news.sweep ? 'All three quests done. +' + (25 * fresh.length + 25) + ' XP.' : 'Quest done. +' + 25 * fresh.length + ' XP.');
    return news;
  }
  function questLines(news) {
    if (!news || !news.list.length) return '';
    return news.list.map(function (x) { return '<div><span>Quest: ' + esc(x.text) + '</span><b>+25</b></div>'; }).join('') +
      (news.sweep ? '<div><span>All three quests today</span><b>+25</b></div>' : '');
  }

  // Hitting the weekly goal banks a rest-day pass (two at most). A pass covers a missed day so the streak survives.
  function awardPass() {
    var mon = L.mondayOf(today()), p = S.profile;
    if (L.weekXP(S, mon) >= (p.weeklyGoal || 1000) && p.passWeeks.indexOf(mon) < 0) {
      p.passWeeks = p.passWeeks.concat([mon]).slice(-12);
      if (p.passes < 2) { p.passes++; toast('Weekly goal hit. Rest-day pass banked.'); } else toast('Weekly goal hit. Bar loaded.');
      markProfile();
    }
  }
  function spendPasses() {
    var gap = L.passGap(S, today());
    if (!gap || !gap.length || gap.length > S.profile.passes) return false;
    gap.forEach(function (d) { getDay(d).pass = true; });
    S.profile.passes -= gap.length; markProfile();
    toast('Used ' + passWord(gap.length) + '. Streak safe.');
    return true;
  }
  function closeDay(date, auto) {
    var d = markDay(date), tot = L.dayTotals(d), sc = L.closeScore(tot, d.t);
    d.closed = { kcal: tot.kcal, protein: tot.protein, calXP: sc.calXP, proXP: sc.proXP, band: sc.band, at: Date.now(), auto: !!auto };
    return d.closed;
  }
  // Runs at launch and at midnight: close out past days that have food, and spend passes.
  function maintenance() {
    var t = today(), changed = false;
    for (var i = 1; i <= 30; i++) {
      var d = L.addDays(t, -i), x = S.days[d];
      if (x && x.food.length && !x.closed) { closeDay(d, true); changed = true; }
    }
    if (spendPasses()) changed = true;
    if (changed) saveMirror();
    ui.lastLevel = level();
    syncGear(true);
    questNews();
    render();
    maybeRecap();
  }

  // ------------------------------------------------------------------ status and backups
  function paintSync() {
    var el = $('sync'); if (!el) return;
    el.textContent = saveFailed ? 'Could not save. Storage is full or blocked.' : 'Saved on this phone';
  }
  function backupData() { return { app: 'jacked-potato', v: 1, exportedAt: new Date().toISOString(), profile: S.profile, days: S.days }; }
  function saveBackup() {
    var name = 'jacked-potato-backup-' + today() + '.json', text = JSON.stringify(backupData());
    var done = function () { lsSet(LSK.backupAt, Date.now()); render(); toast('Backup saved.'); };
    var download = function () {
      var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000); done();
    };
    try {
      var file = new File([text], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Jacked Potato backup' }).then(done, function (e) { if (!e || e.name !== 'AbortError') download(); });
        return;
      }
    } catch (e) { /* no share sheet here */ }
    download();
  }
  var pendingRestore = null;
  function readBackup(file) {
    var r = new FileReader();
    r.onerror = function () { toast('Could not read that file.'); };
    r.onload = function () {
      var d = null;
      try { d = JSON.parse(String(r.result)); } catch (e) { d = null; }
      if (!d || (d.app !== 'jacked-potato' && d.app !== 'load-the-bar') || typeof d.profile !== 'object' || !d.profile || typeof d.days !== 'object' || !d.days) { toast('That is not a Jacked Potato backup.'); return; }
      pendingRestore = d;
      var n = Object.keys(d.days).length, when = d.exportedAt ? niceDate(L.dstr(new Date(d.exportedAt))) : 'an unknown date';
      openSheet('<h2>Restore this backup?</h2><p>It was saved on ' + esc(when) + ' and holds ' + plural(n, 'day') + ' of logs. Everything on this phone now is replaced by it.</p>' +
        '<div class="row-btn"><button class="btn" data-act="restore-yes">Replace with the backup</button><button class="btn ghost" data-act="sheet-close">Cancel</button></div>', function () { pendingRestore = null; });
    };
    r.readAsText(file);
  }
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; }

  // ------------------------------------------------------------------ small UI helpers
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
  }
  function openSheet(html, onClose) {
    var s = $('sheet');
    s.innerHTML = '<div class="sheet-body" role="dialog" aria-modal="true">' + html + '</div>';
    s.hidden = false; ui.sheetClose = onClose || null;
    var f = s.querySelector('[autofocus], button, input, select'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
  }
  function closeSheet() {
    var s = $('sheet'), cb = ui.sheetClose;
    s.hidden = true; s.innerHTML = ''; ui.sheetClose = null;
    if (cb) cb();
  }
  function audio() {
    if (!S.profile.sound) return null;
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      var ac = audio.ac || (audio.ac = new AC());
      if (ac.state === 'suspended' && ac.resume) ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function tone(ac, type, freq, at, peak, len) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g); g.connect(ac.destination); o.start(at); o.stop(at + len + 0.05);
  }
  // Must be called from a tap. delay (seconds) lets the sound land when the plate does.
  function clank(delay) {
    var ac = audio();
    if (ac) { try { var t = ac.currentTime + (delay || 0); [[196, .2, .5], [392, .22, .4], [1174, .12, .3], [2217, .07, .24], [3520, .04, .18]].forEach(function (p, i) { tone(ac, i < 2 ? 'sine' : 'triangle', p[0], t, p[1], p[2]); }); } catch (e) { /* no audio here */ } }
    try { if (navigator.vibrate) setTimeout(function () { navigator.vibrate(40); }, (delay || 0) * 1000); } catch (e2) { /* no vibration here */ }
  }
  function chime(delay) {
    var ac = audio(); if (!ac) return;
    try { var t = ac.currentTime + (delay || 0); [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(ac, 'triangle', f, t + i * 0.11, 0.14, 0.32); }); } catch (e) { /* no audio here */ }
  }
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function tween(el, from, to, ms, write) {
    if (!el) return;
    if (calm() || from === to) { write(el, to); return; }
    var t0 = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      write(el, Math.round(from + (to - from) * e));
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    })(t0);
  }
  // Chalk dust where the plate meets the stack.
  function puff(canvas, x, y, spread) {
    if (!canvas || calm()) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight, c = canvas.getContext('2d'), P = [];
    canvas.width = w * dpr; canvas.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (var i = 0; i < 54; i++) {
      var up = Math.random() < 0.5 ? -1 : 1, v = 30 + Math.random() * 150;
      P.push({ x: x + (Math.random() - 0.5) * 6, y: y + up * spread * (0.55 + Math.random() * 0.5), vx: (Math.random() - 0.35) * v, vy: up * v * (0.3 + Math.random() * 0.6), r: 0.8 + Math.random() * 2.8, life: 0.45 + Math.random() * 0.55 });
    }
    var t0 = performance.now(), last = t0;
    (function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000), el = (now - t0) / 1000, alive = false; last = now;
      c.clearRect(0, 0, w, h);
      P.forEach(function (p) {
        if (el > p.life) return; alive = true;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 220 * dt; p.vx *= 0.98;
        c.globalAlpha = 0.8 * (1 - el / p.life); c.fillStyle = '#F2F3F4'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.2832); c.fill();
      });
      if (alive && canvas.isConnected) requestAnimationFrame(frame); else c.clearRect(0, 0, w, h);
    })(t0);
  }
  function chip(size, pressed, extra, attrs) {
    var z = Plan.SIZES[size];
    return '<button class="chip pl-' + z.plate + '" ' + (attrs || '') + (pressed == null ? '' : ' aria-pressed="' + (pressed ? 'true' : 'false') + '"') + '>' +
      '<i class="disc"></i>' + z.label + (extra ? ' <span class="xp">' + extra + '</span>' : '') + '</button>';
  }

  // ------------------------------------------------------------------ Today
  // The week's bar. o.big draws the close-up used in the reward; o.dropId is the plate that slides on.
  function barSVG(mon, o) {
    o = o || {};
    var plates = [], sc = o.big ? 1.8 : 1;
    L.weekDates(mon).forEach(function (d) {
      var x = S.days[d]; if (!x) return;
      x.workouts.forEach(function (w) {
        var z = Plan.SIZES[w.size] || Plan.SIZES.s15;
        plates.push({ cls: z.plate, w: z.w * sc, h: z.h * sc, id: w.id });
      });
      if (x.closed && x.closed.calXP === 60) plates.push({ cls: 'steel', w: 5 * sc, h: 28 * sc, id: 'c' + d });
    });
    var W = 340, H = o.big ? 190 : 104, cy = H / 2, x0 = o.big ? 66 : 60, room = W - x0 - 20, total = 0, gap = 2;
    plates.forEach(function (p) { total += p.w + gap; });
    var k = Math.min(1, room / Math.max(1, total)), x = x0, out = '';
    out += '<rect class="metal" x="0" y="' + (cy - 4 * sc) + '" width="' + (x0 - 14) + '" height="' + 8 * sc + '"/>';
    out += '<rect class="metal2" x="' + (x0 - 16) + '" y="' + (cy - 14 * sc) + '" width="13" height="' + 28 * sc + '" rx="2"/>';
    out += '<rect class="metal" x="' + (x0 - 4) + '" y="' + (cy - 7 * sc) + '" width="' + (W - x0) + '" height="' + 14 * sc + '" rx="2"/>';
    out += '<rect class="metal2" x="' + (W - 8) + '" y="' + (cy - 8 * sc) + '" width="5" height="' + 16 * sc + '" rx="1.5"/>';
    if (!plates.length) {
      out += '<rect class="ghost" x="' + x0 + '" y="' + (cy - 41) + '" width="17" height="82" rx="3"/>';
      out += '<text x="' + (x0 + 28) + '" y="' + (cy - 20) + '">Empty bar. Your first plate goes here.</text>';
    }
    ui.drop = null;
    plates.forEach(function (p) {
      var w = Math.max(3, p.w * k), mark = '';
      if (o.dropId && p.id === o.dropId) { mark = ' drop'; ui.drop = { x: x, h: p.h, W: W, H: H }; }
      else if (!o.dropId && p.id === ui.newPlateId) mark = ' new';
      out += '<rect class="plate pl-' + p.cls + mark + '" x="' + x.toFixed(1) + '" y="' + (cy - p.h / 2) + '" width="' + w.toFixed(1) + '" height="' + p.h + '" rx="' + (o.big ? 5 : 3) + '"/>';
      if (w > 7) out += '<rect class="shine' + mark + '" x="' + (x + 2 * sc).toFixed(1) + '" y="' + (cy - p.h / 2 + 4 * sc) + '" width="' + 2 * sc + '" height="' + (p.h - 8 * sc) + '" rx="' + sc + '"/>';
      x += w + gap * k;
    });
    var n = plates.length;
    return '<svg class="bar-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.label || 'This week\'s bar') + ': ' + (n ? plural(n, 'plate') + ' loaded' : 'empty') + '"><g' + (o.dropId ? ' class="dip"' : '') + '>' + out + '</g></svg>';
  }
  function renderHero() {
    var t = today(), mon = L.mondayOf(t), li = L.levelInfo(L.totalXP(S)), wk = L.weekXP(S, mon), goal = S.profile.weeklyGoal || 1000;
    var st = L.streak(S, t), activeToday = L.isActive(S.days[t]), left = 7 - L.dow(t), p = S.profile;
    var streakNote = st > 0 && !activeToday ? 'Train or close out food today to keep it.' : (p.passes ? passWord(p.passes) + ' banked' : '');
    var wkNote = wk >= goal ? 'Bar loaded. Everything from here is extra.' : fmt(goal - wk) + ' to go, ' + (left === 1 ? 'today is the last day' : left + ' days left');
    var on = 0, pips = '';
    for (var i = 6; i >= 0; i--) {
      var pd = L.addDays(t, -i), act = L.isActive(S.days[pd]);
      if (act) on++;
      pips += '<i class="' + (act ? 'on' : i === 0 ? 'wait' : '') + '"></i>';
    }
    pips = '<div class="pips" role="img" aria-label="Active on ' + on + ' of the last 7 days">' + pips + '</div>';
    var from = ui.shownWk == null ? wk : ui.shownWk; ui.shownWk = wk;
    $('hero').innerHTML =
      '<div class="hero-top">' +
        '<button class="hero-spud" data-act="potato" aria-label="Your potato: ' + esc(L.rankTitle(li.level)) + '. See every form.">' + spud(L.rankIndex(li.level), { gear: gearNow() }) + '</button>' +
        '<div class="hero-lvl"><div class="lvl-n">Level ' + li.level + '</div><div class="lvl-t">' + esc(L.rankTitle(li.level)) + '</div>' +
          '<div class="lvl-bar" role="img" aria-label="' + li.into + ' of ' + li.need + ' XP toward the next level"><i style="width:' + (100 * li.into / li.need).toFixed(1) + '%"></i></div>' +
          '<div class="lvl-s">' + fmt(li.need - li.into) + ' XP to level ' + (li.level + 1) + '</div></div>' +
        '<div class="streak"><div class="streak-n">' + st + '</div><div class="streak-t">day streak</div>' + pips + (streakNote ? '<div class="streak-s">' + streakNote + '</div>' : '') + '</div>' +
      '</div>' +
      '<div class="bar-wrap">' + barSVG(mon) + '</div>' +
      '<div class="wk"><span class="wk-n" id="wkN">' + fmt(wk) + '</span> of ' + fmt(goal) + ' XP this week</div>' +
      '<div class="wk-meter" role="img" aria-label="' + Math.min(100, Math.round(100 * wk / goal)) + ' percent of the weekly goal"><i style="width:' + Math.min(100, 100 * wk / goal).toFixed(1) + '%"></i></div>' +
      '<div class="sub">' + wkNote + '</div>';
    if (from !== wk) tween($('wkN'), from, wk, 700, function (el, v) { el.textContent = fmt(v); });
  }
  function profileReady() { return !!targetsNow(); }
  function renderSetup() {
    var el = $('setupCard');
    if (profileReady()) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = '<div class="card"><h2>Set your numbers</h2><p>Add your height and weight to get a daily calorie range, a protein target and a weight projection. It takes about 20 seconds.</p>' +
      '<button class="btn" data-act="setup">Set up</button></div>';
  }
  function countDone(a) { var n = 0; for (var k in a.done) a.done[k].forEach(function (v) { if (v) n++; }); return n; }
  function renderNext() {
    var el = $('nextUp'), a = ui.active;
    if (a) {
      var s = Plan.buildSession(a.type, a.size, S.profile.tiers, a.variant);
      el.innerHTML = '<div class="card next resume"><h2>' + esc(s.title) + ' in progress</h2><p>' + countDone(a) + ' of ' + s.totalSets + ' sets done.</p>' +
        '<button class="btn" data-act="resume">Resume workout</button></div>';
      return;
    }
    var rec = L.recommend(S, today()), T = Plan.TYPES[rec.type];
    var size = ui.pick && T.sizes.indexOf(ui.pick) >= 0 ? ui.pick : rec.size, z = Plan.SIZES[size];
    el.innerHTML = '<div class="card next pl-' + z.plate + '"><h2>Next up: ' + esc(T.title) + '</h2><p>' + esc(rec.why) + '</p>' +
      '<div class="chips" role="group" aria-label="Session length">' + T.sizes.map(function (id) { return chip(id, id === size, '', 'data-act="pick" data-size="' + id + '"'); }).join('') + '</div>' +
      '<button class="btn" data-act="start" data-type="' + rec.type + '" data-size="' + size + '" data-variant="' + rec.variant + '">Start ' + z.label + ' for ' + z.xp + ' XP</button>' +
      '<button class="link" data-act="tab" data-tab="train">Pick a different session</button></div>';
  }
  function renderWeek() {
    var t = today(), mon = L.mondayOf(t);
    $('weekStrip').innerHTML = L.weekDates(mon).map(function (d, i) {
      var x = S.days[d] || L.emptyDay(d), past = d < t, isT = d === t, label, cls = '';
      if (past) label = x.workouts.length ? 'Trained' : x.closed ? 'Logged' : x.pass ? 'Pass' : 'Rest';
      else { var av = x.avail || 'open'; label = av === 'open' ? 'Open' : av === 'tight' ? 'Tight' : 'Off'; cls = av; }
      var dots = x.workouts.map(function (w) { return '<i class="disc pl-' + (Plan.SIZES[w.size] || Plan.SIZES.s15).plate + '"></i>'; }).join('');
      return '<button class="wd' + (isT ? ' is-today' : '') + (past ? ' is-past' : '') + '" data-act="avail" data-date="' + d + '"' + (past ? ' disabled' : '') +
        ' aria-label="' + WD[i] + ' ' + niceDate(d) + ', ' + label + (x.workouts.length ? ', ' + plural(x.workouts.length, 'workout') : '') + '">' +
        '<span class="wd-l">' + WD[i] + '</span><span class="wd-d">' + L.parseD(d).getDate() + '</span><span class="wd-s ' + cls + '">' + label + '</span><span class="wd-p">' + dots + '</span></button>';
    }).join('');
  }
  function renderQuests() {
    var q = questState(), t = targetsNow(), pop = ui.qPop; ui.qPop = {};
    $('quests').innerHTML = q.list.map(function (x) {
      var text = x.id === 'protein' && t ? x.text + ' (' + t.protein + ' g)' : x.text;
      return '<li class="q' + (x.done ? ' done' : '') + (pop[x.id] ? ' pop' : '') + '"><span class="q-c" aria-hidden="true"></span><span class="q-t">' + esc(text) + (x.done ? ' <span class="sub">done</span>' : '') + '</span><span class="q-x">+25</span></li>';
    }).join('');
    $('questsSub').textContent = q.sweep ? 'All three done. 100 XP from quests today.' : '25 XP each. All three: another 25.';
  }
  function bandText(tot, t) {
    if (!t) return '';
    var b = L.band(t), lo = b.lo, hi = b.hi;
    if (tot.kcal < lo) return fmt(lo - tot.kcal) + ' kcal until you reach your range';
    if (tot.kcal <= hi) return 'Inside your range. ' + fmt(hi - tot.kcal) + ' kcal of room left.';
    return fmt(tot.kcal - hi) + ' kcal over your range';
  }
  function meterHTML(val, t) {
    var max = t.kcal * 1.3, b = L.band(t);
    return '<div class="meter" role="img" aria-label="' + fmt(val) + ' of ' + fmt(t.kcal) + ' calories" style="--v:' + Math.min(100, 100 * val / max).toFixed(1) + '%;--lo:' + (100 * b.lo / max).toFixed(1) + '%;--hi:' + (100 * b.hi / max).toFixed(1) + '%"><i class="fill"></i><i class="band"></i></div>';
  }
  function dayT(date) {
    var d = L.dayOf(S, date);
    if (d.t) return d.t;
    return L.dayTarget(L.targets(S.profile, L.currentWeight(S, date)));
  }
  function renderFuelMini() {
    var date = today(), d = L.dayOf(S, date), tot = L.dayTotals(d), t = dayT(date), h = '<h2>Fuel today</h2>';
    if (t) {
      h += '<div><div class="kv"><span><b>' + fmt(tot.kcal) + '</b> kcal eaten</span><span class="sub">range ' + fmt(L.band(t).lo) + ' to ' + fmt(L.band(t).hi) + '</span></div>' + meterHTML(tot.kcal, t) +
        '<div class="sub">' + (d.closed ? 'Closed out for ' + (d.closed.calXP + d.closed.proXP) + ' XP.' : bandText(tot, t)) + '</div></div>' +
        '<div><div class="kv"><span><b>' + fmt(tot.protein) + '</b> g protein</span><span class="sub">target ' + t.protein + ' g</span></div>' +
        '<div class="meter slim" role="img" aria-label="' + tot.protein + ' of ' + t.protein + ' grams of protein" style="--v:' + Math.min(100, 100 * tot.protein / t.protein).toFixed(1) + '%"><i class="fill"></i></div></div>';
    } else {
      h += '<p><b>' + fmt(tot.kcal) + '</b> kcal and <b>' + fmt(tot.protein) + '</b> g protein logged. Set your numbers to get a daily range.</p>';
    }
    h += '<div class="row-btn"><button class="btn" data-act="tab" data-tab="fuel">Log food</button>' +
      (d.closed ? '' : '<button class="btn ghost" data-act="close-day" data-date="' + date + '"' + (tot.entries ? '' : ' disabled') + '>Close out today</button>') + '</div>';
    $('fuelMini').innerHTML = h;
  }
  function renderInstall() {
    var el = $('installCard'), show = !isStandalone() && !lsGet(LSK.hint);
    el.hidden = !show;
    el.innerHTML = show ? '<div class="card"><h2>Put it on your Home Screen</h2><p>On iPhone, open this page in Safari, tap Share, then Add to Home Screen. On Android, use the browser menu and choose Install app or Add to Home screen.</p>' +
      '<p class="sub">Do this before you set anything up. The Home Screen app keeps its own data, separate from this browser tab.</p><button class="link" data-act="install-dismiss">Hide this</button></div>' : '';
  }
  function renderToday() { renderInstall(); renderHero(); renderSetup(); renderNext(); renderWeek(); renderQuests(); renderFuelMini(); }

  // ------------------------------------------------------------------ Train
  function renderTrain() {
    var counts = {}, mon = L.mondayOf(today());
    L.weekDates(mon).forEach(function (d) { var x = S.days[d]; if (x) x.workouts.forEach(function (w) { counts[w.type] = (counts[w.type] || 0) + 1; }); });
    var variant = L.diffDays('2026-01-05', today());
    $('trainList').innerHTML = '<div class="card act-card"><div><h2 style="font-size:26px">Did something else?</h2></div><p>Log a walk, ride, swim, class or game. It earns a plate for its minutes and counts toward your streak.</p>' +
      '<button class="btn ghost" data-act="act-log">Log an activity</button></div>' + Plan.TYPE_ORDER.map(function (type) {
      var T = Plan.TYPES[type], n = counts[type] || 0;
      return '<div class="card t-card"><div><h2>' + esc(T.title) + '</h2><div class="t-meta">' + (n ? plural(n, 'session') + ' this week' : 'Not yet this week') + '</div></div><p>' + esc(T.blurb) + '</p>' +
        '<div class="chips">' + T.sizes.map(function (id) { return chip(id, null, '+' + Plan.SIZES[id].xp, 'data-act="start" data-type="' + type + '" data-size="' + id + '" data-variant="' + variant + '" aria-label="Start ' + T.title + ', ' + Plan.SIZES[id].label + ', ' + Plan.SIZES[id].xp + ' XP"'); }).join('') + '</div></div>';
    }).join('');
  }

  // ------------------------------------------------------------------ Activities you log yourself
  var EFFORT = ['Easy', 'Steady', 'Hard'];
  function actTitle(v) { var d = L.actDef(v.act); return d.kind === 'walk' ? (v.incline > 0 ? 'Incline walk' : 'Walk') : d.named ? (v.name || 'Activity') : d.name; }
  function actDetail(x) {
    if (x.mph != null) return x.mph + ' mph' + (x.incline > 0 ? ' at ' + x.incline + '%' : '');
    return x.effort != null ? EFFORT[x.effort].toLowerCase() + ' effort' : '';
  }
  function activitySheet() {
    var last = S.profile.lastAct || {}, id = S.profile.lastActId && L.actDef(S.profile.lastActId) ? S.profile.lastActId : 'walk';
    openSheet('<h2>Log an activity</h2><p class="sub">For anything outside the built-in sessions. Enter it after you finish.</p><form class="form" id="actForm" novalidate>' +
      '<div><label for="acKind">Activity</label><select id="acKind">' + L.acts.map(function (a) { return '<option value="' + a.id + '"' + (a.id === id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></div>' +
      '<div id="acNameF"><label for="acName">What was it?</label><input id="acName" type="text" maxlength="40" autocomplete="off"></div>' +
      '<div><label for="acMins">Minutes</label><input id="acMins" type="number" inputmode="numeric" min="5" max="300" step="1"></div>' +
      '<div class="row2" id="acWalkF"><div><label for="acMph">Speed, mph</label><input id="acMph" type="number" inputmode="decimal" min="0.5" max="12" step="0.1"></div><div><label for="acInc">Incline, %</label><input id="acInc" type="number" inputmode="decimal" min="0" max="40" step="0.5"></div></div>' +
      '<div id="acEffF"><label id="acEffL">Effort</label><div class="seg" role="group" aria-labelledby="acEffL">' + EFFORT.map(function (e, i) { return '<button type="button" data-act="act-eff" data-v="' + i + '" aria-pressed="false">' + e + '</button>'; }).join('') + '</div>' +
      '<p class="sub" style="margin-top:6px">Steady means you could talk in full sentences but would rather not.</p></div>' +
      '<p id="acPreview" class="sub" role="status"></p><p id="acErr" class="err" role="alert" hidden></p>' +
      '<div class="row-btn"><button class="btn" type="submit">Log it</button><button class="btn ghost" type="button" data-act="sheet-close">Cancel</button></div></form>');
    fillActivity(last[id]);
  }
  // Put the numbers from the last time this activity was logged into the form.
  function fillActivity(prev) {
    var f = $('actForm'); if (!f) return;
    var d = L.actDef($('acKind').value), walk = d.kind === 'walk';
    prev = prev || (S.profile.lastAct || {})[d.id] || {};
    $('acWalkF').hidden = !walk; $('acEffF').hidden = walk; $('acNameF').hidden = !d.named;
    $('acMins').value = prev.mins || ''; $('acMph').value = prev.mph != null ? prev.mph : ''; $('acInc').value = prev.incline != null ? prev.incline : ''; $('acName').value = prev.name || '';
    f.dataset.eff = prev.effort != null ? prev.effort : 1;
    Array.prototype.forEach.call(f.querySelectorAll('[data-act="act-eff"]'), function (b) { b.setAttribute('aria-pressed', b.dataset.v === String(f.dataset.eff) ? 'true' : 'false'); });
    previewActivity();
  }
  function readActivity() {
    var f = $('actForm'), n = function (id) { var x = parseFloat($(id).value); return isNaN(x) ? null : x; }, d = L.actDef($('acKind').value);
    var v = { act: d.id, mins: n('acMins') == null ? null : Math.round(n('acMins')) };
    if (d.kind === 'walk') { v.mph = n('acMph'); v.incline = n('acInc') == null ? 0 : n('acInc'); } else v.effort = +f.dataset.eff;
    if (d.named) v.name = $('acName').value.trim().slice(0, 40);
    return v;
  }
  function checkActivity(v) {
    var d = L.actDef(v.act);
    if (d.named && !v.name) return 'Give it a name.';
    if (!(v.mins >= 5 && v.mins <= 300)) return 'Enter the minutes, from 5 to 300.';
    if (d.kind === 'walk' && !(v.mph >= 0.5 && v.mph <= 12)) return 'Enter the speed in mph, from 0.5 to 12.';
    if (d.kind === 'walk' && !(v.incline >= 0 && v.incline <= 40)) return 'Enter the incline as a percent, from 0 to 40.';
    return '';
  }
  function previewActivity() {
    var el = $('acPreview'); if (!el) return;
    var v = readActivity();
    $('acErr').hidden = true;
    if (checkActivity(v)) { el.textContent = L.actDef(v.act).kind === 'walk' ? 'Fill in minutes and speed to see what it is worth.' : 'Fill in the minutes to see what it is worth.'; return; }
    var c = L.activityCalc(v, weightNow()), z = Plan.SIZES[c.size];
    el.textContent = PLATE_NAME[z.plate] + ', ' + z.xp + ' XP before bonuses. About ' + fmt(c.kcal) + ' kcal' +
      (c.dist != null ? ', ' + c.dist + ' miles' + (c.climb > 0 ? ' and ' + fmt(c.climb) + ' ft of climb' : '') : '') + '.' +
      (c.climb > 0 ? ' Holding the rails makes it easier than these numbers say.' : '') + (weightNow() ? '' : ' Calories assume 200 lb until you log your weight.');
  }
  function saveActivity() {
    var v = readActivity(), err = checkActivity(v);
    $('acErr').hidden = !err; $('acErr').textContent = err;
    if (err) return;
    var d = L.actDef(v.act), c = L.activityCalc(v, weightNow());
    var t = today(), mon = L.mondayOf(t), before = level(), wkBefore = L.weekXP(S, mon), r = L.workoutXP(c.size, 1, 1, L.streak(S, t), Math.random());
    var past = L.activityIndex(S)[v.act] || [];
    var rec = { id: newId(), type: d.type, size: c.size, title: actTitle(v), xp: r.total, sets: 0, setsTotal: 0, mins: v.mins, kcal: c.kcal, feel: null, at: Date.now(), act: v.act };
    if (d.kind === 'walk') { rec.mph = v.mph; rec.incline = v.incline; rec.dist = c.dist; rec.climb = c.climb; } else rec.effort = v.effort;
    r.notes = [];
    if (c.dist != null) r.notes.push(c.dist + ' miles' + (c.climb > 0 ? ', ' + fmt(c.climb) + ' ft climbed' : ''));
    r.notes.push('About ' + fmt(c.kcal) + ' kcal');
    if (past.length) {
      if (c.climb > 0 && c.climb > Math.max.apply(null, past.map(function (x) { return x.climb || 0; }))) r.notes.push('Your biggest climb yet');
      else if (v.mins > Math.max.apply(null, past.map(function (x) { return x.mins; }))) r.notes.push('Your longest one yet');
    }
    markDay(t).workouts.push(rec);
    var la = S.profile.lastAct || (S.profile.lastAct = {});
    la[v.act] = { mins: v.mins, mph: v.mph, incline: v.incline, effort: v.effort, name: v.name };
    S.profile.lastActId = v.act; markProfile();
    closeSheet();
    ui.tab = 'today'; ui.pick = null; ui.pendingPlate = rec.id;
    commit({ quiet: true });
    var after = level();
    clank(calm() ? 0 : 0.42);
    if (after > before) chime(calm() ? 0.2 : 1.5);
    showReward(rec, r, { title: rec.title }, mon, wkBefore, after > before ? after : 0, ui.news, before);
  }
  function activityCard() {
    var idx = L.activityIndex(S), ids = Object.keys(idx);
    if (!ids.length) return '';
    var mon = L.mondayOf(today()), wkMins = 0, climb = 0;
    ids.forEach(function (id) { idx[id].forEach(function (x) { climb += x.climb || 0; if (x.date >= mon) wkMins += x.mins; }); });
    ids.sort(function (a, b) { var x = idx[a][idx[a].length - 1], y = idx[b][idx[b].length - 1]; return x.date < y.date ? 1 : x.date > y.date ? -1 : y.at - x.at; });
    return '<div class="card"><h2>Cardio and other activity</h2><p class="sub">' + fmt(wkMins) + ' min this week' +
      (climb > 0 ? '. ' + fmt(climb) + ' ft climbed in total, ' + (climb / 1454 >= 1 ? (climb / 1454).toFixed(1) + ' Empire State Buildings' : Math.round(100 * climb / 1454) + '% of the Empire State Building') : '') + '.</p>' +
      '<div class="lift-list">' + ids.map(function (id) {
        var ss = idx[id], last = ss[ss.length - 1], d = L.actDef(id);
        return '<button class="lift" data-act="act-open" data-id="' + id + '"><span class="lift-a"><b>' + esc(d.named ? 'Other activities' : d.kind === 'walk' ? 'Walks' : d.name) + '</b>' +
          '<span class="sub">' + niceDate(last.date) + ', ' + plural(ss.length, 'session') + '</span></span>' +
          '<span class="lift-b"><b>' + last.mins + ' min</b><span class="sub">' + esc(actDetail(last) || last.title) + '</span></span></button>';
      }).join('') + '</div><button class="btn ghost" data-act="act-log">Log an activity</button></div>';
  }
  function activityHistory(id) {
    var ss = L.activityIndex(S)[id], d = L.actDef(id);
    if (!ss || !ss.length) { closeSheet(); render(); return; }
    var walk = d.kind === 'walk', useClimb = walk && ss.some(function (x) { return x.climb > 0; }), tot = 0, best = 0;
    ss.forEach(function (x) { tot += x.mins; best = Math.max(best, useClimb ? (x.climb || 0) : x.mins); });
    var h = '<h2>' + esc(d.named ? 'Other activities' : walk ? 'Walks' : d.name) + '</h2>' +
      '<div class="lift-top"><div><span class="sub">' + (useClimb ? 'Biggest climb' : 'Longest') + '</span><b>' + fmt(best) + (useClimb ? ' ft' : ' min') + '</b></div>' +
      '<div><span class="sub">Total time</span><b>' + fmt(tot) + ' min</b></div></div>';
    var se = { pts: ss.map(function (x) { return { v: useClimb ? (x.climb || 0) : x.mins, date: x.date, text: x.mins + ' min' + (actDetail(x) ? ', ' + actDetail(x) : '') }; }),
      note: useClimb ? 'Feet climbed each session: speed times incline times time.' : 'Minutes each session.' };
    if (ss.length >= 2) h += liftChart(se) + '<p class="sub">' + se.note + '</p>';
    h += '<table><thead><tr><th>Date</th><th>What</th><th>kcal</th><th><span class="vh">Remove</span></th></tr></thead><tbody>' + ss.slice().reverse().slice(0, 40).map(function (x) {
      return '<tr><td>' + niceDate(x.date) + '</td><td>' + esc((d.named ? x.title + ', ' : '') + x.mins + ' min' + (actDetail(x) ? ', ' + actDetail(x) : '') + (x.climb > 0 ? ', ' + fmt(x.climb) + ' ft' : '')) + '</td><td>' + fmt(x.kcal || 0) + '</td>' +
        '<td><button class="f-del" data-act="act-del" data-id="' + id + '" data-wid="' + esc(x.wid) + '" aria-label="Remove the entry from ' + niceDate(x.date) + '">&times;</button></td></tr>';
    }).join('') + '</tbody></table><div class="row-btn"><button class="btn" data-act="sheet-close">Done</button><button class="btn ghost" data-act="act-log">Log another</button></div>';
    openSheet(h);
  }
  function removeActivity(id, wid) {
    Object.keys(S.days).forEach(function (d) {
      var day = S.days[d], n = day.workouts.length;
      day.workouts = day.workouts.filter(function (w) { return !(w.id === wid && w.act); });
      if (day.workouts.length !== n) markDay(d);
    });
    commit({ quiet: true });
    activityHistory(id);
  }

  // ------------------------------------------------------------------ Workout player
  function persistActive() { lsSet(LSK.active, ui.active); }
  function activeSession() { var a = ui.active; return a ? Plan.buildSession(a.type, a.size, S.profile.tiers, a.variant) : null; }
  function startWorkout(type, size, variant) {
    if (ui.active) { showPlayer(); toast('Finish or discard this workout first.'); return; }
    if (!Plan.buildSession(type, size, S.profile.tiers, variant)) return;
    ui.active = { id: newId(), type: type, size: size, variant: variant || 0, startedAt: Date.now(), done: {}, log: {} };
    persistActive(); showPlayer();
  }
  // ---- set logging. a.log[key][i] = { w, r, t }: what was typed for set i, and the rung it was done on.
  function num(v, max) { var x = parseFloat(v); return isNaN(x) || x < 0 || x > max ? null : Math.round(x * 10) / 10; }
  function lidx() { if (!ui.lidx) ui.lidx = L.liftIndex(S); return ui.lidx; }
  function findItem(s, key) { var f = null; s.groups.forEach(function (g) { g.items.forEach(function (it) { if (it.key === key) f = it; }); }); return f; }
  function wText(w, mode) { return mode === 'assist' ? (w > 0 ? w + ' lb assist' : 'No assist') : mode === 'bw' ? (w > 0 ? '+' + w + ' lb' : 'Bodyweight') : (w > 0 ? w + ' lb' : ''); }
  function fmtSet(set, mode, unit) {
    var head = wText(set[0], mode), r = set[1];
    if (r == null) return head;
    return (head ? head + ' \u00d7 ' : '') + r + (unit === 'reps' ? (head ? '' : ' reps') : ' ' + unit);
  }
  function fmtSession(sets, mode, unit) {
    var w0 = sets[0][0];
    if (!sets.every(function (x) { return x[0] === w0; })) return sets.map(function (x) { return fmtSet(x, mode, unit); }).join(', ');
    var head = wText(w0, mode);
    if (sets.every(function (x) { return x[1] == null; })) return head + ', ' + plural(sets.length, 'set');
    return (head ? head + ' \u00d7 ' : '') + sets.map(function (x) { return x[1] == null ? '?' : x[1]; }).join(', ') + (unit === 'reps' ? (head ? '' : ' reps') : ' ' + unit);
  }
  // Grey numbers shown in an empty set: an earlier set today, else the same set last time.
  function hints(a, it) {
    var ss = lidx()[it.key + ':' + it.tier], prev = ss && ss.length ? ss[ss.length - 1] : null, log = a.log[it.key] || [], out = [];
    var carryW = '', carryR = '', lw = S.profile.lastW[it.key + ':' + it.tier];
    for (var i = 0; i < it.sets; i++) {
      var ps = prev ? (prev.sets[i] || prev.sets[prev.sets.length - 1]) : null;
      out.push({ w: carryW !== '' ? carryW : ps && ps[0] != null ? String(ps[0]) : lw ? String(lw) : '',
        r: ps && ps[1] != null ? String(ps[1]) : carryR });
      var e = log[i];
      if (e && e.w != null && e.w !== '') carryW = e.w;
      if (e && e.r != null && e.r !== '') carryR = e.r;
    }
    return out;
  }
  // Which of today's ticked sets beat everything before them. No history means no records: the first session sets the baseline.
  function recFlags(a, it) {
    var base = L.liftBest(lidx()[it.key + ':' + it.tier], it.mode), flags = [];
    if (!base) return flags;
    var run = base.score, log = a.log[it.key] || [], done = a.done[it.key] || [];
    for (var i = 0; i < it.sets; i++) {
      var e = log[i]; if (!done[i] || !e || (e.t != null && e.t !== it.tier)) continue;
      var sc = L.setScore([num(e.w, 1500), num(e.r, 500)], it.mode);
      if (sc != null && sc > run) { flags[i] = true; run = sc; }
    }
    return flags;
  }
  function repHint(it) { return it.reps.replace(/ each side| steps| sec/g, '').replace(' to ', '-'); }
  function colNames(it) {
    return { w: it.mode === 'assist' ? 'Assist, lb' : it.mode === 'bw' ? 'Added lb' : 'Weight, lb',
      r: (it.unit === 'steps' ? 'Steps' : it.unit === 'sec' ? 'Seconds' : 'Reps') + (it.side ? ', each side' : '') };
  }
  function lastLine(it) {
    var ss = lidx()[it.key + ':' + it.tier];
    if (!ss || !ss.length) return '<p class="ex-last">First time logging this one. Today sets your baseline.</p>';
    var last = ss[ss.length - 1], best = L.liftBest(ss, it.mode), txt = 'Last time, ' + niceDate(last.date) + ': ' + fmtSession(last.sets, it.mode, it.unit) + '.', nudge = '';
    if (best && ss.length > 1) txt += ' Best set: ' + fmtSet(best.set, it.mode, it.unit) + '.';
    if (it.top && last.sets.length >= Math.min(2, it.sets) && last.sets.every(function (x) { return x[1] >= it.top; })) {
      var w = last.sets[last.sets.length - 1][0];
      nudge = it.mode === 'load' && w > 0 ? 'Every set reached ' + it.top + '. Try ' + (Math.round((w + (w < 20 ? 2.5 : 5)) * 10) / 10) + ' lb today.'
        : it.mode === 'assist' && w > 0 ? 'Every set reached ' + it.top + '. Try a little less assistance today.'
        : it.mode === 'bw' ? 'Every set reached ' + it.top + '. Add a little weight, or tap Harder.' : '';
    }
    return '<p class="ex-last">' + esc(txt) + (nudge ? ' <b>' + esc(nudge) + '</b>' : '') + '</p>';
  }
  function setRows(a, it) {
    var log = a.log[it.key] || [], done = a.done[it.key] || [], hs = hints(a, it), fl = recFlags(a, it), c = colNames(it);
    var h = '<div class="srows"><div class="srow s-head" aria-hidden="true"><span></span><span>' + c.w + (it.mode === 'bw' ? ', optional' : '') + '</span><span>' + c.r + '</span><span></span></div>';
    for (var i = 0; i < it.sets; i++) {
      var e = log[i] || {}, on = !!done[i];
      h += '<div class="srow' + (on ? ' on' : '') + (fl[i] ? ' pr' : '') + '" data-key="' + it.key + '" data-i="' + i + '"><span class="s-n">' + (i + 1) + '</span>' +
        '<input type="number" inputmode="decimal" min="0" max="1500" step="any" data-f="w" aria-label="Set ' + (i + 1) + ', ' + c.w + '" value="' + esc(e.w || '') + '" placeholder="' + esc(hs[i].w || (it.mode === 'bw' ? '0' : 'lb')) + '">' +
        '<input type="number" inputmode="numeric" min="0" max="500" step="1" data-f="r" aria-label="Set ' + (i + 1) + ', ' + c.r + '" value="' + esc(e.r || '') + '" placeholder="' + esc(hs[i].r || repHint(it)) + '">' +
        '<button class="set" data-act="set" data-key="' + it.key + '" data-i="' + i + '" data-rest="' + it.rest + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="Set ' + (i + 1) + ' done">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button><span class="s-tag">Record</span></div>';
    }
    return h + '</div>';
  }
  // Refresh one exercise in place, so typing never loses focus.
  function paintEx(key) {
    var a = ui.active, s = activeSession(), it = s && findItem(s, key), sec = $('player').querySelector('.ex[data-key="' + key + '"]');
    if (!a || !it || !sec) return;
    var done = a.done[key] || [], n = 0;
    for (var j = 0; j < it.sets; j++) if (done[j]) n++;
    sec.classList.toggle('all-done', n >= it.sets);
    if (!it.weighted) return;
    var hs = hints(a, it), fl = recFlags(a, it), log = a.log[key] || [];
    Array.prototype.forEach.call(sec.querySelectorAll('.srow[data-i]'), function (row) {
      var i = +row.dataset.i, e = log[i] || {}, w = row.querySelector('[data-f="w"]'), r = row.querySelector('[data-f="r"]');
      if (document.activeElement !== w && w.value !== (e.w || '')) w.value = e.w || '';
      if (document.activeElement !== r && r.value !== (e.r || '')) r.value = e.r || '';
      w.placeholder = hs[i].w || (it.mode === 'bw' ? '0' : 'lb'); r.placeholder = hs[i].r || repHint(it);
      row.classList.toggle('on', !!done[i]); row.classList.toggle('pr', !!fl[i]);
      row.querySelector('.set').setAttribute('aria-pressed', done[i] ? 'true' : 'false');
    });
  }
  function showPlayer() { $('player').hidden = false; renderPlayer(); }
  function hidePlayer() { $('player').hidden = true; stopRest(); }
  function renderPlayer() {
    var a = ui.active, s = activeSession(), el = $('player');
    if (!a || !s) { hidePlayer(); return; }
    var body = el.querySelector('.p-body'), scroll = body ? body.scrollTop : 0, z = Plan.SIZES[a.size];
    var h = '<div class="p-head"><button class="back" data-act="p-min" aria-label="Back to the app and keep this workout">&#8592;</button>' +
      '<div style="flex:1;min-width:0"><div class="p-title">' + esc(s.title) + '</div><div class="p-sub pl-' + z.plate + '"><i class="disc"></i>' + z.label + ', ' + z.xp + ' XP</div></div>' +
      '<button class="link" data-act="p-quit">Discard</button></div><div class="p-body"><div class="p-in">';
    if (s.subtitle) h += '<p class="sub">' + esc(s.subtitle) + '</p>';
    if (s.groups.some(function (g) { return g.items.some(function (it) { return it.weighted; }); })) h += '<p class="sub">Type the weight and reps, then tick the set. Grey numbers are from last time: tick to keep them. For dumbbells, log the weight of one.</p>';
    s.groups.forEach(function (g) {
      if (!g.items.length) return;
      if (s.groups.length > 1) h += '<div class="p-group">' + esc(g.name) + '</div>';
      g.items.forEach(function (it) {
        var done = a.done[it.key] || [], all = done.filter(Boolean).length >= it.sets;
        h += '<section class="ex' + (all ? ' all-done' : '') + '" data-key="' + it.key + '"><div class="ex-h"><h3>' + esc(it.name) + '</h3><span class="ex-r">' + (it.sets > 1 ? it.sets + ' &times; ' : '') + esc(it.reps) + '</span></div>' +
          '<p class="ex-cue">' + esc(it.cue) + '</p>' + (it.note ? '<p class="ex-note">' + esc(it.note) + '</p>' : '');
        if (it.tierCount > 1) {
          h += '<div class="ex-row">';
          h += '<div class="tier"><button data-act="tier" data-key="' + it.key + '" data-d="-1"' + (it.tier === 0 ? ' disabled' : '') + '>Easier</button><span>' + (it.tier + 1) + ' of ' + it.tierCount + '</span><button data-act="tier" data-key="' + it.key + '" data-d="1"' + (it.tier >= it.tierCount - 1 ? ' disabled' : '') + '>Harder</button></div>';
          h += '</div>';
        }
        if (it.weighted) h += lastLine(it) + setRows(a, it) + '</section>';
        else {
          h += '<div class="sets" role="group" aria-label="Sets">';
          for (var i = 0; i < it.sets; i++) h += '<button class="set" data-act="set" data-key="' + it.key + '" data-i="' + i + '" data-rest="' + it.rest + '" aria-pressed="' + (done[i] ? 'true' : 'false') + '" aria-label="Set ' + (i + 1) + '">' + (i + 1) + '</button>';
          h += '</div></section>';
        }
      });
    });
    h += '</div></div><div class="p-foot"><div class="p-foot-in"><div class="p-line"><span id="pProg"></span><span class="rest" id="pRest" hidden><span id="pRestT"></span><button data-act="rest-skip">Skip</button></span></div>' +
      '<button class="btn" data-act="finish">Finish and load the plate</button></div></div>';
    el.innerHTML = h;
    el.querySelector('.p-body').scrollTop = scroll;
    paintProgress();
  }
  function paintProgress() {
    var a = ui.active, s = activeSession(); if (!a || !s || !$('pProg')) return;
    $('pProg').textContent = countDone(a) + ' of ' + s.totalSets + ' sets';
  }
  function tickRest() {
    var el = $('pRest'); if (!ui.rest || !el) return;
    var left = Math.ceil((ui.rest.end - Date.now()) / 1000);
    if (left <= 0) { stopRest(); try { if (navigator.vibrate) navigator.vibrate([60, 60, 60]); } catch (e) { /* ignore */ } return; }
    el.hidden = false; $('pRestT').textContent = 'Rest ' + Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + (left % 60);
  }
  function startRest(sec) { stopRest(); ui.rest = { end: Date.now() + sec * 1000, timer: setInterval(tickRest, 250) }; tickRest(); }
  function stopRest() { if (ui.rest) clearInterval(ui.rest.timer); ui.rest = null; var el = $('pRest'); if (el) el.hidden = true; }
  function toggleSet(btn) {
    var a = ui.active, s = activeSession(); if (!a || !s) return;
    var key = btn.dataset.key, i = +btn.dataset.i, it = findItem(s, key), arr = a.done[key] || (a.done[key] = []);
    if (!it) return;
    var was = it.weighted ? recFlags(a, it) : [];
    arr[i] = !arr[i];
    btn.setAttribute('aria-pressed', arr[i] ? 'true' : 'false');
    if (it.weighted && arr[i]) {
      var log = a.log[key] || (a.log[key] = []), e = log[i] || (log[i] = { w: '', r: '' }), hint = hints(a, it)[i];
      if (!e.w && hint.w) e.w = hint.w;
      if (!e.r && hint.r) e.r = hint.r;
      e.t = it.tier;
    }
    paintEx(key);
    persistActive(); paintProgress();
    if (it.weighted && arr[i] && recFlags(a, it)[i] && !was[i]) {
      toast('New record: ' + it.name + ', ' + fmtSet([num(a.log[key][i].w, 1500), num(a.log[key][i].r, 500)], it.mode, it.unit) + '.');
      try { if (navigator.vibrate) navigator.vibrate([40, 40, 120]); } catch (err) { /* ignore */ }
    }
    var rest = +btn.dataset.rest;
    if (arr[i] && rest > 0 && countDone(a) < s.totalSets) startRest(rest); else if (!arr[i]) stopRest();
  }
  function changeTier(key, delta) {
    var a = ui.active, mv = Plan.MOVES[key]; if (!a || !mv) return;
    var cur = Plan.tierOf(S.profile.tiers, key), next = Math.max(0, Math.min(mv.tiers.length - 1, cur + delta));
    if (next === cur) return;
    S.profile.tiers[key] = next; markProfile();
    (a.log[key] || []).forEach(function (e, i) { if (e && !(a.done[key] || [])[i]) a.log[key][i] = { w: '', r: '' }; });
    persistActive(); saveMirror(); renderPlayer();
    toast('Switched to ' + mv.tiers[next].n + '.');
  }
  function finishWorkout() {
    var a = ui.active, s = activeSession(); if (!a || !s) return;
    var done = Math.min(countDone(a), s.totalSets);
    if (!done) { toast('Tick at least one set first.'); return; }
    var t = today(), mon = L.mondayOf(t), before = level(), wkBefore = L.weekXP(S, mon), r = L.workoutXP(a.size, done, s.totalSets, L.streak(S, t), Math.random());
    var mins = Math.max(1, Math.round(Plan.SIZES[a.size].mins * r.frac));
    var rec = { id: a.id, type: a.type, size: a.size, title: s.title, xp: r.total, sets: done, setsTotal: s.totalSets, mins: mins,
      kcal: L.workoutKcal(a.type, mins, weightNow()), feel: null, at: Date.now() };
    var lifts = [], prs = [], idx = lidx();
    s.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        if (!it.weighted) return;
        var log = a.log[it.key] || [], ticked = a.done[it.key] || [], by = {};
        for (var i = 0; i < it.sets; i++) {
          var e = log[i]; if (!ticked[i] || !e) continue;
          var w = num(e.w, 1500), reps = num(e.r, 500); if (reps != null) reps = Math.round(reps);
          if (!(w > 0) && !(reps > 0)) continue;
          var tier = e.t != null ? e.t : it.tier;
          (by[tier] || (by[tier] = [])).push([w > 0 ? w : null, reps > 0 ? reps : null]);
        }
        Object.keys(by).forEach(function (tier) {
          var l = { k: it.key, t: +tier, sets: by[tier] }, mode = Plan.modeOf(l.k, l.t), v = Plan.MOVES[l.k].tiers[l.t];
          lifts.push(l);
          var before = L.liftBest(idx[l.k + ':' + l.t], mode), now = L.bestSet(l.sets, mode);
          if (before && now && now.score > before.score) prs.push({ name: v.n, text: fmtSet(now.set, mode, Plan.repUnit(v.r)) });
          var top = l.sets.reduce(function (m, x) { return Math.max(m, x[0] || 0); }, 0);
          if (top > 0) S.profile.lastW[l.k + ':' + l.t] = top;
        });
      });
    });
    if (lifts.length) { rec.lifts = lifts; markProfile(); }
    r.pr = Math.min(30, 10 * prs.length); r.prs = prs;
    if (prs.length) { rec.prs = prs.length; rec.xp += r.pr; }
    markDay(t).workouts.push(rec);
    ui.active = null; persistActive(); hidePlayer();
    ui.tab = 'today'; ui.pick = null; ui.pendingPlate = rec.id;
    commit({ quiet: true });
    var after = level();
    clank(calm() ? 0 : 0.42);
    if (after > before) chime(calm() ? 0.2 : 1.5);
    showReward(rec, r, s, mon, wkBefore, after > before ? after : 0, ui.news, before);
  }
  function showReward(rec, r, s, mon, wkBefore, newLevel, news, oldLevel) {
    var z = Plan.SIZES[rec.size], goal = S.profile.weeklyGoal || 1000, wk = L.weekXP(S, mon), el = $('reward');
    var pct = function (v) { return Math.min(100, 100 * v / goal).toFixed(1) + '%'; };
    var h = '<div class="rw"><div class="rw-cap"><span>' + esc(s.title) + ', ' + (rec.act ? rec.mins + ' min' : z.label) + '</span>' + spud(L.rankIndex(oldLevel || level()), { gear: gearNow() }) + '</div>' +
      '<div class="rw-stage">' + barSVG(mon, { big: true, dropId: rec.id }) + '<canvas id="rwFx" aria-hidden="true"></canvas></div>' +
      '<div class="rw-xp" aria-label="Plus ' + rec.xp + ' XP"><span id="rwXp">+' + rec.xp + '</span><small>XP</small></div>' +
      '<div class="lines late" style="--d:1s"><div><span>' + PLATE_NAME[z.plate] + ', ' + (rec.act ? plural(rec.mins, 'minute') : rec.sets + ' of ' + rec.setsTotal + ' sets') + '</span><b>' + r.base + '</b></div>' +
      (r.notes || []).map(function (x) { return '<div><span>' + esc(x) + '</span><b></b></div>'; }).join('') +
      (r.streak ? '<div><span>Streak bonus, ' + r.streakPct + '%</span><b>+' + r.streak + '</b></div>' : '') +
      (r.lucky ? '<div><span>Chalk bonus, a lucky ' + r.luckyPct + '%</span><b>+' + r.lucky + '</b></div>' : '') +
      (r.frac < 0.8 ? '<div><span class="sub">Bonuses kick in at 80% of the sets.</span><b></b></div>' : '') +
      (r.prs || []).map(function (x, i) { return '<div><span>Record: ' + esc(x.name) + ', ' + esc(x.text) + '</span><b>' + (i < 3 ? '+10' : '') + '</b></div>'; }).join('') +
      questLines(news) + ((ui.gearNews || []).length ? '<div><span>New gear for your potato: ' + esc(ui.gearNews.join(', ')) + '</span><b></b></div>' : '') + '</div>';
    if (newLevel) h += '<div class="rw-lvl late" style="--d:1.5s">' + evolveHTML(oldLevel, newLevel) + '<div>Level ' + newLevel + (L.rankIndex(newLevel) > L.rankIndex(oldLevel) ? '' : '. ' + esc(L.rankTitle(newLevel)) + '.') + '</div></div>';
    h += '<div class="late" style="--d:1.2s;display:flex;flex-direction:column;gap:8px"><div class="wk"><span class="wk-n">' + fmt(wk) + '</span> of ' + fmt(goal) + ' XP this week' + (wk >= goal && wkBefore < goal ? '. Bar loaded.' : '') + '</div>' +
      '<div class="wk-meter"><i id="rwMeter" style="width:' + pct(wkBefore) + '"></i></div></div>' +
      '<div class="late" style="--d:1.4s"><label id="feelL">How did that feel?</label><div class="seg" role="group" aria-labelledby="feelL">' +
      ['easy', 'right', 'hard'].map(function (f) { return '<button data-act="feel" data-feel="' + f + '" data-id="' + rec.id + '" aria-pressed="false">' + { easy: 'Easy', right: 'About right', hard: 'Hard' }[f] + '</button>'; }).join('') +
      '</div><p class="sub" id="feelTip" style="margin-top:8px" hidden></p></div>' +
      '<button class="btn late" style="--d:1.6s" data-act="reward-close">Done</button></div>';
    el.innerHTML = h; el.hidden = false; el.scrollTop = 0;
    var drop = ui.drop, hit = calm() ? 0 : 430;
    if (!calm()) $('rwXp').textContent = '+0';
    setTimeout(function () {
      if (el.hidden) return;
      tween($('rwXp'), 0, rec.xp, 750, function (node, v) { node.textContent = '+' + v; });
      var cv = $('rwFx'), svg = el.querySelector('.bar-svg');
      if (drop && cv && svg) { var k = svg.clientWidth / drop.W; puff(cv, drop.x * k, 30 + drop.H * k / 2, drop.h * k / 2); }
    }, hit);
    setTimeout(function () { var m = $('rwMeter'); if (m) m.style.width = pct(wk); }, calm() ? 0 : 1250);
  }
  function closeReward() {
    var el = $('reward'); if (el.hidden) return;
    el.hidden = true; el.innerHTML = '';
    ui.newPlateId = ui.pendingPlate; ui.pendingPlate = null;
    setTab('today'); $('main').scrollTop = 0;
    setTimeout(function () { ui.newPlateId = null; }, 900);
  }

  // ------------------------------------------------------------------ Monday recap
  function hadXP(mon) { return L.weekDates(mon).some(function (d) { return S.days[d] && L.dayXP(S.days[d]).total > 0; }); }
  function maybeRecap() {
    var mon = L.mondayOf(today()), last = L.addDays(mon, -7), p = S.profile;
    if (p.recapSeen === mon || !hasData()) return;
    p.recapSeen = mon; saveMirror();
    if (hadXP(last) && $('sheet').hidden && $('reward').hidden) showRecap(last);
  }
  function showRecap(mon) {
    var w = L.weekSummary(S, mon), pct = Math.round(100 * w.xp / w.goal), rec = L.recommend(S, today());
    var head = w.hit ? 'Last week: bar loaded' : 'Last week: ' + pct + '% of the bar';
    var vs = w.prevXP > 0 ? (w.xp >= w.prevXP ? 'Up ' + fmt(w.xp - w.prevXP) : 'Down ' + fmt(w.prevXP - w.xp)) + ' XP on the week before' : 'Your first week on record';
    var types = Plan.TYPE_ORDER.filter(function (k) { return w.byType[k]; }).map(function (k) { return w.byType[k] + ' ' + Plan.TYPES[k].title.toLowerCase(); }).join(', ');
    var h = '<h2>' + head + '</h2><p class="sub">Week of ' + niceDate(mon) + '</p>' +
      '<div class="stage recap-bar">' + barSVG(mon, { label: 'Last week\'s bar' }) + '</div>' +
      '<div class="recap-stats">' + [[fmt(w.xp), 'XP'], [w.sessions, w.sessions === 1 ? 'session' : 'sessions'], [fmt(w.mins), 'minutes'], [w.active + ' of 7', 'days active']].map(function (x) { return '<div class="stat"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>' +
      '<div class="lines"><div><span>Weekly goal</span><b>' + fmt(w.xp) + ' of ' + fmt(w.goal) + '</b></div>' +
      (types ? '<div><span>Sessions</span><b style="white-space:normal;text-align:right">' + esc(types) + '</b></div>' : '') +
      (w.closed ? '<div><span>Days in your calorie range</span><b>' + w.inRange + ' of ' + w.closed + ' logged</b></div><div><span>Protein target hit</span><b>' + plural(w.protein, 'day') + '</b></div>' : '<div><span>Food log</span><b>Not used</b></div>') +
      (w.best ? '<div><span>Best day</span><b>' + WD[L.dow(w.best.date)] + ', ' + fmt(w.best.xp) + ' XP</b></div>' : '') +
      '<div><span>Trend</span><b>' + vs + '</b></div></div>' +
      '<p>' + (w.hit ? 'A rest-day pass was banked for hitting the goal. ' : '') + 'This week starts with ' + esc(Plan.TYPES[rec.type].title.toLowerCase()) + '.</p>' +
      '<button class="btn" data-act="sheet-close">Start this week</button>';
    openSheet(h);
  }

  function setFeel(id, feel, btn) {
    var t = today(), d = S.days[t]; if (!d) return;
    var w = d.workouts.filter(function (x) { return x.id === id; })[0]; if (!w) return;
    w.feel = feel; saveMirror();
    Array.prototype.forEach.call(btn.parentNode.children, function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
    var prev = null;
    Object.keys(S.days).sort().forEach(function (k) { S.days[k].workouts.forEach(function (x) { if (x.type === w.type && x.id !== id && x.size !== 'snack' && x.at < w.at) prev = x; }); });
    var tip = $('feelTip'), msg = '';
    if (feel === 'easy' && prev && prev.feel === 'easy') msg = 'Second easy one in a row. Next time add weight, or tap Harder on a lift.';
    if (feel === 'hard' && prev && prev.feel === 'hard') msg = 'Two hard ones in a row. Next time tap Easier on the move that fought you. It costs no XP.';
    tip.textContent = msg; tip.hidden = !msg;
  }

  // ------------------------------------------------------------------ Lifts
  function liftRow(x) {
    var cur = x.lastTop ? fmtSet(x.lastTop, x.mode, x.unit) : '', isBest = x.best && x.lastTop && L.setScore(x.lastTop, x.mode) === x.best.score;
    var trend = x.trend === 1 ? ', up on the time before' : x.trend === -1 ? ', down on the time before' : x.trend === 0 ? ', same as the time before' : '';
    return '<button class="lift" data-act="lift" data-id="' + x.id + '"><span class="lift-a"><b>' + esc(x.name) + '</b>' +
      '<span class="sub">' + niceDate(x.last.date) + trend + (x.current ? '' : '. Earlier rung') + '</span></span>' +
      '<span class="lift-b"><b>' + esc(cur || 'Logged') + '</b><span class="sub">' + (!x.best ? plural(x.sessions.length, 'session') : isBest ? (x.sessions.length > 1 ? 'Your best' : 'Baseline') : 'Best ' + esc(fmtSet(x.best.set, x.mode, x.unit))) + '</span></span></button>';
  }
  function renderLifts() {
    var list = L.liftList(S), el = $('liftsBody');
    if (!el) return;
    if (!list.length) {
      el.innerHTML = '<div class="card"><h2>No lifts logged yet</h2><p>In a lifting session, type the weight and reps for each set as you tick it off. Each lift then shows up here with your current numbers, your best set and a trend.</p>' +
        '<button class="btn" data-act="tab" data-tab="train">Pick a session</button></div>' + activityCard();
      return;
    }
    var st = L.stats(S, today()), wk = L.liftedInWeek(S, L.mondayOf(today()));
    var h = '<div class="card"><div class="stats three">' + [[list.length, list.length === 1 ? 'lift tracked' : 'lifts tracked'], [st.prs, st.prs === 1 ? 'record' : 'records'], [fmt(wk), 'lb this week']].map(function (x) { return '<div class="stat"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>' +
      (st.lifted > 0 ? '<p class="sub">' + fmt(st.lifted) + ' lb lifted in total, counting weight times reps. That is about ' + fmt(st.lifted * 2) + ' potatoes.</p>' : '') + '</div>';
    Plan.AREAS.forEach(function (ar) {
      var rows = list.filter(function (x) { return ar[1].indexOf(x.k) >= 0; }).sort(function (a, b) { return ar[1].indexOf(a.k) - ar[1].indexOf(b.k) || (b.current - a.current) || b.t - a.t; });
      if (rows.length) h += '<div class="card"><h2>' + ar[0] + '</h2><div class="lift-list">' + rows.map(liftRow).join('') + '</div></div>';
    });
    el.innerHTML = h + activityCard();
  }
  // One number per session for the chart: estimated max for loaded lifts, reps or added weight for bodyweight ones.
  function liftSeries(x) {
    var anyW = x.sessions.some(function (ss) { return ss.sets.some(function (q) { return q[0] > 0; }); });
    var kind = x.mode === 'load' ? 'max' : x.mode === 'assist' ? 'assist' : anyW ? 'added' : 'reps', pts = [];
    x.sessions.forEach(function (ss) {
      var b = L.bestSet(ss.sets, x.mode); if (!b) return;
      var v = kind === 'max' ? Math.round(L.estMax(b.set)) : kind === 'reps' ? b.set[1] : (b.set[0] || 0);
      pts.push({ v: v, date: ss.date, text: fmtSet(b.set, x.mode, x.unit) });
    });
    var note = { max: 'Estimated one-rep max, in lb, from your best set each session. One more rep or 5 more lb both move it up.',
      assist: 'Assistance, in lb, on your best set each session. Lower is better.', added: 'Added weight, in lb, on your best set each session.',
      reps: (x.unit === 'reps' ? 'Reps' : x.unit === 'sec' ? 'Seconds' : 'Steps') + ' on your best set each session.' }[kind];
    return { pts: pts, note: note, kind: kind };
  }
  function liftChart(se) {
    var pts = se.pts, vals = pts.map(function (q) { return q.v; }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var pad = Math.max(1, (hi - lo) * 0.25); lo = Math.max(0, lo - pad); hi = hi + pad;
    var W = 340, H = 150, mg = { l: 34, r: 44, t: 14, b: 24 }, iw = W - mg.l - mg.r, ih = H - mg.t - mg.b, o = '';
    var X = function (i) { return mg.l + (pts.length === 1 ? iw / 2 : iw * i / (pts.length - 1)); }, Y = function (v) { return mg.t + ih * (1 - (v - lo) / (hi - lo)); };
    [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1].forEach(function (g) {
      o += '<line class="grid" x1="' + mg.l + '" x2="' + (W - mg.r) + '" y1="' + Y(g).toFixed(1) + '" y2="' + Y(g).toFixed(1) + '"/><text class="axis" x="' + (mg.l - 6) + '" y="' + (Y(g) + 4).toFixed(1) + '" text-anchor="end">' + Math.round(g) + '</text>';
    });
    o += '<path class="l-act" d="' + pts.map(function (q, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(q.v).toFixed(1); }).join('') + '"/>';
    pts.forEach(function (q, i) { o += '<circle class="pt" cx="' + X(i).toFixed(1) + '" cy="' + Y(q.v).toFixed(1) + '" r="4.5"><title>' + niceDate(q.date) + ': ' + esc(q.text) + '</title></circle>'; });
    var last = pts[pts.length - 1];
    o += '<text class="endl" x="' + (X(pts.length - 1) + 9).toFixed(1) + '" y="' + (Y(last.v) + 4).toFixed(1) + '">' + last.v + '</text>';
    o += '<text class="axis" x="' + mg.l + '" y="' + (H - 6) + '">' + niceDate(pts[0].date) + '</text><text class="axis" x="' + (W - mg.r) + '" y="' + (H - 6) + '" text-anchor="end">' + niceDate(last.date) + '</text>';
    return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(se.note) + ' ' + pts.length + ' sessions, from ' + pts[0].v + ' to ' + last.v + '.">' + o + '</svg></div>';
  }
  function liftSheet(id) {
    var x = L.liftList(S).filter(function (y) { return y.id === id; })[0];
    if (!x) { closeSheet(); render(); return; }
    var se = liftSeries(x), how = x.mode === 'assist' ? 'The number is help from the machine, so lower is better.' : x.mode === 'bw' ? 'Bodyweight counts. Added weight is optional.' : 'For dumbbells, the weight of one.';
    var h = '<h2>' + esc(x.name) + '</h2><p class="sub">Rung ' + (x.t + 1) + ' of ' + x.rungs + (x.current ? '' : ', an earlier rung') + '. ' + how + '</p>' +
      '<div class="lift-top"><div><span class="sub">Last time</span><b>' + esc(x.lastTop ? fmtSet(x.lastTop, x.mode, x.unit) : 'Logged') + '</b></div>' +
      '<div><span class="sub">Best set' + (x.best ? ', ' + niceDate(x.best.date) : '') + '</span><b>' + esc(x.best ? fmtSet(x.best.set, x.mode, x.unit) : 'Needs reps') + '</b></div></div>';
    if (se.pts.length >= 2) h += liftChart(se) + '<p class="sub">' + se.note + '</p>';
    else h += '<p class="sub">Log this lift once more and a trend line appears here.</p>';
    h += '<table><thead><tr><th>Date</th><th>Sets</th><th><span class="vh">Remove</span></th></tr></thead><tbody>' + x.sessions.slice().reverse().slice(0, 40).map(function (ss) {
      return '<tr><td>' + niceDate(ss.date) + '</td><td>' + esc(fmtSession(ss.sets, x.mode, x.unit)) + '</td><td><button class="f-del" data-act="lift-del" data-id="' + x.id + '" data-wid="' + esc(ss.wid) + '" aria-label="Remove the entry from ' + niceDate(ss.date) + '">&times;</button></td></tr>';
    }).join('') + '</tbody></table><button class="btn" data-act="sheet-close">Done</button>';
    openSheet(h);
  }
  function removeLift(id, wid) {
    var p = id.split(':');
    Object.keys(S.days).forEach(function (d) {
      S.days[d].workouts.forEach(function (w) {
        if (w.id !== wid || !w.lifts) return;
        w.lifts = w.lifts.filter(function (l) { return !(l.k === p[0] && l.t === +p[1]); });
        if (!w.lifts.length) delete w.lifts;
      });
    });
    commit({ quiet: true });
    liftSheet(id);
  }

  // ------------------------------------------------------------------ Fuel
  var COMMON = [
    ['Eggs, 2 scrambled', 180, 12], ['Greek yogurt, nonfat cup', 100, 17], ['Oatmeal, 1 cup cooked', 160, 6], ['Banana', 105, 1], ['Apple', 95, 0],
    ['Protein shake, 1 scoop in water', 120, 24], ['Chicken breast, 6 oz cooked', 280, 52], ['Ground beef 90% lean, 6 oz cooked', 340, 44], ['Salmon, 6 oz cooked', 350, 38],
    ['Sirloin steak, 8 oz cooked', 460, 62], ['Tuna, 1 can in water', 120, 26], ['Deli turkey, 4 oz', 120, 20], ['Cottage cheese, 1 cup low-fat', 180, 26],
    ['White rice, 1 cup cooked', 205, 4], ['Brown rice, 1 cup cooked', 215, 5], ['Baked potato, medium', 160, 4], ['Pasta, 1 cup cooked', 220, 8], ['Bread, 2 slices', 160, 6],
    ['Peanut butter, 2 tbsp', 190, 7], ['Turkey sandwich', 350, 24], ['Chicken burrito bowl', 700, 45], ['Cheeseburger', 550, 30], ['Pizza, 2 slices', 570, 24], ['Fries, medium', 370, 4],
    ['Chicken salad with dressing', 450, 35], ['Cheese, 1 oz', 110, 7], ['Almonds, 1 oz', 165, 6], ['Protein bar', 200, 20], ['Milk 2%, 1 cup', 120, 8],
    ['Coffee with cream and sugar', 60, 1], ['Soda, 12 oz can', 150, 0], ['Beer, 12 oz', 150, 1], ['Avocado, half', 120, 2], ['Olive oil, 1 tbsp', 120, 0],
    ['Mixed vegetables, 1 cup', 80, 4], ['Ice cream, 1 cup', 270, 5], ['Chips, 1 oz bag', 150, 2], ['Granola bar', 140, 3], ['Orange juice, 8 oz', 110, 2], ['Bagel with cream cheese', 380, 11]
  ];
  function foodHistory() {
    var map = {};
    Object.keys(S.days).sort().forEach(function (d) {
      S.days[d].food.forEach(function (f) { var k = f.name.toLowerCase(); var m = map[k] || (map[k] = { name: f.name, kcal: f.kcal, protein: f.protein, n: 0, at: 0 }); m.n++; m.kcal = f.kcal; m.protein = f.protein; m.at = f.at || 0; });
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.n - a.n || b.at - a.at; });
  }
  function renderSuggest() {
    var q = $('foodName').value.trim().toLowerCase(), seen = {}, list = [];
    foodHistory().forEach(function (f) { list.push(f); seen[f.name.toLowerCase()] = 1; });
    COMMON.forEach(function (c) { if (!seen[c[0].toLowerCase()]) list.push({ name: c[0], kcal: c[1], protein: c[2] }); });
    if (q) list = list.filter(function (f) { return f.name.toLowerCase().indexOf(q) >= 0; });
    ui.suggest = list.slice(0, q ? 8 : 6);
    $('foodSuggest').innerHTML = ui.suggest.map(function (f, i) {
      return '<button type="button" class="chip" data-act="quick" data-i="' + i + '" aria-label="Add ' + esc(f.name) + ', ' + f.kcal + ' calories">' + esc(f.name) + ' <b>' + fmt(f.kcal) + '</b></button>';
    }).join('');
  }
  function addFood(name, kcal, protein) {
    name = String(name || '').trim().slice(0, 120);
    kcal = Math.round(+kcal); protein = Math.round(+protein || 0);
    if (!name) return 'Give it a name so you can find it again.';
    if (!(kcal >= 0) || kcal > 6000 || isNaN(kcal)) return 'Enter calories between 0 and 6,000.';
    if (protein < 0 || protein > 500) return 'Enter protein between 0 and 500 grams.';
    var d = markDay(ui.fuelDate);
    if (d.closed) d.closed = null;
    var at = ui.fuelDate === today() ? Date.now() : L.parseD(ui.fuelDate).getTime();
    d.food.push({ id: newId(), name: name, kcal: kcal, protein: protein, at: at });
    return '';
  }
  function renderFuel() {
    var date = ui.fuelDate, t0 = today(), d = L.dayOf(S, date), tot = L.dayTotals(d), t = dayT(date);
    var title = date === t0 ? 'Today' : date === L.addDays(t0, -1) ? 'Yesterday' : WD[L.dow(date)] + ', ' + niceDate(date);
    var h = '<div class="f-nav"><button data-act="fuel-day" data-d="-1" aria-label="Previous day">&#8249;</button><div class="f-date">' + title + '</div>' +
      '<button data-act="fuel-day" data-d="1" aria-label="Next day"' + (date >= t0 ? ' disabled' : '') + '>&#8250;</button></div>';
    h += '<div><div class="kv"><span><span class="f-big">' + fmt(tot.kcal) + '</span> kcal</span>' + (t ? '<span class="sub">range ' + fmt(L.band(t).lo) + ' to ' + fmt(L.band(t).hi) + '</span>' : '') + '</div>';
    if (t) h += meterHTML(tot.kcal, t) + '<div class="sub">' + bandText(tot, t) + '</div></div>' +
      '<div><div class="kv"><span><b>' + fmt(tot.protein) + '</b> g protein</span><span class="sub">target ' + t.protein + ' g</span></div>' +
      '<div class="meter slim" role="img" aria-label="' + tot.protein + ' of ' + t.protein + ' grams of protein" style="--v:' + Math.min(100, 100 * tot.protein / t.protein).toFixed(1) + '%"><i class="fill"></i></div></div>';
    else h += '<div class="sub">' + fmt(tot.protein) + ' g protein. <button class="link" data-act="setup" style="padding:0">Set your numbers</button> to get a daily range.</div></div>';
    $('fuelHead').innerHTML = h;
    $('foodListTitle').textContent = d.food.length ? 'Logged, ' + plural(d.food.length, 'item') : 'Nothing logged yet';
    $('foodList').innerHTML = d.food.length ? d.food.map(function (f) {
      return '<li><span class="f-name">' + esc(f.name) + '</span><span class="f-num">' + fmt(f.kcal) + ' kcal, ' + fmt(f.protein) + ' g</span>' +
        '<button class="f-del" data-act="del-food" data-id="' + esc(f.id) + '" aria-label="Remove ' + esc(f.name) + '">&times;</button></li>';
    }).join('') : '<li class="sub">Your first three entries each day are worth 10 XP apiece.</li>';
    var box = '';
    if (d.closed) {
      var c = d.closed, words = { 'in': 'inside your range', 'near-over': 'just over your range', 'near-under': 'just under your range', over: 'over your range', under: 'well under your range', none: 'no range set' }[c.band] || '';
      box = '<div class="closed-box"><h2>Closed out for ' + (c.calXP + c.proXP) + ' XP</h2><p>' + fmt(c.kcal) + ' kcal, ' + words + ': ' + c.calXP + ' XP. ' + fmt(c.protein) + ' g protein: ' + c.proXP + ' XP.</p>' +
        (c.band === 'under' ? '<p class="sub">If a meal is missing, reopen and add it. If that really was the whole day, eat closer to the range: too little food costs muscle.</p>' : '') +
        '<button class="link" data-act="reopen" data-date="' + date + '">Reopen to edit</button></div>';
    } else if (d.food.length) {
      var sc = L.closeScore(tot, t);
      var pre = !t ? 'Close out the day to keep your streak. Set your numbers to earn XP for hitting a range.'
        : sc.calXP + sc.proXP > 0 ? 'Closing now earns ' + (sc.calXP + sc.proXP) + ' XP: ' + sc.calXP + ' for calories and ' + sc.proXP + ' for protein.'
        : sc.band === 'under' ? 'Still ' + fmt(L.band(t).lo - tot.kcal) + ' kcal short of your range. Keep logging, then close out after your last meal.'
        : 'Over the range today. Closing out still keeps your streak.';
      box = '<div class="card"><p>' + pre + '</p>' +
        '<button class="btn" data-act="close-day" data-date="' + date + '">Close out ' + (date === t0 ? 'today' : 'this day') + '</button>' +
        '<p class="sub">Do this after your last meal. Up to 60 XP for landing in the range and 40 for protein.</p></div>';
    }
    $('closeBox').innerHTML = box;
    renderSuggest();
  }
  function doClose(date) {
    var d = L.dayOf(S, date);
    if (!d.food.length) { toast('Log something first.'); return; }
    var before = level(), c = closeDay(date, false);
    commit({ quiet: true });
    var after = level(), words = { 'in': 'Inside your range.', 'near-over': 'A little over your range.', 'near-under': 'A little under your range.', over: 'Over your range today.', under: 'Well under your range.', none: '' }[c.band];
    var h = '<div class="xp-big"><span>+' + (c.calXP + c.proXP) + ' XP</span></div><div class="lines">' +
      '<div><span>' + fmt(c.kcal) + ' kcal. ' + words + '</span><b>' + c.calXP + '</b></div>' +
      '<div><span>' + fmt(c.protein) + ' g protein' + (d.t ? ' of ' + d.t.protein : '') + '</span><b>' + c.proXP + '</b></div>' + questLines(ui.news) +
      ((ui.gearNews || []).length ? '<div><span>New gear for your potato: ' + esc(ui.gearNews.join(', ')) + '</span><b></b></div>' : '') + '</div>';
    if (c.band === 'in') h += '<p>A steel change plate goes on this week\'s bar.</p>';
    if (c.band === 'over') h += '<p class="sub">One day over does not undo a week. Logging it honestly is the habit that matters, and it kept your streak.</p>';
    if (c.band === 'under') h += '<p class="sub">If a meal is missing, reopen and add it. If that was the whole day, eat closer to the range tomorrow: too little food costs muscle and energy.</p>';
    if (c.band === 'none') h += '<p class="sub">Set your numbers to earn XP for calories and protein.</p>';
    if (after > before) h += (L.rankIndex(after) > L.rankIndex(before) ? '<div class="stage evo-stage">' + evolveHTML(before, after) + '</div>' : '') + '<div class="lvlup">Level ' + after + '. ' + esc(L.rankTitle(after)) + '.</div>';
    h += '<button class="btn" data-act="sheet-close">Done</button>';
    openSheet(h);
  }
  // ------------------------------------------------------------------ Progress
  var chartCtx = null;
  function weightChart(proj) {
    var t = today(), p = S.profile, pts = [];
    Object.keys(S.days).sort().forEach(function (d) { if (S.days[d].weight != null) pts.push({ d: d, w: +S.days[d].weight }); });
    if (p.startWeight && p.startDate && !(pts.length && pts[0].d <= p.startDate)) pts.unshift({ d: p.startDate, w: +p.startWeight });
    if (!pts.length) return '';
    var start = p.startDate || pts[0].d, x0 = L.addDays(t, -84) > start ? L.addDays(t, -84) : start; if (x0 > t) x0 = t;
    var x1 = L.addDays(t, 84), span = L.diffDays(x0, x1), cur = proj ? proj.weight : pts[pts.length - 1].w;
    var planRate = proj ? (proj.targets.floored ? proj.planPace : -(p.pace || 1)) : null;
    var floorW = p.goalWeight || 0;
    var planAt = function (d) { return Math.max(floorW, p.startWeight + planRate * L.diffDays(start, d) / 7); };
    var paceAt = function (d) { return cur + proj.pace * L.diffDays(t, d) / 7; };
    var shown = pts.filter(function (q) { return q.d >= x0; }), vals = shown.map(function (q) { return q.w; }).concat([cur]);
    if (planRate != null && p.startWeight) { vals.push(planAt(x0), planAt(x1)); }
    if (proj && proj.pace != null) vals.push(paceAt(x1));
    if (p.goalWeight) vals.push(p.goalWeight);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), range = Math.max(4, hi - lo);
    var step = [1, 2, 5, 10, 20, 50].filter(function (s) { return range / s <= 5; })[0] || 50;
    lo = Math.floor((lo - range * 0.08) / step) * step; hi = Math.ceil((hi + range * 0.08) / step) * step;
    var W = 340, H = 220, m = { l: 34, r: 40, t: 18, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    var X = function (d) { return m.l + iw * L.diffDays(x0, d) / span; }, Y = function (w) { return m.t + ih * (hi - w) / (hi - lo); };
    var o = '';
    for (var v = lo; v <= hi + 0.01; v += step) o += '<line class="grid" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="axis" x="' + (m.l - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + v + '</text>';
    var ticks = Math.max(2, Math.min(4, Math.floor(span / 28)));
    for (var i = 0; i <= ticks; i++) { var td = L.addDays(x0, Math.round(span * i / ticks)); o += '<text class="axis" x="' + X(td).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === ticks ? 'end' : 'middle') + '">' + niceDate(td) + '</text>'; }
    o += '<line class="now" x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) + '" y1="' + m.t + '" y2="' + (H - m.b) + '"/><text class="axis" x="' + X(t).toFixed(1) + '" y="' + (m.t - 6) + '" text-anchor="middle">Today</text>';
    if (p.goalWeight && p.goalWeight >= lo && p.goalWeight <= hi) o += '<line class="goal" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(p.goalWeight).toFixed(1) + '" y2="' + Y(p.goalWeight).toFixed(1) + '"/><text class="axis" x="' + (m.l + 4) + '" y="' + (Y(p.goalWeight) - 4).toFixed(1) + '">Goal ' + p.goalWeight + '</text>';
    var ends = [];
    if (planRate != null && p.startWeight) {
      var pl = []; for (var dd = 0; dd <= span; dd += 7) { var pd = L.addDays(x0, dd); pl.push(X(pd).toFixed(1) + ',' + Y(planAt(pd)).toFixed(1)); }
      pl.push(X(x1).toFixed(1) + ',' + Y(planAt(x1)).toFixed(1));
      o += '<polyline class="l-plan" points="' + pl.join(' ') + '"/>'; ends.push({ y: Y(planAt(x1)), v: planAt(x1) });
    }
    if (proj && proj.pace != null) {
      o += '<line class="l-pace" x1="' + X(t).toFixed(1) + '" y1="' + Y(cur).toFixed(1) + '" x2="' + X(x1).toFixed(1) + '" y2="' + Y(paceAt(x1)).toFixed(1) + '"/>'; ends.push({ y: Y(paceAt(x1)), v: paceAt(x1) });
    }
    if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 15) { var up = ends[0].y <= ends[1].y ? 0 : 1, push = (15 - Math.abs(ends[0].y - ends[1].y)) / 2; ends[up].y -= push; ends[1 - up].y += push; }
    ends.forEach(function (e) { o += '<text class="endl" x="' + (W - m.r + 5) + '" y="' + (e.y + 4).toFixed(1) + '">' + Math.round(e.v) + '</text>'; });
    if (shown.length > 1) o += '<polyline class="l-act" points="' + shown.map(function (q) { return X(q.d).toFixed(1) + ',' + Y(q.w).toFixed(1); }).join(' ') + '"/>';
    shown.forEach(function (q) { o += '<circle class="pt" cx="' + X(q.d).toFixed(1) + '" cy="' + Y(q.w).toFixed(1) + '" r="4.5"/>'; });
    o += '<line class="cross" id="wCross" x1="0" x2="0" y1="' + m.t + '" y2="' + (H - m.b) + '" visibility="hidden"/>';
    chartCtx = { x0: x0, span: span, W: W, m: m, iw: iw, t: t, pts: shown, planAt: planRate != null && p.startWeight ? planAt : null, paceAt: proj && proj.pace != null ? paceAt : null };
    return '<div class="chart" id="wChart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Weight over time with plan and projection">' + o + '</svg><div class="tip" id="wTip" hidden></div></div>';
  }
  function chartHover(ev) {
    var c = chartCtx, wrap = $('wChart'); if (!c || !wrap) return;
    var svg = wrap.querySelector('svg'), r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) * c.W / r.width;
    var day = Math.max(0, Math.min(c.span, Math.round((sx - c.m.l) / c.iw * c.span))), d = L.addDays(c.x0, day), near = null;
    c.pts.forEach(function (q) { var dist = Math.abs(L.diffDays(q.d, d)); if (dist <= 3 && (!near || dist < near.dist)) near = { q: q, dist: dist }; });
    if (near) { d = near.q.d; day = L.diffDays(c.x0, d); }
    var x = c.m.l + c.iw * day / c.span, cross = $('wCross'), tip = $('wTip'), lines = [niceDate(d)];
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
    if (near) lines.push('Weighed ' + near.q.w + ' lb');
    if (c.planAt) lines.push('Plan ' + c.planAt(d).toFixed(1));
    if (c.paceAt && d >= c.t) lines.push('Your pace ' + c.paceAt(d).toFixed(1));
    tip.textContent = ''; lines.forEach(function (s, i) { var el = document.createElement(i ? 'div' : 'b'); el.textContent = s; tip.appendChild(el); });
    tip.hidden = false;
    var px = x * r.width / c.W, tw = tip.offsetWidth;
    tip.style.transform = 'translate(' + Math.max(0, Math.min(r.width - tw, px - tw / 2)).toFixed(0) + 'px, 22px)';
  }
  function chartLeave() { var c = $('wCross'), t = $('wTip'); if (c) c.setAttribute('visibility', 'hidden'); if (t) t.hidden = true; }
  function weeksChart() {
    var t = today(), mon = L.mondayOf(t), goal = S.profile.weeklyGoal || 1000, wk = [];
    for (var i = 7; i >= 0; i--) { var m = L.addDays(mon, -7 * i); wk.push({ m: m, xp: L.weekXP(S, m) }); }
    var max = Math.max(goal * 1.15, Math.max.apply(null, wk.map(function (w) { return w.xp; })) * 1.1);
    var best = Math.max.apply(null, wk.map(function (w) { return w.xp; }));
    var W = 340, H = 150, mg = { l: 8, r: 14, t: 20, b: 22 }, ih = H - mg.t - mg.b, bw = 22, gap = (W - mg.l - mg.r - bw * 8) / 7, o = '';
    var gy = mg.t + ih * (1 - goal / max);
    o += '<line class="now" x1="' + mg.l + '" x2="' + (W - mg.r) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '"/><text class="axis" x="' + mg.l + '" y="' + (gy - 5).toFixed(1) + '">Goal ' + fmt(goal) + '</text>';
    wk.forEach(function (w, i) {
      var x = mg.l + i * (bw + gap), h = Math.max(w.xp ? 3 : 0, ih * w.xp / max), y = mg.t + ih - h, cur = i === 7;
      if (h > 0) o += '<path class="wbar' + (cur ? ' cur' : '') + '" d="M' + x + ' ' + (mg.t + ih) + 'V' + (y + 4).toFixed(1) + 'q0 -4 4 -4h' + (bw - 8) + 'q4 0 4 4V' + (mg.t + ih) + 'z"><title>Week of ' + niceDate(w.m) + ': ' + fmt(w.xp) + ' XP</title></path>';
      else o += '<rect class="wbar" x="' + x + '" y="' + (mg.t + ih - 1) + '" width="' + bw + '" height="1"/>';
      if (cur || (w.xp && w.xp === best)) o += '<text class="' + (cur ? 'endl' : 'axis') + '" x="' + (x + bw / 2) + '" y="' + (y - 5).toFixed(1) + '" text-anchor="middle">' + fmt(w.xp) + '</text>';
      if (cur) o += '<text class="axis" x="' + (x + bw) + '" y="' + (H - 6) + '" text-anchor="end">This week</text>';
      else if (i % 2 === 0 && i < 6) o += '<text class="axis" x="' + (x + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + niceDate(w.m) + '</text>';
    });
    return { svg: '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="XP earned in each of the last 8 weeks">' + o + '</svg></div>', weeks: wk };
  }
  function renderProgress() {
    var t = today(), st = L.stats(S, t), li = L.levelInfo(st.xp), proj = L.projection(S, t), p = S.profile;
    var nextRank = null; [2, 3, 5, 7, 10, 13, 16, 20, 25, 32, 40].some(function (n) { if (n > li.level) { nextRank = n; return true; } return false; });
    $('levelCard').innerHTML = '<div class="lvl-row"><button class="lvl-spud" data-act="potato" aria-label="Your potato: ' + esc(L.rankTitle(li.level)) + '. See every form.">' + spud(L.rankIndex(li.level), { gear: gearNow(st) }) + '</button>' +
      '<div><h2 style="font-size:40px;white-space:nowrap">Level ' + li.level + '</h2><p><b>' + esc(L.rankTitle(li.level)) + '</b></p>' +
      '<p class="sub">' + (nextRank ? 'Next form, ' + esc(L.rankTitle(nextRank)) + ', at level ' + nextRank + '.' : 'Final form.') + '</p></div></div>' +
      '<div class="meter slim" role="img" aria-label="' + li.into + ' of ' + li.need + ' XP toward level ' + (li.level + 1) + '" style="--v:' + (100 * li.into / li.need).toFixed(1) + '%"><i class="fill"></i></div>' +
      '<p class="sub">' + fmt(li.into) + ' of ' + fmt(li.need) + ' XP toward level ' + (li.level + 1) + '. ' + fmt(st.xp) + ' XP all time.</p>' +
      '<button class="link" data-act="potato">See every form and your gear</button>';

    var w = '<h2>Weight</h2>', chart = weightChart(proj), msg;
    if (!proj) msg = 'Set your numbers to see a plan line and a projection.';
    else if (proj.pace == null) msg = 'The plan is about ' + Math.abs(proj.planPace).toFixed(1) + ' lb a week at ' + fmt(proj.targets.kcal) + ' kcal a day. Close out ' + (3 - proj.closedDays) + ' more ' + (3 - proj.closedDays === 1 ? 'day' : 'days') + ' of food and your own pace appears here.';
    else {
      var rate = proj.pace, at12 = proj.weight + rate * 12;
      msg = 'Your last ' + plural(proj.closedDays, 'closed day') + ' average ' + fmt(proj.intake) + ' kcal in against about ' + fmt(proj.out) + ' out. ' +
        (Math.abs(rate) < 0.1 ? 'That holds your weight about where it is.' : 'That pace ' + (rate < 0 ? 'loses' : 'gains') + ' about ' + Math.abs(rate).toFixed(1) + ' lb a week: roughly ' + Math.round(at12) + ' lb by ' + niceDate(L.addDays(t, 84)) + '.');
    }
    w += '<p>' + msg + '</p>';
    if (chart) {
      w += '<div class="legend"><span><i class="sw dot" style="--c:var(--series-1)"></i>Weigh-ins</span>' + (proj && p.startWeight ? '<span><i class="sw" style="--c:var(--ink2)"></i>Plan</span>' : '') + (proj && proj.pace != null ? '<span><i class="sw dash" style="--c:var(--series-2)"></i>Your pace</span>' : '') + '</div>' + chart +
        '<p class="sub">Estimates from your logged food, your workouts and a standard formula for resting burn. Scales wobble day to day, so watch the trend.</p>';
    }
    w += '<form class="w-form" id="weightForm" novalidate><div><label for="weightIn">Today\'s weight, lb</label><input id="weightIn" type="number" inputmode="decimal" min="70" max="700" step="0.1" placeholder="' + (weightNow() || '') + '"></div><button class="btn" type="submit">Log weight</button></form>';
    var rows = Object.keys(S.days).filter(function (d) { return S.days[d].weight != null; }).sort().reverse();
    if (rows.length) w += '<details class="plain"><summary>Weigh-ins as a table</summary><table><thead><tr><th>Date</th><th>Weight, lb</th></tr></thead><tbody>' +
      rows.slice(0, 60).map(function (d) { return '<tr><td>' + niceDate(d) + ', ' + L.parseD(d).getFullYear() + '</td><td>' + S.days[d].weight + '</td></tr>'; }).join('') + '</tbody></table></details>';
    $('weightCard').innerHTML = w;

    var wc = weeksChart();
    var lastMon = L.addDays(L.mondayOf(t), -7);
    $('weeksCard').innerHTML = '<h2>XP by week</h2>' + wc.svg + (hadXP(lastMon) ? '<button class="link" data-act="recap">See last week\'s recap</button>' : '') + '<details class="plain"><summary>Weeks as a table</summary><table><thead><tr><th>Week of</th><th>XP</th></tr></thead><tbody>' +
      wc.weeks.slice().reverse().map(function (x) { return '<tr><td>' + niceDate(x.m) + '</td><td>' + fmt(x.xp) + '</td></tr>'; }).join('') + '</tbody></table></details>';

    $('statsCard').innerHTML = '<h2>Totals</h2><div class="stats">' +
      [[st.workouts, 'workouts'], [st.sets, 'sets'], [fmt(st.mins), 'minutes'], [st.best, 'best streak']].map(function (x) { return '<div class="stat"><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('') + '</div>' +
      (st.lost > 0 ? '<p>Down ' + st.lost + ' lb from your start.</p>' : '');

    var at = lsGet(LSK.backupAt), days = at ? Math.floor((Date.now() - at) / 86400000) : null;
    $('backupCard').innerHTML = '<h2>Backup</h2><p>Your logs live only on this phone. Save a backup file to Files or iCloud now and then, and before you switch phones.</p>' +
      '<p class="sub">' + (at ? 'Last backup ' + (days === 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago') + '.' : hasData() ? 'No backup saved yet.' : 'Nothing to back up yet.') + '</p>' +
      '<div class="row-btn"><button class="btn" data-act="backup-save"' + (hasData() ? '' : ' disabled') + '>Save a backup</button><button class="btn ghost" data-act="backup-pick">Restore from a backup</button></div>';

    var bs = L.badges(st), got = bs.filter(function (b) { return b.earned; }).length;
    $('badgesCard').innerHTML = '<div class="kv"><h2>Badges</h2><span class="sub">' + got + ' of ' + bs.length + '</span></div><div class="badges">' +
      bs.map(function (b) { return '<div class="badge' + (b.earned ? ' got' : '') + '"><b>' + esc(b.name) + '</b><span>' + (b.earned ? 'Earned' : esc(b.how)) + '</span></div>'; }).join('') + '</div>';
  }

  // ------------------------------------------------------------------ sheets: your numbers, rules
  function setupSheet() {
    var p = S.profile, w = weightNow(), ft = p.heightIn ? Math.floor(p.heightIn / 12) : '', inch = p.heightIn ? p.heightIn % 12 : '';
    var sel = function (id, opts, val) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(o[0]) === String(val) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
    openSheet('<h2>Your numbers</h2><p class="sub">Used only to work out your calorie range, protein target and projection. They never leave this phone.</p><form class="form" id="setupForm" novalidate>' +
      '<div><label id="suSexL">Sex, for the resting-burn formula</label><div class="seg" role="group" aria-labelledby="suSexL"><button type="button" data-act="su-sex" data-v="m" aria-pressed="' + (p.sex === 'm') + '">Male</button><button type="button" data-act="su-sex" data-v="f" aria-pressed="' + (p.sex === 'f') + '">Female</button></div></div>' +
      '<div class="row2"><div><label for="suFt">Height, feet</label><input id="suFt" type="number" inputmode="numeric" min="3" max="8" value="' + ft + '"></div><div><label for="suIn">Inches</label><input id="suIn" type="number" inputmode="numeric" min="0" max="11" value="' + inch + '"></div></div>' +
      '<div class="row2"><div><label for="suAge">Age</label><input id="suAge" type="number" inputmode="numeric" min="16" max="90" value="' + (p.age || '') + '"></div><div><label for="suWeight">Weight now, lb</label><input id="suWeight" type="number" inputmode="decimal" min="70" max="700" step="0.1" value="' + (w || '') + '"></div></div>' +
      '<div><label for="suJob">Your day outside the gym</label>' + sel('suJob', [[1.3, 'Mostly sitting'], [1.45, 'On my feet a lot'], [1.6, 'Physical work']], p.job) + '</div>' +
      '<div class="row2"><div><label for="suPace">Pace of loss</label>' + sel('suPace', [[0.5, '0.5 lb a week'], [1, '1 lb a week'], [1.5, '1.5 lb a week'], [2, '2 lb a week'], [2.5, '2.5 lb a week']], p.pace) + '</div><div><label for="suGoal">Goal weight, optional</label><input id="suGoal" type="number" inputmode="decimal" min="70" max="700" value="' + (p.goalWeight || '') + '"></div></div>' +
      '<div><label for="suWeekly">Weekly XP goal</label>' + sel('suWeekly', [[600, '600: a light week'], [1000, '1,000: standard'], [1400, '1,400: all in']], p.weeklyGoal) + '</div>' +
      '<label class="check" for="suSound"><input id="suSound" type="checkbox"' + (p.sound ? ' checked' : '') + '>Play a plate sound when a workout ends</label>' +
      '<p id="suPreview" class="sub" role="status"></p><p id="suErr" class="err" role="alert" hidden></p>' +
      '<div class="row-btn"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-act="sheet-close">Cancel</button></div></form>');
    $('setupForm').dataset.sex = p.sex || '';
    previewSetup();
  }
  function readSetup() {
    var f = $('setupForm'), num = function (id) { var v = parseFloat($(id).value); return isNaN(v) ? null : v; };
    var ft = num('suFt'), inch = num('suIn');
    return { sex: f.dataset.sex || null, heightIn: ft ? Math.round(ft * 12 + (inch || 0)) : null, age: num('suAge'), weight: num('suWeight'),
      job: parseFloat($('suJob').value), pace: parseFloat($('suPace').value), goalWeight: num('suGoal'), weeklyGoal: parseInt($('suWeekly').value, 10), sound: $('suSound').checked };
  }
  function previewSetup() {
    var v = readSetup(), t = L.targets({ sex: v.sex, heightIn: v.heightIn, age: v.age, job: v.job, pace: v.pace }, v.weight), el = $('suPreview'); if (!el) return;
    el.textContent = t ? 'Maintenance is about ' + fmt(t.maint) + ' kcal. Your range: ' + fmt(t.lo) + ' to ' + fmt(t.hi) + ' kcal a day, with ' + t.protein + ' g protein.' +
      (t.floored ? ' The app will not set a target under ' + fmt(t.floor) + ' kcal, so the real pace is about ' + Math.max(0, t.realPace).toFixed(1) + ' lb a week, not ' + v.pace + '.' : '') +
      (v.pace >= 2 ? ' This is a fast pace for someone also building strength. Hit protein every day, and if your lifts stall for two weeks, pick a slower one.' : '') : 'Fill in sex, height, age and weight to see your range.';
  }
  function saveSetup() {
    var v = readSetup(), err = '';
    if (!v.sex) err = 'Pick a sex so the formula can run.';
    else if (!v.heightIn || v.heightIn < 48 || v.heightIn > 96) err = 'Enter your height in feet and inches.';
    else if (!v.age || v.age < 16 || v.age > 90) err = 'Enter an age between 16 and 90.';
    else if (!v.weight || v.weight < 70 || v.weight > 700) err = 'Enter your weight in pounds.';
    else if (v.goalWeight != null && (v.goalWeight < 70 || v.goalWeight > v.weight)) err = 'A goal weight should be at or below your weight now.';
    if (err) { var e = $('suErr'); e.textContent = err; e.hidden = false; return; }
    var p = S.profile, t = today(), cur = weightNow();
    p.sex = v.sex; p.heightIn = v.heightIn; p.age = Math.round(v.age); p.job = v.job; p.pace = v.pace; p.goalWeight = v.goalWeight; p.weeklyGoal = v.weeklyGoal; p.sound = v.sound;
    if (!p.startWeight) { p.startWeight = v.weight; p.startDate = p.startDate || t; }
    markProfile();
    if (cur == null || Math.abs(cur - v.weight) > 0.04 || !Object.keys(S.days).some(function (d) { return S.days[d].weight != null; })) getDay(t).weight = v.weight;
    markDay(t);
    closeSheet(); commit(); toast('Saved your numbers.');
  }
  function rulesSheet() {
    openSheet('<h2>How points work</h2>' +
      '<p><b>Workouts load plates.</b> 5 minutes is 50 XP, 15 is 100, 25 is 150, 40 is 200 and 55 is 250, scaled by the sets you finish. Finish at least 80% and a streak bonus applies (10% from day 3, 20% from day 7), plus a lucky chalk bonus that sometimes adds 10, 25 or 50%.</p>' +
      '<p><b>Food counts too.</b> Your first three entries each day are 10 XP apiece. Closing out the day earns up to 60 XP for landing in your calorie range and 40 for protein. A day in range adds a steel change plate to the bar.</p>' +
      '<p><b>The range is lopsided on purpose.</b> It runs from 15% under your target to 5% over, and its low end never drops below 1,500 kcal for men or 1,200 for women. Eating far below it earns nothing, because starving the plan costs muscle.</p>' +
      '<p><b>Other activity.</b> A walk, ride, swim, class or game you log yourself earns the plate for its minutes: 5, 15, 25, 40 or 55 and up. It counts toward the streak like any session.</p>' +
      '<p><b>Records.</b> Log weight and reps on a lift and beat your best set, by a rep or by weight, for 10 XP. Up to 30 a workout.</p>' +
      '<p><b>Your potato.</b> It changes form at each new rank and picks up gear from streaks, records and weekly goals. Tap it to see what is next.</p>' +
      '<p><b>Quests.</b> Three a day at 25 XP each, and 25 more for all three.</p>' +
      '<p><b>Streak.</b> A day counts if you train, even for 5 minutes, or close out your food log. Hit the weekly goal and you bank a rest-day pass, two at most, that covers a missed day automatically.</p>' +
      '<p><b>Levels.</b> Level 2 takes 300 XP and each level after takes 100 more than the last.</p>' +
      '<button class="btn" data-act="sheet-close">Got it</button>');
  }

  // ------------------------------------------------------------------ site lock card (the checking itself lives in lock.js)
  function makeLock() {
    var a = $('lockNew').value, b = $('lockNew2').value, err = $('lockMakeErr'), btn = $('lockMakeBtn'), msg = '';
    if (a.length < 10) msg = 'Use at least 10 characters. Four random words work well.';
    else if (a !== b) msg = 'The two entries do not match.';
    else if (!window.LTBLock) msg = 'The lock is not available in this browser.';
    err.textContent = msg; err.hidden = !msg;
    if (msg) return;
    btn.disabled = true; btn.textContent = 'Working…';
    window.LTBLock.make(a).then(function (code) {
      $('lockCode').value = code; $('lockCodeBox').hidden = false;
      $('lockNew').value = ''; $('lockNew2').value = '';
    }, function () { err.textContent = 'Could not make a code on this device. Open the site over https in Safari or Chrome.'; err.hidden = false; })
      .then(function () { btn.disabled = false; btn.textContent = 'Make my lock code'; });
  }
  function paintLockCard() {
    var on = !!(window.LTBLock && window.LTBLock.configured);
    $('lockOn').hidden = !on; $('lockMakeForm').hidden = on;
  }

  // ------------------------------------------------------------------ render and events
  function render() {
    TABS.forEach(function (t) { var v = $('v-' + t); if (v) v.hidden = t !== ui.tab; });
    Array.prototype.forEach.call($('tabs').children, function (b) { if (b.dataset.tab === ui.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (ui.tab === 'today') renderToday();
    else if (ui.tab === 'train') renderTrain();
    else if (ui.tab === 'lifts') renderLifts();
    else if (ui.tab === 'fuel') renderFuel();
    else renderProgress();
    paintSync();
  }
  function setTab(tab) {
    if (TABS.indexOf(tab) < 0) return;
    var changed = tab !== ui.tab;
    ui.tab = tab;
    if (tab === 'fuel' && changed) ui.fuelDate = today();
    render();
    if (changed) { $('main').scrollTop = 0; try { history.replaceState(null, '', '#' + tab); } catch (e) { /* hash not available */ } }
  }
  var ACT = {
    tab: function (el) { setTab(el.dataset.tab); },
    pick: function (el) { ui.pick = el.dataset.size; renderNext(); },
    start: function (el) { startWorkout(el.dataset.type, el.dataset.size, +el.dataset.variant || 0); },
    resume: function () { showPlayer(); },
    avail: function (el) {
      var date = el.dataset.date; if (date < today()) return;
      var d = markDay(date), cur = d.avail || 'open';
      d.avail = cur === 'open' ? 'tight' : cur === 'tight' ? 'off' : 'open';
      ui.pick = null; commit();
    },
    setup: function () { setupSheet(); },
    potato: function () { potatoSheet(); },
    'act-log': function () { if (ui.active) { toast('Finish or discard the workout in progress first.'); return; } activitySheet(); },
    'act-eff': function (el) { $('actForm').dataset.eff = el.dataset.v; Array.prototype.forEach.call(el.parentNode.children, function (b) { b.setAttribute('aria-pressed', b === el ? 'true' : 'false'); }); previewActivity(); },
    'act-open': function (el) { activityHistory(el.dataset.id); },
    'act-del': function (el) {
      openSheet('<h2>Remove this entry?</h2><p>The activity, its plate and its XP are deleted.</p>' +
        '<div class="row-btn"><button class="btn" data-act="act-del-yes" data-id="' + esc(el.dataset.id) + '" data-wid="' + esc(el.dataset.wid) + '">Remove</button><button class="btn ghost" data-act="act-open" data-id="' + esc(el.dataset.id) + '">Keep it</button></div>');
    },
    'act-del-yes': function (el) { removeActivity(el.dataset.id, el.dataset.wid); },
    lift: function (el) { liftSheet(el.dataset.id); },
    'lift-del': function (el) {
      openSheet('<h2>Remove this entry?</h2><p>The sets logged for this lift in that workout are deleted. The workout, its plate and its XP stay.</p>' +
        '<div class="row-btn"><button class="btn" data-act="lift-del-yes" data-id="' + esc(el.dataset.id) + '" data-wid="' + esc(el.dataset.wid) + '">Remove</button><button class="btn ghost" data-act="lift" data-id="' + esc(el.dataset.id) + '">Keep it</button></div>');
    },
    'lift-del-yes': function (el) { removeLift(el.dataset.id, el.dataset.wid); },
    rules: function () { rulesSheet(); },
    'sheet-close': function () { closeSheet(); },
    'su-sex': function (el) { $('setupForm').dataset.sex = el.dataset.v; Array.prototype.forEach.call(el.parentNode.children, function (b) { b.setAttribute('aria-pressed', b === el ? 'true' : 'false'); }); previewSetup(); },
    'p-min': function () { hidePlayer(); render(); },
    'p-quit': function () {
      openSheet('<h2>Discard this workout?</h2><p>The sets you ticked will not be saved and no plate goes on the bar.</p><div class="row-btn"><button class="btn" data-act="p-quit-yes">Discard</button><button class="btn ghost" data-act="sheet-close">Keep going</button></div>');
    },
    'p-quit-yes': function () { ui.active = null; persistActive(); closeSheet(); hidePlayer(); render(); },
    set: function (el) { toggleSet(el); },
    tier: function (el) { changeTier(el.dataset.key, +el.dataset.d); },
    'rest-skip': function () { stopRest(); },
    finish: function () { finishWorkout(); },
    feel: function (el) { setFeel(el.dataset.id, el.dataset.feel, el); },
    quick: function (el) {
      var f = (ui.suggest || [])[+el.dataset.i]; if (!f) return;
      var err = addFood(f.name, f.kcal, f.protein); if (err) { toast(err); return; }
      $('foodName').value = ''; commit(); toast('Added ' + f.name + '.');
    },
    'del-food': function (el) {
      var d = markDay(ui.fuelDate); d.food = d.food.filter(function (f) { return f.id !== el.dataset.id; });
      if (d.closed) d.closed = null;
      commit();
    },
    'fuel-day': function (el) { var n = L.addDays(ui.fuelDate, +el.dataset.d); if (n > today()) return; ui.fuelDate = n; render(); },
    'close-day': function (el) { doClose(el.dataset.date); },
    reopen: function (el) { var d = markDay(el.dataset.date); d.closed = null; commit(); },
    'backup-save': function () { saveBackup(); },
    'backup-pick': function () { $('backupFile').value = ''; $('backupFile').click(); },
    'restore-yes': function () {
      var d = pendingRestore; if (!d) return;
      adopt({ profile: d.profile, days: d.days }); ui.active = null; persistActive(); ui.pick = null;
      closeSheet(); saveMirror(); ui.lastLevel = level(); render(); toast('Backup restored.');
    },
    'install-dismiss': function () { lsSet(LSK.hint, 1); renderInstall(); },
    'reward-close': function () { closeReward(); },
    recap: function () { showRecap(L.addDays(L.mondayOf(today()), -7)); },
    'lock-device': function () { if (window.LTBLock) window.LTBLock.lockDevice(); },
    'lock-copy': function () {
      var box = $('lockCode'), done = function () { toast('Lock code copied.'); };
      try { navigator.clipboard.writeText(box.value).then(done, function () { box.focus(); box.select(); }); } catch (e) { box.focus(); box.select(); }
    }
  };
  function bind() {
    document.addEventListener('click', function (ev) {
      if (ev.target === $('sheet')) { closeSheet(); return; }
      var el = ev.target.closest('[data-act]'); if (!el || el.disabled) return;
      var fn = ACT[el.dataset.act]; if (fn) fn(el);
    });
    document.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (ev.target.id === 'foodForm') {
        var err = addFood($('foodName').value, $('foodKcal').value === '' ? NaN : $('foodKcal').value, $('foodProtein').value);
        if (err) { $('foodErr').hidden = false; $('foodErr').textContent = err; return; }
        $('foodErr').hidden = true; ev.target.reset(); commit(); $('foodName').focus();
      } else if (ev.target.id === 'weightForm') {
        var v = parseFloat($('weightIn').value);
        if (!(v >= 70 && v <= 700)) { toast('Enter a weight between 70 and 700 lb.'); return; }
        var t = today(); getDay(t).weight = Math.round(v * 10) / 10;
        if (!S.profile.startWeight) { S.profile.startWeight = getDay(t).weight; markProfile(); }
        markDay(t); commit(); toast('Logged ' + getDay(t).weight + ' lb.');
      } else if (ev.target.id === 'setupForm') saveSetup();
      else if (ev.target.id === 'actForm') saveActivity();
      else if (ev.target.id === 'lockMakeForm') makeLock();
    });
    document.addEventListener('input', function (ev) {
      var el = ev.target;
      if (el.id === 'foodName') renderSuggest();
      else if (el.dataset && el.dataset.f && ui.active && el.closest('.srow')) {
        var row = el.closest('.srow'), key = row.dataset.key, arr = ui.active.log[key] || (ui.active.log[key] = []), i = +row.dataset.i;
        (arr[i] || (arr[i] = { w: '', r: '' }))[el.dataset.f] = el.value;
        persistActive(); paintEx(key);
      }
      else if (el.closest && el.closest('#setupForm')) previewSetup();
      else if (el.id === 'acKind') fillActivity();
      else if (el.closest && el.closest('#actForm')) previewActivity();
    });
    document.addEventListener('keydown', function (ev) { if (ev.key !== 'Escape') return; if (!$('sheet').hidden) closeSheet(); else if (!$('reward').hidden) closeReward(); });
    var overChart = function (ev) { if (ev.target.closest && ev.target.closest('#wChart')) chartHover(ev); else chartLeave(); };
    document.addEventListener('pointermove', overChart);
    document.addEventListener('pointerdown', overChart);
    window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (TABS.indexOf(h) >= 0 && h !== ui.tab) setTab(h); });
    var newDay = function () {
      if (today() === ui.lastDay) return;
      ui.lastDay = today(); ui.fuelDate = today(); ui.pick = null;
      maintenance();
    };
    document.addEventListener('visibilitychange', function () { if (!document.hidden) newDay(); });
    document.addEventListener('change', function (ev) {
      if (ev.target.id === 'backupFile' && ev.target.files && ev.target.files[0]) readBackup(ev.target.files[0]);
      else if (ev.target.id === 'acKind') fillActivity();
    });
    setInterval(newDay, 60000);
  }

  // ------------------------------------------------------------------ boot
  adopt(lsGet(KEY));
  ui.active = lsGet(LSK.active) || null;
  if (ui.active && !ui.active.log) ui.active.log = {};
  if (ui.active && !ui.active.done) ui.active.done = {};
  if (ui.active && !Plan.buildSession(ui.active.type, ui.active.size, S.profile.tiers, ui.active.variant)) ui.active = null;
  var h0 = location.hash.slice(1);
  if (TABS.indexOf(h0) >= 0) ui.tab = h0;
  bind();
  paintLockCard();
  maintenance();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* not supported */ }
})();
