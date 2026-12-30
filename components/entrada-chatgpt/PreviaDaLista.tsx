// ============================================================
// AURA. — O que o aparelho leu da lista (30/12/2026)
//
// Fechada, é uma linha: "4 peças lidas". Com linha em dúvida, abre sozinha e
// a dúvida vem primeiro, com o texto como veio. Mudar uma peça reescreve só a
// linha dela no campo; nada é inventado e nada some sem a pessoa tirar.
// ============================================================
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { C, SANS, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Traco } from "@/components/painel-vidro/pecas";
import { Ponto } from "@/components/painel-vidro/movimento";
import { LinkVioleta, PilulaComIcone, Risco, TextInput, cartaoDeVidro, estiloDoCampo, letraDoCampo, useTela } from "@/components/manda-foto/pecas";
import { TEXTOS_PREVIA as T } from "@/constants/entradaChatgpt";
import { motivoEmPalavras } from "@/utils/entradaChatgpt";
import { escreverPeca, lerPrecoDoCampo, lerTamanhosDoCampo, precoEmTexto, tamanhosEmTexto, trocarItem, type ItemDaLista, type ListaLida, type PecaLida } from "@/utils/lerLista";
import { DESENHO } from "./pecas";

type ItemComPeca = Exclude<ItemDaLista, { tipo: "titulo" }>;
type Props = { texto: string; lida: ListaLida; onMudar: (t: string) => void; travada: boolean };

