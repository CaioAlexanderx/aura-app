// ============================================================
// AURA. — Painel de estreia: a tela (30/12/2026)
//
// Mockups aprovados: Main (390) e F1-Painel-de-estreia-computador (1440). As
// superfícies e a luz são as do Painel no Vidro; nada desfoca o que está atrás
// do vidro, porque o fundo se move. Quem decide se aparece: useEstreia.
// ============================================================
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { SkeletonDashboard, SkeletonStyle } from "@/components/Skeleton";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { Feixe, marca } from "@/components/painel-vidro/movimento";
import { IconeNoTom, Traco } from "@/components/painel-vidro/pecas";
import { ICONE, LUZ, SECAO, TOM, segundoNivel } from "@/components/painel-vidro/tons";
import { TEXTOS_ESTREIA as T, type FaixaDaEstreia } from "./regras";

const D = {
  camera: "M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z M12 17a4 4 0 100-8 4 4 0 000 8z",
  carrinho: "M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6 M9 22a1 1 0 100-2 1 1 0 000 2z M20 22a1 1 0 100-2 1 1 0 000 2z",
  fone: "M3 18v-6a9 9 0 0118 0v6 M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3z M3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z",
};
const LINHA = { flexDirection: "row" as const, alignItems: "center" as const };

/** O vidro que chama pela luz do contorno. */
function Luz({ celular, forte, style, testID, children }: { celular: boolean; forte?: boolean; style?: any; testID?: string; children: ReactNode }) {
  const [degrade, chapado] = celular ? [SECAO.cartao, SECAO.cartaoChapado] : [SECAO.leve, SECAO.leveChapado];
  return (
    <View testID={testID} {...marca(forte ? "luz-forte" : "luz")} style={[{
      position: "relative", borderRadius: celular ? 20 : 16, borderWidth: 1, borderColor: LUZ.linha,
      ...(WEB ? { backgroundImage: degrade } : { backgroundColor: chapado }),
    } as any, style]}>{children}</View>
  );
}

