// ============================================================
// Kits: o editor do kit (Perfumaria, fase 2, 18/12/2026)
//
// Visual: perfumaria.html, tela 4 ("montar kit de presente"), aprovada.
//   · topo: nome do kit, "Dá para montar N", "Montar na hora, no Caixa" /
//     "Kit pronto" e "Salvar kit";
//   · "O que vai no kit": Em estoque, Custo e Preço sozinho, com a
//     quantidade de cada item e a busca para pôr mais um;
//   · à esquerda "Custo total dos componentes", "Vendidos separados somam" e
//     "Ao vender, baixa do estoque"; à direita "Preço do kit (você decide)",
//     campo vazio que só a lojista preenche, e "Margem do kit com este preço".
// Kit pronto já salvo: "Montar kits" e "Desmontar", com a quantidade.
//
// Preço é sempre da lojista: o campo nasce vazio e nada sugere valor. Sem
// preço, "Salvar kit" avisa e não grava. No celular a tabela vira cartões.
// ============================================================
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { useLoteValidade } from "@/hooks/useLoteValidade";
import { validadesApi } from "@/services/validadesApi";
import { chaveDoVencido, mapaDoVencido } from "@/utils/vencidoNoCaixa";
import { useGravarKit, useKit } from "@/hooks/useKits";
import {
  MSG_QUANTIDADE, brl, camposDoKit, custoAusente, camposVazios, custoDoKit, daParaMontar, juntarItem, lerFormularioDoKit, lerPreco, lerQuantidade,
  avisoDoComponente, lerQuantosKits, margemDoKit, mensagemDoErro, num, pct, qtd, somaSeparados, textoDaBaixa, type CamposDoKit, type ItemNoEditor, type KitModo,
} from "@/utils/kits";
import { C, WEB, alvo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { AMBAR, Botao, Entrada, Rotulo } from "./pecas";
import { BuscaDeComponente } from "./BuscaDeComponente";

const COLUNAS = "minmax(0,1fr) 96px 110px 120px 140px 72px";
// Sem custo (quem não vê custo): sem a coluna Custo.
const COLUNAS_SEM_CUSTO = "minmax(0,1fr) 96px 110px 140px 72px";
export const TEXTO_BAIXA_DO_PRONTO = "Ao vender, sai o kit montado do estoque.";

function Selo({ children, testID }: { children: React.ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={{ paddingHorizontal: 12, minHeight: 30, borderRadius: 999, justifyContent: "center", backgroundColor: C.chip }}>
      <Text style={tx(13, C.ok, "700", { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" })}>{children}</Text>
    </View>
  );
}

function Escolha({ ligado, onPress, children, testID }: { ligado: boolean; onPress: () => void; children: string; testID: string }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: ligado }}
      onPress={onPress}
      style={({ hovered }: any) => ({
        minHeight: alvo(40), paddingHorizontal: 16, borderRadius: 999, justifyContent: "center",
        borderWidth: 1.5, borderColor: ligado ? C.selb : C.line2, backgroundColor: ligado ? C.sel : hovered ? C.d2 : "transparent",
      })}
    >
      <Text style={tx(14, ligado ? C.ink : C.ink2, ligado ? "700" : "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function CampoQuantidade({ item, aoMudar, testID }: { item: ItemNoEditor; aoMudar: (q: number) => void; testID: string }) {
  const [texto, setTexto] = useState(qtd(item.quantidade));
  useEffect(() => { setTexto(qtd(item.quantidade)); }, [item.quantidade]);
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={"Quantidade de " + item.nome}
      value={texto}
      keyboardType="decimal-pad"
      onChangeText={(t) => { setTexto(t); const q = lerQuantidade(t); if (q != null) aoMudar(q); }}
      onBlur={() => setTexto(qtd(item.quantidade))}
      style={[{
        width: 72, minHeight: alvo(36), paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: C.fldb,
        backgroundColor: C.fld, color: C.ink, fontSize: 15, textAlign: "right",
      } as any, WEB ? ({ fontFamily: tx(15).fontFamily, boxSizing: "border-box" } as any) : null]}
    />
  );
}

function LinhaDoTotal({ rotulo, valor, testID, ultimo, cor, grande }: { rotulo: string; valor: string; testID: string; ultimo?: boolean; cor?: string; grande?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, borderBottomWidth: ultimo ? 0 : 1, borderBottomColor: C.line }}>
      <Text style={tx(15, C.ink2, "400", { flex: 1 })}>{rotulo}</Text>
      <Text testID={testID} style={tx(grande ? 20 : 16, cor || C.ink, "700", { fontVariant: ["tabular-nums"], textAlign: "right", flexShrink: 1 })}>{valor}</Text>
    </View>
  );
}

export function EditorDoKit({ companyId, kitId: kitIdInicial, compacto, semCustoDaPermissao, aoVoltar }: {
  companyId: string; kitId: string | null; compacto: boolean; semCustoDaPermissao?: boolean; aoVoltar: () => void;
}) {
  const [kitId, setKitId] = useState<string | null>(kitIdInicial);
  const leitura = useKit(companyId, kitId);
  const { salvar, apagar, montar } = useGravarKit(companyId);
  const [campos, setCampos] = useState<CamposDoKit>(camposVazios());
  const [carregado, setCarregado] = useState(!kitIdInicial);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmaApagar, setConfirmaApagar] = useState(false);
  const [quantos, setQuantos] = useState("1");
  const [erroDaMontagem, setErroDaMontagem] = useState<string | null>(null);

  // O kit gravado chega: o editor mostra o que o servidor tem (o preço é o que a lojista já digitou).
  useEffect(() => {
    if (leitura.data && leitura.data.kit) {
      // O servidor manda os itens dentro do kit (kit.itens); aceita também fora.
      setCampos(camposDoKit(leitura.data.kit, leitura.data.itens || (leitura.data.kit as any)?.itens || []));
      setCarregado(true);
    }
  }, [leitura.data]);

  const custo = useMemo(() => custoDoKit(campos.itens), [campos.itens]);
  const separados = useMemo(() => somaSeparados(campos.itens), [campos.itens]);
  // 29/12/2026 (qa-pf-05): unidade vencida não conta. A mesma leitura do Caixa;
  // sem o controle de lote ligado, nenhuma chamada.
  const { ligado: comLote } = useLoteValidade();
  const vencidos = useQuery({
    queryKey: ["validades-caixa", companyId],
    queryFn: () => validadesApi.doCaixa(companyId),
    enabled: comLote && !!companyId,
    staleTime: 60000,
    refetchOnMount: "always",
    retry: 1,
  });
  const montaveis = useMemo(() => {
    const mapa = mapaDoVencido(comLote ? vencidos.data : null);
    return daParaMontar(campos.itens, (i) => Number(mapa.get(chaveDoVencido(i.product_id, i.variant_id))?.vencidas) || 0);
  }, [campos.itens, comLote, vencidos.data]);
  const preco = lerPreco(campos.preco);
  const margem = margemDoKit(preco, custo);
  const salvo = leitura.data && leitura.data.kit ? leitura.data.kit : null;
  // B1 (revisão do #1582): quem não vê custo não vê Custo, Custo total nem
  // Margem. Vale a permissão e também o kit que chega sem custo do servidor.
  const semCusto = !!semCustoDaPermissao || (!!salvo && custoAusente(salvo.custo));
  const colunas = semCusto ? COLUNAS_SEM_CUSTO : COLUNAS;

  const mudar = <K extends keyof CamposDoKit>(k: K, v: CamposDoKit[K]) => { setCampos((c) => ({ ...c, [k]: v })); setErro(null); };
  const mudarItem = (idx: number, q: number) => mudar("itens", campos.itens.map((i, n) => (n === idx ? { ...i, quantidade: q } : i)));
  const tirarItem = (idx: number) => mudar("itens", campos.itens.filter((_, n) => n !== idx));

  async function aoSalvar() {
    const lido = lerFormularioDoKit(campos);
    if (!lido.ok) { setErro(lido.erro); return; }
    setErro(null);
    try {
      const r = await salvar.mutateAsync({ id: kitId, corpo: lido.corpo });
      toast.success("Kit salvo.");
      const novoId = r && r.kit && r.kit.id ? String(r.kit.id) : null;
      if (!kitId && novoId) setKitId(novoId);
    } catch (e) {
      setErro(mensagemDoErro(e, "Não deu para salvar o kit agora. Tente de novo."));
    }
  }

  async function aoApagar() {
    if (!kitId) return;
    try {
      const r: any = await apagar.mutateAsync(kitId);
      // Kit com vendas o servidor só arquiva (some da lista, o histórico fica).
      toast.success(r && r.archived ? "Kit tirado da lista. As vendas dele continuam no histórico." : "Kit apagado.");
      aoVoltar();
    } catch (e) {
      setConfirmaApagar(false);
      setErro(mensagemDoErro(e, "Não deu para apagar o kit agora. Tente de novo."));
    }
  }

  async function aoMontar(desmontar: boolean) {
    if (!kitId) return;
    const n = lerQuantosKits(quantos);
    if (n == null) { setErroDaMontagem(MSG_QUANTIDADE); return; }
    setErroDaMontagem(null);
    try {
      await montar.mutateAsync({ id: kitId, quantidade: n, desmontar });
      toast.success(desmontar ? (n === 1 ? "1 kit desmontado." : n + " kits desmontados.") : (n === 1 ? "1 kit montado." : n + " kits montados."));
    } catch (e) {
      setErroDaMontagem(mensagemDoErro(e, desmontar ? "Não deu para desmontar agora. Tente de novo." : "Não deu para montar agora. Tente de novo."));
    }
  }

  if (kitId && !carregado) {
    if (leitura.isError) {
      return (
        <View testID="kit-falhou" style={[superficie("dry", 16), { marginTop: 18, padding: 18, gap: 12 }]}>
          <Text style={tx(15, C.ink2, "400")}>{mensagemDoErro(leitura.error, "Não deu para abrir o kit agora.")}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Botao onPress={aoVoltar} testID="kit-voltar">Voltar</Botao>
            <Botao onPress={() => { void leitura.refetch(); }} testID="kit-tentar">Tentar de novo</Botao>
          </View>
        </View>
      );
    }
    return <View style={{ paddingVertical: 48, alignItems: "center" }}><ActivityIndicator color={C.acc} /></View>;
  }

  const modoSalvo: KitModo | null = salvo ? (salvo.kit_modo === "pronto" ? "pronto" : "na_hora") : null;

  return (
    <View testID="kit-editor" style={{ marginTop: 14, gap: 18 }}>
      <Pressable testID="kit-voltar" accessibilityRole="link" onPress={aoVoltar} style={{ alignSelf: "flex-start", minHeight: alvo(32), justifyContent: "center" }}>
        <Text style={tx(14, C.acc, "700")}>‹ Kits</Text>
      </Pressable>

      {/* Topo da tela 4: nome, "Dá para montar N", o jeito de vender e "Salvar kit". */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <TextInput
          testID="kit-nome"
          accessibilityLabel="Nome do kit"
          value={campos.nome}
          onChangeText={(t) => mudar("nome", t)}
          placeholder="Nome do kit"
          placeholderTextColor={C.ink3}
          maxLength={120}
          style={[tx(compacto ? 24 : 28, C.ink, "800", { letterSpacing: -0.8 }), {
            flexGrow: 1, flexBasis: compacto ? "100%" : 260, minWidth: 0, minHeight: alvo(48), paddingHorizontal: 12, borderRadius: 14,
            borderWidth: 1, borderColor: C.line2, backgroundColor: "transparent",
          } as any]}
        />
        <Selo testID="kit-da-para-montar">{"Dá para montar " + qtd(montaveis)}</Selo>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <Escolha testID="kit-modo-na-hora" ligado={campos.kit_modo === "na_hora"} onPress={() => mudar("kit_modo", "na_hora")}>Montar na hora, no Caixa</Escolha>
          <Escolha testID="kit-modo-pronto" ligado={campos.kit_modo === "pronto"} onPress={() => mudar("kit_modo", "pronto")}>Kit pronto</Escolha>
        </View>
        <Botao primario onPress={() => { void aoSalvar(); }} desligado={salvar.isPending} testID="kit-salvar">Salvar kit</Botao>
      </View>

      {/* O que vai no kit */}
      <View style={[superficie("dry", 20), { padding: compacto ? 12 : 6, paddingHorizontal: compacto ? 12 : 18, gap: compacto ? 10 : 0 }]}>
        {!compacto ? (
          <View style={[{ minHeight: 44, alignItems: "center", borderBottomWidth: 1, borderBottomColor: C.line } as any, WEB ? ({ display: "grid", gridTemplateColumns: colunas, columnGap: 12 } as any) : { flexDirection: "row" }]}>
            <Rotulo>O que vai no kit</Rotulo>
            <Rotulo style={{ textAlign: "right" }}>Quantidade</Rotulo>
            <Rotulo style={{ textAlign: "right" }}>Em estoque</Rotulo>
            {semCusto ? null : <Rotulo style={{ textAlign: "right" }}>Custo</Rotulo>}
            <Rotulo style={{ textAlign: "right" }}>Preço sozinho</Rotulo>
            <View />
          </View>
        ) : (
          <Rotulo>O que vai no kit</Rotulo>
        )}

        {campos.itens.length === 0 ? (
          <Text testID="kit-sem-itens" style={tx(14, C.ink3, "400", { paddingVertical: 14 })}>Nenhum item ainda. Busque abaixo o produto ou a apresentação que vai no kit.</Text>
        ) : campos.itens.map((i, idx) => compacto ? (
          <View key={i.product_id + (i.variant_id || "")} testID={"kit-item-" + idx} style={[superficie("solid", 16), { padding: 14, gap: 10 }]}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={tx(15, C.ink, "700")}>{i.nome}</Text>
                {i.apresentacao ? <Text style={tx(13, C.ink3, "400")}>{i.apresentacao}</Text> : null}
                {avisoDoComponente(i) ? <Text testID={"kit-item-aviso-" + idx} style={tx(13, C.erro, "600")}>{avisoDoComponente(i)}</Text> : null}
              </View>
              <CampoQuantidade item={i} aoMudar={(q) => mudarItem(idx, q)} testID={"kit-item-qtd-" + idx} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
              <Text style={tx(13, C.ink2, "400", { fontVariant: ["tabular-nums"] })}>Em estoque <Text style={{ fontWeight: "700", color: C.ink }}>{qtd(i.estoque)}</Text></Text>
              {semCusto ? null : <Text style={tx(13, C.ink2, "400", { fontVariant: ["tabular-nums"] })}>Custo <Text style={{ fontWeight: "700", color: C.ink }}>{brl(i.custo)}</Text></Text>}
              <Text style={tx(13, C.ink2, "400", { fontVariant: ["tabular-nums"] })}>Preço sozinho <Text style={{ fontWeight: "700", color: C.ink }}>{brl(i.preco_sozinho)}</Text></Text>
            </View>
            <View style={{ flexDirection: "row" }}><Botao pequeno onPress={() => tirarItem(idx)} testID={"kit-item-tirar-" + idx} label={"Tirar " + i.nome + " do kit"}>Tirar</Botao></View>
          </View>
        ) : (
          <View
            key={i.product_id + (i.variant_id || "")}
            testID={"kit-item-" + idx}
            style={[{ minHeight: 56, alignItems: "center", borderBottomWidth: 1, borderBottomColor: C.line } as any, WEB ? ({ display: "grid", gridTemplateColumns: colunas, columnGap: 12 } as any) : { flexDirection: "row" }]}
          >
            <View style={{ minWidth: 0, paddingVertical: 8 }}>
              <Text style={tx(15, C.ink, "700")} numberOfLines={1}>{i.nome}</Text>
              {i.apresentacao ? <Text style={tx(13, C.ink3, "400")} numberOfLines={1}>{i.apresentacao}</Text> : null}
              {avisoDoComponente(i) ? <Text testID={"kit-item-aviso-" + idx} style={tx(13, C.erro, "600")}>{avisoDoComponente(i)}</Text> : null}
            </View>
            <View style={{ alignItems: "flex-end" }}><CampoQuantidade item={i} aoMudar={(q) => mudarItem(idx, q)} testID={"kit-item-qtd-" + idx} /></View>
            <Text style={tx(15, C.ink2, "400", { textAlign: "right", fontVariant: ["tabular-nums"] })}>{qtd(i.estoque)}</Text>
            {semCusto ? null : <Text style={tx(15, C.ink2, "400", { textAlign: "right", fontVariant: ["tabular-nums"] })}>{brl(i.custo)}</Text>}
            <Text style={tx(15, C.ink2, "400", { textAlign: "right", fontVariant: ["tabular-nums"] })}>{brl(i.preco_sozinho)}</Text>
            <View style={{ alignItems: "flex-end" }}><Botao pequeno onPress={() => tirarItem(idx)} testID={"kit-item-tirar-" + idx} label={"Tirar " + i.nome + " do kit"}>Tirar</Botao></View>
          </View>
        ))}

        <View style={{ paddingVertical: compacto ? 0 : 12 }}>
          <BuscaDeComponente companyId={companyId} kitId={kitId} aoAdicionar={(i) => mudar("itens", juntarItem(campos.itens, i))} />
        </View>
      </View>

      {/* As contas e o preço */}
      <View style={{ flexDirection: compacto ? "column" : "row", gap: 18 }}>
        <View style={[superficie("solid", 20), { flex: 1, paddingHorizontal: 22, paddingVertical: 8 }]}>
          {semCusto ? null : <LinhaDoTotal rotulo="Custo total dos componentes" valor={brl(custo)} testID="kit-custo" />}
          <LinhaDoTotal rotulo="Vendidos separados somam" valor={brl(separados)} testID="kit-separados" />
          {campos.kit_modo === "na_hora" ? (
            <LinhaDoTotal rotulo="Ao vender, baixa do estoque" valor={textoDaBaixa(campos.itens)} testID="kit-baixa" ultimo />
          ) : (
            <View style={{ minHeight: 48, justifyContent: "center" }}>
              <Text testID="kit-baixa-pronto" style={tx(15, C.ink2, "400")}>{TEXTO_BAIXA_DO_PRONTO}</Text>
            </View>
          )}
        </View>
        <View style={[superficie("solid", 20), { flex: 1, padding: 22, paddingBottom: 8, gap: 8 }]}>
          <Text style={tx(13, C.ink2, "700")}>Preço do kit (você decide)</Text>
          <Entrada
            testID="kit-preco"
            label="Preço do kit (você decide)"
            value={campos.preco}
            onChangeText={(t) => mudar("preco", t)}
            teclado="decimal-pad"
            maximo={14}
            estilo={{ minHeight: 56, fontSize: 24, fontWeight: "800", color: AMBAR }}
          />
          {semCusto ? null : (
            <LinhaDoTotal
              rotulo="Margem do kit com este preço"
              valor={pct(margem)}
              testID="kit-margem"
              ultimo
              grande
              cor={margem == null ? C.ink3 : margem < 0 ? C.erro : C.ok}
            />
          )}
        </View>
      </View>

      {erro ? <Text testID="kit-erro" style={tx(15, C.erro, "600")}>{erro}</Text> : null}

      {/* Kit pronto: montar antes e desmontar */}
      {campos.kit_modo === "pronto" ? (
        <View testID="kit-pronto" style={[superficie("dry", 20), { padding: 18, gap: 12 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <Text style={tx(17, C.ink, "700", { flex: 1, minWidth: 200 })}>Kits prontos</Text>
            {modoSalvo === "pronto" ? (
              <Text testID="kit-prontos-estoque" style={tx(15, C.ink2, "600", { fontVariant: ["tabular-nums"] })}>{qtd(num(salvo!.estoque)) + " em estoque"}</Text>
            ) : null}
          </View>
          {modoSalvo === "pronto" ? (
            <>
              <Text style={tx(14, C.ink2, "400")}>Montar tira os itens do estoque e põe o kit pronto. Desmontar devolve os itens.</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <Entrada testID="kit-quantos" label="Quantos kits" value={quantos} onChangeText={(t) => { setQuantos(t); setErroDaMontagem(null); }} teclado="number-pad" maximo={5} estilo={{ width: 90, textAlign: "right" }} />
                <Botao primario onPress={() => { void aoMontar(false); }} desligado={montar.isPending} testID="kit-montar">Montar kits</Botao>
                <Botao onPress={() => { void aoMontar(true); }} desligado={montar.isPending} testID="kit-desmontar">Desmontar</Botao>
                {montar.isPending ? <ActivityIndicator color={C.acc} /> : null}
              </View>
              {erroDaMontagem ? <Text testID="kit-erro-montagem" style={tx(14, C.erro, "600")}>{erroDaMontagem}</Text> : null}
            </>
          ) : (
            <Text testID="kit-pronto-salve" style={tx(14, C.ink2, "400")}>Salve o kit para montar os kits prontos.</Text>
          )}
        </View>
      ) : null}

      {kitId ? (
        confirmaApagar ? (
          <View testID="kit-confirma-apagar" style={[superficie("dry", 16), { padding: 14, gap: 10 }]}>
            <Text style={tx(15, C.ink, "600")}>Apagar este kit? Os produtos que vão nele continuam no estoque.</Text>
            <View style={{ flexDirection: "row", gap: 10, flexWrap: "wrap" }}>
              <Botao perigo onPress={() => { void aoApagar(); }} desligado={apagar.isPending} testID="kit-apagar-sim">Sim, apagar</Botao>
              <Botao onPress={() => setConfirmaApagar(false)} testID="kit-apagar-nao">Não</Botao>
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: "row" }}>
            <Botao perigo onPress={() => setConfirmaApagar(true)} testID="kit-apagar">Apagar kit</Botao>
          </View>
        )
      ) : null}
    </View>
  );
}
