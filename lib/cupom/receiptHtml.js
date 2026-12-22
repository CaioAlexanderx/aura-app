// ============================================================
// AURA. — Cupom nao fiscal do Caixa: modulo comum (card ap-24b, 05/12/2026)
//
// Plano Apps Aura: a venda offline imprime o cupom no aparelho, sem servidor.
// Por isso o HTML do cupom sai de routes/print.js para este modulo, que nao
// fala com banco nem com rede e nao usa require: o app instalado (Electron e,
// depois, o celular) leva uma copia IDENTICA deste arquivo.
//
// O que depende de biblioteca entra por injecao (criarCupom(deps)):
//   - qrSvg(payload, opts)      -> SVG do QR Pix (servidor: utils/qrInline.js)
//   - nomeDaLoja(company)       -> regra unica do nome (utils/nomeDaLoja.js)
//   - autoPrintScript(opts)     -> <script> de impressao (utils/autoPrintScript.js)
//
// TRAVA: __tests__/cupom.moduloComum.test.js compara a saida, byte a byte,
// com os arquivos em __tests__/fixtures/cupom/*.html, gerados pelo codigo
// de antes da extracao. O app roda os MESMOS arquivos contra a copia dele.
// Mudou o cupom? Regenere os fixtures (ver o teste) e leve os .html novos ao
// app no mesmo dia.
//
// Corpo das funcoes copiado de routes/print.js sem mudar nada (inclusive o
// que nao e escapado hoje: nome do produto, vendedor, cliente e obs).
// ============================================================
'use strict';

