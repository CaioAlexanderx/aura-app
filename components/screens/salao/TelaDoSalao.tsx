// ============================================================
// AURA. — Salão (Adegas e Bares, fase 1, 16/12/2026): a tela 1
//
// Visual aprovado: index.html da pasta adegas-bares-16-12, tela 1 ("Salão
// numa sexta à noite"). Fica de fora: "Reservada".
// 17/12/2026 (fase 3, Noites): o selo "Ao vivo: atração" abaixo do topo,
// com a hora e o couvert por pessoa, quando o GET /mesas traz `noite_agora`.
// Sem o campo (ou null), a tela fica como antes. O couvert da noite já vem
// na comanda aberta (o backend preenche): a conta e o Caixa cobram pelo
// mesmo caminho do couvert digitado (utils/comanda.ts).
// 17/12/2026 (fase 2, Bar e cozinha): "Pedidos saindo" (cartões não
// entregues) e o selo da mesa — "Pronto para levar" (borda verde) ou
// "Atrasado na cozinha/no bar" — acima da linha de pessoas e tempo.
// Backend sem a fase 2: nada disso aparece. Atualiza a cada 15 s.
//
//   · indicadores: mesas ocupadas X de Y, pessoas nas mesas, couvert nas mesas;
//   · grade de mesas: livre (tracejada, com os lugares) ou ocupada (pessoas,
//     tempo e total em âmbar). Tocar na ocupada abre a conta da mesa
//     (ContaDaMesa); na livre, abre a mesa (AbrirMesaModal);
//   · "No balcão, sem mesa": as comandas sem mesa, que também abrem a conta;
//   · "Comanda no balcão" e "Abrir mesa" no topo; "Mesas" cadastra as mesas.
//
// Tudo sai do GET /mesas da loja ativa (multi-CNPJ: a rota é por company_id;
// no consolidado a rota pede a loja antes, RequireCompanyScope). Backend sem
// o Salão (404): um aviso curto e o caminho para o Caixa, sem quebrar.
// Sem hover-reveal: toda ação fica à vista (regra 7, vale no toque).
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { salaoApi, chaveDoSalao, salaoIndisponivel } from "@/services/salaoApi";
import {
  resumoDoSalao, numeroDaMesa, reaisCurto, rotuloDoBalcao, numerosAbertos, proximoNumeroLivre,
  type MesaDoSalao, type ComandaNoSalao, type CartaoDaMesa,
} from "@/utils/salao";
import { estadoDaMesa, ATUALIZA_PREPARO_MS } from "@/utils/preparo";
import { seloAoVivo } from "@/utils/noites";
import { ContaDaMesa } from "@/components/screens/salao/ContaDaMesa";
import { AbrirMesaModal } from "@/components/screens/salao/AbrirMesaModal";
import { CadastroDeMesas } from "@/components/screens/salao/CadastroDeMesas";

/** O salão se atualiza sozinho neste intervalo (o garçom lança do celular;
 *  17/12, fase 2: o bar marca pronto, 15 s como a tela do bar). */
export const ATUALIZA_SALAO_MS = ATUALIZA_PREPARO_MS;

type ContaAberta = { mesaId: string } | { comandaId: string };

