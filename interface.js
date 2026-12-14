/* Interface: controles e visualização. Não gera pontos: só chama Oficina.gerar. */
(function () {
  const $ = id => document.getElementById(id);
  const fmt = (n, d) => n.toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const SCRIPT = { cursiva: 1, manuscrita: 1, assinatura: 1, cookie: 1 };
  Object.keys(FONTS).forEach(k => { if (SCRIPT[k]) FONTS[k].script = true; });
  const SW = [['Rosa', 25], ['Preto', 20], ['Branco', 29], ['Vermelho', 5], ['Azul', 2], ['Dourado', 58], ['Verde', 54]];
  const DENS = [['Leve', 1.15], ['Normal', 1], ['Densa', 0.85]];
  const HOOPS = [[100, 100], [130, 180], [160, 260], [200, 300]];
  const CHIPS = [10, 15, 20, 30, 40, 50];
  const S = { texto: 'Seu nome', fonte: 'reta', alturaMm: 20, larguraPct: 100, trackAj: 0, perfil: 'toalha', tipo: 'cetim', cor: 25, dens: 1, hoop: 1, vis: { pontos: false, underlay: true, ordem: false }, sel: -1 };
  let R = null;

  function aplicarPerfil() { const p = PERFIS[S.perfil]; S.espac = p.espacamento; S.comp = p.compensacao; S.underlay = p.underlay; S.dens = 1; }
  aplicarPerfil();
  const estado = () => ({ texto: S.texto, fonte: S.fonte, alturaMm: S.alturaMm, larguraPct: S.larguraPct, trackAj: S.trackAj, perfil: S.perfil, tipo: S.tipo, cor: S.cor, espac: S.espac, comp: S.comp, underlay: S.underlay, hoop: HOOPS[S.hoop] });

  function radio(host, items, isSel, onPick, build) {
    host.innerHTML = '';
    items.forEach(it => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); build(b, it); b.addEventListener('click', () => { onPick(it); sync(); }); host.appendChild(b); });
    function sync() { Array.from(host.children).forEach((b, i) => b.setAttribute('aria-checked', isSel(items[i]) ? 'true' : 'false')); }
    sync(); return sync;
  }
  function amostra(font, t) {
    const k = 40 / font.cap; let pen = 0, d = '';
    for (const ch of t) { const g = font.g[ch]; if (!g) continue; g[1].forEach(f => { for (let j = 0; j < f.length; j += 2) d += (j ? 'L' : 'M') + ((pen + f[j]) * k).toFixed(1) + ' ' + (-f[j + 1] * k).toFixed(1); d += 'Z'; }); pen += g[0]; }
    return { d, w: Math.ceil(pen * k) };
  }
  const syncF = radio($('fonts'), Object.keys(FONTS), k => k === S.fonte, k => { S.fonte = k; update(); }, (b, k) => {
    b.className = 'opt fnt'; const sp = amostra(FONTS[k], 'Aa');
    b.innerHTML = '<svg viewBox="-2 -34 ' + (sp.w + 6) + ' 46" aria-hidden="true"><path fill-rule="nonzero" d="' + sp.d + '"/></svg><span></span>'; b.lastChild.textContent = FONTS[k].label;
  });
  const syncC = radio($('sws'), SW, s => s[1] === S.cor, s => { S.cor = s[1]; update(); }, (b, s) => { b.className = 'sw'; const c = PEC_PAL[s[1]]; b.style.background = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; b.setAttribute('aria-label', s[0]); b.title = s[0]; });
  const syncD = radio($('dens'), DENS, d => d[1] === S.dens, d => { S.dens = d[1]; S.espac = +(PERFIS[S.perfil].espacamento * d[1]).toFixed(2); update(); }, (b, d) => { b.className = 'opt'; b.textContent = d[0]; });
  const syncT = radio($('tipo'), [['Cetim', 'cetim'], ['Preenchimento', 'preenchimento']], t => t[1] === S.tipo, t => { S.tipo = t[1]; update(); }, (b, t) => { b.className = 'opt'; b.textContent = t[0]; });
  const chips = $('chips');
  CHIPS.forEach(mm => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.textContent = fmt(mm / 10, mm % 10 ? 1 : 0) + ' cm'; b.dataset.mm = mm; b.addEventListener('click', () => { S.alturaMm = mm; $('size').value = mm; update(); }); chips.appendChild(b); });
  Object.keys(PERFIS).forEach(k => { const o = document.createElement('option'); o.value = k; o.textContent = PERFIS[k].nome; $('perfil').appendChild(o); });
  HOOPS.forEach((h, i) => { const o = document.createElement('option'); o.value = i; o.textContent = h[0] + ' × ' + h[1] + ' mm'; $('hoopsel').appendChild(o); });

  function campos() {
    $('perfil').value = S.perfil; $('hoopsel').value = S.hoop; $('txt').value = S.texto; $('size').value = S.alturaMm; $('larg').value = S.larguraPct; $('trk').value = S.trackAj;
    $('aEsp').value = S.espac; $('aComp').value = S.comp; $('aUnd').checked = !!S.underlay;
    $('vPts').checked = S.vis.pontos; $('vUnd').checked = S.vis.underlay; $('vOrd').checked = S.vis.ordem;
  }
  let timer = null;
  function update() { syncF(); syncC(); syncD(); syncT(); clearTimeout(timer); timer = setTimeout(compute, 90); meta(); }
  function meta() {
    $('sizev').textContent = S.alturaMm + ' mm (' + fmt(S.alturaMm / 10, 1) + ' cm)'; $('largv').textContent = S.larguraPct + '%'; $('trkv').textContent = (S.trackAj > 0 ? '+' : '') + fmt(S.trackAj, 1) + ' mm';
    Array.from(chips.children).forEach(b => b.setAttribute('aria-pressed', +b.dataset.mm === S.alturaMm ? 'true' : 'false'));
    $('pnota').textContent = PERFIS[S.perfil].notas;
  }
  function letrasUI() {
    const h = $('letras'); h.innerHTML = '';
    const mk = (t, gi) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.textContent = t; b.setAttribute('aria-pressed', S.sel === gi ? 'true' : 'false'); b.addEventListener('click', () => { S.sel = gi; letrasUI(); draw(); }); h.appendChild(b); };
    if (!R || !R.res.letras.length) return; mk('Todas', -1); R.res.letras.forEach(l => mk(l.ch, l.gi));
  }
  function compute() {
    S.texto = $('txt').value;
    R = Oficina.gerar(estado());
    const st = R.st, r = R.res, has = st.stitches > 0;
    if (!R.res.letras.some(l => l.gi === S.sel)) S.sel = -1;
    $('hint').hidden = has;
    $('rPts').textContent = has ? fmt(st.stitches) : '–';
    $('rCam').textContent = has ? 'underlay ' + fmt(R.camadas.underlay) + ' · cetim ' + fmt(R.camadas.cetim) + ' · preench. ' + fmt(R.camadas.preenchimento) : '';
    $('rTop').innerHTML = has ? fmt(st.topM, st.topM < 10 ? 1 : 0) + ' <small>m</small>' : '–';
    $('rBob').innerHTML = has ? fmt(st.bobbinM, st.bobbinM < 10 ? 1 : 0) + ' <small>m</small>' : '–';
    $('rTime').innerHTML = has ? '≈ ' + fmt(Math.max(1, Math.round(st.minutes))) + ' <small>min</small>' : '–';
    $('rTrim').textContent = has ? fmt(st.trims) : '–';
    $('rSize').innerHTML = has ? fmt(r.w, 0) + '×' + fmt(r.h, 0) + ' <small>mm</small>' : '–';
    $('dim').textContent = has ? fmt(r.w / 10, 1) + ' × ' + fmt(r.h / 10, 1) + ' cm' : '–';
    const wh = $('warns'); wh.innerHTML = '';
    R.avisos.forEach(w => { const d = document.createElement('div'); d.className = 'warn ' + w.n; d.textContent = w.t; wh.appendChild(d); });
    letrasUI(); draw();
  }
  function draw() {
    const cv = $('cv'), W = cv.clientWidth || 360, dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(W * dpr);
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = PEC_PAL[S.cor], dark = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) < 70, rgb = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    ctx.fillStyle = dark ? '#F4F0E6' : '#090909'; ctx.fillRect(0, 0, W, W);
    if (!R || !R.res.ops.length) return;
    let bx0, bx1, by0, by1;
    const L = R.res.letras.find(l => l.gi === S.sel);
    if (L) { bx0 = L.x0; bx1 = L.x1; by0 = L.y0; by1 = L.y1; } else { bx0 = -R.res.w / 2; bx1 = R.res.w / 2; by0 = -R.res.h / 2; by1 = R.res.h / 2; }
    const sc = Math.min((W - 56) / Math.max(bx1 - bx0, 1), (W - 56) / Math.max(by1 - by0, 1));
    ctx.translate(W / 2 - (bx0 + bx1) / 2 * sc, W / 2 - (by0 + by1) / 2 * sc); ctx.scale(sc, sc);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(0.4, 0.9 / sc);
    const ops = R.res.ops, N = ops.length, tot = Math.max(1, N - 1);
    let px = null, py = null, pen = false;
    const ver = o => (S.sel < 0 || o[4] === S.sel) && (S.vis.underlay || o[3] !== 'underlay');
    for (let i = 0; i < N; i++) {
      const o = ops[i];
      if (o[0] === 0) {
        if (pen && ver(o)) {
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(o[1], o[2]);
          ctx.strokeStyle = S.vis.ordem ? 'hsl(' + Math.round(i / tot * 270) + ',85%,50%)' : o[3] === 'underlay' ? 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',.4)' : rgb;
          ctx.stroke();
        }
        px = o[1]; py = o[2]; pen = true;
      } else if (o[0] === 1) { px = o[1]; py = o[2]; pen = true; } else pen = false;
    }
    if (S.vis.pontos) {
      ctx.fillStyle = dark ? '#090909' : '#F4F0E6'; const rr = Math.max(0.25, 1.6 / sc);
      ops.forEach(o => { if (o[0] === 0 && ver(o)) { ctx.beginPath(); ctx.arc(o[1], o[2], rr, 0, 6.3); ctx.fill(); } });
      ctx.fillStyle = '#2bb673'; ops.forEach(o => { if (o[0] === 1 && ver(o)) ctx.fillRect(o[1] - rr * 1.5, o[2] - rr * 1.5, rr * 3, rr * 3); });
    }
    if (S.vis.ordem && S.sel < 0) {
      ctx.fillStyle = '#FF4FA3'; ctx.font = 'bold ' + Math.max(2, 12 / sc) + 'px sans-serif'; ctx.textAlign = 'center';
      R.res.letras.forEach((l, i) => ctx.fillText(String(i + 1), (l.x0 + l.x1) / 2, l.y0 - 2 / sc));
    }
  }

  const status = t => { $('status').textContent = t; };
  document.querySelectorAll('.dl button[data-f]').forEach(b => b.addEventListener('click', () => {
    if (!Exportador.pontoDisponivel()) { status('Exportação ' + b.dataset.f.toUpperCase() + ' real ainda não disponível: depende do ZigZag, que ainda não está conectado. Nada foi simulado.'); return; }
  }));
  $('bSvg').addEventListener('click', () => {
    const e = estado(), svg = Exportador.svgZigZag(e, S.cor);
    if (!svg) { status('Digite um nome antes de exportar.'); return; }
    const n = Exportador.nomeArquivo(S.texto, S.alturaMm) + '.svg'; Exportador.baixar(n, svg, 'image/svg+xml'); status('Gerado ' + n + ' (ainda não testado no ZigZag).');
  });
  const lista = () => { const s = $('plist'); s.innerHTML = ''; Object.keys(Projetos.todos()).forEach(n => { const o = document.createElement('option'); o.textContent = n; s.appendChild(o); }); };
  const carregar = st => { Object.assign(S, st); if (!PERFIS[S.perfil]) S.perfil = 'toalha'; campos(); update(); };
  $('pSalvar').addEventListener('click', () => { const n = $('pnome').value.trim() || S.texto || 'projeto'; status(Projetos.salvar(n, JSON.parse(JSON.stringify(S))) ? 'Projeto "' + n + '" salvo neste navegador.' : 'Não consegui salvar neste navegador. Use "Baixar projeto".'); lista(); });
  $('pAbrir').addEventListener('click', () => { const n = $('plist').value, t = Projetos.todos()[n]; if (t) { carregar(t); status('Aberto: ' + n); } });
  $('pExcluir').addEventListener('click', () => { const n = $('plist').value; if (n) { Projetos.excluir(n); lista(); } });
  $('pBaixar').addEventListener('click', () => { Exportador.baixar(Exportador.nomeArquivo(S.texto, S.alturaMm) + '.oficina.json', JSON.stringify(S, null, 1), 'application/json'); });
  $('pImp').addEventListener('change', function () { const f = this.files[0]; if (!f) return; f.text().then(t => { try { carregar(JSON.parse(t)); status('Projeto importado.'); } catch (_) { status('Arquivo de projeto inválido.'); } }); this.value = ''; });

  $('txt').addEventListener('input', () => { S.texto = $('txt').value; update(); });
  $('txt').addEventListener('focus', function () { const t = this; if (t.value === 'Seu nome') setTimeout(() => t.select(), 0); });
  $('size').addEventListener('input', function () { S.alturaMm = +this.value; update(); });
  $('larg').addEventListener('input', function () { S.larguraPct = +this.value; update(); });
  $('trk').addEventListener('input', function () { S.trackAj = +this.value; update(); });
  $('perfil').addEventListener('change', function () { S.perfil = this.value; aplicarPerfil(); campos(); update(); });
  $('hoopsel').addEventListener('change', function () { S.hoop = +this.value; update(); });
  $('aEsp').addEventListener('input', function () { if (+this.value > 0.1) { S.espac = +this.value; S.dens = null; update(); } });
  $('aComp').addEventListener('input', function () { S.comp = +this.value; update(); });
  $('aUnd').addEventListener('change', function () { S.underlay = this.checked; update(); });
  [['vPts', 'pontos'], ['vUnd', 'underlay'], ['vOrd', 'ordem']].forEach(([id, k]) => $(id).addEventListener('change', function () { S.vis[k] = this.checked; draw(); }));
  window.addEventListener('resize', draw);
  lista(); campos(); update();
})();
