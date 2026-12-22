// ============================================================
// AURA. — Fechamento do mês do MEI (reforma 2027, F1-5, 22/12/2026)
//
// Cartão dentro de Financeiro › Retirada, logo abaixo do quadro "MEI -
// Informações importantes". Sem tela nova, sem item de menu, sem módulo
// novo: herda o acesso da Retirada. Mockup aprovado: f1-5-fechamento-mei
// (Nina, v2 de 22/12), com uma mudança do dono no mesmo dia: nenhuma frase
// sobre a nota do mês, nem no cartão nem no PDF.
//
// Regras de tela:
//   - só empresa MEI (e_mei do servidor) com UMA loja escolhida; em "Todas
//     as lojas" o cartão não é desenhado e nada é somado;
//   - o servidor entrega os números (centavos); o app só desenha;
//   - computador: à esquerda o resumo do mês, à direita "Mês a mês" (toque
//     na linha troca o mês). Celular: uma coluna, resumo primeiro, lista de
//     toques de 44 px embaixo;
//   - mês corrente: "Até dd/mm", "Total vendido até hoje" e sem PDF;
//   - mês sem vendas: "Sem vendas em {mês}.", sem barra, grupos nem PDF;
//   - "Sem nota" na mesma cor neutra: sem vermelho, sem alerta, sem imposto.
//   - nada depende de passar o mouse.
// ============================================================
import { useState } from "react";
import { View, Text, Pressable, StyleSheet, Platform, useWindowDimensions } from "react-native";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { useFechamentoMei } from "@/hooks/useFechamentoMei";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import {
  TXT, chaveDoMes, partesDoMes, tituloDoMes, rotuloDoMes, diaMes, estadoDoMes, textoSemVendas,
  textoDoBotaoPdf, mesVazio, valor, reais, textoVendas, textoVendasParaEmpresa, pct, larguraComNota, trocasDe, totalDasVendas,
  mesAnterior, type MesDoFechamento, type FechamentoDoAno,
} from "@/utils/fechamentoMei";
import { gerarPdfDoMes, nomeDoPdf } from "@/utils/fechamentoMeiPdf";
import type { GerarPdfDeps } from "@/utils/relatorioPdf";
import { formatarCnpj } from "@/utils/relatorioArquivo";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";

export var LARGURA_DUAS_COLUNAS = 760;
var MSG_ERRO_PDF = "Não conseguimos gerar o PDF agora. Tente de novo em instantes.";
var MSG_SO_NO_NAVEGADOR = "O PDF baixa no navegador. Abra a Aura no computador ou no navegador do celular.";

/** jsPDF + autotable, carregados só no clique (chunk separado no export web). */
async function carregarBibliotecaDoPdf(): Promise<GerarPdfDeps> {
  // @ts-ignore TS1323: o module do tsconfig base do Expo não aceita import(); o Metro aceita e separa o chunk.
  var m1: any = await import("jspdf");
  // @ts-ignore idem
  var m2: any = await import("jspdf-autotable");
  return { jsPDF: m1.jsPDF || m1.default, autoTable: m2.autoTable || m2.default };
}

type Props = {
  /** Só busca quando a tela é de MEI (a Retirada decide pelo regime). */
  ativo?: boolean;
  /** Testes: troca a biblioteca do PDF. */
  bibliotecaPdf?: () => Promise<GerarPdfDeps>;
};

type Escolha = { ano: number; mes: number };

