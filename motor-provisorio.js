/* MOTOR PROVISÓRIO — substituir pelo ZigZag. Derivado do HTML original (sem escritores de arquivo). */
// ---- Motor de letras de bordado -------------------------------------------
// Ideia (satin por varredura, entretela, travas, cortes) e escritores PES/DST/EXP
// portados do ZigZag (Apache-2.0) e do pyembroidery (MIT).
const OP = { S: 0, J: 1, T: 2, C: 3, E: 4 };

function layoutText(font, text, capMm, trackMm, ws) {
  ws = ws || 1;
  const k = capMm / font.cap;
  const glyphs = [];
  let pen = 0;
  for (const ch of text.normalize('NFC')) {
    const g = font.g[ch] || font.g[ch.toUpperCase()] || font.g[ch.toLowerCase()];
    if (!g) continue;
    const polys = g[1].map(flat => {
      const p = [];
      for (let i = 0; i < flat.length; i += 2) p.push([(pen + flat[i]) * k * ws, -flat[i + 1] * k]);
      return p;
    });
    if (polys.length) { glyphs.push(polys); (glyphs.meta = glyphs.meta || []).push(ch); }
    pen += g[0] + trackMm / (k * ws);
  }
  return glyphs;
}

function rotate(polys, th) {
  const c = Math.cos(th), s = Math.sin(th);
  return polys.map(p => p.map(([x, y]) => [x * c + y * s, -x * s + y * c]));
}
function unrot(x, y, th) {
  const c = Math.cos(th), s = Math.sin(th);
  return [x * c - y * s, x * s + y * c];
}

// Linhas horizontais (no quadro girado) que cortam o desenho; regra de enrolamento não-zero.
function scan(rp, spacing, minRun) {
  let minY = Infinity, maxY = -Infinity;
  for (const p of rp) for (const q of p) { if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1]; }
  const rows = [];
  const k0 = Math.floor(minY / spacing), k1 = Math.ceil(maxY / spacing);
  for (let k = k0; k <= k1; k++) {
    const y = (k + 0.5) * spacing;
    if (y < minY || y > maxY) continue;
    const xs = [];
    for (const p of rp) {
      for (let i = 0, n = p.length; i < n; i++) {
        const a = p[i], b = p[(i + 1) % n];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
          xs.push([a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]), b[1] > a[1] ? 1 : -1]);
        }
      }
    }
    xs.sort((u, v) => u[0] - v[0]);
    const runs = [];
    let w = 0, start = 0;
    for (const [x, d] of xs) {
      const was = w; w += d;
      if (was === 0 && w !== 0) start = x;
      else if (was !== 0 && w === 0 && x - start >= minRun) runs.push([start, x]);
    }
    if (runs.length) rows.push({ k, y, runs });
  }
  return rows;
}

function bestAngle(polys) {
  let best = null;
  for (let a = 0; a < 12; a++) {
    const th = a * Math.PI / 12;
    const rows = scan(rotate(polys, th), 0.9, 0.2);
    let sl = 0, sl2 = 0;
    for (const r of rows) for (const [x0, x1] of r.runs) { const L = x1 - x0; sl += L; sl2 += L * L; }
    const score = sl ? sl2 / sl : 1e9;
    if (!best || score < best.score - 1e-9) best = { th, score };
  }
  return best.th;
}

// Liga carreiras de linhas vizinhas em "correntes" (uma coluna de cetim).
function buildChains(rows) {
  const chains = [];
  let open = [];
  for (const row of rows) {
    const next = [];
    const taken = new Set();
    for (const run of row.runs) {
      let found = null;
      for (const ch of open) {
        if (taken.has(ch)) continue;
        const l = ch.runs[ch.runs.length - 1];
        if (l.k === row.k - 1 && Math.min(l.x1, run[1]) - Math.max(l.x0, run[0]) > 0.15) { found = ch; break; }
      }
      const r = { k: row.k, y: row.y, x0: run[0], x1: run[1] };
      if (found) { found.runs.push(r); taken.add(found); next.push(found); }
      else { const ch = { runs: [r] }; chains.push(ch); next.push(ch); }
    }
    open = next;
  }
  return chains;
}

