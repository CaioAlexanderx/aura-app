// ============================================================
// AURA. — Conferir o que foi lido no caderno (30/12/2026). Mockup aprovado:
// F5-Conferir-caderno.
//
// Salvar cria todos os fiados ou nenhum, e leva exatamente o que está na tela.
// Tocar de novo depois de a internet cair não repete: o servidor reconhece
// cada linha. Nome que já existe: ela escolhe se é a mesma pessoa.
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View, useWindowDimensions, type TextInput } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ListSkeleton } from "@/components/ListSkeleton";
import { D as ICONES, PilulaComIcone } from "@/components/manda-foto/pecas";
import { Recado } from "@/components/manda-foto/TelaMandarFoto";
import { Cartao, IconeNoTom } from "@/components/painel-vidro/pecas";
import { C, ESTILO_PONTO, WEB, estiloMeta, estiloTitulo, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { cadernoApi, type CadernoAberto, type CadernoSalvo, type LinhaDoCaderno as Lida, type Parecido } from "@/services/cadernoApi";
import { faltaNaLinha, paraServidor, paraTela, textoDoSalvar, textoFalta, textoSalvos, type LinhaNaTela } from "@/utils/caderno";
import { ROTA_CADERNO } from "../links";
import { BotaoCheio, D, LinkDeFiado, TelaDeFiado } from "../pecas";
import { LinhaDoCaderno, SOBRA_DO_TIRAR, coluna, medirColunas, type CampoDaLinha, type Medidas } from "./LinhaDoCaderno";
import { GravadorDoCaderno } from "./gravador";
import { PaginasDoCaderno, RiscoLeve } from "./pecas";
import { chaveDoCaderno } from "./useCaderno";

const DUAS_COLUNAS = 1000;
const ORDEM: CampoDaLinha[] = ["nome", "valor", "vence"];

function Tela({ children, largura }: { children: (celular: boolean) => any; largura?: number }) {
  return <TelaDeFiado testID="tela-conferir-caderno" gap={14} largura={largura} topo={<Text style={tx(16, C.ink, "700")}>Do seu caderno</Text>}>{children}</TelaDeFiado>;
}

export function TelaConferirCaderno({ companyId, loteId }: { companyId: string; loteId: string }) {
  const router = useRouter();
  const [feito, setFeito] = useState<CadernoSalvo | null>(null);
  const { data, isLoading, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["caderno-conferir", companyId, loteId], queryFn: () => cadernoApi.abrir(companyId, loteId),
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  if (feito) return <Tela>{() => <Pronto r={feito} />}</Tela>;
  if (isLoading) return <Tela>{() => <ListSkeleton rows={4} />}</Tela>;
  if (!data) {
    const codigo = (error as any)?.data?.code;
    const recado = codigo === "LOTE_NAO_PRONTO" ? { titulo: "Ainda estamos lendo o seu caderno.", apoio: "A gente avisa quando estiver pronto para você conferir." }
      : (error as any)?.status === 404 ? { titulo: "Não encontramos este caderno nesta loja.", apoio: "Se você tem mais de uma loja, veja se está na loja que mandou a foto." }
        : (error as any)?.status === 403 ? { titulo: "Não dá para abrir este caderno.", apoio: (error as any)?.message } : null;
    return (
      <Tela>{() => (recado
        ? <Recado {...recado}><PilulaComIcone onPress={() => router.replace("/crediario" as any)} testID="caderno-ir-crediario">Ir para o Crediário</PilulaComIcone></Recado>
        : <Recado titulo="Não deu para abrir o caderno agora." apoio="Ele continua guardado com a gente. Confira a internet e tente de novo."><PilulaComIcone d={ICONES.denovo} onPress={() => { refetch(); }} testID="caderno-reabrir">Tentar de novo</PilulaComIcone></Recado>)}
      </Tela>
    );
  }
  if (data.lote.status !== "pronto") return <Tela>{() => <Pronto r={{ status: data.lote.status, salvos: data.lote.salvos, total: 0, repetido: true }} />}</Tela>;
  return <Conferir key={dataUpdatedAt} companyId={companyId} loteId={loteId} dados={data} onFeito={setFeito} onRecarregar={() => { refetch(); }} />;
}

function Pronto({ r }: { r: CadernoSalvo }) {
  const router = useRouter();
  // Aberto de novo depois de salvo: o total não vem, e não se inventa.
  const texto = r.repetido && !r.total ? "Este caderno já foi salvo." : textoSalvos(r.salvos, r.total);
  return (
    <View testID="caderno-feito" accessibilityLiveRegion="polite" style={{ gap: 8, paddingTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconeNoTom d={D.certo} tom="bom" lado={40} raio={14} tam={19} traco={2.4} />
        <Text accessibilityRole="header" testID="caderno-feito-texto" style={tx(17, C.ink, "700", { flex: 1, minWidth: 0, lineHeight: 23 })}>{texto}</Text>
      </View>
      <LinkDeFiado testID="caderno-ver-crediario" onPress={() => router.replace("/crediario" as any)}>Ver no Crediário</LinkDeFiado>
      <LinkDeFiado testID="caderno-mandar-outra" onPress={() => router.replace(ROTA_CADERNO as any)}>Mandar outra página</LinkDeFiado>
    </View>
  );
}

function Conferir({ companyId, loteId, dados, onFeito, onRecarregar }: {
  companyId: string; loteId: string; dados: CadernoAberto; onFeito: (r: CadernoSalvo) => void; onRecarregar: () => void;
}) {
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const hoje = dados.hoje;
  const [linhas, setLinhas] = useState<LinhaNaTela[]>(() => dados.linhas.map((l) => paraTela(l, hoje)));
  const [paginas, setPaginas] = useState(dados.paginas);
  const [salvando, setSalvando] = useState(false);
  const [cobrar, setCobrar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [semGravar, setSemGravar] = useState(false);
  const [mudouFora, setMudouFora] = useState(false);
  const vivas = useRef(linhas);
  vivas.current = linhas;
  const campos = useRef<Record<string, TextInput | null>>({});
  const ocupado = useRef(false);
  const colunas = useRef<Medidas>(null);

  /** Do servidor vem quem é a pessoa; o que está digitado na tela fica. */
  const juntar = (lidas: Lida[], esperando: Set<string> = new Set()) => setLinhas((antes) => {
    const novas = new Map(lidas.map((l) => [l.id, l]));
    return antes.map((l) => {
      const s = novas.get(l.id);
      if (!s || esperando.has(l.id)) return l;
      const { nome: _n, valor: _v, vence: _d, ...resto } = s;
      return { ...l, ...resto };
    });
  });
  const gravador = useMemo(() => new GravadorDoCaderno(
    (m) => cadernoApi.mudar(companyId, loteId, m),
    (lidas, esperando) => { setSemGravar(false); juntar(lidas, esperando); },
    (e: any) => { if (e?.data?.code === "CADERNO_JA_SALVO" || e?.status === 404) setMudouFora(true); else setSemGravar(true); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [companyId, loteId]);
  useEffect(() => {
    const escondeu = () => { if (document.visibilityState === "hidden") void gravador.descarregar(); };
    const web = typeof document !== "undefined" && typeof document.addEventListener === "function";
    if (web) document.addEventListener("visibilitychange", escondeu);
    return () => { if (web) document.removeEventListener("visibilitychange", escondeu); void gravador.descarregar(); };
  }, [gravador]);

  const ativas = linhas.filter((l) => !l.tirada);
  const tiradas = linhas.filter((l) => l.tirada);

  function trocar(id: string, m: Partial<LinhaNaTela>, ja = false) {
    setAviso(null);
    const nova = { ...vivas.current.find((l) => l.id === id)!, ...m };
    setLinhas((antes) => antes.map((l) => (l.id === id ? { ...l, ...m } : l)));
    gravador.mudar({ ...paraServidor(nova, hoje), ...(m.tirada === undefined ? {} : { tirada: m.tirada }) }, ja);
  }
  function mudar(id: string, m: Partial<Pick<LinhaNaTela, CampoDaLinha>>) {
    // Outro nome é outra pessoa: a escolha cai e o servidor procura de novo.
    trocar(id, { ...m, confira: false, ...(m.nome === undefined ? {} : { ...SEM_ESCOLHA, cliente: null, parecidos: [], escolher: false }) });
  }
  function escolher(l: LinhaNaTela, p: Parecido | "outra" | "trocar") {
    const m = p === "trocar" ? { escolher: true } : p === "outra" ? { outra_pessoa: true, escolher: false }
      : p.customer_id ? { customer_id: p.customer_id, cliente: { id: p.customer_id, nome: p.nome, telefone: p.telefone }, escolher: false }
        : { mesma_da_linha: p.linha_id!, escolher: false };
    trocar(l.id, { ...SEM_ESCOLHA, cliente: null, ...m }, true);
  }
  function irPara(id: string, campo: string) {
    campos.current[id + (campo === "pessoa" ? "nome" : campo)]?.focus();
  }
  function proximo(l: LinhaNaTela, campo: CampoDaLinha) {
    const depois = ORDEM[ORDEM.indexOf(campo) + 1];
    if (depois) return irPara(l.id, depois);
    const seguinte = ativas[ativas.findIndex((x) => x.id === l.id) + 1];
    if (seguinte) irPara(seguinte.id, "nome");
  }

  async function salvar() {
    if (ocupado.current) return;
    const faltam = ativas.map((l) => ({ l, f: faltaNaLinha(l, hoje) })).filter((x) => x.f);
    if (faltam.length) {
      setCobrar(true);
      setAviso(textoFalta(faltam.length));
      irPara(faltam[0].l.id, faltam[0].f!.campo);
      return;
    }
    ocupado.current = true;
    setSalvando(true);
    setAviso(null);
    try {
      await gravador.esvaziar();
      const r = await cadernoApi.salvar(companyId, loteId, [
        ...vivas.current.map((l) => (l.tirada ? { id: l.id, tirada: true } : { ...paraServidor(l, hoje), tirada: false })),
      ]);
      for (const k of ["credit-balances", "credit-dashboard", "credit-aging", "credit-customer", "calendario-financeiro", "fiado-quem"]) qc.invalidateQueries({ queryKey: [k] });
      qc.invalidateQueries({ queryKey: chaveDoCaderno(companyId) });
      onFeito(r);
    } catch (e: any) {
      const codigo = e?.data?.code;
      if (Array.isArray(e?.data?.linhas)) juntar(e.data.linhas);
      if (codigo === "FALTA_CONFERIR" || e?.data?.linha) {
        setCobrar(true);
        const [alvo] = e?.data?.faltas || [];
        irPara(alvo?.linha || e.data.linha, alvo?.campo || "nome");
      }
      if (codigo === "CADERNO_MUDOU" || codigo === "LOTE_NAO_PRONTO" || e?.status === 404) setMudouFora(true);
      setAviso(e?.isNetworkError ? "Sem resposta agora. Pode tocar em salvar de novo: não sai repetido." : e?.message || "Não deu para salvar agora. Nada foi salvo. Tente de novo.");
    } finally {
      ocupado.current = false;
      setSalvando(false);
    }
  }

  const duas = width >= DUAS_COLUNAS;
  const pagina = (celular: boolean) => (
    <View style={{ gap: 8 }}>
      <Text style={estiloMeta(11)}>{paginas.length > 1 ? "As suas páginas" : "A sua página"}</Text>
      <PaginasDoCaderno paginas={paginas} altura={duas ? 560 : celular ? 200 : 300}
        onVenceu={() => { cadernoApi.abrir(companyId, loteId).then((r) => setPaginas(r.paginas)).catch(() => setAviso("A foto não abriu agora. Confira a internet e tente de novo.")); }} />
    </View>
  );

  return (
    <Tela largura={duas ? 1080 : 640}>
      {(celular) => {
        const larga = !celular || width >= 560;
        if (!larga) colunas.current = medirColunas(colunas.current, ativas);
        const medidas = larga ? null : colunas.current;
        return (
          <>
            <View style={{ gap: 6 }}>
              <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={[estiloTitulo(30), { lineHeight: 32 }]}>
                Confira o que foi lido<Text style={ESTILO_PONTO}>.</Text>
              </Text>
              <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>Onde a letra deixou dúvida, a linha vem marcada.</Text>
            </View>
            <View style={duas ? { flexDirection: "row", alignItems: "flex-start", gap: 28 } : { gap: 14 }}>
              <View style={duas ? { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 } : null}>{pagina(celular)}</View>
              <View style={[{ gap: 14 }, duas ? { flexGrow: 1.25, flexShrink: 1, flexBasis: 0, minWidth: 0 } : null]}>
                <View style={{ gap: 8 }}>
                  <Text style={estiloMeta(11)}>O que foi lido</Text>
                  {ativas.length ? (
                    <Cartao nivel="principal" celular={celular} gap={10} testID="caderno-lido" style={{ padding: 14 }}>
                      <View style={{ flexDirection: "row", gap: celular ? 6 : 8 }}>
                        <Text style={[tx(12.5, C.ink3, "600"), coluna("nome")]}>Quem</Text>
                        <Text style={[tx(12.5, C.ink3, "600"), coluna("valor", medidas)]}>Quanto (R$)</Text>
                        <Text style={[tx(12.5, C.ink3, "600"), coluna("vence", medidas)]}>Vence</Text>
                        <View style={{ width: larga ? 62 + 44 + 8 : 44 - SOBRA_DO_TIRAR }} />
                      </View>
                      {ativas.map((l, i) => (
                        <LinhaDoCaderno key={l.id} l={l} numero={i + 1} hoje={hoje} larga={larga} celular={celular} medidas={medidas} cobrar={cobrar}
                          registrar={(c, r) => { campos.current[l.id + c] = r; }} onMudar={(m) => mudar(l.id, m)} onEscolher={(p) => escolher(l, p)}
                          onTirar={() => trocar(l.id, { tirada: true }, true)} onProximo={(c) => proximo(l, c)} />
                      ))}
                    </Cartao>
                  ) : <Text testID="caderno-vazio" style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>Você tirou todas as linhas.</Text>}
                  {tiradas.length ? (
                    <View testID="caderno-tiradas" style={{ gap: 0 }}>
                      {tiradas.map((l, i) => (
                        <View key={l.id}>
                          {i ? <RiscoLeve /> : null}
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
                            <Text style={tx(13.5, C.ink3, "400", { flex: 1, minWidth: 0, lineHeight: 19 })}>{l.nome.trim() ? "O fiado de " + l.nome.trim() + " não vai ser salvo" : "Linha sem nome não vai ser salva"}</Text>
                            <LinkDeFiado testID={"caderno-voltar-" + l.id} onPress={() => trocar(l.id, { tirada: false }, true)}>Colocar de volta</LinkDeFiado>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
                {mudouFora ? <PilulaComIcone d={ICONES.denovo} onPress={onRecarregar} testID="caderno-atualizar">Atualizar o caderno</PilulaComIcone> : null}
                <BotaoCheio d={D.certo} desligado={salvando} onPress={() => { void salvar(); }} testID="caderno-salvar">{salvando ? "Salvando" : textoDoSalvar(ativas.length)}</BotaoCheio>
                <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
                  {aviso ? <Text accessibilityRole="alert" testID="caderno-aviso" style={tx(14, C.erro, "600", { lineHeight: 20 })}>{aviso}</Text>
                    : semGravar ? <Text testID="caderno-sem-gravar" style={tx(13.5, C.ink2, "600", { lineHeight: 19 })}>Sem internet. O que você mudou ainda não foi gravado.</Text> : null}
                </View>
              </View>
            </View>
          </>
        );
      }}
    </Tela>
  );
}

const SEM_ESCOLHA = { customer_id: null, mesma_da_linha: null, outra_pessoa: false } as const;
