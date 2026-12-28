// ============================================================
// AURA. — Repor estoque: o cartão de um fornecedor (28/12/2026)
//
// Um cartão = um pedido de uma loja. Estados do mockup: a pedir, sem
// fornecedor, "Você enviou o pedido?" e já pedido.
// ============================================================
import { useState } from "react";
import { Text, View } from "react-native";
import type { ItemDoRepor } from "@/services/reporApi";
import { maskPhone } from "@/utils/masks";
import { C, MONO, PINTA_SO_NA_TELA, t } from "../chegou/modelos/visualModelos";
import { Campo, Moldura, Recado, Selo } from "../chegou/modelos/pecas";
import { TR } from "./textosRepor";
import { diaDoEnvio, foneValido, itensDoPedido, quantidadeDe, type Cartao, type Quantidades } from "./reporRegras";
import { BotaoCheio, BotaoLinha } from "./pecasRepor";
import { LinhaDoRepor } from "./LinhaDoRepor";
import { EscolherFornecedor } from "./EscolherFornecedor";

type Props = {
  cartao: Cartao;
  /** "Todas as lojas": o nome da loja vai na linha de baixo. */
  mostrarLoja: boolean;
  podeEditar: boolean;
  quantidades: Quantidades;
  perguntando: boolean;
  ocupado: boolean;
  erro: string | null;
  aoMudarQuantidade: (c: Cartao, i: ItemDoRepor, n: number) => void;
  aoVer: (c: Cartao) => void;
  aoCopiar: (c: Cartao) => void;
  aoResponder: (c: Cartao, enviou: boolean) => void;
  aoDesfazer: (c: Cartao) => void;
  aoFone: (c: Cartao, fone: string) => void;
  aoFornecedor: (c: Cartao, productIds: string[], supplierId: string) => void;
  aoOutroFornecedor: (c: Cartao, productIds: string[]) => void;
  aoAvisar: (nota: string) => void;
};

