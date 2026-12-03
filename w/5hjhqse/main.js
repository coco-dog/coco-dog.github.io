(function () {
  'use strict';

  var D = window.BIRTHDAY_DATA || {};
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 填首屏 ---------- */
  function txt(id, v) {
    var el = document.getElementById(id);
    if (el) el.textContent = v == null ? '' : v;
    return el;
  }

  txt('hero-kicker', D.heroKicker);
  txt('hero-to', D.to ? '给 ' + D.to : '');
  txt('hero-title', D.heroTitle);
  txt('hero-sub', D.heroSub);

  var E = D.ending || {};
  txt('end-kicker', E.kicker);
  txt('end-title', E.title || '生日快乐');
  txt('end-text', E.text);
  txt('end-sign', E.sign);
  txt('foot-mark', D.to ? '写给 ' + D.to : '');

  /* ---------- 渲染时间轴 ---------- */
  var timeline = document.getElementById('timeline');
  var progress = document.getElementById('line-progress');
  var moments = D.moments || [];
  var photos = [];

  function build(m, i) {
    var sec = document.createElement('section');
    sec.className = 'moment';

    var dot = document.createElement('span');
    dot.className = 'dot';
    sec.appendChild(dot);

    var meta = document.createElement('div');
    meta.className = 'meta';
    if (m.date) {
      var d = document.createElement('span');
      d.className = 'date';
      d.textContent = m.date;
      meta.appendChild(d);
    }
    if (m.place) {
      var p = document.createElement('span');
      p.className = 'place';
      p.textContent = m.place;
      meta.appendChild(p);
    }
    if (meta.childNodes.length) sec.appendChild(meta);

    if (m.title) {
      var h = document.createElement('h2');
      h.textContent = m.title;
      sec.appendChild(h);
    }

    if (m.text) {
      var t = document.createElement('p');
      t.className = 'text';
      t.textContent = m.text;
      sec.appendChild(t);
    }

    if (m.photo) {
      var fig = document.createElement('figure');
      fig.className = 'photo';
      var img = document.createElement('img');
      img.src = m.photo;
      img.alt = m.title || '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', function () { fig.remove(); });
      img.addEventListener('click', function () { openLb(img.src); });
      fig.appendChild(img);
      sec.appendChild(fig);
      photos.push(img);
    }

    timeline.appendChild(sec);
  }

  for (var i = 0; i < moments.length; i++) build(moments[i], i);

  /* ---------- 入场动画 ---------- */
  // 不用 IntersectionObserver：直接按位置判定，滚动即触发。
  // 少一层异步回调，页面不会在某些环境里整屏空白。
  var reveals = [].slice.call(document.querySelectorAll('.moment'));
  var ending = document.getElementById('ending');
  var blocks = reveals.concat(ending ? [ending] : []);

  function revealCheck() {
    var vh = window.innerHeight || 800;
    for (var k = 0; k < blocks.length; k++) {
      var el = blocks[k];
      if (el.classList.contains('in')) continue;
      var r = el.getBoundingClientRect();
      if (r.top < vh * 0.9 && r.bottom > -60) {
        el.classList.add('in');
        if (el === ending) burst();
      }
    }
  }

  revealCheck();
  window.addEventListener('load', function () {
    revealCheck();
    setTimeout(revealCheck, 400);
  });

  /* ---------- 滚动：进度线 + 照片视差 ---------- */
  var ticking = false;
  var vh = window.innerHeight || 800;

  function updateProgress() {
    if (!progress) return;
    var r = timeline.getBoundingClientRect();
    var h = r.height || 1;
    var p = (vh * 0.55 - r.top) / h;
    p = Math.max(0, Math.min(1, p));
    progress.style.height = (p * h) + 'px';
  }

  function parallax() {
    ticking = false;
    for (var k = 0; k < photos.length; k++) {
      var img = photos[k];
      var box = img.parentElement.getBoundingClientRect();
      if (box.bottom < -80 || box.top > vh + 80) continue;
      var ratio = (box.top + box.height / 2 - vh / 2) / vh;
      var amp = Math.min(17, box.height * 0.045);
      img.style.transform = 'translate3d(0,' + (ratio * -amp).toFixed(2) + 'px,0) scale(1.12)';
    }
  }

  function onScroll() {
    revealCheck();
    updateProgress();
    if (reduced || ticking) return;
    ticking = true;
    window.requestAnimationFrame(parallax);
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () {
    vh = window.innerHeight || 800;
    onScroll();
  });
  onScroll();

  /* ---------- 在一起第几天 ---------- */
  function days() {
    if (!D.startDate) return;
    var s = new Date(String(D.startDate).replace(/\./g, '-') + 'T00:00:00');
    if (isNaN(s.getTime())) return;
    var n = Math.floor((Date.now() - s.getTime()) / 86400000);
    if (n >= 0) txt('end-days', '这是我们在一起的第 ' + (n + 1) + ' 天');
  }
  days();

  /* ---------- 农历生日 ---------- */
  function birthdayLine() {
    var list = D.birthdayDates || [];
    if (!list.length) return;
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    for (var i = 0; i < list.length; i++) {
      var d = new Date(String(list[i]).replace(/\./g, '-') + 'T00:00:00');
      if (isNaN(d.getTime())) continue;
      var diff = Math.round((d - today) / 86400000);
      if (diff < 0) continue;

      var label = D.lunarLabel || '二月初二';
      if (diff === 0) txt('end-bday', '今天，农历' + label);
      else txt('end-bday', '离农历' + label + '，还有 ' + diff + ' 天');
      return;
    }
  }
  birthdayLine();

  /* ---------- 撒花 ---------- */
  var burstDone = false;
  function burst() {
    if (burstDone || reduced) return;
    burstDone = true;

    var colors = ['#bc5a3c', '#d99b6c', '#e6cab7', '#c9a24a', '#8f6f5c'];
    var box = document.getElementById('ending');
    if (!box || !box.animate) return;

    for (var n = 0; n < 26; n++) {
      var c = document.createElement('i');
      var sz = 5 + Math.random() * 6;
      c.style.cssText = 'position:absolute;top:38%;left:50%;width:' + sz + 'px;height:' +
        (sz * (Math.random() < 0.5 ? 1 : 1.9)) + 'px;background:' + colors[n % colors.length] +
        ';border-radius:1px;pointer-events:none;z-index:5;opacity:0';
      box.appendChild(c);

      var dx = (Math.random() - 0.5) * 300;
      var dy = 120 + Math.random() * 260;
      var rot = (Math.random() - 0.5) * 900;

      c.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) translate(' + dx * 0.35 + 'px,' + dy * 0.3 + 'px) rotate(' + rot * 0.3 + 'deg)', opacity: 1, offset: 0.12 },
        { transform: 'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg)', opacity: 0 }
      ], {
        duration: 1800 + Math.random() * 900,
        delay: Math.random() * 320,
        easing: 'cubic-bezier(.25,.6,.35,1)',
        fill: 'forwards'
      }).onfinish = (function (node) {
        return function () { node.remove(); };
      })(c);
    }
  }

  /* ---------- 大图 ---------- */
  var lb = document.getElementById('lightbox');
  var lbImg = lb ? lb.querySelector('img') : null;

  function openLb(src) {
    if (!lb || !lbImg) return;
    lbImg.src = src;
    lb.hidden = false;
    requestAnimationFrame(function () { lb.classList.add('show'); });
    document.body.style.overflow = 'hidden';
  }
  function closeLb() {
    if (!lb) return;
    lb.classList.remove('show');
    document.body.style.overflow = '';
    setTimeout(function () { lb.hidden = true; lbImg.src = ''; }, 300);
  }
  if (lb) lb.addEventListener('click', closeLb);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeLb();
  });

  /* ---------- 音乐 ---------- */
  var btn = document.getElementById('audio-btn');
  var audio = document.getElementById('audio');

  if (btn && audio && D.audio) {
    audio.src = D.audio;
    btn.hidden = false;

    btn.addEventListener('click', function () {
      if (audio.paused) {
        audio.play().then(function () {
          btn.classList.add('playing');
          btn.setAttribute('aria-label', '暂停背景音乐');
        }).catch(function () { /* 微信里可能不允许，忽略 */ });
      } else {
        audio.pause();
        btn.classList.remove('playing');
        btn.setAttribute('aria-label', '播放背景音乐');
      }
    });
  }
})();
