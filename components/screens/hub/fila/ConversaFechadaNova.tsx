// ============================================================
// ConversaFechadaNova — a conversa FECHADA na tela nova (contrato E9)
//
// Um dia depois da última mensagem da cliente a conversa fecha para a Aura. A faixa explica; o campo de várias
// linhas, já aberto, é o caminho padrão: a lojista escreve o que quiser e manda pelo WhatsApp da própria loja
// (de graça). Os 4 textos prontos (GET /hub/conversations/:id/textos) só PREENCHEM o mesmo campo; o que muda
// de um dia para o outro vem entre colchetes ([o que chegou]) e precisa ser trocado antes de enviar.
//   Computador: "Abrir no WhatsApp Web" (janela ao lado); QR, "Copiar o texto" e "Pôr na fila do dia" ao lado.
//   Celular: "Abrir no meu WhatsApp" (wa.me).
//   "Só abrir a conversa no WhatsApp, sem texto" funciona com o campo vazio.
// O rascunho não se perde: fica guardado por conversa enquanto a página estiver aberta.
// ============================================================
import React, { useEffect, useMemo, useState } from "react";
import { View, TextInput, Linking, Pressable } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { tourTarget } from "@/utils/tourTarget";
import { copyToClipboard } from "@/utils/clipboard";
import { filaApi, fraseDoErro, type TextoDaConversa } from "@/services/filaApi";
import { reler } from "@/stores/waFila";
import { BotaoPrincipal, FOCO, K, Pilula, SANS, Tx, superficie, useFocoVisivel, web } from "../conversasUi";
import { caracteristicasDaJanela, ehCelular, FRASE_BLOQUEADO, urlCelular, urlWeb } from "./envio";
import { JanelaQr } from "./FilaDoDia";

/** O mesmo limite da fila do dia. */
export const LIMITE_TEXTO = 1000;
export const FRASE_VAZIO = "Escreva a mensagem ou escolha um texto pronto.";
export const FRASE_COLCHETE = "Troque o que está entre colchetes antes de enviar.";

/** Pílulas pequenas (36 px de desenho) com 44 px de área de toque. */
const SLOP = { top: 4, bottom: 4, left: 2, right: 2 };

/** O texto pronto já com o nome; o que a lojista tem de trocar fica entre colchetes. */
export function textoInicial(tx: TextoDaConversa): string {
  return tx.partes.map((p) => {
    if (typeof p === "string") return p;
    const f = tx.campos.find((c) => c.key === p.campo);
    if (f?.auto) return (f.valor || "").trim();
    return `[${(f?.rotulo || p.campo).toLowerCase()}]`;
  }).join("").replace(/[ \t]{2,}/g, " ").trim();
}

export const temColchete = (t: string) => /\[[^\]\n]*\]/.test(t);

// Rascunho por conversa: sobrevive a nova leitura, dupla montagem e à troca de conversa e volta.
const rascunhos = new Map<string, { texto: string; anterior: string | null; chip: string | null }>();
export const zerarRascunhos = () => rascunhos.clear();

