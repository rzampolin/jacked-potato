/* Jacked Potato: scoring, calories, streaks and projections.
   Pure functions over { profile, days }. No DOM, no storage. */
(function (root) {
  'use strict';
  var Plan = root.Plan;
  var DAY = 86400000;

  // ---------- dates (local calendar days as 'YYYY-MM-DD', weeks start Monday)
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dstr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseD(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
  function addDays(s, n) { var d = parseD(s); d.setDate(d.getDate() + n); return dstr(d); }
  function diffDays(a, b) { return Math.round((parseD(b) - parseD(a)) / DAY); }
  function dow(s) { return (parseD(s).getDay() + 6) % 7; }
  function mondayOf(s) { return addDays(s, -dow(s)); }
  function weekDates(mon) { return [0, 1, 2, 3, 4, 5, 6].map(function (i) { return addDays(mon, i); }); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  function emptyDay(date) { return { date: date, workouts: [], food: [], weight: null, avail: null, closed: null, pass: false, t: null }; }
  function dayOf(state, date) { return state.days[date] || emptyDay(date); }

  // ---------- levels
  function levelNeed(n) { return 300 + 100 * (n - 1); }
  function levelInfo(xp) {
    var lvl = 1, rem = Math.max(0, Math.floor(xp || 0));
    while (rem >= levelNeed(lvl)) { rem -= levelNeed(lvl); lvl++; }
    return { level: lvl, into: rem, need: levelNeed(lvl) };
  }
  var RANKS = [[1, 'Raw spud'], [2, 'Scrubbed'], [3, 'Peeled'], [5, 'Parboiled'], [7, 'Baked'], [10, 'Twice baked'],
    [13, 'Loaded'], [16, 'Fully loaded'], [20, 'Spud stud'], [25, 'Tater titan'], [32, 'Ex-couch potato'], [40, 'Jacked potato']];
  function rankIndex(level) { var i = 0; RANKS.forEach(function (r, k) { if (level >= r[0]) i = k; }); return i; }
  function rankTitle(level) { return RANKS[rankIndex(level)][1]; }
  function xpForLevel(n) { var s = 0; for (var k = 1; k < n; k++) s += levelNeed(k); return s; }

  // ---------- calories
  // Mifflin-St Jeor resting burn, times a day-job factor, minus 500 kcal per lb/week of planned loss.
  function targets(p, weightLb) {
    if (!p || !p.sex || !p.heightIn || !p.age || !weightLb) return null;
    var kg = weightLb * 0.45359237, cm = p.heightIn * 2.54;
    var bmr = 10 * kg + 6.25 * cm - 5 * p.age + (p.sex === 'm' ? 5 : -161);
    var maint = bmr * (p.job || 1.3);
    var floor = p.sex === 'm' ? 1500 : 1200;
    var raw = maint - (p.pace || 1) * 500;
    var kcal = Math.max(floor, Math.round(raw / 10) * 10);
    var protein = Math.max(80, Math.min(200, Math.round(weightLb * 0.7 / 5) * 5));
    // The range runs 15% under to 5% over the target, but its low end never drops below the floor.
    var lo = Math.max(floor, Math.round(kcal * 0.85)), hi = Math.max(Math.round(kcal * 1.05), lo + 200);
    var nlo = Math.max(Math.round(kcal * 0.75), Math.round(floor * 0.9));
    return { bmr: Math.round(bmr), maint: Math.round(maint), kcal: kcal, protein: protein, lo: lo, hi: hi, nlo: nlo, floor: floor,
      floored: raw < floor, realPace: (maint - kcal) * 7 / 3500 };
  }
  // What a day remembers of its targets. Days saved before the floor existed carry only kcal and protein.
  function dayTarget(t) { return t ? { kcal: t.kcal, protein: t.protein, lo: t.lo, hi: t.hi, nlo: t.nlo } : null; }
  function bandOf(t) {
    return { lo: t.lo || Math.round(t.kcal * 0.85), hi: t.hi || Math.round(t.kcal * 1.05), nlo: t.nlo || Math.round(t.kcal * 0.75), nhi: Math.round(t.kcal * 1.15) };
  }
  function currentWeight(state, asOf) {
    var best = null, bestDate = '';
    for (var d in state.days) {
      var x = state.days[d];
      if (x && x.weight != null && d <= asOf && d >= bestDate) { best = x.weight; bestDate = d; }
    }
    return best != null ? best : (state.profile.startWeight || null);
  }
  function dayTotals(day) {
    var k = 0, p = 0;
    (day.food || []).forEach(function (f) { k += +f.kcal || 0; p += +f.protein || 0; });
    return { kcal: Math.round(k), protein: Math.round(p), entries: (day.food || []).length };
  }
  // The range is lopsided on purpose: eating far under target earns nothing.
  function closeScore(tot, t) {
    if (!t) return { calXP: 0, proXP: 0, band: 'none' };
    var b = bandOf(t), lo = b.lo, hi = b.hi, band, calXP;
    if (tot.kcal >= lo && tot.kcal <= hi) { band = 'in'; calXP = 60; }
    else if (tot.kcal > hi && tot.kcal <= Math.max(b.nhi, hi)) { band = 'near-over'; calXP = 30; }
    else if (tot.kcal < lo && tot.kcal >= b.nlo) { band = 'near-under'; calXP = 30; }
    else if (tot.kcal > hi) { band = 'over'; calXP = 0; }
    else { band = 'under'; calXP = 0; }
    var proXP = tot.protein >= t.protein ? 40 : (tot.protein >= t.protein * 0.8 ? 20 : 0);
    return { calXP: calXP, proXP: proXP, band: band };
  }

  // ---------- quests: three a day, picked from the date so every device agrees
  var QUEST_TEXT = {
    train25: 'Train for 25 minutes or more',
    allsets: 'Finish every set in a workout',
    any: 'Do any workout, any size',
    snack: 'Do a mobility session, even the 5-minute one',
    protein: 'Hit your protein target',
    range: 'Close the day inside your calorie range',
    log3: 'Log 3 meals or snacks',
    close: 'Close out the food log',
    firstmeal: 'Log your first meal before noon',
    weigh: 'Step on the scale and log it'
  };
  function questsFor(day) {
    var date = day.date, h = hash(date), wd = dow(date), open = (day.avail || 'open') === 'open';
    var movePool = open ? ['train25', 'allsets', 'any', 'snack'] : ['snack'];
    var fuelPool = day.t ? ['protein', 'range', 'log3'] : ['log3'];
    var fuel = fuelPool[(h >>> 3) % fuelPool.length];
    var habit = (wd === 0 || wd === 4) ? 'weigh' : (fuel === 'range' ? 'firstmeal' : ['close', 'firstmeal'][(h >>> 6) % 2]);
    var ids = [movePool[h % movePool.length], fuel, habit];
    var tot = dayTotals(day), W = day.workouts || [];
    var checks = {
      train25: W.some(function (w) { return w.mins >= 25 && (w.act || (w.setsTotal && w.sets / w.setsTotal >= 0.8)); }),
      allsets: W.some(function (w) { return w.setsTotal && w.sets >= w.setsTotal; }),
      any: W.length > 0,
      snack: W.some(function (w) { return w.type === 'mobility'; }),
      protein: !!day.t && tot.protein >= day.t.protein,
      range: !!day.closed && day.closed.calXP === 60,
      log3: tot.entries >= 3,
      close: !!day.closed,
      firstmeal: (day.food || []).some(function (f) { return f.at && new Date(f.at).getHours() < 12; }),
      weigh: day.weight != null
    };
    var list = ids.map(function (id) { return { id: id, text: QUEST_TEXT[id], done: !!checks[id], xp: 25 }; });
    var doneN = list.filter(function (q) { return q.done; }).length;
    return { list: list, done: doneN, xp: doneN * 25 + (doneN === 3 ? 25 : 0), sweep: doneN === 3 };
  }

  // ---------- XP
  function dayXP(day) {
    if (!day) return { workouts: 0, logging: 0, nutrition: 0, quests: 0, total: 0 };
    var w = 0; (day.workouts || []).forEach(function (x) { w += +x.xp || 0; });
    var logging = 10 * Math.min(3, (day.food || []).length);
    var nutrition = day.closed ? (+day.closed.calXP || 0) + (+day.closed.proXP || 0) : 0;
    var quests = questsFor(day).xp;
    return { workouts: w, logging: logging, nutrition: nutrition, quests: quests, total: w + logging + nutrition + quests };
  }
  function totalXP(state) { var s = 0; for (var d in state.days) s += dayXP(state.days[d]).total; return s; }
  function weekXP(state, mon) { var s = 0; weekDates(mon).forEach(function (d) { s += dayXP(state.days[d]).total; }); return s; }

  // A finished workout: plate value scaled by sets done, a streak bonus, and a lucky roll.
  function workoutXP(sizeId, done, total, streakDays, roll) {
    var base = Plan.SIZES[sizeId].xp, frac = total ? Math.min(1, done / total) : 0, xp = base * frac;
    var streakPct = 0, luckyPct = 0;
    if (frac >= 0.8) {
      streakPct = streakDays >= 7 ? 20 : streakDays >= 3 ? 10 : 0;
      luckyPct = roll < 0.6 ? 0 : roll < 0.85 ? 10 : roll < 0.95 ? 25 : 50;
    }
    var r5 = function (x) { return Math.round(x / 5) * 5; };
    var b = r5(xp), s = r5(xp * streakPct / 100), l = r5(xp * luckyPct / 100);
    return { base: b, streak: s, lucky: l, streakPct: streakPct, luckyPct: luckyPct, total: b + s + l, frac: frac };
  }
  var MET = { lower: 5, upper: 4.5, full: 5, mobility: 2.5, cardio: 6.5 };
  function workoutKcal(type, mins, weightLb) {
    return Math.round(((MET[type] || 4) - 1) * (weightLb || 200) * 0.45359237 * mins / 60);
  }

  // ---------- activities you log yourself: walks, rides, swims, classes
  // met = effort [easy, steady, hard], rough values from the Compendium of Physical Activities. Walks use speed and incline instead.
  var ACTS = [
    { id: 'walk', name: 'Walk or incline walk', kind: 'walk', type: 'cardio' },
    { id: 'spin', name: 'Stationary bike', met: [3.5, 6.8, 8.8], type: 'cardio' },
    { id: 'bike', name: 'Bike ride', met: [4, 6.8, 10], type: 'cardio' },
    { id: 'ellip', name: 'Elliptical', met: [4, 5, 7], type: 'cardio' },
    { id: 'row', name: 'Rowing machine', met: [4.8, 7, 8.5], type: 'cardio' },
    { id: 'stairs', name: 'Stair climber', met: [5, 7.5, 9], type: 'cardio' },
    { id: 'swim', name: 'Swim', met: [4.5, 6, 8.5], type: 'cardio' },
    { id: 'hike', name: 'Hike', met: [5.3, 6, 7.3], type: 'cardio' },
    { id: 'run', name: 'Run or jog', met: [7, 9, 11], type: 'cardio' },
    { id: 'sport', name: 'Sport or pickup game', met: [4.5, 6.5, 8], type: 'cardio' },
    { id: 'yoga', name: 'Yoga or stretch class', met: [2.3, 3, 4], type: 'mobility' },
    { id: 'other', name: 'Something else', met: [3.5, 5.5, 8], type: 'cardio', named: true }
  ];
  function actDef(id) { for (var i = 0; i < ACTS.length; i++) if (ACTS[i].id === id) return ACTS[i]; return null; }
  // ACSM walking equation (running one above 4.5 mph): oxygen cost from speed and grade, as a multiple of rest.
  function walkMet(mph, inclinePct) {
    var v = mph * 26.8224, g = (inclinePct || 0) / 100, run = mph > 4.5;
    return ((run ? 0.2 : 0.1) * v + (run ? 0.9 : 1.8) * v * g + 3.5) / 3.5;
  }
  function sizeForMins(m) { return m >= 55 ? 's55' : m >= 40 ? 's40' : m >= 25 ? 's25' : m >= 15 ? 's15' : m >= 5 ? 'snack' : null; }
  // v = { act, mins, mph, incline, effort (0 to 2) }. Calories are above resting, like the built-in sessions.
  function activityCalc(v, weightLb) {
    var def = actDef(v.act); if (!def || !(v.mins > 0)) return null;
    var walk = def.kind === 'walk', met = walk ? walkMet(v.mph, v.incline) : def.met[v.effort == null ? 1 : v.effort];
    var out = { met: met, size: sizeForMins(v.mins), kcal: Math.round((met - 1) * (weightLb || 200) * 0.45359237 * v.mins / 60) };
    if (walk) { out.dist = Math.round(v.mph * v.mins / 60 * 100) / 100; out.climb = Math.round(v.mph * v.mins / 60 * 5280 * (v.incline || 0) / 100); }
    return out;
  }
  function activityIndex(state) {
    var idx = {};
    Object.keys(state.days).sort().forEach(function (d) {
      (state.days[d].workouts || []).forEach(function (w) {
        if (!w.act || !actDef(w.act)) return;
        (idx[w.act] || (idx[w.act] = [])).push({ date: d, at: w.at || 0, wid: w.id, title: w.title, mins: +w.mins || 0, mph: w.mph, incline: w.incline, dist: w.dist, climb: w.climb, effort: w.effort, kcal: w.kcal, xp: w.xp });
      });
    });
    Object.keys(idx).forEach(function (id) { idx[id].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at; }); });
    return idx;
  }

  // ---------- lifts: every logged set, by movement and rung
  // A set is [weight, reps]; either can be null. Higher score is better. Sets with no reps cannot set a record.
  function setScore(set, mode) {
    var w = set[0], r = set[1];
    if (!(r > 0)) return null;
    if (mode === 'bw') return (w > 0 ? w : 0) * 1000 + r;
    if (mode === 'assist') return -(w > 0 ? w : 0) * 1000 + r;
    return w > 0 ? w * (1 + r / 30) : null;
  }
  function bestSet(sets, mode) {
    var b = null;
    (sets || []).forEach(function (x) { var sc = setScore(x, mode); if (sc != null && (!b || sc > b.score)) b = { set: x, score: sc }; });
    return b;
  }
  function liftBest(sessions, mode) {
    var b = null;
    (sessions || []).forEach(function (x) { var y = bestSet(x.sets, mode); if (y && (!b || y.score > b.score)) b = { set: y.set, score: y.score, date: x.date }; });
    return b;
  }
  function estMax(set) { return set && set[0] > 0 && set[1] > 0 ? set[0] * (1 + set[1] / 30) : null; }
  function volume(sets) { var v = 0; (sets || []).forEach(function (x) { if (x[0] > 0 && x[1] > 0) v += x[0] * x[1]; }); return v; }
  function goodLift(l) { return !!l && !!Plan.MOVES[l.k] && !!Plan.MOVES[l.k].tiers[l.t] && Array.isArray(l.sets) && l.sets.length > 0; }
  function liftIndex(state) {
    var idx = {};
    Object.keys(state.days).sort().forEach(function (d) {
      (state.days[d].workouts || []).forEach(function (w) {
        (w.lifts || []).forEach(function (l) {
          if (!goodLift(l)) return;
          var id = l.k + ':' + l.t;
          (idx[id] || (idx[id] = [])).push({ date: d, at: w.at || 0, wid: w.id, sets: l.sets });
        });
      });
    });
    Object.keys(idx).forEach(function (id) { idx[id].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at; }); });
    return idx;
  }
  function liftList(state) {
    var idx = liftIndex(state), tiers = state.profile.tiers;
    return Object.keys(idx).map(function (id) {
      var p = id.split(':'), k = p[0], t = +p[1], v = Plan.MOVES[k].tiers[t], mode = Plan.modeOf(k, t), ss = idx[id];
      var last = ss[ss.length - 1], prev = ss.length > 1 ? ss[ss.length - 2] : null, lb = bestSet(last.sets, mode), pb = prev ? bestSet(prev.sets, mode) : null;
      var heavy = last.sets.slice().sort(function (a, b) { return (b[0] || 0) - (a[0] || 0); })[0];
      return { id: id, k: k, t: t, name: v.n, reps: v.r, mode: mode, unit: Plan.repUnit(v.r), rungs: Plan.MOVES[k].tiers.length,
        current: Plan.tierOf(tiers, k) === t, sessions: ss, last: last, lastTop: lb ? lb.set : heavy, best: liftBest(ss, mode),
        trend: lb && pb ? (lb.score > pb.score ? 1 : lb.score < pb.score ? -1 : 0) : null };
    });
  }
  function liftedOn(day) {
    var v = 0;
    ((day && day.workouts) || []).forEach(function (w) { (w.lifts || []).forEach(function (l) { if (goodLift(l) && Plan.modeOf(l.k, l.t) !== 'assist') v += volume(l.sets); }); });
    return v;
  }
  function liftedInWeek(state, mon) { var v = 0; weekDates(mon).forEach(function (d) { v += liftedOn(state.days[d]); }); return Math.round(v); }

  // ---------- streaks: a day counts if you trained, closed out the food log, or spent a rest-day pass
  function isActive(day) { return !!day && ((day.workouts && day.workouts.length > 0) || !!day.closed || !!day.pass); }
  function streak(state, today) {
    var d = today, n = 0;
    if (!isActive(state.days[d])) d = addDays(d, -1);
    while (isActive(state.days[d])) { n++; d = addDays(d, -1); }
    return n;
  }
  function bestStreak(state) {
    var dates = Object.keys(state.days).filter(function (d) { return isActive(state.days[d]); }).sort();
    var best = 0, run = 0, prev = null;
    dates.forEach(function (d) { run = (prev && diffDays(prev, d) === 1) ? run + 1 : 1; if (run > best) best = run; prev = d; });
    return best;
  }
  // Days a pass could cover: the inactive days between your last active day and today.
  function passGap(state, today) {
    var d = addDays(today, -1), gap = [];
    for (var i = 0; i < 4; i++) { if (isActive(state.days[d])) return gap; gap.push(d); d = addDays(d, -1); }
    return null; // nothing active in the last few days: no streak to save
  }

  // ---------- what to do today
  var SEQ = ['lower', 'upper', 'mobility', 'full', 'cardio', 'mobility'];
  var WHY = {
    lower: 'No lower-body lift yet this week.',
    upper: 'Upper body is next in the rotation.',
    mobility: 'Time to work on how you move.',
    full: 'A full-body lift rounds out the week.',
    cardio: 'Easy minutes that help the deficit and spare your knee.'
  };
  function recommend(state, today) {
    var day = dayOf(state, today), avail = day.avail || 'open', variant = diffDays('2026-01-05', today);
    var real = function (w) { return w.size !== 'snack'; };
    if ((day.workouts || []).some(real)) return { type: 'mobility', size: 'snack', variant: variant, why: 'You already trained today. A 5-minute snack is a bonus plate.' };
    if (avail === 'off') return { type: 'mobility', size: 'snack', variant: variant, why: 'Off day. Five minutes keeps your streak and your hips moving.' };
    var done = [];
    weekDates(mondayOf(today)).forEach(function (d) { var x = state.days[d]; if (x) (x.workouts || []).filter(real).forEach(function (w) { done.push(w.type); }); });
    var y = state.days[addDays(today, -1)], yT = {};
    if (y) (y.workouts || []).filter(real).forEach(function (w) { yT[w.type] = true; });
    var legs = yT.lower || yT.full, arms = yT.upper || yT.full;
    var ok = function (t) { return !((t === 'lower' && legs) || (t === 'upper' && arms) || (t === 'full' && (legs || arms))); };
    var pool = done.slice(), remaining = [];
    SEQ.forEach(function (t) { var i = pool.indexOf(t); if (i >= 0) pool.splice(i, 1); else remaining.push(t); });
    var list = remaining.length ? remaining : SEQ, type = null, skipped = false;
    for (var i = 0; i < list.length; i++) { if (ok(list[i])) { type = list[i]; break; } skipped = true; }
    if (!type) { type = 'mobility'; skipped = true; }
    var why = skipped ? 'Yesterday was a lift, so those muscles get a day off.' : WHY[type];
    if (avail === 'tight') why += ' Short version for a tight day.';
    return { type: type, size: avail === 'tight' ? 's15' : 's40', variant: variant, why: why };
  }

  // ---------- projection: logged intake against estimated burn, at 3,500 kcal per lb
  function projection(state, today) {
    var w0 = currentWeight(state, today), t = targets(state.profile, w0);
    if (!t) return null;
    var span = Math.max(1, Math.min(14, diffDays(state.profile.startDate || today, today) + 1));
    var intake = 0, n = 0, burn = 0;
    for (var i = 0; i < 14; i++) {
      var x = state.days[addDays(today, -i)];
      if (!x) continue;
      if (x.closed && x.closed.kcal > 0) { intake += x.closed.kcal; n++; }
      (x.workouts || []).forEach(function (w) { burn += +w.kcal || 0; });
    }
    var out = t.maint + burn / span;
    var planPace = -(t.maint - t.kcal) * 7 / 3500;
    var pace = n >= 3 ? (intake / n - out) * 7 / 3500 : null;
    return { weight: w0, targets: t, closedDays: n, intake: n ? Math.round(intake / n) : null, out: Math.round(out),
      pace: pace, planPace: planPace };
  }

  // ---------- stats and badges
  function stats(state, today) {
    var s = { workouts: 0, sets: 0, mins: 0, mobility: 0, red: 0, closed: 0, proteinDays: 0, prs: 0, lifted: 0 };
    for (var d in state.days) {
      var x = state.days[d];
      s.lifted += liftedOn(x);
      (x.workouts || []).forEach(function (w) {
        s.workouts++; s.sets += +w.sets || 0; s.mins += +w.mins || 0; s.prs += +w.prs || 0;
        if (w.type === 'mobility') s.mobility++;
        if (w.size === 's55') s.red++;
      });
      if (x.closed) { s.closed++; if (x.closed.proXP === 40) s.proteinDays++; }
    }
    var goal = state.profile.weeklyGoal || 1000, weeks = {}, hit = 0;
    for (var d2 in state.days) weeks[mondayOf(d2)] = true;
    Object.keys(weeks).forEach(function (m) { if (weekXP(state, m) >= goal) hit++; });
    s.weeksHit = hit;
    s.lifted = Math.round(s.lifted);
    s.xp = totalXP(state);
    s.level = levelInfo(s.xp).level;
    s.streak = streak(state, today);
    s.best = Math.max(bestStreak(state), s.streak);
    var cw = currentWeight(state, today);
    s.lost = state.profile.startWeight && cw ? Math.round((state.profile.startWeight - cw) * 10) / 10 : 0;
    return s;
  }
  // One week in numbers, for the Monday recap.
  function weekSummary(state, mon) {
    var s = { mon: mon, xp: 0, goal: state.profile.weeklyGoal || 1000, sessions: 0, mins: 0, sets: 0, byType: {},
      closed: 0, inRange: 0, protein: 0, active: 0, best: null };
    weekDates(mon).forEach(function (d) {
      var x = state.days[d]; if (!x) return;
      var xp = dayXP(x).total;
      s.xp += xp;
      if (isActive(x)) s.active++;
      if (xp > 0 && (!s.best || xp > s.best.xp)) s.best = { date: d, xp: xp };
      (x.workouts || []).forEach(function (w) { s.sessions++; s.mins += +w.mins || 0; s.sets += +w.sets || 0; s.byType[w.type] = (s.byType[w.type] || 0) + 1; });
      if (x.closed) { s.closed++; if (x.closed.calXP === 60) s.inRange++; if (x.closed.proXP === 40) s.protein++; }
    });
    s.hit = s.xp >= s.goal;
    s.prevXP = weekXP(state, addDays(mon, -7));
    return s;
  }
  var BADGES = [
    { id: 'first', name: 'First plate', how: 'Finish a workout', ok: function (s) { return s.workouts >= 1; } },
    { id: 'five', name: 'Five on the bar', how: 'Finish 5 workouts', ok: function (s) { return s.workouts >= 5; } },
    { id: 'w25', name: 'Twenty-five', how: 'Finish 25 workouts', ok: function (s) { return s.workouts >= 25; } },
    { id: 'red', name: 'Red plate', how: 'Finish a 55-minute session', ok: function (s) { return s.red >= 1; } },
    { id: 'hinge', name: 'Oiled hinges', how: 'Do 10 mobility sessions', ok: function (s) { return s.mobility >= 10; } },
    { id: 'week', name: 'Loaded bar', how: 'Hit a weekly goal', ok: function (s) { return s.weeksHit >= 1; } },
    { id: 'week4', name: 'Four loaded bars', how: 'Hit 4 weekly goals', ok: function (s) { return s.weeksHit >= 4; } },
    { id: 's7', name: 'Seven straight', how: 'Reach a 7-day streak', ok: function (s) { return s.best >= 7; } },
    { id: 's30', name: 'Thirty straight', how: 'Reach a 30-day streak', ok: function (s) { return s.best >= 30; } },
    { id: 'pr1', name: 'Chalked up', how: 'Beat your best set on a lift', ok: function (s) { return s.prs >= 1; } },
    { id: 'pr10', name: 'Ten records', how: 'Set 10 lift records', ok: function (s) { return s.prs >= 10; } },
    { id: 'log7', name: 'Honest week', how: 'Close out 7 food logs', ok: function (s) { return s.closed >= 7; } },
    { id: 'pro10', name: 'Protein habit', how: 'Hit protein on 10 days', ok: function (s) { return s.proteinDays >= 10; } },
    { id: 'd5', name: 'Down 5', how: 'Lose 5 lb from your start', ok: function (s) { return s.lost >= 5; } },
    { id: 'd10', name: 'Down 10', how: 'Lose 10 lb from your start', ok: function (s) { return s.lost >= 10; } },
    { id: 'd20', name: 'Down 20', how: 'Lose 20 lb from your start', ok: function (s) { return s.lost >= 20; } },
    { id: 'l5', name: 'Parboiled', how: 'Reach level 5', ok: function (s) { return s.level >= 5; } },
    { id: 'l10', name: 'Twice baked', how: 'Reach level 10', ok: function (s) { return s.level >= 10; } }
  ];
  function badges(s) { return BADGES.map(function (b) { return { id: b.id, name: b.name, how: b.how, earned: !!b.ok(s) }; }); }
  // Things the potato wears once you have earned them.
  var GEAR = [
    { id: 'sneakers', name: 'Sneakers', how: 'Finish 5 workouts', ok: function (s) { return s.workouts >= 5; } },
    { id: 'bands', name: 'Wristbands', how: 'Reach a 7-day streak', ok: function (s) { return s.best >= 7; } },
    { id: 'chalk', name: 'Chalked hands', how: 'Beat your best set on a lift', ok: function (s) { return s.prs >= 1; } },
    { id: 'gold', name: 'Gold headband', how: 'Hit 4 weekly goals', ok: function (s) { return s.weeksHit >= 4; } },
    { id: 'sprout', name: 'Lucky sprout', how: 'Reach a 30-day streak', ok: function (s) { return s.best >= 30; } }
  ];
  function gear(s) { return GEAR.map(function (g) { return { id: g.id, name: g.name, how: g.how, earned: !!g.ok(s) }; }); }

  root.Logic = {
    dstr: dstr, parseD: parseD, addDays: addDays, diffDays: diffDays, dow: dow, mondayOf: mondayOf, weekDates: weekDates, hash: hash,
    emptyDay: emptyDay, dayOf: dayOf, levelNeed: levelNeed, levelInfo: levelInfo, rankTitle: rankTitle, rankIndex: rankIndex, ranks: RANKS, xpForLevel: xpForLevel,
    targets: targets, dayTarget: dayTarget, band: bandOf,
    acts: ACTS, actDef: actDef, walkMet: walkMet, sizeForMins: sizeForMins, activityCalc: activityCalc, activityIndex: activityIndex,
    setScore: setScore, bestSet: bestSet, liftBest: liftBest, estMax: estMax, liftIndex: liftIndex, liftList: liftList, liftedInWeek: liftedInWeek, gear: gear, currentWeight: currentWeight, dayTotals: dayTotals, closeScore: closeScore,
    questsFor: questsFor, dayXP: dayXP, totalXP: totalXP, weekXP: weekXP, workoutXP: workoutXP, workoutKcal: workoutKcal,
    isActive: isActive, streak: streak, bestStreak: bestStreak, passGap: passGap, recommend: recommend,
    projection: projection, stats: stats, badges: badges, weekSummary: weekSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);
