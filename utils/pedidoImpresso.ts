// ============================================================
// AURA. — O pedido da loja online no papel (tq-48, 29/12/2026)
//
// Para separar, preparar e entregar: itens com a quantidade, observação,
// quem recebe, endereço com o bairro, pagamento com o troco e o total. Sai
// na mesma bobina e na mesma largura do cupom do Caixa (80 mm, 72 mm úteis,
// lib/cupom/receiptHtml.js). Sem preço de custo e sem preço por item.
// NÃO é documento fiscal, e o papel diz isso.
//
// Função pura: recebe o detalhe do pedido e devolve o HTML. Tudo o que a
// cliente ou a loja escreveu passa por esc().
// ============================================================
import { formatarReais, rotuloDaEntrega } from "@/utils/filaDePedidos";
import { podeAceitar } from "@/utils/filaComAceite";
import { autoPrintScript } from "@/lib/cupom/autoPrintScript";

const COM_PAPEL = ["confirmed", "preparing", "ready", "out_for_delivery", "delivered"];

/** Só o pedido aceito: antes do aceite (ou do pagamento) não há o que preparar. */
export function podeImprimirPedido(o: any, filaComAceite = false): boolean {
  return !!o && COM_PAPEL.includes(o.status) && !podeAceitar(o, filaComAceite);
}

function esc(v: any): string {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const t = (v: any) => String(v == null ? "" : v).trim();

/** As linhas do endereço. Pedido sem o endereço em partes: o texto inteiro. */
export function linhasDoEndereco(o: any): string[] {
  if (!t(o.address_street)) return [t(o.delivery_address)].filter(Boolean);
  const cep = t(o.address_zip).replace(/\D/g, "");
  return [
    t(o.address_street) + (t(o.address_number) ? ", " + t(o.address_number) : ""),
    t(o.address_complement),
    t(o.address_neighborhood) ? "Bairro: " + t(o.address_neighborhood) : "",
    t(o.address_city) + (t(o.address_state) ? "/" + t(o.address_state) : ""),
    cep.length === 8 ? "CEP " + cep.slice(0, 5) + "-" + cep.slice(5) : "",
  ].filter(Boolean);
}

/** A forma, e se ainda falta receber. */
export function textoDoPagamento(o: any): string {
  if (o.payment_method === "on_delivery") {
    const quando = o.delivery_type === "delivery" ? "Paga na entrega." : "Paga na retirada.";
    return t(o.pagamento_na_entrega) || quando;
  }
  const pago = ["confirmed", "paid", "received"].includes(String(o.payment_status || ""));
  return (o.payment_method === "card" ? "Cartão" : "Pix") + (pago ? ", já pago." : ", ainda não confirmado.");
}

function quando(iso: any): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

const CSS = `
    @page { margin: 4mm 5mm; size: 80mm auto; }
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family:Consolas,'Lucida Console',Menlo,'Courier New',monospace; font-size:12px; width:72mm; color:#000; overflow-wrap:anywhere; }
    .c { text-align:center; }
    .hr { border-top:1px dashed #000; margin:5px 0; }
    .loja { font-size:14px; font-weight:bold; }
    .num { font-size:20px; font-weight:bold; }
    .tipo { font-size:16px; font-weight:bold; }
    .k { font-size:10px; font-weight:bold; }
    .f { font-size:14px; font-weight:bold; line-height:1.35; }
    .item { display:flex; gap:2mm; font-size:14px; margin-top:3px; }
    .item b { flex:none; min-width:8mm; }
    .livre { white-space:pre-line; }
    .l { display:flex; justify-content:space-between; gap:2mm; }
    .total { font-size:16px; font-weight:bold; }
    .pe { font-size:10px; text-align:center; margin-top:8px; }
    @media print { body { -webkit-print-color-adjust:exact; } button { display:none; } }`;

export function htmlDoPedido(o: any, loja: string): string {
  const itens: any[] = Array.isArray(o.items) ? o.items : [];
  const entrega = o.delivery_type === "delivery";
  const p: string[] = [];
  if (t(loja)) p.push(`<div class="c loja">${esc(t(loja))}</div>`);
  p.push(`<div class="c num">PEDIDO #${esc(o.order_number)}</div>`);
  if (quando(o.created_at)) p.push(`<div class="c">${esc(quando(o.created_at))}</div>`);
  p.push('<div class="hr"></div>');
  p.push(`<div class="c tipo">${esc(rotuloDaEntrega(o.delivery_type).toUpperCase())}</div>`);
  p.push('<div class="hr"></div>');
  p.push(`<div class="k">CLIENTE</div><div class="f">${esc(t(o.customer_name))}</div>`);
  if (t(o.customer_phone)) p.push(`<div class="f">${esc(t(o.customer_phone))}</div>`);
  if (entrega && linhasDoEndereco(o).length) {
    p.push(`<div class="k" style="margin-top:4px">ENDEREÇO</div><div class="f">${linhasDoEndereco(o).map(esc).join("<br>")}</div>`);
  }
  if (t(o.courier_name)) {
    p.push(`<div class="k" style="margin-top:4px">QUEM BUSCA</div><div class="f">${esc([t(o.courier_name), t(o.courier_plate)].filter(Boolean).join(" · "))}</div>`);
  }
  p.push('<div class="hr"></div><div class="k">ITENS</div>');
  for (const i of itens) {
    p.push(`<div class="item"><b>${esc(i.quantity)}x</b><span>${esc(t(i.product_name_display || i.product_name))}</span></div>`);
  }
  if (t(o.notes)) p.push(`<div class="hr"></div><div class="k">OBSERVAÇÃO</div><div class="f livre">${esc(t(o.notes))}</div>`);
  p.push('<div class="hr"></div>');
  const taxa = Number(o.delivery_fee) || 0;
  const desconto = Number(o.discount_amount) || 0;
  if ((taxa > 0 || desconto > 0) && o.subtotal != null) {
    p.push(`<div class="l"><span>Produtos</span><span>${esc(formatarReais(o.subtotal))}</span></div>`);
  }
  if (desconto > 0) p.push(`<div class="l"><span>Desconto</span><span>- ${esc(formatarReais(desconto))}</span></div>`);
  if (taxa > 0) p.push(`<div class="l"><span>Taxa de entrega</span><span>${esc(formatarReais(taxa))}</span></div>`);
  p.push(`<div class="l total"><span>TOTAL</span><span>${esc(formatarReais(o.total))}</span></div>`);
  p.push(`<div class="k" style="margin-top:4px">PAGAMENTO</div><div class="f">${esc(textoDoPagamento(o))}</div>`);
  p.push('<div class="pe">Papel de controle do pedido. Não é documento fiscal.</div>');
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Pedido ${esc(o.order_number)}</title>
  <style>${CSS}
  </style>
</head>
<body>
  ${p.join("\n  ")}
  <br><button onclick="window.print()" style="width:100%;padding:8px;margin-top:8px;cursor:pointer">Imprimir</button>
  ${autoPrintScript()}
</body>
</html>`;
}
