// ============================================================
// AURA. — Aba Calendário do Financeiro (28/12/2026)
//
// Contas a pagar, a receber e parcelas do crediário no dia em que vencem.
// Computador: números do mês e a grade com as contas. Celular: grade com
// pontos e a lista do dia. Mockup aprovado: Calendário do Financeiro.
//
// Consolidado: só leitura, com a loja em cada conta. Loja sem crediário
// (`crediario: null`): filtro, número, legenda e aviso do crediário somem.
//
// Links (o Painel e os avisos abrem por aqui): ?tab=calendario com dia=,
// conta=, parcelas=1 ou ver=atrasadas. Com loja= de outra loja, nada abre aqui:
// a linha do topo diz de quem é e leva até lá (avisoDeOutraLoja).
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Colors } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { EmptyState } from "@/components/EmptyState";
import { useCalendarioFinanceiro } from "@/hooks/useCalendarioFinanceiro";
import { useAcoesDoCalendario } from "@/hooks/useAcoesDoCalendario";
import { useAbrirNaLoja } from "@/hooks/useAbrirNaLoja";
import { useAvisosDoCalendario } from "@/hooks/useAvisosDoCalendario";
import { useAuthStore } from "@/stores/auth";
import type { CalendarioFinanceiro } from "@/services/calendarioFinanceiroApi";
import { BalaoDosAvisos, ConviteDoCalendario, TelaDosAvisos } from "./AvisosDoCalendario";
import { destinoDoLink, fraseDaOutraLoja, rotaDoLink, type LinkDoCalendario } from "./avisoDeOutraLoja";
import { FaixaDeOutraLoja } from "./FaixaDeOutraLoja";
import { GradeDoMes } from "./GradeDoMes";
import { JanelasDoCalendario, type JanelaDoCalendario } from "./JanelasDoCalendario";
import { GradeDoCelular, LinhaDoDia, PainelDoDia } from "./MesNoCelular";
import { Icone, useDinheiro } from "./pecas";
import {
  NOMES_DOS_MESES, acharConta, dataValida, hojeEmSaoPaulo, itensAtrasados, itensDoDia, mesDe, nomeDoMes, periodoDaGrade, plural, resumoDoMes,
  somarMeses, textoDoAtraso, type FiltroDoCalendario, type TomDoCalendario,
} from "./regras";
import { T, TONS } from "./tema";

/** Depois de atendido o link, `onLinkAtendido` limpa o endereço. */
export type { LinkDoCalendario };

export const LARGURA_DO_CELULAR = 768;

const FILTROS: { valor: FiltroDoCalendario; nome: string }[] = [
  { valor: "tudo", nome: "Tudo" }, { valor: "pagar", nome: "A pagar" }, { valor: "receber", nome: "A receber" }, { valor: "crediario", nome: "Crediário" },
];
const LEGENDA: { tom: TomDoCalendario; nome: string }[] = [
  { tom: "pagar", nome: "A pagar" }, { tom: "receber", nome: "A receber" }, { tom: "crediario", nome: "Parcelas do crediário" }, { tom: "atraso", nome: "Atrasado" }, { tom: "feito", nome: "Pago ou recebido" },
];

function Numero({ rotulo, valor, cor, sub, onPress }: { rotulo: string; valor: string; cor?: string; sub: string; onPress?: () => void }) {
  const corpo = (
    <>
      <Text style={s.kpiRotulo}>{rotulo}</Text>
      <Text style={[s.kpiValor, cor ? { color: cor } : null]}>{valor}</Text>
      <Text style={{ fontSize: 11.5, color: T.tinta3 }}>{sub}</Text>
    </>
  );
  return onPress
    ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={rotulo + ": " + valor + ", " + sub + ". Ver as atrasadas"} testID="cal-kpi-atrasado" style={s.kpi}>{corpo}</Pressable>
    : <View style={s.kpi}>{corpo}</View>;
}

