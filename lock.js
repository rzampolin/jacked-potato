/* Jacked Potato: site lock and app loader.
   This is a lock screen, not strong security. The code is public, so anyone technical could run their own copy.
   What it does: your hosted copy will not open on a device until the passphrase has been entered there once. */
(function () {
  'use strict';
  var KEY = 'ltb.unlock', APP = ['plan.js', 'logic.js', 'spud.js', 'app.js'], ITER = 600000;
  var enc = new TextEncoder();

  function b64(buf) {
    var s = '', b = new Uint8Array(buf);
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(str) {
    var s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
  // passphrase -> 32-byte key (slow on purpose), key -> check value
  function derive(pass, salt, iter) {
    return crypto.subtle.importKey('raw', enc.encode(String(pass).normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, k, 256); });
  }
  function check(key) { return crypto.subtle.digest('SHA-256', key).then(b64); }
  function parse(code) {
    var p = String(code || '').trim().split('.');
    if (p.length !== 4 || p[0] !== 'ltb1') return null;
    var iter = parseInt(p[1], 10);
    if (!(iter >= 100000 && iter <= 5000000)) return null;
    try { return { iter: iter, salt: unb64(p[2]), check: p[3] }; } catch (e) { return null; }
  }
  function loadApp() {
    var i = 0;
    (function next() {
      if (i >= APP.length) return;
      var s = document.createElement('script');
      s.src = APP[i++]; s.onload = next;
      document.body.appendChild(s);
    })();
  }

  var cfg = parse(window.LTB_LOCK), hasCrypto = !!(window.crypto && crypto.subtle);
  // Used by the Site lock card in the app.
  window.LTBLock = {
    configured: !!cfg,
    make: function (pass) {
      if (!hasCrypto) return Promise.reject(new Error('no crypto'));
      var salt = crypto.getRandomValues(new Uint8Array(16));
      return derive(pass, salt, ITER).then(check).then(function (c) { return 'ltb1.' + ITER + '.' + b64(salt) + '.' + c; });
    },
    lockDevice: function () { try { localStorage.removeItem(KEY); } catch (e) { /* nothing stored */ } location.reload(); }
  };

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
  if (!cfg) { loadApp(); return; }

  var el = document.getElementById('lock'), form = document.getElementById('lockForm'), input = document.getElementById('lockPass'),
    msg = document.getElementById('lockMsg'), btn = document.getElementById('lockBtn');
  function say(text) { msg.textContent = text; msg.hidden = false; }
  function open() { el.hidden = true; loadApp(); }
  function show() { el.hidden = false; try { input.focus(); } catch (e) { /* focus is optional */ } }

  if (!hasCrypto) { el.hidden = false; btn.disabled = true; say('This browser cannot check the passphrase. Open the site over https in Safari or Chrome.'); return; }
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { saved = null; }
  var remembered = saved ? Promise.resolve().then(function () { return check(unb64(saved)); }).then(function (c) { return c === cfg.check; }, function () { return false; }) : Promise.resolve(false);
  remembered.then(function (ok) { if (ok) open(); else show(); });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var pass = input.value;
    if (!pass) return;
    btn.disabled = true; btn.textContent = 'Checking…'; msg.hidden = true;
    derive(pass, cfg.salt, cfg.iter).then(function (key) {
      return check(key).then(function (c) { return { ok: c === cfg.check, key: key }; });
    }).then(function (r) {
      btn.disabled = false; btn.textContent = 'Unlock';
      if (!r.ok) { say('That passphrase does not match.'); input.select(); return; }
      try { localStorage.setItem(KEY, b64(r.key)); } catch (e) { /* will ask again next time */ }
      input.value = ''; open();
    }, function () { btn.disabled = false; btn.textContent = 'Unlock'; say('Could not check the passphrase on this device.'); });
  });
})();