export function PreviaDaLista({ texto, lida, onMudar, travada }: Props) {
  const [aberta, setAberta] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [antes, setAntes] = useState<{ de: string; para: string } | null>(null);
  const temDuvida = lida.duvidas > 0;
  useEffect(() => { if (temDuvida) setAberta(true); }, [temDuvida]);
  // Texto novo no campo: os números das linhas mudaram.
  useEffect(() => { setEditando(null); }, [texto]);

  if (!lida.pecas && !lida.duvidas) return null;
  const itens = lida.itens.filter((i): i is ItemComPeca => i.tipo !== "titulo");
  const emOrdem = [...itens.filter((i) => i.tipo === "duvida"), ...itens.filter((i) => i.tipo === "peca")];
  const trocar = (item: ItemComPeca, nova: string | null) => {
    const para = trocarItem(texto, item, nova);
    setAntes(nova === null ? { de: texto, para } : null);
    onMudar(para);
  };

  return (
    <View testID="previa" style={[cartaoDeVidro, { paddingHorizontal: 16, paddingVertical: 6 }]}>
      <Pressable onPress={() => setAberta(!aberta)} accessibilityRole="button" testID="previa-abrir" {...({ "aria-expanded": aberta } as any)}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 6, paddingVertical: 8 }}>
          <Text accessibilityLiveRegion="polite" style={tx(15, C.ink, "700", { lineHeight: 20 })}>{T.lidas(lida.pecas)}</Text>
          {lida.duvidas ? (
            <View testID="previa-duvidas" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ponto cor={C.acc} tam={8} />
              <Text style={tx(13.5, C.ink, "600", { lineHeight: 19 })}>{T.corrigir(lida.duvidas)}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 }}>
          <Text style={tx(13.5, C.acc, "600")}>{aberta ? T.fechar : T.abrir}</Text>
          <Traco d={aberta ? DESENHO.fecha : DESENHO.abre} tam={16} cor={C.acc} />
        </View>
      </Pressable>
      {antes && antes.para === texto ? (
        <View accessibilityRole={"status" as any} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={tx(13.5, C.ink2, "400")}>{T.tirada}</Text>
          <LinkVioleta tamanho={13.5} onPress={() => { onMudar(antes.de); setAntes(null); }} testID="previa-desfazer">{T.desfazer}</LinkVioleta>
        </View>
      ) : null}
      {aberta ? (
        <View style={{ paddingBottom: 6 }}>
          {lida.duvidas ? <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19, paddingBottom: 8 })}>{T.assimMesmo(lida.duvidas)}</Text> : null}
          {emOrdem.map((item) => (
            <View key={item.de}>
              <Risco />
              {editando === item.de
                ? <Editor item={item} onPronto={(p) => trocar(item, escreverPeca(p))} onTirar={() => trocar(item, null)} onCancelar={() => setEditando(null)} />
                : <Linha item={item} travada={travada} onEditar={() => setEditando(item.de)} onTirar={() => trocar(item, null)} />}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function resumoDaPeca(p: PecaLida): string {
  return [tamanhosEmTexto(p.tamanhos), p.cor, p.quantidade === null ? "" : p.quantidade + " un.", p.preco === null ? T.semPreco : "R$ " + precoEmTexto(p.preco)].filter(Boolean).join(" · ");
}

function Linha({ item, travada, onEditar, onTirar }: { item: ItemComPeca; travada: boolean; onEditar: () => void; onTirar: () => void }) {
  if (item.tipo === "duvida") {
    return (
      <View testID="previa-duvida" style={{ paddingTop: 10, paddingBottom: 2, gap: 2 }}>
        <Text style={tx(14, C.ink, "600", { lineHeight: 20 })}>{item.texto}</Text>
        <Text style={tx(13, C.ink2, "400", { lineHeight: 18 })}>{motivoEmPalavras(item.motivo, item.trecho)}</Text>
        <View style={{ flexDirection: "row", gap: 20 }}>
          {travada ? null : <LinkVioleta tamanho={13.5} onPress={onEditar} testID="previa-corrigir">{T.corrigirLinha}</LinkVioleta>}
          {travada ? null : <LinkVioleta tamanho={13.5} onPress={onTirar} testID="previa-tirar">{T.tirar}</LinkVioleta>}
        </View>
      </View>
    );
  }
  return (
    <Pressable onPress={onEditar} disabled={travada} accessibilityRole="button" testID="previa-peca"
      style={({ hovered }: any) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8, borderRadius: 10 }, hovered && { backgroundColor: C.sel }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={tx(14.5, C.ink, "600", { lineHeight: 20 })}>{item.peca.nome}</Text>
        <Text style={tx(13, C.ink2, "400", { lineHeight: 18, ...(WEB ? { fontVariant: ["tabular-nums"] } : {}) })}>{resumoDaPeca(item.peca)}</Text>
      </View>
      <Text style={tx(13.5, C.acc, "600")}>{T.mudar}</Text>
    </Pressable>
  );
}

function Editor({ item, onPronto, onTirar, onCancelar }: { item: ItemComPeca; onPronto: (p: PecaLida) => void; onTirar: () => void; onCancelar: () => void }) {
  const p = item.peca;
  const [nome, setNome] = useState(p.nome);
  const [tamanhos, setTamanhos] = useState(tamanhosEmTexto(p.tamanhos));
  const [cor, setCor] = useState(p.cor || "");
  const [quantidade, setQuantidade] = useState(p.quantidade === null ? "" : String(p.quantidade));
  const [preco, setPreco] = useState(p.preco === null ? "" : precoEmTexto(p.preco));
  const [erro, setErro] = useState<{ campo: "nome" | "preco"; texto: string } | null>(null);

  function pronto() {
    if (!/\p{L}/u.test(nome)) return setErro({ campo: "nome", texto: T.faltaNome });
    const valor = lerPrecoDoCampo(preco);
    if (valor === undefined) return setErro({ campo: "preco", texto: T.precoRuim });
    onPronto({
      ...p, nome: nome.trim(), tamanhos: lerTamanhosDoCampo(tamanhos), cor: cor.trim() || null,
      quantidade: quantidade ? parseInt(quantidade, 10) : null, preco: valor,
    });
  }
  return (
    <View testID="previa-editor" style={{ paddingVertical: 12, gap: 10 }}>
      {item.tipo === "duvida" ? (
        <View style={{ gap: 2 }}>
          <Text style={tx(14, C.ink, "600", { lineHeight: 20 })}>{item.texto}</Text>
          <Text testID="previa-motivo" style={tx(13, C.ink2, "400", { lineHeight: 18 })}>{motivoEmPalavras(item.motivo, item.trecho)}</Text>
        </View>
      ) : null}
      <Campo rotulo={T.nome} valor={nome} onMudar={setNome} foco inteiro erro={erro?.campo === "nome" ? erro.texto : null} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Campo rotulo={T.tamanhos} valor={tamanhos} onMudar={setTamanhos} />
        <Campo rotulo={T.cor} valor={cor} onMudar={setCor} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Campo rotulo={T.quantidade} valor={quantidade} onMudar={(v) => setQuantidade(v.replace(/\D/g, "").slice(0, 5))} teclado="numeric" />
        <Campo rotulo={T.preco} valor={preco} onMudar={setPreco} teclado="decimal" erro={erro?.campo === "preco" ? erro.texto : null} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 18, rowGap: 4 }}>
        <PilulaComIcone onPress={pronto} testID="previa-pronto">{T.pronto}</PilulaComIcone>
        <LinkVioleta tamanho={13.5} onPress={onCancelar} testID="previa-cancelar">{T.cancelar}</LinkVioleta>
        <LinkVioleta tamanho={13.5} onPress={onTirar} testID="previa-tirar">{T.tirar}</LinkVioleta>
      </View>
    </View>
  );
}

function Campo({ rotulo, valor, onMudar, teclado, foco, inteiro, erro }: { rotulo: string; valor: string; onMudar: (v: string) => void; teclado?: "numeric" | "decimal"; foco?: boolean; inteiro?: boolean; erro?: string | null }) {
  const { celular } = useTela();
  return (
    <View style={[{ minWidth: 0, gap: 4 }, inteiro ? null : { flexGrow: 1, flexShrink: 1, flexBasis: 130 }]}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{rotulo}</Text>
      <TextInput value={valor} onChangeText={onMudar} accessibilityLabel={rotulo} autoFocus={foco} inputMode={teclado || "text"} testID={"previa-campo-" + rotulo}
        style={[estiloDoCampo, { fontFamily: SANS, fontSize: letraDoCampo(celular, 14.5) }, erro ? { borderColor: C.acc } : null]} />
      {erro ? <Text accessibilityRole="alert" style={tx(13, C.ink, "600", { lineHeight: 18 })}>{erro}</Text> : null}
    </View>
  );
}