export function TelaDoSalao() {
  const { company, isDemo } = useAuthStore();
  const companyId = company?.id || "";
  const loja = company ? nomeDaLojaDe(company as any) : "";
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const colunas = width >= 1100 ? 4 : width >= 700 ? 3 : 2;
  const estreita = width < 700;

  const q = useQuery({
    queryKey: chaveDoSalao(companyId),
    queryFn: () => salaoApi.listar(companyId),
    enabled: !!companyId && !isDemo,
    staleTime: 0,
    refetchInterval: ATUALIZA_SALAO_MS,
    retry: function (n: number, e: any) { return !salaoIndisponivel(e) && n < 1; },
  });

  // O tempo de cada mesa anda sozinho.
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(function () {
    const t = setInterval(function () { setAgora(Date.now()); }, ATUALIZA_SALAO_MS);
    return function () { clearInterval(t); };
  }, []);
  useEffect(function () { setAgora(Date.now()); }, [q.dataUpdatedAt]);

  const resumo = useMemo(function () { return resumoDoSalao(q.data, agora); }, [q.data, agora]);
  const [conta, setConta] = useState<ContaAberta | null>(null);
  const [abrir, setAbrir] = useState<{ mesaId: string | null; balcao: boolean } | null>(null);
  const [cadastro, setCadastro] = useState(false);

  function recarregar() {
    if (companyId) qc.invalidateQueries({ queryKey: chaveDoSalao(companyId) });
  }

  const mesas: MesaDoSalao[] = q.data?.mesas || [];
  const livres = resumo.cartoes.filter(function (c) { return !c.ocupada; }).map(function (c) { return c.mesa; });
  const sugerido = proximoNumeroLivre(numerosAbertos(q.data));

  // A conta aberta segue os dados novos (juntar, transferir, cobrar).
  const alvoDaConta = useMemo(function () {
    if (!conta) return null;
    if ("mesaId" in conta) {
      const m = mesas.find(function (x) { return x.id === conta.mesaId; });
      return m && (m.comandas || []).length > 0 ? { mesa: m } : null;
    }
    const doBalcao = resumo.balcao.find(function (c) { return c.id === conta.comandaId; });
    if (doBalcao) return { comanda: doBalcao };
    // Foi para uma mesa (transferida): a conta segue a comanda.
    const m = mesas.find(function (x) { return (x.comandas || []).some(function (c) { return c.id === conta.comandaId; }); });
    return m ? { mesa: m } : null;
  }, [conta, mesas, resumo.balcao]);

  function tocarMesa(c: CartaoDaMesa) {
    if (c.ocupada) setConta({ mesaId: c.mesa.id });
    else setAbrir({ mesaId: c.mesa.id, balcao: false });
  }

  const topo = (
    <View style={[s.top, estreita && s.topEstreita]}>
      <Text style={s.titulo} accessibilityRole="header">Salão<Text style={s.ponto}>.</Text></Text>
      <View style={{ flex: 1 }} />
      <View style={[s.topBtns, estreita && s.topBtnsEstreito]}>
        <Pressable onPress={function () { setCadastro(true); }} style={[s.btn, s.btnGh, estreita && s.btnEstreito]} testID="salao-mesas" accessibilityRole="button">
          <Icon name="settings" size={14} color={Colors.ink} />
          <Text style={[s.btnGhTxt, estreita && s.txtEstreito]}>Mesas</Text>
        </Pressable>
        <Pressable onPress={function () { setAbrir({ mesaId: null, balcao: true }); }} style={[s.btn, s.btnGh, estreita && s.btnEstreito]} testID="salao-balcao" accessibilityRole="button">
          <Text style={[s.btnGhTxt, estreita && s.txtEstreito]}>Comanda no balcão</Text>
        </Pressable>
        <Pressable
          onPress={function () { setAbrir({ mesaId: null, balcao: false }); }}
          style={[s.btn, s.btnGo, estreita && s.btnEstreito, livres.length === 0 && s.btnOff]}
          disabled={livres.length === 0}
          testID="salao-abrir-mesa"
          accessibilityRole="button"
        >
          <Text style={[s.btnGoTxt, estreita && s.txtEstreito]}>Abrir mesa</Text>
        </Pressable>
      </View>
    </View>
  );

  // Fase 3: a noite com música ao vivo de agora (só com o salão carregado).
  const aoVivo = !isDemo ? seloAoVivo(q.data?.noite_agora) : null;
  const selo = aoVivo ? (
    <View style={s.live} testID="salao-ao-vivo" accessibilityLabel={aoVivo.titulo + ", " + aoVivo.linha}>
      <View style={s.liveDot} />
      <Text style={s.liveTitulo}>{aoVivo.titulo}</Text>
      <Text style={s.liveLinha}>{aoVivo.linha}</Text>
    </View>
  ) : null;

  let corpo: React.ReactNode;
  if (isDemo) {
    corpo = <Aviso texto="O Salão não funciona na conta de demonstração." />;
  } else if (q.isLoading && !q.data) {
    corpo = <View style={s.vazio}><ActivityIndicator color={Colors.violet3} /></View>;
  } else if (q.isError && !q.data) {
    corpo = salaoIndisponivel(q.error)
      ? (
        <Aviso
          testID="salao-indisponivel"
          texto="O Salão ainda não está disponível nesta loja. As comandas continuam no Caixa."
          botao="Ir para o Caixa"
          onPress={function () { router.push("/pdv" as any); }}
        />
      )
      : <Aviso testID="salao-erro" texto="Não deu para carregar o salão." botao="Tentar de novo" onPress={function () { q.refetch(); }} />;
  } else if (mesas.length === 0) {
    corpo = (
      <>
        <Aviso
          testID="salao-sem-mesas"
          texto="Nenhuma mesa cadastrada ainda. Cadastre as mesas para abrir o salão."
          botao="Cadastrar mesas"
          onPress={function () { setCadastro(true); }}
        />
        <Balcao lista={resumo.balcao} onPress={function (c) { setConta({ comandaId: c.id }); }} />
      </>
    );
  } else {
    corpo = (
      <>
        <View style={[s.kpis, estreita && s.kpisEstreito]} testID="salao-indicadores">
          <Kpi estreita={estreita} rotulo="Mesas ocupadas" valor={resumo.ocupadas + " de " + resumo.totalDeMesas} testID="salao-kpi-ocupadas" />
          <Kpi estreita={estreita} rotulo="Pessoas nas mesas" valor={String(resumo.pessoas)} testID="salao-kpi-pessoas" />
          <Kpi estreita={estreita} rotulo="Couvert nas mesas" valor={reaisCurto(resumo.couvert)} testID="salao-kpi-couvert" />
          {typeof q.data?.pedidos_saindo === "number" && (
            <Kpi estreita={estreita} rotulo="Pedidos saindo" valor={String(q.data.pedidos_saindo)} testID="salao-kpi-saindo" />
          )}
        </View>
        <View style={s.grade}>
          {resumo.cartoes.map(function (c) {
            return <CartaoMesa key={c.mesa.id} c={c} colunas={colunas} onPress={tocarMesa} />;
          })}
        </View>
        <Balcao lista={resumo.balcao} onPress={function (c) { setConta({ comandaId: c.id }); }} />
      </>
    );
  }

  return (
    <View style={s.tela} testID="tela-salao">
      <ScrollView contentContainerStyle={[s.conteudo, estreita && s.conteudoEstreito]}>
        {topo}
        {selo}
        {corpo}
      </ScrollView>
      {alvoDaConta && (
        <ContaDaMesa
          companyId={companyId}
          loja={loja}
          alvo={alvoDaConta}
          mesas={mesas}
          onClose={function () { setConta(null); }}
          onMudou={recarregar}
        />
      )}
      <AbrirMesaModal
        visible={!!abrir}
        balcao={!!abrir && abrir.balcao}
        mesaInicial={abrir ? abrir.mesaId : null}
        livres={livres}
        numeroSugerido={sugerido}
        noite={q.data?.noite_agora || null}
        onClose={function () { setAbrir(null); }}
      />
      <CadastroDeMesas
        visible={cadastro}
        companyId={companyId}
        mesas={mesas}
        onClose={function () { setCadastro(false); }}
        onMudou={recarregar}
      />
    </View>
  );
}

