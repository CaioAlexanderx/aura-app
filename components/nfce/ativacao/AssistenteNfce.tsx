// ============================================================
// AURA. — Assistente "Preparar o cupom fiscal" (F1-8)
//
// Casca no DNA do TrocaModal (CLAUDE.md, armadilha 5): cabeçalho com ícone,
// barra de passos, corpo com rolagem e rodapé. No celular ocupa a tela toda.
// Cada passo grava no servidor antes de avançar: sair no meio não perde o
// que já foi salvo.
//
// O código CSC só existe na memória deste componente enquanto é digitado;
// depois de salvo, o campo é limpo e a tela mostra só o final.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { JanelaEmpilhada } from "@/components/JanelaEmpilhada";
import { Colors, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { buscarCep } from "@/components/endereco/endereco";
import { nfceAtivacaoApi, type CorpoDaNumeracao } from "@/hooks/useNfceAtivacao";
import { itemDe, linhaDoItem, paraQuem, viaEquipe, type PassoDoAssistente, type Prontidao, type RegimeDiverge, type ResultadoDoTeste } from "@/utils/nfceAtivacao";
import { Aviso, Botao, Erro, LinhaDeAjudaNfce, st } from "./pecas";
import {
  Passo1, Passo2, Passo3, Passo4, Passo4Equipe, Passo5,
  type Erros, type EstadoDoTeste, type FormCsc, type FormDados, type FormNumeracao, type OrigemDosDados,
} from "./passos";
import type { Destino } from "./CartaoProntoParaEmitir";

type Props = {
  p: Prontidao;
  companyId: string;
  passoInicial: PassoDoAssistente;
  estreito: boolean;
  /** Mostra o nome da empresa no cabeçalho (quem tem mais de uma). */
  nomeDaEmpresa?: string | null;
  onProntidao: (p: Prontidao) => void;
  onLigou: () => void;
  onFechar: () => void;
  onIrPara: (d: "certificado" | "cnpj" | "caixa") => void;
};

const VAZIO: FormDados = { ie: "", cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", ibge: "" };
const FALTA_LIBERAR = "Marque quando a liberação estiver feita. O CSC que você colou fica guardado até lá.";
const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");

function doServidor(d: Prontidao["dados"]): FormDados {
  return {
    ie: d.ie || "", cep: dig(d.cep), rua: d.rua || "", numero: d.numero || "", complemento: d.complemento || "",
    bairro: d.bairro || "", cidade: d.cidade || "", uf: d.uf || "", ibge: d.ibge || "",
  };
}

/** Texto do servidor quando ele mandou um; senão, a frase de sempre. */
function textoDoErro(e: any): string {
  const code = e?.code || e?.data?.code;
  if (code && e?.message) return String(e.message);
  if (e?.isNetworkError || !e?.status) return "Não conseguimos falar com a Aura agora. Confira a internet e tente de novo.";
  return "Não deu certo agora. Tente de novo em alguns minutos.";
}

export function AssistenteNfce({ p, companyId, passoInicial, estreito, nomeDaEmpresa, onProntidao, onLigou, onFechar, onIrPara }: Props) {
  const [passo, setPasso] = useState<PassoDoAssistente>(passoInicial);
  const [erros, setErros] = useState<Erros>({});
  const [geral, setGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const rolagem = useRef<ScrollView>(null);
  const equipe = viaEquipe(p);
  const ativa = p.situacao === "ativa";
  const rotulos = ["Dados da empresa", "CSC", "Numeração", equipe ? "Ativação" : "Teste de conexão"];

  // passo 1
  const [dados, setDados] = useState<FormDados>(VAZIO);
  const [inicial, setInicial] = useState<FormDados>(VAZIO);
  const [origem, setOrigem] = useState<OrigemDosDados>({ ie: null, endereco: null });
  const [consultou, setConsultou] = useState(false);
  const [consultaFalhou, setConsultaFalhou] = useState(false);
  const [ieInativa, setIeInativa] = useState(false);
  const [regime, setRegime] = useState<RegimeDiverge | null>(null);
  const [editando, setEditando] = useState(false);
  const [buscandoCep, setBuscandoCep] = useState(false);
  const jaConferiu = itemDe(p, "ie").pronto && itemDe(p, "endereco").pronto;
  const [conferido, setConferido] = useState(jaConferiu);
  // passo 2
  const [csc, setCsc] = useState<FormCsc>({ id: "", codigo: "", liberada: p.producao_liberada });
  // passo 3
  const [num, setNum] = useState<FormNumeracao>({ jaEmitia: null, ambos: false, serie: "1", ultimo: "", serieAura: "2" });
  // passo 4: um teste que ainda vale abre direto no "Ligar minhas notas"
  const [teste, setTeste] = useState<EstadoDoTeste>(!ativa && p.teste?.valido ? "ok" : "parado");
  const [etapa, setEtapa] = useState(0);
  const [resultado, setResultado] = useState<ResultadoDoTeste | null>(null);
  const [automatica, setAutomatica] = useState(false);
  const relogio = useRef<any>(null);
  const pararRelogio = () => { if (relogio.current) clearInterval(relogio.current); relogio.current = null; };
  useEffect(() => pararRelogio, []);

  function irPara(n: PassoDoAssistente) {
    setPasso(n);
    setErros({});
    setGeral(null);
    setTeste("parado");
    if (rolagem.current && typeof rolagem.current.scrollTo === "function") rolagem.current.scrollTo({ y: 0, animated: false });
  }

  useEffect(() => {
    if (passo !== 1 || consultou) return;
    let vivo = true;
    nfceAtivacaoApi.dadosDoCnpj(companyId)
      .then((r) => ({ d: doServidor(r.dados), o: r.origem, falhou: r.consulta !== "ok", inativa: !!r.ie_inativa, reg: r.regime_diverge || null }))
      // Sem a consulta, vale o cadastro que já temos: a loja nunca fica parada aqui.
      .catch(() => ({ d: doServidor(p.dados), o: { ie: "cadastro" as const, endereco: "cadastro" as const }, falhou: true, inativa: false, reg: null }))
      .then(({ d, o, falhou, inativa, reg }) => {
        if (!vivo) return;
        setDados(d);
        setInicial(d);
        setOrigem(o);
        setConsultaFalhou(falhou);
        setIeInativa(inativa);
        setRegime(reg);
        setEditando(!d.cep || !d.rua || !d.numero || !d.bairro || !d.cidade);
        setConsultou(true);
      });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passo, consultou, companyId]);

  const cepPedido = useRef("");
  function mudarDado(k: keyof FormDados, v: string) {
    setErros((e) => ({ ...e, [k]: undefined, ...(k === "cep" ? { cidade: undefined } : {}) }));
    if (k !== "cep") { setDados((d) => ({ ...d, [k]: v })); return; }
    const cep = dig(v).slice(0, 8);
    setDados((d) => ({ ...d, cep }));
    cepPedido.current = cep;
    setBuscandoCep(cep.length === 8);
    if (cep.length !== 8) return;
    buscarCep(cep)
      .then((e) => {
        if (cepPedido.current !== cep) return;
        if (!e) { setErros((x) => ({ ...x, cep: "Não achamos este CEP. Confira os números." })); return; }
        setDados((d) => ({ ...d, rua: e.rua || d.rua, bairro: e.bairro || d.bairro, cidade: e.cidade, uf: e.uf, ibge: e.ibge || "" }));
      })
      .catch(() => {
        if (cepPedido.current === cep) setErros((x) => ({ ...x, cep: "Não deu para buscar o CEP agora. Tente de novo em alguns minutos." }));
      })
      .finally(() => { if (cepPedido.current === cep) setBuscandoCep(false); });
  }

  function recusar(e: any) {
    const campo = e?.data?.campo;
    if (!campo) { setGeral(textoDoErro(e)); return; }
    setErros({ [campo]: textoDoErro(e) });
    if (passo === 1 && campo !== "confirmado") setEditando(true);
  }

  async function gravar(fazer: () => Promise<Prontidao>): Promise<Prontidao | null> {
    setSalvando(true);
    setGeral(null);
    try {
      const nova = await fazer();
      onProntidao(nova);
      return nova;
    } catch (e) {
      recusar(e);
      return null;
    } finally {
      setSalvando(false);
    }
  }

  async function continuarDados() {
    const mudou = (Object.keys(dados) as (keyof FormDados)[]).some((k) => dados[k] !== inicial[k]);
    if (!mudou && jaConferiu) { irPara(2); return; }
    const x: Erros = {};
    if (!dig(dados.ie) || /^0+$/.test(dig(dados.ie))) x.ie = "Falta a inscrição estadual.";
    if (dig(dados.cep).length !== 8) x.cep = "O CEP tem 8 números. Confira e tente de novo.";
    if (!dados.rua.trim()) x.rua = "Falta o nome da rua.";
    if (!dados.numero.trim()) x.numero = "Falta o número. Se não tiver, escreva S/N.";
    if (!dados.bairro.trim()) x.bairro = "Falta o bairro.";
    if (!conferido) x.confirmado = "Marque que conferiu os dados para seguir.";
    if (Object.keys(x).length) {
      setErros(x);
      if (x.cep || x.rua || x.numero || x.bairro) setEditando(true);
      return;
    }
    const { ibge: _ibge, ...corpo } = dados;
    const nova = await gravar(() => nfceAtivacaoApi.salvarDados(companyId, { ...corpo, confirmado: true }));
    if (!nova) return;
    setInicial(dados);
    setEditando(false);
    irPara(2);
  }

  async function continuarCsc() {
    const id = csc.id.trim();
    const codigo = csc.codigo.trim();
    const mg = p.empresa.uf === "MG";
    const manter = !id && !codigo && !!p.csc;
    const x: Erros = {};
    if (!manter) {
      if (!id) x.csc_id = "Falta o identificador. É o número curto que aparece junto do código.";
      else if (!/^\d{1,6}$/.test(id)) x.csc_id = "O identificador tem só números, até 6 dígitos.";
      if (codigo.length < 16) x.csc_token = "Esse código parece curto. Copie e cole de novo do portal da Sefaz.";
      if (x.csc_id || x.csc_token) { setErros(x); return; }
    }
    const nadaMudou = manter && (!mg || csc.liberada === p.producao_liberada);
    if (!nadaMudou) {
      const corpo = { ...(manter ? {} : { csc_id: id, csc_token: codigo }), ...(mg ? { producao_liberada: csc.liberada } : {}) };
      if (!(await gravar(() => nfceAtivacaoApi.salvarCsc(companyId, corpo)))) return;
      setCsc((f) => ({ ...f, id: "", codigo: "" }));
    }
    if (mg && !csc.liberada) setErros({ producao_liberada: FALTA_LIBERAR });
    else irPara(3);
  }

  async function continuarNumeracao() {
    if (!num.jaEmitia) {
      if (p.numeracao || ativa) irPara(4);
      else setErros({ modo: "Escolha uma das opções para a gente saber de onde continuar." });
      return;
    }
    let corpo: CorpoDaNumeracao = { modo: "nova" };
    if (num.jaEmitia === "sim") {
      const serie = Number(dig(num.ambos ? num.serieAura : num.serie));
      const x: Erros = {};
      if (!serie) x.serie = "Falta a série.";
      if (!num.ambos && !dig(num.ultimo)) x.ultimo_numero = "Falta o número da última nota fiscal.";
      if (x.serie || x.ultimo_numero) { setErros(x); return; }
      corpo = num.ambos ? { modo: "serie_propria", serie } : { modo: "continua", serie, ultimo_numero: Number(dig(num.ultimo)) };
    }
    if (!(await gravar(() => nfceAtivacaoApi.salvarNumeracao(companyId, corpo)))) return;
    setNum((f) => ({ ...f, jaEmitia: null }));
    irPara(4);
  }

  async function testar() {
    setTeste("testando");
    setEtapa(0);
    setGeral(null);
    setResultado(null);
    pararRelogio();
    relogio.current = setInterval(() => setEtapa((e) => Math.min(e + 1, 2)), 750);
    try {
      const r = await nfceAtivacaoApi.testar(companyId);
      onProntidao(r.prontidao);
      setResultado(r.resultado);
      setTeste(r.resultado.ok ? "ok" : "erro");
    } catch (e) {
      setTeste("parado");
      setGeral(textoDoErro(e));
    } finally {
      pararRelogio();
    }
  }

  async function ligar() {
    setSalvando(true);
    setGeral(null);
    try {
      const r = await nfceAtivacaoApi.ligar(companyId, automatica);
      onProntidao(r.prontidao);
      onLigou();
      irPara(5);
    } catch (e) {
      // teste vencido ou algo mudou: volta para o botão de testar, com o motivo
      setTeste("parado");
      setGeral(textoDoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  async function pedir() {
    setSalvando(true);
    setGeral(null);
    try {
      const r = await nfceAtivacaoApi.pedir(companyId);
      onProntidao(r.prontidao);
      toast.success("Pedido de ativação registrado. A equipe Aura fala com você.");
    } catch (e) {
      setGeral(textoDoErro(e));
    } finally {
      setSalvando(false);
    }
  }

  function ir(d: Destino) {
    if (typeof d === "number") { irPara(d); return; }
    onFechar();
    onIrPara(d);
  }

  // O passo 4 só abre com os outros seis itens prontos (o servidor confere de novo).
  const faltam = p.itens.filter((i) => i.chave !== "teste" && !i.pronto);
  const travado = passo === 4 && faltam.length > 0 && !(equipe && p.pedido);

  const sub = passo === 1 ? "Confira os dados que vão impressos em toda nota fiscal"
    : passo === 2 ? "O código que liga as suas notas fiscais à Sefaz"
    : passo === 3 ? "De onde a numeração das suas notas continua"
    : passo === 4 ? (equipe ? "A equipe Aura liga a emissão para " + paraQuem(p) : "Uma pergunta rápida à Sefaz, sem emitir nota")
    : "Emissão ligada · Notas valendo de verdade";
  const info = travado ? "O que você já preencheu está salvo"
    : passo === 1 ? "Leva 1 minuto · o progresso fica salvo"
    : passo === 2 ? "O código fica guardado com criptografia"
    : passo === 3 ? "Só vale para a nota de venda do Caixa"
    : equipe ? (p.pedido ? "O seu pedido está com a equipe Aura" : "Nada é emitido e nada é cobrado")
    : teste === "testando" ? "Testando… pode levar alguns segundos"
    : teste === "ok" ? (ativa ? "As suas notas continuam ligadas" : "Falta um clique para ligar suas notas")
    : teste === "erro" ? "Nada foi emitido · nada mudou na sua conta"
    : "Nada é emitido e nada é cobrado";

  let avancar;
  if (passo < 4) {
    const fazer = passo === 1 ? continuarDados : passo === 2 ? continuarCsc : continuarNumeracao;
    avancar = <Botao rotulo="Continuar →" carregando={salvando} disabled={passo === 1 && (!consultou || buscandoCep)} onPress={fazer} testID="nfce-continuar" />;
  } else if (equipe) {
    avancar = p.pedido
      ? <Botao tipo="sec" rotulo="Fechar" onPress={onFechar} testID="nfce-fechar-pedido" />
      : <Botao icone="check" rotulo="Pedir ativação" carregando={salvando} disabled={travado} onPress={pedir} testID="nfce-pedir" />;
  } else if (teste === "testando") {
    avancar = <Botao rotulo="Testando…" carregando onPress={() => {}} testID="nfce-testando" />;
  } else if (teste === "ok" && !travado) {
    avancar = ativa
      ? <Botao tipo="ok" icone="check" rotulo="Concluir" onPress={onFechar} testID="nfce-concluir" />
      : <Botao tipo="ok" icone="check" rotulo="Ligar minhas notas" carregando={salvando} onPress={ligar} testID="nfce-ligar" />;
  } else if (teste === "erro") {
    avancar = <Botao icone="refresh" rotulo="Testar de novo" disabled={travado} onPress={testar} testID="nfce-testar" />;
  } else {
    avancar = <Botao icone="globe" rotulo="Testar conexão" disabled={travado} onPress={testar} testID="nfce-testar" />;
  }

  return (
    <JanelaEmpilhada onRequestClose={onFechar}>
      <View style={[a.fundo, estreito && { padding: 0 }]}>
        <View
          style={[a.painel, estreito && a.painelEstreito, { backgroundColor: IS_DARK_MODE ? Colors.bg2 : Colors.bg3 }]}
          accessibilityViewIsModal role="dialog" aria-label="Preparar a nota fiscal" testID="nfce-assistente"
        >
          <View style={[a.cab, estreito && { paddingHorizontal: 16 }]}>
            <View style={a.cabIco}><Icon name={passo === 5 ? "check" : "receipt"} size={16} color={Colors.violet3} /></View>
            <View style={st.flex}>
              <Text style={a.cabT} accessibilityRole="header">{passo === 5 ? "Concluído" : "Preparar a nota fiscal"}</Text>
              <Text style={a.cabS}>{sub + (nomeDaEmpresa ? " · " + nomeDaEmpresa : "")}</Text>
            </View>
            <Pressable onPress={onFechar} style={a.x} accessibilityRole="button" accessibilityLabel="Fechar" testID="nfce-fechar">
              <Icon name="x" size={16} color={Colors.ink3} />
            </Pressable>
          </View>

          {passo !== 5 ? (
            <View style={[a.barra, estreito && { paddingHorizontal: 16 }]} testID="nfce-barra-de-passos">
              {rotulos.map((r, i) => {
                const n = i + 1;
                const feito = passo > n;
                const atual = passo === n;
                return (
                  <View key={n} style={a.barraI}>
                    <View style={[a.bola, feito && a.bolaOk, atual && a.bolaOn]}>
                      {feito ? <Icon name="check" size={11} color="#06281b" /> : <Text style={[a.bolaT, atual && { color: "#fff" }]}>{n}</Text>}
                    </View>
                    {!estreito ? <Text style={[a.barraT, atual && { color: Colors.violet3, fontWeight: "700" }, feito && { color: Colors.ink2 }]}>{r}</Text> : null}
                    {!estreito && i < 3 ? <View style={[a.fio, feito && { backgroundColor: Colors.violet }]} /> : null}
                  </View>
                );
              })}
              {estreito ? (
                <Text style={a.barraM}>{"Passo " + passo + " de 4 · "}<Text style={{ color: Colors.violet3, fontWeight: "700" }}>{rotulos[passo - 1]}</Text></Text>
              ) : null}
            </View>
          ) : null}

          <ScrollView ref={rolagem} style={{ flexGrow: 1, flexShrink: 1 }} contentContainerStyle={{ padding: estreito ? 16 : 22 }} keyboardShouldPersistTaps="handled">
            {geral ? <View style={{ marginBottom: 14 }}><Aviso tom="ambar" icone="alert" titulo={geral} testID="nfce-erro-geral" /></View> : null}
            {passo === 1 ? (
              <Passo1
                p={p} f={dados} inicial={inicial} origem={origem} carregando={!consultou} consultaFalhou={consultaFalhou} ieInativa={ieInativa} regime={regime}
                editando={editando} conferido={conferido} erros={erros} estreito={estreito} buscandoCep={buscandoCep}
                onMudar={mudarDado} onEditar={() => setEditando(!editando)}
                onConferir={() => { setConferido(!conferido); setErros((e) => ({ ...e, confirmado: undefined })); }}
              />
            ) : passo === 2 ? (
              <Passo2 p={p} f={csc} erros={erros} estreito={estreito} onMudar={(m) => { setCsc((f) => ({ ...f, ...m })); setErros({}); }} />
            ) : passo === 3 ? (
              <Passo3 p={p} f={num} erros={erros} estreito={estreito} onMudar={(m) => { setNum((f) => ({ ...f, ...m })); setErros({}); }} />
            ) : passo === 5 ? (
              <Passo5 p={p} estreito={estreito} onCaixa={() => { onFechar(); onIrPara("caixa"); }} onFechar={onFechar} />
            ) : travado ? (
              <View testID="nfce-pendencias">
                <Text style={st.q}>Falta pouco para o último passo</Text>
                <Text style={st.qs}>{equipe ? "Complete o que está abaixo e o pedido de ativação libera." : "Complete o que está abaixo e o teste com a Sefaz libera."}</Text>
                <View style={{ gap: 10 }}>
                  {faltam.map((i) => {
                    const l = linhaDoItem(p, i.chave);
                    return (
                      <View key={i.chave} style={[st.bloco, { marginBottom: 0 }]}>
                        <Text style={st.blocoT}>{l.titulo}</Text>
                        <Text style={st.chkP}>{l.detalhe}</Text>
                        {l.botao ? (
                          <View style={{ flexDirection: "row", marginTop: 10 }}>
                            <Botao tipo="sec" rotulo={l.botao.rotulo} onPress={() => ir(l.botao!.vai)} testID={"nfce-pendencia-" + i.chave} />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : equipe ? (
              <Passo4Equipe p={p} estreito={estreito} />
            ) : (
              <Passo4 p={p} estado={teste} etapa={etapa} resultado={resultado} estreito={estreito} automatica={automatica} onAutomatica={() => setAutomatica(!automatica)} onIr={ir} />
            )}
            <LinhaDeAjudaNfce prontidao={p} onde={passo === 5 ? "Emissão ligada" : rotulos[passo - 1] + (teste === "erro" ? " (o teste não deu certo)" : "")} />
          </ScrollView>

          {passo !== 5 ? (
            <View style={[a.rodape, estreito && a.rodapeEstreito]}>
              <View style={!estreito && st.flex}>
                <Text style={[a.rodapeT, estreito && { textAlign: "center" }]}>{info}</Text>
                {Object.values(erros).some(Boolean) ? <Erro texto="Confira o que está em vermelho acima." testID="nfce-rodape-erro" /> : null}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {passo > 1 ? (
                  <View style={estreito && { flex: 1 }}>
                    <Botao tipo="sec" rotulo="← Voltar" disabled={teste === "testando" || salvando} onPress={() => irPara((passo - 1) as PassoDoAssistente)} testID="nfce-voltar" />
                  </View>
                ) : null}
                <View style={estreito && { flex: 1.6 }}>{avancar}</View>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </JanelaEmpilhada>
  );
}

const a = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: "rgba(5,5,10,0.62)", alignItems: "center", justifyContent: "center", padding: 24 },
  painel: { width: "100%", maxWidth: 860, maxHeight: "94%", borderRadius: 18, borderWidth: 1, borderColor: Colors.violet + "40", overflow: "hidden" },
  painelEstreito: { height: "100%", maxHeight: "100%", borderRadius: 0, borderWidth: 0 },
  cab: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 22, paddingTop: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.violet + "26" },
  cabIco: { width: 32, height: 32, borderRadius: 9, backgroundColor: Colors.violetD, alignItems: "center", justifyContent: "center" },
  cabT: { fontSize: 17, fontWeight: "700", color: Colors.ink, letterSpacing: -0.2 },
  cabS: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  x: { width: 44, height: 44, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, alignItems: "center", justifyContent: "center" },
  barra: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 22, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.violet + "1A" },
  barraI: { flexDirection: "row", alignItems: "center", gap: 8 },
  bola: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg4, alignItems: "center", justifyContent: "center" },
  bolaOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  bolaOk: { backgroundColor: "rgba(52,211,153,0.85)", borderColor: "#34d399" },
  bolaT: { fontSize: 12, fontWeight: "700", color: Colors.ink3 },
  barraT: { fontSize: 12.5, fontWeight: "500", color: Colors.ink3 },
  barraM: { flex: 1, fontSize: 12.5, color: Colors.ink2, marginLeft: 6 },
  fio: { width: 24, height: 1.5, backgroundColor: Colors.border, marginHorizontal: 4 },
  rodape: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 22, paddingVertical: 14, borderTopWidth: 1, borderTopColor: Colors.violet + "26" },
  rodapeEstreito: { flexDirection: "column", alignItems: "stretch", paddingHorizontal: 16 },
  rodapeT: { fontSize: 12.5, color: Colors.ink2, fontWeight: "500" },
});

export default AssistenteNfce;
