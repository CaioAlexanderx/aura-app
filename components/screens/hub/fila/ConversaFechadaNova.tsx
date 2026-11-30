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
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, TextInput, Linking, Pressable } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { tourTarget } from "@/utils/tourTarget";
import { copyToClipboard } from "@/utils/clipboard";
import { WebPortal } from "@/components/WebPortal";
import { filaApi, fraseDoErro, type TextoDaConversa } from "@/services/filaApi";
import { reler } from "@/stores/waFila";
import { BotaoPrincipal, EM_TESTE, FOCO, K, Pilula, SANS, Tx, WEB, superficie, useFocoVisivel, web } from "../conversasUi";
import { tratarSetas } from "../teclado";
import { caracteristicasDaJanela, ehCelular, FRASE_BLOQUEADO, urlCelular, urlWeb } from "./envio";
import { JanelaQr } from "./FilaDoDia";
import { OrcamentosDaFechada } from "../orcamentos/OrcamentosDaFechada";

/** O mesmo limite da fila do dia. */
export const LIMITE_TEXTO = 1000;
export const FRASE_VAZIO = "Escreva a mensagem ou escolha um texto pronto.";
export const FRASE_COLCHETE = "Troque o que está entre colchetes antes de enviar.";

/** Pílulas pequenas (36 px de desenho) com 44 px de área de toque. */
const SLOP = { top: 4, bottom: 4, left: 2, right: 2 };
const LINHA = 22;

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

/** O menu vai para o <body> (o painel cortaria); no jest, sem portal, fica no fluxo. */
const Camada = ({ children }: { children: React.ReactNode }) => (EM_TESTE ? <>{children}</> : <WebPortal active>{children}</WebPortal>);

