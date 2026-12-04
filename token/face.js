// Darwin agent face. Drawn entirely from the token's on-chain PostParams.
// genome (String, JSON): {name, motto, parents: [..], gen, price (cents), genes: [hue, body, eyes, mouth, crest] (0-99)}
// alive (Bool): false draws a tombstone.
(function () {
  var d = (window.abx && window.abx.tokenData) || {};
  var G = {};
  try { G = typeof d.genome === 'string' ? JSON.parse(d.genome) : (d.genome || {}); } catch (e) { G = {}; }
  var genes = Array.isArray(G.genes) ? G.genes : [];
  function g(i, def) { var n = Number(genes[i]); return isNaN(n) || genes[i] === undefined ? def : Math.max(0, Math.min(99, Math.round(n))); }
  var hue = g(0, 40), body = g(1, 50), eyes = g(2, 50), mouth = g(3, 50), crest = g(4, 50);
  var price = Number(G.price) || 1, gen = Number(G.gen) || 0;
  var name = String(G.name || 'unnamed');
  var motto = String(G.motto || '');
  var parents = Array.isArray(G.parents) ? G.parents.join(' + ') : String(G.parents || '');
  var alive = !(d.alive === false || d.alive === 'false' || d.alive === 0 || d.alive === '0');

  var sat = alive ? 62 : 0, lit = alive ? 58 : 46;
  var skin = 'hsl(' + (hue * 3.6) + ',' + sat + '%,' + lit + '%)';
  var shade = 'hsl(' + (hue * 3.6) + ',' + sat + '%,' + (lit - 18) + '%)';
  var bg = alive ? 'hsl(' + ((hue * 3.6 + 180) % 360) + ',30%,14%)' : '#161616';
  var ink = alive ? '#f4efe6' : '#9a9a9a';

  // Body: a wobbly blob. body gene sets width/height and how many lobes.
  var cx = 500, cy = 470, rx = 230 + body * 1.4, ry = 300 - body * 0.9, lobes = 3 + (body % 5);
  var pts = [];
  for (var i = 0; i < 64; i++) {
    var a = (i / 64) * Math.PI * 2;
    var w = 1 + 0.06 * Math.sin(a * lobes + hue);
    pts.push((cx + Math.cos(a) * rx * w).toFixed(1) + ',' + (cy + Math.sin(a) * ry * w).toFixed(1));
  }
  var s = '';
  s += '<rect width="1000" height="1000" fill="' + bg + '"/>';

  // Crest: spikes or antennae on top.
  var spikes = 1 + (crest % 6), spread = 40 + crest * 1.6;
  for (var j = 0; j < spikes; j++) {
    var t = spikes === 1 ? 0 : (j / (spikes - 1)) - 0.5;
    var bx = cx + t * spread * 2, by = cy - ry * 0.85;
    var tx = bx + t * 60, ty = Math.max(130, by - 90 - (crest % 3) * 30);
    s += '<line x1="' + bx + '" y1="' + by + '" x2="' + tx + '" y2="' + ty + '" stroke="' + shade + '" stroke-width="14" stroke-linecap="round"/>';
    s += '<circle cx="' + tx + '" cy="' + ty + '" r="' + (14 + (crest % 4) * 4) + '" fill="' + skin + '"/>';
  }

  s += '<polygon points="' + pts.join(' ') + '" fill="' + skin + '" stroke="' + shade + '" stroke-width="10"/>';

  // Eyes: count 1-3, size from the gene.
  var n = 1 + (eyes % 3), er = 26 + (eyes % 7) * 6, ey = cy - ry * 0.18;
  for (var k = 0; k < n; k++) {
    var ex = cx + (n === 1 ? 0 : ((k / (n - 1)) - 0.5) * rx * 0.9);
    if (alive) {
      s += '<circle cx="' + ex + '" cy="' + ey + '" r="' + er + '" fill="#fff"/>';
      s += '<circle cx="' + (ex + (eyes % 5 - 2) * 4) + '" cy="' + (ey + 4) + '" r="' + (er * 0.45) + '" fill="#111"/>';
    } else {
      var q = er * 0.7;
      s += '<path d="M' + (ex - q) + ',' + (ey - q) + 'L' + (ex + q) + ',' + (ey + q) + 'M' + (ex + q) + ',' + (ey - q) + 'L' + (ex - q) + ',' + (ey + q) + '" stroke="#222" stroke-width="12" stroke-linecap="round"/>';
    }
  }

  // Mouth: a curve; the gene sets width and smile vs frown. Dead agents get a flat line.
  var mw = 60 + (mouth % 10) * 14, my = cy + ry * 0.35, curve = alive ? (mouth - 50) * 1.6 : 0;
  s += '<path d="M' + (cx - mw) + ',' + my + ' Q' + cx + ',' + (my + curve) + ' ' + (cx + mw) + ',' + my + '" fill="none" stroke="#222" stroke-width="12" stroke-linecap="round"/>';

  function esc(x) { return x.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var label = alive ? name + '.darwinfleet.eth' : 'RIP ' + name + '.darwinfleet.eth';
  s += '<text x="500" y="880" text-anchor="middle" font-family="ui-monospace,Menlo,monospace" font-size="40" fill="' + ink + '">' + esc(label) + '</text>';
  if (motto) s += '<text x="500" y="930" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="30" fill="' + ink + '" opacity="0.8">' + esc('"' + motto.slice(0, 48) + '"') + '</text>';
  s += '<text x="60" y="80" font-family="ui-monospace,Menlo,monospace" font-size="30" fill="' + ink + '" opacity="0.7">gen ' + gen + '</text>';
  s += '<text x="940" y="80" text-anchor="end" font-family="ui-monospace,Menlo,monospace" font-size="30" fill="' + ink + '" opacity="0.7">' + (alive ? price + '¢ / job' : 'retired') + '</text>';

  document.documentElement.style.cssText = 'margin:0;height:100%;background:' + bg;
  document.body.style.cssText = 'margin:0;height:100%;display:flex;align-items:center;justify-content:center';
  document.body.innerHTML = '<svg viewBox="0 0 1000 1000" style="width:100vmin;height:100vmin" xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';

  if (window.abx && window.abx.traits) {
    window.abx.traits({ Status: alive ? 'Alive' : 'Dead', Generation: String(gen), Price: price + ' cents', Eyes: String(n), Parents: parents || 'founder' });
  }
  if (window.abx && window.abx.done) window.abx.done();
})();
