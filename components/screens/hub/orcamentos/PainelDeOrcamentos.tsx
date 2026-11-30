// ============================================================
// Hub — o miolo da folha "Orçamento" da conversa aberta (E10).
// Lista os orçamentos em aberto da cliente (Personalizados e Materiais de
// construção). O toque abre a prévia "É isto que Ana recebe", com o texto
// inteiro e o campo "Quer escrever algo junto?"; só o Mandar envia.
// O que não sai pela Aura (vídeo que o WhatsApp não aceita, peça mudada
// depois do vídeo) diz o porquê e abre o orçamento.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { View, Pressable, TextInput, ScrollView, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fmt } from "@/constants/helpers";
import { hubApi, type HubQuote } from "@/services/hubApi";
import { BotaoPrincipal, FOCO, Ico, K, Meta, Pilula, SANS, Tx, WEB, superficie, web } from "../conversasUi";
import { useOrcamentoNovo } from "../useOrcamentoNovo";
import { SemCadastro } from "../documentos/ConteudoDoDocumento";
import { useRotaDoOrcamento } from "./useRotaDoOrcamento";
import { contador, juntar, negritos, nomeDoOrcamento, situacao, TEXTO_SEM_CADASTRO_ORC, TITULO_PREVIA } from "./regras";

const linha = { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 18, borderWidth: 1, borderColor: "transparent", minHeight: 52 } as const;

/** "Vídeo" ou "Texto": o que a cliente recebe. */
export function SeloDoEnvio({ q }: { q: HubQuote }) {
  if (!q.envio || q.envio === "abrir") return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 999, backgroundColor: K.chipClaro }}>
      {q.envio === "video" && <Ico nome="play" size={11} cor={K.ink} preencher />}
      <Tx style={{ fontSize: 12, fontWeight: "700", lineHeight: 16 }}>{q.envio === "video" ? "Vídeo" : "Texto"}</Tx>
    </View>
  );
}

/** O texto como a cliente vê: *negrito* do WhatsApp. */
function TextoDaPrevia({ texto }: { texto: string }) {
  return (
    <Tx testID="hub-orc-previa-texto" style={{ fontSize: 14, lineHeight: 20 }}>
      {texto.split("\n").map((l, i, todas) => (
        <Tx key={i} style={{ fontSize: 14, lineHeight: 20 }}>
          {negritos(l).map((p, k) => <Tx key={k} style={{ fontSize: 14, lineHeight: 20, fontWeight: p.b ? "800" : "400" }}>{p.t}</Tx>)}
          {i < todas.length - 1 ? "\n" : ""}
        </Tx>
      ))}
    </Tx>
  );
}

