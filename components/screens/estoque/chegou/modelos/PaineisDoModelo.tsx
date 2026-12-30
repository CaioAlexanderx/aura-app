// ============================================================
// AURA. — Nota com cores e tamanhos: os painéis do modelo (28/12/2026)
//
// Ajustar a leitura, separar, juntar e ligar a um produto. No computador o
// painel abre dentro do cartão; no celular, numa folha de baixo.
// ============================================================
import { useMemo, useState, type ReactNode } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { fmtQty } from "@/utils/matconUnits";
import { buscarProdutos, type ProdutoDaLoja } from "../chegouRegras";
import { TEXTOS_CHEGOU as T } from "../textosChegou";
import { TM } from "./textosModelos";
import { C, MONO, t } from "./visualModelos";
import { Botao, Elo, Folha, Opcao, Traco } from "./pecas";
import { brl, daLoja, subtitulo } from "./vistaModelos";
import { corETamanhoLidos, podeLigar } from "./editar";
import type { AcaoDoModelo, Modelo, Papel, Pedaco, ProdutoComGrade } from "./tipos";

export type TipoDePainel = "ler" | "separar" | "juntar" | "ligar" | "cor";

export const COR_DO_PAPEL: Record<Papel, { fundo: string; cor: string; linha: string; tracejado?: boolean }> = {
  nome: { fundo: C.bg4, cor: C.ink, linha: C.line },
  tamanho: { fundo: C.violetD, cor: C.violet3, linha: C.line2 },
  cor: { fundo: C.greenD, cor: C.greenT, linha: C.green },
  codigo: { fundo: "transparent", cor: C.ink3, linha: C.line2, tracejado: true },
  ignorar: { fundo: "transparent", cor: C.ink3, linha: C.line2, tracejado: true },
};
const PAPEIS: Papel[] = ["nome", "tamanho", "cor", "codigo"];

/** Os pedaços da linha, só para ler. */
export function PedacosDaLeitura({ leitura }: { leitura: Pedaco[] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {leitura.map((k, i) => {
        const v = COR_DO_PAPEL[k.papel] || COR_DO_PAPEL.codigo;
        return (
          <View key={i} style={{ gap: 1, maxWidth: "100%", paddingVertical: 5, paddingHorizontal: 9, borderRadius: 9, backgroundColor: v.fundo, borderWidth: 1, borderStyle: v.tracejado ? "dashed" : "solid", borderColor: v.linha }}>
            <Text style={[t(12, v.cor, "400", { overflowWrap: "anywhere" }), MONO]}>{k.texto}</Text>
            <Text style={t(11, v.cor, "700")}>{TM.papel[k.papel] || TM.papel.codigo}</Text>
          </View>
        );
      })}
    </View>
  );
}

