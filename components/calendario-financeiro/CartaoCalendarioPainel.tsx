// ============================================================
// AURA. — "Calendário de contas" no Painel (28/12/2026)
//
// A semana e o que vence em cada dia, com as MESMAS janelas da aba Calendário
// por cima do Painel. Mockup aprovado: Painel e Celular-Painel.
//
// Não atrasa nem derruba o Painel: entra depois dos números, só aparece com
// os dados na mão e some calado se a rota falhar (ou ainda não existir).
// Quem monta decide quem vê (módulo financeiro.calendario, fora do demo).
// No consolidado é só leitura, com a loja em cada linha.
// ============================================================
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Colors } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { C, animaRise } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TOM, cabecaDoCartao, cartaoPrincipal } from "@/components/painel-vidro/tons";
import { Feixe, Ponto, estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { toast } from "@/components/Toast";
import { CHAVE_DO_CALENDARIO, useCalendarioFinanceiro } from "@/hooks/useCalendarioFinanceiro";
import { JanelasDoCalendario, type JanelaDoCalendario } from "./JanelasDoCalendario";
import { useDinheiro } from "./pecas";
import { dataLonga, ddmm, diaDaSemana, DIAS_CURTOS, hojeEmSaoPaulo, totaisDoDia } from "./regras";
import { ICONES, T as TEMA, TONS as TONS_DO_TEMA } from "./tema";
import {
  casaDoDia, diaInicial, diasDaSemana, linhasAtrasadas, linhasDoDia, rotaNoCalendario, rotuloDaCasa, textoDaFaixa, textoDaSemana,
  type CasaDoDia, type CorDaSituacao, type LinhaDoCartao, type LinhaDoDia,
} from "./semanaDoPainel";

const IS_WEB = Platform.OS === "web";
/** Cartão mais estreito que isto usa o desenho do celular. */
const LARGURA_DO_CELULAR = 620;

const CARTEIRA = "M21 12V7H5a2 2 0 010-4h14v4 M3 5v16h18v-8H3 M18 16h.01";

// Dentro do Painel, os tons da casa (menta, pêssego e framboesa). A aba
// Calendário do Financeiro segue com os dela, em tema.ts.
const T = {
  ...TEMA, verde: TOM.bom.cheio, verdeT: TOM.bom.texto, verdeD: TOM.bom.fundo,
  vermelho: TOM.ruim.cheio, vermelhoT: TOM.ruim.texto, vermelhoD: TOM.ruim.fundo, ambarT: TOM.atenc.texto, ambarD: TOM.atenc.fundo,
};
const TONS: typeof TONS_DO_TEMA = {
  ...TONS_DO_TEMA,
  pagar: { ...TONS_DO_TEMA.pagar, fundo: T.ambarD, cor: T.ambarT, ponto: TOM.atenc.cheio },
  receber: { ...TONS_DO_TEMA.receber, fundo: T.verdeD, cor: T.verdeT, ponto: T.verde },
  atraso: { ...TONS_DO_TEMA.atraso, fundo: T.vermelhoD, cor: T.vermelhoT, nome: T.vermelhoT, borda: T.vermelho, ponto: T.vermelho },
};

const LETRAS = ["D", "S", "T", "Q", "Q", "S", "S"];
const COR_DA_LINHA: Record<LinhaDoDia["icone"], string> = { alerta: T.vermelhoT, sai: T.ambarT, entra: T.verdeT, ok: T.tinta3 };
const COR_DA_SITUACAO: Record<CorDaSituacao, string> = { atraso: T.vermelhoT, breve: T.ambarT, neutro: T.tinta2, feito: T.verdeT };

function Traco({ d, tam, cor, traco = 2 }: { d: string; tam: number; cor: string; traco?: number }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" {...(IS_WEB ? ({ "aria-hidden": true } as any) : null)}>
      <Path d={d} stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Defeito aqui dentro some com o cartão, nunca com o Painel. */
class SemDerrubarOPainel extends Component<{ children: ReactNode }, { quebrou: boolean }> {
  state = { quebrou: false };
  static getDerivedStateFromError() { return { quebrou: true }; }
  componentDidCatch(erro: unknown) { console.error("[calendario do painel]", erro); }
  render() { return this.state.quebrou ? null : this.props.children; }
}

export function CartaoCalendarioPainel() {
  return <SemDerrubarOPainel><Cartao /></SemDerrubarOPainel>;
}

function Cartao() {
  const router = useRouter();
  const qc = useQueryClient();
  const tela = useWindowDimensions();
  const [largura, setLargura] = useState(0);
  const [hoje, setHoje] = useState(() => hojeEmSaoPaulo());
  const [semana, setSemana] = useState(0);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [verAtrasadas, setVerAtrasadas] = useState(false);
  const [janela, setJanela] = useState<JanelaDoCalendario | null>(null);
  const dinheiro = useDinheiro();

  const dias = diasDaSemana(hoje, semana);
  const { data: dados, isError, consolidado, companyId } = useCalendarioFinanceiro({ start: dias[0], end: dias[6] });

  // "Hoje" é o do servidor (o relógio do aparelho pode estar errado, e o
  // Painel fica aberto de um dia para o outro).
  useEffect(() => { if (dados && dados.hoje !== hoje) setHoje(dados.hoje); }, [dados, hoje]);

  // Trocou de loja: volta para a semana de hoje e fecha o que estava aberto.
  const escopo = consolidado ? "all" : companyId;
  const escopoAntes = useRef(escopo);
  useEffect(() => {
    if (escopoAntes.current === escopo) return;
    escopoAntes.current = escopo;
    setSemana(0); setEscolhido(null); setVerAtrasadas(false); setJanela(null);
  }, [escopo]);

  // A outra semana não veio: volta para a de hoje em vez de sumir no meio do uso.
  const semResposta = isError && !dados;
  useEffect(() => {
    if (!semResposta || semana === 0) return;
    setSemana(0); setEscolhido(null);
    toast.error("Não foi possível abrir essa semana agora.");
  }, [semResposta, semana]);

  if (!dados) return null;

  const compacto = (largura || tela.width) < LARGURA_DO_CELULAR;
  // Trocando de semana, o hook segura a anterior até a nova chegar.
  const chegou = dados.periodo.start === dias[0];
  const dia = escolhido && dias.includes(escolhido) ? escolhido : diaInicial(hoje, semana);
  const faixa = textoDaFaixa(dados);
  const modoAtrasadas = verAtrasadas && !!faixa;
  const linhas = modoAtrasadas ? linhasAtrasadas(dados, consolidado) : chegou ? linhasDoDia(dados, dia, consolidado) : [];
  const { sai, entra } = totaisDoDia(dados, dia);
  const casas: CasaDoDia[] = dias.map((d) => (chegou ? casaDoDia(dados, d) : { data: d, hoje: d === hoje, linhas: [], pontos: [] }));

  const titulo = modoAtrasadas ? "Atrasadas" : (dia === hoje ? "Hoje · " : "") + dataLonga(dia);
  const totalAtrasado = dinheiro.reais(dados.atrasadas.total) + " em aberto";
  const resumo = modoAtrasadas ? (compacto ? "Toque numa para abrir." : totalAtrasado)
    : !chegou ? "Carregando…"
    : [sai ? "Sai " + dinheiro.reais(sai) : "", entra ? "Entra " + dinheiro.reais(entra) : ""].filter(Boolean).join(" · ")
      || (linhas.length ? "Tudo em dia por aqui." : "Dia livre.");
  const linkDoCalendario = (modoAtrasadas ? "Abrir as atrasadas" : "Abrir " + ddmm(dia)) + " no calendário ›";

  const irPara = (n: number) => { setSemana(n); setEscolhido(null); setVerAtrasadas(false); setJanela(null); };
  const escolher = (d: string) => { setEscolhido(d); setVerAtrasadas(false); setJanela(null); };
  const alternar = () => { setVerAtrasadas(!modoAtrasadas); setJanela(null); };
  const abrir = (l: LinhaDoCartao) => setJanela(l.alvo);
  // "Paguei" e "Recebi" vão direto para a confirmação.
  const agir = (l: LinhaDoCartao) => setJanela(l.alvo.tipo === "conta" ? { ...l.alvo, passo: "confirma" } : l.alvo);
  const nova = () => setJanela({ tipo: "nova", data: modoAtrasadas ? hoje : dia });
  const aoMudar = () => {
    qc.invalidateQueries({ queryKey: [CHAVE_DO_CALENDARIO] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  return (
    <View
      style={[cartaoPrincipal(28), s.cartao, compacto && s.cartaoCompacto, animaRise(0.2)]}
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      role="region" accessibilityLabel="Calendário de contas" testID="painel-calendario"
    >
      <View style={[s.cabecalho, cabecaDoCartao(28, compacto ? 16 : 22, compacto), { marginBottom: compacto ? 2 : 4 }, compacto && { flexWrap: "nowrap" }]}>
        <View style={s.selo}><Traco d={CARTEIRA} tam={compacto ? 17 : 18} cor={Colors.violet3} /></View>
        <View style={[s.titulos, compacto && { flexBasis: 0 }]}>
          <Text role="heading" aria-level={2} style={[s.titulo, compacto && { fontSize: 15 }]}>Calendário de contas</Text>
          <Text style={s.apoio} {...(compacto ? ({ "aria-live": "polite" } as any) : null)}>{compacto ? textoDaSemana(dias) : "O que vence nesta semana"}</Text>
        </View>
        {compacto ? (
          <>
            <Seta sinal="‹" rotulo="Semana anterior" onPress={() => irPara(semana - 1)} grande />
            <Seta sinal="›" rotulo="Próxima semana" onPress={() => irPara(semana + 1)} grande />
          </>
        ) : (
          <>
            <View style={s.semana}>
              <Seta sinal="‹" rotulo="Semana anterior" onPress={() => irPara(semana - 1)} />
              <Text style={s.semanaTxt} aria-live="polite">{textoDaSemana(dias)}</Text>
              <Seta sinal="›" rotulo="Próxima semana" onPress={() => irPara(semana + 1)} />
            </View>
            <Pressable onPress={() => irPara(0)} accessibilityRole="button" testID="painel-calendario-hoje"
              style={({ hovered }: any) => [s.hoje, hovered && s.sobre]}>
              <Text style={s.hojeTxt}>Hoje</Text>
            </Pressable>
            {!consolidado && (
              <Pressable onPress={nova} accessibilityRole="button" testID="painel-calendario-nova"
                style={({ hovered }: any) => [s.nova, hovered && { opacity: 0.92 }]}>
                <Traco d={ICONES.mais} tam={13} cor="#fff" traco={2.4} />
                <Text style={s.novaTxt}>Nova conta</Text>
              </Pressable>
            )}
          </>
        )}
      </View>

      {!!faixa && (compacto ? (
        <Pressable onPress={alternar} accessibilityRole="button" aria-pressed={modoAtrasadas} testID="painel-calendario-atrasadas" {...marca("luz-forte")} style={[estiloDaLuz, s.faixaCompacta]}>
          <Feixe raio={16} />
          <Ponto cor={C.acc2} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text style={[s.faixaTxt, { fontWeight: "700" }]}>{faixa}</Text>
            <Text style={{ fontSize: 12, color: T.tinta2 }}>{totalAtrasado}</Text>
          </View>
          <Text style={{ fontSize: 12.5, fontWeight: "700", color: Colors.violet3 }}>{modoAtrasadas ? "Voltar" : "Ver"}</Text>
        </Pressable>
      ) : (
        <View {...marca("luz-forte")} style={[estiloDaLuz, s.faixa]}>
          <Feixe raio={16} />
          <Ponto cor={C.acc2} />
          <Text style={[s.faixaTxt, { fontSize: 13.5, fontWeight: "700", flexGrow: 1, flexShrink: 1, flexBasis: 220 }]}>{faixa + " · " + dinheiro.reais(dados.atrasadas.total)}</Text>
          <Pilula peq onPress={alternar} testID="painel-calendario-atrasadas" extra={IS_WEB ? { "aria-pressed": modoAtrasadas } : undefined} estilo={{ minHeight: 32 }}>{modoAtrasadas ? "Voltar para o dia" : "Ver atrasadas"}</Pilula>
        </View>
      ))}

      <View role="group" aria-label="Dias da semana" style={{ flexDirection: "row", gap: compacto ? 4 : 8 }}>
        {casas.map((c) => {
          const Casa = compacto ? CasaCompacta : CasaLarga;
          return <Casa key={c.data} casa={c} escolhida={!modoAtrasadas && c.data === dia} onPress={() => escolher(c.data)} curto={dinheiro.curto} rotulo={rotuloDaCasa(c, dinheiro.reais)} />;
        })}
      </View>

      <View>
        <View style={compacto ? { gap: 2, paddingTop: 2, paddingBottom: 10 } : s.cabecalhoDoDia} aria-live="polite">
          <Text style={{ fontSize: compacto ? 14.5 : 15, fontWeight: "700", color: Colors.ink }}>{titulo}</Text>
          <Text style={{ fontSize: compacto ? 12 : 12.5, color: T.tinta2 }}>{resumo}</Text>
        </View>
        {linhas.map((l) => (compacto
          ? <LinhaCompacta key={l.chave} linha={l} valor={dinheiro.curto(l.valor)} falado={dinheiro.reais(l.valor)} onPress={() => abrir(l)} />
          : <LinhaLarga key={l.chave} linha={l} valor={dinheiro.curto(l.valor)} falado={dinheiro.reais(l.valor)} onPress={() => abrir(l)} onAcao={() => agir(l)} />
        ))}
        {!linhas.length && chegou && (
          <Text style={[s.vazio, compacto && { paddingVertical: 16 }]}>Nada vence neste dia.</Text>
        )}
      </View>

      {compacto ? (
        <>
          {!consolidado && (
            <Pressable onPress={nova} accessibilityRole="button" testID="painel-calendario-nova" style={s.novaTracejada}>
              <Traco d={ICONES.mais} tam={14} cor={Colors.violet3} traco={2.6} />
              <Text style={{ fontSize: 13.5, fontWeight: "700", color: Colors.violet3 }}>{modoAtrasadas ? "Nova conta" : "Nova conta em " + ddmm(dia)}</Text>
            </Pressable>
          )}
          <Pressable onPress={() => router.push(rotaNoCalendario(dia, modoAtrasadas) as any)} accessibilityRole="link" testID="painel-calendario-abrir" style={s.linkCompacto}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: Colors.violet3 }}>{linkDoCalendario}</Text>
          </Pressable>
        </>
      ) : (
        <View style={s.rodape}>
          <Text style={{ fontSize: 12, color: T.tinta3 }}>{consolidado ? "Clique numa conta para abrir, sem sair do Painel." : "Clique numa conta para abrir e alterar, sem sair do Painel."}</Text>
          <Pressable onPress={() => router.push(rotaNoCalendario(dia, modoAtrasadas) as any)} accessibilityRole="link" testID="painel-calendario-abrir">
            <Text style={{ fontSize: 12.5, fontWeight: "600", color: Colors.violet3 }}>{linkDoCalendario}</Text>
          </Pressable>
        </View>
      )}

      <JanelasDoCalendario janela={janela} dados={dados} companyId={companyId} somenteLeitura={consolidado} onTrocar={setJanela} onMudou={aoMudar} />
    </View>
  );
}

function Seta({ sinal, rotulo, onPress, grande }: { sinal: string; rotulo: string; onPress: () => void; grande?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo}
      style={({ hovered }: any) => [s.seta, grande && s.setaGrande, hovered && s.sobre]}>
      <Text style={{ fontSize: grande ? 20 : 18, lineHeight: grande ? 24 : 22, color: T.tinta2 }}>{sinal}</Text>
    </Pressable>
  );
}

type PropsDaCasa = { casa: CasaDoDia; escolhida: boolean; onPress: () => void; curto: (n: number) => string; rotulo: string };
/** A janela da conta abre junto do dia: a Moldura procura por data-cal-dia. */
const ancora = (data: string) => (IS_WEB ? ({ dataSet: { calDia: data } } as any) : null);

function CasaLarga({ casa, escolhida, onPress, curto, rotulo }: PropsDaCasa) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} aria-pressed={escolhida} testID={"painel-dia-" + casa.data} {...ancora(casa.data)}
      style={({ hovered }: any) => [s.casa, hovered && s.sobre, escolhida && { borderColor: Colors.violet, backgroundColor: T.violetaD }]}>
      <Text numberOfLines={1} style={s.casaSemana}>{DIAS_CURTOS[diaDaSemana(casa.data)] + (casa.hoje ? " · hoje" : "")}</Text>
      <Text style={[s.casaNumero, casa.hoje && { color: Colors.violet3 }]}>{Number(casa.data.slice(8, 10))}</Text>
      {casa.linhas.map((l) => (
        <View key={l.icone} style={s.casaLinha}>
          <Traco d={ICONES[l.icone]} tam={11} cor={COR_DA_LINHA[l.icone]} traco={2.6} />
          <Text numberOfLines={1} style={[s.casaValor, { color: COR_DA_LINHA[l.icone] }]}>{l.valor === null ? "Em dia" : curto(l.valor)}</Text>
        </View>
      ))}
    </Pressable>
  );
}

