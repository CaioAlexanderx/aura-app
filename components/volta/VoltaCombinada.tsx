// ============================================================
// AURA. — Volta combinada: a tela (30/12/2026)
//
// Mockup aprovado: F2-Volta-combinada. Cobre a tela de onde veio; fechar ou
// combinar devolve a pessoa a `onFechar`. A permissão do navegador só é pedida
// no toque de "Avisar no meu celular", nunca antes.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { IconeNoTom, Traco } from "@/components/painel-vidro/pecas";
import { SECAO } from "@/components/painel-vidro/tons";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { useToast } from "@/components/Toast";
import { GuiaInstalarIphone } from "@/components/GuiaInstalarIphone";
import { useAvisosNoAparelho } from "@/hooks/useAvisosNoAparelho";
import { useInstalarApp } from "@/hooks/useInstalarApp";
import { voltaApi, type Volta } from "@/services/voltaApi";
import {
  HORAS_A_VISTA, TEXTOS_VOLTA as T, caminhoDoAviso, outrasHoras, previaDaMensagem, textoDaPergunta, textoDoRodape, type Momento,
} from "./regras";
import { useVolta } from "./useVolta";

export const D = {
  sino: "M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.73 21a2 2 0 01-3.46 0",
  celular: "M17 2H7a2 2 0 00-2 2v16a2 2 0 002 2h10a2 2 0 002-2V4a2 2 0 00-2-2z M12 18h.01",
  email: "M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1z M3 7l9 6 9-6",
  fechar: "M18 6L6 18 M6 6l12 12",
  certo: "M20 6L9 17l-5-5",
};

