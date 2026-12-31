// ============================================================
// A barra de teclas do Caixa (31/12/2026): embaixo da área esquerda, sempre à
// vista, com o que vale AGORA. Entra no lugar da linha de teclas que ficava
// embaixo da busca (DicaDaBusca). Só no computador com teclado.
//
// Fica fora da área que rola: nunca cobre produto nem botão.
// ============================================================
import { Platform, StyleSheet, Text, View } from "react-native";
import { Colors, Glass } from "@/constants/colors";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import type { AcaoDoCaixa, TeclaDeCampo } from "@/utils/atalhosDoCaixa";
import { EtiquetaDeTecla } from "./EtiquetaDeTecla";
import { TEXTOS_DA_BARRA as T } from "./textosDosAtalhos";

export type MomentoDaBarra =
  | { tipo: "vazio"; /** Loja sem produto nenhum: a tela é a do valor. */ semBusca?: boolean; comItens: boolean; comSelo: boolean; abreComEnter: boolean; podeFinalizar: boolean; comCliente: boolean }
  | { tipo: "texto"; comResultado: boolean }
  | { tipo: "item" }
  | { tipo: "receber"; formas: number }
  | { tipo: "concluida" }
  /** Venda sendo registrada: nenhuma tecla vale. */
  | { tipo: "espera" };

export type PecaDaBarra = { teclas: { campo?: TeclaDeCampo; acao?: AcaoDoCaixa; texto?: string; palavra?: string }[]; texto: string };

const ENTER = { campo: "adicionarDestacado" as const };
const ESC = { campo: "limparBusca" as const };
const SETAS = [{ texto: "↑" }, { texto: "↓" }];

export function pecasDaBarra(m: MomentoDaBarra): PecaDaBarra[] {
  switch (m.tipo) {
    case "vazio": {
      const out: PecaDaBarra[] = [];
      // Com a quantidade esperando o produto, nem Enter, nem ↑, nem + − agem.
      if (m.comSelo) out.push({ teclas: [ESC], texto: T.limpar });
      else {
        if (!m.semBusca) out.push({ teclas: [{ campo: "quantidadeDoProximo" }], texto: T.quantidade });
        if (m.abreComEnter) out.push({ teclas: [ENTER], texto: T.finalizar });
        else if (m.podeFinalizar) out.push({ teclas: [{ acao: "finalizar" }], texto: T.finalizar });
        if (m.comItens && !m.semBusca) out.push({ teclas: [{ texto: "↑" }], texto: T.mexer }, { teclas: [{ texto: "+" }, { texto: "−" }], texto: T.maisEMenos });
      }
      if (m.comCliente) out.push({ teclas: [{ acao: "cliente" }], texto: T.cliente });
      if (m.comItens) out.push({ teclas: [{ acao: "desconto" }], texto: T.desconto });
      return out;
    }
    case "texto":
      return [
        { teclas: [ENTER], texto: T.colocar },
        ...(m.comResultado ? [{ teclas: SETAS, texto: T.naLista }] : []),
        { teclas: [ESC], texto: T.limpar },
      ];
    case "item":
      return [
        { teclas: [ENTER], texto: T.itemConfirma },
        { teclas: SETAS, texto: T.itemTrocam },
        { teclas: [{ campo: "tirarItem" }], texto: T.itemTira },
        { teclas: [ESC], texto: T.itemVolta },
      ];
    case "receber":
      return [
        { teclas: m.formas > 1 ? [{ texto: "1" }, { palavra: T.a }, { texto: String(m.formas) }] : [{ texto: "1" }], texto: T.forma },
        { teclas: [ENTER], texto: T.confirmar },
        { teclas: [ESC], texto: T.voltarAVenda },
      ];
    case "concluida":
      return [{ teclas: [ENTER], texto: T.novaVenda }, { teclas: [{ acao: "imprimir" }], texto: T.imprimir }];
    case "espera":
      return [];
  }
}

export function BarraDeTeclas({ momento, colada }: { momento: MomentoDaBarra; /** Janela estreita: a página é que rola, e a barra gruda embaixo. */ colada?: boolean }) {
  const teclado = useTemTeclado();
  if (!teclado) return null;
  const pecas = pecasDaBarra(momento);
  return (
    <View style={[s.barra, colada && s.colada]} testID="pdv-barra-de-teclas">
      <View style={s.linha} testID={ID_DO_MOMENTO[momento.tipo]}>
      {pecas.map((p, i) => (
        <View key={p.texto} style={s.peca}>
          {p.teclas.map((t, k) => (t.palavra
            ? <Text key={k} style={s.txt}>{t.palavra}</Text>
            : <EtiquetaDeTecla key={k} campo={t.campo} acao={t.acao} texto={t.texto} />))}
          <Text style={s.txt}>{p.texto}</Text>
          {i < pecas.length - 1 ? <Text style={s.ponto}>·</Text> : null}
        </View>
      ))}
      </View>
    </View>
  );
}

/** Os nomes que a linha de teclas da busca já tinha. */
const ID_DO_MOMENTO: Partial<Record<MomentoDaBarra["tipo"], string>> = { texto: "pdv-dica-da-busca", item: "pdv-dica-do-item" };

const s = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 6, rowGap: 4 },
  barra: {
    justifyContent: "center", minHeight: 40, paddingHorizontal: 16, paddingVertical: 8, flexShrink: 0,
    borderTopWidth: 1, borderTopColor: Colors.border,
    backgroundColor: Platform.OS === "web" ? Glass.card : Colors.bg3,
  } as any,
  colada: { ...(Platform.OS === "web" ? { position: "sticky", bottom: 0, zIndex: 40 } : {}), backgroundColor: Colors.bg3 } as any,
  peca: { flexDirection: "row", alignItems: "center", gap: 5 },
  ponto: { fontSize: 12, color: Colors.ink3, marginLeft: 1 },
  txt: { fontSize: 12, color: Colors.ink2 },
});

export default BarraDeTeclas;
