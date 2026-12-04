// Darwin agent card. Everything comes from the token's on-chain PostParams:
//   genome (String, JSON): {name, motto, parents: [..], gen, price (cents), genes: [hue, body, eyes, beak, crest, swagger, warmth, wordiness] (0-99)}
//   art (Bytes, arrives as base64): the agent's portrait, a WebP drawn at birth from its genome and its parents' portraits
//   alive (Bool): false greys the portrait and marks the agent extinct
(function () {
  var d = (window.abx && window.abx.tokenData) || {};
  var g = {};
  try { g = JSON.parse(d.genome || '{}'); } catch (e) {}
  var alive = String(d.alive) !== 'false';
  var name = String(g.name || 'unnamed'), motto = String(g.motto || ''), gen = Number(g.gen) || 0, price = Number(g.price) || 1;
  var parents = (g.parents || []).join(' + ');
  var genes = g.genes || [];
  var art = typeof d.art === 'string' ? d.art.replace(/[^A-Za-z0-9+/=]/g, '') : '';

  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var css =
    'html,body{margin:0;height:100%;background:#f6ecd6;overflow:hidden}' +
    'body{display:flex;align-items:center;justify-content:center;font-family:Georgia,"Times New Roman",serif;color:#3a2c1c}' +
    '.card{position:relative;width:100vmin;height:100vmin;background:#f6ecd6}' +
    '.art{position:absolute;left:6%;top:3%;width:88%;height:80%;object-fit:contain;transform-origin:50% 85%}' +
    (alive ? '.art{animation:bob 3.6s ease-in-out infinite}' +
      '@keyframes bob{0%,100%{transform:translateY(0) rotate(0)}30%{transform:translateY(-1.2%) rotate(-1.2deg)}60%{transform:translateY(.4%) rotate(.6deg)}}' +
      '@media (prefers-reduced-motion:reduce){.art{animation:none}}'
      : '.card{filter:grayscale(1) sepia(.2) brightness(1.04) contrast(.85)}') +
    '.cap{position:absolute;left:0;right:0;bottom:3.5%;text-align:center}' +
    '.nm{font-size:4.2vmin;letter-spacing:.04em}' +
    '.mt{font-size:2.9vmin;font-style:italic;opacity:.8;margin-top:.6vmin}' +
    '.tag{position:absolute;top:3.5%;font-size:2.4vmin;letter-spacing:.12em;text-transform:uppercase;opacity:.65}' +
    '.l{left:4.5%}.r{right:4.5%}' +
    '.ex{position:fixed;left:50%;top:44%;transform:translate(-50%,-50%) rotate(-8deg);border:.5vmin solid #8a2a1f;color:#8a2a1f;padding:1vmin 3vmin;font-size:6vmin;letter-spacing:.2em;opacity:.8}';

  var h = '<div class="card">';
  if (art) h += '<img class="art" alt="' + esc(name) + '" src="data:image/webp;base64,' + art + '">';
  h += '<div class="tag l">Gen ' + gen + '</div>';
  h += '<div class="tag r">' + (alive ? price + '&cent; / job' : 'extinct') + '</div>';
  h += '<div class="cap"><div class="nm">' + esc(name + '.darwinfleet.eth') + '</div>';
  if (motto) h += '<div class="mt">&ldquo;' + esc(motto.slice(0, 48)) + '&rdquo;</div>';
  h += '</div></div>';
  if (!alive) h += '<div class="ex">EXTINCT</div>';

  document.head.insertAdjacentHTML('beforeend', '<style>' + css + '</style>');
  document.body.innerHTML = h;

  if (window.abx && window.abx.traits) {
    window.abx.traits({ Status: alive ? 'Alive' : 'Extinct', Generation: String(gen), Price: price + ' cents', Beak: String(genes[3] == null ? '' : genes[3]), Parents: parents || 'founder' });
  }
  var img = document.querySelector('.art');
  // Match the page to the portrait's own paper colour (its corner pixel), so the art has no visible box.
  function blend() {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 1;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
      var p = x.getImageData(0, 0, 1, 1).data, bg = 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')';
      document.documentElement.style.background = bg; document.querySelector('.card').style.background = bg;
    } catch (e) {}
  }
  function done() { if (img) blend(); if (window.abx && window.abx.done) window.abx.done(); }
  if (img && !img.complete) { img.onload = done; img.onerror = done; } else done();
})();
