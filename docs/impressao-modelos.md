# Impressão: cada modelo de papel (checklist do ap-24c)

Criado em 12/12/2026 (ap-24c). Base: impressão direta do app para PC (ap-24a, PR #1545).

**Como ler:** cada linha é um papel que a Aura imprime. "No PC" diz o que o app da Aura para PC faz com ele:

- **direto (cupom / etiqueta / A4)**: vai para a impressora que este computador escolheu para aquele tipo de papel, sem a janela de impressão. Se o computador ainda não escolheu impressora para o tipo, abre a janela de sempre.
- **revisão + direto**: o documento abre na janela de revisão, como hoje. O botão "Imprimir" manda direto para a impressora A4. Ao lado aparece "Outra impressora ou PDF", que abre a caixa de diálogo de sempre (e salva em PDF).
- **janela**: continua com a janela de impressão. A razão está na coluna "Por quê".

No navegador e no celular **nada muda** em nenhuma linha (testes em `__tests__/impressaoModelos.test.ts` e `__tests__/impressaoDireta.test.ts`).

## Inventário

| # | Papel | Onde nasce | Papel / página | Quem usa | No PC | Por quê |
|---|---|---|---|---|---|---|
| 1 | Cupom da venda (automático e botão) | `lib/cupom` + `/print/receipt` (`impressaoNoQuadro`, `SaleComplete`) | bobina 80/58 mm, `@page 4mm 5mm` | todas | direto (cupom) | ap-24a |
| 2 | Cupom com papel de entrega em A4 | `SaleComplete` (papel `a4`) | A4 | varejo | janela | o 2º papel depende do `afterprint` da janela (ap-24a) |
| 3 | 2ª via do cupom / NFC-e em bobina | `SaleDetailModal` | 80 mm | todas | direto (cupom) | ap-24a |
| 4 | 2ª via da NFC-e em A4 | `SaleDetailModal` → `/nfce/:id/danfe-termica?formato=a4` | A4, `@page A4 portrait; margin 12mm` | todas | **direto (A4)** | ap-24c |
| 5 | NFC-e do caixa (botões da nota) | `NfceActions` → `/danfe-termica` | 80 mm ou A4 | todas | **direto (cupom / A4)** | ap-24c |
| 6 | 2ª via NFC-e na tela de notas | `components/screens/nfe/shared.tsx` (`openDanfeTermica`) | 80 mm ou A4 | todas | **direto (cupom / A4)** | ap-24c |
| 7 | Cupom da troca | `Step5Success` | 80 mm | varejo | direto (cupom) | ap-24a |
| 8 | Comanda da cozinha / NFC-e do Food | `utils/printThermal` | 80 mm, `@page 2mm` | Food | direto (cupom) | ap-24a |
| 9 | Consumo da comanda (salão) | `ComandaModals` → `utils/comanda.htmlDoConsumo` | 80 mm, `@page 80mm auto; margin 4mm` | Food / comanda | **direto (cupom)** | ap-24c |
| 10 | Etiquetas de produto (todos os modelos) | `PrintLabels` → `buildLabelHtml` | página exata do modelo (tabela abaixo), `@page margin:0` | varejo, moda, matcon | **direto (etiqueta)**, lote acima de 50 pede confirmação | ap-24c |
| 11 | Linha de teste do rolo / teste de posição da "Minha medida" | `buildLabelTestHtml`, `buildCustomLabelTestHtml` | página do modelo | varejo | **direto (etiqueta)** | ap-24c (1 a 3 linhas: sem confirmação) |
| 12 | Etiquetas "Minha medida" em folha A4 (Pimaco) | `buildLabelHtml` com `folhaA4` | `@page 210mm 297mm; margin 0` | varejo | **direto (A4)** | folha de etiqueta sai na impressora A4 |
| 13 | Carnê do crediário em A4 | `printCarne(format: "a4")` → `buildCarneA4Html` | A4, `@page margin 14mm` | crediário | **direto (A4)** | ap-24c |
| 14 | Carnê do crediário em bobina (padrão) / 58 mm | `printCarne` → `print.js` / `buildCarne58Html` | `size: auto` feito para a térmica | crediário | **direto (cupom)** | ap-24c: o padrão do carnê é a bobina |
| 15 | Recibo de pagamento do crediário | `printReceipt` → `/print/credit/receipts` | `size: auto`, margem curta em ≤120 mm | crediário | **direto (cupom)** | ap-24c: mesmo papel do carnê em bobina |
| 16 | Ordem de serviço | `printOs` → `buildServiceOrderHtml` | A4, `@page margin 14mm` | assistência | **direto (A4)** | ap-24c |
| 17 | OS de ótica (via cliente / laboratório) | `printOs` → `buildOticaOsHtml` | A4, `@page margin 12mm` | ótica | **direto (A4)** | ap-24c |
| 18 | Garantia | `printWarranty` → `buildWarrantyHtml` | A4, `@page margin 14mm` | assistência, eletrônicos | **direto (A4)** | ap-24c |
| 19 | Comprovante da condicional | `imprimirComprovanteDaCondicional` | 80 mm ou A4 | moda | **direto (cupom / A4)** | ap-24c |
| 20 | Ficha da receita (ótica) | `services/oticaPrint.printReceita` | A4, `@page margin 16mm` | ótica | **direto (A4)** | ap-24c |
| 21 | Fechamento de caixa (fim do caixa e reimpressão) | `openCashClosePdf`, `imprimirFechamento` | A4 (margem do Chromium) | todas | **revisão + direto (A4)** | o botão se chama "Baixar PDF de fechamento": a revisão e o PDF continuam |
| 22 | Orçamento | `openQuotePdf` (`utils/quotePdf`) | A4, `@page margin 15mm` | varejo, matcon | **revisão + direto (A4)** | idem |
| 23 | Holerite | `Payslip` | A4, `@page margin 16mm` | folha | **revisão + direto (A4)** | idem |
| 24 | DRE / relatório gerencial | `utils/dreReport` | A4, `@page 16mm 14mm` | financeiro | janela | abre a caixa de diálogo sozinho no `onload`; é relatório para ler e salvar |
| 25 | DANFE da NF-e (modelo 55) | `nfe55Acoes.abrirDanfe` | PDF do servidor | todas | janela (visualizador de PDF) | PDF não passa pela impressão silenciosa do Chromium de forma confiável |
| 26 | DANFE da devolução / NFS-e / PDFs fiscais | `/print/danfe/devolucao`, `nfseAcoes`, `FiscalPdfButton` | PDF / A4 | todas | janela | idem (PDF ou visualização) |
| 27 | Cupom do Studio (venda e detalhe) | `StageDone`, `StudioSaleDetailModal` → `/print/receipt/:id/preview` | 80 mm **ou** A4, pela configuração da loja no servidor | Studio | janela | o painel não sabe o papel; mandar um A4 para a térmica seria pior |
| 28 | Cartaz do WhatsApp | `utils/cartazWhatsapp` | A4 ou A5 | todas | janela | cartaz é peça de revisão e às vezes vai em A5 |
| 29 | Etiquetas antigas de código/QR (Códigos) | `utils/codeGen`, `BarcodeQRSection` | `size: auto`, grade | legado | janela | página livre (`auto`): sem tamanho para mandar |
| 30 | Ficha de pedido do Studio | `app/studio/(estudio)/pedidos/ficha/[id].tsx` | A5 | Studio | janela | `window.print()` da própria tela |
| 31 | Karatê: certificados (lote), carteirinhas, chaves, súmulas, ranking, ficha de graduação, cartaz QR | `components/karate/**` | A4 retrato/paisagem, certificado 297×210 sem margem | Karatê | janela | papel especial (certificado, PVC), lotes para conferir e botão "Imprimir" na própria página |
| 32 | Crédito livre (cupom), pedido de compra, links | `CreditoLivreCupomModal`, `PedidoCompraSheet` | página da web | — | janela | abre uma URL, não um papel da Aura |

## Etiquetas: a página de cada modelo

O painel tira a página do `@page` que o `buildLabelHtml` já gera (`paginaDoCss`). É o mesmo número que a janela de "Setup conferido" pede para o lojista acertar na mão. A página vai junto do pedido, e o processo principal imprime com `pageSize` em mícrons, **margem nenhuma** e **escala 100%**. Os vãos entre colunas e entre linhas já estão dentro da página (colunas espaçadoras e passo da linha), então a página exata é o que mantém as colunas no lugar.

| Modelo | Página (L × A) | Colunas | Observação |
|---|---|---|---|
| 99x21 (Finesse, LOCKED) | 99 × 21 mm | 3 coladas | página mais larga que alta: o PDF enviado à fila sai 99 de largura, sem girar |
| 105x21 (33x21 com vão) | 105 × 23,5 mm | 3, vão 3 mm | editorial |
| 30x25 | 94 × 27 mm | 3, vão 2 mm | |
| 58mm (bobina, 1 por linha) | 58 × 84 mm | 1 | 3 linhas por página (em pé) |
| 40x25 (impressora de cupom 80 mm) | 72 × 82,5 mm | 2, vão 2 mm | 3 linhas por página (em pé) |
| modo contínuo (30x25, 105x21, 40x25) | largura × (passo × linhas do trabalho) | | uma página só, até 5 m |
| Minha medida (rolo) | da medida | 1 a 3 | |
| Minha medida em folha A4 | 210 × 297 mm | até 5 | vai para a impressora **A4** |

**Lote grande: confirmação.** Acima de **50 etiquetas** o app pergunta antes ("Imprimir 120 etiquetas?"), com três saídas: imprimir, cancelar ou "Ver antes na janela de impressão". Por que 50: a reposição do dia (algumas peças, uma grade) fica abaixo e sai com um clique. A quantidade sugerida vem do **estoque** de cada variante, então um lote grande por engano é fácil de montar. E, sem a janela de impressão, nada mais pararia o papel. A revisão visual continua no botão "Ver tamanho real", na própria tela.

## Verificação sem impressora (12/12/2026)

`cd desktop && xvfb-run -a npx electron scripts/fumaca-modelos.js`, com `AURA_JSBARCODE` (o JsBarcode do npm, porque a máquina não alcança o CDN) e `AURA_BACKEND=../../aura-backend` (geradores do servidor). O teste usa o **mesmo caminho** da impressão direta (janela invisível, sessão própria, `window.print` desligado, espera de fontes e imagens) com o HTML dos **geradores de verdade**. Para cada modelo ele confere:

- **página e número de páginas**, pela MediaBox do `printToPDF` com as mesmas medidas;
- **bordas**: rasteriza a 1ª página a 300 dpi e mede a distância do que foi impresso até cada borda;
- **escala**: a largura do código de barras no papel tem de ser igual à da tela, com o CSS de impressão (sem "ajustar à página").

Também roda pelo caminho do IPC (`api.imprimir`, `webContents.print` silencioso), com `AURA_IMPRESSORA_ETIQUETA` e `AURA_IMPRESSORA_A4` apontando para duas filas CUPS "raw" num socket que grava o trabalho. O PDF que o Chromium mandou para a fila tem a mesma página.

| Modelo | Página no PDF | Pág. | Bordas (esq/dir/topo) mm | Barras tela → papel | Fila CUPS (print silencioso) | Resultado |
|---|---|---|---|---|---|---|
| etiqueta 99x21 (6) | 99,1 × 21,2 | 2 | 1,3 / 1,9 / 0,8 | 25,14 → 25,06 | 99,1 × 21,2, 2 pág. | ok |
| etiqueta 105x21 (6) | 105,2 × 23,6 | 2 | 1,3 / 1,4 / 0,8 | 25,14 → 25,06 | 105,2 × 23,6 | ok |
| etiqueta 30x25 (6) | 94,2 × 27,2 | 2 | 1,2 / 1,6 / 0,8 | 23,53 → 23,54 | 93,8 × 27,2 | ok |
| etiqueta 58mm (6) | 58,3 × 84,3 | 2 | 0 / 0,3 / 1,1 | 35,61 → 35,64 | 57,8 × 84,0 | ok (o 0 é a linha pontilhada de corte, de propósito) |
| etiqueta 40x25 (12) | 72,3 × 82,6 | 2 | 2,4 / 1,9 / 1,6 | 25,14 → 25,06 | 72,0 × 82,5 | ok |
| etiqueta 99x21 QR | 99,1 × 21,2 | 1 | 1,6 / 1,8 / 2,1 | — | 99,1 × 21,2 | ok |
| 30x25 contínua (9) | 94,2 × 81,1 | 1 | 1,2 / 1,6 / 0,8 | 23,53 → 23,54 | 93,8 × 81,1 | ok |
| 40x25 com preço no cartão | 72,3 × 82,6 | 1 | 2,4 / 1,9 / 1,6 | 25,14 → 25,15 | 72,0 × 82,5 | ok |
| Minha medida 50x30 | 50,1 × 32,1 | 2 | 1,9 / 2,2 / 1,8 | 25,14 → 25,06 | 50,1 × 32,1 | ok |
| Minha medida folha A4 (65) | A4 | 1 | 5,8 / 6,0 / 11,8 | 25,14 → 25,15 | A4 | ok |
| fechamento de caixa | A4 | 1 | 9,7 / 9,9 / 9,7 | — | A4 | ok |
| orçamento (30 itens) | A4 | 2 | 19,3 / 19,2 / 19,3 | — | A4, 2 pág. | ok |
| consumo da comanda | 80 × altura | 1 | 4,0 / 4,1 / 4,4 | — | — | ok |
| garantia (servidor) | A4 | 1 | 14,0 / 14,1 / 14,2 | — | A4 | ok |
| ordem de serviço (servidor) | A4 | 1 | 14,0 / 14,1 / 14,2 | — | A4 | ok |
| carnê A4 (servidor) | A4 | 1 | 14,0 / 14,1 / 14,2 | — | A4 | ok |
| DANFE NFC-e A4 (servidor) | A4 | 1 | 12,1 / 12,0 / 13,1 | — | A4 | ok |
| DANFE NFC-e 80 mm (servidor) | 80 × altura | 1 | **1,9** / 14,9 / **0,3** | — | — | **achado** (abaixo) |

A página da etiqueta no PDF sai 0,1 a 0,3 mm maior porque a MediaBox arredonda para o ponto inteiro (1 pt = 0,35 mm). As medidas do `pageSize` em mícrons são exatas (99000 × 21000).

### Achado: DANFE NFC-e em 80 mm (aura-backend)

O `buildDanfeNfceHtml` declara `@page { size: 80mm auto; margin: 0 }`, e o texto começa a 1,9 mm da borda esquerda e a 0,3 mm do topo. A cabeça de uma térmica de 80 mm alcança uns 72 mm centrados, cerca de 4 mm de cada lado. Então a 1ª letra de cada linha pode sair cortada. O navegador faz igual. O cupom da Aura usa `margin: 4mm 5mm` por isso. A correção é no aura-backend (margem do `@page` desse papel) e fica para outro card. A bancada do req-08 confirma com a régua da página de teste.

### O que só a bancada confirma (req-08)

- Driver do Windows (GDI) com `pageSize` de etiqueta: Argox, Zebra e Elgin L42 recebem a página exata sem "ajustar". Aqui o caminho é CUPS + PDF.
- Margem física das impressoras A4 (3 a 5 mm): os papéis A4 da Aura têm de 9 a 19 mm, com folga.
- Ponto de partida do rolo de etiqueta (sensor de vão) com a página exata. A calibração da loja (deslocamento e passo) continua valendo, porque está dentro do HTML.