function Moldura({ estreito, titulo, apoio, okTexto, ok, travado, fechar, children, testID }: {
  estreito: boolean; titulo: string; apoio?: string | null; okTexto?: string; ok?: () => void; travado?: boolean; fechar: () => void; children: ReactNode; testID: string;
}) {
  if (estreito) {
    return (
      <Folha
        titulo={titulo} onFechar={fechar}
        rodape={
          <>
            {apoio ? <Text style={t(12, C.ink3, "400", { lineHeight: 17 })}>{apoio}</Text> : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Botao texto={TM.cancelar} ao={fechar} altura={48} estilo={{ flex: 1, borderRadius: 12 }} estiloTexto={{ fontSize: 14 }} testID={testID + "-cancelar"} />
              {ok ? (
                <Botao texto={okTexto} ao={ok} travado={travado} altura={48} estilo={{ flex: 1.4, borderRadius: 12, borderWidth: 1.5, borderColor: C.violet3, backgroundColor: C.violetD }} estiloTexto={{ fontSize: 14, fontWeight: "700" }} testID={testID + "-ok"} />
              ) : null}
            </View>
          </>
        }
      >
        <View style={{ gap: 12 }} testID={testID}>{children}</View>
      </Folha>
    );
  }
  return (
    <View style={{ padding: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.violet, backgroundColor: C.violetD, gap: 10 }} testID={testID}>
      <Text style={t(14, C.ink, "700")}>{titulo}</Text>
      {children}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <Text style={t(12, C.ink3, "400", { lineHeight: 17, flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0 })}>{apoio || ""}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Botao texto={TM.cancelar} ao={fechar} altura={40} tipo="cheio" testID={testID + "-cancelar"} />
          {ok ? <Botao texto={okTexto} ao={ok} travado={travado} altura={40} tipo="destaque" estilo={{ paddingHorizontal: 16 }} testID={testID + "-ok"} /> : null}
        </View>
      </View>
    </View>
  );
}

type Comum = { m: Modelo; estreito: boolean; aoMudar: (a: AcaoDoModelo) => void; fechar: () => void };

export function PainelDeLer({ m, estreito, fornecedor, aoMudar, fechar }: Comum & { fornecedor: string }) {
  const [pedacos, setPedacos] = useState<Pedaco[]>(() => m.leitura.map((k) => ({ ...k })));
  const [sel, setSel] = useState(0);
  const atual = pedacos[sel];
  const mudou = pedacos.some((k, i) => k.papel !== m.leitura[i].papel);
  const usar = () => {
    if (mudou) aoMudar({ tipo: "ajustarLeitura", modeloId: m.id, leitura: pedacos });
    fechar();
  };
  return (
    <Moldura
      estreito={estreito} titulo={estreito ? TM.ajustarTituloCelular : TM.ajustarTitulo} apoio={TM.ajustarApoio(fornecedor)}
      okTexto={TM.usarLeitura} ok={usar} fechar={fechar} testID={"modelo-" + m.id + "-ler"}
    >
      {estreito ? <Text style={t(12.5, C.ink2, "600")}>{TM.ajustarToque}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: estreito ? 8 : 6 }}>
        {pedacos.map((k, i) => {
          const v = COR_DO_PAPEL[k.papel] || COR_DO_PAPEL.codigo;
          const on = i === sel;
          return (
            <Pressable
              key={i} onPress={() => setSel(i)} accessibilityRole="button" testID={"modelo-" + m.id + "-pedaco-" + i} {...({ "aria-pressed": on } as any)}
              style={{ maxWidth: "100%", minHeight: estreito ? 46 : 44, justifyContent: "center", gap: 1, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, borderWidth: 2, borderColor: on ? C.violet : "transparent", backgroundColor: on ? C.bg3 : v.fundo }}
            >
              <Text style={estreito ? t(13, v.cor, "700", { overflowWrap: "anywhere" }) : [t(12.5, v.cor, "400", { overflowWrap: "anywhere" }), MONO]}>{k.texto}</Text>
              <Text style={t(11, v.cor, estreito ? "600" : "700")}>{TM.papel[k.papel] || TM.papel.codigo}</Text>
            </Pressable>
          );
        })}
      </View>
      {atual ? (
        <View {...({ role: "group" } as any)} accessibilityLabel={TM.estePedacoE} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: estreito ? 8 : 6 }}>
          <Text style={t(12.5, C.ink2, "600", estreito ? { width: "100%" } : null)}>{TM.pedacoE(atual.texto)}</Text>
          {PAPEIS.map((r) => (
            <Opcao
              key={r} texto={TM.papelOpcao[r]} tam={12.5} ligada={atual.papel === r || (r === "codigo" && atual.papel === "ignorar")}
              ao={() => setPedacos((ps) => ps.map((k, i) => (i === sel ? { ...k, papel: r } : k)))}
              estilo={{ height: estreito ? 46 : 36, paddingHorizontal: 12, borderRadius: estreito ? 11 : 99 }} testID={"modelo-" + m.id + "-papel-" + r}
            />
          ))}
        </View>
      ) : null}
    </Moldura>
  );
}

