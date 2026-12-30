// ============================================================
// AURA. — Conferir os carnês, um por vez (30/12/2026, F3-Mudanca-carnes)
//
// O próximo só aparece depois que o servidor confirma. Nada fica guardado neste
// aparelho: a fila é sempre o que o servidor diz que falta, então parar e
// voltar, aqui ou noutro lugar, continua do mesmo carnê.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useIsFetching } from "@tanstack/react-query";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, animaRise, estiloTitulo, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { BotaoCheio, D, Marca, PilulaComIcone, TelaComVolta, useTela } from "@/components/manda-foto/pecas";
import { toast } from "@/components/Toast";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { mudancaApi, type CorrecaoDoCarne, type ItemCarne, type Mudanca, type SituacaoDoCrediario } from "@/services/mudancaApi";
import {
  ROTA_MUDANCA, ROTA_MUDANCA_CARNES, TEXTOS_MUDANCA as T, caminhoDaRecusa, lerErro, linhasDoArquivo, linhasNaAura, oQueFalta, quantos, rotaDosCadastros, telefoneBonito, type ErroDaMudanca,
} from "@/utils/mudanca";
import { FolhaCarne } from "./FolhaCarne";
import { Aviso, Espera, LinhaDeEscolha, Parou, Quadro, SETA_VAI } from "./pecas";
import { chaveDaMudanca, useDepoisDeMudar } from "./useMudanca";

/** O dedo que toca duas vezes acertaria o "Confere" do carnê seguinte, sem ninguém ter olhado. */
export const PAUSA_ENTRE_CARNES_MS = 600;

