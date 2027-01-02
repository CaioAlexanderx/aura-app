// Caixa novo: a faixa da venda que acabou de sair, no vidro violeta. O cupom, a nota e
// o × são os de FaixaDaVendaAnterior; aqui só o desenho e a hora de sair de cena.
import { useRef, type ReactNode } from "react";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TOM } from "@/components/painel-vidro/tons";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import type { VisualDaFaixa } from "../FaixaDaVendaAnterior";
import { vidroVioleta } from "./ConviteDaNota";

/** Quem já saiu de cena não volta quando a pessoa tira o item ou troca de página. */
const sairam = new Set<string>();
export const __zerarParaTestes = () => sairam.clear();

/**
 * Some quando entra o primeiro item da próxima venda. Três casos ficam como sempre:
 * a venda nova que já nasce com um item (o bipe na placa), a nota que ainda precisa
 * de alguém (`presa`) e o × de quem quiser tirar. Ctrl+P continua imprimindo.
 */
export function SomeComOPrimeiroItem({ venda, comItem, presa, children }: { venda: string; comItem: boolean; presa: boolean; children: ReactNode }) {
  const nasceuVazia = useRef(!comItem);
  if (comItem && nasceuVazia.current) sairam.add(venda);
  return sairam.has(venda) && !presa ? null : <>{children}</>;
}

/** "#23112" vira "nº 23.112"; sem número, o código continua como é. */
export function rotuloDaVendaAnterior(rotulo: string): string {
  const n = /^#(\d{1,7})$/.exec(rotulo);
  return n ? "nº " + Number(n[1]).toLocaleString("pt-BR") : rotulo;
}

export const visualDaVendaAnterior = (): VisualDaFaixa => ({
  titulo: (rotulo) => T.vendaAnteriorRegistrada(rotuloDaVendaAnterior(rotulo)),
  cores: { ok: TOM.bom.texto, ruim: TOM.ruim.texto, espera: TOM.atenc.texto, acao: C.acc, apagado: C.ink3 },
  faixa: { ...vidroVioleta, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, marginBottom: 12, gap: 6 },
  recusada: { borderColor: TOM.ruim.linha, backgroundImage: "none", backgroundColor: TOM.ruim.fundo },
  pendente: { borderColor: TOM.atenc.linha, backgroundImage: "none", backgroundColor: TOM.atenc.fundo },
  txt: tx(13, C.ink2, "400", { lineHeight: 18 }),
  forte: { color: C.ink, fontWeight: "700" },
  botao: { minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2 },
  botaoTxt: tx(13, C.ink, "600"),
  x: { width: 36, height: 36, borderRadius: 18 },
});