function criarCupom(deps) {
  if (!deps || typeof deps.qrSvg !== 'function' || typeof deps.nomeDaLoja !== 'function' || typeof deps.autoPrintScript !== 'function') {
    throw new Error('criarCupom: informe qrSvg, nomeDaLoja e autoPrintScript');
  }

  // Corpo sem recuo de proposito: os template literals tem de sair
  // identicos aos de routes/print.js.
function fmt(v) { return parseFloat(v || 0).toFixed(2); }

// A1-BE: sanitize all user-controlled values before embedding in HTML
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 29/08/2026 (migration 310): o cupom passa a imprimir o numero sequencial da
// venda -- o MESMO numero que a tela de sucesso do PDV mostra e que a
// operadora fala em voz alta. Os ultimos 8 do UUID ficam como fallback pras
// vendas anteriores ao backfill (e pro intervalo entre deploy e migration):
// melhor um codigo velho do que um cupom sem identificacao.
function saleLabel(sale) {
  if (sale && sale.sale_number != null && sale.sale_number !== '') {
    return String(sale.sale_number);
  }
  return String(sale && sale.id ? sale.id : '').slice(-8).toUpperCase();
}

// 22/10/2026: logo no cabecalho do cupom. So aceita https:// -- http:,
// javascript:, data: e caminho relativo contam como "sem logo" e o cupom sai
// exatamente como sempre saiu. O valor volta SEM escape; quem monta o atributo
// passa por esc().
function receiptLogoUrl(raw) {
  if (typeof raw !== 'string') return null;
  const u = raw.trim();
  if (!u || u.length > 2048 || /[\s\u0000-\u001f]/.test(u)) return null;
  try {
    return new URL(u).protocol === 'https:' ? u : null;
  } catch (e) {
    return null;
  }
}

// 19/11/2026 (INC-2026-11-19-01): troca com credito na ficha. A troca so de
// credito (sem item novo) saia com TOTAL R$ 0,00 e nada do credito. Agora,
// depois dos totais, as duas linhas aprovadas pelo Caio (texto exato):
//   Crédito da troca: R$ 54,90   (o que esta troca lancou na ficha)
//   Saldo para usar: R$ 54,90    (saldo a favor da cliente na loja, agora)
// Sem credito (venda comum, troca com diferenca paga ou devolvida de outra
// forma) o bloco e vazio e o HTML e o de sempre, byte a byte
// (__tests__/trocaValorPago.cupom.test.js).
function _reais(v) { return `R$ ${fmt(v).replace('.', ',')}`; }

function trocaCreditoHTML(trocaCredito) {
  if (!trocaCredito || !(parseFloat(trocaCredito.valor) > 0)) return '';
  return `
  <div class="divider"></div>
  <div class="bold">Crédito da troca: ${_reais(trocaCredito.valor)}</div>
  <div>Saldo para usar: ${_reais(trocaCredito.saldo)}</div>`;
}

// 22/12/2026: compra paga com vale-presente. O saldo que sobrou sai no rodape,
// com o QR: o papel antigo do vale continua valendo, mas este diz quanto
// ficou. `valesUsados`: [{ codigo, qr, usado, saldo, valido_ate_br }]. Sem vale
// (toda venda de hoje) o bloco e vazio e o HTML e o de sempre, byte a byte.
function valesUsadosHTML(vales) {
  if (!Array.isArray(vales) || !vales.length) return '';
  return vales.map((v) => {
    const sobrou = parseFloat(v.saldo) > 0;
    const qr = sobrou && v.qr ? deps.qrSvg(v.qr, { size: '26mm', margin: 1, ecc: 'M' }) : '';
    return `<div>Vale-presente ${esc(v.codigo)}</div>
  <div>Usado: ${_reais(v.usado)}</div>
  <div class="bold">Saldo: ${_reais(v.saldo)}</div>${sobrou ? `
  <div>Válido até ${esc(v.valido_ate_br)}</div>
  ${qr ? `<div class="center">${qr}</div>` : ''}
  <div class="center">Guarde para usar o saldo.</div>` : ''}
  <div class="divider"></div>
  `;
  }).join('');
}

function receiptHTML({ company, sale, items, payments, installments = [], trocaCredito = null, valesUsados = null, options = {} }) {
  const { autoprint = false, width80 = true, waQr: waQrHtml = '' } = options;
  const date = new Date(sale.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

  const itemsHTML = items.map(i => {
    // 14/11/2026: o rotulo agora traz o nome que a lojista escreveu: escapado.
    const variantLabel = i.variant_label ? ` <small>(${esc(i.variant_label)})</small>` : '';
    const itemDiscount = parseFloat(i.discount || 0);
    return `<tr>
      <td>${i.product_name || i.product_name_snapshot}${variantLabel}</td>
      <td style="text-align:center">${i.quantity}</td>
      <td style="text-align:right">R$${fmt(i.unit_price)}</td>
      <td style="text-align:right">${itemDiscount > 0 ? `<s style="color:#999">R$${fmt(i.total_price + itemDiscount)}</s><br>` : ''}R$${fmt(i.total_price)}</td>
    </tr>`;
  }).join('');

  let paymentsHTML = '';
  if (payments?.length > 1) {
    paymentsHTML = payments.map(p =>
      `<tr><td>${_payLabel(p.method)}</td><td style="text-align:right">R$${fmt(p.amount)}</td></tr>`
    ).join('');
  } else {
    const method = sale.payment_method || 'outro';
    paymentsHTML = `<tr><td>${_payLabel(method)}</td><td style="text-align:right">R$${fmt(sale.total_amount)}</td></tr>`;
  }

  const isCash = (sale.payment_method === 'dinheiro');
  const cash   = payments?.find(p => p.method === 'dinheiro');
  const cashAmt= cash ? parseFloat(cash.amount) : (isCash && sale.cash_tendered ? parseFloat(sale.cash_tendered) : 0);
  const change = cashAmt > parseFloat(sale.total_amount) ? (cashAmt - parseFloat(sale.total_amount)).toFixed(2) : null;

  // 18/07: QR Pix gerado LOCAL e embutido como SVG (qrInline) — era <img>
  // do api.qrserver.com. Imagem remota em documento de impressão segura o
  // `load` pra sempre se a rede da loja dropa o request.
  const pixQr = sale.pix_payload ? deps.qrSvg(sale.pix_payload, { size: '24mm', margin: 1, ecc: 'M' }) : '';
  const pixSection = pixQr
    ? `<div style="text-align:center;margin:6px 0">
         <div style="font-size:10px;margin-bottom:3px">Pix para pagamento:</div>
         ${pixQr}
       </div>` : '';

  // 14/09/2026: venda no crediario imprime o cronograma das parcelas no
  // cupom (numero, vencimento, valor), no mesmo formato do carne.
  let installmentsHTML = '';
  if (installments?.length) {
    const instRows = installments.map(i => `<tr>
      <td>${i.installment_number}/${i.total_installments}</td>
      <td style="text-align:center">${esc(i.due_date_br)}</td>
      <td style="text-align:right">R$${fmt(i.amount_due)}</td>
    </tr>`).join('');
    const instTotal = installments.reduce((s, i) => s + parseFloat(i.amount_due || 0), 0);
    installmentsHTML = `<div class="divider"></div>
  <div class="bold">Crediario - ${installments.length}x</div>
  <table>
    <thead><tr>
      <th style="text-align:left">Parcela</th>
      <th style="text-align:center">Vencimento</th>
      <th style="text-align:right">Valor</th>
    </tr></thead>
    <tbody>${instRows}</tbody>
    <tr class="bold"><td colspan="2">Total parcelado</td><td style="text-align:right">R$${fmt(instTotal)}</td></tr>
  </table>`;
  }

  const w = width80 ? '72mm' : '100%';

  // Logo da loja (so https). Caixa fixa: 18mm na bobina de 80mm (72mm uteis),
  // 30mm no A4. Tamanho fixo evita o layout pular quando a imagem carrega.
  // O filtro e pra termica: sem ele o colorido sai borrado/manchado.
  const logoUrl = receiptLogoUrl(company.logo_url);
  const logoBox = width80 ? '18mm' : '30mm';
  const logoCss = logoUrl
    ? `
    .head-logo { display:flex; align-items:center; gap:2mm; }
    .head-logo-img { flex:none; width:${logoBox}; height:${logoBox}; }
    .head-logo-img img { display:block; width:${logoBox}; height:${logoBox}; object-fit:contain; filter:grayscale(1) contrast(1.2); }
    .head-logo-txt { flex:1 1 auto; min-width:0; text-align:left; word-break:break-word; }`
    : '';

  const cnpjLine   = company.cnpj ? `<div>CNPJ: ${company.cnpj}</div>` : '';
  const phoneLine  = company.phone ? `<div>Tel: ${company.phone}</div>` : '';
  const streetLine = company.address_street ? `<div>${company.address_street}${company.address_number ? ', '+company.address_number : ''}</div>` : '';
  const cityLine   = company.address_city ? `<div>${company.address_city}${company.address_state ? ' - '+company.address_state : ''}</div>` : '';
  const headerHTML = logoUrl
    ? `<div class="head-logo">
    <div class="head-logo-img"><img src="${esc(logoUrl)}" alt=""></div>
    <div class="head-logo-txt">
      <div class="company-name">${deps.nomeDaLoja(company)}</div>
      ${cnpjLine}
      ${phoneLine}
      ${streetLine}
      ${cityLine}
    </div>
  </div>`
    : `<div class="center">
    <div class="company-name">${deps.nomeDaLoja(company)}</div>
    ${cnpjLine}
    ${phoneLine}
    ${streetLine}
    ${cityLine}
  </div>`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Cupom - ${deps.nomeDaLoja(company)}</title>
  <style>
    @page { margin: 4mm 5mm; size: ${width80 ? '80mm' : 'A4'} auto; }
    * { margin:0; padding:0; box-sizing:border-box; }
    /* 14/09/2026: Courier New tem traco de 1 ponto na cabeca termica de 203dpi
       e as letras saem falhadas (a pagina de teste do Windows, em fonte mais
       grossa, sai legivel na mesma impressora). Consolas segura o traco. */
    body { font-family:Consolas,'Lucida Console',Menlo,'Courier New',monospace; font-size:11px; width:${w}; color:#000; }
    .center { text-align:center; }
    .bold { font-weight:bold; }
    .divider { border-top:1px dashed #000; margin:4px 0; }
    .company-name { font-size:14px; font-weight:bold; }
    table { width:100%; border-collapse:collapse; }
    th { font-size:10px; border-bottom:1px solid #000; padding:2px 0; }
    td { padding:2px 0; vertical-align:top; font-size:11px; }
    .total-row td { font-weight:bold; font-size:13px; border-top:1px solid #000; padding-top:4px; }
    .discount-row td { color:#555; }
    .footer { font-size:9px; text-align:center; margin-top:6px; }
    .sale-id { font-size:9px; color:#666; }${logoCss}
    @media print { body { -webkit-print-color-adjust:exact; } button { display:none; } }
  </style>
</head>
<body>
  ${headerHTML}
  <div class="divider"></div>
  <div class="center bold">CUPOM NAO FISCAL</div>
  <div class="divider"></div>
  <div>Data: ${date}</div>
  <div class="sale-id">Venda: #${saleLabel(sale)}</div>
  ${sale.seller_name ? `<div>Vendedor: ${sale.seller_name}</div>` : ''}
  ${sale.customer_name ? `<div>Cliente: ${sale.customer_name}</div>` : ''}
  <div class="divider"></div>
  <table>
    <thead><tr>
      <th style="text-align:left">Produto</th>
      <th style="text-align:center">Qtd</th>
      <th style="text-align:right">Unit.</th>
      <th style="text-align:right">Total</th>
    </tr></thead>
    <tbody>${itemsHTML}</tbody>
  </table>
  <div class="divider"></div>
  <table>
    <tr><td>Subtotal</td><td style="text-align:right">R$${fmt(parseFloat(sale.total_amount) + parseFloat(sale.discount_amount || 0))}</td></tr>
    ${parseFloat(sale.discount_amount||0) > 0
      ? `<tr class="discount-row"><td>Desconto</td><td style="text-align:right">-R$${fmt(sale.discount_amount)}</td></tr>` : ''}
    <tr class="total-row"><td>TOTAL</td><td style="text-align:right">R$${fmt(sale.total_amount)}</td></tr>
    ${paymentsHTML}
    ${change ? `<tr><td>Troco</td><td style="text-align:right">R$${change}</td></tr>` : ''}
  </table>${trocaCreditoHTML(trocaCredito)}
  ${pixSection}
  ${installmentsHTML}
  <div class="divider"></div>
  ${sale.notes ? `<div style="font-size:10px">Obs: ${sale.notes}</div><div class="divider"></div>` : ''}
  ${valesUsadosHTML(valesUsados)}<div class="footer">Obrigado pela preferencia!<br>${deps.nomeDaLoja(company)}<br><small>Powered by Aura. - getaura.com.br</small></div>${waQrHtml}
  <br><button onclick="window.print()" style="width:100%;padding:8px;margin-top:8px;cursor:pointer">Imprimir</button>
  ${autoprint ? (logoUrl ? deps.autoPrintScript({ bailMs: 2000 }) : deps.autoPrintScript()) : ''}
</body>
</html>`;
}

function _payLabel(method) {
  const m = {
    pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartao',
    debito: 'Cartao Debito', credito: 'Cartao Credito',
    fiado: 'Fiado', crediario: 'Crediario', outro: 'Outro',
    // INC-2026-11-17-03: credito da cliente usado na venda.
    credito_cliente: 'Credito da cliente',
    vale_presente: 'Vale-presente'
  };
  return m[method] || method;
}

  return { receiptHTML, receiptLogoUrl, saleLabel, payLabel: _payLabel, fmt, esc };
}

module.exports = { criarCupom };