export function FechamentoMesMei({ ativo = true, bibliotecaPdf }: Props) {
  var consolidado = useAuthStore(function(a: any) { return !!a.consolidatedView || !a.company; });
  var nomeDaLoja = useAuthStore(function(a: any) { return nomeDaLojaDe(a.company); });
  var { profile } = useCompanyProfile();
  var { width } = useWindowDimensions();
  var largo = width >= LARGURA_DUAS_COLUNAS;

  var ligado = ativo && !consolidado;
  var atual = useFechamentoMei(null, ligado);
  var hoje = atual.data ? atual.data.hoje : null;
  var anoAtual = hoje ? parseInt(hoje.slice(0, 4), 10) : 0;
  var mesHoje = hoje ? parseInt(hoje.slice(5, 7), 10) : 0;

  var [sel, setSel] = useState<Escolha | null>(null);
  var [comoAberto, setComoAberto] = useState(false);
  var [gerando, setGerando] = useState(false);
  var [erroPdf, setErroPdf] = useState<string | null>(null);

  var escolha: Escolha | null = sel || (hoje ? mesAnterior(hoje) : null);
  var outroAno = !!escolha && escolha.ano !== anoAtual;
  var doOutroAno = useFechamentoMei(outroAno && escolha ? escolha.ano : null, ligado && outroAno);

  if (!ligado || !atual.data || !escolha) return null;

  var doAno: FechamentoDoAno | null = outroAno ? doOutroAno.data : atual.data;
  var mes: MesDoFechamento | null = doAno ? (doAno.meses.find(function(m) { return m.mes === chaveDoMes(escolha!.ano, escolha!.mes); }) || null) : null;

  // Setas: até janeiro do ano anterior (a declaração do ano que passou) e
  // nunca depois do mês corrente.
  var anoMinimo = anoAtual - 1;
  var podeVoltar = !(escolha.ano <= anoMinimo && escolha.mes === 1);
  var podeAvancar = escolha.ano < anoAtual || escolha.mes < mesHoje;

  function trocar(e: Escolha) { setSel(e); setErroPdf(null); }
  function voltar() {
    if (!podeVoltar || !escolha) return;
    trocar(escolha.mes === 1 ? { ano: escolha.ano - 1, mes: 12 } : { ano: escolha.ano, mes: escolha.mes - 1 });
  }
  function avancar() {
    if (!podeAvancar || !escolha) return;
    trocar(escolha.mes === 12 ? { ano: escolha.ano + 1, mes: 1 } : { ano: escolha.ano, mes: escolha.mes + 1 });
  }

  async function gerarPdf() {
    if (gerando || !mes || !mes.fechado) return;
    if (Platform.OS !== "web") { setErroPdf(MSG_SO_NO_NAVEGADOR); return; }
    setErroPdf(null); setGerando(true);
    try {
      var lib = await (bibliotecaPdf ? bibliotecaPdf() : carregarBibliotecaDoPdf());
      var pf: any = profile || {};
      var empresa = { nome: pf.legal_name || pf.trade_name || nomeDaLoja || "", cnpj: formatarCnpj(pf.cnpj) };
      var agora = new Date();
      var emitidoEm = agora.toLocaleDateString("pt-BR") + " " + agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      var doc = gerarPdfDoMes(mes, empresa, lib, emitidoEm);
      doc.save(nomeDoPdf(mes));
    } catch (e) {
      console.warn("[fechamento-mei] pdf", e);
      setErroPdf(MSG_ERRO_PDF);
    } finally {
      setGerando(false);
    }
  }

  var seletor = (
    <View style={s.step} testID="fechamento-mei-seletor">
      <Pressable
        testID="fechamento-mei-anterior"
        onPress={voltar}
        disabled={!podeVoltar}
        accessibilityRole="button"
        accessibilityLabel="Mês anterior"
        accessibilityState={{ disabled: !podeVoltar }}
        style={[s.seta, !podeVoltar && s.setaOff]}
      >
        <Text style={s.setaTxt}>‹</Text>
      </Pressable>
      <Text style={s.stepTitulo} numberOfLines={1}>{tituloDoMes(escolha.ano, escolha.mes)}</Text>
      <Pressable
        testID="fechamento-mei-proximo"
        onPress={avancar}
        disabled={!podeAvancar}
        accessibilityRole="button"
        accessibilityLabel="Próximo mês"
        accessibilityState={{ disabled: !podeAvancar }}
        style={[s.seta, !podeAvancar && s.setaOff]}
      >
        <Text style={s.setaTxt}>›</Text>
      </Pressable>
      {/* celular: "Mês fechado" não cabe ao lado do título (mockup); só o "Até dd/mm" do mês em andamento */}
      {mes && (largo || !mes.fechado) && <Text style={[s.estado, !mes.fechado && s.estadoAberto]} testID="fechamento-mei-estado">{estadoDoMes(mes)}</Text>}
    </View>
  );

  var comoContamos = comoAberto ? (
    <View style={s.como} testID="fechamento-mei-como-texto">
      <Text style={s.comoTitulo}>{TXT.comoContamos}</Text>
      {TXT.comoContamosTexto.map(function(t, i) { return <Text key={i} style={s.comoTxt}>{t}</Text>; })}
    </View>
  ) : null;

  var resumo = (
    <View style={largo ? s.colEsq : null}>
      {seletor}
      {mes && mesVazio(mes) && <Text style={s.vazio} testID="fechamento-mei-vazio">{textoSemVendas(escolha.mes)}</Text>}
      {mes && !mesVazio(mes) && (
        <View>
          <View style={s.tot} testID="fechamento-mei-grupo-total">
            <Text style={s.totLabel}>{mes.fechado ? TXT.totalVendido : TXT.totalAteHoje}</Text>
            <View style={s.totLinha}>
              <Text style={s.totValor}>{reais(mes.total)}</Text>
              <Text style={s.totVendas}>{textoVendas(mes.vendas)}</Text>
            </View>
          </View>
          {mes.total > 0 && (
            <>
              <View style={s.barra}><View style={[s.barraCom, { width: (larguraComNota(mes) + "%") as any }]} /></View>
              {largo && (
                <View style={s.legenda}>
                  <View style={s.legItem}><View style={[s.legCor, s.legCom]} /><Text style={s.legTxt}>{TXT.comNota + " · " + pct(mes.com_nota.total, totalDasVendas(mes))}</Text></View>
                  <View style={s.legItem}><View style={[s.legCor, s.legSem]} /><Text style={s.legTxt}>{TXT.semNota + " · " + pct(mes.sem_nota.total, totalDasVendas(mes))}</Text></View>
                </View>
              )}
            </>
          )}

          <View style={s.grp} testID="fechamento-mei-grupo-com-nota">
            <View style={s.gh}>
              <Text style={s.ghTitulo}>{TXT.comNota}</Text>
              <Text style={s.ghValor}>{reais(mes.com_nota.total)}</Text>
            </View>
            {largo && <Text style={s.ghVendas}>{textoVendas(mes.com_nota.vendas)}</Text>}
            <Linha rotulo={TXT.mercadoria} valor={mes.com_nota.mercadoria} nivel={1} />
            <Linha rotulo={TXT.servico} valor={mes.com_nota.servico} nivel={1} />
          </View>

          <View style={s.grp} testID="fechamento-mei-grupo-sem-nota">
            <View style={s.gh}>
              <Text style={s.ghTitulo}>{TXT.semNota}</Text>
              <Text style={s.ghValor}>{reais(mes.sem_nota.total)}</Text>
            </View>
            {largo && <Text style={s.ghVendas}>{textoVendas(mes.sem_nota.vendas)}</Text>}
            <Linha rotulo={TXT.paraPf} valor={mes.sem_nota.pf.total} nivel={1} forte />
            <Linha rotulo={TXT.mercadoria} valor={mes.sem_nota.pf.mercadoria} nivel={2} />
            <Linha rotulo={TXT.servico} valor={mes.sem_nota.pf.servico} nivel={2} />
            <Linha rotulo={TXT.paraEmpresa} valor={mes.sem_nota.empresa} nivel={1} forte />
          </View>

          {trocasDe(mes) !== 0 && (
            <View style={s.grp} testID="fechamento-mei-grupo-trocas">
              <View style={s.gh}>
                <Text style={s.ghTitulo}>{TXT.trocas}</Text>
                <Text style={s.ghValor}>{reais(trocasDe(mes))}</Text>
              </View>
            </View>
          )}

          <View style={s.emp} testID="fechamento-mei-grupo-empresa">
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.empTitulo}>{TXT.vendasParaEmpresa}</Text>
              <Text style={s.empSub}>{TXT.jaContadas}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={s.empValor}>{reais(mes.para_empresa.total)}</Text>
              <Text style={s.empSub}>{textoVendasParaEmpresa(mes)}</Text>
            </View>
          </View>
        </View>
      )}

      <View style={s.acoes}>
        {mes && mes.fechado && !mesVazio(mes) && (
          <Pressable
            testID="fechamento-mei-pdf"
            onPress={gerarPdf}
            disabled={gerando}
            accessibilityRole="button"
            accessibilityState={{ disabled: gerando, busy: gerando }}
            style={[s.btn, !largo && s.btnCheio, gerando && { opacity: 0.6 }]}
          >
            <Text style={s.btnTxt}>{gerando ? "Gerando o PDF…" : textoDoBotaoPdf(escolha.mes)}</Text>
          </Pressable>
        )}
        <Pressable
          testID="fechamento-mei-como"
          onPress={function() { setComoAberto(!comoAberto); }}
          accessibilityRole="button"
          accessibilityState={{ expanded: comoAberto }}
          style={s.link}
        >
          <Text style={s.linkTxt}>{TXT.comoContamos}</Text>
        </Pressable>
      </View>
      {!!erroPdf && <Text style={s.erro} testID="fechamento-mei-pdf-erro">{erroPdf}</Text>}
      {comoContamos}
    </View>
  );

  var meses = doAno ? doAno.meses : [];
  // coluna/linha de trocas só no ano em que existe alguma, para a soma fechar à vista
  var temTrocas = meses.some(function(m) { return trocasDe(m) !== 0; });
  var colunas = temTrocas ? TXT.colunas.concat([TXT.colunaTrocas]) : TXT.colunas;
  var chaveEscolhida = chaveDoMes(escolha.ano, escolha.mes);
  var lista = (
    <View style={largo ? s.colDir : s.listaCel} testID="fechamento-mei-ano">
      <Text style={s.mh}>{TXT.mesAMes + " · " + escolha.ano}</Text>
      {largo ? (
        <View style={s.mt}>
          <View style={[s.mr, s.mrHd]}>
            {colunas.map(function(c, i) { return <Text key={c} style={[s.mrHdTxt, i > 0 && s.dir, i === 0 ? s.c0 : s.cN]}>{c}</Text>; })}
          </View>
          {meses.map(function(m) {
            var p = partesDoMes(m.mes);
            var vazio = mesVazio(m);
            var on = m.mes === chaveEscolhida;
            return (
              <Pressable
                key={m.mes}
                testID={"fechamento-mei-linha-" + m.mes}
                onPress={function() { trocar({ ano: p.ano, mes: p.mes }); }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[s.mr, on && s.mrOn]}
              >
                <View style={s.c0}>
                  <Text style={[s.mrTxt, on && s.mrTxtOn]}>{rotuloDoMes(p.mes)}</Text>
                  {!m.fechado && <Text style={s.mrAte}>{"até " + diaMes(m.ate)}</Text>}
                </View>
                <Text style={[s.mrTxt, s.dir, s.cN, on && s.mrTxtOn]}>{vazio ? "—" : valor(m.total)}</Text>
                <Text style={[s.mrTxt, s.dir, s.cN, on && s.mrTxtOn]}>{vazio ? "—" : valor(m.com_nota.total)}</Text>
                <Text style={[s.mrTxt, s.dir, s.cN, on && s.mrTxtOn]}>{vazio ? "—" : valor(m.sem_nota.total)}</Text>
                {temTrocas && <Text style={[s.mrTxt, s.dir, s.cN, on && s.mrTxtOn]}>{trocasDe(m) !== 0 ? valor(trocasDe(m)) : "—"}</Text>}
              </Pressable>
            );
          })}
          {doAno && (
            <View style={[s.mr, s.mrTt]} testID="fechamento-mei-no-ano">
              <Text style={[s.mrTxt, s.mrTxtTt, s.c0]}>{TXT.noAno}</Text>
              <Text style={[s.mrTxt, s.mrTxtTt, s.dir, s.cN]}>{valor(doAno.no_ano.total)}</Text>
              <Text style={[s.mrTxt, s.mrTxtTt, s.dir, s.cN]}>{valor(doAno.no_ano.com_nota)}</Text>
              <Text style={[s.mrTxt, s.mrTxtTt, s.dir, s.cN]}>{valor(doAno.no_ano.sem_nota)}</Text>
              {temTrocas && <Text style={[s.mrTxt, s.mrTxtTt, s.dir, s.cN]}>{valor(trocasDe(doAno.no_ano))}</Text>}
            </View>
          )}
        </View>
      ) : (
        <View style={s.mt}>
          {meses.map(function(m) {
            var p = partesDoMes(m.mes);
            var vazio = mesVazio(m);
            var on = m.mes === chaveEscolhida;
            return (
              <Pressable
                key={m.mes}
                testID={"fechamento-mei-linha-" + m.mes}
                onPress={function() { trocar({ ano: p.ano, mes: p.mes }); }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[s.ml, on && s.mrOn]}
              >
                <View style={s.mlTopo}>
                  <Text style={s.mlMes}>{rotuloDoMes(p.mes)}{!m.fechado ? <Text style={s.mrAte}>{"  até " + diaMes(m.ate)}</Text> : null}</Text>
                  <Text style={s.mlValor}>{vazio ? "—" : reais(m.total)}</Text>
                </View>
                {!vazio && <Text style={s.mlSub}>{"Com nota " + valor(m.com_nota.total) + " · Sem nota " + valor(m.sem_nota.total) + (trocasDe(m) !== 0 ? " · " + TXT.trocas + " " + valor(trocasDe(m)) : "")}</Text>}
              </Pressable>
            );
          })}
          {doAno && (
            <View style={[s.ml, s.mrTt]} testID="fechamento-mei-no-ano">
              <View style={s.mlTopo}>
                <Text style={s.mlMes}>{TXT.noAno}</Text>
                <Text style={s.mlValor}>{reais(doAno.no_ano.total)}</Text>
              </View>
              <Text style={s.mlSub}>{"Com nota " + valor(doAno.no_ano.com_nota) + " · Sem nota " + valor(doAno.no_ano.sem_nota) + (trocasDe(doAno.no_ano) !== 0 ? " · " + TXT.trocas + " " + valor(trocasDe(doAno.no_ano)) : "")}</Text>
            </View>
          )}
        </View>
      )}
      <Text style={s.obs}>{TXT.rodapeDaLista}</Text>
    </View>
  );

  return (
    <View style={s.card} testID="fechamento-mei">
      <Text style={s.titulo}>{TXT.titulo}</Text>
      <Text style={s.sub}>{TXT.subtitulo}</Text>
      <View style={largo ? s.corpoLargo : s.corpo}>
        {resumo}
        {lista}
      </View>
    </View>
  );
}

