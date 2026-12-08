/* Hero runway: cut-out models drift right to left in an endless loop.
   Front (right/centre) = full size and sharp; as they pass left they
   shrink to ~0.5 and blur to ~8px, like walking a circle into the distance. */
(function () {
  var runway = document.getElementById('runway');
  if (!runway) return;
  var imgs = Array.prototype.slice.call(runway.querySelectorAll('img'));
  var N = imgs.length;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var CROSS_SECONDS = 4.5;          // time for one model to cross the front zone
  var MIN_SCALE = 0.5, MAX_BLUR = 8;
  var g = {};                       // geometry, recomputed on resize

  function aspect(img) {
    return (img.naturalWidth && img.naturalHeight)
      ? img.naturalWidth / img.naturalHeight
      : (+img.getAttribute('width') / +img.getAttribute('height')) || 0.33;
  }

  function measure() {
    var W = runway.clientWidth, H = runway.clientHeight;
    var mobile = W < 700;
    var mh = Math.round(H * (mobile ? 0.86 : 0.88));
    var avgW = 0; imgs.forEach(function (im) { avgW += aspect(im) * mh; }); avgW /= N;
    var gap = avgW * (mobile ? 1.12 : 1.18);
    var frontStart = W + avgW * 0.75;                 // centre x, just off-screen right
    var frontEnd = W * (mobile ? 0.62 : 0.70);        // where the walk "into the distance" begins
    var xEnd = mobile ? W * 0.06 : W * 0.14;          // the far point they recede toward
    g = {
      W: W, H: H, mh: mh, gap: gap, L: gap * N,
      frontStart: frontStart, frontEnd: frontEnd,
      frontLen: frontStart - frontEnd,
      S: Math.max(40, frontEnd - xEnd),
      v: (frontStart - frontEnd) / CROSS_SECONDS,
      base: Math.round(H * 0.03)
    };
    runway.style.setProperty('--mh', mh + 'px');
  }

  function place(s, img) {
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
      if (q > 0.72) op *= Math.max(0, 1 - (q - 0.72) / 0.2);   // fade out far away
    }
    var w = aspect(img) * g.mh;
    var lift = (1 - scale) * g.mh * 0.16;            // far models sit a little higher
    img.style.transform = 'translate3d(' + (x - w / 2).toFixed(1) + 'px,' + (-(g.base + lift)).toFixed(1) + 'px,0) scale(' + scale.toFixed(4) + ')';
    img.style.filter = blur > 0.05 ? 'blur(' + blur.toFixed(2) + 'px)' : 'none';
    img.style.opacity = op.toFixed(3);
    img.style.zIndex = String(1000 - Math.round(s / 4));
  }

  function render(time) {
    var d = (time / 1000) * g.v;
    for (var i = 0; i < N; i++) {
      var s = ((d + (N - 1 - i) * g.gap) % g.L + g.L) % g.L;
      place(s, imgs[i]);
    }
  }

  var raf = 0, start = 0, offset = 0, running = false, visible = true;
  function frame(now) {
    if (!start) start = now;
    render(offset + now - start);
    raf = requestAnimationFrame(frame);
  }
  function play() {
    if (running || reduce.matches || !visible || document.hidden) return;
    running = true; start = 0; raf = requestAnimationFrame(frame);
  }
  function pause() {
    if (!running) return;
    running = false; cancelAnimationFrame(raf);
    if (start) offset += performance.now() - start;
  }
  function still() { pause(); render(offset || 2600); }  // a calm, composed frame

  function init() {
    measure();
    if (reduce.matches) still(); else { render(offset); play(); }
  }

  window.addEventListener('resize', function () { measure(); if (!running) render(offset || 2600); });
  document.addEventListener('visibilitychange', function () { document.hidden ? pause() : play(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; visible ? play() : pause(); }).observe(runway);
  }
  (reduce.addEventListener ? reduce.addEventListener.bind(reduce, 'change') : reduce.addListener.bind(reduce))(function () {
    reduce.matches ? still() : play();
  });

  // Test hook so screenshots can grab exact frames.
  window.__runway = { at: function (ms) { pause(); offset = ms; render(ms); }, play: play };

  var pending = imgs.filter(function (im) { return !im.complete; });
  if (!pending.length) init();
  else {
    var left = pending.length;
    pending.forEach(function (im) {
      var done = function () { if (--left === 0) init(); };
      im.addEventListener('load', done, { once: true });
      im.addEventListener('error', done, { once: true });
    });
    measure(); render(0);
  }
})();
