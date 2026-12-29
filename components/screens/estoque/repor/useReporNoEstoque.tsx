// ============================================================
// AURA. — Repor estoque: a porta dentro do Estoque (28/12/2026)
//
// Um lugar só para o que a tela do Estoque precisa saber: a lista (o número
// de "Estoque baixo" sai dela), quem está no mínimo, abrir o painel e o link
// do aviso (/estoque?repor=1&aviso=<id>).
//
// Sem a lista (servidor antigo, falha, quem só consulta, demonstração), não
// há entrada e o Estoque segue com a conta do cadastro.
//
// O link: os parâmetros só saem quando o painel fecha. A página pode montar
// duas vezes ao abrir pelo aviso, e a segunda montagem, a visível, ainda
// precisa deles. setParams com undefined viraria o texto "undefined"; aqui
// vão vazios (o mesmo link abre de novo depois) e o endereço é limpo à parte.
// Aviso de outra loja: não troca de loja; abre o pedido da loja aberta.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { WebPortal } from "@/components/WebPortal";
import { REPOR_KEY, useRepor } from "@/hooks/useRepor";
import type { ListaDoRepor, LojaDoItem } from "@/services/reporApi";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { ReporEstoqueModal } from "./ReporEstoqueModal";
import { enderecoSemRepor, lerLinkDoRepor, produtosNoMinimo } from "./reporRegras";

export type AbaDoRepor = "minimo" | "zerado";

export type ReporNoEstoque = {
  /** null = sem entrada (servidor antigo, só consulta, demonstração). */
  lista: ListaDoRepor | null;
  noMinimo: ReadonlySet<string> | null;
  /** Zerados que ainda não têm mínimo. */
  semMinimo: number;
  abrir: (aba?: AbaDoRepor) => void;
  painel: ReactNode;
};

export function useReporNoEstoque({ company, lojas, consolidado, ligado, produtos }: {
  company: any;
  /** As lojas do seletor (empresas que a pessoa alcança). */
  lojas: any[] | null | undefined;
  consolidado: boolean;
  ligado: boolean;
  /** A lista do Estoque: quando ela muda (venda, ajuste, cadastro), confere de novo. */
  produtos: unknown;
}): ReporNoEstoque {
  const qc = useQueryClient();
  const router = useRouter();
  const params = useLocalSearchParams<{ repor?: string; aviso?: string }>();
  const [aberto, setAberto] = useState<{ aviso: string | null; aba: AbaDoRepor } | null>(null);
  const peloLink = useRef(false);

  const doGrupo = useMemo<LojaDoItem[]>(
    () => (lojas || []).filter((l) => l && l.id).map((l) => ({ company_id: String(l.id), nome: nomeDaLojaDe(l) })), [lojas]);
  const companyId: string | null = consolidado ? (doGrupo[0] ? doGrupo[0].company_id : null) : (company && company.id) || null;
  const nome = nomeDaLojaDe(company);
  const loja = useMemo<LojaDoItem | null>(() => (consolidado || !companyId ? null : { company_id: companyId, nome }), [consolidado, companyId, nome]);
  const pode = ligado && !!companyId;
  const { lista, comErro } = useRepor(companyId, { grupo: consolidado, ligado: pode });

  const antes = useRef(produtos);
  useEffect(() => {
    if (antes.current === produtos) return;
    antes.current = produtos;
    if (pode && lista) qc.invalidateQueries({ queryKey: [REPOR_KEY, companyId] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produtos]);

  // ── O link do aviso ──
  const link = lerLinkDoRepor(params);
  const doLink = link ? "1|" + (link.aviso || "") : null;
  const limpar = useCallback(() => {
    peloLink.current = false;
    try { router.setParams({ repor: "", aviso: "" } as any); } catch { /* sem parâmetro para tirar */ }
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    // Depois de o roteador escrever o endereço dele.
    setTimeout(() => {
      try {
        const l = window.location;
        if (/[?&](repor|aviso)=/.test(l.search)) window.history.replaceState(window.history.state, "", enderecoSemRepor(l.pathname, l.search, l.hash));
      } catch { /* o endereço fica como está; nada quebra */ }
    }, 80);
  }, [router]);
  useEffect(() => {
    if (!link || !pode) return;
    // Só abre o que dá para abrir: com servidor antigo, o Estoque de sempre.
    if (lista) { peloLink.current = true; setAberto({ aviso: link.aviso, aba: "minimo" }); }
    else if (comErro) limpar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doLink, pode, !!lista, comErro]);

  const abrir = useCallback((aba: AbaDoRepor = "minimo") => setAberto({ aviso: null, aba }), []);
  function fechar() {
    setAberto(null);
    if (peloLink.current || link) limpar();
  }

  const noMinimo = useMemo(() => produtosNoMinimo(lista), [lista]);
  const semMinimo = useMemo(() => {
    if (!lista) return 0;
    let comMinimo = 0;
    lista.grupos.forEach((g) => g.itens.forEach((i) => { if (!(i.estoque > 0)) comMinimo++; }));
    return Math.max(0, lista.totais.zerado - comMinimo);
  }, [lista]);

  const mostrar = !!aberto && pode && !!companyId;
  const painel = (
    <WebPortal active={mostrar}>
      {mostrar ? (
        <ReporEstoqueModal
          key={(aberto!.aviso || "") + aberto!.aba}
          companyId={companyId!} loja={loja} lojas={loja ? [loja] : doGrupo} aviso={aberto!.aviso} abaInicial={aberto!.aba}
          onFechar={fechar}
          onProdutosMudaram={() => {
            if (consolidado) qc.invalidateQueries({ queryKey: ["productsAggregated"] });
            else qc.invalidateQueries({ queryKey: ["products", companyId] });
          }}
        />
      ) : null}
    </WebPortal>
  );
  return { lista: pode ? lista : null, noMinimo: pode ? noMinimo : null, semMinimo, abrir, painel };
}