// Pontos de uma carreira A->B (quadro girado). Longas são divididas e escalonadas.
function emitRun(pts, ax, bx, y, k, L) {
  const len = Math.abs(bx - ax), dir = bx >= ax ? 1 : -1;
  if (len <= L.singleMax) { pts.push([bx, y]); return; }
  const n = Math.ceil(len / L.maxLen);
  const piece = len / n;
  const phase = [0, 0.33, -0.33][((k % 3) + 3) % 3];
  for (let i = 1; i < n; i++) pts.push([ax + dir * (i + phase) * piece, y]);
  pts.push([bx, y]);
}

function chainPath(ch, rev, startRight, L) {
  let runs = (rev ? ch.runs.slice().reverse() : ch.runs).map(r => ({ y: r.y, k: r.k, x0: r.x0 - L.ext, x1: r.x1 + L.ext }));
  runs = runs.filter(r => r.x1 - r.x0 >= 0.25);
  const n = runs.length;
  if (!n) return [];
  // programação dinâmica: direção de cada carreira (0 = esq->dir, 1 = dir->esq) que minimiza as ligações
  const endX = (r, d) => d === 0 ? r.x1 : r.x0, startX = (r, d) => d === 0 ? r.x0 : r.x1;
  const cost = [[0, Infinity]];
  cost[0] = startRight ? [Infinity, 0] : [0, Infinity];
  const from = [[-1, -1]];
  for (let i = 1; i < n; i++) {
    cost.push([Infinity, Infinity]); from.push([-1, -1]);
    for (let d = 0; d < 2; d++) for (let p = 0; p < 2; p++) {
      const c = cost[i - 1][p] + Math.abs(endX(runs[i - 1], p) - startX(runs[i], d));
      if (c < cost[i][d]) { cost[i][d] = c; from[i][d] = p; }
    }
  }
  const dirs = new Array(n);
  dirs[n - 1] = cost[n - 1][0] <= cost[n - 1][1] ? 0 : 1;
  for (let i = n - 1; i > 0; i--) dirs[i - 1] = from[i][dirs[i]];
  const paths = [];
  let pts = [];
  for (let i = 0; i < n; i++) {
    const r = runs[i], d = dirs[i];
    const a = startX(r, d), b = d === 0 ? r.x1 : r.x0;
    if (i > 0 && Math.abs(endX(runs[i - 1], dirs[i - 1]) - a) > 3.0) { if (pts.length > 1) paths.push(pts); pts = []; }
    pts.push([a, r.y]);
    emitRun(pts, a, b, r.y, r.k, L);
  }
  if (pts.length > 1) paths.push(pts);
  return paths;
}

function inside(polys, x, y) {
  let w = 0;
  for (const p of polys) for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
      if (a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) > x) w += b[1] > a[1] ? 1 : -1;
    }
  }
  return w !== 0;
}
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

function sewLayer(polys, L, st) {
  const rows = scan(rotate(polys, L.th), L.spacing, L.minRun);
  let chains = buildChains(rows);
  while (chains.length) {
    let best = null;
    for (let ci = 0; ci < chains.length; ci++) {
      for (const rev of [false, true]) for (const sr of [false, true]) {
        const ps = chainPath(chains[ci], rev, sr, L);
        if (!ps.length) continue;
        const real = unrot(ps[0][0][0], ps[0][0][1], L.th);
        const d = st.pos ? dist(st.pos, real) : 0;
        if (!best || d < best.d - 1e-9) best = { ci, ps, d };
      }
    }
    if (!best) break;
    chains.splice(best.ci, 1);
    for (const p of best.ps) {
      st.walk(p.map(q => unrot(q[0], q[1], L.th)), st.sameGlyph, L.travel);
      st.sameGlyph = true;
    }
  }
}