function Previa({ q, nome, pendente, erro, onVoltar, onMandar, compacto }: {
  q: HubQuote; nome: string; pendente: boolean; erro: string | null; compacto: boolean;
  onVoltar: () => void; onMandar: (complemento: string) => void;
}) {
  const [complemento, setComplemento] = useState("");
  const [altura, setAltura] = useState(44);
  const campo = useRef<any>(null);
  const pe = useRef<any>(null);
  const rota = useRotaDoOrcamento();
  // No celular a prévia é mais alta que a sobra da tela: traz o Mandar para cima da barra de baixo.
  useEffect(() => {
    if (!compacto || !WEB) return;
    const t = setTimeout(() => { try { pe.current?.scrollIntoView?.({ block: "end", behavior: "smooth" }); } catch { /* sem DOM */ } }, 60);
    return () => clearTimeout(t);
  }, [compacto]);
  const limite = q.limite_complemento ?? 500;
  const c = contador(complemento, limite);
  // Uma linha que cresce (até 4) e também encolhe.
  useEffect(() => {
    const el: any = campo.current;
    if (!WEB || !el?.style) return;
    const antes = el.style.height;
    el.style.height = "0px";
    const h = Math.ceil(el.scrollHeight || 0);
    el.style.height = antes;
    setAltura(Math.max(44, Math.min(22 * 4 + 22, h)));
  }, [complemento]);

  return (
    <View testID="hub-orc-previa" style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Pressable testID="hub-orc-voltar" accessibilityRole="button" accessibilityLabel="Voltar à lista" onPress={onVoltar} disabled={pendente} {...FOCO}
          style={[{ width: 44, height: 44, marginLeft: -8, borderRadius: 22, alignItems: "center", justifyContent: "center" }, web({ cursor: "pointer" })]}>
          <Ico nome="voltar" size={18} cor={K.ink} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Tx accessibilityRole="header" style={{ fontSize: 16, fontWeight: "800", lineHeight: 22 }}>{TITULO_PREVIA(nome)}</Tx>
          <Tx numberOfLines={1} style={{ fontSize: 13, color: K.ink2, lineHeight: 18 }}>{nomeDoOrcamento(q)}</Tx>
        </View>
      </View>
      <View style={[superficie.seca(18), { padding: 14, gap: 8 }]}>
        {q.envio === "video" && (
          <View testID="hub-orc-previa-video" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: K.chipClaro }}>
              <Ico nome="play" size={15} cor={K.ink} preencher />
            </View>
            <Tx style={{ fontSize: 14, fontWeight: "700", lineHeight: 20 }}>Com o vídeo da peça</Tx>
          </View>
        )}
        <ScrollView style={{ maxHeight: compacto ? 190 : 310 }} keyboardShouldPersistTaps="handled">
          <TextoDaPrevia texto={juntar(q.texto, complemento, q.fecho)} />
        </ScrollView>
      </View>
      {q.video === "vencido" && (
        <View testID="hub-orc-video-vencido" {...({ role: "note" } as any)} style={{ gap: 2 }}>
          <Tx style={{ fontSize: 13, color: K.warn, lineHeight: 18 }}>{q.aviso}</Tx>
          {rota && (
            <Pressable testID="hub-orc-previa-abrir" accessibilityRole="link" onPress={() => router.push(rota(q.id) as any)} {...FOCO}
              style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", borderRadius: 8 }}>
              <Tx style={{ fontSize: 14, fontWeight: "600", color: K.acc, lineHeight: 18 }}>Abrir o orçamento</Tx>
            </Pressable>
          )}
        </View>
      )}
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Tx style={{ fontSize: 13.5, color: K.ink2, lineHeight: 19 }}>Quer escrever algo junto?</Tx>
          {c.mostra && <Tx testID="hub-orc-contador" style={{ fontSize: 12.5, color: c.passou ? K.warn : K.ink3, lineHeight: 18 }}>{c.frase}</Tx>}
        </View>
        <View {...FOCO} style={{ borderRadius: 16 }}>
          <TextInput ref={campo} testID="hub-orc-complemento" accessibilityLabel="Quer escrever algo junto?" value={complemento} onChangeText={setComplemento}
            multiline numberOfLines={1} editable={!pendente} placeholder="Opcional" placeholderTextColor={K.ink3}
            style={[superficie.seca(16), { height: altura, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, lineHeight: 22, color: K.ink, fontFamily: SANS, textAlignVertical: "top" }, web({ outlineStyle: "none", resize: "none" })] as any} />
        </View>
      </View>
      {!!erro && <Tx testID="hub-orc-erro" accessibilityRole="alert" style={{ fontSize: 13.5, color: K.warn, lineHeight: 19 }}>{erro}</Tx>}
      <View ref={pe} style={[{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }, compacto ? web({ scrollMarginBottom: 96 }) : null]}>
        <BotaoPrincipal testID="hub-orc-mandar" disabled={pendente || c.passou} onPress={() => onMandar(complemento.trim())}>
          {pendente ? "Mandando…" : q.envio === "video" ? "Mandar o vídeo" : "Mandar"}
        </BotaoPrincipal>
        {pendente && q.envio === "video" && <Tx style={{ fontSize: 13, color: K.ink2, lineHeight: 18 }}>O vídeo leva alguns segundos.</Tx>}
      </View>
    </View>
  );
}