function Numeros({ dados, mes, onAtrasadas }: { dados: CalendarioFinanceiro | undefined; mes: string; onAtrasadas: () => void }) {
  const din = useDinheiro();
  const nome = NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1];
  const r = dados ? resumoDoMes(dados, mes) : null;
  const v = (n: number | undefined) => (r ? din.reais(n || 0) : "…");
  const emAberto = (n: number) => plural(n, "conta em aberto", "contas em aberto");
  return (
    <View style={s.kpis}>
      <Numero rotulo={"A pagar em " + nome} valor={v(r?.pagar)} sub={r ? emAberto(r.nPagar) + " · " + din.reais(r.pago) + " já pago" : " "} />
      <Numero rotulo={"A receber em " + nome} valor={v(r?.receber)} sub={!r ? " " : dados?.crediario ? din.reais(r.crediario) + " são parcelas do crediário" : emAberto(r.nReceber)} />
      <Numero rotulo="Atrasado" valor={v(r?.atrasado)} cor={r && r.atrasado > 0 ? T.vermelhoT : undefined} sub={r ? textoDoAtraso(r.nContasAtrasadas, r.nParcelasAtrasadas) : " "} onPress={r && r.atrasado > 0 ? onAtrasadas : undefined} />
      <Numero rotulo="Previsão até o fim do mês" valor={r ? (r.previsao >= 0 ? "Sobram " : "Faltam ") + din.reais(Math.abs(r.previsao)) : "…"} cor={r ? (r.previsao >= 0 ? T.verdeT : T.vermelhoT) : undefined} sub="Contando o que ainda entra e sai." />
    </View>
  );
}

function ListaDeAtrasadas({ dados, hoje, onAbrir, onVoltar }: { dados: CalendarioFinanceiro; hoje: string; onAbrir: (j: JanelaDoCalendario) => void; onVoltar: () => void }) {
  const din = useDinheiro();
  const itens = itensAtrasados(dados);
  const a = dados.atrasadas;
  return (
    <View role="region" aria-label="Atrasadas" testID="cal-atrasadas" style={s.atrasadas}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, paddingBottom: 10 }}>
        <View style={{ flex: 1, minWidth: 160, gap: 3 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: Colors.ink }}>Atrasadas</Text>
          <Text style={{ fontSize: 12.5, color: T.tinta2 }}>{a.total > 0 ? textoDoAtraso(a.n_contas, a.n_parcelas) + " · " + din.reais(a.total) + " em aberto" : "Nada atrasado"}</Text>
        </View>
        <Pressable onPress={onVoltar} accessibilityRole="button" testID="cal-voltar-ao-mes" style={s.botaoVazio}><Text style={s.botaoVazioTxt}>Voltar ao mês</Text></Pressable>
      </View>
      {itens.map(({ data, item }) => (
        <LinhaDoDia key={item.chave} item={item} hoje={hoje} data={data} onPress={() => onAbrir(item.tipo === "conta" ? { tipo: "conta", conta: item.conta } : { tipo: "parcelas", data })} />
      ))}
    </View>
  );
}

