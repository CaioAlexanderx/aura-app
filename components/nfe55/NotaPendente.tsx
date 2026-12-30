// ============================================================
// AURA. — Nota pendente por falta de NCM (22/12/2026)
//
// O NCM se resolve onde a nota parou, sem abrir o cadastro (mockup aprovado
// pelo Caio em 22/12). O mesmo bloco, em âmbar, na venda concluída, na faixa,
// no detalhe da venda, no fim da troca e na lista de Notas:
//   - um campo por produto; "Gerar" quando o nome é reconhecido, com no máximo
//     uma pergunta (o material). Nada vem preenchido nem escolhido;
//   - só passa código da tabela oficial, com a descrição à vista;
//   - um toque salva no produto e emite. O item digitado vale só para a nota;
//   - o vendido sem cadastro (30/12/2026) pede antes "O que foi vendido"; com o
//     nome, o NCM segue igual e a linha vira produto. A Aura não inventa nome.
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { encaminharLeitura } from "@/hooks/useGlobalBarcodeScanner";
import { ncmApi, type ProdutoQueFalta } from "@/services/ncmApi";
import { gerarNcm, type NcmGerado } from "@/utils/ncm";
import { NOME_MAX, nomeDigitado, reais } from "@/utils/vendaSemCadastro";
import {
  TEXTOS_NOTA_PENDENTE as T, avisoDoNcm, descricaoOficial, idDoCadastro, rotuloDoMaterial,
  type NcmAvulso, type ProdutoSemNcm,
} from "@/utils/notaSemNcm";

export type PreenchidoAgora = { avulsos: NcmAvulso[]; salvos: number };

type Props = {
  companyId: string;
  /** A nota pendente: de onde vem a lista completa, sempre a de agora. */
  nfceId?: string | null;
  saleId?: string | null;
  /** O que a tela já sabe, enquanto a lista não chega. */
  produtos?: ProdutoSemNcm[];
  /** Emite. Devolve o número quando a nota saiu e a tela não troca sozinha. */
  onEmitir: (p: PreenchidoAgora) => Promise<string | number | null | void> | void;
  /** Emitindo por fora deste bloco. */
  emitindo?: boolean;
  /** Dentro de outro bloco (faixa, linha da lista): sem o título e a moldura. */
  semMoldura?: boolean;
  /** Na NF-e a emissão é no fim do assistente: aqui só salva e segue. */
  soSalvar?: boolean;
};

type Oficial = { existe: boolean | null; descricao: string | null };
/** `nome` só existe depois que alguém mexe nele; antes vale o que veio da venda. */
type Linha = { v: string; aviso: string; origem: "sugestao" | "digitado"; aberto: boolean; nome?: string };
const VAZIA: Linha = { v: "", aviso: "", origem: "digitado", aberto: false };

/** A tabela oficial não muda no meio do dia: código que existe não se pergunta de novo. */
const jaVistos = new Map<string, Oficial>();
export function __esquecerTabela() { jaVistos.clear(); }

const semCadastro = (p: ProdutoQueFalta) => p.sem_cadastro === true;
const chaveDe = (p: ProdutoQueFalta) => (semCadastro(p) && p.item_id ? "item:" + p.item_id : p.product_id || "nome:" + p.nome);
const nomeDe = (p: ProdutoQueFalta, l: Linha) => (semCadastro(p) && l.nome !== undefined ? l.nome : p.nome || "");

