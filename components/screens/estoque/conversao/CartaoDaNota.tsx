// ============================================================
// AURA. — Nota de material de construção: um item da nota (28/12/2026)
//
// Nome no lugar, situação, a frase da compra (CompraEVenda), preço de venda e
// estoque mínimo na medida de venda. Mockup: Matcon e Celular-Matcon.
// ============================================================
import { MAX_CODIGO_INTERNO, TEXTOS_CODIGO } from "@/utils/codigoInterno";
import { memo, useState, type ReactNode } from "react";
import { View, Text } from "react-native";
import { Campo, Elo, Moldura, Selo } from "../chegou/modelos/pecas";
import { C, MONO, WEB, t } from "../chegou/modelos/visualModelos";
import { brl, dinheiroDoTexto, dinheiroNoCampo, limparQuantidade, quantidadeDoTexto, quantidadeNoCampo } from "../chegou/modelos/vistaModelos";
import { CampoVivo, CompraEVenda, limparDinheiro } from "./CompraEVenda";
import { TC, unidadeDoMinimo } from "./textosConversao";
import { unidadeDoCampo, unidadeFechada, siglaDaCompra, ehEmbalagem } from "./conversao";
import type { EdicaoDaLinha, LinhaMatcon } from "./notaMatcon";

const PINTA_SO_NA_TELA: any = WEB ? { contentVisibility: "auto", containIntrinsicSize: "auto 270px" } : null;
const NU = { flex: undefined, height: 44, borderWidth: 0, backgroundColor: "transparent", fontSize: 16, textAlign: "right", paddingHorizontal: 0 };

function Caixa({ rotulo, falta, erro, children }: { rotulo: string; falta?: boolean; erro?: boolean; children: ReactNode }) {
  return (
    <Moldura estilo={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, height: 46, gap: 8, paddingHorizontal: 12, borderRadius: 11, borderWidth: falta || erro ? 1.5 : 1, borderColor: erro ? C.red : falta ? C.amber : C.line2 }}>
      <Text style={t(12.5, C.ink3, "600", { flex: 1, minWidth: 0 })}>{rotulo}</Text>
      {children}
    </Moldura>
  );
}