function Kpi(props: { rotulo: string; valor: string; testID: string; estreita: boolean }) {
  return (
    <View style={[s.kpi, props.estreita && s.kpiEstreito]} testID={props.testID}>
      <Text style={s.kpiRot}>{props.rotulo}</Text>
      <Text style={s.kpiVal}>{props.valor}</Text>
    </View>
  );
}

function CartaoMesa(props: { c: CartaoDaMesa; colunas: number; onPress: (c: CartaoDaMesa) => void }) {
  const { c, colunas } = props;
  const largura = "calc(" + (100 / colunas) + "% - " + ((12 * (colunas - 1)) / colunas) + "px)";
  const nome = String(c.mesa.nome || "").trim();
  // Fase 2: o selo do preparo. Pessoas e tempo continuam à vista (qa-ad-10).
  const estado = c.ocupada ? estadoDaMesa(c.mesa) : null;
  return (
    <Pressable
      onPress={function () { props.onPress(c); }}
      style={[s.mesa, { width: largura as any }, c.ocupada ? s.mesaOcupada : s.mesaLivre, estado && estado.tipo === "pronto" && s.mesaPronta]}
      testID={"salao-mesa-" + c.mesa.numero}
      accessibilityRole="button"
      accessibilityLabel={"Mesa " + numeroDaMesa(c.mesa.numero) + (nome ? " " + nome : "") + ", " + (estado ? estado.texto + ", " : "") + c.linha + (c.ocupada ? ", " + reaisCurto(c.total) : "")}
    >
      <View style={s.mesaTopo}>
        <Text style={[s.mesaNum, c.ocupada && s.mesaNumOcupada]}>{numeroDaMesa(c.mesa.numero)}</Text>
        {!!nome && <Text style={s.mesaNome} numberOfLines={1}>{nome}</Text>}
      </View>
      {estado && (
        <View style={[s.selo, colunas === 2 && s.seloEstreito, estado.tipo === "pronto" ? s.seloOk : s.seloWt]} testID={"salao-mesa-estado-" + c.mesa.numero}>
          <Text style={[s.seloTxt, colunas === 2 && s.seloTxtEstreito, { color: estado.tipo === "pronto" ? Colors.green : Colors.amber }]} numberOfLines={1}>{estado.texto}</Text>
        </View>
      )}
      <View style={[s.mesaPe, colunas === 2 && s.mesaPeEstreito]}>
        <Text style={[s.mesaLinha, colunas === 2 && s.mesaLinhaEstreita]} numberOfLines={2} testID={"salao-mesa-linha-" + c.mesa.numero}>{c.linha}</Text>
        {c.ocupada && <Text style={s.mesaValor} testID={"salao-mesa-total-" + c.mesa.numero}>{reaisCurto(c.total)}</Text>}
      </View>
    </Pressable>
  );
}