function buildStitches(font, text, capMm, o) {
  const glyphs = layoutText(font, text, capMm, o.trackMm != null ? o.trackMm : (font.script ? 0 : Math.max(0.6, capMm * 0.03)), o.widthScale);
  const out = [];
  const st = {
    pos: null, dir: [1, 0], sameGlyph: false, layer: 'cetim', gi: -1,
    put(op, x, y) { out.push([op, x, y, this.layer, this.gi]); if (op === OP.S || op === OP.J) this.pos = [x, y]; },
    lockOut() {
      const [x, y] = this.pos, [dx, dy] = this.dir;
      this.put(OP.S, x - dx * 0.4, y - dy * 0.4); this.put(OP.S, x, y);
    },
    lockIn(p, to) {
      const d = dist(p, to) || 1, ux = (to[0] - p[0]) / d, uy = (to[1] - p[1]) / d;
      this.put(OP.S, p[0], p[1]); this.put(OP.S, p[0] + ux * 0.4, p[1] + uy * 0.4); this.put(OP.S, p[0], p[1]);
    },
    walk(pts, same, travel) {
      const p0 = pts[0];
      if (!this.pos) { this.put(OP.J, p0[0], p0[1]); this.lockIn(p0, pts[1]); }
      else {
        const d = dist(this.pos, p0);
        const hid = same && d <= travel && inside(this.polys, (this.pos[0] + p0[0]) / 2, (this.pos[1] + p0[1]) / 2);
        if (same && (d <= 2.5 || hid)) { if (d > 0.05) this.put(OP.S, p0[0], p0[1]); }
        else { this.lockOut(); this.put(OP.T, this.pos[0], this.pos[1]); this.put(OP.J, p0[0], p0[1]); this.lockIn(p0, pts[1]); }
      }
      for (let i = 1; i < pts.length; i++) {
        const q = pts[i], d = dist(this.pos, q);
        if (d < 0.2) continue;
        this.dir = [(q[0] - this.pos[0]) / d, (q[1] - this.pos[1]) / d];
        this.put(OP.S, q[0], q[1]);
      }
    }
  };
  for (const polys of glyphs) {
    st.sameGlyph = false; st.polys = polys; st.gi++;
    const th = bestAngle(polys);
    if (o.underlay) st.layer = 'underlay';
    if (o.underlay) sewLayer(polys, { th: th + Math.PI / 2, spacing: 2.0, ext: -0.45, maxLen: 3.5, singleMax: 3.6, minRun: 1.2, travel: 7 }, st);
    if ((o.tipo === 'preenchimento' && (st.layer = 'preenchimento', true)) || (!satinGlyph(polys, o, capMm, st) && (st.layer = 'preenchimento', true))) sewLayer(polys, { th, spacing: o.spacing, ext: 0.2, maxLen: 4.0, singleMax: 5.5, minRun: 0.25, travel: 4 }, st);
  }
  if (st.pos) st.lockOut();
  out.push([OP.E, st.pos ? st.pos[0] : 0, st.pos ? st.pos[1] : 0]);
  // centraliza nos pontos
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [op, x, y] of out) if (op === OP.S) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x0 > x1) return { ops: [], w: 0, h: 0 };
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (const q of out) { q[1] -= cx; q[2] -= cy; }
  const letras = [];
  for (const q of out) {
    if (q[0] !== OP.S || q[4] < 0) continue;
    const Lt = letras[q[4]] || (letras[q[4]] = { gi: q[4], ch: glyphs.meta[q[4]], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, n: 0 });
    Lt.x0 = Math.min(Lt.x0, q[1]); Lt.x1 = Math.max(Lt.x1, q[1]); Lt.y0 = Math.min(Lt.y0, q[2]); Lt.y1 = Math.max(Lt.y1, q[2]); Lt.n++;
  }
  return { ops: out, w: x1 - x0, h: y1 - y0, letras: letras.filter(Boolean) };
}