export function NotaPendente(props: Props) {
  const { companyId, nfceId, saleId, produtos: iniciais, onEmitir, emitindo, semMoldura, soSalvar } = props;
  const { consulta, carregando } = useEstoqueConsulta();
  const modulos = useVisibleModules();
  const semEstoque = !carregando && (consulta || !modulos.has("estoque"));

  const [produtos, setProdutos] = useState<ProdutoQueFalta[]>(iniciais || []);
  const [carga, setCarga] = useState<"buscando" | "pronta" | "falhou">(nfceId ? "buscando" : "pronta");
  const [linhas, setLinhas] = useState<Record<string, Linha>>({});
  const [oficiais, setOficiais] = useState<Record<string, Oficial | undefined>>({});
  const [foraDaEspera, setForaDaEspera] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [saiu, setSaiu] = useState<{ numero: string | number; salvos: number } | null>(null);
  const salvosAteAqui = useRef(0);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const buscar = useCallback(async () => {
    if (!nfceId) return;
    setCarga("buscando");
    try {
      const r = await ncmApi.oQueFalta(companyId, nfceId);
      if (!vivo.current) return;
      // Saiu da espera por outro caminho: quem mostra a nota é a tela.
      if (r.nota && r.nota.status !== "pendente") { setForaDaEspera(true); return; }
      setProdutos(r.produtos);
      setCarga("pronta");
    } catch (e: any) {
      if (!vivo.current) return;
      // 404: a nota pendente saiu da lista (venda cancelada, por exemplo).
      if (e?.status === 404) setForaDaEspera(true);
      else setCarga("falhou");
    }
  }, [companyId, nfceId]);
  useEffect(() => { void buscar(); }, [buscar]);

  const conferir = useCallback(async (ncm: string) => {
    const visto = jaVistos.get(ncm);
    if (visto) { setOficiais((o) => ({ ...o, [ncm]: visto })); return; }
    setOficiais((o) => ({ ...o, [ncm]: undefined }));
    let r: Oficial = { existe: null, descricao: null };
    try {
      const d = await ncmApi.consultar(ncm);
      r = { existe: d.existe, descricao: d.descricao };
      if (r.existe) jaVistos.set(ncm, r);
    } catch {}
    if (vivo.current) setOficiais((o) => ({ ...o, [ncm]: r }));
  }, []);

  const mudar = (chave: string, parte: Partial<Linha>) => {
    setErro(null);
    setLinhas((l) => ({ ...l, [chave]: { ...(l[chave] || VAZIA), ...parte } }));
    if (parte.v && parte.v.length === 8) void conferir(parte.v);
  };

  const linhaDe = (p: ProdutoQueFalta) => linhas[chaveDe(p)] || VAZIA;
  const pronto = (p: ProdutoQueFalta) => {
    const v = linhaDe(p).v;
    return v.length === 8 && oficiais[v]?.existe === true && (!semCadastro(p) || !!nomeDigitado(nomeDe(p, linhaDe(p))));
  };
  const faltam = produtos.filter((p) => !pronto(p)).length;
  const vendidos = produtos.filter(semCadastro);
  /** Vendido só pelo valor: como veio da venda, para a frase não mudar a cada letra. */
  const semNome = vendidos.some((p) => !nomeDigitado(p.nome));
  /** O que esta gravação deixa no Estoque: o produto de sempre e o vendido sem cadastro. */
  const paraSalvar = produtos.filter((p) => semCadastro(p) || idDoCadastro(p.product_id));
  const ocupado = enviando || !!emitindo;

  async function emitir() {
    if (ocupado || faltam || carga !== "pronta") return;
    setEnviando(true); setErro(null);
    try {
      if (paraSalvar.length) {
        await ncmApi.salvar(companyId, {
          sale_id: saleId || null, nfce_id: nfceId || null,
          itens: paraSalvar.map((p) => {
            const l = linhaDe(p);
            return semCadastro(p)
              ? { item_id: String(p.item_id || ""), nome: nomeDigitado(nomeDe(p, l)) || "", ncm: l.v, origem: l.origem }
              : { product_id: idDoCadastro(p.product_id)!, ncm: l.v, origem: l.origem };
          }),
        });
        salvosAteAqui.current += paraSalvar.length;
      }
    } catch (e: any) {
      // Nada foi gravado: o que a pessoa preencheu continua na tela.
      if (vivo.current) { setErro(e?.data?.code ? e.data.error : T.semTabela); setEnviando(false); }
      return;
    }
    const avulsos = produtos.filter((p) => !semCadastro(p) && !idDoCadastro(p.product_id)).map((p) => ({ nome: p.nome || "", ncm: linhaDe(p).v }));
    let numero: string | number | null | void = null;
    try { numero = await onEmitir({ avulsos, salvos: salvosAteAqui.current }); } catch {}
    if (!vivo.current) return;
    setEnviando(false);
    if (numero) setSaiu({ numero, salvos: salvosAteAqui.current });
    // Recusada por outro motivo: o NCM já está no produto e sai da lista.
    else if (nfceId) void buscar();
  }

  /** Com nome: o que vai ficar no Estoque. */
  function guardadoComo(p: ProdutoQueFalta): string | null {
    const preco = Number(p.preco) || 0;
    return semCadastro(p) && preco > 0 && nomeDigitado(nomeDe(p, linhaDe(p))) ? T.ficaGuardado(reais(preco)) : null;
  }

  if (saiu) {
    return (
      <View style={[c.box, c.boxOk]} testID="nota-pendente-saiu" accessibilityLiveRegion="polite">
        <View style={c.titulo}>
          <Icon name="check" size={14} color={Colors.green} />
          <Text style={c.t}>{T.emitida(saiu.numero)}</Text>
        </View>
        {saiu.salvos ? <Text style={c.s}>{T.salvo(saiu.salvos)}</Text> : null}
      </View>
    );
  }

  if (foraDaEspera) return null;

  const conteudo = (
    <>
      {produtos.length ? <Text style={c.s}>{semNome ? (produtos.length > 1 ? T.faltaNomeDestes : T.faltaNomeUm) : produtos.length > 1 ? T.faltaDestes : T.faltaUm}</Text> : null}
      {carga === "falhou" ? (
        <View style={c.acoes}>
          <Text style={[c.erro, c.cresce]}>{T.semTabela}</Text>
          <Pressable style={c.btn} onPress={() => void buscar()} accessibilityRole="button" testID="ncm-buscar-de-novo">
            <Text style={c.btnT}>{T.deNovo}</Text>
          </Pressable>
        </View>
      ) : null}
      {carga === "buscando" && !produtos.length ? <ActivityIndicator size="small" color={Colors.violet3} /> : null}
      {carga === "falhou" ? null : produtos.map((p) => (
        <LinhaDoProduto
          key={chaveDe(p)}
          produto={p}
          linha={linhaDe(p)}
          oficiais={oficiais}
          gerado={carga === "pronta" ? gerarNcm(nomeDe(p, linhaDe(p)), { category: p.categoria, material: p.material }) : null}
          travado={ocupado}
          guardado={vendidos.length > 1 ? guardadoComo(p) : null}
          mudar={(parte) => mudar(chaveDe(p), parte)}
          conferir={conferir}
        />
      ))}
      {erro ? <Text style={c.erro} testID="ncm-erro">{erro}</Text> : null}
      {carga !== "falhou" && vendidos.length === 1 && guardadoComo(vendidos[0])
        ? <Text style={[c.s, c.fraco]} testID="nota-fica-guardado">{guardadoComo(vendidos[0])}</Text> : null}
      {carga === "falhou" ? null : (
        <Pressable
          style={[c.btn, c.btnPri, (ocupado || faltam > 0 || carga !== "pronta") && c.apagado]}
          onPress={() => void emitir()}
          disabled={ocupado || faltam > 0 || carga !== "pronta"}
          accessibilityRole="button"
          accessibilityState={{ disabled: ocupado || faltam > 0, busy: ocupado }}
          testID="nota-pendente-emitir"
        >
          <Text style={c.btnPriT}>{soSalvar ? T.salvarEContinuar : ocupado ? T.emitindo : paraSalvar.length ? T.salvarEEmitir : T.emitir}</Text>
        </Pressable>
      )}
      {carga === "pronta" && produtos.length > 1 && faltam ? <Text style={[c.s, c.fraco]}>{T.faltamProdutos(faltam)}</Text> : null}
      {!faltam && semEstoque && paraSalvar.length ? <Text style={[c.s, c.fraco]} testID="ncm-fica-registrado">{T.ficaRegistrado}</Text> : null}
    </>
  );

  if (semMoldura) return <View style={c.solto} testID="nota-pendente">{conteudo}</View>;
  return (
    <View style={c.box} testID="nota-pendente">
      <View style={c.titulo}>
        <Icon name="alert" size={14} color={Colors.amber} />
        <Text style={c.t}>{T.titulo}</Text>
      </View>
      {conteudo}
    </View>
  );
}