export function TelaCarnes({ companyId, mudanca, crediario, pulados }: {
  companyId: string; mudanca: Mudanca; crediario: SituacaoDoCrediario | null;
  /** Rever os que foram pulados. */
  pulados: boolean;
}) {
  const router = useRouter();
  const { celular, largura } = useTela();
  const podeConfigurar = useVisibleModules().has("configuracoes");
  const mudou = useDepoisDeMudar(companyId);
  const lote = mudanca.id;
  const ver = pulados ? "pulados" : "faltam";

  const [fila, setFila] = useState<ItemCarne[]>([]);
  const [fase, setFase] = useState<"abrindo" | "conferindo" | "fim" | "semLista">("abrindo");
  const [erro, setErro] = useState<ErroDaMudanca | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const cursor = useRef<string | null>(null);
  const trava = useRef(false);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const item = fila[0];

  const buscar = useCallback(async (depoisDe: string | null) => {
    try {
      const p = await mudancaApi.carnes(companyId, lote, { ver, cursor: depoisDe });
      if (!vivo.current) return;
      cursor.current = p.proximo_cursor;
      setFila(p.itens);
      setErro(null);
      setFase(p.itens.length ? "conferindo" : "fim");
    } catch (e) {
      if (!vivo.current) return;
      setErro(lerErro(e));
      setFila([]);
      setFase("semLista");
    }
  }, [companyId, lote, ver]);
  useEffect(() => { setFase("abrindo"); buscar(null); }, [buscar]);

  /** Quem entrou ou foi pulado sai de "faltam": acabou a página, pergunta de novo do começo. */
  async function proximo() {
    setErro(null);
    const resto = fila.slice(1);
    if (resto.length) { setFila(resto); return; }
    if (pulados && !cursor.current) { setFila([]); setFase("fim"); return; }
    setFase("abrindo");
    await buscar(pulados ? cursor.current : null);
  }
  const trocar = (novo: ItemCarne) => setFila((f) => f.map((x) => (x.id === novo.id ? novo : x)));

  /** Uma ação por vez, e uma pausa curta antes de o próximo carnê aceitar toque. */
  async function fazer(acao: () => Promise<void>, recusou: (e: ErroDaMudanca) => void | Promise<void>) {
    if (trava.current) return;
    trava.current = true;
    setOcupado(true);
    try { await acao(); } catch (e) { if (vivo.current) await recusou(lerErro(e, T.semRedeNoCarne)); }
    setTimeout(() => { trava.current = false; if (vivo.current) setOcupado(false); }, PAUSA_ENTRE_CARNES_MS);
  }

  function recusa(e: ErroDaMudanca) {
    // O motivo do servidor vira o motivo do próprio carnê.
    if (e.code === "CARNE_NAO_FECHA" && Array.isArray(e.data.problemas) && item) { trocar({ ...item, problemas: e.data.problemas }); setErro(null); return; }
    if (e.code === "ESCOLHA_O_CLIENTE" && item) {
      trocar({ ...item, cliente_na_loja: { situacao: "escolher", id: null, nome: null, telefone: null, opcoes: e.data.opcoes || [] } });
      setErro(null);
      return;
    }
    if (e.fim) mudou();
    setErro(e);
  }

  const conferir = () => fazer(async () => {
    await mudancaApi.conferirCarne(companyId, lote, item.id);
    mudou();
    await proximo();
  }, recusa);

  const pular = () => fazer(async () => {
    // Entre os pulados, pular de novo é só passar para o seguinte.
    if (!pulados) { await mudancaApi.pularCarne(companyId, lote, item.id); mudou(); }
    await proximo();
  }, async (e) => {
    if (e.code !== "JA_ENTROU") { recusa(e); return; }
    toast.info("Este carnê já estava na loja.");
    mudou();
    await proximo();
  });

  const corrigir = async (corpo: CorrecaoDoCarne): Promise<string | null> => {
    try {
      const r = await mudancaApi.corrigirCarne(companyId, lote, item.id, corpo);
      if (!vivo.current) return null;
      trocar(r.item);
      setErro(null);
      setCorrigindo(false);
      mudou();
      return null;
    } catch (x) {
      const e = lerErro(x);
      if (e.code === "JA_ENTROU" || e.fim) { setCorrigindo(false); recusa(e); return null; }
      return e.texto;
    }
  };
  const escolher = (id: string | null) => fazer(async () => {
    const { nome, telefone, cpf, codigo } = item.na_aura.cliente;
    const r = await mudancaApi.corrigirCarne(companyId, lote, item.id, { cliente: { nome, telefone, cpf, codigo: codigo ?? null, ...(id ? { id } : { novo: true }) } });
    trocar(r.item);
    setErro(null);
  }, recusa);
  /** O cliente escolhido saiu da loja: volta a procurar pelo nome e pelo telefone. */
  const procurarDeNovo = () => fazer(async () => {
    const { nome, telefone, cpf, codigo } = item.na_aura.cliente;
    const r = await mudancaApi.corrigirCarne(companyId, lote, item.id, { cliente: { nome, telefone, cpf, codigo: codigo ?? null } });
    trocar(r.item);
    setErro(null);
  }, recusa);

  const voltar = () => router.replace(ROTA_MUDANCA as any);
  const casca = { titulo: T.conferirCarnes, onVoltar: voltar, testID: "tela-carnes", largura: 860 };

  if (erro && erro.fim) return <Parou titulo={T.conferirCarnes} erro={erro} />;
  if (fase === "semLista" && erro) return <Parou titulo={T.conferirCarnes} erro={erro} onTentar={() => { setFase("abrindo"); buscar(null); }} />;
  if (fase === "abrindo") return <TelaComVolta {...casca}><Espera texto="Buscando os carnês" /></TelaComVolta>;
  if (fase === "fim" || !item) return <Fim companyId={companyId} mudanca={mudanca} pulados={pulados} casca={casca} />;

  const arquivo = linhasDoArquivo(item.no_arquivo);
  const na = item.cliente_na_loja;
  const escolhendo = na?.situacao === "escolher";
  const problemas = item.problemas;
  const saida = erro ? caminhoDaRecusa(erro.code, podeConfigurar) : null;
  // Já se sabe que não entra: diz antes do toque.
  const travado = !erro && crediario && !crediario.pode ? crediario : null;
  const saidaDoTravado = travado ? caminhoDaRecusa(travado.code, podeConfigurar) : null;
  const jaE = na?.situacao === "ja_existe" ? [na.nome !== item.na_aura.cliente.nome ? na.nome : "", telefoneBonito(na.telefone)].filter(Boolean).join(", ") : "";
  const aoLado = largura >= 760;
  const n = item.posicao || 1;
  const de = item.total || mudanca.carnes?.total || n;

  const rodape = (
    <View style={{ gap: 10 }}>
      {travado ? (
        <Aviso testID="carnes-travado" texto={travado.motivo || ""} lista={saidaDoTravado ? [] : [T.quemConfigura]}>
          {saidaDoTravado ? <PilulaComIcone onPress={() => router.push(saidaDoTravado.rota as any)} testID="carnes-resolver">{saidaDoTravado.texto}</PilulaComIcone> : null}
        </Aviso>
      ) : null}
      {erro ? (
        <Aviso testID="carnes-recusa" texto={erro.texto} lista={!saida && ["CREDIARIO_DESLIGADO", "PLANO_SEM_CREDIARIO", "LIMITE_DE_CLIENTES"].includes(erro.code) ? [T.quemConfigura] : []}>
          {saida ? <PilulaComIcone onPress={() => router.push(saida.rota as any)} testID="carnes-resolver">{saida.texto}</PilulaComIcone> : null}
          {erro.code === "CLIENTE_NAO_ENCONTRADO" ? <PilulaComIcone onPress={procurarDeNovo} desligado={ocupado} testID="carnes-escolher-de-novo">Escolher de novo</PilulaComIcone> : null}
        </Aviso>
      ) : null}
      {problemas.length
        ? <BotaoCheio estica d={D.lapis} onPress={() => setCorrigindo(true)} desligado={ocupado} testID="carnes-corrigir">{T.corrigir}</BotaoCheio>
        : <BotaoCheio estica d={D.certo} onPress={conferir} ocupado={ocupado} desligado={escolhendo || !!travado} testID="carnes-confere">{T.confere}</BotaoCheio>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {problemas.length ? null : <View style={{ flex: 1, minWidth: 0 }}><PilulaComIcone estica d={D.lapis} onPress={() => setCorrigindo(true)} desligado={ocupado} testID="carnes-corrigir">{T.corrigir}</PilulaComIcone></View>}
        <View style={problemas.length ? { flex: 1 } : null}><PilulaComIcone estica={!!problemas.length} onPress={pular} desligado={ocupado} testID="carnes-pular">{T.pular}</PilulaComIcone></View>
      </View>
    </View>
  );

  return (
    <TelaComVolta {...casca} rodape={rodape}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Meta tamanho={11} style={{ flex: 1 }} testID="carnes-posicao">{"Carnê " + n + " de " + de}</Meta>
        <Marca tom="neutro">{pulados ? T.pulado : T.emConferencia}</Marca>
      </View>
      <View aria-hidden style={{ height: 4, borderRadius: 2, backgroundColor: C.line, overflow: "hidden" }}>
        <View style={{ width: `${Math.min(100, (n / de) * 100)}%` as any, minWidth: 10, height: 4, borderRadius: 2, backgroundColor: "#7c3aed" }} />
      </View>
      <Text accessibilityRole="header" {...({ "aria-level": 1 } as any)} style={estiloTitulo(28)}>{T.confereTitulo}</Text>
      {problemas.length ? <Aviso testID="carnes-problemas" titulo={T.naoFecha} lista={problemas} /> : null}
      <View key={"quadros-" + item.id} style={[{ gap: 12 }, aoLado && { flexDirection: "row", alignItems: "stretch" }, animaRise(0)]}>
        <Quadro testID="carne-no-arquivo" tom="neutro" etiqueta={T.noArquivo} nome={arquivo.nome} linhas={arquivo.linhas} estica={aoLado} />
        <Quadro testID="carne-na-aura" tom="acao" etiqueta={T.naAura} nome={item.na_aura.cliente.nome || ""} linhas={linhasNaAura(item)} estica={aoLado}>
          {na && !escolhendo ? <Text testID="carne-cliente-na-loja" style={tx(13, C.ink3, "400", { lineHeight: 18 })}>{na.situacao === "novo" ? "Cliente novo na loja" : "Já é cliente da loja" + (jaE ? ": " + jaE : "")}</Text> : null}
        </Quadro>
      </View>
      {escolhendo ? (
        <Aviso testID="carne-de-quem" titulo={T.deQuem} texto={T.parecidos}>
          {na!.opcoes.map((o) => <LinhaDeEscolha key={o.id} titulo={o.nome} apoio={telefoneBonito(o.telefone) || "sem telefone"} onPress={() => escolher(o.id)} desligado={ocupado} testID={"escolher-" + o.id} />)}
          <LinhaDeEscolha titulo={T.outraPessoa} onPress={() => escolher(null)} desligado={ocupado} testID="escolher-novo" />
        </Aviso>
      ) : null}
      {item.avisos.length || (item.situacao === "erro" && item.motivo && !erro) ? (
        <View testID="carne-avisos" style={{ gap: 4, paddingHorizontal: 4 }}>
          {[...(item.situacao === "erro" && item.motivo && !erro ? [item.motivo] : []), ...item.avisos].map((a, i) => <Text key={i} style={tx(13, C.ink2, "400", { lineHeight: 19 })}>{a}</Text>)}
        </View>
      ) : null}
      {corrigindo ? <FolhaCarne key={"folha-" + item.id} item={item} onSalvar={corrigir} onFechar={() => setCorrigindo(false)} /> : null}
      {celular ? null : <View style={{ flex: 1 }} />}
    </TelaComVolta>
  );
}

function Fim({ companyId, mudanca, pulados, casca }: { companyId: string; mudanca: Mudanca; pulados: boolean; casca: any }) {
  const router = useRouter();
  const visiveis = useVisibleModules();
  // A contagem ainda é a de antes do último carnê.
  const relendo = useIsFetching({ queryKey: chaveDaMudanca(companyId) }) > 0;
  const c = mudanca.carnes;
  const outros = oQueFalta(mudanca).find((x) => x.tipo !== "carne");
  const dentro = c?.conferidos || 0;
  const fora = c?.pulados || 0;
  if (relendo) return <TelaComVolta {...casca}><Espera texto="Fechando a conferência" /></TelaComVolta>;
  return (
    <TelaComVolta {...casca}>
      <View testID="carnes-fim" style={[{ gap: 14, paddingTop: 16 }, animaRise(0)]}>
        <TituloCfg tamanho={34}>{fora && !pulados ? "Lista conferida" : "Carnês conferidos"}</TituloCfg>
        <Text style={tx(15.5, C.ink2, "400", { lineHeight: 22 })}>
          {[dentro ? quantos(dentro, "carnê está", "carnês estão") + " no Crediário." : "Nenhum carnê entrou.", fora ? quantos(fora, "ficou pulado", "ficaram pulados") + "." : ""].filter(Boolean).join(" ")}
        </Text>
        {outros
          ? <BotaoCheio d={SETA_VAI} onPress={() => router.replace(rotaDosCadastros(outros.tipo as any) as any)} testID="carnes-seguir">{outros.tipo === "produto" ? T.conferirProdutos : T.conferirClientes}</BotaoCheio>
          : <BotaoCheio d={SETA_VAI} onPress={() => router.replace((dentro && visiveis.has("crediario") ? "/crediario" : "/") as any)} testID="carnes-seguir">{dentro && visiveis.has("crediario") ? "Ver o Crediário" : T.irAoPainel}</BotaoCheio>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {fora && !pulados ? <PilulaComIcone onPress={() => router.replace((ROTA_MUDANCA_CARNES + "?ver=pulados") as any)} testID="carnes-ver-pulados">Conferir os pulados</PilulaComIcone> : null}
          <PilulaComIcone onPress={() => router.replace(ROTA_MUDANCA as any)} testID="carnes-voltar">Ver a importação</PilulaComIcone>
        </View>
      </View>
    </TelaComVolta>
  );
}
