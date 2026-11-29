// ============================================================
// ConversaFechadaNova — a conversa FECHADA na tela nova (artboard Fechada, contrato E2 seção 6)
//
// Um dia depois da última mensagem da cliente a conversa fecha para a Aura. Falar primeiro é pelo WhatsApp da
// própria loja, de graça, com o texto pronto: sai o convite pago e os avisos do mês.
//   Computador: "Abrir no WhatsApp Web" (janela ao lado) é o principal; QR, "Copiar o texto" e "Pôr na fila do
//     dia" são alternativas.
//   Celular: "Abrir no meu WhatsApp" (wa.me).
// Os 4 textos vêm de GET /hub/conversations/:id/textos; os trechos marcados (produto, dia…) a lojista muda na
// prévia. Sem a rota (servidor antigo) ou sem textos, cai no botão simples do celular (ChamarPeloCelular).
// ============================================================
import React, { useMemo, useState } from "react";
import { View, TextInput, Linking, ActivityIndicator } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { tourTarget } from "@/utils/tourTarget";
import { copyToClipboard } from "@/utils/clipboard";
import { filaApi, fraseDoErro, type TextoDaConversa } from "@/services/filaApi";
import { reler } from "@/stores/waFila";
import { BotaoPrincipal, K, Meta, Pilula, SANS, Tx, superficie, web } from "../conversasUi";
import { tratarSetas } from "../teclado";
import { ChamarPeloCelular } from "../ChamarPeloCelular";
import { caracteristicasDaJanela, ehCelular, FRASE_BLOQUEADO, urlCelular, urlWeb } from "./envio";
import { JanelaQr } from "./FilaDoDia";

/** Pílulas pequenas (36 px de desenho) com 44 px de área de toque. */
const SLOP = { top: 4, bottom: 4, left: 2, right: 2 };

/** Junta as partes do texto com os valores de agora (campos sem valor ficam vazios). */
export function montarTexto(tx: TextoDaConversa, valores: Record<string, string>): string {
  return tx.partes.map((p) => {
    if (typeof p === "string") return p;
    const f = tx.campos.find((c) => c.key === p.campo);
    return (f?.auto ? f.valor || "" : valores[`${tx.key}.${p.campo}`] || "").trim();
  }).join("").replace(/[ \t]{2,}/g, " ").trim();
}