export function CartaoDoRepor(p: Props) {
  const { cartao: c, podeEditar } = p;
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const f = c.fornecedor;
  const sem = !f;
  const pedido = c.pedido;
  const temFone = !!f && foneValido(f.whatsapp);
  const produtos = [...new Set(c.itens.map((i) => i.product_id))];
  const varios = sem && produtos.length > 1;
  const escolhidos = varios ? produtos.filter((id) => marcados[id]) : produtos;
  const temQuantidade = itensDoPedido(c, p.quantidades).length > 0;

  function comEscolhidos(fazer: (ids: string[]) => void) {
    if (!escolhidos.length) { p.aoAvisar(TR.marqueUm); return; }
    fazer(escolhidos);
  }

  let enviado = "";
  if (pedido) {
    const dia = diaDoEnvio(pedido.enviado_em);
    enviado = pedido.origem === "matcon" && pedido.numero ? TR.pedidoDeCompras(pedido.numero) : dia ? TR.enviadoEm(dia) : TR.enviadoHoje;
  }

  return (
    <View
      nativeID={"repor-cartao-" + c.id} testID={"repor-cartao-" + c.id}
      style={[{ borderRadius: 16, borderWidth: 1.5, borderColor: sem ? C.amber : pedido ? C.green : C.cel, backgroundColor: C.card }, PINTA_SO_NA_TELA]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", paddingTop: 14, paddingHorizontal: 14, paddingBottom: 10 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 2 } as any}>
          <Text accessibilityRole="header" {...({ "aria-level": 2 } as any)} style={t(15.5, C.ink, "700", { lineHeight: 20 })}>{f ? f.nome : TR.semFornecedor}</Text>
          <Text style={t(12, C.ink3)}>
            {(p.mostrarLoja ? c.loja.nome + " · " : "") + TR.itens(c.itens.length)
              + (sem ? TR.subSemFornecedor : temFone ? TR.subComFone(maskPhone(f!.whatsapp!)) : pedido ? "" : TR.subSemFone)}
          </Text>
        </View>
        {pedido ? <Selo texto={TR.jaPedido} tom="verde" /> : null}
      </View>

      {sem && podeEditar ? (
        <EscolherFornecedor
          companyId={c.loja.company_id} varios={varios} ocupado={p.ocupado}
          todosMarcados={escolhidos.length === produtos.length}
          aoMarcarTodos={() => setMarcados(escolhidos.length === produtos.length ? {} : Object.fromEntries(produtos.map((id) => [id, true])))}
          aoEscolher={(sid) => comEscolhidos((ids) => p.aoFornecedor(c, ids, sid))}
          aoOutro={() => comEscolhidos((ids) => p.aoOutroFornecedor(c, ids))}
        />
      ) : null}

      {c.itens.map((i) => (
        <LinhaDoRepor
          key={i.chave} item={i} quantidade={quantidadeDe(p.quantidades, c, i)} jaPedido={!!pedido}
          aoMudar={!pedido && podeEditar ? (item, n) => p.aoMudarQuantidade(c, item, n) : null}
          marcado={!!marcados[i.product_id]}
          aoMarcar={varios && podeEditar ? (id) => setMarcados((m) => ({ ...m, [id]: !m[id] })) : null}
        />
      ))}

      {f && f.id && !temFone && !pedido && podeEditar ? (
        <Moldura estilo={{ marginTop: 4, marginHorizontal: 14, gap: 8, height: 46, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1.5, borderColor: C.amber }}>
          <Text style={t(12.5, C.ink3, "600", { flexShrink: 0 })}>{TR.foneRotulo}</Text>
          <Campo
            rotulo={TR.foneRotulo} placeholder={TR.foneExemplo} valor={maskPhone(f.whatsapp || "")} limpar={maskPhone} numerico
            testID={"repor-fone-" + c.id} ao={(x) => p.aoFone(c, x)} estilo={[{ flex: 1, height: 44, textAlign: "right", fontSize: 14.5 }, MONO]}
          />
        </Moldura>
      ) : null}

      {p.erro ? <View style={{ marginTop: 10, marginHorizontal: 14 }}><Recado texto={p.erro} testID={"repor-erro-" + c.id} /></View> : null}

      {!sem && !pedido && podeEditar && !p.perguntando ? (
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14 }}>
          <BotaoCheio
            texto={temFone ? TR.verPeloWhatsApp : TR.verOPedido} ao={() => p.aoVer(c)} altura={46} tam={14} apagado={!temQuantidade}
            estilo={{ flexGrow: 2, flexShrink: 1, flexBasis: 200 }} testID={"repor-ver-" + c.id}
          />
          <BotaoLinha texto={TR.copiar} ao={() => p.aoCopiar(c)} altura={46} estilo={{ flexGrow: 1, flexShrink: 1, flexBasis: 110 }} testID={"repor-copiar-" + c.id} />
        </View>
      ) : null}

      {p.perguntando && !pedido ? (
        <View
          {...({ role: "group" } as any)} accessibilityLabel={TR.enviouRotulo} nativeID={"repor-pergunta-" + c.id} testID={"repor-pergunta-" + c.id}
          style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14, borderTopWidth: 1, borderTopColor: C.cel }}
        >
          <Text style={t(13.5, C.ink, "700", { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0 })}>{TR.enviou}</Text>
          {/* No celular a pergunta fica em cima e os dois dividem a linha. */}
          <View style={{ flexDirection: "row", gap: 8, flexGrow: 1, flexShrink: 1, flexBasis: 240, maxWidth: "100%" }}>
            <BotaoCheio texto={TR.simEnviei} ao={() => p.aoResponder(c, true)} ocupado={p.ocupado} estilo={{ flex: 1 }} testID={"repor-sim-" + c.id} />
            <BotaoLinha texto={TR.aindaNao} ao={() => p.aoResponder(c, false)} ocupado={p.ocupado} estilo={{ flex: 1 }} testID={"repor-nao-" + c.id} />
          </View>
        </View>
      ) : null}

      {pedido ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", paddingTop: 12, paddingHorizontal: 14, paddingBottom: 14, borderTopWidth: 1, borderTopColor: C.cel }}>
          <Text style={t(12.5, C.ink2, "400", { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, lineHeight: 18 })}>{enviado}</Text>
          {pedido.pode_desfazer && podeEditar ? (
            <BotaoLinha texto={TR.desfazer} ao={() => p.aoDesfazer(c)} ocupado={p.ocupado} cor={C.violet3} peso="700" tam={13} fundo={C.bg3} testID={"repor-desfazer-" + c.id} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
