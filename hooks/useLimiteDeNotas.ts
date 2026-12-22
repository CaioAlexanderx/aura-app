// ============================================================
// AURA. — Limite de 150 notas do Essencial (F1-4)
//
//   GET /companies/:id/notas/limite  → a loja em tela
//   GET /me/notas/limite             → "Todas as lojas": uma linha por CNPJ
//                                      do Essencial (nada se soma)
//
// O servidor é a fonte da verdade: `limite: null` (ou erro, ou rota antiga)
// = nada na tela. O app nunca decide pelo plano guardado no login.
// ============================================================
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useNfceAtivacao } from "@/hooks/useNfceAtivacao";
import { estadoDaFaixa, faixaAdiada, faixaDaNotaLigada } from "@/utils/painelMei";
import {
  adiarAviso, avisoVisivel, limiteValido,
  type LimiteDaLoja, type LimiteDeNotas,
} from "@/utils/limiteDeNotas";

export const limiteDeNotasApi = {
  daLoja: (cid: string) => request<LimiteDeNotas>(`/companies/${cid}/notas/limite`, { retry: 0 }),
  dasLojas: () => request<{ mes: string; lojas: LimiteDaLoja[] }>("/me/notas/limite", { retry: 0 }),
};

export const chaveDoLimite = (cid: string | null | undefined) => ["notas-limite", cid];

/** Contagem da loja. `dados` null = não mostrar nada. */
export function useLimiteDeNotas(companyId: string | null | undefined, ativo = true) {
  const q = useQuery({
    queryKey: chaveDoLimite(companyId),
    queryFn: () => limiteDeNotasApi.daLoja(companyId!),
    enabled: !!companyId && ativo,
    staleTime: 60_000,
    retry: false,
  });
  return { dados: q.isError ? null : limiteValido(q.data), carregando: q.isLoading && !!companyId && ativo };
}

/**
 * Contagem da loja e o aviso que aparece agora (faixa N3 ou convite N4),
 * já com o "Agora não" deste aparelho. O contador não passa por aqui.
 */
export function useAvisoDoLimite(companyId: string | null | undefined, ativo = true, agora?: Date) {
  const { dados, carregando } = useLimiteDeNotas(companyId, ativo);
  const [, setVersao] = useState(0);
  const hoje = agora || new Date();
  const aviso = ativo ? avisoVisivel(dados, companyId, hoje) : null;
  function agoraNao() {
    if (!companyId || !dados || !aviso) return;
    adiarAviso(companyId, aviso, dados.mes, hoje);
    setVersao((v) => v + 1);
  }
  return { dados, carregando, aviso, agoraNao };
}

/**
 * Painel: "uma faixa fiscal por vez". Ordem do mockup: ligar a nota (faixa
 * do MEI, estados a, b, c) → este aviso → oferta da emissão automática
 * (estado d). Aqui o aviso cede para a, b e c; quem cede o d é a faixa do
 * MEI (prop semOfertaDaAutomatica, ligada quando este aviso aparece).
 * A prontidão da NFC-e é a mesma consulta da faixa (mesmo cache).
 */
export function useAvisoDoLimiteNoPainel(companyId: string | null | undefined, ehMei: boolean, agora?: Date) {
  const hoje = agora || new Date();
  const base = useAvisoDoLimite(companyId, !!companyId, hoje);
  const faixaDoMeiPossivel = !!companyId && ehMei && faixaDaNotaLigada(hoje) && !faixaAdiada(companyId, hoje);
  const { consulta } = useNfceAtivacao(companyId, faixaDoMeiPossivel && !!base.aviso);
  let aviso = base.aviso;
  if (aviso && faixaDoMeiPossivel) {
    if (consulta.isLoading) aviso = null;
    else {
      const e = estadoDaFaixa(consulta.data || null);
      if (e === "a" || e === "b" || e === "c") aviso = null;
    }
  }
  return { ...base, aviso };
}

/** "Todas as lojas": só as lojas do Essencial; erro = lista vazia. */
export function useLimiteDasLojas(ativo = true) {
  const q = useQuery({
    queryKey: ["notas-limite", "me"],
    queryFn: () => limiteDeNotasApi.dasLojas(),
    enabled: ativo,
    staleTime: 60_000,
    retry: false,
  });
  const lojas: LimiteDaLoja[] = [];
  for (const l of (q.data && Array.isArray(q.data.lojas) ? q.data.lojas : [])) {
    const v = limiteValido(l);
    if (v && l.company_id) lojas.push({ ...v, company_id: String(l.company_id), nome: String(l.nome || "Empresa") });
  }
  return { lojas };
}
