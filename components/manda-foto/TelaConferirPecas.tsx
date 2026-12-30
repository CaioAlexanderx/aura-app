// ============================================================
// AURA. — Conferir peças (1.4) e Falta o preço (1.4b), 30/12/2026
//
// Mockups aprovados: F1-Conferir-pecas e F1-Falta-o-preco. É a mesma tela: a
// 1.4b é o que sobra depois do primeiro "Guardar". Guarda as peças com preço;
// as outras ficam aqui.
// ============================================================
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Text, View, type TextInput } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ListSkeleton } from "@/components/ListSkeleton";
import { toast } from "@/components/Toast";
import { TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Ponto } from "@/components/painel-vidro/movimento";
import { temProdutoQueryKey } from "@/hooks/useTemProduto";
import { mandaFotoApi, type MudancaNaPeca, type PecaMandaFoto, type PecasDoLote } from "@/services/mandaFotoApi";
import {
  TEXTOS_CONFERIR, VENDER_SEM_CONTAR_VEM_LIGADO, semPreco, semQuantidade, textoDasOutras, textoDoGuardar, textoFicamAqui, tituloFalta, tituloProntas,
} from "@/utils/mandaFoto";
import { CartaoDaPeca } from "./CartaoDaPeca";
import { gravadorDoLote } from "./gravador";
import { BotaoCheio, Chave, D, LinkVioleta, PilulaComIcone, TelaComVolta, cartaoDeVidro, useTela } from "./pecas";
import { Recado } from "./TelaMandarFoto";
import { chaveMandaFoto } from "./useMandaFoto";

const sair = "/estoque" as any;

