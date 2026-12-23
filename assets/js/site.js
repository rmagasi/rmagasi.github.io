/* EUC Insights, everything the pages do in the browser. No libraries.
   highlight.js is loaded before this file on pages with a PowerShell block. */
(function () {
  var root = document.documentElement;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* The old theme could register a service worker. Remove it from browsers that still have it. */
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
    navigator.serviceWorker.getRegistrations().then(function (l) { l.forEach(function (r) { r.unregister(); }); }).catch(function () {});
  }

  /* Light and dark. The first visit follows the system, a click is remembered. */
  $$('.mode').forEach(function (b) {
    b.addEventListener('click', function () {
      var m = root.getAttribute('data-mode') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-mode', m);
      try { localStorage.setItem('theme', m); } catch (e) {}
    });
  });

  /* Menu on small screens. Escape, a click on a link and a click outside close it. */
  var menu = $('#menu'), nav = $('#nav');
  function setMenu(open) { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); }
  menu.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); }
  });
  document.addEventListener('click', function (e) {
    if (!menu.contains(e.target) && (!nav.contains(e.target) || e.target.closest('a'))) setMenu(false);
  });

  /* Home: category filter and "Show all" */
  var list = $('#post-list');
  if (list) {
    var showAll = $('#show-all'), items = $$('article', list), group = $('.filters');
    if (items.length <= 7) showAll.hidden = true;
    var filter = function (topic) {
      var first = true;
      list.classList.toggle('all', !!topic || showAll.hidden);
      items.forEach(function (a) {
        a.hidden = !!topic && a.dataset.cats.split('|').indexOf(topic) < 0;
        a.classList.toggle('first', !a.hidden && first);
        if (!a.hidden) first = false;
      });
      var extra = $('.extra', group);
      if (extra) extra.remove();
      var btn = $$('button', group).filter(function (b) { return b.dataset.filter === topic; })[0];
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'extra'; btn.dataset.filter = topic; btn.textContent = topic;
        group.appendChild(btn);
      }
      $$('button', group).forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      $$('.topics a').forEach(function (a) { a.classList.toggle('on', a.dataset.filter === topic); });
      showAll.style.display = topic ? 'none' : '';
    };
    group.addEventListener('click', function (e) { if (e.target.dataset.filter !== undefined) filter(e.target.dataset.filter); });
    $('.topics').addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault(); filter(a.dataset.filter); $('#posts').scrollIntoView();
    });
    showAll.addEventListener('click', function () { showAll.hidden = true; list.classList.add('all'); });
  }

  /* Contents of the article, built from its headings */
  var toc = $('#toc'), heads = toc ? $$('.content > h2[id], .content > h3[id]') : [];
  if (toc && !heads.length) $('#toc-wrapper').remove();
  if (heads.length) {
    var links = heads.map(function (h) {
      var a = document.createElement('a'), t = h.firstElementChild || h;
      a.href = '#' + h.id; a.textContent = t.textContent.trim();
      if (h.tagName === 'H3') a.className = 'sub';
      toc.appendChild(a);
      return a;
    });
    var small = matchMedia('(max-width: 860px)'), box = $('#toc-wrapper');
    var fold = function () { box.open = !small.matches; };
    fold(); if (small.addEventListener) small.addEventListener('change', fold);
    toc.addEventListener('click', function () { if (small.matches) box.open = false; });
    $('summary', box).addEventListener('click', function (e) { if (!small.matches) e.preventDefault(); });
    var spy = function () {
      var cur = 0, h2 = -1, waiting = heads[0].getBoundingClientRect().top > 120;
      heads.forEach(function (h, i) { if (h.getBoundingClientRect().top <= 120) cur = i; });
      if (innerHeight + scrollY >= root.scrollHeight - 4) cur = heads.length - 1;
      for (var i = cur; i >= 0; i--) if (heads[i].tagName === 'H2') { h2 = i; break; }
      var inside = true;
      links.forEach(function (a, i) {
        var top = heads[i].tagName === 'H2';
        if (top) inside = i === h2;
        a.classList.toggle('on', i === cur || i === h2);
        if (!top) a.classList.toggle('open', inside && !waiting);
      });
    };
    var busy = false;
    addEventListener('scroll', function () { if (!busy) { busy = true; requestAnimationFrame(function () { busy = false; spy(); }); } }, { passive: true });
    spy();
  }

  /* Back to top, shows after about one screen */
  var up = $('#to-top');
  function showUp() { up.hidden = scrollY < innerHeight * .8; }
  addEventListener('scroll', showUp, { passive: true });
  up.addEventListener('click', function () {
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('.brand').focus({ preventScroll: true });
  });
  showUp();

  /* Copy buttons */
  function copy(text, done) { if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () {}); }
  $$('.code-header button').forEach(function (b) {
    b.addEventListener('click', function () {
      var code = $('.rouge-code', b.closest('div[class^="language-"]')) || $('code', b.closest('div[class^="language-"]'));
      copy(code.textContent.replace(/\n$/, ''), function () { b.classList.add('done'); setTimeout(function () { b.classList.remove('done'); }, 1500); });
    });
  });
  var link = $('#copy-link');
  if (link) link.addEventListener('click', function () {
    copy(location.href.split('#')[0], function () { link.textContent = 'Link copied'; setTimeout(function () { link.textContent = 'Copy link'; }, 1500); });
  });

  /* Pictures open large */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.popup');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    var d = document.createElement('dialog'), img = document.createElement('img');
    d.id = 'viewer'; d.setAttribute('aria-label', 'Picture');
    img.src = a.href; img.alt = ($('img', a) || {}).alt || '';
    d.appendChild(img); document.body.appendChild(d);
    d.addEventListener('click', function () { d.close(); });
    d.addEventListener('close', function () { d.remove(); a.focus(); });
    d.showModal();
  });

  /* Search */
  var dlg = $('#search'), input = $('#search-input'), out = $('#search-results'), index = null;
  function open() {
    dlg.showModal(); input.select();
    if (!index) index = fetch('/assets/js/data/search.json').then(function (r) { return r.json(); });
    index.then(run).catch(function () { index = null; note('The search index could not be loaded.'); });
  }
  function note(t) { out.textContent = ''; var p = document.createElement('p'); p.textContent = t; out.appendChild(p); }
  function run() {
    var words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { out.textContent = ''; return; }
    index.then(function (posts) {
      var hits = posts.map(function (p) {
        var f = [[p.title, 10], [p.tags + ' ' + p.categories, 5], [p.content, 1]].map(function (x) { return [String(x[0]).toLowerCase(), x[1]]; });
        var score = 0;
        var all = words.every(function (w) { var s = 0; f.forEach(function (x) { if (x[0].indexOf(w) >= 0) s += x[1]; }); score += s; return s > 0; });
        return { p: p, score: all ? score : 0 };
      }).filter(function (h) { return h.score; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 12);
      if (!hits.length) { note('No posts found.'); return; }
      out.textContent = '';
      hits.forEach(function (h) {
        var a = document.createElement('a'), t = document.createElement('strong'), s = document.createElement('span');
        a.href = h.p.url; t.textContent = h.p.title;
        var i = h.p.content.toLowerCase().indexOf(words[0]), from = Math.max(0, i - 50);
        s.textContent = i < 0 ? h.p.categories : (from ? '... ' : '') + h.p.content.slice(from, from + 150).trim() + ' ...';
        a.appendChild(t); a.appendChild(s); out.appendChild(a);
      });
    });
  }
  $('#search-trigger').addEventListener('click', open);
  input.addEventListener('input', run);
  input.addEventListener('keydown', function (e) { var a = $('a', out); if (e.key === 'Enter') { e.preventDefault(); if (a) location.href = a.href; } });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  document.addEventListener('keydown', function (e) {
    if (dlg.open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); open(); }
  });

  /* Code colours for PowerShell, CSV and log files */
  function csvRainbow(text) {
    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    return text.split('\n').map(function (line, i) {
      if (!line.trim()) return '';
      var cells = [], cur = '', q = false;
      for (var k = 0; k < line.length; k++) {
        var ch = line[k];
        if (ch === '"') { q = !q; cur += ch; }
        else if (ch === ',' && !q) { cells.push(cur); cur = ''; }
        else cur += ch;
      }
      cells.push(cur);
      return cells.map(function (c, n) {
        return '<span class="csv-c' + (n % 8) + (i === 0 ? ' csv-h' : '') + '">' + esc(c) + '</span>';
      }).join('<span class="csv-comma">,</span>');
    }).join('\n');
  }
  function logHighlight(text) {
    var lv = 'FATAL|CRITICAL|ERROR|ERR|Error|Fehler|WARN|WARNING|Warning|Warnung|INFO|Information|Info|DEBUG|Debug|TRACE|Trace|VERBOSE|Verbose';
    var re = new RegExp([
      '(\\d{4}-\\d{2}-\\d{2}[ T]\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d+)?(?: ?(?:Z|UTC|\\(UTC\\)|[+-]\\d{2}:?\\d{2}))?|\\b\\d{2}\\.\\d{2}\\.\\d{4} \\d{2}:\\d{2}:\\d{2}|\\b\\d{2}:\\d{2}:\\d{2}(?:[.,]\\d+)?\\b)',
      '\\b(FATAL|CRITICAL|ERROR|ERR|Error|Fehler|(?:[A-Z]\\w*\\.)*[A-Z]\\w*Exception|failed|Failed|FAILED)\\b',
      '\\b(WARN(?:ING)?|Warning|Warnung)\\b',
      '\\b(INFO|Information|Info)\\b',
      '\\b(DEBUG|Debug|TRACE|Trace|VERBOSE|Verbose)\\b',
      '(\\[(?!(?:' + lv + ')\\])[A-Za-z][\\w.\\-]*\\])',
      '("[^"\\n]*"|\u00bb[^\u00ab\\n]*\u00ab)',
      '(https?:\\/\\/[^\\s"]+|(?:\\b[A-Za-z]:|\\\\\\\\[\\w.\\-]+)\\\\(?:[^\\s"\\\\]+(?: [^\\s"\\\\]+)*\\\\)*[^\\s"\\\\]*)',
      '(\\b[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\\b|\\b\\d{1,3}(?:\\.\\d{1,3}){3}(?::\\d+)?\\b|\\b0x[0-9a-fA-F]+\\b|(?<![\\w.\\-])\\d+(?:\\.\\d+)?(?![\\w.\\-]))'
    ].join('|'), 'g');
    var cls = ['', 'log-ts', 'log-err', 'log-warn', 'log-info', 'log-dbg', 'log-comp', 'log-str', 'log-path', 'log-num'];
    function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
    var out = '', last = 0, m;
    while ((m = re.exec(text)) !== null) {
      var g = 1; while (m[g] === undefined) g++;
      out += esc(text.slice(last, m.index)) + '<span class="' + cls[g] + '">' + esc(m[0]) + '</span>';
      last = re.lastIndex;
    }
    return out + esc(text.slice(last));
  }
  if (typeof hljs !== 'undefined') {
    document.querySelectorAll('.language-powershell code').forEach(function (block) {
      var rougeTable = block.querySelector('.rouge-table');
      if (rougeTable) {
        var codePre = rougeTable.querySelector('.rouge-code pre');
        if (codePre) {
          try {
            var result = hljs.highlight(codePre.textContent, {language: 'powershell'});
            codePre.innerHTML = result.value;
            codePre.classList.add('hljs', 'language-powershell');
          } catch(e) {}
        }
      } else {
        var linenoSpans = Array.from(block.querySelectorAll('.lineno'));
        if (linenoSpans.length > 0) {
          var linenoHTML = linenoSpans.map(function(el) { return el.outerHTML; });
          var clone = block.cloneNode(true);
          clone.querySelectorAll('.lineno').forEach(function(el) { el.remove(); });
          try {
            var result = hljs.highlight(clone.textContent, {language: 'powershell'});
            var lines = result.value.split('\n');
            block.innerHTML = lines.map(function(line, i) { return (linenoHTML[i] || '') + line; }).join('\n');
            block.className = 'hljs language-powershell';
          } catch(e) {}
        } else {
          block.textContent = block.textContent;
          block.className = 'language-powershell';
          try { hljs.highlightElement(block); } catch(e) {}
        }
      }
    });
  }
  document.querySelectorAll('div[file$=".csv"]').forEach(function(div) {
    var pre = div.querySelector('.rouge-code pre') || div.querySelector('pre');
    if (!pre || pre.getAttribute('data-csv-hl')) return;
    pre.setAttribute('data-csv-hl', '1');
    try { pre.innerHTML = csvRainbow(pre.textContent.replace(/\n$/, '')); } catch (e) {}
  });

  document.querySelectorAll('div[file$=".log"]').forEach(function (div) {
    var pre = div.querySelector('.rouge-code pre') || div.querySelector('pre');
    if (!pre || pre.getAttribute('data-log-hl')) return;
    pre.setAttribute('data-log-hl', '1');
    try { pre.innerHTML = logHighlight(pre.textContent.replace(/\n$/, '')); } catch (e) {}
  });

}());
