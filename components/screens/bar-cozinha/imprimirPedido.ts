// ============================================================
// AURA. — Bar e cozinha (fase 2, 17/12/2026): o papel do pedido sai sozinho
//
// Mesmo caminho do cupom de consumo (imprimirOConsumo) e da comanda do Food
// (printThermalUrl):
//   · no app para PC (ap-24a): direto para a impressora de cupom escolhida
//     neste computador, sem janela;
//   · no navegador (ou o PC sem impressora de cupom escolhida): um quadro
//     oculto com o papel, que chama a impressão ao carregar. Quadro, e não
//     janela nova: a impressão aqui acontece sem toque (o cartão chegou),
//     e o navegador bloqueia janela aberta sem toque.
// Os papéis saem em fila: no navegador, um de cada vez, com um respiro
// entre eles para a janela de impressão de um não engolir o outro.
// Fora do navegador (celular, tablet com o app) não imprime: a opção nem
// aparece na tela.
// ============================================================
import { Platform } from "react-native";
import { podeImprimirDireto, tentarImprimirDireto } from "@/lib/impressaoDesktop";

/** Respiro entre dois papéis no navegador. */
const ESPACO_ENTRE_PAPEIS_MS = 1500;

/** Imprimir sem toque funciona aqui? (navegador ou app para PC) */
export function impressaoDoPedidoSuportada(): boolean {
  return Platform.OS === "web" && typeof document !== "undefined";
}

let fila: Promise<unknown> = Promise.resolve();

/** Põe o papel na fila. Resolve quando ele foi mandado. Nunca lança. */
export function imprimirPedido(html: string): Promise<void> {
  const vez = fila.then(function () { return imprimirAgora(html); });
  fila = vez.then(function (usouQuadro) {
    return usouQuadro ? new Promise(function (r) { setTimeout(r, ESPACO_ENTRE_PAPEIS_MS); }) : undefined;
  }).catch(function () { return undefined; });
  return vez.then(function () { return undefined; }, function () { return undefined; });
}

/** Manda o papel; devolve true quando foi pelo quadro do navegador. */
async function imprimirAgora(html: string): Promise<boolean> {
  if (!impressaoDoPedidoSuportada()) return false;
  if (podeImprimirDireto()) {
    const desfecho = await tentarImprimirDireto({ tipo: "cupom", html: html });
    if (desfecho !== "navegador") return false;
  }
  imprimirNoQuadro(html);
  return true;
}

function imprimirNoQuadro(html: string): void {
  try {
    const quadro = document.createElement("iframe");
    quadro.style.position = "fixed";
    quadro.style.right = "0";
    quadro.style.bottom = "0";
    quadro.style.width = "0";
    quadro.style.height = "0";
    quadro.style.border = "0";
    quadro.style.visibility = "hidden";
    quadro.setAttribute("aria-hidden", "true");
    // O papel chama window.print() ao carregar (mesmo molde do consumo).
    quadro.srcdoc = html;
    document.body.appendChild(quadro);
    // A janela de impressão segura o script enquanto está aberta; depois
    // dela, o quadro sai.
    setTimeout(function () {
      try { if (quadro.parentNode) quadro.parentNode.removeChild(quadro); } catch { /* já saiu */ }
    }, 60000);
  } catch {
    // Sem DOM (casca sem documento): não imprime.
  }
}
