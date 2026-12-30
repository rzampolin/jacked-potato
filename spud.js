/* Jacked Potato: the potato itself. Twelve forms, one per rank, drawn as flat SVG.
   Pure strings, no DOM. Needs the #spudClip clip path that index.html defines once. */
(function (root) {
  'use strict';

  var BODY = 'M60 34c20-2 36 14 35 38-1 24-17 37-37 36-20-1-33-15-32-37 1-22 15-36 34-37z';
  var INK = '#1B1B1B', RED = '#E5484D', GOLD = '#EDBB18';

  // skin, shade, spot colours; m = muscle from 0 to 1
  var FORMS = [
    { id: 'raw',     skin: '#B58B52', shade: '#94703E', spot: '#75552D', m: 0,    limbs: false, pose: 'none',  face: 'sleepy' },
    { id: 'scrub',   skin: '#D6B074', shade: '#B98F52', spot: '#A47C42', m: 0.1,  limbs: true,  pose: 'down',  face: 'open' },
    { id: 'peel',    skin: '#F1DFA2', shade: '#D8C079', spot: '#C4A95F', m: 0.2,  limbs: true,  pose: 'down',  face: 'keen' },
    { id: 'parboil', skin: '#F0D184', shade: '#D6B25E', spot: '#BF9A48', m: 0.35, limbs: true,  pose: 'curl',  face: 'keen',  band: true },
    { id: 'baked',   skin: '#C9975A', shade: '#A6743B', spot: '#8A5C2A', m: 0.5,  limbs: true,  pose: 'flex1', face: 'grin',  band: true },
    { id: 'twice',   skin: '#C9975A', shade: '#A6743B', spot: '#8A5C2A', m: 0.6,  limbs: true,  pose: 'flex',  face: 'grin',  band: true },
    { id: 'loaded',  skin: '#CC9C5E', shade: '#A6743B', spot: '#8A5C2A', m: 0.75, limbs: true,  pose: 'flex',  face: 'grin',  band: true },
    { id: 'fully',   skin: '#CC9C5E', shade: '#A6743B', spot: '#8A5C2A', m: 0.9,  limbs: true,  pose: 'flex',  face: 'grin',  band: true },
    { id: 'stud',    skin: '#D2A262', shade: '#A97940', spot: '#8A5C2A', m: 0.9,  limbs: true,  pose: 'hips',  face: 'shades', band: true },
    { id: 'titan',   skin: '#D2A262', shade: '#A97940', spot: '#8A5C2A', m: 1,    limbs: true,  pose: 'wide',  face: 'keen',  band: true },
    { id: 'excouch', skin: '#D6A866', shade: '#AC7C42', spot: '#8A5C2A', m: 1,    limbs: true,  pose: 'hero',  face: 'grin',  band: true },
    { id: 'jacked',  skin: '#D6B074', shade: '#B98F52', spot: '#A47C42', m: 1.1,  limbs: true,  pose: 'over',  face: 'keen',  band: true }
  ];

  function mx(x) { return 120 - x; }
  function n(v) { return Math.round(v * 10) / 10; }

  // One arm on the left side; side = 1 mirrors it to the right. Returns the path, the hand and the point before it.
  var ARM = {
    down:  { d: [[33, 67], 'C', [23, 71], [25, 80], [24, 88]], hand: [24, 89], prev: [25, 80] },
    curl:  { d: [[33, 67], 'C', [22, 71], [19, 80], [23, 85], 'L', [19, 70]], hand: [19, 68], prev: [23, 85] },
    flex:  { d: [[33, 63], 'L', [16, 60], 'L', [21, 43]], hand: [21, 41], prev: [16, 60], bicep: [25, 57] },
    hips:  { d: [[33, 64], 'L', [16, 75], 'L', [28, 86]], hand: [29, 87], prev: [16, 75] },
    up:    { d: [[33, 63], 'L', [21, 41]], hand: [20.5, 38], prev: [33, 63] },
    wide:  { d: [[31, 64], 'C', [14, 66], [10, 78], [13, 88]], hand: [13, 90], prev: [11, 78] },
    over:  { d: [[34, 64], 'C', [27, 50], [29, 35], [36, 23]], hand: [36, 22], prev: [29, 35] }
  };
  function arm(name, side) {
    var a = ARM[name], fx = side ? mx : function (x) { return x; };
    var pt = function (p) { return fx(p[0]) + ' ' + p[1]; }, d = '';
    a.d.forEach(function (s, i) { d += typeof s === 'string' ? s : (i === 0 ? 'M' : ' ') + pt(s); });
    return { d: d, hand: [fx(a.hand[0]), a.hand[1]], prev: [fx(a.prev[0]), a.prev[1]], bicep: a.bicep ? [fx(a.bicep[0]), a.bicep[1]] : null };
  }
  var POSES = { down: ['down', 'down'], curl: ['down', 'curl'], flex1: ['hips', 'flex'], flex: ['flex', 'flex'], hips: ['hips', 'hips'],
    wide: ['wide', 'wide'], hero: ['hips', 'up'], over: ['over', 'over'] };

  function dumbbell(x, y, k, col) {
    var w = 3.4 * k, h = 8 * k, gap = 3.2 * k;
    return '<rect x="' + n(x - gap - w) + '" y="' + n(y - 1.2 * k) + '" width="' + n(2 * (gap + w)) + '" height="' + n(2.4 * k) + '" rx="1" fill="#8E959D"/>' +
      '<rect x="' + n(x - gap - w) + '" y="' + n(y - h / 2) + '" width="' + n(w) + '" height="' + n(h) + '" rx="1.2" fill="' + col + '"/>' +
      '<rect x="' + n(x + gap) + '" y="' + n(y - h / 2) + '" width="' + n(w) + '" height="' + n(h) + '" rx="1.2" fill="' + col + '"/>';
  }
  function star(x, y, r, col) {
    var q = r * 0.28;
    return '<path d="M' + x + ' ' + n(y - r) + 'L' + n(x + q) + ' ' + n(y - q) + 'L' + n(x + r) + ' ' + y + 'L' + n(x + q) + ' ' + n(y + q) + 'L' + x + ' ' + n(y + r) + 'L' + n(x - q) + ' ' + n(y + q) + 'L' + n(x - r) + ' ' + y + 'L' + n(x - q) + ' ' + n(y - q) + 'z" fill="' + col + '"/>';
  }

  function face(kind) {
    var o = '';
    if (kind === 'sleepy') {
      o += '<path d="M44 71q5 3.5 10 0M66 70q5 3.5 10 0" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
      o += '<path d="M55 84h10" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
      return o;
    }
    if (kind === 'shades') {
      o += '<path d="M33 63L43 66M87 62L79 65" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>';
      o += '<path d="M41 64h17l-1.5 8a5 5 0 0 1-5 4h-4a5 5 0 0 1-5-4zM62 63.4h17l-1.5 8a5 5 0 0 1-5 4h-4a5 5 0 0 1-5-4z" fill="' + INK + '"/>';
      o += '<path d="M57 65.5h6" fill="none" stroke="' + INK + '" stroke-width="2.4"/>';
      o += '<path d="M45 67l4 5M66 66.4l4 5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>';
      o += '<path d="M52 84q8 5 17-3" fill="none" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round"/>';
      return o;
    }
    o += '<circle cx="49" cy="71" r="4.4" fill="' + INK + '"/><circle cx="71" cy="70" r="4.4" fill="' + INK + '"/>';
    o += '<circle cx="50.5" cy="69.5" r="1.4" fill="#fff"/><circle cx="72.5" cy="68.5" r="1.4" fill="#fff"/>';
    if (kind === 'keen' || kind === 'grin') o += '<path d="M42 64l10 2.5M78 63l-10 3" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
    if (kind === 'grin') o += '<path d="M50 81.5q10 3 20-1q-1 10-10 10.5q-9 .5-10-9.5z" fill="' + INK + '"/><path d="M52.5 83.4q8 2 15-.6l-.6 2.6q-7 2-13.6.4z" fill="#fff"/>';
    else o += '<path d="M51 83q9 ' + (kind === 'open' ? 6 : 8) + ' 18-1" fill="none" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round"/>';
    return o;
  }

  // Things that sit on the head, by form.
  var MOUND = 'M40 47C35 37 43 30 50 33C52 24 66 22 69 31C77 28 85 36 80 47Q60 54 40 47z';
  function topping(id) {
    var o = '';
    if (id === 'raw') {
      o += '<path d="M47 39q-4-7 1-12M58 35q1-6 6-8" fill="none" stroke="#D9CBA3" stroke-width="3.4" stroke-linecap="round"/>';
      o += '<circle cx="48.4" cy="26.6" r="2.4" fill="#C7D48A"/><circle cx="64.4" cy="26.6" r="2.2" fill="#C7D48A"/>';
    } else if (id === 'baked') {
      o += '<path d="M44 45L51 36L56 41L61 32L66 40L72 35L77 45Q60 52 44 45z" fill="#F7E9B5"/>';
      o += '<path d="M54 44l3-4M64 44l-2-5" fill="none" stroke="#E2CD8B" stroke-width="1.6" stroke-linecap="round"/>';
      o += '<rect x="56" y="34" width="9" height="7" rx="1.4" fill="#F5C518" transform="rotate(-12 60 37)"/>';
    } else if (id === 'twice') {
      o += '<path d="' + MOUND + '" fill="#F3DB8E"/>';
      o += '<path d="M45 41q4-5 8-1M57 31q4-4 8 0M70 38q4-3 7 1M52 45q4-3 8 0M64 46q4-3 8-1" fill="none" stroke="#C98F2B" stroke-width="2.4" stroke-linecap="round"/>';
    } else if (id === 'loaded' || id === 'fully' || id === 'stud' || id === 'titan' || id === 'excouch') {
      var more = id !== 'loaded';
      if (more) o += '<path d="M36 48C31 36 41 27 50 31C53 20 68 19 71 29C80 25 90 36 84 49q-1 6-4 5t-3-5q-2 6-5 6t-4-5q-4 3-8 3t-8-3q-1 5-4 5t-4-6q0 5-3 6t-5-7z" fill="#F2A83B"/>';
      o += '<path d="' + MOUND + '" fill="#FBF8F0"/>';
      o += '<path d="M56 26q4-7 9-2" fill="none" stroke="#FBF8F0" stroke-width="4" stroke-linecap="round"/>';
      o += '<path d="M46 43q6 4 12 1M66 37q5 3 9 0" fill="none" stroke="#E4DFD2" stroke-width="1.6" stroke-linecap="round"/>';
      [[47, 37, 30], [58, 33, -20], [68, 43, 50], [74, 36, -35], [54, 45, 10]].forEach(function (c) {
        o += '<rect x="' + (c[0] - 2.6) + '" y="' + (c[1] - 1) + '" width="5.2" height="2" rx="1" fill="#2DA85F" transform="rotate(' + c[2] + ' ' + c[0] + ' ' + c[1] + ')"/>';
      });
      if (more) [[51, 40, -25], [63, 41, 20], [70, 32, 40], [44, 45, 15]].forEach(function (c) {
        o += '<rect x="' + (c[0] - 2.4) + '" y="' + (c[1] - 1.6) + '" width="4.8" height="3.2" rx=".9" fill="#A5402E" transform="rotate(' + c[2] + ' ' + c[0] + ' ' + c[1] + ')"/>';
      });
    }
    return o;
  }

  /* Draw one form. o.gear = { sneakers, bands, chalk, gold, sprout } */
  function draw(i, o) {
    o = o || {};
    var f = FORMS[Math.max(0, Math.min(FORMS.length - 1, i))], g = o.gear || {}, out = '', aw = 5 + 4 * f.m;
    var clip = ' clip-path="url(#spudClip)"';
    if (f.id === 'raw') out += '<g transform="rotate(-7 60 74)">';

    if (f.id === 'excouch') out += '<path d="M36 58L14 106Q60 118 106 106L84 58z" fill="#C7302F"/><path d="M36 58L14 106Q24 109 34 110L44 62z" fill="#A82625"/>';

    var arms = [], pose = POSES[f.pose];
    if (f.limbs) {
      var shoe = g.sneakers;
      out += '<path d="M48 103v9' + (shoe ? '' : 'h-8') + 'M72 103v9' + (shoe ? '' : 'h8') + '" fill="none" stroke="' + f.shade + '" stroke-width="' + n(6 + f.m) + '" stroke-linecap="round" stroke-linejoin="round"/>';
      if (shoe) [0, 1].forEach(function (s) {
        var x = s ? 69 : 36;
        out += '<path d="M' + (s ? x : x + 15) + ' 107h' + (s ? 9 : -9) + 'q' + (s ? 6 : -6) + ' 1 ' + (s ? 6 : -6) + ' 6v1h' + (s ? -15 : 15) + 'z" fill="#2F6FE0"/>' +
          '<rect x="' + (x - 0.5) + '" y="112.6" width="16" height="2.6" rx="1.3" fill="#fff"/>';
      });
      arms = [arm(pose[0], 0), arm(pose[1], 1)];
      arms.forEach(function (a) {
        out += '<path d="' + a.d + '" fill="none" stroke="' + f.shade + '" stroke-width="' + n(aw) + '" stroke-linecap="round" stroke-linejoin="round"/>';
        if (a.bicep) out += '<ellipse cx="' + a.bicep[0] + '" cy="' + n(a.bicep[1] - 1.5 * f.m) + '" rx="' + n(5 + 4.5 * f.m) + '" ry="' + n(3.2 + 4.2 * f.m) + '" fill="' + f.shade + '"/>';
      });
      if (f.m >= 1) out += '<ellipse cx="31" cy="63" rx="8" ry="6.5" fill="' + f.shade + '"/><ellipse cx="89" cy="62" rx="8" ry="6.5" fill="' + f.shade + '"/>';
    }
    if (f.id === 'jacked') {
      out += '<rect x="6" y="19" width="108" height="5" rx="2.5" fill="#B9BFC6"/>' +
        '<rect x="9" y="3" width="9" height="37" rx="3" fill="' + RED + '"/><rect x="20" y="8" width="7" height="27" rx="3" fill="' + GOLD + '"/>' +
        '<rect x="102" y="3" width="9" height="37" rx="3" fill="' + RED + '"/><rect x="93" y="8" width="7" height="27" rx="3" fill="' + GOLD + '"/>';
    }

    out += '<path d="' + BODY + '" fill="' + f.skin + '"/>';
    out += '<path d="M28 80c6 17 19 26 33 26 16 0 29-10 33-26-7 13-19 20-33 20-15 0-27-8-33-20z" fill="' + f.shade + '" opacity=".6"/>';
    out += '<ellipse cx="40" cy="91" rx="3" ry="2" fill="' + f.spot + '"/><ellipse cx="83" cy="88" rx="2.5" ry="1.8" fill="' + f.spot + '"/><ellipse cx="66" cy="43" rx="2.2" ry="1.6" fill="' + f.spot + '"/>';

    // skins and wraps, clipped to the body
    if (f.id === 'raw') {
      out += '<g' + clip + ' fill="#6C4E2A" opacity=".55"><path d="M26 58q10-6 16 2t-4 12q-9 2-12-4z"/><path d="M72 92q10-5 18 1t-2 14q-12 4-18-3z"/><path d="M78 40q8-2 12 5t-4 9q-8 0-10-6z"/><circle cx="50" cy="98" r="3"/><circle cx="34" cy="84" r="2.2"/></g>';
    }
    if (f.id === 'peel') {
      out += '<g' + clip + '><path d="M20 96q10-3 20 0t20 0t20 0t20 0V112H20z" fill="#B98F52"/></g>';
      out += '<path d="M100 108q8-2 8-8t-6-5q-4 1-3 5" fill="none" stroke="#B98F52" stroke-width="4" stroke-linecap="round"/>';
    }
    if (f.id === 'baked' || f.id === 'twice') {
      out += '<g' + clip + '><path d="M20 90l6-6 7 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6 7 6 7-6V112H20z" fill="#C9CED4"/>' +
        '<path d="M33 90l4 20M47 90l-2 20M61 90l3 20M75 90l-4 20M89 90l-5 20" fill="none" stroke="#A9B0B8" stroke-width="1.3"/></g>';
    }
    if (f.id === 'titan' || f.id === 'excouch') {
      out += '<g' + clip + '><rect x="20" y="91" width="80" height="10" fill="#3B2A1D"/><rect x="20" y="92.2" width="80" height="1.2" fill="#5A4130"/></g>' +
        '<rect x="54" y="89.6" width="12" height="12.8" rx="2" fill="' + GOLD + '"/><rect x="57" y="92.6" width="6" height="6.8" rx="1" fill="#3B2A1D"/>';
    }
    if (f.id === 'jacked') out += '<path d="M60 92v13M52 95.5q8 2.5 16 0M53 101q7 2.5 14 0" fill="none" stroke="' + f.shade + '" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>';

    out += topping(f.id);
    if (g.sprout) {
      var sy = f.id === 'jacked' ? 33 : (/loaded|fully|stud|titan|excouch|twice/.test(f.id) ? 24 : 34);
      var sx = f.id === 'jacked' ? 70 : 60;
      out += '<path d="M' + sx + ' ' + (sy + 2) + 'v-7" fill="none" stroke="#2DA85F" stroke-width="2.2" stroke-linecap="round"/>' +
        '<path d="M' + sx + ' ' + (sy - 5) + 'q-8-1-8-8q8 0 8 8zM' + sx + ' ' + (sy - 5) + 'q7-2 7-9q-8 1-7 9z" fill="#3CC274"/>';
    }

    var hb = g.gold ? GOLD : RED;
    if (f.band || g.gold) {
      out += '<path d="M30 57c14-9 46-11 62-3" fill="none" stroke="' + hb + '" stroke-width="7" stroke-linecap="round"/>';
      out += '<path d="M91 53l10-6M92 56l9 4" fill="none" stroke="' + hb + '" stroke-width="4" stroke-linecap="round"/>';
    }
    if (f.id !== 'raw') out += '<ellipse cx="40" cy="80" rx="5" ry="3" fill="' + RED + '" opacity="' + (f.id === 'parboil' ? '.5' : '.3') + '"/><ellipse cx="80" cy="79" rx="5" ry="3" fill="' + RED + '" opacity="' + (f.id === 'parboil' ? '.5' : '.3') + '"/>';
    out += face(f.face);

    // hands, and whatever they hold
    arms.forEach(function (a, s) {
      var dx = a.prev[0] - a.hand[0], dy = a.prev[1] - a.hand[1], len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
      if (g.bands) out += '<path d="M' + n(a.hand[0] + ux * 5.5) + ' ' + n(a.hand[1] + uy * 5.5) + 'L' + n(a.hand[0] + ux * 9.5) + ' ' + n(a.hand[1] + uy * 9.5) + '" stroke="#fff" stroke-width="' + n(aw + 1.6) + '" fill="none"/>';
      var held = '';
      if (f.id === 'peel' && s === 1) held = dumbbell(a.hand[0] + 1, a.hand[1] + 1, 1.15, '#59616B');
      if (f.id === 'parboil' && s === 1) held = dumbbell(a.hand[0], a.hand[1], 1.35, '#2DB56B');
      if (f.id === 'titan') held = dumbbell(a.hand[0], a.hand[1] + 2, 1.7, '#3A4048');
      out += held;
      out += '<circle cx="' + a.hand[0] + '" cy="' + a.hand[1] + '" r="' + n(Math.max(4.2, aw * 0.68)) + '" fill="' + (g.chalk ? '#F4F1EA' : f.skin) + '"' + (g.chalk ? ' stroke="#CFCABD" stroke-width=".8"' : '') + '/>';
      if (g.chalk) out += '<circle cx="' + n(a.hand[0] + (s ? 6 : -6)) + '" cy="' + n(a.hand[1] - 5) + '" r="1.3" fill="#E9E5DB"/><circle cx="' + n(a.hand[0] + (s ? 8 : -8)) + '" cy="' + n(a.hand[1] + 1) + '" r=".9" fill="#E9E5DB"/>';
    });

    // air around it
    if (f.id === 'raw') out += '</g><path d="M92 26h7l-7 8h7M103 14h5l-5 6h5" fill="none" stroke="#8E959D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
    if (f.id === 'scrub') out += star(22, 46, 6, '#6DB7F2') + star(100, 40, 7.5, '#6DB7F2') + star(89, 27, 4, '#6DB7F2') +
      '<path d="M16 66q-3 5 0 7t3-2q0-2-3-5zM104 62q-3 5 0 7t3-2q0-2-3-5z" fill="#6DB7F2"/>';
    if (f.id === 'parboil') out += '<path d="M46 30q-4-5 0-9t0-9M60 27q-4-5 0-9t0-9M74 30q-4-5 0-9t0-9" fill="none" stroke="#AEB8C2" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path d="M27 54q-3 5 0 7t3-2q0-2-3-5z" fill="#6DB7F2"/>';
    if (f.id === 'baked') out += '<path d="M52 26q-3-4 0-7t0-7M68 26q-3-4 0-7t0-7" fill="none" stroke="#AEB8C2" stroke-width="2.4" stroke-linecap="round"/>';
    if (f.id === 'jacked') out += star(60, 9, 5, GOLD) + star(110, 52, 4.5, GOLD) + star(11, 56, 4, GOLD);
    return out;
  }

  function svg(i, o) {
    o = o || {};
    return '<svg class="spud' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 120 120"' + (o.label ? ' role="img" aria-label="' + o.label + '"' : ' aria-hidden="true"') + '>' + draw(i, o) + '</svg>';
  }

  root.Spud = { svg: svg, draw: draw, BODY: BODY, count: FORMS.length };
})(typeof window !== 'undefined' ? window : globalThis);