export function TelaConferirPecas({ companyId, loteId }: { companyId: string; loteId: string }) {
  const router = useRouter();
  const { data, isLoading, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["manda-foto-pecas", companyId, loteId], queryFn: () => mandaFotoApi.pecas(companyId, loteId),
    retry: false, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const naoExiste = (error as any)?.status === 404 || (error as any)?.data?.code === "LOTE_NAO_PRONTO" || (!!data && data.lote.status !== "pronto") || (!!data && !data.pecas.length);
  useEffect(() => { if (naoExiste) router.replace(sair); }, [naoExiste, router]);
  const voltar = () => { if (router.canGoBack?.()) router.back(); else router.replace(sair); };

  if (isLoading || naoExiste) return <TelaComVolta titulo="Das suas fotos" onVoltar={voltar}><ListSkeleton rows={4} /></TelaComVolta>;
  if (!data) {
    return (
      <TelaComVolta titulo="Das suas fotos" onVoltar={voltar}>
        <Recado titulo="Não deu para abrir as peças agora." apoio="Elas continuam guardadas com a gente. Confira a internet e tente de novo.">
          <PilulaComIcone d={D.denovo} onPress={() => { refetch(); }} testID="conferir-recarregar">Tentar de novo</PilulaComIcone>
        </Recado>
      </TelaComVolta>
    );
  }
  return <Conferir key={dataUpdatedAt} companyId={companyId} loteId={loteId} dados={data} onVoltar={voltar} onRecarregar={refetch} />;
}

function Conferir({ companyId, loteId, dados, onVoltar, onRecarregar }: { companyId: string; loteId: string; dados: PecasDoLote; onVoltar: () => void; onRecarregar: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { celular } = useTela();
  const origem = dados.lote.origem;
  const gravador = useMemo(() => gravadorDoLote(companyId, loteId, (id, m) => mandaFotoApi.mudarPeca(companyId, loteId, id, m)), [companyId, loteId]);
  const gravacao = useSyncExternalStore(gravador.ouvir, gravador.ler, gravador.ler);
  const [pecas, setPecas] = useState<PecaMandaFoto[]>(() => gravador.aplicar(dados.pecas));
  const faltavam = useRef(new Set(pecas.filter(semPreco).map((p) => p.id))).current;
  const [chave, setChave] = useState(dados.vender_sem_estoque ?? VENDER_SEM_CONTAR_VEM_LIGADO);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erroNoNome, setErroNoNome] = useState(false);
  const precos = useRef<Record<string, TextInput | null>>({});
  const nomes = useRef<Record<string, TextInput | null>>({});

  // Sair da tela, trocar de aba ou bloquear o celular: grava o que falta já.
  useEffect(() => {
    const grava = () => { gravador.descarregar(); };
    const escondeu = () => { if (document.visibilityState === "hidden") grava(); };
    const web = typeof document !== "undefined" && typeof document.addEventListener === "function";
    if (web) document.addEventListener("visibilitychange", escondeu);
    return () => {
      if (web) document.removeEventListener("visibilitychange", escondeu);
      grava();
      qc.invalidateQueries({ queryKey: chaveMandaFoto(companyId) });
    };
  }, [gravador, qc, companyId]);

  const ativas = pecas.filter((p) => !p.descartada);
  const comPreco = ativas.filter((p) => !semPreco(p));
  const faltam = ativas.length - comPreco.length;
  const guardadas = dados.guardadas || 0;
  const segunda = guardadas > 0;
  const faltavamAqui = ativas.filter((p) => faltavam.has(p.id)).length;
  const mostraChave = ativas.some(semQuantidade) && !(segunda && dados.vender_sem_estoque === true);
  const noCaixa = dados.vender_sem_estoque === true || dados.guardadas_sem_quantidade === 0;
  const ficam = textoFicamAqui(faltam);

  function mudar(id: string, m: MudancaNaPeca) {
    setAviso(null);
    // Preço conferido pela loja deixa de pedir conferência, como no servidor.
    setPecas((antes) => antes.map((p) => (p.id === id ? { ...p, ...m, ...(m.preco !== undefined ? { confira: false } : {}) } : p)));
    gravador.mudar(id, m);
    if (m.descartada !== undefined) gravador.descarregar();
  }
  const irAoPrecoVazio = (depoisDe = -1) => {
    const vazias = ativas.filter(semPreco);
    const alvo = vazias.find((p) => pecas.indexOf(p) > depoisDe) || (depoisDe < 0 ? undefined : vazias[0]);
    if (alvo) precos.current[alvo.id]?.focus();
  };

  async function guardar() {
    if (guardando) return;
    const semNome = comPreco.find((p) => !p.nome.trim());
    if (semNome) { setErroNoNome(true); nomes.current[semNome.id]?.focus(); return; }
    if (!comPreco.length) { irAoPrecoVazio(); return; }
    setGuardando(true);
    setAviso(null);
    try {
      if (!(await gravador.descarregar())) {
        setAviso("Suas mudanças ainda não foram gravadas. Confira a internet e toque de novo.");
        return;
      }
      const r = await mandaFotoApi.guardar(companyId, loteId, mostraChave ? chave : undefined);
      [["products", companyId], temProdutoQueryKey(companyId), ["pdv-settings", companyId], ["product-categories", companyId], chaveMandaFoto(companyId)]
        .forEach((queryKey) => { qc.invalidateQueries({ queryKey }); });
      const qtd = r.guardadas;
      if (qtd > 0) toast.success(qtd === 1 ? "1 peça guardada" : qtd + " peças guardadas");
      if (r.status === "guardado" || r.faltam_preco <= 0) router.replace(sair);
      else onRecarregar();
    } catch (e: any) {
      const codigo = e?.data?.code;
      if (codigo === "LOTE_NAO_PRONTO" || e?.status === 404) { router.replace(sair); return; }
      // A resposta pode ter se perdido depois de guardar: repetir não duplica.
      setAviso(codigo === "LIMITE_DE_PRODUTOS" && e?.message ? e.message : "Não deu para guardar agora. Nada se perdeu: toque de novo.");
    } finally {
      setGuardando(false);
    }
  }

  const barra = <TituloCfg tamanho={celular ? 28 : 40} testID="conferir-titulo">{segunda && faltavamAqui > 0 ? tituloFalta(faltavamAqui) : tituloProntas(ativas.length)}</TituloCfg>;
  const outras = segunda ? textoDasOutras(guardadas, noCaixa) : null;

  if (!ativas.length) {
    return (
      <TelaComVolta titulo={TEXTOS_CONFERIR.barra(origem)} onVoltar={onVoltar} testID="tela-conferir-pecas">
        <TituloCfg tamanho={celular ? 28 : 40}>Nenhuma peça para guardar</TituloCfg>
        {pecas.map((p, i) => <CartaoDaPeca key={p.id} peca={p} indice={i} origem={origem} celular={celular} refDoPreco={() => {}} refDoNome={() => {}} onProximo={() => {}} onMudar={(m) => mudar(p.id, m)} />)}
        <PilulaComIcone onPress={() => router.replace(sair)} testID="conferir-voltar-estoque">Voltar ao Estoque</PilulaComIcone>
      </TelaComVolta>
    );
  }

  const rodape = (
    <>
      {gravacao === "falhou" && !aviso ? <Text testID="conferir-sem-gravar" accessibilityLiveRegion="polite" style={tx(13.5, C.ink2, "600", { lineHeight: 19 })}>Sem internet. O que você mudou está guardado neste aparelho.</Text> : null}
      {aviso ? <Text testID="conferir-aviso" accessibilityLiveRegion="assertive" style={tx(13.5, C.ink, "700", { lineHeight: 19 })}>{aviso}</Text> : null}
      {ficam && !segunda ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Ponto cor={C.acc} tam={8} />
          <Text testID="conferir-ficam" style={tx(13.5, C.ink2, "400", { flex: 1, minWidth: 0, lineHeight: 19 })}>{ficam}</Text>
        </View>
      ) : null}
      <BotaoCheio d={D.certo} estica ocupado={guardando} onPress={guardar} testID="conferir-guardar">{guardando ? "Guardando" : textoDoGuardar(comPreco.length, ativas.length)}</BotaoCheio>
      {segunda ? <View style={{ alignItems: "center" }}><LinkVioleta onPress={() => router.replace(sair)} testID="conferir-terminar-depois">Terminar depois</LinkVioleta></View> : null}
    </>
  );

  return (
    <TelaComVolta titulo={TEXTOS_CONFERIR.barra(origem)} onVoltar={onVoltar} rodape={rodape} testID="tela-conferir-pecas">
      <View style={{ gap: 6, marginBottom: 4 }}>
        {barra}
        {outras ? <Text testID="conferir-outras" style={tx(14.5, C.ink2, "400", { lineHeight: 21 })}>{outras}</Text> : null}
        {!segunda ? <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{TEXTOS_CONFERIR.emBranco(origem)}</Text> : null}
      </View>
      {pecas.map((p, i) => (
        <Fragment key={p.id}>
          <CartaoDaPeca peca={p} indice={i} origem={origem} celular={celular} erroNoNome={erroNoNome}
            refDoPreco={(r) => { precos.current[p.id] = r; }} refDoNome={(r) => { nomes.current[p.id] = r; }}
            onProximo={() => irAoPrecoVazio(i)} onMudar={(m) => mudar(p.id, m)} />
          {!segunda && i === Math.min(2, pecas.length - 1) ? <Text testID="conferir-mais-abaixo" style={tx(13, C.ink3, "400", { lineHeight: 19 })}>{TEXTOS_CONFERIR.maisAbaixo(pecas.length - 1 - i)}</Text> : null}
        </Fragment>
      ))}
      {mostraChave ? (
        <View testID="conferir-chave" style={[cartaoDeVidro, { padding: 14, flexDirection: "row", alignItems: "center", gap: 14 }]}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={tx(14.5, C.ink, "700", { lineHeight: 20 })}>{TEXTOS_CONFERIR.chave}</Text>
            <Text style={tx(12.5, C.ink2, "400", { lineHeight: 18 })}>{TEXTOS_CONFERIR.chaveApoio}</Text>
          </View>
          <Chave ligada={chave} onMudar={setChave} rotulo={TEXTOS_CONFERIR.chave} testID="conferir-vender-sem-contar" />
        </View>
      ) : null}
    </TelaComVolta>
  );
}
