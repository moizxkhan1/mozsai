/*! Moxy, the MOZSAI fox mascot: a small 3D fox that sits in the corner of a page.
 *
 *  Add it with one tag, anywhere in the page:
 *    <script src="mozsai-fox.js" defer></script>
 *
 *  Optional settings, as attributes on that tag:
 *    data-side="left"      corner to sit in: "right" (default) or "left"
 *    data-size="150"       width of the fox in pixels (90 to 260)
 *    data-every="14-26"    seconds between the moves it makes on its own ("off" for none)
 *    data-nap="90"         seconds without activity before it dozes off ("off" for never)
 *    data-favour="game"   moves to make more often on this page, comma separated (also read from <body data-fox-favour>)
 *    data-greet="off"      skip the wave on a visitor's first page of the session
 *    data-thoughts="off"   no thought bubbles (otherwise one every couple of minutes)
 *    data-three="…"        where to load three.js r128 from, if you host it yourself
 *
 *  From your own code:
 *    MozsaiFox.play('wave')   wave, jump, spin, nod, shake, think, celebrate, music, scratch, build, science, game, sleep, or 'random'
 *    MozsaiFox.music(true) / MozsaiFox.music(false)   keep the music move going, e.g. while a video plays with sound
 *    MozsaiFox.say('Hello')   show a short thought bubble above the fox
 *    MozsaiFox.hide() / MozsaiFox.show()
 *
 *  It waits for the page to finish loading, then fetches three.js (about 150 KB compressed).
 *  Drawing slows to 30 frames a second when the fox is only idling, 12 when it is asleep,
 *  and stops while the tab is in the background or the fox is put away.
 */
