/* Validador Oficina: confere o resultado do motor. Quando o ZigZag for conectado, somar aqui as verificações dele (checks.rs). */
const Validador = {
  LIM: { pontoCurto: 0.25, pontoLongo: 7, pontoMaquina: 12.1, saltoLongo: 30, margemBastidor: 5 },
  verificar(c) {
    const out = [], L = this.LIM, r = c.res, e = c.e;
    const add = (n, t) => out.push({ n, t });
    if (!r.ops.length) return out;
    if (!c.motor.real) add('info', 'Prévia feita pelo motor provisório: os pontos ainda não vêm do ZigZag.');
    if (e.alturaMm < c.perfil.alturaMinMm) add('aviso', 'Altura de ' + e.alturaMm + ' mm é pequena para o perfil "' + c.perfil.nome + '" (mínimo sugerido: ' + c.perfil.alturaMinMm + ' mm).');
    if (c.ignorados.length) add('aviso', 'Caracteres sem desenho nesta fonte (ignorados): ' + c.ignorados.join(' '));
    const [hw, hh] = e.hoop, m = L.margemBastidor * 2;
    if (r.w + m > hw || r.h + m > hh) add('erro', 'O nome (' + r.w.toFixed(0) + '×' + r.h.toFixed(0) + ' mm) não cabe no bastidor ' + hw + '×' + hh + ' mm com ' + L.margemBastidor + ' mm de folga.');
    let curtos = 0, longos = 0, maquina = 0, maiorSalto = 0, px = null, py = null, down = false, n = 0;
    for (const [op, x, y] of r.ops) {
      if (op === 0) { if (down && px != null) { const d = Math.hypot(x - px, y - py); n++; if (d < L.pontoCurto) curtos++; if (d > L.pontoLongo) longos++; if (d > L.pontoMaquina) maquina++; } px = x; py = y; down = true; }
      else if (op === 1) { if (px != null) maiorSalto = Math.max(maiorSalto, Math.hypot(x - px, y - py)); px = x; py = y; down = true; }
      else down = false;
    }
    if (maquina) add('erro', maquina + ' ponto(s) acima de ' + L.pontoMaquina + ' mm, o limite usual das máquinas.');
    if (longos) add('aviso', longos + ' ponto(s) com mais de ' + L.pontoLongo + ' mm: em toalha podem ficar frouxos. Reduza a altura ou a largura da letra.');
    if (n && curtos / n > 0.05) add('aviso', 'Muitos pontos muito curtos (' + curtos + ' de ' + n + '): o fio pode acumular. Aumente o espaçamento.');
    if (maiorSalto > L.saltoLongo) add('aviso', 'Há um salto de ' + maiorSalto.toFixed(0) + ' mm entre partes do nome.');
    const ls = r.letras;
    for (let i = 0; i + 1 < ls.length; i++) {
      if (ls[i + 1].x0 < ls[i].x1 - 0.1) {
        if (c.font.script) { add('info', 'Fonte cursiva: letras conectadas se sobrepõem, é esperado.'); break; }
        add('aviso', 'As letras "' + ls[i].ch + '" e "' + ls[i + 1].ch + '" se sobrepõem. Aumente o espaçamento entre letras.'); break;
      }
    }
    return out;
  }
};
