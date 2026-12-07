#!/usr/bin/env python3
# Gerador de páginas da loja Feito da Marca.
# Uso:  python3 gerar.py [produtos.csv]
# Lê a planilha (CSV) e cria uma página por produto em loja/, mais loja/index.html e sitemap.xml.
import csv, html, json, re, sys, unicodedata, datetime, pathlib

BASE = "https://feitodamarca.com.br"
ZAP = "5541991460560"
HOJE = datetime.date.today().isoformat()
RAIZ = pathlib.Path(__file__).parent
CSV_ARQ = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "produtos.csv"
LOJA = RAIZ / "loja"

def conserta(t):
    t = (t or "").strip()
    t = re.sub(r"^(\ufeff|\u00ef\u00bb\u00bf)+", "", t)
    if re.search(r"[ÃÂâ]", t):  # texto com acento quebrado
        try: t = t.encode("latin-1").decode("utf-8")
        except Exception: pass
    return t

def norm(t):
    t = unicodedata.normalize("NFD", conserta(t)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", t.lower()).strip("_")

def slug(t):
    return norm(t).replace("_", "-") or "produto"

COLS = {
 "nome": ["nome","produto","titulo"], "cat": ["categoria","tipo"], "preco": ["preco","valor"],
 "promo": ["preco_promocional","promocao","preco_promo"], "capa": ["capa","imagem","foto","link_capa"],
 "extras": ["imagens_extras","imagens","galeria"], "desc": ["descricao","texto"],
 "formatos": ["formatos","formato"], "programas": ["programas","software"], "inclui": ["inclui","incluso"],
 "licenca": ["licenca","license"], "kiwify": ["link_kiwify","kiwify","link_compra"],
 "drive": ["link_drive","drive","link_download","download"], "ativo": ["ativo","publicar","status"],
}
NAO = {"n","nao","0","false","falso","inativo","oculto","rascunho","off",""}

def reais(txt):
    t = re.sub(r"[^\d,.\-]", "", conserta(txt))
    if not t: return None
    if "," in t: t = t.replace(".", "").replace(",", ".")
    try: return float(t)
    except ValueError: return None

def brl(v): return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

def link_ok(u): return bool(re.match(r"https?://", u or ""))

def img_url(u):
    u = (u or "").strip()
    if not link_ok(u): return ""
    m = re.search(r"drive\.google\.com/.*?(?:[?&]id=|/d/)([\w-]{10,})", u)
    return f"https://lh3.googleusercontent.com/d/{m.group(1)}" if m else u

def lista(t): return [x.strip() for x in re.split(r"[|;\n]+", conserta(t)) if x.strip()]
def e(t): return html.escape(t or "", quote=True)

def ler():
    with open(CSV_ARQ, encoding="utf-8-sig", newline="") as f:
        linhas = list(csv.reader(f))
    cab = [norm(h) for h in linhas[0]]
    idx = {}
    for k, nomes in COLS.items():
        for i, h in enumerate(cab):
            if h in nomes: idx[k] = i; break
        if k == "nome" and k not in idx:
            sys.exit("ERRO: a célula A1 precisa ser 'nome'.")
    prods, avisos, usados = [], [], set()
    for n, l in enumerate(linhas[1:], start=2):
        if not any(c.strip() for c in l): continue
        g = lambda k: conserta(l[idx[k]]) if k in idx and idx[k] < len(l) else ""
        nome = g("nome")
        if not nome: continue
        if norm(g("ativo")) in NAO: continue
        if nome.upper().startswith("EXEMPLO") or "(cole" in " ".join(l).lower() and not g("drive").startswith("http") and not g("kiwify").startswith("http"):
            avisos.append(f"linha {n} ({nome}): parece exemplo, foi ignorada."); continue
        s = slug(nome); base = s; i = 2
        while s in usados: s = f"{base}-{i}"; i += 1
        usados.add(s)
        preco = reais(g("preco")) or 0.0
        promo = reais(g("promo"))
        if promo is not None and not (0 < promo < preco): promo = None
        p = dict(slug=s, nome=nome, cat=g("cat") or "Arquivos", preco=preco, promo=promo,
                 capa=img_url(g("capa")), extras=[img_url(u) for u in re.split(r"[|;\s]+", g("extras")) if img_url(u)],
                 desc=g("desc"), formatos=lista(g("formatos")), programas=lista(g("programas")),
                 inclui=lista(g("inclui")), licenca=g("licenca"),
                 kiwify=g("kiwify") if link_ok(g("kiwify")) else "", drive=g("drive") if link_ok(g("drive")) else "")
        final = promo if promo else preco
        if final > 0 and not p["kiwify"]: avisos.append(f"linha {n} ({nome}): produto pago sem link da Kiwify; o botão vai chamar no WhatsApp.")
        if final == 0 and not p["drive"]: avisos.append(f"linha {n} ({nome}): produto grátis sem link do Drive; o botão vai chamar no WhatsApp.")
        if not p["capa"]: avisos.append(f"linha {n} ({nome}): sem imagem de capa.")
        if not p["desc"] or len(p["desc"]) < 60: avisos.append(f"linha {n} ({nome}): descrição curta; escreva 2 a 4 frases.")
        prods.append(p)
    return prods, avisos

CSS = """
:root{--ink:#090909;--paper:#f4f0e6;--lime:#c9ff2e;--pink:#ff4fa3;--display:"Onest",Arial,sans-serif;--sec:"Inter",Arial,Helvetica,sans-serif}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--sec);font-weight:600;line-height:1.55;overflow-x:hidden}
a{color:inherit}img{display:block;max-width:100%;height:auto}
:focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.wrap{width:min(1180px,92vw);margin:auto}
header.top{border-bottom:2px solid var(--ink)}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0;flex-wrap:wrap}
.marca{font:800 1.15rem var(--display);text-transform:uppercase;text-decoration:none;letter-spacing:.01em}
nav a{margin-left:20px;text-decoration:none;font-weight:700}nav a:hover{text-decoration:underline;text-underline-offset:4px}
.crumb{padding:18px 0 0;font-size:.9rem}.crumb a{text-decoration:underline;text-underline-offset:3px}
.prod{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);gap:clamp(24px,5vw,64px);padding:24px 0 56px;align-items:start}
.fotos .capa{border:2px solid var(--ink);background:#fff;aspect-ratio:1/1;object-fit:contain;width:100%}
.fotos .semcapa{border:2px solid var(--ink);background:var(--lime);aspect-ratio:1/1;display:grid;place-items:center;padding:24px;text-align:center;font:800 clamp(1.6rem,4vw,2.6rem) var(--display);text-transform:uppercase}
.mini{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px}
.mini img{border:2px solid var(--ink);background:#fff;aspect-ratio:1/1;object-fit:contain;cursor:pointer}
h1{font:800 clamp(2rem,5.2vw,3.6rem) var(--display);line-height:1;text-transform:uppercase;margin:0 0 14px;overflow-wrap:break-word}
.cat{margin:0 0 10px;font-size:.95rem}
.preco{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin:6px 0 20px}
.preco b{font:800 2.2rem var(--display)}.preco s{opacity:.55}
.grat{background:var(--lime);padding:2px 12px;border:2px solid var(--ink)}
.btn{display:inline-block;background:var(--lime);border:2px solid var(--ink);padding:15px 26px;font:800 1.05rem var(--display);text-transform:uppercase;text-decoration:none;box-shadow:5px 5px 0 var(--ink);transition:transform .12s,box-shadow .12s}
.btn:hover{transform:translate(2px,2px);box-shadow:3px 3px 0 var(--ink)}
.desc{max-width:62ch;font-weight:500;font-size:1.05rem}
dl{margin:26px 0;border-top:2px solid var(--ink)}
dl div{display:grid;grid-template-columns:130px 1fr;gap:12px;padding:12px 0;border-bottom:1px solid rgba(9,9,9,.25)}
dt{font-weight:800}dd{margin:0;font-weight:500}
ul.inc{margin:0;padding-left:18px}
.sob{margin-top:34px;padding:20px;border:2px solid var(--ink);background:#fff}
.sob p{margin:0 0 10px;font-weight:600}.sob a{font-weight:800;color:var(--ink);background:var(--pink);padding:2px 8px;text-decoration:none}
.grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:22px;padding:28px 0 60px}
.item{text-decoration:none;display:block}
.item img,.item .ph{border:2px solid var(--ink);background:#fff;aspect-ratio:1/1;object-fit:contain;width:100%}
.item .ph{background:var(--lime);display:grid;place-items:center;padding:14px;text-align:center;font:800 1.2rem var(--display);text-transform:uppercase}
.item h2{font:800 1.05rem var(--display);text-transform:uppercase;margin:10px 0 2px}
.item:hover h2{text-decoration:underline;text-underline-offset:4px}
.page-h{padding:34px 0 0}.page-h p{max-width:60ch;font-weight:500;font-size:1.05rem}
footer{border-top:2px solid var(--ink);padding:22px 0 36px;font-size:.95rem}
footer .wrap{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
@media(max-width:760px){.prod{grid-template-columns:1fr}dl div{grid-template-columns:1fr;gap:2px}nav a{margin:0 16px 0 0}}
@media(prefers-reduced-motion:reduce){.btn{transition:none}html{scroll-behavior:auto}}
"""

def cab(titulo, desc, url, imagem="", extra_head=""):
    og = f'<meta property="og:image" content="{e(imagem)}"/><meta name="twitter:card" content="summary_large_image"/><meta name="twitter:image" content="{e(imagem)}"/>' if imagem else '<meta name="twitter:card" content="summary"/>'
    return f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>{e(titulo)}</title><meta name="description" content="{e(desc)}"/>
<link rel="canonical" href="{e(url)}"/><link rel="icon" type="image/png" href="/favicon.png"/>
<meta property="og:type" content="website"/><meta property="og:site_name" content="Feito da Marca"/><meta property="og:locale" content="pt_BR"/>
<meta property="og:title" content="{e(titulo)}"/><meta property="og:description" content="{e(desc)}"/><meta property="og:url" content="{e(url)}"/>
{og}<meta name="twitter:title" content="{e(titulo)}"/><meta name="twitter:description" content="{e(desc)}"/>
<link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link href="https://fonts.googleapis.com/css2?family=Onest:wght@600;800&family=Inter:wght@500;600;700;800&display=swap" rel="stylesheet"/>
<style>{CSS}</style>{extra_head}</head><body>
<header class="top"><div class="wrap"><a class="marca" href="/">Feito da Marca</a>
<nav aria-label="Principal"><a href="/">Loja</a><a href="/#/servicos">Serviços digitais</a><a href="/projeto.html">Projeto</a><a href="/conta-a-ideia.html">Conta a ideia</a><a href="/sobre.html">Sobre mim</a></nav></div></header>
"""

RODAPE = """<footer><div class="wrap"><span>Feito da Marca — ideias que viram material</span><span>Matinhos, Paraná</span></div></footer></body></html>"""

def zap(msg): return f"https://wa.me/{ZAP}?text=" + re.sub(r"[^\w.\-~]", lambda m: "".join(f"%{b:02X}" for b in m.group(0).encode()), msg)

def meta_desc(p):
    d = p["desc"].strip()
    if len(d) < 70:
        f = " em " + ", ".join(p["formatos"]) if p["formatos"] else ""
        d = f"{d.rstrip('.')}. Arquivo digital{f}, por Feito da Marca, Matinhos – PR.".strip()
    return d if len(d) <= 158 else d[:155].rsplit(" ", 1)[0] + "…"

def pagina(p):
    url = f"{BASE}/loja/{p['slug']}.html"
    final = p["promo"] or p["preco"]
    desc = meta_desc(p)
    titulo = f"{p['nome']} | Feito da Marca"
    ld = {"@context": "https://schema.org", "@type": "Product", "name": p["nome"], "description": desc,
          "category": p["cat"], "url": url, "brand": {"@type": "Brand", "name": "Feito da Marca"},
          "offers": {"@type": "Offer", "price": f"{final:.2f}", "priceCurrency": "BRL",
                     "availability": "https://schema.org/InStock", "url": url}}
    if p["capa"]: ld["image"] = [p["capa"]] + p["extras"]
    ldtxt = json.dumps(ld, ensure_ascii=False).replace("<", "\\u003c")
    h = cab(titulo, desc, url, p["capa"], f'<script type="application/ld+json">{ldtxt}</script>')
    h += f'<main class="wrap"><p class="crumb"><a href="/loja/">← Voltar para a loja</a></p><article class="prod"><div class="fotos">'
    h += (f'<img class="capa" id="capa" src="{e(p["capa"])}" alt="{e(p["nome"])}" fetchpriority="high"/>' if p["capa"]
          else f'<div class="semcapa">{e(p["nome"])}</div>')
    if p["extras"]:
        h += '<div class="mini">' + "".join(f'<img src="{e(u)}" alt="{e(p["nome"])}, imagem {i}" loading="lazy" onclick="document.getElementById(\'capa\').src=this.src"/>' for i, u in enumerate(p["extras"][:4], 2)) + "</div>"
    h += f'</div><div><p class="cat">{e(p["cat"])}</p><h1>{e(p["nome"])}</h1><div class="preco">'
    if final == 0: h += '<b class="grat">Grátis</b>'
    else:
        h += f'<b>{brl(final)}</b>' + (f'<s>{brl(p["preco"])}</s>' if p["promo"] else "")
    h += "</div>"
    if final > 0 and p["kiwify"]: bt, href, rot = "Comprar agora", p["kiwify"], "Comprar agora"
    elif final == 0 and p["drive"]: bt, href, rot = "Baixar grátis", p["drive"], "Baixar grátis"
    else: bt, href, rot = "Pedir pelo WhatsApp", zap(f"Olá! Quero o arquivo {p['nome']}."), "Pedir pelo WhatsApp"
    h += f'<a class="btn" href="{e(href)}" target="_blank" rel="noopener">{rot}</a>'
    h += f'<p class="desc" style="margin-top:26px">{e(p["desc"])}</p><dl>'
    if p["formatos"]: h += f'<div><dt>Formatos</dt><dd>{e(" | ".join(p["formatos"]))}</dd></div>'
    if p["programas"]: h += f'<div><dt>Programas</dt><dd>{e(", ".join(p["programas"]))}</dd></div>'
    if p["inclui"]: h += '<div><dt>O que inclui</dt><dd><ul class="inc">' + "".join(f"<li>{e(x)}</li>" for x in p["inclui"]) + "</ul></dd></div>"
    if p["licenca"]: h += f'<div><dt>Licença</dt><dd>{e(p["licenca"])}</dd></div>'
    h += '</dl><div class="sob"><p>Quer adaptar essa arte para o seu negócio ou criar a sua do zero?</p>'
    h += f'<a href="{e(zap("Olá! Vi o arquivo " + p["nome"] + " no site e quero um orçamento."))}" target="_blank" rel="noopener">Fale comigo no WhatsApp</a></div></div></article></main>'
    return h + RODAPE

def indice(prods):
    url = f"{BASE}/loja/"
    desc = "Estampas, matrizes de bordado e templates prontos para baixar, por Feito da Marca, designer de marcas em Matinhos, Paraná."
    h = cab("Loja de arquivos digitais | Feito da Marca", desc, url)
    h += '<main class="wrap"><div class="page-h"><h1>Loja de arquivos</h1><p>Arquivos prontos para baixar e usar. Para algo sob medida, é só chamar no WhatsApp.</p></div><div class="grade">'
    for p in prods:
        final = p["promo"] or p["preco"]
        pr = "Grátis" if final == 0 else brl(final)
        im = f'<img src="{e(p["capa"])}" alt="{e(p["nome"])}" loading="lazy"/>' if p["capa"] else f'<div class="ph">{e(p["nome"])}</div>'
        h += f'<a class="item" href="/loja/{p["slug"]}.html">{im}<h2>{e(p["nome"])}</h2><span>{pr}</span></a>'
    if not prods: h += "<p>Em breve, novos arquivos.</p>"
    return h + "</div></main>" + RODAPE

def sitemap(prods):
    urls = [("/", None), ("/sobre.html", None), ("/projeto.html", "2026-12-07"), ("/conta-a-ideia.html", "2026-12-07"), ("/nomes.html", "2026-12-07"), ("/loja/", HOJE)] + [(f"/loja/{p['slug']}.html", HOJE) for p in prods]
    x = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    for u, d in urls:
        x += f"  <url>\n    <loc>{BASE}{u}</loc>\n    <lastmod>{d or '2026-09-13'}</lastmod>\n  </url>\n"
    return x + "</urlset>\n"

def main():
    prods, avisos = ler()
    LOJA.mkdir(exist_ok=True)
    for f in LOJA.glob("*.html"): f.unlink()
    for p in prods: (LOJA / f"{p['slug']}.html").write_text(pagina(p), encoding="utf-8")
    (LOJA / "index.html").write_text(indice(prods), encoding="utf-8")
    (RAIZ / "sitemap.xml").write_text(sitemap(prods), encoding="utf-8")
    print(f"Pronto: {len(prods)} produto(s) em loja/ + loja/index.html + sitemap.xml")
    for a in avisos: print("AVISO:", a)

main()
