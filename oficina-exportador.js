/* Exportador. PES/DST/EXP reais dependem do ZigZag (ainda não conectado): nada é simulado aqui.
   Disponível hoje: SVG preparado para o ZigZag (nomes de camada com os parâmetros) e projeto .json. */
const Exportador = {
  pontoDisponivel() { return !!(Oficina.motor.real && Oficina.motor.exportar); },
  nomeArquivo(texto, h) { const s = (texto || 'bordado').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); return (s || 'bordado') + '-' + h + 'mm'; },
  // Tokens documentados no README do ZigZag: satin/fill, s=, pc=, ul=, u=0
  tokens(e) {
    const t = [e.tipo === 'preenchimento' ? 'fill' : 'satin', 's=' + e.espac, 'pc=' + e.comp];
    if (e.tipo !== 'preenchimento') t.push(e.underlay ? 'ul=center+contour+zigzag' : 'ul=none');
    return t.join(' ');
  },
  svgZigZag(e, cor) {
    const font = FONTS[e.fonte], track = Oficina.motor.trackPadrao(font, e.alturaMm) + e.trackAj;
    const gl = layoutText(font, e.texto, e.alturaMm, track, e.larguraPct / 100);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    gl.forEach(ps => ps.forEach(p => p.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); })));
    if (x0 > x1) return null;
    const M = 5, W = (x1 - x0 + 2 * M).toFixed(2), H = (y1 - y0 + 2 * M).toFixed(2), tk = this.tokens(e), c = PEC_PAL[cor];
    const fill = '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
    const gs = gl.map((ps, i) => {
      const d = ps.map(p => p.map(([x, y], j) => (j ? 'L' : 'M') + (x - x0 + M).toFixed(2) + ' ' + (y - y0 + M).toFixed(2)).join('') + 'Z').join('');
      return '  <g id="letra-' + (i + 1) + ' ' + tk + '"><path fill="' + fill + '" fill-rule="nonzero" d="' + d + '"/></g>';
    });
    return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="' + W + 'mm" height="' + H + 'mm" viewBox="0 0 ' + W + ' ' + H + '">\n' + gs.join('\n') + '\n</svg>\n';
  },
  baixar(nome, conteudo, mime) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: mime })); a.download = nome;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
};
/* Projetos: guardados no navegador (localStorage) e em arquivo .json para levar na pendrive. */
const Projetos = {
  K: 'oficina-bordado.projetos',
  todos() { try { return JSON.parse(localStorage.getItem(this.K) || '{}'); } catch (_) { return {}; } },
  salvar(nome, est) { const t = this.todos(); t[nome] = est; try { localStorage.setItem(this.K, JSON.stringify(t)); return true; } catch (_) { return false; } },
  excluir(nome) { const t = this.todos(); delete t[nome]; try { localStorage.setItem(this.K, JSON.stringify(t)); } catch (_) {} }
};