/** A posição situa e pode ser cortada; o item é o que diferencia um código do outro, nunca. */
function Descricao({ d }: { d: { posicao: string; folha: string } }) {
  return (
    <>
      {d.posicao ? <Text style={[c.desc, c.fraco]} numberOfLines={2}>{d.posicao}</Text> : null}
      <Text style={[c.desc, c.forte]}>{d.folha}</Text>
    </>
  );
}

function CampoDoNome({ nome, travado, mudar }: { nome: string; travado: boolean; mudar: (nome: string) => void }) {
  const ligarLeitor = useLeitorNoCampo({ escrever: mudar, onLeitura: encaminharLeitura });
  return (
    <View style={c.info}>
      <Text style={[c.s, c.forte]}>{T.oQueFoiVendido}</Text>
      <TextInput
        ref={ligarLeitor}
        style={[c.input, c.inputNome, !nome && c.inputVazio]}
        value={nome}
        onChangeText={mudar}
        editable={!travado}
        maxLength={NOME_MAX}
        placeholder={T.exemploDoNome}
        placeholderTextColor={Colors.ink3}
        accessibilityLabel={T.oQueFoiVendido}
        testID="nota-o-que-foi-vendido"
      />
      {nomeDigitado(nome) ? null : <Text style={[c.s, c.fraco]} testID="nota-precisa-do-nome">{T.precisaDoNome}</Text>}
    </View>
  );
}

