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

  var swagger = g(5, 50);
  var H = hue * 3.6;
  var plum = alive ? 'hsl(' + H + ',58%,56%)' : '#7a7a7a';
  var wing = alive ? 'hsl(' + H + ',52%,38%)' : '#5c5c5c';
  var belly = alive ? 'hsl(' + ((H + 30) % 360) + ',70%,82%)' : '#9c9c9c';
  var line = alive ? 'hsl(' + H + ',45%,22%)' : '#3a3a3a';
  var beakC = alive ? 'hsl(' + ((H + 180) % 360 < 60 || (H + 180) % 360 > 300 ? 38 : 30) + ',72%,52%)' : '#8a8a8a';
  var bg = alive ? 'hsl(' + ((H + 170) % 360) + ',28%,15%)' : '#161616';
  var ink = alive ? '#f4efe6' : '#9a9a9a';
  var O = ' stroke="' + line + '" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"';
  function f(n) { return n.toFixed(1); }

  var s = '<rect width="1000" height="1000" fill="' + bg + '"/>';
  // Branch.
  s += '<path d="M90,690 Q500,660 910,700" fill="none" stroke="' + (alive ? '#6b4a2f' : '#3d3d3d') + '" stroke-width="26" stroke-linecap="round"/>';
  s += '<path d="M700,688 q40,-40 90,-50" fill="none" stroke="' + (alive ? '#6b4a2f' : '#3d3d3d') + '" stroke-width="12" stroke-linecap="round"/>';

  // Body geometry. body gene: plump vs sleek. swagger: chest out, head up.
  var cx = 470, cy = 500;
  var rx = 150 + body * 0.9, ry = 112 + body * 0.55;
  var tilt = -14 - swagger * 0.12;
  var b = '';
  // Tail, behind the body.
  var tl = 120 + (body % 7) * 14;
  b += '<path d="M' + f(cx - rx * 0.7) + ',' + f(cy + 10) + ' L' + f(cx - rx - tl) + ',' + f(cy + 70) + ' L' + f(cx - rx - tl + 20) + ',' + f(cy + 110) + ' L' + f(cx - rx * 0.5) + ',' + f(cy + 60) + ' Z" fill="' + wing + '"' + O + '/>';
  // Legs.
  var ly = cy + ry * 0.8;
  b += '<path d="M' + f(cx - 20) + ',' + f(ly) + ' L' + f(cx - 30) + ',678 M' + f(cx + 40) + ',' + f(ly) + ' L' + f(cx + 45) + ',678" stroke="' + (alive ? '#c7883a' : '#6a6a6a') + '" stroke-width="10" stroke-linecap="round"/>';
  b += '<path d="M' + f(cx - 58) + ',682 L' + f(cx - 2) + ',682 M' + f(cx + 18) + ',682 L' + f(cx + 72) + ',682" stroke="' + (alive ? '#c7883a' : '#6a6a6a') + '" stroke-width="10" stroke-linecap="round"/>';
  // Body + belly.
  b += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + f(rx) + '" ry="' + f(ry) + '" transform="rotate(' + f(tilt) + ' ' + cx + ' ' + cy + ')" fill="' + plum + '"' + O + '/>';
  b += '<ellipse cx="' + f(cx + rx * 0.28) + '" cy="' + f(cy + ry * 0.3) + '" rx="' + f(rx * 0.55) + '" ry="' + f(ry * 0.55) + '" transform="rotate(' + f(tilt) + ' ' + cx + ' ' + cy + ')" fill="' + belly + '"/>';
  // Wing.
  b += '<path d="M' + f(cx - rx * 0.55) + ',' + f(cy - ry * 0.25) + ' Q' + f(cx + rx * 0.1) + ',' + f(cy - ry * 0.55) + ' ' + f(cx + rx * 0.35) + ',' + f(cy - ry * 0.05) + ' Q' + f(cx - rx * 0.05) + ',' + f(cy + ry * 0.55) + ' ' + f(cx - rx * 0.75) + ',' + f(cy + ry * 0.35) + ' Z" fill="' + wing + '"' + O + '/>';

  // Head. Higher and further forward with swagger.
  var hr = 88 + (body % 5) * 4;
  var hx = cx + rx * 0.72, hy = cy - ry * 0.78 - swagger * 0.5;
  // Crest: 1-5 feathers, length from the gene.
  var nC = 1 + (crest % 5), cL = 40 + (crest % 4) * 22;
  for (var j = 0; j < nC; j++) {
    var a = (-150 + j * (60 / Math.max(1, nC - 1))) * Math.PI / 180;
    var x0 = hx + Math.cos(a) * hr * 0.8, y0 = hy + Math.sin(a) * hr * 0.8;
    var x1 = hx + Math.cos(a) * (hr + cL), y1 = hy + Math.sin(a) * (hr + cL);
    b += '<path d="M' + f(x0) + ',' + f(y0) + ' Q' + f((x0 + x1) / 2 - 20) + ',' + f((y0 + y1) / 2 - 10) + ' ' + f(x1) + ',' + f(y1) + '" fill="none" stroke="' + wing + '" stroke-width="16" stroke-linecap="round"/>';
  }
  b += '<circle cx="' + f(hx) + '" cy="' + f(hy) + '" r="' + hr + '" fill="' + plum + '"' + O + '/>';

  // Beak: THE evolving trait (as in Darwin's finches). One gene sets length, depth and hook.
  var L = 45 + mouth * 1.25, D = 24 + ((mouth * 37) % 100) * 0.62, hook = ((mouth * 13) % 100) / 100;
  var bx = hx + hr * 0.82, by = hy + 8;
  b += '<path d="M' + f(bx - 10) + ',' + f(by - D / 2) + ' Q' + f(bx + L * 0.6) + ',' + f(by - D / 2 - 4) + ' ' + f(bx + L) + ',' + f(by + hook * D * 0.9) + ' Q' + f(bx + L * 0.55) + ',' + f(by + D / 2) + ' ' + f(bx - 10) + ',' + f(by + D / 2) + ' Z" fill="' + beakC + '"' + O + '/>';
  b += '<path d="M' + f(bx - 6) + ',' + f(by + 2) + ' L' + f(bx + L * 0.7) + ',' + f(by + 2 + hook * 10) + '" stroke="' + line + '" stroke-width="5" stroke-linecap="round" opacity="0.6"/>';

  // Eye: size from the gene; a brow tilts with swagger.
  var er = 16 + (eyes % 6) * 4, ex = hx + hr * 0.25, ey = hy - hr * 0.18;
  if (alive) {
    b += '<circle cx="' + f(ex) + '" cy="' + f(ey) + '" r="' + f(er) + '" fill="#fff"' + O.replace('9', '5') + '/>';
    b += '<circle cx="' + f(ex + er * 0.25) + '" cy="' + f(ey) + '" r="' + f(er * 0.55) + '" fill="#141414"/>';
    b += '<circle cx="' + f(ex + er * 0.4) + '" cy="' + f(ey - er * 0.3) + '" r="' + f(er * 0.18) + '" fill="#fff"/>';
    var bt = (swagger - 50) * 0.25;
    b += '<path d="M' + f(ex - er * 1.1) + ',' + f(ey - er * 1.25 + bt) + ' L' + f(ex + er * 1.1) + ',' + f(ey - er * 1.25 - bt) + '" stroke="' + line + '" stroke-width="8" stroke-linecap="round"/>';
  } else {
    var q = er * 0.8;
    b += '<path d="M' + f(ex - q) + ',' + f(ey - q) + 'L' + f(ex + q) + ',' + f(ey + q) + 'M' + f(ex + q) + ',' + f(ey - q) + 'L' + f(ex - q) + ',' + f(ey + q) + '" stroke="#222" stroke-width="10" stroke-linecap="round"/>';
  }
  // Dead: the same bird, feet up, lying on the branch.
  s += alive ? b : '<g transform="translate(0,920) scale(1,-1) rotate(-6 470 500)">' + b + '</g>';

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
    window.abx.traits({ Status: alive ? 'Alive' : 'Dead', Generation: String(gen), Price: price + ' cents', Beak: String(mouth), Parents: parents || 'founder' });
  }
  if (window.abx && window.abx.done) window.abx.done();
})();