function CasaCompacta({ casa, escolhida, onPress, rotulo }: PropsDaCasa) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo} aria-pressed={escolhida} testID={"painel-dia-" + casa.data} {...ancora(casa.data)}
      style={[s.casaCompacta, casa.hoje && { borderColor: T.linhaForte }, escolhida && { borderColor: Colors.violet3, backgroundColor: T.violetaD }]}>
      <Text style={[s.casaSemana, { letterSpacing: 0.6 }]}>{LETRAS[diaDaSemana(casa.data)]}</Text>
      <View style={[s.bolinha, escolhida && { backgroundColor: Colors.violet }]}>
        <Text style={{ fontSize: 14, fontWeight: "700", color: escolhida ? "#fff" : casa.hoje ? Colors.violet3 : Colors.ink }}>{Number(casa.data.slice(8, 10))}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 3, height: 6 }}>
        {casa.pontos.map((p) => (
          <View key={p} testID={"painel-ponto-" + p} style={{ width: 6, height: 6, borderRadius: p === "atraso" ? 1 : 3, backgroundColor: TONS[p].ponto }} />
        ))}
      </View>
    </Pressable>
  );
}

type PropsDaLinha = { linha: LinhaDoCartao; valor: string; falado: string; onPress: () => void };

function Miolo({ linha, valor, compacto }: { linha: LinhaDoCartao; valor: string; compacto?: boolean }) {
  const tom = TONS[linha.tom];
  const corDoNome = linha.resolvida ? T.tinta3 : Colors.ink;
  const cor = COR_DA_SITUACAO[linha.cor];
  return (
    <>
      <View style={[s.iconeDaLinha, { backgroundColor: tom.fundo, borderColor: tom.borda }]}><Traco d={ICONES[tom.icone]} tam={15} cor={tom.cor} traco={2.4} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "600", color: corDoNome }}>{linha.nome}</Text>
        {compacto
          ? <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "700", color: cor }}>{linha.situacaoCurta}</Text>
          : <Text numberOfLines={1} style={{ fontSize: 11.5, color: T.tinta3 }}>{linha.meta ? linha.meta + " · " : ""}<Text style={{ fontWeight: "700", color: cor }}>{linha.situacao}</Text></Text>}
      </View>
      <Text style={[s.valor, { color: corDoNome }]}>{valor}</Text>
    </>
  );
}