function stats(ops) {
  let n = 0, len = 0, trims = 0, jumps = 0, px = 0, py = 0;
  for (const [op, x, y] of ops) {
    if (op === OP.S) { n++; len += Math.hypot(x - px, y - py); }
    else if (op === OP.T) trims++;
    else if (op === OP.J) jumps++;
    if (op !== OP.T && op !== OP.E) { px = x; py = y; }
  }
  const top = (len + n * 2.4) / 1000;     // m: comprimento + folga por ponto (tecido)
  return { stitches: n, trims, jumps, lenM: len / 1000, topM: top, bobbinM: top * 0.4, minutes: n / 600 };
}

function rasterize(polys, r) {
  let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (const p of polys) for (const q of p) { minx = Math.min(minx, q[0]); maxx = Math.max(maxx, q[0]); miny = Math.min(miny, q[1]); maxy = Math.max(maxy, q[1]); }
  const ox = Math.floor(minx / r - 3) * r, oy = Math.floor(miny / r - 3) * r;
  const W = Math.ceil((maxx - ox) / r) + 4, H = Math.ceil((maxy - oy) / r) + 4;
  const m = new Uint8Array(W * H), k0 = Math.round(oy / r);
  for (const row of scan(polys, r, 0)) {
    const j = row.k - k0; if (j < 0 || j >= H) continue;
    for (const [x0, x1] of row.runs) {
      const i0 = Math.max(0, Math.ceil((x0 - ox) / r - 0.5)), i1 = Math.min(W - 1, Math.floor((x1 - ox) / r - 0.5));
      for (let i = i0; i <= i1; i++) m[j * W + i] = 1;
    }
  }
  return { m, W, H, ox, oy, r };
}

function distTransform(m, W, H) {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 1e6 : 0;
  const D = 1.4142;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + D, d[i - W + 1] + D);
  }
  for (let y = H - 2; y >= 1; y--) for (let x = W - 2; x >= 1; x--) {
    const i = y * W + x; if (!d[i]) continue;
    d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + D, d[i + W - 1] + D);
  }
  return d;
}

function thin(src, W, H) {
  const a = Uint8Array.from(src), del = new Int32Array(W * H);
  let changed = true;
  while (changed) {
    changed = false;
    for (let pass = 0; pass < 2; pass++) {
      let nd = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x; if (!a[i]) continue;
        const p2 = a[i - W], p3 = a[i - W + 1], p4 = a[i + 1], p5 = a[i + W + 1], p6 = a[i + W], p7 = a[i + W - 1], p8 = a[i - 1], p9 = a[i - W - 1];
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (B < 2 || B > 6) continue;
        const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
        if (A !== 1) continue;
        if (pass === 0) { if (p2 * p4 * p6 || p4 * p6 * p8) continue; }
        else { if (p2 * p4 * p8 || p2 * p6 * p8) continue; }
        del[nd++] = i;
      }
      for (let k = 0; k < nd; k++) a[del[k]] = 0;
      if (nd) changed = true;
    }
  }
  return a;
}