export function PainelDeOrcamentos({ companyId, convId, nome, orcamentos, carregando, onSent, compacto }: {
  companyId: string; convId: string; nome: string; compacto: boolean; carregando: boolean;
  orcamentos?: { cliente?: boolean; quotes: HubQuote[] };
  onSent: () => void;
}) {
  const qc = useQueryClient();
  const orcamentoNovo = useOrcamentoNovo();
  const rota = useRotaDoOrcamento();
  const [aberto, setAberto] = useState<string | null>(null);
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);
  const chave = ["hub-orcamentos", companyId, convId];
  const quem = nome === "o cliente" ? "o cliente" : nome;

  const mandar = useMutation({
    mutationFn: ({ q, complemento }: { q: HubQuote; complemento?: string }) => hubApi.send(companyId, convId, {
      type: "orcamento", quote_id: q.id, ...(complemento ? { complemento } : {}), ...(q.conferencia ? { conferencia: q.conferencia } : {}),
    }),
    onMutate: () => setErro(null),
    onSuccess: (r, { q }) => {
      setAberto(null);
      const novo = r.orcamento;
      if (novo) qc.setQueryData(chave, (d: any) => (d ? { ...d, quotes: d.quotes.map((x: HubQuote) => (x.id === q.id ? novo : x)) } : d));
      void qc.invalidateQueries({ queryKey: chave });
      onSent();
    },
    onError: (e: any, { q }) => {
      setErro({ id: q.id, texto: e?.message || "Não foi possível enviar." });
      // O orçamento pode ter mudado: a lista e a prévia voltam com o que está valendo.
      void qc.invalidateQueries({ queryKey: chave });
    },
  });

  const lista = orcamentos?.quotes || [];
  const q = aberto ? lista.find((x) => x.id === aberto) : null;
  if (q && q.envio !== "abrir") {
    return (
      <Previa key={q.id} q={q} nome={quem} pendente={mandar.isPending} erro={erro?.id === q.id ? erro.texto : null} compacto={compacto}
        onVoltar={() => { setAberto(null); setErro(null); }} onMandar={(complemento) => { if (!mandar.isPending) mandar.mutate({ q, complemento }); }} />
    );
  }

  const tocar = (x: HubQuote) => {
    if (mandar.isPending) return;
    if (x.envio === "abrir") { if (rota) router.push(rota(x.id) as any); return; }
    if (x.texto == null) { mandar.mutate({ q: x }); return; } // servidor antigo
    setErro(null); setAberto(x.id);
  };

  return (
    <>
      <Meta style={{ paddingHorizontal: 6, paddingVertical: 4 }}>{nome === "o cliente" ? "Orçamentos do cliente" : `Orçamentos de ${nome}`}</Meta>
      {carregando && <ActivityIndicator color={K.acc} />}
      {lista.length > 0 && (
        <ScrollView style={{ maxHeight: compacto ? 280 : 360 }} contentContainerStyle={{ padding: 3 }} keyboardShouldPersistTaps="handled">
          {lista.map((x) => {
            const abrir = x.envio === "abrir";
            const parado = abrir && !rota;
            return (
              <Pressable key={x.id} testID={`hub-orcamento-${x.id}`} accessibilityRole="button" disabled={parado}
                accessibilityLabel={[fmt(Number(x.total)), nomeDoOrcamento(x), abrir ? x.aviso : situacao(x), abrir ? "Abrir o orçamento" : null].filter(Boolean).join(", ")}
                {...({ dataSet: { opcao: "1" } } as any)} onPress={() => tocar(x)} style={[linha, web({ cursor: parado ? "default" : "pointer" })]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Tx style={{ fontWeight: "700" }}>{fmt(Number(x.total))}</Tx>
                  <Tx numberOfLines={1} style={{ fontSize: 13, color: K.ink2, lineHeight: 18 }}>{nomeDoOrcamento(x)}</Tx>
                  <Tx testID={`hub-orcamento-situacao-${x.id}`} style={{ fontSize: 13, color: abrir ? K.warn : K.ink2, lineHeight: 18 }}>{abrir ? x.aviso : situacao(x)}</Tx>
                  {abrir && rota && <Tx style={{ fontSize: 13, fontWeight: "600", color: K.acc, lineHeight: 18 }}>Abrir o orçamento</Tx>}
                  {erro?.id === x.id && <Tx accessibilityRole="alert" style={{ fontSize: 13, color: K.warn, lineHeight: 18 }}>{erro.texto}</Tx>}
                </View>
                <SeloDoEnvio q={x} />
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {orcamentos && lista.length === 0 && (orcamentos.cliente === false
        ? <SemCadastro companyId={companyId} convId={convId} texto={TEXTO_SEM_CADASTRO_ORC} />
        : <Tx testID="hub-orc-vazio" style={{ fontSize: 13, color: K.ink2, lineHeight: 18, paddingHorizontal: 6 }}>{nome === "o cliente" ? "Nenhum orçamento aberto para este contato." : `Nenhum orçamento aberto para ${nome}.`}</Tx>)}
      {orcamentoNovo && !carregando && (
        <Pressable testID="hub-orcamento-novo" accessibilityRole="button" {...({ dataSet: { opcao: "1" } } as any)} onPress={() => router.push(orcamentoNovo as any)} style={{ minHeight: 44, justifyContent: "center", paddingLeft: 10, borderRadius: 14 }}>
          <Tx style={{ fontSize: 14, fontWeight: "600", color: K.acc, lineHeight: 18 }}>Fazer um orçamento novo</Tx>
        </Pressable>
      )}
    </>
  );
}