export function PainelDeSeparar({ m, estreito, aoMudar, fechar }: Comum) {
  // Um dos dois: tamanhos ou cores.
  const [qual, setQual] = useState<"tamanhos" | "cores">("tamanhos");
  const [vals, setVals] = useState<string[]>([]);
  const total = qual === "tamanhos" ? m.tamanhos.length : m.cores.length;
  const pode = vals.length > 0 && vals.length < total;
  const tocar = (q: "tamanhos" | "cores", v: string) => {
    if (q !== qual) { setQual(q); setVals([v]); return; }
    setVals((xs) => (xs.includes(v) ? xs.filter((x) => x !== v) : xs.concat(v)));
  };
  const altura = estreito ? 46 : 36;
  const linha = (q: "tamanhos" | "cores", rotulo: string, itens: Array<{ id: string; nome: string }>) =>
    itens.length > 1 ? (
      <View {...({ role: "group" } as any)} accessibilityLabel={rotulo} style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: estreito ? 8 : 6 }}>
        <Text style={t(12.5, C.ink2, "600", { width: estreito ? "100%" : 76 })}>{rotulo}</Text>
        {itens.map((x) => (
          <Opcao key={x.id} texto={x.nome} ligada={qual === q && vals.includes(x.id)} ao={() => tocar(q, x.id)} estilo={{ height: altura, minWidth: estreito ? 46 : 40, paddingHorizontal: 12 }} testID={"modelo-" + m.id + "-sai-" + x.id} />
        ))}
      </View>
    ) : null;
  return (
    <Moldura
      estreito={estreito} titulo={TM.separarTitulo} apoio={TM.separarApoio} okTexto={TM.separar} travado={!pode} fechar={fechar} testID={"modelo-" + m.id + "-separar"}
      ok={() => {
        const ordem = qual === "tamanhos" ? m.tamanhos : m.cores.map((c) => c.id);
        const saem = ordem.filter((x) => vals.includes(x));
        aoMudar(qual === "tamanhos" ? { tipo: "separar", modeloId: m.id, tamanhos: saem } : { tipo: "separar", modeloId: m.id, cores: saem });
        fechar();
      }}
    >
      {linha("tamanhos", TM.tamanhosRotulo, m.tamanhos.map((x) => ({ id: x, nome: x })))}
      {linha("cores", TM.coresRotulo, m.cores)}
    </Moldura>
  );
}