export function AbaCalendario({ link, onLinkAtendido, pedirNova = 0, onAvisos, margem = 0 }: {
  link?: LinkDoCalendario | null;
  onLinkAtendido?: () => void;
  /** Sobe a cada toque no botão "Nova conta" do celular, que mora fora da rolagem. */
  pedirNova?: number;
  /** Abriu ou fechou os avisos: no celular eles são uma tela, sem o botão. */
  onAvisos?: (abertos: boolean) => void;
  /** Respiro lateral da tela: o painel do dia encosta nas bordas no celular. */
  margem?: number;
}) {
  const { width } = useWindowDimensions();
  const celular = width < LARGURA_DO_CELULAR;
  const { company, consolidatedView, availableCompanies, companiesLoading, loadCompanies, companyCount, refreshMe } = useAuthStore() as any;
  const [hojeDaqui] = useState(() => hojeEmSaoPaulo());
  // De quem é o link: da loja aberta, de outra, ou ainda não dá para saber.
  const [listaPronta, setListaPronta] = useState(false);
  const destino = destinoDoLink(link?.loja, { companyId: company?.id || null, consolidado: !!consolidatedView, empresas: availableCompanies || [], listaPronta });
  const { caso } = destino;
  const outraId = destino.caso === "outra" ? destino.id : "", outraNome = destino.caso === "outra" ? destino.nome : "";
  const [deOutra, setDeOutra] = useState<{ id: string; nome: string; link: LinkDoCalendario } | null>(null);
  const { abrir: abrirNaLoja, abrindo } = useAbrirNaLoja();
  const diaDoLink = link && dataValida(link.dia) ? link.dia : null;
  const [mes, setMes] = useState(() => mesDe((caso === "abrir" && diaDoLink) || hojeDaqui));
  const [escolhido, setEscolhido] = useState(() => (caso === "abrir" && diaDoLink) || hojeDaqui);
  const [filtro, setFiltro] = useState<FiltroDoCalendario>("tudo");
  const [janela, setJanela] = useState<JanelaDoCalendario | null>(null);
  const [verAvisos, setVerAvisos] = useState(false);
  const [verAtrasadas, setVerAtrasadas] = useState(!!link?.atrasadas);

  const { start, end } = useMemo(() => periodoDaGrade(mes), [mes]);
  const { data, isLoading, isError, refetch, consolidado, companyId } = useCalendarioFinanceiro({ start, end });
  const hoje = data?.hoje || hojeDaqui;
  // Trocando de mês, os números esperam o mês certo; a grade segue de pé.
  const doMes = data && data.periodo.start === start ? data : undefined;
  const temCrediario = data ? !!data.crediario : true;
  const podeCriar = !consolidado && !!companyId;
  const avisos = useAvisosDoCalendario();
  const mudou = useCallback(() => {}, []);
  const acoes = useAcoesDoCalendario(companyId, mudou);

  // O plano e os módulos do login podem estar velhos (CLAUDE.md, armadilha 1).
  useEffect(() => { refreshMe?.()?.catch?.(() => {}); }, [refreshMe]);

  // Loja sem crediário: o filtro que estava nele volta para tudo.
  useEffect(() => { if (!temCrediario && filtro === "crediario") setFiltro("tudo"); }, [temCrediario, filtro]);
  // Trocou de loja: a janela aberta era da outra.
  const loja = useRef(companyId + "|" + consolidado);
  useEffect(() => {
    if (loja.current === companyId + "|" + consolidado) return;
    loja.current = companyId + "|" + consolidado;
    setJanela(null);
    setDeOutra(null);
  }, [companyId, consolidado]);

  // ── Links ────────────────────────────────────────────────
  // Só com a lista de lojas dá para saber se o aviso é de outra loja da
  // pessoa. Ela vem sozinha depois do login; se não veio, pede uma vez.
  const semLista = caso === "esperar" && !!company?.id && !companiesLoading;
  useEffect(() => {
    if (!semLista) return;
    const t = setTimeout(() => {
      Promise.resolve(loadCompanies?.()).catch(() => {}).then(() => setListaPronta(true));
    }, 1500);
    return () => clearTimeout(t);
  }, [semLista, loadCompanies]);

  // O dia vale na hora; a conta e as parcelas esperam os dados do mês delas.
  const pedido = link ? [link.dia, link.conta, link.parcelas ? 1 : 0, link.atrasadas ? 1 : 0, link.loja].join("|") : "";
  const atendido = useRef("");
  useEffect(() => {
    if (!pedido) { atendido.current = ""; return; }
    if (atendido.current === pedido || !link || caso === "esperar") return;
    if (caso !== "abrir") {
      // De outra loja: o mês, o dia e a janela daqui ficam como estão.
      setDeOutra(caso === "outra" ? { id: outraId, nome: outraNome, link } : null);
      if (caso === "outra") setVerAvisos(false);
      atendido.current = pedido;
      onLinkAtendido?.();
      return;
    }
    setDeOutra(null);
    if (diaDoLink && mesDe(diaDoLink) !== mes) { setMes(mesDe(diaDoLink)); setEscolhido(diaDoLink); return; }
    if (diaDoLink) setEscolhido(diaDoLink);
    setVerAtrasadas(!!link.atrasadas);
    setVerAvisos(false);
    if (link.conta || (link.parcelas && diaDoLink)) {
      if (!doMes) return;
      const conta = acharConta(doMes, link.conta);
      if (conta) setJanela({ tipo: "conta", conta });
      else if (link.parcelas && diaDoLink && doMes.crediario) setJanela({ tipo: "parcelas", data: diaDoLink });
    }
    atendido.current = pedido;
    onLinkAtendido?.();
  }, [pedido, link, diaDoLink, mes, doMes, onLinkAtendido, caso, outraId, outraNome]);

  function irPara(novo: string) {
    setMes(novo);
    setJanela(null);
    setDeOutra(null);
    setEscolhido(mesDe(hoje) === novo ? hoje : novo + "-01");
  }
  const nova = useCallback((d: string) => { setVerAvisos(false); setJanela({ tipo: "nova", data: d }); }, []);

  const pedidoAntes = useRef(pedirNova);
  useEffect(() => {
    if (pedidoAntes.current === pedirNova) return;
    pedidoAntes.current = pedirNova;
    if (podeCriar) nova(escolhido);
  }, [pedirNova, podeCriar, escolhido, nova]);

  useEffect(() => { onAvisos?.(verAvisos); }, [verAvisos, onAvisos]);

  // Esc fecha o balão dos avisos (as janelas têm o Esc delas).
  useEffect(() => {
    if (!verAvisos || Platform.OS !== "web" || typeof document === "undefined") return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setVerAvisos(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [verAvisos]);

  const mudarData = useCallback((id: string, d: string) => {
    const conta = acharConta(data, id);
    if (conta && conta.due_date !== d) acoes.mover(conta, { mov: "nova_data", data: d });
  }, [data, acoes.mover]);

  const filtros = FILTROS.filter((f) => f.valor !== "crediario" || temCrediario);
  const vazio = !!doMes && !doMes.contas.some((c) => mesDe(c.due_date) === mes) && !(doMes.crediario?.dias || []).some((d) => mesDe(d.data) === mes && itensDoDia(doMes, d.data).length);

  const janelas = <JanelasDoCalendario janela={janela} dados={data} companyId={companyId} somenteLeitura={consolidado} onTrocar={setJanela} onMudou={mudou} />;
  const faixaDeOutra = deOutra ? (
    <FaixaDeOutraLoja frase={fraseDaOutraLoja(deOutra.link, deOutra.nome)} loja={deOutra.nome} trocando={!!abrindo} celular={celular}
      onIr={() => { void abrirNaLoja(deOutra.id, rotaDoLink(deOutra.link), "aviso"); }} onFechar={() => setDeOutra(null)} />
  ) : null;
  const faixaDeTodas = consolidado ? (
    <View style={s.faixa}>
      <Text style={{ fontSize: 13, fontWeight: "700", color: Colors.ink }}>{"Visão consolidada" + (companyCount ? " · " + plural(companyCount, "empresa", "empresas") : "")}</Text>
      <Text style={{ fontSize: 12.5, color: T.tinta2 }}>Somando as contas de todas as empresas. Para criar ou editar, escolha uma empresa no seletor.</Text>
    </View>
  ) : null;
  const erro = isError && !data ? (
    <EmptyState icon="alert" iconColor={Colors.amber} title="Não conseguimos carregar o calendário" subtitle="Verifique sua conexão e tente de novo. Suas contas continuam salvas." actionLabel="Tentar de novo" onAction={refetch} />
  ) : null;
  const carregando = isLoading || (!!data && !doMes) ? <ActivityIndicator size="small" color={Colors.violet3} accessibilityLabel="Carregando o calendário" /> : null;
  const atrasadas = verAtrasadas && data ? <ListaDeAtrasadas dados={data} hoje={hoje} onAbrir={setJanela} onVoltar={() => setVerAtrasadas(false)} /> : null;

  if (celular) {
    if (verAvisos) return <TelaDosAvisos avisos={avisos} temCrediario={temCrediario} onVoltar={() => setVerAvisos(false)} />;
    const outroAno = mes.slice(0, 4) !== hoje.slice(0, 4) ? " " + mes.slice(0, 4) : "";
    return (
      <View testID="aba-calendario">
        {faixaDeOutra}
        <View style={{ gap: 4, paddingBottom: 8 }}>
          <Text style={s.sobretitulo}>Financeiro · Calendário</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text role="heading" style={s.mesGrande} numberOfLines={1}>{nomeDoMes(mes) + outroAno}<Text style={{ color: Colors.violet3 }}>.</Text></Text>
            {carregando}
            <Pressable onPress={() => irPara(somarMeses(mes, -1))} accessibilityRole="button" accessibilityLabel="Mês anterior" testID="cal-mes-anterior" style={s.quadrado}><Text style={s.setaGrande}>‹</Text></Pressable>
            <Pressable onPress={() => irPara(somarMeses(mes, 1))} accessibilityRole="button" accessibilityLabel="Próximo mês" testID="cal-mes-seguinte" style={s.quadrado}><Text style={s.setaGrande}>›</Text></Pressable>
            <Pressable onPress={() => setVerAvisos(true)} accessibilityRole="button" accessibilityLabel="Avisos do calendário" testID="cal-abrir-avisos" style={s.quadrado}><Icone nome="sino" tam={18} cor={T.tinta2} /></Pressable>
          </View>
        </View>
        {faixaDeTodas}
        <ConviteDoCalendario avisos={avisos} temCrediario={temCrediario} />
        <View role="group" aria-label="Mostrar" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingBottom: 10 }}>
          {filtros.map((f) => {
            const on = filtro === f.valor;
            return (
              <Pressable key={f.valor} onPress={() => setFiltro(f.valor)} accessibilityRole="button" aria-pressed={on} accessibilityState={{ selected: on }} testID={"cal-filtro-" + f.valor}
                style={[s.filtroGrande, on && { backgroundColor: T.violetaD, borderColor: Colors.violet3 }]}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: on ? Colors.violet3 : T.tinta2 }}>{f.nome}</Text>
              </Pressable>
            );
          })}
        </View>
        {erro || (
          <>
            <GradeDoCelular mes={mes} hoje={hoje} dados={data} filtro={filtro} escolhido={escolhido} onEscolher={(d) => { setEscolhido(d); setVerAtrasadas(false); }} />
            {atrasadas ? <View style={{ paddingTop: 10, paddingBottom: 84 }}>{atrasadas}</View>
              : <PainelDoDia data={escolhido} hoje={hoje} dados={data} filtro={filtro} margem={margem} onAbrir={setJanela} />}
          </>
        )}
        {janelas}
      </View>
    );
  }

  return (
    <View testID="aba-calendario">
      {faixaDeOutra}
      {faixaDeTodas}
      {verAvisos ? null : <ConviteDoCalendario avisos={avisos} temCrediario={temCrediario} />}
      <View style={s.barra}>
        <View style={s.seletorDeMes}>
          <Pressable onPress={() => irPara(somarMeses(mes, -1))} accessibilityRole="button" accessibilityLabel="Mês anterior" testID="cal-mes-anterior" style={s.setaDoMes}><Text style={s.setaPequena}>‹</Text></Pressable>
          <Text aria-live="polite" style={{ minWidth: 124, textAlign: "center", fontSize: 13, fontWeight: "600", color: Colors.ink }}>{nomeDoMes(mes) + " " + mes.slice(0, 4)}</Text>
          <Pressable onPress={() => irPara(somarMeses(mes, 1))} accessibilityRole="button" accessibilityLabel="Próximo mês" testID="cal-mes-seguinte" style={s.setaDoMes}><Text style={s.setaPequena}>›</Text></Pressable>
        </View>
        <Pressable onPress={() => irPara(mesDe(hoje))} accessibilityRole="button" accessibilityLabel="Ir para hoje" testID="cal-hoje" style={s.botaoVazio}><Text style={s.botaoVazioTxt}>Hoje</Text></Pressable>
        <View role="group" aria-label="Mostrar" style={s.segmento}>
          {filtros.map((f) => {
            const on = filtro === f.valor;
            return (
              <Pressable key={f.valor} onPress={() => setFiltro(f.valor)} accessibilityRole="button" aria-pressed={on} accessibilityState={{ selected: on }} testID={"cal-filtro-" + f.valor}
                style={[s.filtro, on && { backgroundColor: T.violetaD }]}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: on ? Colors.violet3 : T.tinta3 }}>{f.nome}</Text>
              </Pressable>
            );
          })}
        </View>
        {carregando}
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => { setJanela(null); setVerAvisos((v) => !v); }} accessibilityRole="button" aria-expanded={verAvisos} testID="cal-abrir-avisos" style={[s.botaoVazio, { flexDirection: "row", gap: 7 }]}>
          <Icone nome="sino" tam={14} cor={T.tinta2} />
          <Text style={s.botaoVazioTxt}>Avisos <Text style={{ fontWeight: "700", color: avisos.ligado ? T.verdeT : T.tinta3 }}>{avisos.ligado ? "ligados" : "desligados"}</Text></Text>
        </Pressable>
        {podeCriar ? (
          <Pressable onPress={() => { if (mesDe(hoje) !== mes) { nova(mes + "-01"); } else nova(hoje); }} accessibilityRole="button" testID="cal-nova-conta" style={s.nova}>
            <Icone nome="mais" tam={13} cor="#fff" traco={2.4} />
            <Text style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}>Nova conta</Text>
          </Pressable>
        ) : null}
        {verAvisos ? <BalaoDosAvisos avisos={avisos} temCrediario={temCrediario} onFechar={() => setVerAvisos(false)} /> : null}
      </View>
      {erro || (
        <>
          <Numeros dados={doMes} mes={mes} onAtrasadas={() => setVerAtrasadas(true)} />
          {atrasadas}
          {vazio && podeCriar ? <Text style={s.convite}>Nenhuma conta em {NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1]}. Clique num dia para lançar a primeira.</Text> : null}
          <GradeDoMes mes={mes} hoje={hoje} dados={data} filtro={filtro} podeCriar={podeCriar} onAbrir={(j) => { setVerAvisos(false); setJanela(j); }} onMudarData={mudarData} />
          <View style={s.legenda}>
            {LEGENDA.filter((l) => l.tom !== "crediario" || temCrediario).map((l) => {
              const t = TONS[l.tom];
              return (
                <View key={l.tom} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View style={[s.amostra, { backgroundColor: t.fundo, borderColor: l.tom === "feito" ? T.linha : t.borda }]}><Icone nome={t.icone} tam={11} cor={t.cor} traco={2.6} /></View>
                  <Text style={{ fontSize: 12, color: T.tinta2 }}>{l.nome}</Text>
                </View>
              );
            })}
          </View>
        </>
      )}
      {janelas}
    </View>
  );
}

