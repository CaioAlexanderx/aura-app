// "Quem comprou" e "Quem vendeu", cada um com as vendas para abrir.
import { Pressable, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { numero } from "@/components/painel-vidro/pecas";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import type { HistoricoDoProduto, VendaCurta } from "./tipos";
import type { PessoaDaLista } from "./useHistoricoDoProduto";
import { destinoDaVenda, destinoDoCliente, eloDaVenda, type Destino, type Portas } from "./regras/linhas";
import { MAX_CLIENTES, SEM_VENDEDOR, fraseSemCliente, larguraDaBarra } from "./regras/pessoasEGrade";
import { brl, pecas } from "./regras/textos";
import { CartaoHist, LinkDoDestino, SUBLINHADO, Titulo, mini, sub } from "./pecas";

type Comum = { dados: HistoricoDoProduto; portas: Portas; celular: boolean; onOutraLoja: (d: Destino) => void;
  /** "Ver todas": mostra só as vendas desta pessoa na lista de cima. */
  onVendasDe: (p: PessoaDaLista) => void;
};

function Vendas({ vendas, total, portas, onOutraLoja, onTodas }: {
  vendas: VendaCurta[]; total: number; portas: Portas; onOutraLoja: (d: Destino) => void; onTodas: () => void;
}) {
  const texto = (v: VendaCurta) => {
    const e = eloDaVenda(v);
    const link = portas.vendas && !!v.id;
    return (
      <Text style={tx(13, link ? Colors.violet3 : C.ink2, "600", { lineHeight: 18 })}>
        <Text style={link ? SUBLINHADO : undefined}>{e.texto}</Text>
        <Text style={{ color: C.ink3, fontWeight: "500", fontSize: 12.5 }}>{" · " + e.dia}</Text>
      </Text>
    );
  };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14 }}>
      {vendas.map((v) => portas.vendas
        ? <LinkVenda key={v.id} v={v} onOutraLoja={onOutraLoja}>{texto(v)}</LinkVenda>
        : <View key={v.id} style={{ minHeight: 28, justifyContent: "center" }}>{texto(v)}</View>)}
      {total > vendas.length ? (
        <Pressable onPress={onTodas} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={tx(13, Colors.violet3, "700")}>{"Ver todas (" + total + ")"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
function LinkVenda({ v, onOutraLoja, children }: { v: VendaCurta; onOutraLoja: (d: Destino) => void; children: any }) {
  return <LinkDoDestino destino={destinoDaVenda(v.id, v.loja)} aria={eloDaVenda(v).aria} onOutraLoja={onOutraLoja} testID={"abrir-venda-" + v.id}>{children}</LinkDoDestino>;
}

export function QuemComprou({ dados, portas, celular, onOutraLoja, onVendasDe }: Comum) {
  if (!dados.compraram) return null;
  const { semCliente } = dados.compraram;
  const lista = dados.compraram.lista.slice(0, MAX_CLIENTES);
  const u = dados.produto.unidade;
  return (
    <CartaoHist rotulo="Quem comprou" celular={celular} base={300} gap={8} testID="historico-compraram">
      <View style={{ marginBottom: celular ? 0 : 4 }}><Titulo>Quem comprou</Titulo></View>
      {lista.map((c) => (
        <View key={c.id} style={{ paddingTop: 4, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start" }}>
              {portas.clientes
                ? <LinkDoDestino destino={destinoDoCliente(c.id, c.vendas[0]?.loja || null, c.nome)} aria={"Abrir o cadastro de " + c.nome} onOutraLoja={onOutraLoja}><Text numberOfLines={1} style={tx(14, C.ink, "700")}>{c.nome}</Text></LinkDoDestino>
                : <Text numberOfLines={1} style={tx(14, C.ink, "700")}>{c.nome}</Text>}
            </View>
            <Text style={numero(14, 18)}>{pecas(c.pecas, u)}</Text>
          </View>
          <Vendas vendas={c.vendas} total={c.total} portas={portas} onOutraLoja={onOutraLoja} onTodas={() => onVendasDe({ tipo: "cliente", chave: c.id, texto: "Vendas para " + c.nome })} />
        </View>
      ))}
      {!lista.length ? <Text style={sub()}>Nenhuma venda com cliente identificado neste período.</Text> : null}
      {semCliente ? (
        <View style={{ paddingTop: 6 }} testID="historico-sem-cliente">
          <Text style={mini()}>{fraseSemCliente(semCliente, u)}</Text>
          <Vendas vendas={semCliente.vendas} total={semCliente.total} portas={portas} onOutraLoja={onOutraLoja} onTodas={() => onVendasDe({ tipo: "cliente", chave: "sem", texto: "Vendas sem cliente identificado" })} />
        </View>
      ) : null}
    </CartaoHist>
  );
}

export function QuemVendeu({ dados, portas, celular, onOutraLoja, onVendasDe }: Comum) {
  const { m } = useValoresOcultos();
  const u = dados.produto.unidade;
  const total = dados.venderam.reduce((s, v) => s + Math.max(v.pecas, 0), 0);
  return (
    <CartaoHist rotulo="Quem vendeu" celular={celular} base={300} testID="historico-venderam">
      <Titulo>Quem vendeu</Titulo>
      {dados.venderam.map((v) => (
        <View key={v.chave} style={{ gap: 5 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
            <Text style={tx(14, C.ink, "700", { flex: 1, minWidth: 0 })}>{v.nome || SEM_VENDEDOR}</Text>
            <Text style={numero(14, 18)}>{pecas(v.pecas, u)}</Text>
            <Text style={mini(C.ink3, "400", { minWidth: 84, textAlign: "right" })}>{m(brl(v.faturamento))}</Text>
          </View>
          <View {...(WEB ? ({ "aria-hidden": true } as any) : null)} style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}>
            <View style={{ width: (larguraDaBarra(v.pecas, total) + "%") as any, height: "100%", borderRadius: 3, backgroundColor: C.acc2 }} />
          </View>
          <Vendas vendas={v.vendas} total={v.total} portas={portas} onOutraLoja={onOutraLoja} onTodas={() => onVendasDe({ tipo: "vendedor", chave: v.chave, texto: v.nome ? "Vendas de " + v.nome : "Vendas sem vendedor" })} />
        </View>
      ))}
      {!dados.venderam.length ? <Text style={sub()}>Nenhuma venda neste período.</Text> : null}
    </CartaoHist>
  );
}
