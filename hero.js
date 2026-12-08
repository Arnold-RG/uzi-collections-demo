/* Hero runway slideshow.
   Cut-out models move right to left in an endless loop. Front (right/centre)
   = full size and sharp; as they pass to the left they shrink to ~0.5 and
   blur to ~8px, like walking a circle into the distance.

   Motion sources (all move one shared position, in px along the loop):
   - auto-play (gentler, not stopped, when prefers-reduced-motion is on)
   - mouse drag / touch swipe with momentum
   - horizontal trackpad or Shift + wheel over the hero
   - page scroll (scrolling down nudges the strip along)
   - prev / next arrow buttons and the Left / Right arrow keys
   Auto-play pauses while the visitor interacts and resumes after a few seconds. */
(function () {
  'use strict';
  var hero = document.querySelector('.hero');
  var runway = document.getElementById('runway');
  if (!hero || !runway) return;
  var imgs = Array.prototype.slice.call(runway.querySelectorAll('img'));
  var N = imgs.length;
  if (!N) return;

  var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var CROSS_SECONDS = 4.5;        // auto-play: time for one model to cross the front zone
  var REDUCED_FACTOR = 0.45;      // auto-play speed when reduced motion is on
  var MIN_SCALE = 0.5, MAX_BLUR = 8;
  var RESUME_MS = 3000;           // idle time before auto-play comes back
  var PAGE_SCROLL_FACTOR = 0.6;   // strip px per page-scroll px
  var g = {};

  // position state
  var pos = 0;                    // current strip position (px along the loop)
  var target = null;              // eased target (arrow buttons / keys), else null
  var autoOn = true;              // auto-play allowed (resumes after idle)
  var idleTimer = 0;
  var dragging = false;
  var momentum = 0;               // px/s after a drag release
  var lastFrame = 0;

  function aspect(img) {
    return (img.naturalWidth && img.naturalHeight)
      ? img.naturalWidth / img.naturalHeight
      : (+img.getAttribute('width') / +img.getAttribute('height')) || 0.33;
  }

  function measure() {
    var W = runway.clientWidth, H = runway.clientHeight;
    var mobile = W < 700;
    var mh = Math.round(H * (mobile ? 0.86 : 0.88));
    var avgW = 0, i;
    for (i = 0; i < N; i++) avgW += aspect(imgs[i]) * mh;
    avgW /= N;
    var gap = avgW * (mobile ? 1.12 : 1.18);
    var frontStart = W + avgW * 1.1;                  // centre x, fully off-screen right (entry point)
    var frontEnd = W * (mobile ? 0.62 : 0.70);        // where the walk "into the distance" begins
    var xEnd = mobile ? W * 0.06 : W * 0.14;          // the far point they recede toward
    g = {
      W: W, H: H, mh: mh, gap: gap, L: gap * (N + 1),   // one empty slot: room to fade out before wrapping to the right
      frontStart: frontStart, frontEnd: frontEnd,
      frontLen: frontStart - frontEnd,
      S: Math.max(40, frontEnd - xEnd),
      base: Math.round(H * 0.03)
    };
    g.autoSpeed = g.frontLen / CROSS_SECONDS;         // px per second
    runway.style.setProperty('--mh', mh + 'px');
  }

  function mod(a, m) { return ((a % m) + m) % m; }

  function place(s, img, ahead) {
    var x, scale, blur, op = 1, q = 0;
    if (s <= g.frontLen) {
      x = g.frontStart - s; scale = 1; blur = 0;
    } else {
      var t = s - g.frontLen;
      q = 1 - Math.exp(-t / g.S);                    // 0 → 1, eases as it recedes
      x = g.frontEnd - g.S * q;
      var k = Math.min(1, q / 0.85);
      scale = 1 - (1 - MIN_SCALE) * k;
      blur = MAX_BLUR * k;
      op = 1 - 0.18 * k;
      // fade out before the loop end, so the wrap back to the right is invisible
      var fadeLen = g.gap * 1.0;
      var left = g.L - s;
      if (left < fadeLen) {
        var f = Math.max(0, left / fadeLen);
        op *= f * f * (3 - 2 * f);
      }
    }
    // entering from the right: fade in over the last stretch before frontStart
    if (ahead > 0) op *= Math.max(0, 1 - ahead / (g.gap * 0.8));
    var w = aspect(img) * g.mh;
    var lift = (1 - scale) * g.mh * 0.16;            // far models sit a little higher
    img.style.webkitTransform = img.style.transform =
      'translate3d(' + (x - w / 2).toFixed(1) + 'px,' + (-(g.base + lift)).toFixed(1) + 'px,0) scale(' + scale.toFixed(4) + ')';
    img.style.webkitFilter = img.style.filter = blur > 0.05 ? 'blur(' + blur.toFixed(2) + 'px)' : 'none';
    img.style.opacity = op.toFixed(3);
    img.style.zIndex = String(1000 - Math.round(s / 4) + (ahead > 0 ? -500 : 0));
  }

  function render() {
    for (var i = 0; i < N; i++) {
      var s = mod(pos + (N - 1 - i) * g.gap, g.L);
      place(s, imgs[i], 0);
    }
  }

  /* ---------- auto-play pause / resume ---------- */
  function interacted() {
    autoOn = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { if (!dragging) autoOn = true; }, RESUME_MS);
  }

  /* ---------- animation loop ---------- */
  function frame(now) {
    if (!lastFrame) lastFrame = now;
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (target !== null) {
      var d = target - pos;
      if (d > g.L / 2) d -= g.L; else if (d < -g.L / 2) d += g.L;   // shortest way round the loop
      var step = d * Math.min(1, dt * 7);
      if (Math.abs(d) < 0.4) { pos = target; target = null; }
      else pos += step;
    } else if (!dragging) {
      if (Math.abs(momentum) > 2) {
        pos += momentum * dt;
        momentum *= Math.exp(-dt * 3.2);            // friction
      } else {
        momentum = 0;
        if (autoOn) pos += g.autoSpeed * (reduce.matches ? REDUCED_FACTOR : 1) * dt;
      }
    }
    pos = mod(pos, g.L);
    render();
    requestAnimationFrame(frame);
  }

  /* ---------- drag / swipe (pointer events) ---------- */
  var pid = null, startX = 0, startY = 0, lastX = 0, lastT = 0, axis = null, vx = 0, moved = false;

  runway.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pid = e.pointerId; startX = lastX = e.clientX; startY = e.clientY;
    lastT = e.timeStamp; axis = e.pointerType === 'mouse' ? 'x' : null;
    vx = 0; moved = false;
    if (axis === 'x') beginDrag(e);
  });

  function beginDrag(e) {
    dragging = true; target = null; momentum = 0;
    interacted();
    runway.classList.add('is-dragging');
    try { runway.setPointerCapture(pid); } catch (err) {}
  }

  runway.addEventListener('pointermove', function (e) {
    if (pid === null || e.pointerId !== pid) return;
    var dx = e.clientX - startX, dy = e.clientY - startY;
    if (axis === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (axis === 'x') beginDrag(e); else { pid = null; return; }   // vertical = page scroll
    }
    if (axis !== 'x') return;
    if (e.cancelable) e.preventDefault();
    var step = e.clientX - lastX;
    if (Math.abs(dx) > 4) moved = true;
    pos = mod(pos - step, g.L);                     // drag left → strip moves left (forward)
    var dt = (e.timeStamp - lastT) / 1000;
    if (dt > 0) vx = vx * 0.6 + (-step / dt) * 0.4;
    lastX = e.clientX; lastT = e.timeStamp;
    interacted();
  });

  function endDrag(e) {
    if (pid === null || (e && e.pointerId !== pid)) return;
    pid = null;
    if (dragging) {
      dragging = false;
      runway.classList.remove('is-dragging');
      // stale velocity if the finger paused before lifting
      if (e && e.timeStamp - lastT > 80) vx = 0;
      momentum = Math.max(-4000, Math.min(4000, vx));
      interacted();
    }
  }
  runway.addEventListener('pointerup', endDrag);
  runway.addEventListener('pointercancel', endDrag);
  runway.addEventListener('lostpointercapture', endDrag);
  runway.addEventListener('dragstart', function (e) { e.preventDefault(); });

  /* ---------- trackpad / Shift + wheel ---------- */
  hero.addEventListener('wheel', function (e) {
    var d = 0;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) d = e.deltaX;
    else if (e.shiftKey) d = e.deltaY;
    if (!d) return;                                  // plain vertical wheel = page scroll
    if (e.cancelable) e.preventDefault();
    var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? g.W : 1;
    target = null; momentum = 0;
    pos = mod(pos + d * unit, g.L);
    interacted();
  }, { passive: false });

  /* ---------- page scroll ---------- */
  var lastScroll = window.pageYOffset || 0;
  window.addEventListener('scroll', function () {
    var y = window.pageYOffset || 0;
    var dy = y - lastScroll;
    lastScroll = y;
    if (!dy) return;
    var r = hero.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= window.innerHeight) return;   // hero off-screen
    if (dragging) return;
    target = null; momentum = 0;
    pos = mod(pos + dy * PAGE_SCROLL_FACTOR, g.L);
    interacted();
  }, { passive: true });

  /* ---------- arrows + keyboard ---------- */
  function stepBy(dir) {
    var base = target !== null ? target : pos;       // repeated presses queue up
    target = base + dir * g.gap;                     // always one full model step
    momentum = 0;
    interacted();
  }
  var prev = hero.querySelector('.hero-arrow--prev');
  var next = hero.querySelector('.hero-arrow--next');
  if (prev) prev.addEventListener('click', function () { stepBy(-1); });
  if (next) next.addEventListener('click', function () { stepBy(1); });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    var r = hero.getBoundingClientRect();
    if (r.bottom <= 0 || r.top >= window.innerHeight) return;
    e.preventDefault();
    stepBy(e.key === 'ArrowRight' ? 1 : -1);
  });

  /* ---------- resize ---------- */
  var resizeT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { measure(); render(); }, 80);
  });

  // test hook
  window.__runway = {
    pos: function () { return pos; },
    loop: function () { return g.L; },
    gap: function () { return g.gap; },
    auto: function () { return autoOn; },
    set: function (p) { pos = mod(p, g.L); target = null; render(); }
  };

  function init() {
    measure();
    render();
    requestAnimationFrame(frame);
  }
  var pending = imgs.filter(function (im) { return !im.complete; });
  if (!pending.length) init();
  else {
    var left = pending.length, started = false;
    var go = function () { if (!started && --left <= 0) { started = true; init(); } };
    pending.forEach(function (im) {
      im.addEventListener('load', go, { once: true });
      im.addEventListener('error', go, { once: true });
    });
    setTimeout(function () { if (!started) { started = true; init(); } }, 2500);
    measure(); render();
  }
})();