/**
 * "Nova conta" do celular, parado acima da barra de baixo. No celular a tela
 * cresce com o conteúdo e quem rola é a casca do app: com position absolute o
 * botão ia para o fim da página, atrás da barra. O apoio sticky, sem altura,
 * o prende ao fim da área visível.
 */
export function BotaoNovaConta({ onPress }: { onPress: () => void }) {
  return (
    <View style={s.apoioDoFlutuante} testID="cal-apoio-nova-conta">
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Nova conta" testID="cal-nova-conta" style={s.flutuante}>
        <Icone nome="mais" tam={16} cor="#fff" traco={2.6} />
        <Text style={{ color: "#fff", fontSize: 14, fontWeight: "700" }}>Nova conta</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  faixa: { marginBottom: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: T.violetaD, borderWidth: 1, borderColor: T.linha, gap: 2 },
  barra: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14, zIndex: 40 },
  seletorDeMes: { flexDirection: "row", alignItems: "center", backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linha, borderRadius: 10 },
  setaDoMes: { width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  setaPequena: { fontSize: 18, lineHeight: 20, color: T.tinta2 },
  botaoVazio: { height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: T.linha, alignItems: "center", justifyContent: "center" },
  botaoVazioTxt: { fontSize: 12, fontWeight: "600", color: T.tinta2 },
  segmento: { flexDirection: "row", backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linha, borderRadius: 10, padding: 3 },
  filtro: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 7 },
  nova: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: Colors.violet },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 14 },
  kpi: { flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0, gap: 6, padding: 14, borderRadius: 14, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linha },
  kpiRotulo: { fontSize: 10, fontWeight: "700", letterSpacing: 0.7, textTransform: "uppercase", color: T.tinta3 },
  kpiValor: { fontSize: 20, fontWeight: "800", letterSpacing: -0.4, color: Colors.ink },
  atrasadas: { marginBottom: 14, padding: 14, borderRadius: 16, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.vermelho },
  convite: { marginBottom: 10, fontSize: 13, color: T.tinta2 },
  legenda: { flexDirection: "row", flexWrap: "wrap", gap: 18, paddingTop: 12, paddingHorizontal: 6 },
  amostra: { width: 18, height: 18, borderRadius: 5, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  sobretitulo: { fontSize: 11, fontWeight: "700", letterSpacing: 1.5, textTransform: "uppercase", color: T.tinta3 },
  mesGrande: { flex: 1, minWidth: 0, fontFamily: Fonts.heading, fontSize: 36, lineHeight: 44, letterSpacing: -0.7, color: Colors.ink },
  quadrado: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: T.linha, backgroundColor: Colors.bg3, alignItems: "center", justifyContent: "center" },
  setaGrande: { fontSize: 20, lineHeight: 22, color: T.tinta2 },
  filtroGrande: { height: 44, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: T.linha, backgroundColor: Colors.bg3, justifyContent: "center" },
  apoioDoFlutuante: { height: 0, zIndex: 5, ...((Platform.OS === "web" ? { position: "sticky", bottom: 0 } : { position: "absolute", left: 0, right: 0, bottom: 0 }) as any) },
  flutuante: { position: "absolute", right: 16, bottom: 16, height: 52, paddingHorizontal: 18, borderRadius: 16, backgroundColor: Colors.violet, flexDirection: "row", alignItems: "center", gap: 8, ...({ boxShadow: "0 10px 26px rgba(124,58,237,.5)" } as any) },
});
