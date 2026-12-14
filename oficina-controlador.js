/* Controlador Oficina: interpreta texto, fonte, dimensões e perfil de tecido; envia ao motor. */
const PERFIS = {
  toalha: {
    nome: 'Toalha (tecido felpudo)', espacamento: 0.35, compensacao: 0.3, underlay: true, comprimentoMax: 5.5, alturaMinMm: 8,
    inicial: true, // valores iniciais: calibrar com amostra na toalha real
    notas: 'Valores iniciais, a calibrar em amostra. Em toalha, use filme solúvel por cima para os pontos não afundarem.'
  },
  padrao: { nome: 'Padrão (sem perfil)', espacamento: 0.4, compensacao: 0.2, underlay: false, comprimentoMax: 5.5, alturaMinMm: 6, notas: '' }
};
const Oficina = {
  motor: Motores.provisorio,
  ignorados(font, texto) {
    const r = [];
    texto.normalize('NFC').split('').forEach(ch => { if (ch !== ' ' && !(font.g[ch] || font.g[ch.toUpperCase()] || font.g[ch.toLowerCase()])) r.push(ch); });
    return r;
  },
  gerar(e) {
    const font = FONTS[e.fonte], perfil = PERFIS[e.perfil];
    const track = this.motor.trackPadrao(font, e.alturaMm) + e.trackAj;
    const res = this.motor.gerar({ fonte: e.fonte, texto: e.texto, alturaMm: e.alturaMm, larguraPct: e.larguraPct, trackMm: track, tipo: e.tipo, espacamento: e.espac, compensacao: e.comp, underlay: e.underlay, comprimentoMax: perfil.comprimentoMax });
    const st = this.motor.estatisticas(res.ops);
    const camadas = { underlay: 0, cetim: 0, preenchimento: 0 };
    res.ops.forEach(o => { if (o[0] === 0 && camadas[o[3]] != null) camadas[o[3]]++; });
    const ignorados = this.ignorados(font, e.texto);
    const avisos = Validador.verificar({ res, font, e, perfil, ignorados, motor: this.motor });
    return { res, st, camadas, avisos, track };
  }
};
