// ============================================================
// AURA. — Estoque › Repor estoque (28/12/2026)
//
// Mockup aprovado em 28/12: lista (No mínimo · Zerado), "Pedido pronto" e
// "Avisos de estoque". Painel dentro do Estoque, sem rota nem módulo próprio;
// quem abre é o Estoque, dentro de WebPortal. No celular ocupa a tela toda; o
// rodapé é uma faixa do próprio painel (nada com posição absoluta, que some
// atrás da barra de baixo).
//
// A Aura nunca envia: abre a conversa (ou copia, ou abre o e-mail) e pergunta
// "Você enviou o pedido?". Só o "Sim, enviei" grava.
//
// Mudar uma quantidade joga fora o texto editado: o texto volta ao gerado e a
// pergunta em aberto some, porque ela era do pedido antigo.
//
// Todas as lojas: um cartão por fornecedor E por loja; tudo grava na rota da
// loja do cartão.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { reporApi, type CanalDoPedido, type CorpoDoPedido, type ItemDoRepor, type LojaDoItem } from "@/services/reporApi";
import { suppliersApi, type Supplier } from "@/services/suppliersApi";
import { REPOR_KEY, useRepor } from "@/hooks/useRepor";
import { useAvisosNoAparelho } from "@/hooks/useAvisosNoAparelho";
import { FornecedorFormSheet } from "@/components/fornecedores/FornecedorFormSheet";
import { copyToClipboard } from "@/utils/clipboard";
import { openWhatsApp } from "@/utils/whatsapp";
import { maskPhone } from "@/utils/masks";
import { digitosDoTelefone } from "@/utils/telefone";
import { novaChaveDaVenda } from "@/utils/chaveDaVenda";
import { C, MARCA, SERIFA, WEB, t, useEstiloDosModelos } from "../chegou/modelos/visualModelos";
import { Elo, Recado, Traco } from "../chegou/modelos/pecas";
import { TR } from "./textosRepor";
import {
  cabeNoWhatsApp, cartoesDaLista, chaveDaQuantidade, enderecoDoEmail, foneValido, itensDoPedido, resumoDoRodape, textoDoPedido,
  type Cartao, type Quantidades,
} from "./reporRegras";
import { Apoio, BotaoCheio, BotaoLinha, Chip } from "./pecasRepor";
import { CartaoDoRepor } from "./CartaoDoRepor";
import { ZeradosDoRepor } from "./ZeradosDoRepor";
import { AvisosDoRepor } from "./AvisosDoRepor";

type Tela = "repor" | "texto" | "config" | "fornecedor";
type Tentativa = { canal: CanalDoPedido; corpo: CorpoDoPedido };

type Props = {
  /** A loja aberta; em "Todas as lojas", uma delas (só para ler o grupo). */
  companyId: string;
  /** null = todas as lojas. */
  loja: LojaDoItem | null;
  /** As lojas da pessoa, para escolher de qual são os avisos. */
  lojas: LojaDoItem[];
  /** Veio de um aviso: os produtos dele vêm primeiro. */
  aviso?: string | null;
  abaInicial?: "minimo" | "zerado";
  onFechar: () => void;
  /** Fornecedor ou mínimo mudou no cadastro do produto. */
  onProdutosMudaram?: () => void;
};