function BotaoCheio({ children, onPress, celular, testID }: { children: string; onPress: () => void; celular: boolean; testID: string }) {
  const bola = celular ? 36 : 34;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={[{
      ...LINHA, gap: 12, minHeight: 54, borderRadius: 999, paddingLeft: 22, paddingRight: celular ? 9 : 8, backgroundColor: "#7c3aed",
      alignSelf: celular ? "stretch" : "flex-start", justifyContent: celular ? "space-between" : "flex-start",
    }, WEB ? ({
      backgroundImage: GRAD_BTN,
      boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
    } as any) : null]}>
      <Text style={tx(16, "#fff", "700", { flexShrink: 1 })}>{children}</Text>
      <View style={{ width: bola, height: bola, borderRadius: bola / 2, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <Traco d={D.camera} tam={celular ? 17 : 16} cor="#fff" traco={2.2} />
      </View>
    </Pressable>
  );
}

function PilulaComIcone({ d, children, onPress, testID }: { d: string; children: string; onPress: () => void; testID: string }) {
  return (
    <Pilula onPress={onPress} testID={testID} estilo={{ paddingHorizontal: 15, flexShrink: 0, alignSelf: "flex-start" }}>
      <Traco d={d} tam={16} cor={C.ink} />
      <Text style={tx(13.5, C.ink, "600", WEB ? { whiteSpace: "nowrap" } : undefined)}>{children}</Text>
    </Pilula>
  );
}

function LinkDaEstreia({ children, onPress, testID, disabled, estilo }: { children: string; onPress: () => void; testID: string; disabled?: boolean; estilo?: any }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" testID={testID} style={[{ minHeight: 44, justifyContent: "center", flexShrink: 0, opacity: disabled ? 0.5 : 1 }, estilo]}>
      <Text style={tx(14, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}

function Faixa({ faixa, celular, onAssinar }: { faixa: NonNullable<FaixaDaEstreia>; celular: boolean; onAssinar: () => void }) {
  const texto = tx(celular ? 13.5 : 14.5, C.ink, "700", { lineHeight: celular ? 18 : 20, flexShrink: 1, minWidth: 0 });
  if (faixa.tipo === "teste") {
    return (
      <Luz celular={celular} testID="estreia-faixa-teste" style={{ ...LINHA, gap: celular ? 10 : 12, minHeight: celular ? 48 : 52, paddingVertical: celular ? 2 : 6, paddingRight: celular ? 4 : 8, paddingLeft: celular ? 14 : 16 }}>
        <Text style={[texto, { flex: 1 }]}>{faixa.texto}</Text>
        <Pilula onPress={onAssinar} testID="estreia-assinar">{T.assinar}</Pilula>
      </Luz>
    );
  }
  return (
    <Luz celular={celular} testID="estreia-faixa-caixa" style={{ ...LINHA, flexWrap: celular ? "nowrap" : "wrap", columnGap: celular ? 10 : 12, minHeight: celular ? 48 : 52, paddingVertical: 8, paddingHorizontal: celular ? 14 : 16 }}>
      {celular ? <IconeNoTom d={D.carrinho} tom="acao" lado={30} raio={10} tam={15} /> : null}
      <Text style={texto}>{T.caixaSemPrazo}</Text>
      {!celular && faixa.apoio ? <Text testID="estreia-resto" style={tx(14, C.ink2, "400", { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0 })}>{faixa.apoio}</Text> : null}
    </Luz>
  );
}

export type AcoesDaEstreia = {
  /** Sem o envio de fotos, não existe: "Fotografar a primeira peça" vira o principal. */
  mandarFoto?: () => void;
  fotografarPeca: () => void;
  /** Sem o Caixa, não existe. */
  abrirCaixa?: () => void;
  /** A venda de ensaio. Sem o Caixa, não existe. */
  ensaiar?: () => void;
  /** Só para quem ainda não confirmou o e-mail. */
  reenviar?: () => Promise<void>;
  assinar: () => void;
  verCompleto: () => void;
};

export function PainelDeEstreia({ celular, meta, saudacao, faixa, prazo, codigo, envio, acoes }: {
  celular: boolean;
  meta: string;
  saudacao: string;
  faixa: FaixaDaEstreia;
  /** "amanhã, 10h". Sem prazo, a etiqueta não existe. */
  prazo?: string | null;
  /** O código que abre o envio no celular. Só no computador e com o envio ligado. */
  codigo?: ReactNode;
  /** O que a loja já mandou: entra no lugar do cartão que chama. */
  envio?: ReactNode;
  acoes: AcoesDaEstreia;
}) {
  const [reenviando, setReenviando] = useState(false);
  const comFoto = !!acoes.mandarFoto;
  const reenviar = () => {
    if (reenviando || !acoes.reenviar) return;
    setReenviando(true);
    acoes.reenviar().finally(() => setReenviando(false));
  };

  const etiqueta = comFoto && prazo ? (
    <View testID="estreia-prazo" style={{ ...LINHA, gap: 5, minHeight: 24, paddingHorizontal: 9, borderRadius: 12, alignSelf: "flex-start", backgroundColor: TOM.neutro.fundo }}>
      <Traco d={ICONE.prazo} tam={12} cor={celular ? C.ink2 : TOM.neutro.texto} traco={2.6} />
      <Text style={tx(12, celular ? C.ink2 : TOM.neutro.texto, "700", { lineHeight: 16 })}>{"pronto até " + prazo}</Text>
    </View>
  ) : null;
  const texto = comFoto ? T.foto : T.peca;
  const botao = comFoto
    ? <BotaoCheio celular={celular} onPress={acoes.mandarFoto!} testID="estreia-mandar-foto">{T.mandarFoto}</BotaoCheio>
    : <BotaoCheio celular={celular} onPress={acoes.fotografarPeca} testID="estreia-fotografar">{T.fotografarPeca}</BotaoCheio>;
  const abrirCaixa = acoes.abrirCaixa
    ? <PilulaComIcone d={D.carrinho} onPress={acoes.abrirCaixa} testID="estreia-caixa">{T.abrirCaixa}</PilulaComIcone>
    : null;
  // Junto do Caixa. Loja que não vende sem cadastrar não tem aquele cartão: o link fica solto.
  const linkDoEnsaio = acoes.ensaiar ? <LinkDaEstreia onPress={acoes.ensaiar} testID="estreia-ensaio" estilo={{ alignSelf: "flex-start", ...(abrirCaixa ? null : { paddingHorizontal: 4 }) }}>{T.ensaio}</LinkDaEstreia> : null;
  // Sem nada para a coluna da direita, o cartão principal fica do mesmo tamanho
  // e o link desce para baixo dele.
  const temColuna = !!abrirCaixa || !!acoes.reenviar;
  const linkCompleto = <LinkDaEstreia onPress={acoes.verCompleto} testID="estreia-completo" estilo={{ alignSelf: "flex-start", paddingHorizontal: 4, ...(temColuna ? null : { marginTop: 14 }) }}>{T.completo}</LinkDaEstreia>;
  const linkDoEmail = <LinkDaEstreia onPress={reenviar} disabled={reenviando} testID="estreia-reenviar">{T.reenviar}</LinkDaEstreia>;

  if (celular) {
    return (
      <Rolagem celular>
        {faixa ? <Faixa faixa={faixa} celular onAssinar={acoes.assinar} /> : null}
        <Meta tamanho={11} testID="estreia-meta">{meta}</Meta>
        <View style={[{ gap: 8 }, animaRise(0)]}>
          <TituloCfg tamanho={40} testID="estreia-saudacao">{saudacao}</TituloCfg>
          <Text style={tx(17, C.ink2, "400", { lineHeight: 25 })}>{T.frase}</Text>
        </View>
        {envio || <Luz celular forte testID="estreia-principal" style={[{ padding: 18, gap: 12 }, animaRise(0.05)]}>
          <Feixe raio={20} />
          <View style={{ ...LINHA, gap: 12 }}>
            <IconeNoTom d={D.camera} tom="acao" lado={44} raio={15} tam={20} />
            <Meta tamanho={11}>{T.comece}</Meta>
          </View>
          <Text style={tx(15.5, C.ink, "400", { lineHeight: 22.5 })}>{texto}</Text>
          {etiqueta}
          {botao}
        </Luz>}
        {abrirCaixa ? (
          <View style={[segundoNivel(20), { padding: 14 }, linkDoEnsaio ? { paddingBottom: 4 } : null]}>
            <View style={{ ...LINHA, gap: 12 }}>
              <Text style={tx(14, C.ink2, "400", { lineHeight: 20, flex: 1, minWidth: 0 })}>{T.balcao}</Text>
              {abrirCaixa}
            </View>
            {linkDoEnsaio}
          </View>
        ) : linkDoEnsaio}
        {acoes.reenviar ? (
          <View testID="estreia-email" style={{ ...LINHA, gap: 10, paddingHorizontal: 4 }}>
            <Text style={tx(13, C.ink3, "400", { flex: 1, minWidth: 0 })}>{T.email}</Text>
            {linkDoEmail}
          </View>
        ) : null}
        <LinkDaEstreia onPress={acoes.verCompleto} testID="estreia-completo" estilo={{ marginTop: "auto", alignSelf: "center" }}>{T.completo}</LinkDaEstreia>
      </Rolagem>
    );
  }

  return (
    <Rolagem celular={false}>
      {faixa ? <Faixa faixa={faixa} celular={false} onAssinar={acoes.assinar} /> : null}
      <View style={[{ gap: 10, marginVertical: 28 }, animaRise(0)]}>
        <Meta tamanho={12} testID="estreia-meta">{meta}</Meta>
        <TituloCfg tamanho={60} testID="estreia-saudacao">{saudacao}</TituloCfg>
        <Text style={tx(19, C.ink2, "400", { lineHeight: 26 })}>{T.frase}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
        {envio ? <View style={{ flexGrow: 3, flexShrink: 1, flexBasis: 520, minWidth: 0, maxWidth: temColuna ? undefined : 652 }}>{envio}</View> : <Luz celular={false} forte testID="estreia-principal" style={[{ flexGrow: 3, flexShrink: 1, flexBasis: 520, minWidth: 0, maxWidth: temColuna ? undefined : 652, padding: 28, ...LINHA, flexWrap: "wrap", gap: 28 }, animaRise(0.05)]}>
          <Feixe raio={16} />
          <View style={{ flexGrow: 2, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: 16 }}>
            <Meta tamanho={12}>{T.comece}</Meta>
            <Text style={tx(21, C.ink, "600", { lineHeight: 30, letterSpacing: -0.21 })}>{texto}</Text>
            {etiqueta}
            {botao}
          </View>
          {comFoto ? codigo : null}
        </Luz>}
        {temColuna ? <View style={{ flexGrow: 2, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: 14 }}>
          {abrirCaixa ? (
            <View style={[segundoNivel(20), { padding: 18, gap: 12 }]}>
              <Text style={tx(15.5, C.ink2, "400", { lineHeight: 22 })}>{T.balcao}</Text>
              {abrirCaixa}
              {linkDoEnsaio}
            </View>
          ) : linkDoEnsaio}
          {acoes.reenviar ? (
            <View testID="estreia-email" style={[segundoNivel(20), { ...LINHA, gap: 12, paddingVertical: 12, paddingHorizontal: 18 }]}>
              <Text style={tx(14, C.ink2, "400", { flex: 1, minWidth: 0 })}>{T.email}</Text>
              {linkDoEmail}
            </View>
          ) : null}
          {linkCompleto}
        </View> : null}
      </View>
      {temColuna ? null : <>{linkDoEnsaio ? <View style={{ marginTop: 14 }}>{linkDoEnsaio}</View> : null}{linkCompleto}</>}
    </Rolagem>
  );
}

function Rolagem({ celular, children }: { celular: boolean; children: ReactNode }) {
  return (
    <ScrollView testID="painel-de-estreia" style={{ flex: 1, position: "relative", zIndex: 1 }} contentContainerStyle={celular
      ? { flexGrow: 1, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 20, gap: 14, width: "100%" }
      : { paddingTop: 26, paddingHorizontal: 32, paddingBottom: 44, maxWidth: 1160, alignSelf: "center", width: "100%" }}>
      {children}
    </ScrollView>
  );
}

/** Ainda não se sabe qual Painel é: o carregando de sempre, sem prometer nenhum dos dois. */
export function EsperaDoPainel({ celular }: { celular: boolean }) {
  return (
    <View testID="painel-espera" style={{ flex: 1, zIndex: 1, width: "100%", maxWidth: 1160, alignSelf: "center", paddingTop: celular ? 16 : 26, paddingHorizontal: celular ? 16 : 32 }}>
      <SkeletonStyle />
      <SkeletonDashboard />
    </View>
  );
}