export function PainelDeJuntar({ m, estreito, outros, aoMudar, fechar }: Comum & { outros: Modelo[] }) {
  const [alvo, setAlvo] = useState<string | null>(null);
  return (
    <Moldura
      estreito={estreito} titulo={TM.juntarTitulo} apoio={outros.length ? TM.juntarApoio : null} okTexto={TM.juntar} travado={!alvo} fechar={fechar}
      testID={"modelo-" + m.id + "-juntar"}
      ok={outros.length ? () => { if (alvo) aoMudar({ tipo: "juntar", modeloId: m.id, comModeloId: alvo }); fechar(); } : undefined}
    >
      {outros.length ? (
        <View {...({ role: "group" } as any)} accessibilityLabel={TM.modelosDaNota} style={{ gap: 6 }}>
          {outros.map((o) => (
            <Pressable
              key={o.id} onPress={() => setAlvo(o.id)} accessibilityRole="button" testID={"modelo-" + m.id + "-com-" + o.id} {...({ "aria-pressed": alvo === o.id } as any)}
              style={{ minHeight: estreito ? 46 : 44, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1.5, borderColor: alvo === o.id ? C.violet : C.line2, backgroundColor: alvo === o.id ? C.bg3 : "transparent", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}
            >
              <Text style={t(13, C.ink, "700", { flexShrink: 1 })}>{o.nome}</Text>
              <Text style={t(12, C.ink3)}>{subtitulo(o, false).split(" · ").slice(0, -1).join(" · ")}</Text>
            </Pressable>
          ))}
        </View>
      ) : <Text style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{TM.juntarVazio}</Text>}
    </Moldura>
  );
}

/** "Dar cor e tamanho" de um item solto (30/12/2026). Começa com o que a Aura leu, se leu algo. */
export function PainelDeCorETamanho({ m, estreito, aoMudar, fechar }: Comum) {
  const [lidos] = useState(() => corETamanhoLidos(m));
  const [cor, setCor] = useState(lidos.cor);
  const [tamanho, setTamanho] = useState(lidos.tamanho);
  const vazio = !cor.trim() && !tamanho.trim();
  const usar = () => { if (!vazio) aoMudar({ tipo: "darCorETamanho", modeloId: m.id, cor: cor.trim() || null, tamanho: tamanho.trim() || null }); fechar(); };
  const campo = (rotulo: string, valor: string, muda: (v: string) => void, exemplo: string, k: string, largura: number, foco?: boolean) => (
    <View style={{ gap: 4 }}>
      <Text style={t(11.5, C.ink3, "600")}>{rotulo}</Text>
      <TextInput
        value={valor} onChangeText={muda} autoFocus={foco} placeholder={exemplo} placeholderTextColor={C.ink3} accessibilityLabel={rotulo + ": " + m.nome}
        onSubmitEditing={usar} testID={"modelo-" + m.id + "-cor-e-tamanho-" + k}
        style={{ width: largura, height: estreito ? 46 : 38, borderWidth: 1, borderColor: C.line2, borderRadius: 10, paddingHorizontal: 10, color: C.ink, fontSize: 14 } as any}
      />
    </View>
  );
  return (
    <Moldura
      estreito={estreito} titulo={TM.corETamanhoTitulo} apoio={TM.corETamanhoApoio} okTexto={TM.usarCorETamanho} travado={vazio} fechar={fechar} ok={usar}
      testID={"modelo-" + m.id + "-cor-e-tamanho"}
    >
      <Text style={[t(12, C.ink2), MONO]}>{(m.celulas[0] && m.celulas[0].descricao) || m.nome}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {campo(TM.corRotulo, cor, setCor, TM.corExemplo, "cor", estreito ? 180 : 160, true)}
        {campo(TM.tamanhoRotulo, tamanho, setTamanho, TM.tamanhoExemplo, "tamanho", 90)}
      </View>
    </Moldura>
  );
}

export function PainelDeLigar({ m, estreito, produtos, semCusto, aoMudar, fechar }: Comum & { produtos: ProdutoDaLoja[]; semCusto: boolean }) {
  const [busca, setBusca] = useState("");
  const doNome = useMemo(() => buscarProdutos(produtos, busca), [produtos, busca]);
  // Só o que este modelo pode receber: o resto seria um toque sem efeito.
  const achados = useMemo(() => doNome.filter((p) => podeLigar(m, p as ProdutoComGrade)), [doNome, m]);
  const ligar = (produtoId: string | null) => { aoMudar({ tipo: "ligarAoProduto", modeloId: m.id, produtoId }); fechar(); };
  return (
    <Moldura estreito={estreito} titulo={daLoja(m) ? TM.trocar : TM.ligar} fechar={fechar} testID={"modelo-" + m.id + "-ligar"}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: estreito ? 46 : 40, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3 }}>
        <Traco nome="search" tam={14} cor={C.ink3} />
        <TextInput
          value={busca} onChangeText={setBusca} autoFocus placeholder={T.ligarBusca} placeholderTextColor={C.ink3} accessibilityLabel={T.ligarBusca}
          testID={"modelo-" + m.id + "-ligar-busca"} style={{ flex: 1, minWidth: 0, height: "100%", borderWidth: 0, color: C.ink, fontSize: 14 } as any}
        />
      </View>
      {busca.trim() && !achados.length ? <Text style={t(12.5, C.ink2)}>{doNome.length ? TM.ligarNenhumServe : T.ligarVazio}</Text> : null}
      {achados.map((p) => (
        <Pressable
          key={p.id} onPress={() => ligar(p.id)} accessibilityRole="button" testID={"modelo-" + m.id + "-ligar-" + p.id}
          style={{ minHeight: 44, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3, flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={t(13, C.ink, "700")} numberOfLines={1}>{p.name}</Text>
            <Text style={t(12, C.ink3)}>{T.ligarLinha(fmtQty(Number(p.stock) || 0), p.unit || "un", semCusto || !(Number(p.cost) > 0) ? null : "R$ " + brl(p.cost))}</Text>
          </View>
          <Text style={[t(12.5, C.ink2), MONO]}>R$ {brl(p.price)}</Text>
        </Pressable>
      ))}
      {daLoja(m) ? <Elo texto={TM.eProdutoNovo} ao={() => ligar(null)} altura={estreito ? 44 : 36} estilo={{ alignSelf: "flex-start" }} testID={"modelo-" + m.id + "-e-novo"} /> : null}
    </Moldura>
  );
}