export function ConversaFechadaNova({ companyId, convId, nome, telefone }: {
  companyId: string; convId: string;
  /** Primeiro nome da cliente (ou "o cliente"). */
  nome: string;
  telefone: string;
}) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [naFila, setNaFila] = useState(false);
  const celular = useMemo(() => ehCelular(), []);

  const { data, isLoading, isError } = useQuery<{ textos: TextoDaConversa[] }>({
    queryKey: ["hub-textos-fechada", companyId, convId],
    queryFn: () => filaApi.textosDaConversa(companyId, convId),
    retry: false,
  });
  const textos = (data?.textos || []).filter((x) => x && Array.isArray(x.partes));
  const atual = textos.find((x) => x.key === escolhido) || textos[0];

  if (isLoading) return <View style={{ alignItems: "center", paddingVertical: 16 }}><ActivityIndicator color={K.acc} /></View>;
  // Servidor sem a rota (ou sem textos): o botão simples do celular, como antes.
  if (isError || !atual) return <ChamarPeloCelular variante="fechada" telefone={telefone} nome={nome === "o cliente" ? undefined : nome} />;

  const nomeCurto = nome === "o cliente" ? "a cliente" : nome;
  const livres = atual.campos.filter((c) => !c.auto);
  const faltando = livres.some((c) => !(valores[`${atual.key}.${c.key}`] || "").trim());
  const texto = montarTexto(atual, valores);
  const slot: any = { backgroundColor: "rgba(196,181,253,.22)", fontWeight: "700", ...web({ boxShadow: "inset 0 -1.5px 0 #c4b5fd", paddingLeft: 4, paddingRight: 4, borderRadius: 6 }) };

  const abrirWeb = () => {
    if (faltando) return;
    const url = urlWeb(telefone, texto);
    if (!url) { setAviso({ ok: false, texto: "O telefone desta conversa não é válido para abrir o WhatsApp." }); return; }
    let w: Window | null = null;
    try { w = window.open(url, "_blank", caracteristicasDaJanela()); } catch { w = null; }
    setAviso(w ? null : { ok: false, texto: FRASE_BLOQUEADO });
  };
  const abrirCelular = () => {
    if (faltando) return;
    const url = urlCelular(telefone, texto);
    if (!url) { setAviso({ ok: false, texto: "O telefone desta conversa não é válido para abrir o WhatsApp." }); return; }
    void Linking.openURL(url).catch(() => {});
  };
  const abrirQr = () => { if (faltando) return; const url = urlCelular(telefone, texto); if (url) setQr(url); };
  const copiar = async () => { if (faltando) return; const ok = await copyToClipboard(texto); setCopiado(ok); if (ok) setTimeout(() => setCopiado(false), 3000); };
  const porNaFila = async () => {
    if (naFila || faltando) return;
    setNaFila(true);
    try {
      await filaApi.porNaFila(companyId, { conversation_id: convId, texto });
      void reler();
      setAviso({ ok: true, texto: `Pronto: a conversa com ${nome === "o cliente" ? "a cliente" : nome} está na fila do dia.` });
    } catch (e: any) {
      setAviso({ ok: false, texto: fraseDoErro(e, "Não consegui pôr na fila agora. Tente de novo.") });
    } finally { setNaFila(false); }
  };

  return (
    <View testID="hub-fechada-nova" {...tourTarget("wa.convite")} style={{ gap: 12 }}>
      <Tx style={{ fontSize: 15, fontWeight: "600" }}>{`Para chamar ${nomeCurto}, escolha o texto:`}</Tx>
      <View accessibilityRole="radiogroup" accessibilityLabel="Texto pronto" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
        {...({ dataSet: { waFoco: "1" }, onKeyDown: (e: any) => tratarSetas(e, { selector: '[role="radio"]', seleciona: true, circular: true, horizontal: true }) } as any)}>
        {textos.map((x) => (
          <Pilula key={x.key} role="radio" testID={`hub-texto-${x.key}`} on={x.key === atual.key} semTab={x.key !== atual.key}
            onPress={() => { setEscolhido(x.key); setAviso(null); }}>
            {x.titulo}
          </Pilula>
        ))}
      </View>

      <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
        <View testID="hub-texto-previa" style={[{
          maxWidth: "100%", paddingTop: 10, paddingHorizontal: 14, paddingBottom: 8, borderRadius: 20, borderBottomRightRadius: 6,
          borderWidth: 1, borderColor: K.bolhaOutBorda, backgroundColor: K.bolhaOutFb,
        }, web({ backgroundImage: K.bolhaOut })]}>
          <Tx style={{ fontSize: 15, lineHeight: 22 }}>
            {atual.partes.map((p, i) => {
              if (typeof p === "string") return <Tx key={i} style={{ fontSize: 15, lineHeight: 22 }}>{p}</Tx>;
              const f = atual.campos.find((x) => x.key === p.campo);
              if (f?.auto) return <Tx key={i} style={{ fontSize: 15, lineHeight: 22 }}>{f.valor || ""}</Tx>;
              const v = valores[`${atual.key}.${p.campo}`] || "";
              return <Tx key={i} style={[{ fontSize: 15, lineHeight: 22 }, slot]}>{v || `[${f?.rotulo || p.campo}]`}</Tx>;
            })}
          </Tx>
          <Tx style={{ fontSize: 12, color: K.ink3, textAlign: "right", marginTop: 3, lineHeight: 16 }}>prévia · você muda os trechos marcados</Tx>
        </View>
      </View>

      {livres.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {livres.map((f) => (
            <View key={f.key} style={{ flexGrow: 1, minWidth: 180, gap: 4 }}>
              <Meta style={{ fontSize: 11 }}>{f.rotulo}</Meta>
              <TextInput
                testID={`hub-texto-campo-${f.key}`} accessibilityLabel={f.rotulo} value={valores[`${atual.key}.${f.key}`] || ""}
                onChangeText={(v) => setValores((m) => ({ ...m, [`${atual.key}.${f.key}`]: v }))}
                placeholder={f.exemplo} placeholderTextColor={K.ink3}
                style={[superficie.seca(999), { minHeight: 44, paddingHorizontal: 16, fontSize: 14, color: K.ink, fontFamily: SANS }] as any}
              />
            </View>
          ))}
        </View>
      )}
      {faltando && <Tx testID="hub-texto-falta" style={{ fontSize: 13, color: K.ink3, lineHeight: 18 }}>Preencha os trechos marcados para continuar.</Tx>}

      {celular ? (
        <View style={{ gap: 10 }}>
          <BotaoPrincipal testID="hub-abrir-no-celular" disabled={faltando} onPress={abrirCelular} style={{ alignSelf: "stretch", justifyContent: "space-between" }}>Abrir no meu WhatsApp</BotaoPrincipal>
          <Tx style={{ fontSize: 13.5, color: K.ink2, lineHeight: 20 }}>{`Abre o WhatsApp da loja na conversa com ${nomeCurto}, com o texto pronto. É só enviar.`}</Tx>
        </View>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Tx style={{ flex: 1, flexBasis: 260, fontSize: 13.5, color: K.ink2, lineHeight: 20, maxWidth: 520 }}>
            {`Abre o WhatsApp Web na conversa com ${nomeCurto}, com o texto pronto. Quando ${nome === "o cliente" ? "a cliente" : nome} responder, a conversa abre de novo aqui.`}
          </Tx>
          <BotaoPrincipal testID="hub-abrir-no-whatsapp-web" disabled={faltando} onPress={abrirWeb}>Abrir no WhatsApp Web</BotaoPrincipal>
        </View>
      )}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {!celular && <Pilula pequena hitSlop={SLOP} disabled={faltando} onPress={abrirQr} testID="hub-texto-qr">Mandar pelo celular (QR)</Pilula>}
        <Pilula pequena hitSlop={SLOP} disabled={faltando} onPress={copiar} testID="hub-texto-copiar">{copiado ? "Texto copiado" : "Copiar o texto"}</Pilula>
        <Pilula pequena hitSlop={SLOP} disabled={faltando || naFila} onPress={porNaFila} testID="hub-texto-fila">{naFila ? "Pondo na fila…" : "Pôr na fila do dia"}</Pilula>
      </View>

      {!!aviso && <Tx testID="hub-texto-aviso" accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: aviso.ok ? K.ok : K.warn }}>{aviso.texto}</Tx>}

      {celular && (
        <View style={[superficie.seca(20), { padding: 14, gap: 6 }]}>
          <Tx style={{ fontSize: 14.5, fontWeight: "700", lineHeight: 20 }}>Por que não sai daqui?</Tx>
          <Tx style={{ fontSize: 13.5, color: K.ink2, lineHeight: 20 }}>Chamar quem não escreveu há mais de um dia só sai pelo celular. Responder quem te chamou sai daqui mesmo.</Tx>
        </View>
      )}

      {qr && <JanelaQr nome={nomeCurto === "a cliente" ? "" : nome} url={qr} onFechar={() => setQr(null)} />}
    </View>
  );
}