function Linha({ rotulo, valor: v, nivel, forte }: { rotulo: string; valor: number; nivel: 1 | 2; forte?: boolean }) {
  return (
    <View style={[s.gs, { paddingLeft: nivel === 2 ? 24 : 12 }]}>
      <Text style={[s.gsTxt, forte && s.gsForte]}>{rotulo}</Text>
      <Text style={[s.gsTxt, forte && s.gsForte]}>{reais(v)}</Text>
    </View>
  );
}

var s = StyleSheet.create({
  card: { backgroundColor: Colors.bg3, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: Colors.border, marginBottom: 20 },
  titulo: { fontSize: 18, fontWeight: "800", color: Colors.ink, letterSpacing: -0.4 },
  sub: { fontSize: 13, color: Colors.ink3, marginTop: 2 },
  corpo: { marginTop: 10 },
  corpoLargo: { flexDirection: "row", gap: 26, marginTop: 10, alignItems: "flex-start" },
  colEsq: { flex: 1.25, minWidth: 0 },
  colDir: { flex: 1, minWidth: 0 },
  listaCel: { marginTop: 6 },
  step: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  seta: { minWidth: 44, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: Colors.border2 },
  setaOff: { opacity: 0.4 },
  setaTxt: { fontSize: 20, lineHeight: 22, color: Colors.ink },
  stepTitulo: { fontSize: 16, fontWeight: "700", color: Colors.ink, flexShrink: 1 },
  estado: { marginLeft: "auto", fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: Colors.ink3, fontWeight: "600" },
  estadoAberto: { color: Colors.violet3 },
  vazio: { marginTop: 14, fontSize: 14, color: Colors.ink3 },
  tot: { marginTop: 10 },
  totLabel: { fontSize: 12.5, fontWeight: "600", color: Colors.ink3 },
  totLinha: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", gap: 12 },
  totValor: { fontSize: 32, fontWeight: "800", color: Colors.ink, letterSpacing: -1 },
  totVendas: { fontSize: 13, color: Colors.ink3 },
  barra: { height: 12, marginTop: 10, borderRadius: 999, overflow: "hidden", backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border },
  barraCom: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: Colors.violet },
  legenda: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 6 },
  legItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legCor: { width: 10, height: 10, borderRadius: 3 },
  legCom: { backgroundColor: Colors.violet },
  legSem: { backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border2 },
  legTxt: { fontSize: 12, color: Colors.ink3 },
  grp: { marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border },
  gh: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 10 },
  ghTitulo: { fontSize: 14, fontWeight: "700", color: Colors.ink, flexShrink: 1 },
  ghValor: { fontSize: 16, fontWeight: "800", color: Colors.ink },
  ghVendas: { fontSize: 12, color: Colors.ink3 },
  gs: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginTop: 5 },
  gsTxt: { fontSize: 13, color: Colors.ink3 },
  gsForte: { color: Colors.ink, fontWeight: "600" },
  emp: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: Colors.border2 },
  empTitulo: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  empValor: { fontSize: 16, fontWeight: "800", color: Colors.ink },
  empSub: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  acoes: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 14 },
  btn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  btnCheio: { flexGrow: 1 },
  btnTxt: { fontSize: 13.5, fontWeight: "700", color: Colors.ink },
  link: { minHeight: 44, paddingHorizontal: 6, justifyContent: "center" },
  linkTxt: { fontSize: 13, color: Colors.violet3, textDecorationLine: "underline" },
  erro: { marginTop: 6, fontSize: 12.5, color: Colors.ink3 },
  como: { marginTop: 8, padding: 12, borderRadius: 12, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border, gap: 8 },
  comoTitulo: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  comoTxt: { fontSize: 12.5, color: Colors.ink3, lineHeight: 18 },
  mh: { fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase", color: Colors.ink3, fontWeight: "600", marginTop: 14 },
  mt: { marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, overflow: "hidden" },
  mr: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 9, paddingHorizontal: 12, minHeight: 44, borderTopWidth: 1, borderTopColor: Colors.border },
  mrHd: { borderTopWidth: 0, minHeight: 0 },
  mrHdTxt: { fontSize: 10.5, letterSpacing: 1, textTransform: "uppercase", color: Colors.ink3, fontWeight: "600" },
  mrOn: { backgroundColor: Colors.violetD },
  mrTt: { backgroundColor: Colors.bg4 },
  mrTxt: { fontSize: 13, color: Colors.ink3 },
  mrTxtOn: { color: Colors.ink, fontWeight: "600" },
  mrTxtTt: { color: Colors.ink, fontWeight: "700" },
  mrAte: { fontSize: 11, color: Colors.ink3, fontWeight: "400" },
  c0: { flex: 1.5, minWidth: 0 },
  cN: { flex: 1, minWidth: 0 },
  dir: { textAlign: "right" },
  ml: { paddingVertical: 12, paddingHorizontal: 14, minHeight: 56, borderTopWidth: 1, borderTopColor: Colors.border, justifyContent: "center" },
  mlTopo: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 10 },
  mlMes: { fontSize: 14, fontWeight: "700", color: Colors.ink, flexShrink: 1 },
  mlValor: { fontSize: 15, fontWeight: "800", color: Colors.ink },
  mlSub: { fontSize: 12, color: Colors.ink3, marginTop: 2 },
  obs: { marginTop: 10, fontSize: 12, color: Colors.ink3 },
});

export default FechamentoMesMei;
