# Oficina de Bordado — Android 0.2 (integração do motor preparada)

## O que esta versão prepara
- Interface móvel dedicada a nomes para toalhas de lavabo.
- Aplicação offline com Vite + Capacitor.
- Integração direta com `zigzag-embroidery/editor` (WebAssembly) pelo pacote oficial.
- Fluxo de composição SVG → planejamento de pontos → exportação PES.
- Salvamento local dos parâmetros e compartilhamento do arquivo no Android.

## Limitações que ainda precisam de teste
Este pacote é uma integração de código preparada, **não um APK compilado e validado**. O ambiente de criação não tem acesso à internet, Node/Rust/Android SDK para baixar dependências e compilar o aplicativo.
O motor WebAssembly do ZigZag tem API pública documentada para `Studio`, `add_svg`, `plan()` e `export("pes")`. A configuração de texto/fonte e o preset `towel` precisam ser testados com a versão instalada do pacote e ajustados caso a API retorne incompatibilidades. Não usar para produção sem validar o PES na máquina Brother e testar a costura em tecido equivalente.

## Gerar APK em um computador
Requisitos: Node.js LTS, Android Studio e Android SDK.

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

No Android Studio: Build → Build Bundle(s) / APK(s) → Build APK(s).

## Offline
O WebAssembly é carregado do pacote instalado e empacotado dentro do `dist`; não requer servidor externo em execução. O código não faz requisições a um serviço de bordado. As fontes nesta versão usam famílias do sistema; para resultados consistentes entre aparelhos, precisamos incorporar fontes locais com licença adequada e confirmar que o renderizador WASM as utiliza ao converter texto SVG.

## Sobre o motor
O diretório `wasm/` do ZigZag documenta um editor WebAssembly separado, com `Studio`, `add_svg`, `plan()` e `export("pes")`. O motor de arquivos é Apache-2.0. Manter os avisos de licença e créditos do projeto ao distribuir.
Projeto original: https://github.com/simpsoka/zigzag
Documentação do módulo WebAssembly: https://github.com/simpsoka/zigzag/tree/main/wasm

## Segurança de produção
- Confirmar dimensões reais e área útil do bastidor da Brother.
- Confirmar suporte do motor ao preset de toalha e nome de perfil da máquina.
- Gerar amostras com diferentes fontes, acentos e comprimentos.
- Abrir PES exportado em um leitor independente e testar na máquina.
- Ajustar compensação, densidade, underlay e travas conforme tecido e linha.