function LinhaLarga({ linha, valor, falado, onPress, onAcao }: PropsDaLinha & { onAcao: () => void }) {
  const cred = linha.alvo.tipo === "parcelas";
  return (
    <View style={s.linha}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${linha.rotulo}, ${linha.situacao}, ${falado}`} testID={"painel-linha-" + linha.chave}
        style={({ hovered }: any) => [s.linhaBotao, hovered && { opacity: 0.82 }]}>
        <Miolo linha={linha} valor={valor} />
      </Pressable>
      <View style={s.linhaAcao}>
        {!!linha.acao && (
          <Pressable onPress={onAcao} accessibilityRole="button" testID={"painel-acao-" + linha.chave}
            accessibilityLabel={cred ? "Ver parcelas de " + ddmm((linha.alvo as { data: string }).data) : `${linha.acao}: ${linha.nome}`}
            style={({ hovered }: any) => [s.acao, cred ? { backgroundColor: T.credD } : { backgroundColor: T.verdeD, borderColor: T.verde }, hovered && { opacity: 0.85 }]}>
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: cred ? T.credT : T.verdeT }}>{linha.acao}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function LinhaCompacta({ linha, valor, falado, onPress }: PropsDaLinha) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${linha.rotulo}, ${linha.situacaoCurta}, ${falado}`} testID={"painel-linha-" + linha.chave} style={s.linhaCompacta}>
      <Miolo linha={linha} valor={valor} compacto />
      <Traco d={ICONES.seta} tam={16} cor={T.tinta3} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  cartao: { padding: 22, gap: 14 },
  cartaoCompacto: { padding: 16, gap: 10 },
  cabecalho: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  selo: { width: 36, height: 36, borderRadius: 10, backgroundColor: T.violetaD, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  titulos: { flexGrow: 1, flexShrink: 1, flexBasis: 168, minWidth: 0, gap: 1 },
  titulo: { fontSize: 16, fontWeight: "700", color: Colors.ink },
  apoio: { fontSize: 12, color: T.tinta3 },
  semana: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: T.linha, borderRadius: 10 },
  semanaTxt: { minWidth: 150, textAlign: "center", fontSize: 13, fontWeight: "600", color: Colors.ink },
  seta: { width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  setaGrande: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: T.linha, flexShrink: 0 },
  sobre: { backgroundColor: T.violetaD },
  hoje: { height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: T.linha, alignItems: "center", justifyContent: "center" },
  hojeTxt: { fontSize: 12, fontWeight: "600", color: T.tinta2 },
  nova: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.violet },
  novaTxt: { fontSize: 12.5, fontWeight: "700", color: "#fff" },
  faixa: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", paddingVertical: 8, paddingRight: 8, paddingLeft: 16 },
  faixaTxt: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  faixaCompacta: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingVertical: 8, paddingHorizontal: 14 },
  casa: { flex: 1, minWidth: 0, height: 98, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.5, borderColor: T.casa, alignItems: "flex-start", gap: 3, overflow: "hidden" },
  casaSemana: { fontSize: 10.5, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase", color: T.tinta3 },
  casaNumero: { fontSize: 20, lineHeight: 24, fontWeight: "700", color: Colors.ink },
  casaLinha: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "100%" },
  casaValor: { flexShrink: 1, minWidth: 0, fontFamily: Fonts.mono, fontSize: 11, lineHeight: 15 },
  casaCompacta: { flex: 1, minWidth: 0, height: 64, paddingTop: 4, borderRadius: 12, borderWidth: 1, borderColor: T.linha, alignItems: "center", gap: 2 },
  bolinha: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cabecalhoDoDia: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap", paddingBottom: 12 },
  linha: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 57, borderTopWidth: 1, borderTopColor: T.casa },
  linhaBotao: { flex: 1, minWidth: 0, height: 56, flexDirection: "row", alignItems: "center", gap: 12 },
  linhaAcao: { width: 112, alignItems: "flex-end", flexShrink: 0 },
  linhaCompacta: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 58, paddingVertical: 6, borderTopWidth: 1, borderTopColor: T.linha },
  iconeDaLinha: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  valor: { flexShrink: 0, fontFamily: Fonts.mono, fontSize: 13.5, fontWeight: "500" },
  acao: { height: 34, paddingHorizontal: 14, borderRadius: 9, borderWidth: 1.5, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  vazio: { borderTopWidth: 1, borderTopColor: T.casa, paddingVertical: 20, fontSize: 13.5, color: T.tinta2 },
  rodape: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", borderTopWidth: 1, borderTopColor: T.casa, paddingTop: 12 },
  novaTracejada: { height: 44, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: T.linhaForte, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  linkCompacto: { alignSelf: "center", minHeight: 44, justifyContent: "center" },
});

export default CartaoCalendarioPainel;
