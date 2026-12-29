// "Quem mais vendeu em Vestidos": os cinco primeiros e este produto.
import { Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { LinkDeRota } from "@/components/screens/configuracoes/casca/cfgUi";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { numero } from "@/components/painel-vidro/pecas";
import type { Destino } from "../regras/linhas";
import { LinkDoDestino, SEM_QUEBRA, SUBLINHADO, mini, sub } from "../pecas";
import type { Comparacao, LinhaDaFila, ProdutoCurto } from "./tipos";
import { NOTA_SEM_VENDA, lugar, tituloDaFila, type FilaPronta } from "./regras";
import { Barra, Subtitulo, web } from "./pecasDoComparar";

function Nome({ f, rota }: { f: FilaPronta; rota: string }) {
  const l = f.linha;
  const detalhe = f.detalhe ? <Text style={mini(C.ink3, "500")}>{f.detalhe}</Text> : null;
  if (l.este) return <View style={{ gap: 1, paddingVertical: 5 }}><Text style={tx(14, C.ink, "800", { lineHeight: 18 })}>{l.nome}</Text>{detalhe}</View>;
  return (
    <LinkDeRota href={rota} label={"Abrir o histórico de " + l.nome} testID={"comparar-abrir-" + l.id} style={{ minHeight: 44, justifyContent: "center", gap: 1, paddingVertical: 5 }}>
      <Text style={tx(14, C.ink, "700", { lineHeight: 18, ...SUBLINHADO, ...web({ textDecorationColor: C.line2 }) })}>{l.nome}</Text>
      {detalhe}
    </LinkDeRota>
  );
}

function Linha({ f, rota, comparando, onComparar }: { f: FilaPronta; rota: string; comparando: boolean; onComparar: () => void }) {
  const l = f.linha;
  return (
    <>
      {f.salto ? <Text {...web({ "aria-hidden": true })} style={mini(C.ink3, "400", { paddingHorizontal: 14, letterSpacing: 4.4 })}>···</Text> : null}
      <View {...web({ role: "listitem" })} testID={"comparar-fila-" + l.id}
        style={{ gap: 2, paddingTop: 3, paddingRight: 6, paddingBottom: 9, paddingLeft: 12, borderRadius: 16, borderWidth: 1, borderColor: l.este ? C.selb : C.line, backgroundColor: l.este ? C.sel : "transparent" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46 }}>
          <Text style={[numero(13, 17), { width: 34, color: C.ink3 }]}>{f.posicao}</Text>
          <View style={{ flex: 1, minWidth: 0 }}><Nome f={f} rota={rota} /></View>
          <Text style={numero(13.5, 18)}>{f.valor}</Text>
          {l.este ? (
            <View style={{ marginRight: 6, paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999, backgroundColor: C.chip }}><Text style={mini(C.chipt, "700")}>este</Text></View>
          ) : (
            <Pilula on={comparando} onPress={onComparar} testID={"comparar-por-" + l.id} label={(comparando ? "Comparando com " : "Comparar com ") + l.nome}
              extra={web({ "aria-pressed": comparando })} estilo={{ paddingHorizontal: 12 }}>
              <Text style={tx(12.5, C.ink, "600", SEM_QUEBRA)}>{comparando ? "Comparando" : "Comparar"}</Text>
            </Pilula>
          )}
        </View>
        <View style={{ marginRight: 6 }}><Barra altura={4} largura={f.largura} cor={l.este ? C.acc2 : C.ink3} /></View>
      </View>
    </>
  );
}

export function Fila({ c, linhas, rotaDe, comparando, onComparar, relatorio, onOutraLoja, celular }: {
  c: Comparacao; linhas: FilaPronta[]; rotaDe: (l: LinhaDaFila) => string; comparando: string | null; onComparar: (p: ProdutoCurto) => void;
  /** null = quem vê não tem a aba Relatórios. */
  relatorio: Destino | null; onOutraLoja: (d: Destino) => void; celular: boolean;
}) {
  return (
    <View testID="comparar-fila" style={{ gap: 8 }}>
      <Subtitulo celular={celular} testID="comparar-fila-titulo" nota={c.medida === "sem_venda" ? NOTA_SEM_VENDA : null}>{tituloDaFila(c)}</Subtitulo>
      {linhas.length ? (
        <View {...web({ role: "list" })} style={{ gap: 6 }}>
          {linhas.map((f) => <Linha key={f.linha.id} f={f} rota={rotaDe(f.linha)} comparando={f.linha.id === comparando} onComparar={() => onComparar({ id: f.linha.id, nome: f.linha.nome })} />)}
        </View>
      ) : <Text style={sub()}>{lugar(c).semVenda}</Text>}
      {relatorio ? (
        <View style={{ flexDirection: "row", marginTop: 4 }}>
          <LinkDoDestino destino={relatorio} onOutraLoja={onOutraLoja} testID="comparar-ver-tudo"
            estilo={{ alignItems: "center", paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2 }}>
            <Text style={tx(14, C.ink, "600", SEM_QUEBRA)}>{relatorio.texto}</Text>
          </LinkDoDestino>
        </View>
      ) : null}
    </View>
  );
}