// Ramos do esqueleto: [{path:[idx...], t0, t1}] (tipos: 1 ponta, 3 junção)
function skelBranches(sk, W, H, dt) {
  const ring = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
  const type = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; if (!sk[i]) continue;
    let n = 0, cn = 0;
    for (let k = 0; k < 8; k++) { const v = sk[i + ring[k]]; n += v; if (!v && sk[i + ring[(k + 1) % 8]]) cn++; }
    type[i] = n <= 1 || cn === 1 ? 1 : cn >= 3 ? 3 : 2;
  }
  const vis = new Uint8Array(W * H), out = [];
  const px = i => i % W, py = i => (i / W) | 0;
  const walk = (s, first) => {
    const path = [s, first]; if (type[first] === 2) vis[first] = 1;
    let prev = s, cur = first;
    while (type[cur] === 2) {
      let next = -1, bd = -1;
      for (const d of ring) {
        const n = cur + d;
        if (!sk[n] || n === prev || (type[n] === 2 && vis[n])) continue;
        const dx = px(n) - px(prev), dy = py(n) - py(prev), dd = dx * dx + dy * dy;
        if (dd > bd) { bd = dd; next = n; }
      }
      if (next < 0) break;
      path.push(next); if (type[next] === 2) vis[next] = 1;
      prev = cur; cur = next;
    }
    return path;
  };
  for (let s = 0; s < sk.length; s++) {
    if (!sk[s] || type[s] === 2) continue;
    for (const d of ring) {
      const n = s + d; if (!sk[n]) continue;
      if (type[n] === 2) { if (!vis[n]) out.push(walk(s, n)); }
      else if (s < n) out.push([s, n]);
    }
  }
  for (let s = 0; s < sk.length; s++) {
    if (sk[s] && type[s] === 2 && !vis[s]) {
      vis[s] = 1;
      let nx = -1; for (const d of ring) if (sk[s + d] && !vis[s + d] && type[s + d] === 2) { nx = s + d; break; }
      if (nx < 0) continue;
      const p = walk(s, nx); p.push(s); out.push(p);
    }
  }
  const res = [];
  for (const path of out) {
    if (path.length < 2) continue;
    const t0 = type[path[0]], t1 = type[path[path.length - 1]];
    let md = 0; for (const i of path) md = Math.max(md, dt[i]);
    // espinha curta ligada a uma junção: ruído do canto da letra
    if ((t0 === 1) !== (t1 === 1) && path.length < 1.5 * md + 1) continue;
    res.push({ path, t0, t1, md });
  }
  return res;
}

function resampleLine(pts, step) {
  const out = [pts[0]]; let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]; const b = pts[i];
    let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (carry + seg >= step - 1e-9) {
      const t = (step - carry) / seg;
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      out.push(a); seg = Math.hypot(b[0] - a[0], b[1] - a[1]); carry = 0;
    }
    carry += seg;
  }
  const l = pts[pts.length - 1], e = out[out.length - 1];
  if (Math.hypot(l[0] - e[0], l[1] - e[1]) > step * 0.3) out.push(l);
  return out;
}

function rayLen(polys, px, py, dx, dy) {
  let best = Infinity;
  for (const p of polys) for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a[0] - px, wy = a[1] - py;
    const t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
    if (t > 1e-6 && u >= 0 && u < 1 && t < best) best = t;
  }
  return best === Infinity ? 0 : best;
}