/** Ação em forma de link (44 px de toque), com o foco de 2 px. */
function LinkAcao({ children, onPress, ligado, testID }: { children: React.ReactNode; onPress: () => void; ligado: boolean; testID: string }) {
  return (
    <Pressable testID={testID} accessibilityRole="link" accessibilityState={{ disabled: !ligado }} onPress={onPress} {...FOCO}
      hitSlop={{ top: 8, bottom: 8 }} style={{ minHeight: 28, justifyContent: "center", paddingHorizontal: 8, borderRadius: 8, opacity: ligado ? 1 : 0.45 }}>
      <Tx style={{ fontSize: 13.5, fontWeight: "600", color: K.acc, lineHeight: 20, textDecorationLine: "underline" }}>{children}</Tx>
    </Pressable>
  );
}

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
  // Computador: o campo cresce de 2 a 5 linhas e os textos prontos moram num menu (contrato E9, ajuste do portão).
  const [alturaCampo, setAlturaCampo] = useState(LINHA * 2 + 16);
  const [menuAberto, setMenuAberto] = useState<{ x: number; y: number; w: number; abreEmCima: boolean } | null>(null);
  const botaoMenu = useRef<any>(null);
  const caixaMenu = useRef<any>(null);
  const campoRef = useRef<any>(null);
  // Mede o texto de verdade (altura zerada por um instante) para o campo crescer e tambem encolher.
  useEffect(() => {
    if (celular || !WEB) return;
    const el: any = campoRef.current;
    if (!el?.style) return;
    const antes = el.style.height;
    el.style.height = "0px";
    const h = Math.ceil(el.scrollHeight || 0);
    el.style.height = antes;
    setAlturaCampo(Math.max(LINHA * 2 + 16, Math.min(LINHA * 5 + 16, h)));
  }, [texto, celular]);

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
  /** Texto do orçamento no mesmo campo; o que estava escrito volta em Desfazer. */
  const usarTexto = (novo: string) => {
    if (texto.trim() && texto !== novo) setAnterior(texto);
    setTexto(novo); setChip(null); setAviso(null);
    setTimeout(() => { try { campoRef.current?.focus?.(); } catch { /* sem foco */ } }, 0);
  };
  const abrirMenu = () => {
    if (menuAberto) { setMenuAberto(null); return; }
    const el: any = botaoMenu.current;
    const caixa = el?.getBoundingClientRect?.();
    const alto = typeof window !== "undefined" ? window.innerHeight : 800;
    const w = 280, h = textos.length * 44 + 12;
    if (!caixa) { setMenuAberto({ x: 0, y: 0, w, abreEmCima: false }); return; }
    const abreEmCima = caixa.bottom + h + 12 > alto && caixa.top > h + 12;
    const x = Math.max(8, Math.min(caixa.left, (typeof window !== "undefined" ? window.innerWidth : 1200) - w - 8));
    setMenuAberto({ x, y: abreEmCima ? caixa.top - 6 : caixa.bottom + 6, w, abreEmCima });
  };
  const fecharMenu = (devolveFoco = true) => {
    setMenuAberto(null);
    if (devolveFoco) setTimeout(() => { try { (botaoMenu.current as any)?.querySelector?.('[role="button"],button')?.focus?.(); } catch { /* sem foco */ } }, 0);
  };
  useEffect(() => {
    if (!menuAberto || !WEB) return;
    const foca = setTimeout(() => { try { (caixaMenu.current as any)?.querySelector?.('[role="menuitem"]')?.focus?.(); } catch { /* sem foco */ } }, 30);
    return () => clearTimeout(foca);
  }, [menuAberto]);
  const escolherDoMenu = (x: TextoDaConversa) => { escolher(x); fecharMenu(); };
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
      <View testID="hub-fechada-faixa" {...({ role: "note" } as any)} style={[superficie.seca(18), { paddingVertical: 9, paddingHorizontal: celular ? 14 : 10, gap: 2 }]}>
        <Tx style={{ fontSize: 14, fontWeight: "700", lineHeight: 19 }}>{`Faz mais de 24 horas que ${quem} escreveu`}</Tx>
        <Tx style={{ fontSize: celular ? 13 : 12, color: K.ink2, lineHeight: 18 }}>
          {celular
            ? `Para falar com ${quem} de novo, mande pelo WhatsApp da loja, no celular ou no WhatsApp Web. Quando ${quem} responder, você volta a responder por aqui.`
            : `Chame pelo WhatsApp da loja. Quando ${quem} responder, a conversa volta para cá.`}
        </Tx>
      </View>

      <OrcamentosDaFechada companyId={companyId} convId={convId} nome={desconhecido ? "o cliente" : nome} celular={celular} onUsarTexto={usarTexto} />

      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Tx style={{ fontSize: 15, fontWeight: "600", lineHeight: 22 }}>O que você quer mandar?</Tx>
          {!celular && (textos.length > 0 || anterior != null) && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {anterior != null && <Pilula pequena hitSlop={SLOP} testID="hub-fechada-desfazer" onPress={desfazer}>Desfazer</Pilula>}
              {textos.length > 0 && <View ref={botaoMenu}>
                <Pilula pequena hitSlop={SLOP} testID="hub-fechada-usar-texto" acessLabel="Usar um texto pronto" on={!!menuAberto} onPress={abrirMenu}>Usar um texto pronto</Pilula>
              </View>}
            </View>
          )}
        </View>
        <View {...FOCO} style={{ borderRadius: 16 }}>
          <TextInput
            ref={campoRef} testID="hub-fechada-campo" accessibilityLabel="O que você quer mandar?"
            value={texto} onChangeText={digitar} multiline numberOfLines={2}
            placeholder={`Escreva a mensagem para ${quem}…`} placeholderTextColor={K.ink3}
            style={[superficie.seca(16), { ...(celular ? { minHeight: 64, maxHeight: 140 } : { height: alturaCampo }), paddingHorizontal: 14, paddingVertical: 8, fontSize: 15, lineHeight: 22, color: K.ink, fontFamily: SANS, textAlignVertical: "top" }, web({ outlineStyle: "none", resize: "none" })] as any}
          />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Tx testID="hub-fechada-ajuda" style={{ flex: 1, fontSize: 13, color: colchete || longo ? K.warn : K.ink3, lineHeight: 18 }}>{frase || " "}</Tx>
          {texto.length > 800 && <Tx testID="hub-fechada-contador" style={{ fontSize: 12.5, color: longo ? K.warn : K.ink3, lineHeight: 18 }}>{`${texto.length} de ${LIMITE_TEXTO}`}</Tx>}
        </View>
      </View>

      {celular && textos.length === 0 && anterior != null && (
        <Pilula pequena hitSlop={SLOP} testID="hub-fechada-desfazer" onPress={desfazer} style={{ alignSelf: "flex-start" }}>Desfazer</Pilula>
      )}
      {celular && textos.length > 0 && (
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

      {celular ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <Pilula pequena hitSlop={SLOP} disabled={!pronto} onPress={copiar} testID="hub-texto-copiar">{copiado ? "Texto copiado" : "Copiar o texto"}</Pilula>
          <Pilula pequena hitSlop={SLOP} disabled={!pronto || naFila} onPress={porNaFila} testID="hub-texto-fila">{naFila ? "Pondo na fila…" : "Pôr na fila do dia"}</Pilula>
        </View>
      ) : (
        <View style={{ gap: 0 }}>
          <BotaoPrincipal testID="hub-abrir-no-whatsapp-web" disabled={!pronto} onPress={abrirWeb} style={{ alignSelf: "flex-start" }}>Abrir no WhatsApp Web</BotaoPrincipal>
          <View style={{ flexDirection: "row", flexWrap: "nowrap", alignItems: "center", columnGap: 2, marginTop: 8, marginLeft: -8 }}>
          <LinkAcao testID="hub-texto-qr" ligado={pronto} onPress={abrirQr}>Pelo celular (QR)</LinkAcao>
          <Tx style={{ color: K.ink3 }}>·</Tx>
          <LinkAcao testID="hub-texto-copiar" ligado={pronto} onPress={copiar}>{copiado ? "Copiado" : "Copiar"}</LinkAcao>
          <Tx style={{ color: K.ink3 }}>·</Tx>
          <LinkAcao testID="hub-texto-fila" ligado={pronto && !naFila} onPress={porNaFila}>{naFila ? "Pondo na fila…" : "Pôr na fila do dia"}</LinkAcao>
          </View>
        </View>
      )}

      <Pressable testID="hub-fechada-so-abrir" accessibilityRole="link" onPress={soAbrir} hitSlop={{ top: 8, bottom: 8 }} {...FOCO}
        style={{ alignSelf: "flex-start", minHeight: celular ? 44 : 28, marginTop: celular ? -4 : 0, justifyContent: "center", borderRadius: 8 }}>
        <Tx style={{ fontSize: 13.5, fontWeight: "600", color: K.acc, lineHeight: 20, textDecorationLine: "underline" }}>Só abrir a conversa no WhatsApp, sem texto</Tx>
      </Pressable>

      {!!aviso && <Tx testID="hub-texto-aviso" accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: aviso.ok ? K.ok : K.warn }}>{aviso.texto}</Tx>}

      {menuAberto && !celular && (
        <Camada>
          <View testID="hub-fechada-menu-camada" style={WEB && !EM_TESTE ? ({ position: "fixed", left: 0, top: 0, right: 0, bottom: 0, zIndex: 9999 } as any) : undefined}>
            {!EM_TESTE && <Pressable accessible={false} focusable={false} testID="hub-fechada-menu-fundo" onPress={() => fecharMenu(false)} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 } as any} />}
            <View ref={caixaMenu} testID="hub-fechada-menu" {...({ role: "menu", "aria-label": "Textos prontos", dataSet: { waFoco: "1" } } as any)}
              {...({ onKeyDown: (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fecharMenu(); return; } tratarSetas(e, { selector: '[role="menuitem"]', circular: true }); } } as any)}
              style={[superficie.solida(16), { width: menuAberto.w, padding: 6 },
                WEB && !EM_TESTE ? ({ position: "fixed", left: menuAberto.x, ...(menuAberto.abreEmCima ? { bottom: (typeof window !== "undefined" ? window.innerHeight : 0) - menuAberto.y } : { top: menuAberto.y }), boxShadow: "0 18px 40px rgba(0,0,0,.35)" } as any) : null]}>
              {textos.map((x) => (
                <Pressable key={x.key} testID={`hub-texto-${x.key}`} {...({ role: "menuitem" } as any)} accessibilityLabel={x.titulo} onPress={() => escolherDoMenu(x)}
                  style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 10 }}>
                  <Tx style={{ fontSize: 14, fontWeight: x.key === chip ? "800" : "600", lineHeight: 20 }}>{x.titulo}</Tx>
                </Pressable>
              ))}
            </View>
          </View>
        </Camada>
      )}

      {qr && <JanelaQr nome={desconhecido ? "" : nome} url={qr} onFechar={() => setQr(null)} />}
    </View>
  );
}