export function BotaoCheio({ children, d, onPress, ocupado, testID }: { children: string; d: string; onPress: () => void; ocupado?: boolean; testID?: string }) {
  return (
    <Pressable onPress={onPress} disabled={ocupado} accessibilityRole="button" accessibilityState={{ disabled: !!ocupado, busy: !!ocupado }} testID={testID}
      style={[{
        flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 54, paddingLeft: 22, paddingRight: 9, paddingVertical: 9,
        borderRadius: 999, backgroundColor: "#7c3aed", opacity: ocupado ? 0.65 : 1,
      }, WEB ? ({
        backgroundImage: GRAD_BTN,
        boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
      } as any) : null]}>
      <Text style={tx(16, "#fff", "700", { flexShrink: 1 })}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={d} tam={17} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

/** As pílulas de hora: as três do mockup e "Outra", que abre o resto. */
export function EscolhaDaHora({ hora, horas, onHora, rotulo }: { hora: number; horas: number[]; onHora: (h: number) => void; rotulo: string }) {
  const outras = outrasHoras(horas);
  const [abertas, setAbertas] = useState(() => outras.includes(hora));
  const pilula = (h: number) => (
    <Pilula key={h} on={h === hora} onPress={() => onHora(h)} testID={"volta-hora-" + h}
      extra={{ accessibilityRole: "radio", accessibilityState: { checked: h === hora }, ...(WEB ? { "aria-checked": h === hora } : null) }}
      estilo={{ flex: 1, minHeight: 46, paddingHorizontal: 0 }}>{h + "h"}</Pilula>
  );
  return (
    <View style={{ gap: 8 }} accessibilityLabel={rotulo} {...({ accessibilityRole: "radiogroup" } as any)}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {HORAS_A_VISTA.map(pilula)}
        {outras.length ? (
          <Pilula onPress={() => setAbertas((v) => !v)} testID="volta-hora-outra" extra={WEB ? { "aria-expanded": abertas } : undefined}
            estilo={{ flex: 1, minHeight: 46, paddingHorizontal: 0 }}>{T.outra}</Pilula>
        ) : null}
      </View>
      {abertas ? <View style={{ flexDirection: "row", gap: 8 }}>{outras.map(pilula)}</View> : null}
    </View>
  );
}

function Conteudo({ volta, loja, momento, guardar, onFechar }: { volta: Volta; loja: string; momento: Momento; guardar: (v: Volta) => void; onFechar: () => void }) {
  const { width } = useWindowDimensions();
  const celular = width <= LARGURA_CELULAR;
  const app = useInstalarApp();
  const computador = app.plataforma === "desktop";
  const { estado, ligar } = useAvisosNoAparelho(loja);
  const [hora, setHora] = useState(volta.hora ?? 9);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(false);
  const [guia, setGuia] = useState(false);
  /** Depois de combinar: por onde vai chegar. */
  const [canal, setCanal] = useState<"aparelho" | "email" | null>(null);
  /** Já pediu para combinar: fechar com a pergunta do navegador aberta não vira recusa. */
  const pediu = useRef(false);
  useCfgBase();
  // "Venda registrada!" não fica por cima do X.
  useEffect(() => { useToast.setState({ toasts: [] }); }, []);

  const caminho = caminhoDoAviso({ estado, instalado: app.instalado, podeInstalar: app.podeInstalar, ehIphone: app.ehIphone, computador });
  const previa = previaDaMensagem(volta, momento, hora);

  const combinar = async () => {
    if (ocupado) return;
    pediu.current = true;
    setOcupado(true);
    setErro(false);
    // Direto do toque: o navegador só pergunta depois de um gesto.
    const permissao = caminho.canal === "aparelho" ? ligar() : Promise.resolve(null);
    try {
      guardar(await voltaApi.combinar(loja, hora));
      setCanal((await permissao) === "ativo" ? "aparelho" : "email");
    } catch {
      pediu.current = false;
      setErro(true);
    } finally {
      setOcupado(false);
    }
  };
  const fechar = () => {
    if (!pediu.current) {
      guardar({ ...volta, oferecer: false });
      voltaApi.recusar(loja).catch(() => { /* pergunta de novo outro dia */ });
    }
    onFechar();
  };
  const instalar = () => { if (caminho.instalar === "guia") setGuia(true); else void app.instalar(); };

  return (
    <View style={{ flex: 1, position: "relative" }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView testID="volta-combinada" style={{ flex: 1, zIndex: 1 }}
        contentContainerStyle={{ flexGrow: 1, width: "100%", maxWidth: 480, alignSelf: "center", paddingTop: celular ? 4 : 40, paddingHorizontal: 16, paddingBottom: 24, gap: 18 }}>
        <View style={{ minHeight: 60, justifyContent: "center", alignItems: "flex-end" }}>
          <Pressable onPress={fechar} accessibilityRole="button" accessibilityLabel={T.fechar} testID="volta-fechar"
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, alignItems: "center", justifyContent: "center" }}>
            <Traco d={D.fechar} tam={18} cor={C.ink2} />
          </Pressable>
        </View>
        <View style={[{ gap: 12 }, animaRise(0)]}>
          <TituloCfg tamanho={40}>{T.titulo}</TituloCfg>
          {canal ? null : <Text style={tx(16, C.ink2, "400", { lineHeight: 24 })}>{textoDaPergunta(volta, momento)}</Text>}
        </View>

        {canal ? null : <EscolhaDaHora hora={hora} horas={volta.horas || HORAS_A_VISTA} onHora={setHora} rotulo={T.ajusteHora} />}

        {previa ? (
          <View style={[{
            borderRadius: 28, borderWidth: 1, borderColor: SECAO.cartaoLinha, padding: 18, gap: 12,
            ...(WEB ? { backgroundImage: SECAO.cartao, boxShadow: SECAO.cartaoSombra } : { backgroundColor: SECAO.cartaoChapado }),
          } as any, animaRise(0.05)]}>
            <Meta>{T.recebe(hora)}</Meta>
            <View style={[superficie("dry", 18), { borderTopLeftRadius: 6, paddingVertical: 12, paddingHorizontal: 14, alignSelf: "flex-start" }]}>
              <Text testID="volta-previa" style={tx(15, C.ink, "400", { lineHeight: 22 })}>{previa}</Text>
            </View>
          </View>
        ) : null}

        <View style={{ flexGrow: 1 }} />
        <View style={{ gap: 12 }}>
          {canal ? (
            <View testID="volta-combinado" style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingBottom: 6 }} {...({ role: "status" } as any)}>
              <IconeNoTom d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={tx(18, C.ink, "800", { lineHeight: 23 })}>{T.combinado(hora)}</Text>
                <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{canal === "email" ? T.chegaPorEmail : computador ? T.chegaNoComputador : T.chegaNoCelular}</Text>
              </View>
            </View>
          ) : (
            <>
              {caminho.nota ? <Text testID="volta-nota" style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{caminho.nota}</Text> : null}
              {erro ? <Text testID="volta-erro" accessibilityRole="alert" style={tx(14, C.ink, "600", { lineHeight: 20 })}>{T.erro}</Text> : null}
              <BotaoCheio d={caminho.canal === "email" ? D.email : D.sino} onPress={combinar} ocupado={ocupado || estado === "carregando"} testID="volta-avisar">{caminho.botao}</BotaoCheio>
            </>
          )}
          {caminho.instalar ? (
            <Pilula onPress={instalar} testID="volta-instalar" estilo={{ minHeight: 50 }}>
              <Traco d={D.celular} tam={16} cor={C.ink} />
              <Text style={tx(14, C.ink, "600")}>{T.instalar}</Text>
            </Pilula>
          ) : null}
          {canal ? <Pilula onPress={fechar} testID="volta-pronto" estilo={{ minHeight: 50 }}>{T.fechar}</Pilula> : null}
          <Text style={tx(13, C.ink3, "400", { lineHeight: 18, textAlign: "center" })}>{textoDoRodape(volta.semanal)}</Text>
        </View>
      </ScrollView>
      <GuiaInstalarIphone visible={guia} onClose={() => setGuia(false)} />
    </View>
  );
}

/**
 * Monte quando `useOfertaDaVolta` disser que sim; a pessoa sai por `onFechar`,
 * tenha combinado ou não.
 */
export function VoltaCombinada({ momento, onFechar }: { momento: Momento; onFechar: () => void }) {
  const { loja, volta, guardar } = useVolta();
  // Combinar muda a resposta do servidor (não oferece mais); a tela segue com a da abertura.
  const [aberta] = useState(volta);
  if (!loja || !aberta) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onFechar} accessibilityLabel={T.titulo}>
      <Conteudo volta={aberta} loja={loja} momento={momento} guardar={guardar} onFechar={onFechar} />
    </Modal>
  );
}