export function ConversaFechadaNova({ companyId, convId, nome, telefone }: {
  companyId: string; convId: string;
  /** Primeiro nome da cliente (ou "o cliente" quando não se sabe). */
  nome: string;
  telefone: string;
}) {
  useFocoVisivel();
  const chave = `${companyId}:${convId}`;
  const guardado = rascunhos.get(chave);
  const [texto, setTexto] = useState(guardado?.texto || "");
  const [anterior, setAnterior] = useState<string | null>(guardado?.anterior ?? null);
  const [chip, setChip] = useState<string | null>(guardado?.chip ?? null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [naFila, setNaFila] = useState(false);
  const celular = useMemo(() => ehCelular(), []);

  // Trocou de conversa (o mesmo componente continua montado): carrega o rascunho da outra.
  const [chaveVista, setChaveVista] = useState(chave);
  useEffect(() => {
    if (chaveVista === chave) return;
    const g = rascunhos.get(chave);
    setChaveVista(chave);
    setTexto(g?.texto || ""); setAnterior(g?.anterior ?? null); setChip(g?.chip ?? null);
    setAviso(null); setQr(null); setCopiado(false);
  }, [chave, chaveVista]);
  useEffect(() => { if (chaveVista === chave) rascunhos.set(chave, { texto, anterior, chip }); }, [chave, chaveVista, texto, anterior, chip]);

  const { data } = useQuery<{ textos: TextoDaConversa[] }>({
    queryKey: ["hub-textos-fechada", companyId, convId],
    queryFn: () => filaApi.textosDaConversa(companyId, convId),
    retry: false,
  });
  const textos = (data?.textos || []).filter((x) => x && Array.isArray(x.partes));

  const desconhecido = nome === "o cliente";
  const quem = desconhecido ? "este contato" : nome;
  const vazio = !texto.trim();
  const colchete = temColchete(texto);
  const longo = texto.length > LIMITE_TEXTO;
  const pronto = !vazio && !colchete && !longo;
  const frase = vazio ? FRASE_VAZIO : colchete ? FRASE_COLCHETE : longo ? `O texto passa de ${LIMITE_TEXTO} letras. Encurte para enviar.` : null;

  const escolher = (x: TextoDaConversa) => {
    const novo = textoInicial(x);
    if (texto.trim() && texto !== novo) setAnterior(texto);
    setTexto(novo); setChip(x.key); setAviso(null);
  };
  const desfazer = () => { if (anterior == null) return; setTexto(anterior); setAnterior(null); setChip(null); };
  const digitar = (v: string) => { setTexto(v); setAviso(null); };

  const semTelefone = { ok: false, texto: "O telefone desta conversa não é válido para abrir o WhatsApp." };
  const abrirWebCom = (t: string) => {
    const url = urlWeb(telefone, t);
    if (!url) { setAviso(semTelefone); return; }
    let w: Window | null = null;
    try { w = window.open(url, "_blank", caracteristicasDaJanela()); } catch { w = null; }
    setAviso(w ? null : { ok: false, texto: FRASE_BLOQUEADO });
  };
  const abrirCelularCom = (t: string) => {
    const url = urlCelular(telefone, t);
    if (!url) { setAviso(semTelefone); return; }
    void Linking.openURL(url).catch(() => {});
  };
  const abrirWeb = () => { if (pronto) abrirWebCom(texto.trim()); };
  const abrirCelular = () => { if (pronto) abrirCelularCom(texto.trim()); };
  const soAbrir = () => (celular ? abrirCelularCom("") : abrirWebCom(""));
  const abrirQr = () => { if (!pronto) return; const url = urlCelular(telefone, texto.trim()); if (url) setQr(url); else setAviso(semTelefone); };
  const copiar = async () => { if (!pronto) return; const ok = await copyToClipboard(texto.trim()); setCopiado(ok); if (ok) setTimeout(() => setCopiado(false), 3000); };
  const porNaFila = async () => {
    if (naFila || !pronto) return;
    setNaFila(true);
    try {
      await filaApi.porNaFila(companyId, { conversation_id: convId, texto: texto.trim() });
      void reler();
      setAviso({ ok: true, texto: `Pronto: a conversa com ${quem} está na fila do dia.` });
    } catch (e: any) {
      setAviso({ ok: false, texto: fraseDoErro(e, "Não consegui pôr na fila agora. Tente de novo.") });
    } finally { setNaFila(false); }
  };

  return (
    <View testID="hub-fechada-nova" {...tourTarget("wa.convite")} style={{ gap: 10 }}>
      <View testID="hub-fechada-faixa" {...({ role: "note" } as any)} style={[superficie.seca(18), { paddingVertical: 9, paddingHorizontal: 14, gap: 2 }]}>
        <Tx style={{ fontSize: 14, fontWeight: "700", lineHeight: 19 }}>{`Faz mais de 24 horas que ${quem} escreveu`}</Tx>
        <Tx style={{ fontSize: 13, color: K.ink2, lineHeight: 18 }}>
          {`Para falar com ${quem} de novo, mande pelo WhatsApp da loja, no celular ou no WhatsApp Web. Quando ${quem} responder, você volta a responder por aqui.`}
        </Tx>
      </View>

      <View style={{ gap: 4 }}>
        <Tx style={{ fontSize: 15, fontWeight: "600", lineHeight: 22 }}>O que você quer mandar?</Tx>
        <View {...FOCO} style={{ borderRadius: 16 }}>
          <TextInput
            testID="hub-fechada-campo" accessibilityLabel="O que você quer mandar?"
            value={texto} onChangeText={digitar} multiline numberOfLines={2}
            placeholder={`Escreva a mensagem para ${quem}…`} placeholderTextColor={K.ink3}
            style={[superficie.seca(16), { minHeight: 64, maxHeight: 140, paddingHorizontal: 14, paddingVertical: 8, fontSize: 15, lineHeight: 22, color: K.ink, fontFamily: SANS, textAlignVertical: "top" }, web({ outlineStyle: "none", resize: "none" })] as any}
          />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Tx testID="hub-fechada-ajuda" style={{ flex: 1, fontSize: 13, color: colchete || longo ? K.warn : K.ink3, lineHeight: 18 }}>{frase || " "}</Tx>
          {texto.length > 800 && <Tx testID="hub-fechada-contador" style={{ fontSize: 12.5, color: longo ? K.warn : K.ink3, lineHeight: 18 }}>{`${texto.length} de ${LIMITE_TEXTO}`}</Tx>}
        </View>
      </View>

      {textos.length > 0 && (
        <View style={{ gap: 6 }}>
          <Tx style={{ fontSize: 13.5, color: K.ink2, lineHeight: 19 }}>Ou comece por um texto pronto:</Tx>
          <View accessibilityRole="toolbar" accessibilityLabel="Texto pronto" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {textos.map((x) => (
              <Pilula key={x.key} pequena hitSlop={SLOP} testID={`hub-texto-${x.key}`} on={x.key === chip} onPress={() => escolher(x)}>{x.titulo}</Pilula>
            ))}
            {anterior != null && (
              <Pilula pequena hitSlop={SLOP} testID="hub-fechada-desfazer" onPress={desfazer}>Desfazer</Pilula>
            )}
          </View>
        </View>
      )}

      {celular ? (
        <View style={{ gap: 10 }}>
          <BotaoPrincipal testID="hub-abrir-no-celular" disabled={!pronto} onPress={abrirCelular} style={{ alignSelf: "stretch", justifyContent: "space-between" }}>Abrir no meu WhatsApp</BotaoPrincipal>
          <Tx style={{ fontSize: 13.5, color: K.ink2, lineHeight: 20 }}>{`Abre o WhatsApp da loja na conversa com ${quem}, com o texto pronto. É só enviar.`}</Tx>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {!celular && <BotaoPrincipal testID="hub-abrir-no-whatsapp-web" disabled={!pronto} onPress={abrirWeb} style={{ marginRight: 4 }}>Abrir no WhatsApp Web</BotaoPrincipal>}
        {!celular && <Pilula pequena hitSlop={SLOP} disabled={!pronto} onPress={abrirQr} testID="hub-texto-qr">Mandar pelo celular (QR)</Pilula>}
        <Pilula pequena hitSlop={SLOP} disabled={!pronto} onPress={copiar} testID="hub-texto-copiar">{copiado ? "Texto copiado" : "Copiar o texto"}</Pilula>
        <Pilula pequena hitSlop={SLOP} disabled={!pronto || naFila} onPress={porNaFila} testID="hub-texto-fila">{naFila ? "Pondo na fila…" : "Pôr na fila do dia"}</Pilula>
      </View>

      <Pressable testID="hub-fechada-so-abrir" accessibilityRole="link" onPress={soAbrir} hitSlop={{ top: 4, bottom: 4 }} {...FOCO}
        style={{ alignSelf: "flex-start", minHeight: 44, marginTop: -4, justifyContent: "center", borderRadius: 8 }}>
        <Tx style={{ fontSize: 13.5, fontWeight: "600", color: K.acc, lineHeight: 20, textDecorationLine: "underline" }}>Só abrir a conversa no WhatsApp, sem texto</Tx>
      </Pressable>

      {!!aviso && <Tx testID="hub-texto-aviso" accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: aviso.ok ? K.ok : K.warn }}>{aviso.texto}</Tx>}

      {qr && <JanelaQr nome={desconhecido ? "" : nome} url={qr} onFechar={() => setQr(null)} />}
    </View>
  );
}