function Balcao(props: { lista: ComandaNoSalao[]; onPress: (c: ComandaNoSalao) => void }) {
  if (props.lista.length === 0) return null;
  return (
    <View style={s.balcao} testID="salao-balcao-lista">
      <Text style={s.balcaoRot}>No balcão, sem mesa:</Text>
      {props.lista.map(function (c) {
        return (
          <Pressable key={c.id} onPress={function () { props.onPress(c); }} style={s.balcaoChip} testID={"salao-balcao-" + c.number} accessibilityRole="button">
            <Text style={s.balcaoChipTxt}>{rotuloDoBalcao(c)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Aviso(props: { texto: string; botao?: string; onPress?: () => void; testID?: string }) {
  return (
    <View style={s.aviso} testID={props.testID}>
      <Text style={s.avisoTxt}>{props.texto}</Text>
      {!!props.botao && (
        <Pressable onPress={props.onPress} style={[s.btn, s.btnGh, { marginTop: 14 }]} accessibilityRole="button">
          <Text style={s.btnGhTxt}>{props.botao}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1 },
  conteudo: { paddingHorizontal: 28, paddingTop: 24, paddingBottom: 40, maxWidth: 1240, width: "100%" as any, alignSelf: "center" },
  conteudoEstreito: { paddingHorizontal: 16, paddingTop: 16 },
  top: { flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" },
  topEstreita: { gap: 10 },
  titulo: { fontSize: 32, fontWeight: "800", letterSpacing: -1.2, color: Colors.ink },
  ponto: { color: Colors.violet2 },
  topBtns: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  btn: { height: 44, paddingHorizontal: 20, borderRadius: 999, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  // Celular: os três botões dividem a largura da tela (em 390 px cabem numa linha).
  topBtnsEstreito: { width: "100%" as any, gap: 8 },
  btnEstreito: { paddingHorizontal: 10, flexGrow: 1 },
  txtEstreito: { fontSize: 14 },
  btnGo: { backgroundColor: Colors.violet },
  btnGoTxt: { color: "#fff", fontWeight: "700", fontSize: 15 },
  btnGh: { borderWidth: 1.5, borderColor: Colors.border2 },
  btnGhTxt: { color: Colors.ink, fontWeight: "700", fontSize: 15 },
  btnOff: { opacity: 0.5 },
  // Selo "Ao vivo" (.live do mockup): faixa violeta, ponto âmbar com halo.
  live: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 4, marginTop: 16, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 18, backgroundColor: "rgba(139,92,246,0.17)", borderWidth: 1, borderColor: Colors.border2 },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.amber, boxShadow: "0 0 0 5px rgba(255,195,107,0.2)" } as any,
  liveTitulo: { fontSize: 17, fontWeight: "700", color: Colors.ink },
  liveLinha: { fontSize: 14, color: Colors.ink2 },
  kpis: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 16 },
  kpi: { flexGrow: 1, flexBasis: 180, paddingVertical: 13, paddingHorizontal: 16, borderRadius: 16, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border },
  // Celular: dois por linha, para as mesas subirem.
  kpisEstreito: { gap: 10 },
  kpiEstreito: { flexBasis: "calc(50% - 5px)" as any, minWidth: 0 },
  kpiRot: { fontSize: 13, fontWeight: "600", color: Colors.ink2 },
  kpiVal: { fontSize: 28, fontWeight: "800", letterSpacing: -0.8, color: Colors.ink, marginTop: 2 },
  grade: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 14 },
  mesa: { minHeight: 112, paddingVertical: 12, paddingHorizontal: 15, borderRadius: 18, justifyContent: "space-between", gap: 8 },
  mesaLivre: { borderWidth: 1.5, borderStyle: "dashed", borderColor: Colors.border2 },
  mesaOcupada: { borderWidth: 1.5, borderColor: Colors.border2, backgroundColor: Colors.bg4 },
  mesaPronta: { borderWidth: 2, borderColor: Colors.green },
  selo: { alignSelf: "flex-start", maxWidth: "100%" as any, height: 22, paddingHorizontal: 9, borderRadius: 999, borderWidth: 1.5, justifyContent: "center" },
  seloOk: { borderColor: Colors.green },
  seloWt: { borderColor: Colors.amber },
  seloTxt: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8, textTransform: "uppercase" },
  seloEstreito: { paddingHorizontal: 7 },
  seloTxtEstreito: { fontSize: 10.5, letterSpacing: 0.2 },
  mesaTopo: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  mesaNum: { fontSize: 30, fontWeight: "800", letterSpacing: -1.2, color: Colors.ink2 },
  mesaNumOcupada: { color: Colors.ink },
  mesaNome: { flex: 1, minWidth: 0, fontSize: 12.5, color: Colors.ink3, fontWeight: "600" },
  mesaPe: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  // Celular (2 por linha): o total vai para baixo da linha, sem cortar nenhum dos dois.
  mesaPeEstreito: { flexDirection: "column", alignItems: "flex-start", gap: 2 },
  mesaLinhaEstreita: { flex: undefined },
  mesaLinha: { flex: 1, minWidth: 0, fontSize: 13, color: Colors.ink3 },
  mesaValor: { fontSize: 17, fontWeight: "700", color: Colors.amber },
  balcao: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 14 },
  balcaoRot: { fontSize: 13, fontWeight: "600", color: Colors.ink2 },
  balcaoChip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, minHeight: 36, justifyContent: "center" },
  balcaoChipTxt: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  vazio: { alignItems: "center", paddingVertical: 60 },
  aviso: { marginTop: 18, padding: 22, borderRadius: 18, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, alignItems: "flex-start" },
  avisoTxt: { fontSize: 15, color: Colors.ink2, lineHeight: 22 },
});