/** Lista de categorias da loja. Fora do navegador, só mostra. */
export function EscolhaDeCategoria({ valor, categorias, vazio, ao, rotulo, testID }: {
  valor: string; categorias: string[]; vazio: string; ao: (v: string) => void; rotulo: string; testID?: string;
}) {
  if (!WEB) return <Text style={t(13.5, C.ink)}>{valor || vazio}</Text>;
  return (
    <select
      value={valor} aria-label={rotulo} data-testid={testID} onChange={(e) => ao((e.target as any).value)}
      style={{ height: 44, minWidth: 0, maxWidth: "100%", flex: "1 1 160px", padding: "0 10px", borderRadius: 10, border: "1px solid " + C.line2, background: C.bg3, color: C.ink, fontSize: 14, fontFamily: "inherit" } as any}
    >
      <option value="">{vazio}</option>
      {valor && categorias.indexOf(valor) < 0 ? <option value={valor}>{valor}</option> : null}
      {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
    </select>
  );
}

type Props = {
  l: LinhaMatcon;
  mudar: (n: number, e: EdicaoDaLinha) => void;
  categorias: string[];
  comLote: boolean;
  /** 30/12/2026: o código interno já está em outro produto (null = tudo certo). */
  codigoRepetido?: string | null;
};

function CartaoDaNotaBase({ l, mudar, categorias, comLote, codigoRepetido }: Props) {
  const [detalhes, setDetalhes] = useState(false);
  const muda = (e: EdicaoDaLinha) => mudar(l.n, e);
  const id = "matcon-" + l.n;
  const fora = l.situacao === "fora";
  const convertida = l.conv.modo === "convertida";
  const pede = l.situacao === "pergunta" || l.situacao === "numero" || l.situacao === "quantidade";
  // "do metro" quando se vende na medida; "de cada rolo" quando é a embalagem.
  const fechada = unidadeFechada(l.compra);
  const rotuloDoPreco = convertida ? TC.precoDaMedida(l.conv.medida)
    : ehEmbalagem(l.compra) || siglaDaCompra(l.compra) === "un" ? TC.precoDeCada(l.compra) : TC.precoDaMedida(fechada);

  return (
    <View
      testID={id}
      style={[{ borderRadius: 16, borderWidth: 1.5, borderColor: pede ? C.amber : C.cel, backgroundColor: C.card, padding: 14, gap: 10, opacity: fora ? 0.75 : 1 }, PINTA_SO_NA_TELA] as any}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0, gap: 2 }}>
          <Campo
            valor={l.nome} ao={(nome) => muda({ nome })} rotulo={TC.nome} placeholder={TC.nomeVazio} noLugar obrigatorio testID={id + "-nome"}
            estilo={{ width: "100%", height: 44, paddingHorizontal: 8, marginLeft: -9, borderRadius: 10, fontSize: 15.5, fontWeight: "700" }}
          />
          <Text style={[t(11.5, C.ink3, "400", { overflowWrap: "anywhere" }), MONO]}>{TC.naNota(l.item.descricao)}</Text>
        </View>
        <Selo texto={l.produto ? TC.jaNaLoja : TC.produtoNovo} tom={l.produto ? "neutro" : "violeta"} />
        <Selo texto={TC.situacao[l.situacao]} tom={l.situacao === "ok" ? "verde" : fora ? "apagado" : "ambar"} testID={id + "-situacao"} />
      </View>

      {fora ? (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <Text style={t(13, C.ink2, "600", { flexGrow: 1, flexShrink: 1, flexBasis: 200 })}>{TC.ficaDeFora}</Text>
          <Elo texto={TC.trazerDeVolta} ao={() => muda({ fora: false })} altura={44} testID={id + "-voltar"} />
        </View>
      ) : (
        <>
          <CompraEVenda
            chave={l.n} testID={id} descricao={l.item.descricao}
            compra={l.compra} aoCompra={(compra) => muda({ compra })}
            quantidade={l.quantidade} aoQuantidade={(quantidade) => muda({ quantidade })}
            valor={l.valor} aoValor={(valor) => muda({ valor })} total={l.totalDaNota}
            conv={l.conv} aoConv={(conv) => muda({ conv })} sugestao={l.sugestao}
            medidaDoProduto={l.produto ? l.conv.medida : null} estoqueAtual={l.produto ? Number(l.produto.stock) || 0 : null}
          />

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {l.produto && l.preco ? (
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, minHeight: 46, justifyContent: "center", paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.bg4 }}>
                <Text style={t(13, C.ink2)}>{TC.voceVende(brl(l.preco), l.conv.medida)}</Text>
              </View>
            ) : l.produto ? null : (
              <Caixa rotulo={rotuloDoPreco} falta={l.situacao === "preco"}>
                <CampoVivo
                  valor={dinheiroNoCampo(l.preco)} ao={(x) => muda({ preco: dinheiroDoTexto(x) })} limpar={limparDinheiro} numerico placeholder="0,00"
                  rotulo={rotuloDoPreco} estilo={[MONO, NU, { width: 88 }]} testID={id + "-preco"}
                />
              </Caixa>
            )}
            {l.produto ? null : (
              <Caixa rotulo={TEXTOS_CODIGO.rotulo} erro={!!codigoRepetido}>
                <CampoVivo
                  valor={l.codigo} ao={(codigo) => muda({ codigo })} limpar={(x) => x.slice(0, MAX_CODIGO_INTERNO)} placeholder={TEXTOS_CODIGO.vazio}
                  rotulo={TEXTOS_CODIGO.rotuloDe(l.nome || l.item.descricao)} estilo={[MONO, NU, { width: 120, fontSize: 14 }]} testID={id + "-codigo-interno"}
                />
              </Caixa>
            )}
            <Caixa rotulo={TC.minimo}>
              <CampoVivo
                valor={quantidadeNoCampo(l.minimo)} ao={(x) => muda({ minimo: x.trim() ? quantidadeDoTexto(x) : 0 })} limpar={limparQuantidade} numerico placeholder="0"
                rotulo={TC.minimo} estilo={[MONO, NU, { width: 64 }]} testID={id + "-minimo"}
              />
              <Text style={t(12.5, C.ink3)}>{l.produto ? unidadeDoCampo(l.unidade) : unidadeDoMinimo(l.compra, l.conv.medida, convertida)}</Text>
            </Caixa>
          </View>

          {codigoRepetido && !l.produto ? (
            <Text accessibilityRole="alert" style={t(12.5, C.redT, "600", { lineHeight: 18 })} testID={id + "-codigo-repetido"}>{codigoRepetido}</Text>
          ) : null}

          {comLote ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Caixa rotulo={TC.lote}>
                <CampoVivo valor={l.lote} ao={(lote) => muda({ lote })} limpar={(x) => x.slice(0, 20)} placeholder="27B" rotulo={TC.lote} estilo={[NU, { width: 96 }]} testID={"danfe-lote-" + l.n} />
              </Caixa>
              <Caixa rotulo={TC.bitola}>
                <CampoVivo valor={l.bitola} ao={(bitola) => muda({ bitola })} limpar={(x) => x.slice(0, 10)} placeholder="03" rotulo={TC.bitola} estilo={[NU, { width: 64 }]} testID={"danfe-bitola-" + l.n} />
              </Caixa>
            </View>
          ) : null}

          {detalhes && !l.produto ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <Text style={t(12.5, C.ink3, "600")}>{TC.categoria}</Text>
                <EscolhaDeCategoria valor={l.categoria} categorias={categorias} vazio={TC.semCategoria} ao={(categoria) => muda({ categoria })} rotulo={TC.categoria} testID={id + "-categoria"} />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Caixa rotulo={TC.cor}>
                  <CampoVivo valor={l.cor} ao={(cor) => muda({ cor })} rotulo={TC.cor} estilo={[NU, { width: 120 }]} testID={id + "-cor"} />
                </Caixa>
                <Caixa rotulo={TC.ncm}>
                  <CampoVivo valor={l.ncm} ao={(ncm) => muda({ ncm })} limpar={(x) => x.replace(/\D/g, "").slice(0, 8)} numerico rotulo={TC.ncm} estilo={[MONO, NU, { width: 96 }]} testID={id + "-ncm"} />
                </Caixa>
              </View>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18 } as any}>
            {l.produto ? null : <Elo texto={detalhes ? TC.menosDetalhes : TC.maisDetalhes} ao={() => setDetalhes(!detalhes)} expandido={detalhes} altura={44} testID={id + "-detalhes"} />}
            {l.produto ? <Elo texto={TC.eOutroProduto} ao={() => muda({ novo: true, conv: undefined, nome: undefined, minimo: undefined })} altura={44} testID={id + "-outro"} /> : null}
            {l.recusado ? <Elo texto={TC.eEsteProduto} ao={() => muda({ novo: false, conv: undefined, nome: undefined, minimo: undefined })} altura={44} testID={id + "-este"} /> : null}
            <Elo texto={TC.deixarDeFora} ao={() => muda({ fora: true })} altura={44} testID={id + "-fora"} />
          </View>
        </>
      )}
    </View>
  );
}

export const CartaoDaNota = memo(CartaoDaNotaBase);