// Amostras (A,B) ao longo de um ramo: A e B são as bordas esquerda/direita do traço.
function branchSamples(br, g, polys, sp, ext) {
  const { W, ox, oy, r } = g;
  let pts = br.path.map(i => [ox + ((i % W) + 0.5) * r, oy + (((i / W) | 0) + 0.5) * r]);
  const mdMm = br.md * r;
  if (pts.length > 1) {
    const step = Math.max(r, 0.15);
    pts = resampleLine(pts, step);
    const h = Math.max(1, Math.round(0.9 / step)), sm = pts.map(p => p.slice());
    for (let i = 0; i < pts.length; i++) {
      const hh = Math.min(h, i, pts.length - 1 - i); if (!hh) continue;
      let sx = 0, sy = 0; for (let k = -hh; k <= hh; k++) { sx += pts[i + k][0]; sy += pts[i + k][1]; }
      sm[i] = [sx / (2 * hh + 1), sy / (2 * hh + 1)];
    }
    pts = sm;
  }
  const tip = (from, ref) => {
    let tx = from[0] - ref[0], ty = from[1] - ref[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const add = [];
    for (let d = r * 0.5; d < mdMm * 1.6 + 0.6; d += r * 0.5) { const q = [from[0] + tx * d, from[1] + ty * d]; if (!inside(polys, q[0], q[1])) break; add.push(q); }
    return add;
  };
  if (pts.length >= 2) {
    const k = Math.min(3, pts.length - 1);
    if (br.t0 === 1) pts = tip(pts[0], pts[k]).reverse().concat(pts);
    if (br.t1 === 1) pts = pts.concat(tip(pts[pts.length - 1], pts[pts.length - 1 - k]));
  }
  // posição e tangente por comprimento de arco
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1];
  const at = a => {
    a = Math.max(0, Math.min(L, a));
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= a) lo = mid; else hi = mid; }
    const s = cum[hi] - cum[lo] || 1, t = (a - cum[lo]) / s;
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
  };
  const samples = [];
  const n = pts.length < 2 ? 1 : Math.max(1, Math.round(L / sp) + 1);
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? L / 2 : i * L / (n - 1);
    let p, tx = 0, ty = 1;
    if (pts.length < 2) p = pts[0];
    else {
      p = at(a);
      const q0 = at(a - 0.5), q1 = at(a + 0.5);
      tx = q1[0] - q0[0]; ty = q1[1] - q0[1];
      const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    }
    if (!inside(polys, p[0], p[1])) continue;
    const nx = -ty, ny = tx;
    const tA = rayLen(polys, p[0], p[1], nx, ny), tB = rayLen(polys, p[0], p[1], -nx, -ny);
    const A = [p[0] + nx * (tA + ext), p[1] + ny * (tA + ext)], B = [p[0] - nx * (tB + ext), p[1] - ny * (tB + ext)];
    if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 0.3) continue;
    samples.push({ A, B });
  }
  return samples;
}