function LinhaDoProduto({ produto, linha, oficiais, gerado, travado, guardado, mudar, conferir }: {
  produto: ProdutoQueFalta;
  linha: Linha;
  oficiais: Record<string, Oficial | undefined>;
  gerado: NcmGerado | null;
  travado: boolean;
  /** Vários vendidos sem cadastro: cada um diz com que preço fica no Estoque. */
  guardado: string | null;
  mudar: (parte: Partial<Linha>) => void;
  conferir: (ncm: string) => Promise<void>;
}) {
  const { v, aviso, aberto } = linha;
  const vendido = semCadastro(produto);
  const nome = nomeDe(produto, linha);
  // Mudou o nome: a sugestão era do nome de antes e sai. O NCM digitado fica.
  const mudarNome = (novo: string) => {
    if (novo === nome) return;
    mudar({ nome: novo, aberto: false, ...(linha.origem === "sugestao" ? { v: "", aviso: "", origem: "digitado" as const } : {}) });
  };
  const digitar = (txt: string) => {
    const novo = txt.replace(/\D/g, "").slice(0, 8);
    // Nada mudou (bipe num campo cheio, por exemplo): a sugestão e o aviso ficam.
    if (novo !== v) mudar({ v: novo, aviso: "", origem: "digitado" });
  };
  // O bipe com o cursor aqui não escreve no campo: segue para a próxima venda.
  const ligarLeitor = useLeitorNoCampo({ escrever: digitar, onLeitura: encaminharLeitura });
  const usar = (ncm: string, texto: string) => mudar({ v: ncm, aviso: texto, origem: "sugestao", aberto: false });

  function gerar() {
    if (!gerado) return;
    if (gerado.tipo === "direto") { usar(gerado.ncm, avisoDoNcm(gerado.tecidoSuposto, null)); return; }
    mudar({ aberto: true });
    Array.from(new Set(gerado.opcoes.map((o) => o.ncm))).forEach((n) => { void conferir(n); });
  }

  const oficial = v.length === 8 ? oficiais[v] : undefined;
  const invalido = v.length === 8 && oficial?.existe === false;
  const desc = oficial?.existe ? descricaoOficial(oficial.descricao) : null;

  return (
    <View style={c.produto} testID="nota-pendente-produto">
      <View style={c.nome}>
        {vendido ? <CampoDoNome nome={nome} travado={travado} mudar={mudarNome} /> : <Text style={[c.s, c.forte]}>{produto.nome}</Text>}
        {vendido || idDoCadastro(produto.product_id) ? null : <Text style={[c.s, c.fraco]}>{T.soNestaNota}</Text>}
      </View>
      {vendido && !nomeDigitado(nome) ? null : (
      <View style={c.campo}>
        {vendido ? <Text style={[c.s, c.forte]}>NCM</Text> : null}
        <View style={c.linha}>
          <TextInput
            ref={ligarLeitor}
            style={[c.input, !v && c.inputVazio, invalido && c.inputRuim]}
            value={v}
            onChangeText={digitar}
            editable={!travado}
            placeholder={T.placeholder}
            placeholderTextColor={Colors.ink3}
            keyboardType="number-pad"
            inputMode="numeric"
            accessibilityLabel={`NCM de ${nome}`}
            aria-invalid={invalido}
            testID="ncm-campo"
          />
          {gerado ? (
            <Pressable style={c.btn} onPress={gerar} disabled={travado} accessibilityRole="button" accessibilityLabel={`${T.gerar} o NCM de ${nome}`} testID="ncm-gerar">
              <Text style={c.btnT}>{T.gerar}</Text>
            </Pressable>
          ) : null}
        </View>
        {aberto && gerado?.tipo === "pergunta" ? (
          <View style={c.opcoes} testID="ncm-opcoes">
            <Text style={c.s}>{gerado.sobre === "fibra" ? T.deQueTecido : T.deQueMaterial}</Text>
            {gerado.opcoes.map((o) => {
              const of = oficiais[o.ncm];
              if (of?.existe === false) return null;
              const d = of?.existe ? descricaoOficial(of.descricao) : null;
              return (
                <Pressable key={o.material} style={c.opcao} accessibilityRole="button" testID={"ncm-opcao-" + o.material}
                  onPress={() => usar(o.ncm, avisoDoNcm(gerado.tecidoSuposto, null))}>
                  <Text style={[c.s, c.forte]}>{rotuloDoMaterial(o.material, gerado)} · {o.ncm}</Text>
                  {d ? <Descricao d={d} /> : null}
                </Pressable>
              );
            })}
            {gerado.naoSei ? (
              <Pressable style={c.naoSei} accessibilityRole="button" testID="ncm-nao-sei"
                onPress={() => usar(gerado.naoSei!.ncm, avisoDoNcm(gerado.tecidoSuposto, gerado.naoSei!.material))}>
                <Text style={c.btnT}>{T.naoSei}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View accessibilityLiveRegion="polite" style={c.info}>
          {v.length === 8 ? (
            !oficial ? <ActivityIndicator size="small" color={Colors.violet3} style={{ alignSelf: "flex-start" }} />
            : desc ? (
              <>
                <View style={c.oficial} testID="ncm-oficial">
                  <Text style={[c.desc, c.forte]}>{T.naTabela}</Text>
                  <Descricao d={desc} />
                </View>
                {aviso ? <View style={[c.oficial, c.aviso]} testID="ncm-aviso"><Text style={c.desc}>{aviso}</Text></View> : null}
              </>
            ) : oficial.existe === false ? <Text style={c.erro}>{T.inexistente}</Text>
            : (
              <View style={c.linha}>
                <Text style={[c.erro, c.cresce]}>{T.semTabela}</Text>
                <Pressable style={c.btn} onPress={() => { void conferir(v); }} accessibilityRole="button" testID="ncm-conferir-de-novo">
                  <Text style={c.btnT}>{T.deNovo}</Text>
                </Pressable>
              </View>
            )
          ) : v ? <Text style={c.erro}>{T.faltamNumeros(8 - v.length)}</Text>
          : !gerado ? <Text style={[c.s, c.fraco]}>{T.ondeAchar}</Text> : null}
        </View>
        {guardado ? <Text style={[c.s, c.fraco]} testID="nota-fica-guardado">{guardado}</Text> : null}
      </View>
      )}
    </View>
  );
}

const c = StyleSheet.create({
  box: { width: "100%", padding: 14, borderRadius: 12, backgroundColor: Colors.amberD, borderWidth: 1, borderColor: Colors.amber + "44", gap: 10 },
  boxOk: { backgroundColor: Colors.greenD, borderColor: Colors.green + "55" },
  solto: { width: "100%", gap: 10 },
  titulo: { flexDirection: "row", alignItems: "center", gap: 8 },
  t: { fontSize: 13.5, fontWeight: "700", color: Colors.ink },
  s: { fontSize: 12.5, color: Colors.ink, lineHeight: 18 },
  fraco: { color: Colors.ink2 },
  forte: { fontWeight: "700" },
  cresce: { flex: 1, minWidth: 0 },
  produto: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  nome: { flexGrow: 1, flexShrink: 1, flexBasis: 170, minWidth: 0 },
  campo: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 6 },
  linha: { flexDirection: "row", alignItems: "center", gap: 8 },
  acoes: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, color: Colors.ink, fontSize: 16, fontWeight: "700", letterSpacing: 1, paddingHorizontal: 12 },
  // 16 px também vazio: abaixo disso o iPhone dá zoom ao tocar.
  inputVazio: { fontWeight: "500", letterSpacing: 0 },
  inputNome: { flex: undefined, width: "100%", fontWeight: "600", letterSpacing: 0 },
  inputRuim: { borderColor: Colors.red },
  opcoes: { gap: 6 },
  opcao: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, paddingHorizontal: 12, paddingVertical: 8, justifyContent: "center" },
  naoSei: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingRight: 12 },
  info: { gap: 6 },
  desc: { fontSize: 12, color: Colors.ink, lineHeight: 17 },
  oficial: { borderLeftWidth: 3, borderLeftColor: Colors.green, paddingLeft: 9, paddingVertical: 2 },
  aviso: { borderLeftColor: Colors.amber },
  erro: { fontSize: 12, fontWeight: "600", color: Colors.red, lineHeight: 17 },
  btn: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  btnPri: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  apagado: { opacity: 0.45 },
  btnT: { fontSize: 13, fontWeight: "700", color: Colors.violet3 },
  btnPriT: { fontSize: 13, fontWeight: "700", color: "#fff" },
});
