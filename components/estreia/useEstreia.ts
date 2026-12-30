// ============================================================
// AURA. — Painel de estreia: junta o que decide se ele aparece (30/12/2026)
//
// Loja que já vendeu não ganha nenhuma chamada nova: a resposta está no que o
// Painel carrega. Só sem venda vêm duas perguntas leves: se existe algum
// produto (a mesma do Painel de conta nova) e se o envio de fotos está ligado.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { OLHA_O_CELULAR_MS, OLHA_O_LOTE_MS, useMandaFoto } from "@/components/manda-foto/useMandaFoto";
import { useMudanca } from "@/components/mudanca/useMudanca";
import { useTemProduto } from "@/hooks/useTemProduto";
import { checkinQueryKey } from "@/services/checkinApi";
import type { SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { useAuthStore } from "@/stores/auth";
import { usePainelDeEstreia } from "@/stores/painelDeEstreia";
import { MOD_MUDANCA, textoDoAviso } from "@/utils/mudanca";
import {
  decidirFase, escolheuCompleto, jaVendeu, lembrarCompleto, lembrarQuePassou, lojaJaPassou, podeEstrear, type FaseDaEstreia,
} from "./regras";

/** Passou disto sem resposta: o Painel de sempre. */
export const TETO_DA_ESPERA_MS = 6_000;

type Consulta = { data?: any; isError: boolean; isFetching: boolean };

export function useEstreia(p: {
  podeVer: boolean;
  online: boolean;
  visiveis: Set<string>;
  estoque: { consulta: boolean; carregando: boolean };
  /** Computador: o código do celular está na tela, e as fotos chegam por lá. */
  comCodigo: boolean;
  /** /dashboard desta loja. */
  painel: Consulta;
  /** As últimas vendas; null = a pessoa não vê Vendas. */
  vendas: Consulta | null;
}): { fase: FaseDaEstreia; foto: SituacaoMandaFoto | null; /** A importação pronta para conferir, em uma frase. */ mudanca: string | null; verCompleto: () => void } {
  const { user, company, isDemo, isStaff, trialActive, consolidatedView } = useAuthStore() as any;
  const qc = useQueryClient();
  const cid: string | null = company?.id || null;
  const uid: string | null = user?.id || null;
  const [viuAgora, setViuAgora] = useState<string | null>(null);
  const [desistiuDe, setDesistiuDe] = useState<string | null>(null);
  const semProdutoEm = useRef<string | null>(null);

  const pode = podeEstrear({
    podeVer: p.podeVer, isDemo: !!isDemo, consolidado: !!consolidatedView, isStaff: !!isStaff, trialActive: !!trialActive,
    company, visiveis: p.visiveis, soConsulta: p.estoque.consulta,
  });
  const viuCompleto = !!cid && (viuAgora === uid + "." + cid || escolheuCompleto(uid, cid));
  const passou = !!cid && lojaJaPassou(cid);
  const desistiu = !!cid && desistiuDe === cid;

  // Acabou de vender: a resposta guardada ficou velha e a nova já vem. Espera
  // por ela, em vez de mostrar a estreia mais uma vez.
  const numerosVelhos = p.painel.isFetching && !!qc.getQueryState(["dashboard", cid])?.isInvalidated;
  const vendeu = jaVendeu({
    trial: company?.trial,
    numeros: numerosVelhos ? undefined : p.painel.data,
    totalDeVendas: !p.vendas ? null : p.vendas.data ? Number(p.vendas.data.total) || 0 : undefined,
  });
  const falhou = vendeu !== true && ((p.painel.isError && !p.painel.data) || (!!p.vendas && p.vendas.isError && !p.vendas.data));

  // No teste e sem venda registrada, já pergunta junto: é a conta nova.
  const perguntar = pode && !viuCompleto && !passou && !desistiu && vendeu !== true && (vendeu === false || !!trialActive);
  const produto = useTemProduto(cid, perguntar, true);
  if (produto.data === false) semProdutoEm.current = cid;
  const temProduto =
    // O "não tem" guardado de outra abertura: o primeiro produto pode ter acabado de entrar.
    produto.data === false && produto.isFetching && !produto.isFetchedAfterMount ? undefined
    // Uma releitura que falhou não tira a pessoa da estreia.
    : produto.data === null && semProdutoEm.current === cid ? false
    : produto.data;

  // Servidor sem a rota, sem permissão ou desligado: segue sem o envio de fotos.
  const foto = useMandaFoto(cid, perguntar && temProduto !== true, p.comCodigo ? OLHA_O_CELULAR_MS : OLHA_O_LOTE_MS);
  // O que veio do outro sistema: também se sabe antes de mostrar, para um chamado não virar outro.
  const verMudanca = perguntar && temProduto !== true && p.visiveis.has(MOD_MUDANCA);
  const mudanca = useMudanca(cid, verMudanca);

  const fase = decidirFase({
    pode, viuCompleto, passou, desistiu, falhou, vendeu, temProduto,
    online: p.online,
    fotoSabida: (foto.isSuccess || foto.isError) && (!verMudanca || mudanca.isSuccess || mudanca.isError),
    entradaCarregando: useIsFetching({ queryKey: checkinQueryKey(cid) }) > 0 || p.estoque.carregando,
  });

  useEffect(() => {
    if (pode && cid && (vendeu === true || temProduto === true)) lembrarQuePassou(cid);
  }, [pode, cid, vendeu, temProduto]);

  const naTela = fase !== "painel";
  useEffect(() => {
    usePainelDeEstreia.setState({ naTela });
    return () => usePainelDeEstreia.setState({ naTela: false });
  }, [naTela]);

  // Sem resposta, fica no Painel de sempre até a pessoa abrir a tela de novo.
  const semResposta = fase === "painel" && pode && !viuCompleto && !passou && vendeu !== true && temProduto !== true;
  useEffect(() => {
    if (semResposta) setDesistiuDe(cid);
    if (fase !== "espera") return;
    const t = setTimeout(() => setDesistiuDe(cid), TETO_DA_ESPERA_MS);
    return () => clearTimeout(t);
  }, [fase, cid, semResposta]);

  return {
    fase,
    foto: foto.data?.ligado ? foto.data : null,
    mudanca: mudanca.data?.ligada ? textoDoAviso(mudanca.data.mudanca, mudanca.data.crediario) : null,
    verCompleto: () => { if (cid) { lembrarCompleto(uid, cid); setViuAgora(uid + "." + cid); } },
  };
}