(function () {
  'use strict';
  if (window.MozsaiFox) return;
  var me = document.currentScript || {}, ds = me.dataset || {};
  function range(v, a, b) {
    if (v === 'off') return null;
    var m = /^\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*$/.exec(v || '');
    if (!m) return [a, b];
    var lo = Math.max(3, parseFloat(m[1])), hi = m[2] ? Math.max(lo, parseFloat(m[2])) : lo;
    return [lo, hi];
  }
  var CFG = {
    side: ds.side === 'left' ? 'left' : 'right',
    size: Math.max(90, Math.min(260, parseFloat(ds.size) || 150)),
    every: range(ds.every, 14, 26),
    nap: ds.nap === 'off' ? 0 : Math.max(10, parseFloat(ds.nap) || 90),
    greet: ds.greet !== 'off',
    favour: [],
    favourRaw: ds.favour || '',
    thoughts: ds.thoughts !== 'off',
    three: ds.three || 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
  };
  var THOUGHTS = [
    'Moxy likes it here.', 'Moxy wonders if clouds have a favourite shape.', 'Moxy should learn to whistle.',
    'Is it snack time yet?', 'Moxy wonders what the moon smells like.', 'Tails are underrated.',
    'Did Moxy leave the den light on?', 'Today feels like a soup day.', 'Moxy could go for a nap. Or two.',
    'Note to self: chase fewer leaves.', "Are Moxy's ears on straight?", 'Somewhere, a blueberry is waiting for Moxy.',
    'Moxy bets Moxy could outrun a bicycle.', 'Still thinking about that butterfly.', 'Mondays smell different.',
    "One day Moxy will catch Moxy's own tail.", 'Snow is just very quiet rain.', 'Moxy is having a good day.',
    'Moxy heard something. It was Moxy.'
  ];
  var MOVES = ['wave', 'jump', 'spin', 'nod', 'shake', 'think', 'celebrate', 'music', 'scratch', 'build', 'science', 'game'];
  function store(kind, key, val) {            // storage can be missing or blocked; the fox works without it
    try { var s = window[kind]; if (val === undefined) return s.getItem(key); if (val === null) s.removeItem(key); else s.setItem(key, val); } catch (e) {}
    return null;
  }

  /* ---------- the element in the corner ---------- */
  var root, canvas, hitBtn, closeBtn, tabBtn, bubble, sayT = 0, engine = null, queued = null, wantMusic = false, away = store('localStorage', 'mzfox:away') === '1';
  var MARK = '<svg viewBox="0 0 524.44 509.19" width="22" height="22" aria-hidden="true"><polygon fill="#fff" points="380.18 344.58 465.67 293.84 405.96 138.07 262.22 509.19 118.48 138.07 58.75 293.84 144.26 344.58 164.14 410.87 0 309.06 118.63 0 262.15 371.23 405.8 0 524.44 309.06 360.3 410.87 380.18 344.58"/></svg>';
  function mount() {
    var st = document.createElement('style');
    st.textContent =
      '.mzfox,.mzfox-tab{position:fixed;z-index:2147483000;bottom:max(8px,env(safe-area-inset-bottom));-webkit-tap-highlight-color:transparent}' +
      '.mzfox{--w:' + CFG.size + 'px;width:var(--w);height:calc(var(--w)*1.46)}' +
      '.mzfox[data-side=right],.mzfox-tab[data-side=right]{right:max(14px,env(safe-area-inset-right))}' +
      '.mzfox[data-side=left],.mzfox-tab[data-side=left]{left:max(14px,env(safe-area-inset-left))}' +
      '.mzfox canvas{position:absolute;bottom:-6px;width:calc(var(--w)*2);height:calc(var(--w)*2.4);max-width:none;pointer-events:none;opacity:0;transition:opacity .5s}' +
      '.mzfox[data-side=right] canvas{right:-14px}.mzfox[data-side=left] canvas{left:-14px}' +
      '.mzfox.is-ready canvas{opacity:1}' +
      '.mzfox button{appearance:none;border:0;margin:0;padding:0;cursor:pointer;font:inherit}' +
      '.mzfox-hit{position:absolute;inset:0;background:none;border-radius:42% 42% 30% 30%}' +
      '.mzfox-hit:focus-visible,.mzfox-x:focus-visible,.mzfox-tab:focus-visible{outline:2px solid #a84a24;outline-offset:3px}' +
      '.mzfox-x{position:absolute;top:2px;width:24px;height:24px;background:none;color:#8a8178;font:400 12px/24px system-ui,sans-serif!important;text-align:center;opacity:0;transition:opacity .15s,color .15s}' +
      '.mzfox-x:hover{color:#a84a24}' +
      '.mzfox[data-side=right] .mzfox-x{right:-6px}.mzfox[data-side=left] .mzfox-x{left:-6px}' +
      '.mzfox:hover .mzfox-x,.mzfox:focus-within .mzfox-x{opacity:1}' +
      '@media (hover:none){.mzfox-x{opacity:.55}}' +
      '.mzfox-say{position:absolute;bottom:calc(100% + 22px);max-width:190px;width:max-content;min-width:96px;padding:9px 16px 10px;background:#fffdf9;color:#161514;border-radius:24px;filter:drop-shadow(1px 0 0 #a84a24) drop-shadow(-1px 0 0 #a84a24) drop-shadow(0 1px 0 #a84a24) drop-shadow(0 -1px 0 #a84a24) drop-shadow(0 8px 10px rgba(28,22,19,.18));font:500 14.5px/1.3 Fredoka,ui-rounded,"Arial Rounded MT Bold",system-ui,sans-serif;letter-spacing:.005em;text-align:center;pointer-events:none;opacity:0;transform:translateY(8px) scale(.6);transition:opacity .2s,transform .2s}' +
      '.mzfox-say b{position:relative;z-index:1;font-weight:inherit}' +
      '.mzfox-say i{position:absolute;background:#fffdf9;border-radius:50%}' +
      '.mzfox-say i:nth-of-type(1){width:38px;height:38px;top:-11px;left:9%}' +
      '.mzfox-say i:nth-of-type(2){width:50px;height:50px;top:-17px;left:35%}' +
      '.mzfox-say i:nth-of-type(3){width:36px;height:36px;top:-10px;right:8%}' +
      '.mzfox-say i:nth-of-type(4){width:40px;height:40px;bottom:-11px;left:14%}' +
      '.mzfox-say i:nth-of-type(5){width:46px;height:46px;bottom:-13px;right:16%}' +
      '.mzfox-say i:nth-of-type(6){width:30px;height:30px;top:calc(50% - 15px);left:-9px}' +
      '.mzfox-say i:nth-of-type(7){width:30px;height:30px;top:calc(50% - 15px);right:-9px}' +
      '.mzfox-say::before,.mzfox-say::after{content:"";position:absolute;background:#fffdf9;border-radius:50%}' +
      '.mzfox-say::before{width:11px;height:11px;bottom:-24px}.mzfox-say::after{width:6px;height:6px;bottom:-33px}' +
      '.mzfox[data-side=right] .mzfox-say{right:2px;transform-origin:80% 130%}.mzfox[data-side=left] .mzfox-say{left:2px;transform-origin:20% 130%}' +
      '.mzfox[data-side=right] .mzfox-say::before{right:38px}.mzfox[data-side=right] .mzfox-say::after{right:50px}' +
      '.mzfox[data-side=left] .mzfox-say::before{left:38px}.mzfox[data-side=left] .mzfox-say::after{left:50px}' +
      '.mzfox-say.is-on{opacity:1;transform:none;transition:opacity .2s,transform .45s cubic-bezier(.34,1.56,.64,1)}' +
      '@media (prefers-reduced-motion:reduce){.mzfox-say,.mzfox-say.is-on{transition:none}}' +
      '.mzfox-tab{display:none;width:44px;height:44px;border:0;border-radius:50%;background:#a84a24;cursor:pointer;box-shadow:0 4px 14px rgba(28,22,19,.25);align-items:center;justify-content:center;padding:0}' +
      '.mzfox.is-away{display:none}.mzfox.is-away+.mzfox-tab{display:flex}' +
      '@media (max-width:600px){.mzfox{--w:' + Math.round(CFG.size * 0.72) + 'px}}' +
      '@media (prefers-reduced-motion:reduce){.mzfox canvas{transition:none}}' +
      '@media print{.mzfox,.mzfox-tab{display:none!important}}';
    document.head.appendChild(st);
    root = document.createElement('div'); root.className = 'mzfox' + (away ? ' is-away' : ''); root.setAttribute('data-side', CFG.side);
    canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
    hitBtn = document.createElement('button'); hitBtn.type = 'button'; hitBtn.className = 'mzfox-hit'; hitBtn.setAttribute('aria-label', 'Moxy, the MOZSAI fox. Press for a trick.');
    closeBtn = document.createElement('button'); closeBtn.type = 'button'; closeBtn.className = 'mzfox-x'; closeBtn.setAttribute('aria-label', 'Put Moxy away'); closeBtn.textContent = '✕';
    bubble = document.createElement('div'); bubble.className = 'mzfox-say'; bubble.setAttribute('aria-hidden', 'true'); bubble.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><b></b>';
    root.appendChild(canvas); root.appendChild(hitBtn); root.appendChild(closeBtn); root.appendChild(bubble);
    tabBtn = document.createElement('button'); tabBtn.type = 'button'; tabBtn.className = 'mzfox-tab'; tabBtn.setAttribute('data-side', CFG.side);
    tabBtn.setAttribute('aria-label', 'Bring Moxy back'); tabBtn.innerHTML = MARK;
    document.body.appendChild(root); document.body.appendChild(tabBtn);
    closeBtn.addEventListener('click', function () { api.hide(); tabBtn.focus(); });
    tabBtn.addEventListener('click', function () { api.show(); hitBtn.focus(); });
  }
  function say(text, secs) {
    if (!bubble) return;
    clearTimeout(sayT);
    if (!text) { bubble.classList.remove('is-on'); return; }
    bubble.lastChild.textContent = String(text).slice(0, 80); bubble.classList.add('is-on');
    sayT = setTimeout(function () { bubble.classList.remove('is-on'); }, (secs || 5) * 1000);
  }
  var api = window.MozsaiFox = {
    say: say,
    moves: MOVES.slice(),
    play: function (name) { if (engine) engine.play(name); else queued = name; },
    music: function (on) { wantMusic = !!on; if (engine) engine.music(wantMusic); },   // keep the music move going until told to stop
    hide: function () { away = true; store('localStorage', 'mzfox:away', '1'); if (root) root.classList.add('is-away'); if (engine) engine.pause(); },
    show: function () { away = false; store('localStorage', 'mzfox:away', null); if (root) root.classList.remove('is-away'); if (engine) engine.resume(); else load(); }
  };

  /* ---------- loading: after the page, and only once ---------- */
  var loading = false;
  function load() {
    if (loading || engine || away) return; loading = true;
    if (CFG.thoughts) { var f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500&display=swap'; document.head.appendChild(f); }   // rounded face for the thought bubble
    if (window.THREE && window.THREE.WebGLRenderer) return start();
    var s = document.createElement('script'); s.src = CFG.three; s.async = true;
    s.onload = start; s.onerror = function () { if (root) root.style.display = 'none'; };
    document.head.appendChild(s);
  }
  function boot() {
    mount();
    var go = function () { (window.requestIdleCallback || function (f) { setTimeout(f, 200); })(load); };
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot, { once: true });

  /* =====================================================================
     The fox itself. Everything below runs only once three.js has arrived.
     ===================================================================== */
  function start() {
    var THREE = window.THREE, renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'low-power' }); }
    catch (e) { root.style.display = 'none'; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    var FUR = 0xa84a24, CREAM = 0xf2e0cc, DARK = 0x2c1911;
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xfff3e6, 0xb39a8a, 0.7));
    var key = new THREE.DirectionalLight(0xffffff, 0.47); key.position.set(3.5, 6, 5); scene.add(key);
    var fill = new THREE.DirectionalLight(0xfff0e2, 0.2); fill.position.set(-0.5, -2, 5); scene.add(fill);
    var rim = new THREE.DirectionalLight(0xffd2ad, 0.38); rim.position.set(-4, 3, -5); scene.add(rim);

    function V(x, y, z) { return new THREE.Vector3(x || 0, y || 0, z || 0); }
    function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
    function ss(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
    function env(u, a, b) { return ss(u / a) * ss((1 - u) / b); }
    function lin(tab, x) {
      if (x <= tab[0][0]) return tab[0][1];
      for (var i = 1; i < tab.length; i++) if (x <= tab[i][0]) { var a = tab[i - 1], b = tab[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
      return tab[tab.length - 1][1];
    }
    var TAU = Math.PI * 2;

    function bodyRing(y, rx, rz, cz) {
      var r = [];
      for (var j = 0; j < 8; j++) { var a = (22.5 + 45 * j) * Math.PI / 180; r.push(V(rx * Math.cos(a), y, cz + rz * Math.sin(a))); }
      return r;
    }
    // Head cross-section: authored for the fox's right half and mirrored. Order: top, upper right, right, lower right, bottom, ...
    function headRing(z, top, ur, r, lr, bot) {
      return [V(0, top, z), V(ur[0], ur[1], z), V(r[0], r[1], r[2] === undefined ? z : r[2]), V(lr[0], lr[1], z), V(0, bot, z),
              V(-lr[0], lr[1], z), V(-r[0], r[1], r[2] === undefined ? z : r[2]), V(-ur[0], ur[1], z)];
    }
    // The logo mark as a 3D tag.
    function makeTag(material, bevel, width) {
      var P = [380.18, 344.58, 465.67, 293.84, 405.96, 138.07, 262.22, 509.19, 118.48, 138.07, 58.75, 293.84, 144.26, 344.58, 164.14, 410.87,
               0, 309.06, 118.63, 0, 262.15, 371.23, 405.8, 0, 524.44, 309.06, 360.3, 410.87];
      var k = (width || 0.46) / 524.44, sh = new THREE.Shape();
      for (var i = 0; i < P.length; i += 2) { var x = (P[i] - 262.22) * k, y = (254.6 - P[i + 1]) * k; if (i) sh.lineTo(x, y); else sh.moveTo(x, y); }
      var opt = bevel ? { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 2 } : { depth: 0.05, bevelEnabled: false };
      return new THREE.Mesh(new THREE.ExtrudeGeometry(sh, opt), material);
    }
    var glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // Tail skeleton: four joints. Each style skins and poses them its own way.
    function makeTailJoints(body, lens, base) {
      var tail = [], parent = body;
      lens.forEach(function (len, i) {
        var g = new THREE.Group();
        if (i === 0) { g.position.copy(base); g.rotation.order = 'YXZ'; } else g.position.y = lens[i - 1];
        parent.add(g); tail.push(g); parent = g;
      });
      return tail;
    }

    function buildMidPoly() {
      var cFur = new THREE.Color(FUR), cFurLt = new THREE.Color(0xc5632c), cWhite = new THREE.Color(0xf7ecdf),
          cSock = new THREE.Color(0x3d2419), cPink = new THREE.Color(0xe9b7a0);
      var softMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
      var solids = {};
      function solid(hex, rough) { var k = hex + ':' + rough; return solids[k] || (solids[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: rough === undefined ? 0.82 : rough, metalness: 0 })); }

      // Coloured triangles -> geometry whose normals are mostly smoothed, so facets read as soft planes, not hard edges.
      function softGeo(tris, k) {
        var vol = 0, tmp = V(), i, q, acc = {}, fn = [], e1 = V(), e2 = V();
        for (i = 0; i < tris.length; i++) vol += tris[i][0].dot(tmp.crossVectors(tris[i][1], tris[i][2]));
        var flip = vol < 0;
        function keyOf(p) { return Math.round(p.x * 2000) + '_' + Math.round(p.y * 2000) + '_' + Math.round(p.z * 2000); }
        for (i = 0; i < tris.length; i++) {
          var t = tris[i], a = t[0], b = flip ? t[2] : t[1], c = flip ? t[1] : t[2];
          var n = new THREE.Vector3().crossVectors(e1.copy(b).sub(a), e2.copy(c).sub(a));        // length = 2 x area, so big faces weigh more
          fn.push(n);
          [a, b, c].forEach(function (p) { var kk = keyOf(p); (acc[kk] || (acc[kk] = V())).add(n); });
        }
        var pos = [], col = [], nor = [], nn = V();
        for (i = 0; i < tris.length; i++) {
          var tt = tris[i], vs = flip ? [tt[0], tt[2], tt[1]] : [tt[0], tt[1], tt[2]], f = fn[i].clone().normalize();
          for (q = 0; q < 3; q++) {
            nn.copy(acc[keyOf(vs[q])]).normalize().multiplyScalar(k).addScaledVector(f, 1 - k).normalize();
            pos.push(vs[q].x, vs[q].y, vs[q].z); nor.push(nn.x, nn.y, nn.z); col.push(tt[3].r, tt[3].g, tt[3].b);
          }
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        return g;
      }

      // Skin a stack of control rings into a rounded closed surface with N columns.
      // uMap(j, rp) places column j round the ring at ring-index rp, which lets a column run exactly along a marking's edge.
      // colorFn(j, rp, uMid) colours the strip of faces between columns j and j+1.
      function softLoft(ctrl, pole0, pole1, N, per, uMap, colorFn) {
        function centroid(r) { var c = V(); r.forEach(function (p) { c.add(p); }); return c.multiplyScalar(1 / r.length); }
        function dome(pole, ring, f) {
          var c = centroid(ring), ax = c.clone().sub(pole), k = 1 - Math.sqrt(1 - f * f);
          return ring.map(function (p) { return pole.clone().addScaledVector(p.clone().sub(c), f).addScaledVector(ax, k); });
        }
        var K = ctrl.length, i, j;
        var rings = [dome(pole0, ctrl[0], 0.42), dome(pole0, ctrl[0], 0.8)].concat(ctrl, [dome(pole1, ctrl[K - 1], 0.8), dome(pole1, ctrl[K - 1], 0.42)]);
        var curves = rings.map(function (r) { return new THREE.CatmullRomCurve3(r, true); });
        var spans = rings.length + 1, M = spans * per, mid = centroid([].concat.apply([], ctrl));
        function rp(t) { return t * spans - 3; }
        function surf(u, t) {
          u = ((u % 1) + 1) % 1;
          var pts = [pole0]; for (var q = 0; q < curves.length; q++) pts.push(curves[q].getPoint(u)); pts.push(pole1);
          return new THREE.CatmullRomCurve3(pts, false).getPoint(Math.max(0, Math.min(1, t)));
        }
        var grid = [], us = [];
        for (i = 1; i < M; i++) {
          grid[i] = []; us[i] = [];
          for (j = 0; j < N; j++) { us[i][j] = uMap(j, rp(i / M)); grid[i].push(surf(us[i][j], i / M)); }
        }
        function um(i, j) { var a = us[i][j], b = us[i][(j + 1) % N]; if (b < a) b += 1; return (a + b) / 2; }
        var tris = [], a, b, c, d;
        for (j = 0; j < N; j++) tris.push([pole0, grid[1][(j + 1) % N], grid[1][j], colorFn(j, rp(0.5 / M), um(1, j))]);
        for (i = 1; i < M - 1; i++) for (j = 0; j < N; j++) {
          a = grid[i][j]; b = grid[i][(j + 1) % N]; c = grid[i + 1][(j + 1) % N]; d = grid[i + 1][j];
          var col = colorFn(j, rp((i + 0.5) / M), um(i, j));
          tris.push([a, b, c, col], [a, c, d, col]);
        }
        for (j = 0; j < N; j++) tris.push([grid[M - 1][j], grid[M - 1][(j + 1) % N], pole1, colorFn(j, rp((M - 0.5) / M), um(M - 1, j))]);
        var g = softGeo(tris, 0.8);
        g.userData.tris = tris.length;
        // a surface point and outward normal at (u, ring index)
        g.userData.at = function (u, r) {
          var t = (r + 3) / spans, p = surf(u, t);
          var n = V().crossVectors(surf(u + 0.012, t).sub(surf(u - 0.012, t)), surf(u, t + 0.012).sub(surf(u, t - 0.012))).normalize();
          if (n.dot(p.clone().sub(mid)) < 0) n.negate();
          return { p: p, n: n };
        };
        return g;
      }
      // A table lookup with its corners rounded off, so marking edges curve instead of kinking.
      function smoothLin(tab, x, w) { var s = 0; for (var q = -2; q <= 2; q++) s += lin(tab, x + q * w / 2); return s / 5; }

      // A round tube re-skinned every frame along a chain of points (tail, legs), so it bends without creasing.
      function makeTube(nPts, N, M, radius, colorAt) {
        var cnt = (M + 1) * N, pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3), idx = [], i, j, c;
        var sr = [], sp = [], pts = [];
        for (i = 0; i < nPts; i++) pts.push(V());
        for (i = 0; i <= M; i++) {
          sr.push(radius(i / M)); sp.push(V()); c = colorAt(i / M);
          for (j = 0; j < N; j++) { var k = (i * N + j) * 3; col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
        }
        for (i = 0; i < M; i++) for (j = 0; j < N; j++) {
          var a0 = i * N + j, a1 = i * N + (j + 1) % N, b0 = a0 + N, b1 = a1 + N;
          idx.push(a0, a1, b1, a0, b1, b0);
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
        var curve = new THREE.CatmullRomCurve3(pts, false), T = V(), Nv = V(), B = V(), Rv = V();
        var mesh = new THREE.Mesh(g, softMat); mesh.frustumCulled = false;
        return {
          mesh: mesh, pts: pts, tris: M * N * 2,
          update: function () {
            for (i = 0; i <= M; i++) curve.getPoint(i / M, sp[i]);
            for (i = 0; i <= M; i++) {
              var pa = sp[Math.max(0, i - 1)], pb = sp[Math.min(M, i + 1)];
              T.copy(pb).sub(pa); var seg = T.length() || 1e-6; T.multiplyScalar(1 / seg);
              if (i === 0) { Nv.set(0, 0, 1); if (Math.abs(T.z) > 0.9) Nv.set(1, 0, 0); }
              Nv.addScaledVector(T, -Nv.dot(T)).normalize(); B.crossVectors(T, Nv);
              var slope = (sr[Math.min(M, i + 1)] - sr[Math.max(0, i - 1)]) / seg;
              for (j = 0; j < N; j++) {
                var an = j / N * TAU, q = (i * N + j) * 3;
                Rv.copy(Nv).multiplyScalar(Math.cos(an)).addScaledVector(B, Math.sin(an));
                pos[q] = sp[i].x + Rv.x * sr[i]; pos[q + 1] = sp[i].y + Rv.y * sr[i]; pos[q + 2] = sp[i].z + Rv.z * sr[i];
                Rv.addScaledVector(T, -slope).normalize();
                nor[q] = Rv.x; nor[q + 1] = Rv.y; nor[q + 2] = Rv.z;
              }
            }
            g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
          }
        };
      }

      var root = new THREE.Group(), body = new THREE.Group(); root.add(body);
      var inv = new THREE.Matrix4();
      function toBody(obj, out, local) {           // a joint's position in the body's space
        if (local) out.copy(local).applyMatrix4(obj.matrixWorld); else out.setFromMatrixPosition(obj.matrixWorld);
        return out.applyMatrix4(inv);
      }

      /* --- torso: rump on the ground, chest rising forward to the neck --- */
      var BR = [bodyRing(0.12, 0.52, 0.66, -0.24), bodyRing(0.50, 0.66, 0.75, -0.22), bodyRing(0.73, 0.61, 0.68, -0.14), bodyRing(0.95, 0.54, 0.58, -0.05),
                bodyRing(1.30, 0.40, 0.44, 0.10), bodyRing(1.55, 0.32, 0.35, 0.18)];
      var U0 = 0.1875, BIB = [[-1, 0.05], [1, 0.07], [2, 0.1], [3, 0.125], [4, 0.135], [5, 0.15]];   // half-width of the white chest, by ring
      var bodyGeo = softLoft(BR, V(0, 0.0, -0.24), V(0, 1.7, 0.22), 24, 3, function (j, rp) {
        var w = smoothLin(BIB, rp, 0.5);                                   // six columns span the chest, so its edge is one clean loop
        return j <= 6 ? U0 - w + 2 * w * j / 6 : U0 + w + (1 - 2 * w) * (j - 6) / 18;
      }, function (j) { return j < 6 ? cWhite : cFur; });
      var bodyMesh = new THREE.Mesh(bodyGeo, softMat); body.add(bodyMesh);

      /* --- hind legs: haunches at the sides, feet tucked forward --- */
      [-1, 1].forEach(function (s) {
        var h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), solid(FUR));
        h.position.set(s * 0.52, 0.44, -0.12); h.scale.set(0.72, 1.0, 1.22); h.rotation.y = s * 0.3; body.add(h);
        var f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), solid(0x3d2419));
        f.position.set(s * 0.56, 0.11, 0.36); f.scale.set(0.7, 0.55, 1.5); f.rotation.y = s * 0.12; body.add(f);
      });

      /* --- front legs: shoulder, elbow and wrist joints skinned by one tube each --- */
      function makeLeg(s) {
        var sh = new THREE.Group(); sh.position.set(s * 0.31, 1.05, 0.34);
        var el = new THREE.Group(); el.position.set(0, -0.5, 0.04); sh.add(el);
        var wr = new THREE.Group(); wr.position.set(0, -0.44, 0.02); el.add(wr);
        body.add(sh);
        var RR = [[0, 0.13], [0.25, 0.15], [0.5, 0.125], [0.7, 0.11], [0.84, 0.155], [0.93, 0.145], [0.985, 0.08], [1, 0.004]];
        var tube = makeTube(5, 10, 20, function (t) { return lin(RR, t); }, function (t) { return cFur.clone().lerp(cSock, ss((t - 0.52) / 0.1)); });
        body.add(tube.mesh);
        var tip = V(0, -0.1, 0.11), up = V(0, 0.16, -0.1);
        return { sh: sh, el: el, wr: wr, pts: tube.pts, update: function () {
          wr.updateWorldMatrix(true, false);
          toBody(sh, tube.pts[1]); toBody(el, tube.pts[2]); toBody(wr, tube.pts[3]); toBody(wr, tube.pts[4], tip);
          tube.pts[0].copy(tube.pts[1]).add(up); tube.update();
        } };
      }
      var legL = makeLeg(1), legR = makeLeg(-1);

      /* --- tail: lies on the ground and wraps round to the front --- */
      var LEN = [0.45, 0.55, 0.6, 0.7], tail = makeTailJoints(body, LEN, V(0.12, 0.44, -0.72));
      var tailTube = makeTube(6, 12, 26, function (t) {
        var tm = 0.6, r0 = 0.17, rm = 0.44; if (t <= tm) return r0 + (rm - r0) * ss(t / tm);
        var q = (t - tm) / (1 - tm); return Math.max(0.004, rm * Math.pow(Math.max(0, 1 - q * q), 0.72));
      }, function (t) { return cFur.clone().lerp(cFurLt, ss((t - 0.5) / 0.2)).lerp(cWhite, ss((t - 0.7) / 0.06)); });
      body.add(tailTube.mesh);
      var tailTip = V(0, LEN[3], 0), tmpV = V();
      function updateTail() {
        tail[3].updateWorldMatrix(true, false);
        for (var i = 0; i < 4; i++) toBody(tail[i], tailTube.pts[i + 1]);
        toBody(tail[3], tailTube.pts[5], tailTip);
        tailTube.pts[0].copy(tailTube.pts[1]).addScaledVector(tmpV.copy(tailTube.pts[2]).sub(tailTube.pts[1]).normalize(), -0.3);
        tailTube.update();
      }

      /* --- the logo mark on the chest --- */
      var tagAt = bodyGeo.userData.at(U0, 3.8), tag = makeTag(solid(FUR), false, 0.34);
      tagAt.n.x = 0; tagAt.n.normalize();
      tag.position.copy(tagAt.p).addScaledVector(tagAt.n, -0.03); tag.position.x = 0;
      tag.quaternion.setFromUnitVectors(V(0, 0, 1), tagAt.n); body.add(tag);

      /* --- head: round skull, short muzzle, soft cheek tufts --- */
      var headPivot = new THREE.Group(); headPivot.position.set(0, 1.52, 0.2); headPivot.rotation.order = 'YXZ'; body.add(headPivot);
      var head = new THREE.Group(); head.position.set(0, 0.62, 0.1); head.scale.setScalar(0.88); headPivot.add(head);
      var SH = [
        headRing(-0.70, 0.56, [0.46, 0.42], [0.62, 0.00], [0.44, -0.40], -0.48),
        headRing(-0.25, 0.82, [0.66, 0.60], [0.90, -0.02], [0.62, -0.56], -0.66),
        headRing(0.15, 0.82, [0.68, 0.56], [1.12, -0.30, 0.04], [0.66, -0.64], -0.72),     // cheek tufts
        headRing(0.50, 0.64, [0.54, 0.40], [0.76, -0.14], [0.46, -0.54], -0.66),
        headRing(0.78, 0.15, [0.29, 0.07], [0.38, -0.18], [0.29, -0.43], -0.53),
        headRing(0.97, 0.01, [0.22, -0.06], [0.285, -0.21], [0.22, -0.37], -0.46),
        headRing(1.12, -0.07, [0.165, -0.13], [0.21, -0.24], [0.165, -0.35], -0.42)
      ];
      // Where white begins, as a distance round the ring from the top, at each control ring.
      var MASK = [[1.2, 0.5], [1.7, 0.4], [2.1, 0.265], [3.3, 0.265], [3.9, 0.2], [4.7, 0.135]], HK = 6;
      var headGeo = softLoft(SH, V(0, 0.04, -0.94), V(0, -0.24, 1.23), 24, 3, function (j, rp) {
        var ub = Math.min(smoothLin(MASK, rp, 0.6), 0.44), jj = j <= 12 ? j : 24 - j;      // column HK runs along the marking's edge
        var u = jj <= HK ? ub * jj / HK : ub + (0.5 - ub) * (jj - HK) / (12 - HK);
        return j <= 12 ? u : 1 - u;
      }, function (j, rp) { var jj = j < 12 ? j : 23 - j; return jj >= HK && rp > 1.45 ? cWhite : cFur; });
      var headMesh = new THREE.Mesh(headGeo, softMat); head.add(headMesh);

      var nose = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 2), solid(0x241612, 0.35));
      nose.position.set(0, -0.185, 1.22); nose.scale.set(1.3, 0.9, 0.9); head.add(nose);

      // A small smile under the nose.
      [[-0.062, -0.305, 1.2176], [0.062, -0.305, 1.2177]].forEach(function (m) {
        var arc = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.013, 6, 14, Math.PI), new THREE.MeshBasicMaterial({ color: 0x4a2a1c }));
        arc.rotation.z = Math.PI; arc.position.fromArray(m); head.add(arc);
      });

      // Ears: big kit ears, pink inside, dark behind and at the tip.
      var earTris = 0;
      function makeEar(s) {
        var pivot = V(s * 0.46, 0.56, -0.1), H = [-0.12, 0.2, 0.37, 0.54, 0.84], W = [0.4, 0.38, 0.34, 0.29, 0.15], D = [0.2, 0.14, 0.112, 0.085, 0.045];
        var rings = H.map(function (h, n) {
          var r = [], cx = 0.2 * h / 1.2, cz = 0.04 * h / 1.2;
          for (var k = 0; k < 8; k++) { var th = k * Math.PI / 4; r.push(V(s * (cx + W[n] * Math.cos(th)), h, cz + D[n] * Math.sin(th))); }
          return r;
        });
        var geo = softLoft(rings, V(s * -0.04, -0.28, 0), V(s * 0.19, 1.12, 0.04), 12, 3, function (j) { return j / 12; }, function (j, rp, u) {
          var front = Math.sin(u * TAU);
          if (rp > 4.9) return cSock;                                  // dark tip
          if (front > 0.6 && rp > 0.2) return cPink;                   // inner ear
          if (front < -0.2 && rp > 1.4) return cSock;                  // dark back
          return cFur;
        });
        earTris += geo.userData.tris;
        var g = new THREE.Group(); g.position.copy(pivot); g.add(new THREE.Mesh(geo, softMat)); head.add(g); return g;
      }
      var earL = makeEar(1), earR = makeEar(-1);

      // Eyes: large, dark and glossy with a warm glow low in the eye and two clear highlights. No dark fur round them.
      var eyeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0 });
      var arcMat = new THREE.MeshStandardMaterial({ color: 0x2a1811, roughness: 0.5 });
      var eyeGeo = (function () {
        var g = new THREE.SphereGeometry(1, 30, 22), pa = g.attributes.position, col = [], c = new THREE.Color(), dark = new THREE.Color(0x1c110c), warm = new THREE.Color(0x9a5a22);
        for (var i = 0; i < pa.count; i++) {
          c.copy(dark).lerp(warm, 0.85 * ss((-pa.getY(i) - 0.05) / 0.6) * ss((pa.getZ(i) - 0.1) / 0.4));
          col.push(c.r, c.g, c.b);
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
      })();
      var eyes = [1, -1].map(function (s) {
        var e = headGeo.userData.at(s > 0 ? 0.178 : 0.822, 3.4), dir = e.n.clone().multiplyScalar(0.5).add(V(0, 0, 0.5)).normalize();
        var g = new THREE.Group(); g.position.copy(e.p).addScaledVector(e.n, 0.005); g.quaternion.setFromUnitVectors(V(0, 0, 1), dir);
        var open = new THREE.Group();
        var ball = new THREE.Mesh(eyeGeo, eyeMat); ball.scale.set(0.175, 0.215, 0.085); open.add(ball);
        var g1 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), glintMat); g1.position.set(0.055, 0.085, 0.066); open.add(g1);
        var g2 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), glintMat); g2.position.set(-0.06, -0.07, 0.066); open.add(g2);
        var arcG = new THREE.TorusGeometry(0.135, 0.034, 8, 18, Math.PI);
        var happy = new THREE.Mesh(arcG, arcMat); happy.position.set(0, -0.05, 0.03); happy.visible = false;
        var sleep = new THREE.Mesh(arcG, arcMat); sleep.rotation.z = Math.PI; sleep.position.set(0, 0.05, 0.03); sleep.visible = false;
        g.add(open, happy, sleep); g.scale.setScalar(1.15); head.add(g);
        return { open: open, happy: happy, sleep: sleep, at: g };
      });

      /* --- gadget: a headset with a boom mic, for a studio that makes games and AI agents.
             Its position was fitted to this head's surface, so the cups rest on it without cutting in. --- */
      var headset = new THREE.Group(), cups = []; head.add(headset);
      (function () {
        var shell = solid(0x2b2623, 0.5), pad = solid(0xf1e4d3, 0.9), accent = solid(0xf7ecdf, 0.6);
        var CUSHION = 0.075, P = V(0.9444, 0.1349, -0.2353), n = V(0.8629, 0.197, -0.4654).normalize();   // cushion centre and tilt, fitted to this head
        [-1, 1].forEach(function (s) {
          var cup = new THREE.Group(); cup.position.set(s * P.x, P.y, P.z);
          cup.quaternion.setFromUnitVectors(V(s, 0, 0), V(s * n.x, n.y, n.z)); headset.add(cup);
          var cush = new THREE.Mesh(new THREE.TorusGeometry(0.23, CUSHION, 10, 28), pad); cush.rotation.y = Math.PI / 2; cup.add(cush);
          var cg = new THREE.CylinderGeometry(0.27, 0.3, 0.15, 28); cg.rotateZ(Math.PI / 2);
          var c1 = new THREE.Mesh(cg, shell); c1.position.x = s * 0.09; c1.scale.x = s; cup.add(c1);
          var capG = new THREE.SphereGeometry(0.27, 24, 12, 0, TAU, 0, Math.PI / 2); capG.rotateZ(-s * Math.PI / 2); capG.scale(0.3, 1, 1);
          var cap = new THREE.Mesh(capG, shell); cap.position.x = s * 0.165; cup.add(cap);
          var mark = makeTag(accent, false, 0.26); mark.scale.z = 0.4; mark.rotation.y = s * Math.PI / 2; mark.position.set(s * 0.235, 0, s * 0.01); cup.add(mark);
          var ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.014, 6, 32), new THREE.MeshBasicMaterial({ color: 0xd9673a, transparent: true, opacity: 0, depthWrite: false }));
          ring.rotation.y = Math.PI / 2; ring.position.x = s * 0.2; cup.add(ring);           // pulses outward while music plays
          cups.push({ g: cup, ring: ring });
        });

        // Headband: an arch from cup to cup, tilted back behind the ears, raised until it clears the skull.
        var Pc = P.clone().addScaledVector(n, 0.09), X = Pc.x, TILT = 0.36, ctr = V(0, Pc.y, Pc.z), Y = 0.71;
        var band = new THREE.Mesh(new THREE.TorusGeometry(X, 0.048, 10, 40, Math.PI), shell);
        band.scale.set(1, Y / X, 1.6); band.rotation.x = -TILT; band.position.copy(ctr); headset.add(band);
        var padG = new THREE.TorusGeometry(X - 0.035, 0.04, 8, 16, 0.9); padG.rotateZ(Math.PI / 2 - 0.45);
        var bandPad = new THREE.Mesh(padG, pad); bandPad.scale.set(1, Y / X, 2.0); bandPad.rotation.x = -TILT; bandPad.position.copy(ctr); headset.add(bandPad);

        // Boom mic on the fox's left: swings out round the cheek tuft to sit just off the corner of the mouth.
        var a2 = V(0.5, -0.5, 1.12), boom = new THREE.QuadraticBezierCurve3(V(1.0911, -0.0316, -0.1944), V(1.2221, -0.58, 0.8), a2);
        headset.add(new THREE.Mesh(new THREE.TubeGeometry(boom, 20, 0.022, 8, false), shell));
        var mic = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), shell); mic.scale.set(1.25, 0.9, 0.9);
        mic.position.copy(a2); mic.rotation.y = 0.5; headset.add(mic);
        var micRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.014, 6, 16), accent); micRing.position.copy(boom.getPoint(0.96)); micRing.rotation.y = Math.PI / 2 + 0.5; headset.add(micRing);
      })();

      /* --- props for the service moves: a robot to build, a laptop to work at, a controller to play with --- */
      var graphite = solid(0x2b2623, 0.5), cream = solid(0xf1e4d3, 0.8), rust = solid(FUR, 0.6);
      function popScale(o, v) { o.visible = v > 0.012; if (o.visible) o.scale.setScalar(v * (1 + 0.3 * Math.sin(Math.PI * Math.min(1, v)))); }

      // Robot: goes together in four steps (body, head, arms, antenna), then its eyes light and it comes alive.
      var robot = new THREE.Group(); robot.position.set(-1.08, 0, 0.98); robot.rotation.y = 0.4; robot.visible = false; root.add(robot);
      var botEye = new THREE.MeshBasicMaterial({ color: 0x3a302c }), botParts = [], botArms = [], botBody = new THREE.Group(); botBody.scale.setScalar(1.4); robot.add(botBody);
      (function () {
        function part(y) { var g = new THREE.Group(); g.position.y = y; botBody.add(g); botParts.push(g); return g; }
        var p0 = part(0.27);
        p0.add(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.34, 20), cream));
        var belt = new THREE.Mesh(new THREE.CylinderGeometry(0.226, 0.226, 0.05, 20), graphite); belt.position.y = -0.13; p0.add(belt);
        var lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), rust); lamp.position.set(0, 0.04, 0.19); p0.add(lamp);
        [-1, 1].forEach(function (s) { var f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), graphite); f.scale.set(1, 0.6, 1.3); f.position.set(s * 0.11, -0.21, 0.03); p0.add(f); });
        var p1 = part(0.63);
        var skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 22, 16), graphite); skull.scale.set(1.05, 0.78, 0.9); p1.add(skull);
        var face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), cream); face.scale.set(1.0, 0.62, 0.5); face.position.set(0, -0.01, 0.13); p1.add(face);
        [-1, 1].forEach(function (s) { var e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), botEye); e.position.set(s * 0.085, 0, 0.225); p1.add(e); });
        var p2 = part(0.31);
        [-1, 1].forEach(function (s) {
          var a = new THREE.Group(); a.position.set(s * 0.215, 0.07, 0); a.rotation.z = s * 0.3; p2.add(a); botArms.push(a);
          var ag = new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10); ag.translate(0, -0.1, 0); a.add(new THREE.Mesh(ag, graphite));
          var hnd = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), rust); hnd.position.y = -0.22; a.add(hnd);
        });
        var p3 = part(0.8);
        var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), graphite); rod.position.y = 0.08; p3.add(rod);
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), rust); bulb.position.y = 0.18; p3.add(bulb);
      })();

      // Laptop: faces the fox, so the page sees the lid with the mark on it. Its screen really lights the fox's face.
      var laptop = new THREE.Group(); laptop.position.set(0, 0, 1.0); laptop.visible = false; root.add(laptop);
      var lapLid = new THREE.Group(); lapLid.position.set(0, 0.075, 0.3); laptop.add(lapLid);
      var lapScreen = new THREE.MeshBasicMaterial({ color: 0x0c1412 });
      var lapLight = new THREE.PointLight(0x8ff0d0, 0, 3.4, 1.4); lapLight.position.set(0, 0.5, 0.0); laptop.add(lapLight);
      (function () {
        var base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.62), graphite); base.position.y = 0.05; laptop.add(base);
        var keys = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.012, 0.34), solid(0x4a423d, 0.7)); keys.position.set(0, 0.079, -0.06); laptop.add(keys);
        var lid = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.6, 0.035), graphite); lid.position.y = 0.3; lapLid.add(lid);
        var scr = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.5), lapScreen); scr.rotation.y = Math.PI; scr.position.set(0, 0.3, -0.019); lapLid.add(scr);
        var mark = makeTag(solid(0xf7ecdf, 0.6), false, 0.3); mark.scale.z = 0.3; mark.position.set(0, 0.3, 0.018); lapLid.add(mark);
      })();

      // Game controller: sits between the two front paws wherever they go.
      var pad = new THREE.Group(); pad.visible = false; body.add(pad);
      (function () {
        pad.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.26), graphite));
        [-1, 1].forEach(function (s) { var g = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), graphite); g.scale.set(1, 0.6, 1.15); g.position.set(s * 0.27, -0.01, -0.03); pad.add(g); });
        var dh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.05), cream), dv = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.15), cream);
        dh.position.set(-0.25, 0.095, -0.03); dv.position.copy(dh.position); pad.add(dh, dv);
        [[0.2, -0.03], [0.3, -0.09], [0.3, 0.03]].forEach(function (b) { var m = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 8), rust); m.scale.y = 0.6; m.position.set(b[0], 0.098, b[1]); pad.add(m); });
        var led = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc27a })); led.position.set(0, 0.068, -0.04); pad.add(led);
      })();

      // Lab goggles: drop over the eyes for the mad-scientist move, lenses lit by the screen.
      var goggles = new THREE.Group(); goggles.visible = false; head.add(goggles);
      var lensMat = new THREE.MeshBasicMaterial({ color: 0x9ff5dc, transparent: true, opacity: 0.3, depthWrite: false });
      (function () {
        var c = [];
        eyes.forEach(function (e) {
          var h = new THREE.Group(); h.position.copy(e.at.position); h.quaternion.copy(e.at.quaternion); goggles.add(h);
          var rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.042, 10, 30), graphite); rim.position.z = 0.15; h.add(rim);
          var lens = new THREE.Mesh(new THREE.CircleGeometry(0.245, 26), lensMat); lens.position.z = 0.15; h.add(lens);
          c.push(V(0, 0, 0.15).applyQuaternion(h.quaternion).add(h.position));
        });
        var d = c[1].clone().sub(c[0]), len = d.length() - 0.5, bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, Math.max(0.02, len), 8), graphite);
        bridge.position.copy(c[0]).add(c[1]).multiplyScalar(0.5); bridge.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); goggles.add(bridge);
      })();

      var pw = { robot: 0, parts: [0, 0, 0, 0], eyes: 0, alive: 0, laptop: 0, glow: 0, pad: 0, goggles: 0 };
      var cEyeOff = new THREE.Color(0x3a302c), cEyeOn = new THREE.Color(0xffc27a), cScrOff = new THREE.Color(0x0c1412), cScrOn = new THREE.Color(0x9ff5dc);
      // PR says which props the current move wants; everything eases in and out from here.
      function props(PR, dt, time) {
        var k = 1 - Math.exp(-dt * 11), i;
        pw.robot += ((PR.robot ? 1 : 0) - pw.robot) * k; popScale(robot, pw.robot);
        if (robot.visible) {
          for (i = 0; i < 4; i++) { pw.parts[i] += ((PR.stage > i ? 1 : 0) - pw.parts[i]) * k; popScale(botParts[i], pw.parts[i]); }
          pw.eyes += ((PR.stage >= 5 ? 1 : 0) - pw.eyes) * k; botEye.color.copy(cEyeOff).lerp(cEyeOn, pw.eyes * (0.85 + 0.15 * Math.sin(time * 9)));
          pw.alive += ((PR.alive ? 1 : 0) - pw.alive) * k;
          var al = pw.alive;
          botBody.position.y = 0.12 * Math.abs(Math.sin(time * 8)) * al; botBody.rotation.z = 0.08 * Math.sin(time * 8) * al;
          botArms[0].rotation.z = -0.3 - al * (2.1 + 0.45 * Math.sin(time * 13)); botArms[1].rotation.z = 0.3 + al * 0.5;
          botParts[3].rotation.z = 0.3 * Math.sin(time * 11) * al;
        } else { pw.parts[0] = pw.parts[1] = pw.parts[2] = pw.parts[3] = pw.eyes = pw.alive = 0; }
        pw.laptop += ((PR.laptop ? 1 : 0) - pw.laptop) * k; popScale(laptop, pw.laptop);
        pw.glow += ((PR.laptop ? PR.glow : 0) - pw.glow) * (1 - Math.exp(-dt * 14));
        var fl = pw.glow * (0.8 + 0.2 * Math.sin(time * 37) * Math.sin(time * 13.7));
        lapLight.intensity = 1.5 * fl * pw.laptop; lapScreen.color.copy(cScrOff).lerp(cScrOn, Math.min(1, fl));
        lapLid.rotation.x = -Math.PI / 2 + (Math.PI / 2 + 0.32) * ss(pw.laptop * 1.3);
        pw.pad += ((PR.pad ? 1 : 0) - pw.pad) * k; popScale(pad, pw.pad);
        pw.goggles += ((PR.goggles ? 1 : 0) - pw.goggles) * k; popScale(goggles, pw.goggles); lensMat.opacity = 0.16 + 0.3 * Math.min(1, fl);
      }

      var YAW = -0.9, CURL = [-0.85, -0.9, -0.8];
      return {
        root: root, body: body, bodyMesh: bodyMesh, headPivot: headPivot, headY: 1.52, earL: earL, earR: earR, eyes: eyes, headset: headset, cups: cups,
        robot: robot, laptop: laptop, pad: pad, props: props,
        beat: function (phase, w) {                 // phase 0..1 within one beat, w = how much the music is on
          var pulse = Math.exp(-4 * phase);
          for (var i = 0; i < 2; i++) {
            cups[i].g.scale.setScalar(1 + 0.05 * pulse * w);
            cups[i].ring.scale.setScalar(1 + 0.9 * phase); cups[i].ring.material.opacity = 0.6 * (1 - phase) * w;
          }
        },
        update: function () {
          body.updateWorldMatrix(true, false); inv.copy(body.matrixWorld).invert();
          updateTail(); legL.update(); legR.update();
          if (pad.visible) {                        // the controller rides between the paws
            var a = legL.pts[4], b = legR.pts[4];
            pad.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.1, (a.z + b.z) / 2 - 0.02); pad.rotation.set(0.55, 0, Math.atan2(a.y - b.y, a.x - b.x));
          }
        },
        pose: function (S, P) {
          // The shared arm channels become paw lifts: shoulder swings forward, elbow folds, wrist relaxes.
          var rR = Math.max(0, -S.aRz), rL = Math.max(0, S.aLz), fR = Math.max(0, -S.aRx), fL = Math.max(0, -S.aLx), bR = Math.max(0, S.aRx), bL = Math.max(0, S.aLx);
          legR.sh.rotation.set(-(0.64 * rR + 0.3 * fR) + 0.3 * bR, 0, -0.2 * rR + 0.34 * S.pinch); legR.el.rotation.x = -(0.5 * rR + 0.34 * fR); legR.wr.rotation.x = 0.35 * rR + 0.3 * fR;
          legL.sh.rotation.set(-(0.64 * rL + 0.3 * fL) + 0.3 * bL, 0, 0.2 * rL - 0.34 * S.pinch); legL.el.rotation.x = -(0.5 * rL + 0.34 * fL); legL.wr.rotation.x = 0.35 * rL + 0.3 * fL;
          tail[0].rotation.set(-1.5 + S.tailLift * 0.7, YAW + 0.1 * P.amp * Math.sin(P.phase), 0);
          for (var i = 1; i < 4; i++) tail[i].rotation.set(S.tailLift * 0.25 + (i === 3 ? 0.16 * P.amp * Math.max(0, Math.sin(P.phase - 1.6)) : 0), 0, CURL[i - 1] + 0.15 * P.amp * Math.sin(P.phase - i * 0.8));
        }
      };
    }

    var R = buildMidPoly(); scene.add(R.root);

    // a scratching post that rises in front of the fox for the scratch move; it turns with the fox
    var post = new THREE.Group(), postS = 0; post.visible = false; post.position.set(0, 0, 1.32); R.root.add(post);
    (function () {
      function mat(hex, rough) { return new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: 0 }); }
      var base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.47, 0.1, 24), mat(0x3d2419, 0.85)); base.position.y = 0.05; post.add(base);
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 1.9, 18), mat(0xdcc097, 0.95)); pole.position.y = 1.05; post.add(pole);
      var rope = mat(0xc4a070, 0.95), ring = new THREE.TorusGeometry(0.17, 0.02, 6, 20);
      for (var y = 0.22; y < 1.95; y += 0.115) { var r = new THREE.Mesh(ring, rope); r.rotation.x = Math.PI / 2; r.position.y = y; post.add(r); }
      var cap = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 12), mat(0xa84a24, 0.8)); cap.position.y = 2.03; cap.scale.y = 0.62; post.add(cap);
    })();

    // soft contact shadow
    var shadow = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, 'rgba(20,10,5,.42)'); gr.addColorStop(0.6, 'rgba(20,10,5,.13)'); gr.addColorStop(1, 'rgba(20,10,5,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      var m = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(0.3, 0.012, -0.05); scene.add(m); return m;
    })();

    var confetti = [];
    (function () {
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.07, -0.05, 0, 0.07, -0.05, 0, 0, 0.08, 0], 3));
      var cols = [FUR, 0xdf7a45, CREAM, DARK];
      for (var i = 0; i < 40; i++) {
        var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cols[i % 4], side: THREE.DoubleSide }));
        m.visible = false; scene.add(m); confetti.push({ m: m, v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0 });
      }
    })();
    function burst() {
      confetti.forEach(function (c) {
        var a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 1.6;
        c.m.position.set(0.3, 3.0, 0); c.m.visible = true; c.life = 1.5 + Math.random() * 0.7;
        c.v.set(Math.cos(a) * r, 3.2 + Math.random() * 2.6, Math.sin(a) * r * 0.6);
        c.w.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
      });
    }
    var zs = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var x = c.getContext('2d'); x.font = '700 50px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#c75f33'; x.fillText('z', 32, 30);
      var tex = new THREE.CanvasTexture(c), out = [];
      for (var i = 0; i < 3; i++) {
        var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
        scene.add(s); out.push(s);
      }
      return out;
    })();

    // Musical notes that drift out of the ear cups. Drawn by hand so they never depend on a font having the glyph.
    var notes = (function () {
      function tex(pair) {
        var c = document.createElement('canvas'); c.width = c.height = 64;
        var x = c.getContext('2d'); x.fillStyle = x.strokeStyle = '#c75f33'; x.lineCap = 'round';
        function headAt(cx, cy) { x.save(); x.translate(cx, cy); x.rotate(-0.4); x.beginPath(); x.ellipse(0, 0, 9.5, 7, 0, 0, TAU); x.fill(); x.restore(); }
        x.lineWidth = 3.6;
        if (pair) {
          headAt(15, 50); headAt(43, 44);
          x.beginPath(); x.moveTo(23, 48); x.lineTo(23, 16); x.moveTo(51, 42); x.lineTo(51, 10); x.stroke();
          x.lineWidth = 7; x.beginPath(); x.moveTo(23, 17); x.lineTo(51, 11); x.stroke();
        } else {
          headAt(24, 49);
          x.beginPath(); x.moveTo(32, 47); x.lineTo(32, 10); x.stroke();
          x.lineWidth = 4.5; x.beginPath(); x.moveTo(32, 10); x.quadraticCurveTo(50, 16, 46, 33); x.stroke();
        }
        return new THREE.CanvasTexture(c);
      }
      var t = [tex(false), tex(true)], out = [];
      for (var i = 0; i < 10; i++) {
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t[i % 2], transparent: true, opacity: 0, depthWrite: false }));
        sp.visible = false; scene.add(sp); out.push({ s: sp, t: 0, life: 0, p0: V(), dir: V(), ph: 0 });
      }
      return out;
    })();
    var noteNext = 0, noteSide = 0, nTmp = V(), nTmp2 = V();
    function spawnNote() {
      if (!R.cups) return;
      for (var i = 0; i < notes.length; i++) if (!notes[i].s.visible) {
        var n = notes[i], cup = R.cups[noteSide].g; noteSide = 1 - noteSide;
        cup.getWorldPosition(n.p0); R.headPivot.getWorldPosition(nTmp);
        n.dir.copy(n.p0).sub(nTmp); n.dir.y = 0; n.dir.normalize();
        n.p0.addScaledVector(n.dir, 0.3);
        n.t = 0; n.life = 1.9 + Math.random() * 0.5; n.ph = Math.random() * TAU; n.s.visible = true; return;
      }
    }

    // Small icons that pop out of the props: sparks, gears, scraps of code, lightning.
    var bitTex = (function () {
      function mk(draw) { var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'); x.lineJoin = x.lineCap = 'round'; draw(x); return new THREE.CanvasTexture(c); }
      function poly(x, pts, fill) { x.beginPath(); pts.forEach(function (p, i) { if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.closePath(); x.fillStyle = fill; x.fill(); }
      function text(s, col) { return mk(function (x) { x.font = '700 ' + (s.length > 2 ? 27 : 36) + 'px ui-monospace, Menlo, Consolas, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(s, 32, 33); }); }
      return {
        star: mk(function (x) { var p = []; for (var i = 0; i < 10; i++) { var r = i % 2 ? 12 : 28, a = i * Math.PI / 5 - Math.PI / 2; p.push([32 + r * Math.cos(a), 32 + r * Math.sin(a)]); } poly(x, p, '#f0a23a'); }),
        bolt: mk(function (x) { poly(x, [[38, 4], [14, 36], [29, 36], [22, 60], [50, 24], [34, 24]], '#f6c445'); }),
        gear: mk(function (x) { x.translate(32, 32); x.fillStyle = '#7a6d65'; for (var i = 0; i < 8; i++) { x.rotate(Math.PI / 4); x.fillRect(-6, -28, 12, 14); } x.beginPath(); x.arc(0, 0, 20, 0, TAU); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(0, 0, 8, 0, TAU); x.fill(); }),
        c1: text('</>', '#1f9e86'), c2: text('{ }', '#c75f33'), c3: text('01', '#1f9e86')
      };
    })();
    var bits = [];
    (function () {
      for (var i = 0; i < 18; i++) {
        var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bitTex.star, transparent: true, opacity: 0, depthWrite: false }));
        sp.visible = false; scene.add(sp); bits.push({ s: sp, t: 0, life: 1, v: V(), g: 0, size: 0.2, spin: 0 });
      }
    })();
    function emitBit(kind, p, vx, vy, vz, life, size, g, spin) {
      for (var i = 0; i < bits.length; i++) if (!bits[i].s.visible) {
        var b = bits[i]; b.s.material.map = bitTex[kind]; b.s.position.copy(p); b.v.set(vx, vy, vz);
        b.t = 0; b.life = life; b.size = size; b.g = g || 0; b.spin = spin || 0; b.s.material.rotation = 0; b.s.material.opacity = 0; b.s.visible = true; return;
      }
    }
    function tickBits(dt) {
      var n = 0;
      for (var i = 0; i < bits.length; i++) {
        var b = bits[i]; if (!b.s.visible) continue;
        b.t += dt; var u = b.t / b.life;
        if (u >= 1) { b.s.visible = false; b.s.material.opacity = 0; continue; }
        n++; b.v.y -= b.g * dt; b.s.position.addScaledVector(b.v, dt);
        b.s.scale.setScalar(b.size * (0.6 + 0.5 * ss(u / 0.25))); b.s.material.rotation += b.spin * dt;
        b.s.material.opacity = ss(u / 0.1) * ss((1 - u) / 0.35);
      }
      return n;
    }
    // What the current move wants on stage, and one-off cues inside a move.
    var PR = { robot: 0, stage: 0, alive: 0, laptop: 0, glow: 0, pad: 0, goggles: 0 }, wp = V();
    function once(a, id, at) { if (a.t >= at && !a.ev[id]) { a.ev[id] = 1; return true; } return false; }
    function rnd(a, b) { return a + Math.random() * (b - a); }

    // Each move writes offsets into the frame's target pose T. u runs 0..1, t is seconds.
    var ACTIONS = {
      wave: { dur: 2.1, run: function (u, T, t) {
        var e = env(u, 0.16, 0.2);
        T.aRz -= e * (1.72 + 0.42 * Math.sin(t * 11)); T.aRx -= e * 0.5;
        T.hRoll -= e * 0.16; T.hYaw -= e * 0.1; T.roll -= e * 0.04;
        T.tailSpeed += 2 * e; T.y += e * 0.05 * Math.abs(Math.sin(t * 5.5));
      } },
      jump: { dur: 1.15, run: function (u, T) {
        var a = 0.2, b = 0.8;
        if (u < a) { var p = ss(u / a); T.squash += 0.2 * p; T.aLx += 0.5 * p; T.aRx += 0.5 * p; T.earX += 0.2 * p; }
        else if (u < b) {
          var v = (u - a) / (b - a), air = Math.sin(Math.PI * v);
          T.y += 0.95 * 4 * v * (1 - v); T.squash -= 0.13 * Math.pow(Math.cos(Math.PI * v), 2);
          T.aLz += 1.1 * air; T.aRz -= 1.1 * air; T.earX -= 0.55 * (1 - 2 * v); T.tailLift += 0.45 * air; T.hPitch -= 0.12 * air;
        } else { var w = (u - b) / (1 - b); T.squash += 0.2 * Math.exp(-4 * w) * Math.cos(w * 8); T.earX += 0.3 * Math.exp(-4 * w); }
      } },
      spin: { dur: 1.15, run: function (u, T) {
        var h = Math.sin(Math.PI * u);
        T.yaw += TAU * ss(u); T.y += 0.5 * h; T.squash -= 0.05 * h;
        T.aLz += 0.9 * h; T.aRz -= 0.9 * h; T.tailLift += 0.3 * h; T.earX -= 0.2 * h;
      } },
      nod: { dur: 1.2, run: function (u, T) {
        var s = Math.sin(u * TAU * 2.5) * env(u, 0.12, 0.3);
        T.hPitch += 0.3 * s; T.earX -= 0.18 * s; T.lean += 0.03 * s;
      } },
      shake: { dur: 1.2, run: function (u, T) {
        var e = env(u, 0.12, 0.3), s = Math.sin(u * TAU * 2.5) * e;
        T.hYaw += 0.5 * s; T.earZ += 0.22 * Math.sin(u * TAU * 2.5 - 0.9) * e; T.tailSpeed -= 0.5 * e;
      } },
      think: { dur: 2.8, run: function (u, T, t) {
        var e = env(u, 0.14, 0.14);
        T.hRoll += 0.3 * e; T.hPitch -= 0.16 * e; T.hYaw += 0.22 * e;
        T.aLx -= 1.75 * e; T.aLz -= 0.55 * e;
        T.earRx -= 0.55 * e; T.eye -= 0.28 * e; T.tailSpeed -= 0.6 * e; T.look = 1 - e;
        T.aLx += 0.08 * e * Math.sin(t * 5);
      } },
      celebrate: { dur: 2.4, start: burst, run: function (u, T, t) {
        var e = env(u, 0.1, 0.14);
        T.y += 0.6 * Math.abs(Math.sin(u * Math.PI * 3)) * e; T.squash -= 0.05 * Math.abs(Math.sin(u * Math.PI * 3)) * e;
        T.aRz -= e * (1.85 + 0.25 * Math.sin(t * 14)); T.aLz += e * (1.85 + 0.25 * Math.sin(t * 14 + 1)); T.aRx -= e * 0.4; T.aLx -= e * 0.4;
        T.yaw += 0.16 * Math.sin(t * 8) * e; T.happy = e > 0.25 ? 1 : 0; T.tailSpeed += 3 * e; T.hPitch -= 0.1 * e;
      } },
      scratch: { dur: 4.4, run: function (u, T, t) {   // turns side-on, a post pops up, and it has a good scratch
        var turn = env(u, 0.15, 0.15), up = ss((u - 0.13) / 0.11) * ss((0.87 - u) / 0.1), s = Math.sin(t * 13);
        T.yaw += SIDE * 1.12 * turn; T.look = 1 - turn; T.post = ss((u - 0.07) / 0.1) * ss((0.93 - u) / 0.08);
        T.aLx -= up * (1.55 + 0.5 * s); T.aRx -= up * (1.55 - 0.5 * s); T.aLz += up * 1.5; T.aRz -= up * 1.5;   // both paws up on the post, pulling down in turn
        T.lean += 0.2 * up; T.squash -= 0.05 * up; T.hYaw -= SIDE * 0.5 * up; T.hPitch -= 0.1 * up; T.hRoll += (SIDE * 0.1 + 0.05 * s) * up;
        T.happy = up > 0.5 ? 1 : 0; T.tailLift += 0.5 * up; T.tailSpeed += 2.5 * up; T.earX -= 0.2 * up;
      } },
      build: { dur: 5.4, mid: true, run: function (u, T, t, a) {       // product: tinker a little robot together, then it wakes up
        var e = env(u, 0.07, 0.08), i, q;
        PR.robot = t < 4.95 ? 1 : 0; PR.stage = t < 0.55 ? 0 : Math.min(5, 1 + Math.floor((t - 0.55) / 0.6));
        T.look = 1 - e; T.hYaw -= 0.42 * e; T.hPitch += 0.3 * e; T.lean += 0.04 * e; T.tailSpeed += e;
        var work = e * (1 - ss((t - 3.2) / 0.3)), tap = Math.max(0, Math.sin(TAU * (t - 0.55) / 0.6 + Math.PI / 2));
        T.aRz -= work * (1.0 - 0.38 * tap); T.aRx -= work * 0.2; T.hPitch += 0.05 * tap * work; T.earX += 0.06 * tap * work;
        for (i = 1; i <= 5; i++) if (PR.stage >= i && once(a, 's' + i, 0)) {                // sparks as each part goes on
          R.robot.getWorldPosition(wp); wp.y += 0.25 + 0.14 * i;
          for (q = 0; q < 3; q++) emitBit(q ? 'star' : 'gear', wp, rnd(-0.9, 0.9), rnd(0.6, 1.5), rnd(0, 0.5), 0.7, q ? 0.16 : 0.22, 2.5, rnd(-4, 4));
        }
        var joy = env((t - 3.3) / 1.75, 0.15, 0.2);
        PR.alive = t > 3.3 && t < 4.95 ? 1 : 0;
        T.happy = joy > 0.3 ? 1 : 0; T.hPitch -= 0.26 * joy; T.pinch += 0.5 * joy;
        T.aRz -= 1.25 * joy * (0.85 + 0.15 * Math.sin(t * 15)); T.aLz += 1.25 * joy * (0.85 + 0.15 * Math.sin(t * 15 + 1.3));
        T.y += 0.12 * Math.abs(Math.sin(t * 8)) * joy; T.tailSpeed += 2 * joy;
      } },
      science: { dur: 5.2, mid: true, run: function (u, T, t, a) {     // AI: frantic mad-scientist typing, then it works
        var e = env(u, 0.07, 0.08), i;
        PR.laptop = t < 4.75 ? 1 : 0; PR.goggles = t > 0.15 && t < 4.8 ? 1 : 0;
        var typing = ss((t - 0.4) / 0.3) * (1 - ss((t - 3.25) / 0.2)), eureka = env((t - 3.3) / 1.5, 0.12, 0.22);
        var kk = Math.sin(t * (17 + 12 * ss((t - 0.5) / 2.6)));
        PR.glow = 0.3 + 0.75 * typing + 1.1 * eureka;
        T.look = 1 - e; T.hPitch += (0.3 - 0.56 * eureka) * e; T.lean += 0.12 * e * (1 - eureka); T.earX -= 0.3 * typing; T.eye -= 0.3 * typing;
        T.hYaw += (0.1 * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 19)) * typing; T.hRoll += (0.09 * Math.sin(t * 5.3) + 0.04 * Math.sin(t * 23)) * typing + 0.05 * Math.sin(t * 27) * eureka;
        T.aRz -= typing * (0.5 + 0.11 * kk) + 1.9 * eureka; T.aLz += typing * (0.5 - 0.11 * kk) + 1.9 * eureka; T.pinch += 0.35 * typing;
        T.squash += 0.025 * Math.sin(t * 27) * eureka; T.happy = eureka > 0.3 ? 1 : 0; T.tailSpeed += 0.6 * typing + 3 * eureka;
        if (typing > 0.6 && t > a.next) {                                                    // scraps of code float up off the screen
          a.next = t + 0.16; R.laptop.getWorldPosition(wp); wp.x += rnd(-0.9, 0.9); wp.y += rnd(0.5, 0.9); wp.z += 0.1;
          emitBit(['c1', 'c2', 'c3'][Math.floor(Math.random() * 3)], wp, rnd(-0.15, 0.15), rnd(0.8, 1.2), 0, 1.5, 0.36, 0, 0);
        }
        for (i = 0; i < 6; i++) if (once(a, 'z' + i, 3.3 + i * 0.17)) {                      // lightning when it works
          R.laptop.getWorldPosition(wp); wp.x += (i % 2 ? 1 : -1) * rnd(0.6, 1.25); wp.y += rnd(0.6, 2.2);
          emitBit('bolt', wp, 0, 0.2, 0, 0.34, rnd(0.6, 0.85), 0, 0);
        }
      } },
      game: { dur: 5.0, mid: true, run: function (u, T, t, a) {        // gaming: leaning into every turn, then a win
        var e = env(u, 0.07, 0.09), i;
        PR.pad = t < 4.6 ? 1 : 0;
        var hold = ss((t - 0.2) / 0.35) * (1 - ss((t - 4.55) / 0.25)), win = env((t - 3.35) / 1.25, 0.14, 0.22), playing = hold * (1 - ss((t - 3.25) / 0.2));
        var s1 = Math.sin(t * 4.3), s2 = Math.sin(t * 7.1 + 1), mash = ss((t - 2.2) / 0.3);
        T.aRz -= hold * (1.18 + 0.06 * Math.sin(t * (19 + 12 * mash)) * playing + 0.85 * win);
        T.aLz += hold * (1.18 + 0.06 * Math.sin(t * (23 + 12 * mash) + 2) * playing + 0.85 * win); T.pinch += 0.7 * hold;
        T.look = 1 - e * 0.7; T.roll += 0.08 * s1 * playing; T.hRoll += 0.17 * s1 * playing; T.hYaw += 0.12 * s2 * playing; T.hPitch += 0.14 * playing - 0.28 * win;
        T.eye -= 0.18 * playing; T.earX += 0.07 * playing; T.lean += 0.06 * playing; T.tailSpeed += 0.8 * playing + 3 * win;
        T.happy = win > 0.3 ? 1 : 0; T.y += 0.4 * Math.abs(Math.sin((t - 3.35) * Math.PI * 2.4)) * win;
        for (i = 0; i < 5; i++) if (once(a, 'w' + i, 3.4 + i * 0.16)) {                       // stars for the win
          R.headPivot.getWorldPosition(wp); wp.x += rnd(-1, 1); wp.y += rnd(0.5, 1.3); wp.z += 0.4;
          emitBit('star', wp, rnd(-0.3, 0.3), rnd(0.4, 0.9), 0, 0.9, rnd(0.22, 0.34), 0, rnd(-3, 3));
        }
      } },
      boop: { dur: 0.6, run: function (u, T) {
        T.squash += 0.17 * Math.exp(-4.5 * u) * Math.cos(u * 13);
        if (u < 0.32) T.eye = 0;
        T.earX -= 0.35 * Math.exp(-4 * u);
      } },
      pop: { dur: 0.5, run: function (u, T) {      // a small bounce as it arrives
        T.squash += 0.14 * Math.exp(-4.5 * u) * Math.cos(u * 12);
      } }
    };

    /* ---------- state ---------- */
    var act = null, sleeping = false, sleepW = 0, music = false, musicW = 0, mt = 0, musicUntil = 0, held = false;
    var S = { squash: 0, lean: 0, roll: 0, hYaw: 0, hPitch: 0, hRoll: 0, aLz: 0, aLx: 0, aRz: 0, aRx: 0, earLx: 0, earRx: 0, earLz: 0, earRz: 0, tailLift: 0, pinch: 0 };
    var res = { y: 0, yaw: 0 }, cur = { y: 0, yaw: 0 };
    var SIDE = CFG.side === 'right' ? -1 : 1;                     // which way is toward the page
    var BASE_YAW = CFG.side === 'right' ? -0.32 : 0.32;           // turned a little toward the page
    var GAZE0 = -BASE_YAW / 0.62;                                 // head offset that looks straight out of the screen
    var look = { x: GAZE0, y: 0, tx: GAZE0, ty: 0, last: -10 };
    var time = 0, tailPhase = 0, lastActive = 0, lastMove = '', nextAuto = 0, busyUntil = 2;
    var blink = { next: 1.6, t: -1, dbl: false }, twitch = { next: 3.5, t: -1, ear: 0 };
    var P = { breath: 0, phase: 0, amp: 1, lookX: 0, lookY: 0 };
    function between(r) { return r[0] + Math.random() * (r[1] - r[0]); }
    if (CFG.every) nextAuto = between(CFG.every);

    function setSleep(on) { sleeping = on; if (on) { act = null; setMusic(false); } busyUntil = time + 2; }
    function setMusic(on, secs) { if (on) { if (sleeping) sleeping = false; noteNext = 0; musicUntil = time + (secs || 6); } music = on; }
    function startAct(name) {
      // carry over where the body is, and let it settle, so interrupting never pops
      res.y = cur.y; res.yaw = Math.atan2(Math.sin(cur.yaw), Math.cos(cur.yaw));
      act = name ? { name: name, t: 0, def: ACTIONS[name], ev: {}, next: 0 } : null;
      if (act && act.def.start) act.def.start();
    }
    function pick(list) { var n; do { n = list[Math.floor(Math.random() * list.length)]; } while (n === lastMove && list.length > 1); return n; }
    function play(name) {
      if (name === 'random') name = pick(MOVES);
      if (name === 'sleep') { setSleep(true); return; }
      if (sleeping) setSleep(false);
      if (name === 'music') { startAct(null); setMusic(true); }
      else if (ACTIONS[name]) { if (music) setMusic(false); startAct(name); }
      else return;
      lastMove = name; lastActive = time;
      if (CFG.every) nextAuto = time + between(CFG.every);
    }
    // moves it makes unprompted lean gentle; a click can get any of them
    // now and then it has a thought: a bubble and a tilt of the head, never the same one twice in a row
    var nextThought = 40 + Math.random() * 40, bag = [];
    function muse() {
      if (!bag.length) bag = THOUGHTS.slice().sort(function () { return Math.random() - 0.5; });
      play('think'); say(bag.pop(), 5.5);
      nextThought = time + 100 + Math.random() * 100;
    }
    var favRaw = CFG.favourRaw || (document.body && document.body.getAttribute('data-fox-favour')) || '';
    CFG.favour = favRaw.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return ACTIONS[x]; });
    var AUTO = ['nod', 'think', 'wave', 'think', 'nod', 'shake', 'jump', 'spin', 'music', 'scratch', 'build', 'science', 'game'].concat(CFG.favour, CFG.favour);

    /* ---------- one step of the performance ---------- */
    var fx = 0;                                   // particles in the air
    function tick(dt) {
      time += dt;
      var idle = reduced ? 0 : 1, i;

      // a mind of its own: a move every so often, a nap when nobody is around
      if (idle && !sleeping && !act && !music) {
        if (CFG.nap && time - lastActive > CFG.nap) setSleep(true);
        else if (CFG.thoughts && time > nextThought) muse();
        else if (CFG.every && time > nextAuto) play(pick(AUTO));
      }
      if (held && !music && !act) setMusic(true, 1e9);   // held by the page (MozsaiFox.music): comes back after a trick
      if (music && time > musicUntil) setMusic(false);

      sleepW += ((sleeping ? 1 : 0) - sleepW) * (1 - Math.exp(-dt * 3.2));
      var awakeW = 1 - sleepW;

      var T = { y: 0, yaw: 0, squash: 0, lean: 0, roll: 0, hYaw: 0, hPitch: 0, hRoll: 0, aLz: 0, aLx: 0, aRz: 0, aRx: 0,
                earX: 0, earZ: 0, earRx: 0, tailLift: 0, tailSpeed: 1, eye: 1, happy: 0, look: 1, post: 0, pinch: 0 };
      PR.robot = PR.stage = PR.alive = PR.laptop = PR.glow = PR.pad = PR.goggles = 0;

      if (act) {
        act.t += dt;
        if (act.t >= act.def.dur) { act = null; busyUntil = time + 0.8; } else act.def.run(act.t / act.def.dur, T, act.t, act);
      }

      // idle life: breath, wandering gaze, following the pointer
      var breath = Math.sin(time * (1.9 - 0.9 * sleepW)) * idle;
      if (time - look.last > 3.5) { look.tx = GAZE0 * 0.8 + idle * (0.4 * Math.sin(time * 0.37) + 0.18 * Math.sin(time * 0.91)); look.ty = idle * 0.18 * Math.sin(time * 0.29); }
      var lk = 1 - Math.exp(-dt * 7); look.x += (look.tx - look.x) * lk; look.y += (look.ty - look.y) * lk;
      var facing = awakeW * T.look;
      T.hYaw += look.x * 0.62 * facing; T.hPitch += -look.y * 0.3 * facing + 0.014 * breath;
      T.hRoll += (look.x - GAZE0) * 0.06 * facing;

      // music: nod on the beat, sway at half time, tap a paw, and let notes drift out of the cups
      musicW += ((music ? 1 : 0) - musicW) * (1 - Math.exp(-dt * 5));
      if (music || musicW > 0.01) {
        mt += dt;
        var bob = Math.sin(mt * TAU * 2), sway = Math.sin(mt * TAU), mw = musicW;
        T.hPitch += 0.08 * bob * mw; T.hRoll += 0.075 * sway * mw; T.roll += 0.025 * sway * mw;
        T.squash += 0.018 * bob * mw; T.earX += 0.09 * bob * mw; T.tailSpeed += 1.5 * mw;
        T.aLx -= 0.3 * Math.max(0, Math.sin(mt * TAU * 2 + 1)) * mw;
        if (mw > 0.6 && Math.sin(mt * 0.85) > 0.45) T.happy = 1;
        R.beat((mt * 2) % 1, mw);
        if (music && mt > noteNext) { spawnNote(); noteNext = mt + 0.25; }
      }
      fx = tickBits(dt);
      for (i = 0; i < notes.length; i++) {
        var nt = notes[i]; if (!nt.s.visible) continue;
        nt.t += dt; var nu = nt.t / nt.life;
        if (nu >= 1) { nt.s.visible = false; nt.s.material.opacity = 0; continue; }
        fx++;
        nt.s.position.copy(nt.p0).addScaledVector(nt.dir, 0.95 * nu + 0.1 * Math.sin(nu * 7 + nt.ph));
        nt.s.position.y += 1.25 * nu * (0.6 + 0.4 * nu) + 0.05 * Math.sin(nu * 9 + nt.ph);
        nt.s.scale.setScalar(0.2 + 0.2 * nu); nt.s.material.rotation = 0.3 * Math.sin(nu * 5 + nt.ph);
        nt.s.material.opacity = ss(nu / 0.12) * ss((1 - nu) / 0.4);
      }

      // sleep pose
      T.hPitch += 0.5 * sleepW; T.hRoll += 0.2 * sleepW; T.squash += 0.07 * sleepW; T.lean += 0.08 * sleepW;
      T.earX -= 0.3 * sleepW; T.tailLift -= 0.25 * sleepW; T.tailSpeed *= 1 - 0.75 * sleepW;
      T.aLx -= 0.25 * sleepW; T.aRx -= 0.25 * sleepW;

      // blink
      if (idle && awakeW > 0.5 && !T.happy) {
        if (blink.t < 0 && time > blink.next) { blink.t = 0; }
        if (blink.t >= 0) {
          blink.t += dt; var bo = Math.abs(1 - 2 * blink.t / 0.15); if (bo < T.eye) T.eye = bo;
          if (blink.t >= 0.15) { blink.t = -1; if (!blink.dbl && Math.random() < 0.25) { blink.dbl = true; blink.next = time + 0.12; } else { blink.dbl = false; blink.next = time + 2 + Math.random() * 3.5; } }
        }
      }
      // ear flick
      var flickL = 0, flickR = 0;
      if (idle && awakeW > 0.5) {
        if (twitch.t < 0 && time > twitch.next) { twitch.t = 0; twitch.ear = Math.random() < 0.5 ? 0 : 1; }
        if (twitch.t >= 0) {
          twitch.t += dt; var fk = 0.3 * Math.sin(twitch.t * 32) * Math.exp(-twitch.t * 8);
          if (twitch.ear) flickL = fk; else flickR = fk;
          if (twitch.t > 0.6) { twitch.t = -1; twitch.next = time + 2.5 + Math.random() * 4.5; }
        }
      }

      // smooth the limb channels so every blend is soft
      var k = 1 - Math.exp(-dt * 16), kf = 1 - Math.exp(-dt * 32);
      S.squash += (T.squash - S.squash) * kf;
      S.lean += (T.lean - S.lean) * k; S.roll += (T.roll - S.roll) * k;
      S.hYaw += (T.hYaw - S.hYaw) * k; S.hPitch += (T.hPitch - S.hPitch) * k; S.hRoll += (T.hRoll - S.hRoll) * k;
      S.aLz += (T.aLz - S.aLz) * k; S.aLx += (T.aLx - S.aLx) * k; S.aRz += (T.aRz - S.aRz) * k; S.aRx += (T.aRx - S.aRx) * k;
      S.earLx += (T.earX - S.earLx) * k; S.earRx += (T.earX + T.earRx - S.earRx) * k;
      S.earLz += (T.earZ - S.earLz) * k; S.earRz += (T.earZ - S.earRz) * k;
      S.tailLift += (T.tailLift - S.tailLift) * k; S.pinch += (T.pinch - S.pinch) * k;
      postS += (T.post - postS) * k; post.visible = postS > 0.02; if (post.visible) post.scale.setScalar(postS);

      var decay = Math.exp(-dt * 9); res.y *= decay; res.yaw *= decay;
      cur.y = T.y + res.y; cur.yaw = T.yaw + res.yaw;

      // apply to the rig
      var sq = S.squash;
      R.root.position.y = cur.y;
      R.root.rotation.y = BASE_YAW + cur.yaw + (look.x - GAZE0) * 0.08 * facing;
      R.root.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);
      R.body.rotation.set(S.lean, 0, S.roll);
      R.bodyMesh.scale.y = 1 + (0.012 + 0.014 * sleepW) * breath;
      R.headPivot.position.y = R.headY + (0.018 + 0.02 * sleepW) * breath;
      R.headPivot.rotation.set(S.hPitch, S.hYaw, S.hRoll);
      R.earL.rotation.set(S.earLx, 0, S.earLz + flickL);
      R.earR.rotation.set(S.earRx, 0, S.earRz - flickR);

      tailPhase += dt * 1.7 * Math.max(0.1, T.tailSpeed) * idle;
      P.breath = breath; P.phase = tailPhase; P.amp = 0.6 + 0.4 * Math.min(2.5, T.tailSpeed);
      R.pose(S, P);
      R.props(PR, dt, time);

      var mode = sleepW > 0.55 ? 'sleep' : (T.happy ? 'happy' : 'open');
      for (i = 0; i < 2; i++) {
        var ey = R.eyes[i];
        ey.open.visible = mode === 'open'; ey.happy.visible = mode === 'happy'; ey.sleep.visible = mode === 'sleep';
        ey.open.scale.y = Math.max(0.07, T.eye);
      }

      shadow.material.opacity = Math.max(0.25, 1 - cur.y * 0.4);
      shadow.scale.setScalar(Math.max(0.5, 1 - cur.y * 0.22));

      for (i = 0; i < confetti.length; i++) {
        var c = confetti[i]; if (!c.m.visible) continue;
        fx++;
        c.life -= dt; c.v.y -= 6.5 * dt; c.v.multiplyScalar(1 - 0.6 * dt); c.m.position.addScaledVector(c.v, dt);
        c.m.rotation.x += c.w.x * dt; c.m.rotation.y += c.w.y * dt; c.m.rotation.z += c.w.z * dt;
        if (c.life <= 0 || c.m.position.y < 0.02) c.m.visible = false;
      }
      for (i = 0; i < 3; i++) {
        var p = (time * 0.32 + i / 3) % 1, z = zs[i];
        z.position.set(0.3 - 1.25 - p * 0.6 + 0.12 * Math.sin(p * 9), 2.45 + p * 1.2, 0.6);
        z.scale.setScalar(0.22 + 0.3 * p); z.material.opacity = ss((sleepW - 0.6) / 0.4) * Math.sin(Math.PI * p);
      }
    }

    /* ---------- camera: headroom above for jumps, notes and confetti; floor in front for the laptop and robot ---------- */
    var VIEW_H = 6.6, target = new THREE.Vector3(0, 2.74, 0), camDist = 10;
    function fit() {
      var w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h;
      var t = Math.tan(camera.fov * Math.PI / 360); camDist = VIEW_H / (2 * t);
      // keep the fox centred on the clickable area, wherever the canvas extends to
      var c = canvas.getBoundingClientRect(), b = hitBtn.getBoundingClientRect();
      var off = ((b.left + b.width / 2) - (c.left + c.width / 2)) / c.width * VIEW_H * camera.aspect;
      target.x = 0.3 - off;
      camera.position.set(target.x, target.y + camDist * 0.2, camDist * 0.98); camera.lookAt(target);
      camera.updateProjectionMatrix();
    }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
    window.addEventListener('resize', fit, { passive: true });
    fit();

    /* ---------- drawing, paced to how much is going on ---------- */
    var raf = 0, lastDraw = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      now /= 1000;
      var el = now - lastDraw, lively = act || music || musicW > 0.02 || fx > 0 || time < busyUntil || time - look.last < 1.2 || (sleepW > 0.02 && sleepW < 0.98);
      var want = lively ? 0 : (sleepW > 0.9 ? 1 / 12 : 1 / 30);
      if (el < want - 0.004) return;
      lastDraw = now;
      tick(Math.min(0.1, el > 1 ? 0.016 : el));
      R.update(); renderer.render(scene, camera);
    }
    function resume() { if (!raf && !away) { lastDraw = 0; raf = requestAnimationFrame(frame); } }
    function pause() { if (raf) cancelAnimationFrame(raf); raf = 0; }

    /* ---------- the page around it ---------- */
    function awake() { lastActive = time; if (sleeping) { setSleep(false); startAct('boop'); } }
    window.addEventListener('pointermove', function (e) {
      var b = hitBtn.getBoundingClientRect(), hx = b.left + b.width / 2, hy = b.top + b.height * 0.3;
      var yaw = Math.max(-1, Math.min(1, (e.clientX - hx) / (window.innerWidth * 0.5))) * 0.8;            // where to face, in the page's terms
      look.tx = Math.max(-1.25, Math.min(1.25, (yaw - BASE_YAW) / 0.62));
      look.ty = Math.max(-1, Math.min(1, (hy - e.clientY) / (window.innerHeight * 0.5)));
      look.last = time; awake();
    }, { passive: true });
    window.addEventListener('scroll', awake, { passive: true });
    window.addEventListener('keydown', awake, { passive: true });
    hitBtn.addEventListener('click', function () {
      lastActive = time; say('');
      if (sleeping) { setSleep(false); startAct('shake'); return; }
      play(pick(MOVES));
    });

    engine = { play: play, pause: pause, resume: resume, music: function (on) { held = on; if (!on) setMusic(false); } };
    if (wantMusic) held = true;
    root.classList.add('is-ready');
    resume();
    if (queued) { play(queued); queued = null; }
    else if (!reduced && CFG.greet && !store('sessionStorage', 'mzfox:greeted')) { store('sessionStorage', 'mzfox:greeted', '1'); setTimeout(function () { if (!act && !sleeping) play('wave'); }, 600); }
    else startAct('pop');
  }
})();