function zigzag(samples, rev, par, singleMax) {
  const s = rev ? samples.slice().reverse() : samples;
  const pts = [];
  if (s.length === 1) { pts.push(par ? s[0].B : s[0].A, par ? s[0].A : s[0].B); }
  else for (let i = 0; i < s.length; i++) pts.push((i + par) % 2 ? s[i].B : s[i].A);
  // pontos longos demais (traço largo) são divididos e escalonados
  const out = [pts[0]]; let k = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = out[out.length - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > singleMax) {
      const n = Math.ceil(d / 4.0), phase = [0, 0.3, -0.3][k++ % 3];
      for (let j = 1; j < n; j++) { const t = (j + phase) / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    out.push(b);
  }
  return out;
}

function sewRows(rows, th, L, st) {
  let chains = buildChains(rows);
  while (chains.length) {
    let best = null;
    for (let ci = 0; ci < chains.length; ci++) for (const rev of [false, true]) for (const sr of [false, true]) {
      const ps = chainPath(chains[ci], rev, sr, L);
      if (!ps.length) continue;
      const real = unrot(ps[0][0][0], ps[0][0][1], th);
      const d = st.pos ? dist(st.pos, real) : 0;
      if (!best || d < best.d - 1e-9) best = { ci, ps, d };
    }
    if (!best) break;
    chains.splice(best.ci, 1);
    for (const p of best.ps) { st.walk(p.map(q => unrot(q[0], q[1], th)), st.sameGlyph, L.travel); st.sameGlyph = true; }
  }
}

// Costura uma letra em zigzag. Devolve false se não achou traço (usa o método antigo).
function satinGlyph(polys, o, capMm, st) {
  const r = Math.max(0.1, capMm / 150);
  const g = rasterize(polys, r);
  const dt = distTransform(g.m, g.W, g.H);
  const sk = thin(g.m, g.W, g.H);
  const branches = skelBranches(sk, g.W, g.H, dt);
  const ext = o.ext != null ? o.ext : 0.2, singleMax = o.singleMax || 5.5;
  st.layer = 'cetim';
  const all = [];
  for (const br of branches) { const s = branchSamples(br, g, polys, o.spacing, ext); if (s.length) all.push(s); }
  if (!all.length) return false;
  // cobertura: onde os pontos passam
  const cov = new Uint8Array(g.W * g.H);
  const stamp = (a, b) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (r * 0.5)));
    for (let k = 0; k <= n; k++) {
      const x = Math.round((a[0] + (b[0] - a[0]) * k / n - g.ox) / r - 0.5), y = Math.round((a[1] + (b[1] - a[1]) * k / n - g.oy) / r - 0.5);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < g.W && yy < g.H) cov[yy * g.W + xx] = 1; }
    }
  };
  let left = all.slice();
  while (left.length) {
    let best = null;
    left.forEach((s, bi) => {
      for (const rev of [false, true]) for (const par of [0, 1]) {
        const f = rev ? s[s.length - 1] : s[0];
        const p = par ? f.B : f.A, d = st.pos ? dist(st.pos, p) : 0;
        if (!best || d < best.d - 1e-9) best = { bi, rev, par, d };
      }
    });
    const s = left.splice(best.bi, 1)[0];
    const pts = zigzag(s, best.rev, best.par, singleMax);
    if (pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) stamp(pts[i - 1], pts[i]);
    st.walk(pts, st.sameGlyph, 4); st.sameGlyph = true;
  }
  // sobras (pontinhos, cantos, miolos de traço largo): preenche em linhas
  const W = g.W, H = g.H, rem = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x; let ok = 1;
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (!g.m[j] || cov[j]) { ok = 0; break; } }
    rem[i] = ok;
  }
  const lab = new Int32Array(W * H), comps = [];
  for (let s = 0; s < rem.length; s++) {
    if (!rem[s] || lab[s]) continue;
    const id = comps.length + 1, stack = [s]; lab[s] = id; let n = 0;
    while (stack.length) { const i = stack.pop(); n++; for (const d of [1, -1, W, -W]) { const j = i + d; if (rem[j] && !lab[j]) { lab[j] = id; stack.push(j); } } }
    comps.push(n);
  }
  const minPx = 0.5 / (r * r), step = Math.max(1, Math.round(o.spacing / r)), rows = [];
  for (let y = 1; y < H - 1; y += step) {
    const runs = []; let start = -1;
    for (let x = 1; x <= W - 1; x++) {
      const on = x < W - 1 && lab[y * W + x] && comps[lab[y * W + x] - 1] >= minPx;
      if (on && start < 0) start = x;
      else if (!on && start >= 0) { const x0 = g.ox + start * r, x1 = g.ox + x * r; if (x1 - x0 >= 0.4) runs.push([x0, x1]); start = -1; }
    }
    if (runs.length) rows.push({ k: Math.round(y / step), y: g.oy + (y + 0.5) * r, runs });
  }
  if (rows.length) st.layer = 'preenchimento';
  if (rows.length) sewRows(rows, 0, { ext: 0.1, maxLen: 4.0, singleMax: 5.5, travel: 4 }, st);
  return true;
}


// ---- Adaptador de motor ------------------------------------------------------
// MOTOR PROVISÓRIO: reimplementação em JavaScript (varredura + esqueleto raster).
// NÃO é o ZigZag. Existe só para a interface funcionar até o ZigZag real ser conectado.
// Para conectar o ZigZag: registrar Motores.zigzag com a mesma interface e real:true.
const Motores = {};
Motores.provisorio = {
  id: 'provisorio-js', nome: 'Motor provisório (JavaScript)', real: false,
  trackPadrao(font, h) { return font.script ? 0 : Math.max(0.6, h * 0.03); },
  gerar(e) {
    return buildStitches(FONTS[e.fonte], e.texto, e.alturaMm, { underlay: e.underlay, spacing: e.espacamento, ext: e.compensacao, singleMax: e.comprimentoMax, tipo: e.tipo, trackMm: e.trackMm, widthScale: e.larguraPct / 100 });
  },
  estatisticas: stats
};