function useLargura(): number {
  const medir = () => (WEB && typeof window !== "undefined" ? window.innerWidth : Dimensions.get("window").width);
  const [w, setW] = useState(medir);
  useEffect(() => {
    if (!WEB || typeof window === "undefined") return;
    const h = () => setW(window.innerWidth);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return w;
}

function abrirEmail(endereco: string) {
  // Clique num link comum: window.open deixaria uma aba em branco aberta.
  if (WEB && typeof document !== "undefined") {
    const a = document.createElement("a");
    a.href = endereco;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }
  Linking.openURL(endereco).catch(() => {});
}

const doServidor = (e: any): string | null => (e && e.status >= 400 && e.status < 500 && e.data && typeof e.data.error === "string" ? e.data.error : null);

export function ReporEstoqueModal({ companyId, loja, lojas, aviso, abaInicial = "minimo", onFechar, onProdutosMudaram }: Props) {
  useEstiloDosModelos();
  const qc = useQueryClient();
  const estreito = useLargura() < 640;
  const grupo = !loja;
  const { lista, carregando, buscarDeNovo } = useRepor(companyId, { grupo, aviso });
  const aparelho = useAvisosNoAparelho(loja ? loja.company_id : lojas[0] && lojas[0].company_id);

  const [tela, setTela] = useState<Tela>("repor");
  const [aba, setAba] = useState<"minimo" | "zerado">(abaInicial);
  const [quantidades, setQuantidades] = useState<Quantidades>({});
  /** Texto editado à mão, preso ao texto gerado de que partiu. */
  const [textos, setTextos] = useState<Record<string, { de: string; texto: string }>>({});
  const [perguntas, setPerguntas] = useState<Record<string, Tentativa>>({});
  const [ocupados, setOcupados] = useState<Record<string, boolean>>({});
  const [erros, setErros] = useState<Record<string, string>>({});
  const [alvo, setAlvo] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [novoFornecedor, setNovoFornecedor] = useState<{ cartao: Cartao; ids: string[] } | null>(null);
  const [selecionar, setSelecionar] = useState(false);
  const campoRef = useRef<any>(null);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const lojaId = loja ? loja.company_id : null, lojaNome = loja ? loja.nome : null;
  const cartoes = useMemo(
    () => (lista ? cartoesDaLista(lista, lojaId ? { company_id: lojaId, nome: lojaNome || "" } : null) : []),
    [lista, lojaId, lojaNome],
  );
  const podeEditar = !!lista && lista.pode_editar;
  const cartaoAlvo = alvo ? cartoes.find((c) => c.id === alvo) || null : null;

  const recarregar = useCallback(() => qc.invalidateQueries({ queryKey: [REPOR_KEY] }), [qc]);
  const semChave = <T,>(o: Record<string, T>, k: string) => { const n = { ...o }; delete n[k]; return n; };
  const comErro = (id: string, texto: string | null) => setErros((e) => (texto ? { ...e, [id]: texto } : semChave(e, id)));
  const ocupar = (id: string, sim: boolean) => { if (vivo.current) setOcupados((o) => (sim ? { ...o, [id]: true } : semChave(o, id))); };

  // ── O texto ──
  const gerado = (c: Cartao) => textoDoPedido(c.loja.nome, itensDoPedido(c, quantidades), !!lista && lista.matcon);
  const textoDe = (c: Cartao) => {
    const g = gerado(c), e = textos[c.id];
    return e && e.de === g ? e.texto : g;
  };

  const mudarQuantidade = useCallback((c: Cartao, i: ItemDoRepor, n: number) => {
    setQuantidades((q) => ({ ...q, [chaveDaQuantidade(c.id, i.chave)]: n }));
    setTextos((x) => { const y = { ...x }; delete y[c.id]; return y; });
    setPerguntas((x) => { const y = { ...x }; delete y[c.id]; return y; });
    setNota("");
  }, []);

  function ver(c: Cartao) {
    if (!itensDoPedido(c, quantidades).length) { setNota(TR.semQuantidade); return; }
    setAlvo(c.id); setNota(""); setTela("texto");
  }

  /** Abriu a conversa, copiou ou abriu o e-mail: volta e pergunta. */
  function perguntar(c: Cartao, canal: CanalDoPedido, texto: string) {
    const itens = itensDoPedido(c, quantidades).map((x) => ({ product_id: x.item.product_id, variant_id: x.item.variant_id, quantidade: x.quantidade }));
    if (podeEditar && c.fornecedor && c.fornecedor.id) {
      setPerguntas((p) => ({ ...p, [c.id]: { canal, corpo: { chave: novaChaveDaVenda(), supplier_id: c.fornecedor!.id!, canal, itens } } }));
    }
    comErro(c.id, null);
    setAlvo(c.id);
    setNota(texto);
  }

  async function copiar(c: Cartao) {
    if (!itensDoPedido(c, quantidades).length) { setNota(TR.semQuantidade); return; }
    const deu = await copyToClipboard(textoDe(c));
    if (!vivo.current) return;
    if (deu) { perguntar(c, "copiar", TR.notaCopiado); setTela("repor"); return; }
    // O navegador não deixou: o texto fica à vista e selecionado.
    perguntar(c, "copiar", TR.naoCopiou);
    setTela("texto"); setSelecionar(true);
  }
  useEffect(() => {
    if (!selecionar || tela !== "texto") return;
    setSelecionar(false);
    const el = campoRef.current;
    if (el && el.focus) el.focus();
    if (el && el.select) el.select();
  }, [selecionar, tela]);

  // Direto do toque, sem esperar nada: senão o navegador bloqueia a aba.
  function whatsapp(c: Cartao) {
    const texto = textoDe(c), cabe = cabeNoWhatsApp(texto);
    if (!openWhatsApp(c.fornecedor && c.fornecedor.whatsapp, cabe ? texto : undefined)) { copiar(c); return; }
    if (!cabe) copyToClipboard(texto);
    perguntar(c, "whatsapp", cabe ? TR.notaConversa : TR.textoGrande);
    setTela("repor");
  }
  function email(c: Cartao) {
    const texto = textoDe(c), endereco = enderecoDoEmail(c.fornecedor && c.fornecedor.email, TR.assuntoDoEmail(c.loja.nome), texto);
    const cabe = endereco.indexOf("&body=") > 0;
    if (!cabe) copyToClipboard(texto);
    abrirEmail(endereco);
    perguntar(c, "email", cabe ? TR.notaEmail : TR.emailGrande);
    setTela("repor");
  }

  // De volta à lista, a pergunta (ou o cartão do pedido) fica à vista. O cartão
  // pode ser bem mais alto que a tela, então a pergunta manda.
  const perguntandoAlvo = !!alvo && !!perguntas[alvo];
  const telaAntes = useRef<Tela>(tela);
  useEffect(() => {
    const voltou = telaAntes.current !== tela;
    telaAntes.current = tela;
    // Respondeu a pergunta sem sair da lista: a tela fica onde está.
    if (!voltou && !perguntandoAlvo) return;
    if (tela !== "repor" || !alvo || !WEB || typeof document === "undefined") return;
    // Nos primeiros quadros a lista recém-montada ainda não tem altura para
    // rolar e o navegador ignora o pedido: tenta de novo até ficar à vista.
    let quadro = 0, tentativas = 0;
    const levar = () => {
      const el: any = document.getElementById("repor-pergunta-" + alvo) || document.getElementById("repor-cartao-" + alvo);
      if (el && el.scrollIntoView) {
        el.scrollIntoView({ block: "center" });
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) return;
      }
      if (++tentativas < 20) quadro = requestAnimationFrame(levar);
    };
    quadro = requestAnimationFrame(levar);
    return () => cancelAnimationFrame(quadro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tela, perguntandoAlvo]);

  // ── O que grava ──
  async function responder(c: Cartao, enviou: boolean) {
    const p = perguntas[c.id];
    if (!enviou || !p) { setPerguntas((x) => semChave(x, c.id)); setNota(""); comErro(c.id, null); return; }
    ocupar(c.id, true); comErro(c.id, null);
    try {
      const r = await reporApi.enviarPedido(c.loja.company_id, p.corpo);
      await recarregar();
      if (!vivo.current) return;
      setPerguntas((x) => semChave(x, c.id));
      setTextos((x) => semChave(x, c.id));
      const foi = new Set(p.corpo.itens.map((i) => i.product_id + "|" + (i.variant_id || "")));
      setQuantidades((q) => {
        const n = { ...q };
        c.itens.forEach((i) => { if (foi.has(i.product_id + "|" + (i.variant_id || ""))) delete n[chaveDaQuantidade(c.id, i.chave)]; });
        return n;
      });
      setNota(r && r.ja_pedidos && r.ja_pedidos.length ? TR.parteJaPedida : "");
    } catch (e: any) {
      if (e && e.data && e.data.code === "JA_PEDIDO") {
        await recarregar();
        if (!vivo.current) return;
        setPerguntas((x) => semChave(x, c.id));
        setNota(TR.jaEstavaPedido);
      } else if (vivo.current) comErro(c.id, doServidor(e) || TR.naoGravou);
    } finally { ocupar(c.id, false); }
  }

  async function desfazer(c: Cartao) {
    if (!c.pedido) return;
    ocupar(c.id, true); comErro(c.id, null);
    try {
      await reporApi.desfazerPedido(c.loja.company_id, c.pedido.id);
      setNota("");
      await recarregar();
    } catch (e: any) {
      if (vivo.current) comErro(c.id, doServidor(e) || TR.naoDesfez);
      if (e && (e.status === 409 || e.status === 404)) recarregar();
    } finally { ocupar(c.id, false); }
  }

  async function guardarFone(c: Cartao, fone: string) {
    if (!c.fornecedor || !c.fornecedor.id || !fone) return;
    if (!foneValido(fone)) { comErro(c.id, TR.foneInvalido); return; }
    ocupar(c.id, true); comErro(c.id, null);
    try {
      await suppliersApi.update(c.loja.company_id, c.fornecedor.id, { phone: digitosDoTelefone(fone) });
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      await recarregar();
    } catch (e: any) { if (vivo.current) comErro(c.id, doServidor(e) || TR.foneNaoSalvou); }
    finally { ocupar(c.id, false); }
  }

  async function guardarFornecedor(c: Cartao, ids: string[], supplierId: string) {
    ocupar(c.id, true); comErro(c.id, null);
    try {
      for (let i = 0; i < ids.length; i += 200) await reporApi.definirFornecedor(c.loja.company_id, ids.slice(i, i + 200), supplierId);
      await recarregar();
      onProdutosMudaram?.();
      if (vivo.current) setNota(TR.fornecedorGuardado);
    } catch (e: any) { if (vivo.current) comErro(c.id, doServidor(e) || TR.fornecedorNaoSalvou); }
    finally { ocupar(c.id, false); }
  }
  function fornecedorCriado(s: { id: string }) {
    const alvoNovo = novoFornecedor;
    setNovoFornecedor(null);
    setTela("repor");
    qc.invalidateQueries({ queryKey: ["suppliers"] });
    if (alvoNovo && s && s.id) guardarFornecedor(alvoNovo.cartao, alvoNovo.ids, s.id);
  }

  // O alvo do texto pode sumir (chegou a mercadoria, outra pessoa pediu).
  useEffect(() => { if (tela === "texto" && lista && !cartaoAlvo) setTela("repor"); }, [tela, lista, cartaoAlvo]);

  // Esc: volta uma tela; na lista, fecha.
  const escRef = useRef<() => void>(() => {});
  escRef.current = () => { if (tela === "repor") onFechar(); else { setTela("repor"); setNota(""); } };
  useEffect(() => {
    if (!WEB || typeof window === "undefined") return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) escRef.current(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  // ── Dizeres da casca ──
  const totais = lista && lista.totais;
  const nomeDaCasca = loja ? loja.nome : TR.todasAsLojas;
  const foneAlvo = cartaoAlvo && cartaoAlvo.fornecedor && foneValido(cartaoAlvo.fornecedor.whatsapp) ? maskPhone(cartaoAlvo.fornecedor.whatsapp!) : "";
  const titulo = tela === "texto" ? TR.pedidoPronto : tela === "config" ? TR.avisosTitulo : TR.titulo;
  const sub = tela === "texto" ? (cartaoAlvo && cartaoAlvo.fornecedor ? TR.para(cartaoAlvo.fornecedor.nome) : "")
    : tela === "config" ? TR.avisosSub
      : totais ? TR.subtitulo(nomeDaCasca, totais.no_minimo, totais.zerado) : nomeDaCasca;
  const rodape = tela === "fornecedor" ? "" : nota || (tela === "texto" ? (foneAlvo ? TR.peComFone(foneAlvo) : TR.peSemFone)
    : tela === "config" ? (aparelho.estado === "ativo" ? TR.avisosLigados : TR.avisosSemLigar)
      : totais && cartoes.length ? resumoDoRodape(totais.a_pedir, cartoes) : "");

  return (
    <View {...MARCA} testID="repor-estoque" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", padding: estreito ? 0 : 24, backgroundColor: estreito ? C.bg2 : C.overlay } as any}>
      {estreito ? null : <Pressable onPress={onFechar} accessible={false} {...({ tabIndex: -1, "aria-hidden": true } as any)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as any} />}
      <View
        {...({ role: "dialog", "aria-modal": true } as any)} accessibilityLabel={titulo}
        style={[
          { width: "100%", overflow: "hidden" },
          estreito ? { flex: 1, backgroundColor: C.bg2 } : { maxWidth: 820, maxHeight: "100%", borderRadius: 22, borderWidth: 1, borderColor: C.line2 },
          WEB ? { backgroundColor: estreito ? C.bg2 : C.vidro, backgroundImage: C.brilho, boxShadow: estreito ? "none" : C.sombra, backdropFilter: "blur(18px)" } : { backgroundColor: C.bg3 },
        ] as any}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 18, paddingBottom: 12, paddingHorizontal: 20 }}>
          {tela !== "repor" ? (
            <Pressable onPress={() => { setTela("repor"); setNota(""); }} accessibilityRole="button" accessibilityLabel={TR.voltar} testID="repor-voltar" style={{ width: 44, height: 44, marginLeft: -10, borderRadius: 11, alignItems: "center", justifyContent: "center" }}>
              <Traco nome="chevron_left" tam={18} cor={C.violet3} grosso={2.2} />
            </Pressable>
          ) : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" style={[t(27, C.ink, "400", { lineHeight: 31, letterSpacing: -0.27 }), SERIFA]}>{titulo}<Text style={{ color: C.violet3 }}>.</Text></Text>
            <Text testID="repor-subtitulo" style={t(12, C.ink3)}>{sub}</Text>
          </View>
          <Pressable onPress={onFechar} accessibilityRole="button" accessibilityLabel={TR.fechar} testID="repor-fechar" style={{ width: 44, height: 44, marginRight: -10, borderRadius: 11, alignItems: "center", justifyContent: "center" }}>
            <Traco nome="x" tam={18} cor={C.ink2} grosso={2.2} />
          </Pressable>
        </View>

        <ScrollView key={tela} style={{ flexGrow: estreito ? 1 : 0, flexShrink: 1 } as any} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 14, paddingHorizontal: estreito ? 16 : 20, paddingBottom: 18, gap: 12 }}>
          {tela === "config" ? <AvisosDoRepor lojas={loja ? [loja] : lojas} aparelho={aparelho} /> : null}

          {/* "Outro fornecedor": o cadastro de sempre, e volta para este pedido. */}
          {tela === "fornecedor" && novoFornecedor ? (
            <FornecedorFormSheet
              visible companyId={novoFornecedor.cartao.loja.company_id} supplier={null}
              onClose={() => setTela("repor")} onSalvo={(s: Supplier) => fornecedorCriado(s)} onAbrirExistente={() => {}}
              noPasso={{
                rotuloSalvar: TR.novoSalvar, rotuloVoltar: TR.voltar, rotuloUsar: TR.novoUsar, rodape: TR.novoRodape, rodapeExistente: TR.novoExistente,
                onVoltar: () => setTela("repor"), onUsarExistente: fornecedorCriado,
              }}
            />
          ) : null}

          {tela === "texto" && cartaoAlvo ? (
            <>
              <Apoio>{TR.textoApoio}</Apoio>
              <TextInput
                ref={campoRef} multiline accessibilityLabel={TR.textoRotulo} testID="repor-texto" value={textoDe(cartaoAlvo)}
                onChangeText={(x) => { const de = gerado(cartaoAlvo); setTextos((y) => ({ ...y, [cartaoAlvo.id]: { de, texto: x } })); }}
                style={{ width: "100%", height: 330, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg3, color: C.ink, fontSize: 14, lineHeight: 21, textAlignVertical: "top", ...(WEB ? { resize: "vertical" } : {}) } as any}
              />
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <BotaoLinha texto={TR.copiar} ao={() => copiar(cartaoAlvo)} estilo={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }} testID="repor-texto-copiar" />
                <BotaoLinha texto={TR.email} ao={() => email(cartaoAlvo)} estilo={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }} testID="repor-texto-email" />
              </View>
              <View style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11, backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line }}>
                <Apoio>{TR.quemEnvia}</Apoio>
              </View>
            </>
          ) : null}

          {tela === "repor" && !lista ? (
            carregando ? <View style={{ paddingVertical: 48 }}><ActivityIndicator color={C.violet} accessibilityLabel={TR.carregando} /></View> : (
              <View style={{ gap: 10 }}>
                <Recado texto={TR.erro} testID="repor-erro" />
                <BotaoLinha texto={TR.tentarDeNovo} ao={() => buscarDeNovo()} testID="repor-tentar" />
              </View>
            )
          ) : null}

          {tela === "repor" && lista ? (
            <>
              <View {...({ role: "group" } as any)} accessibilityLabel={TR.abas} style={{ flexDirection: "row", gap: 6 }}>
                <Chip texto={TR.abaMinimo(lista.totais.no_minimo)} ligado={aba === "minimo"} ao={() => { setAba("minimo"); setNota(""); }} tam={13.5} estilo={{ flex: 1, minWidth: 0 }} testID="repor-aba-minimo" />
                <Chip texto={TR.abaZerado(lista.totais.zerado)} ligado={aba === "zerado"} ao={() => { setAba("zerado"); setNota(""); }} tam={13.5} estilo={{ flex: 1, minWidth: 0 }} testID="repor-aba-zerado" />
              </View>
              {!podeEditar ? <Apoio testID="repor-so-leitura">{TR.soLeitura}</Apoio> : <Apoio>{aba === "zerado" ? TR.apoioZerado : TR.apoioMinimo}</Apoio>}
              {aba === "minimo" ? (
                <>
                  {aviso && !lista.aviso ? <Apoio testID="repor-aviso-passou">{TR.avisoJaPassou}</Apoio> : null}
                  {lista.totais.no_minimo_cortado ? <Apoio>{TR.cortado}</Apoio> : null}
                  {cartoes.length ? cartoes.map((c) => (
                    <CartaoDoRepor
                      key={c.id} cartao={c} mostrarLoja={grupo} podeEditar={podeEditar} quantidades={quantidades} perguntando={!!perguntas[c.id]}
                      ocupado={!!ocupados[c.id]} erro={erros[c.id] || null}
                      aoMudarQuantidade={mudarQuantidade} aoVer={ver} aoCopiar={copiar} aoResponder={responder} aoDesfazer={desfazer}
                      aoFone={guardarFone} aoFornecedor={guardarFornecedor} aoOutroFornecedor={(cartao, ids) => { setNovoFornecedor({ cartao, ids }); setAlvo(cartao.id); setNota(""); setTela("fornecedor"); }} aoAvisar={setNota}
                    />
                  )) : <Text testID="repor-vazio" style={t(13.5, C.ink2, "400", { textAlign: "center", lineHeight: 20, paddingVertical: 32 })}>{TR.vazio}</Text>}
                </>
              ) : (
                <ZeradosDoRepor
                  companyId={companyId} grupo={grupo} lojaAberta={lojaId} lista={lista} podeEditar={podeEditar}
                  aoVerNoPedido={() => { setAba("minimo"); setNota(""); }}
                  aoMudarMinimo={async () => { await recarregar(); onProdutosMudaram?.(); }}
                />
              )}
              <Elo texto={TR.oQueMeAvisa} ao={() => { setTela("config"); setNota(""); }} altura={44} tam={13.5} estilo={{ alignSelf: "center" }} testID="repor-config" />
            </>
          ) : null}
        </ScrollView>

        {rodape ? (
          <View testID="repor-rodape" style={{ flexDirection: "row", alignItems: "center", gap: estreito ? 10 : 12, flexWrap: estreito ? "nowrap" : "wrap", paddingTop: estreito ? 10 : 12, paddingBottom: estreito ? 14 : 12, paddingHorizontal: estreito ? 16 : 20, backgroundColor: C.pe, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text {...({ role: "status" } as any)} style={t(12.5, C.ink2, "600", { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, lineHeight: 17 })}>{rodape}</Text>
            {tela === "texto" && cartaoAlvo ? (
              <BotaoCheio
                texto={foneAlvo ? TR.abrirWhatsApp : TR.copiar} ao={() => (foneAlvo ? whatsapp(cartaoAlvo) : copiar(cartaoAlvo))}
                altura={48} tam={14.5} estilo={{ flexShrink: 0, paddingHorizontal: 20 }} testID="repor-texto-enviar"
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}
