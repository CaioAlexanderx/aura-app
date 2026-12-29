// O painel aberto, o aviso com Desfazer e as gravações. Cada gravação fecha o
// painel, avisa e recarrega o histórico; erro sobe para o painel, que mostra a
// frase do servidor e mantém o que a pessoa preencheu.
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";
import { historicoProdutoAcoesApi as api, type Contado, type LojaEProduto } from "@/services/historicoProdutoAcoesApi";
import type { LinhaDoHistorico } from "../tipos";
import { avisoDaSaida } from "../regras/acoes";
import { avisoDaContagem } from "../regras/contagem";
import type { Aviso } from "./AvisoComDesfazer";

export type PainelAberto = { tipo: "motivo"; linha: LinhaDoHistorico } | { tipo: "saida" } | { tipo: "contar" };
export const mensagemDoErro = (e: any): string => String((e && e.data && e.data.error) || (e && e.message) || "").trim() || "Não deu para guardar agora. Tente de novo daqui a pouco.";

/** `dono` muda quando muda o produto ou a loja: o painel e o aviso são de outro. */
export function useAcoesDoHistorico(dono: string) {
  const qc = useQueryClient();
  const [painel, setPainel] = useState<PainelAberto | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [gravando, setGravando] = useState(false);
  const ocupado = useRef(false);
  const voltarPara = useRef<string | null>(null);
  useEffect(() => { setPainel(null); setAviso(null); }, [dono]);

  function abrir(p: PainelAberto, botao: string) {
    if (ocupado.current) return;
    voltarPara.current = botao;
    setAviso(null);
    setPainel(p);
  }
  /** O foco volta para o botão que abriu o painel. */
  function fechar() {
    if (ocupado.current) return;
    setPainel(null);
    const botao = voltarPara.current;
    if (botao && typeof document !== "undefined") setTimeout(() => { (document.querySelector('[data-testid="' + botao + '"]') as HTMLElement | null)?.focus?.(); }, 0);
  }
  function recarregar(a?: LojaEProduto) {
    qc.invalidateQueries({ queryKey: ["historico-produto"] });
    if (!a) return;
    esquecerVariacoes(a.companyId, a.produto);
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["productVariations"] });
  }
  async function gravar(fazer: () => Promise<Aviso>): Promise<void> {
    if (ocupado.current) return;
    ocupado.current = true;
    setGravando(true);
    try {
      const a = await fazer();
      setPainel(null);
      setAviso(a);
    } finally {
      ocupado.current = false;
      setGravando(false);
    }
  }
  const desfazerOperacao = (a: LojaEProduto, operacao: string | null) =>
    (operacao ? async () => { await api.desfazer(a, operacao); recarregar(a); } : undefined);

  return {
    painel, aviso, gravando, abrir, fechar, recarregar,
    fecharAviso: () => setAviso(null),
    /** Não desfez: diz por quê e deixa tentar de novo. */
    avisoFalhou: (e: any) => setAviso((x) => ({ texto: mensagemDoErro(e), desfazer: x?.desfazer })),
    guardarMotivo: (a: LojaEProduto, linha: LinhaDoHistorico, m: { chave: string; texto: string }, observacao: string | null) => gravar(async () => {
      const id = linha.historicoId as string;
      const antes = await api.guardarMotivo(a, id, { motivo: m.chave, observacao });
      recarregar();
      return { texto: "Motivo guardado: " + m.texto + ".", desfazer: async () => { await api.guardarMotivo(a, id, antes); recarregar(); } };
    }),
    registrarSaida: (a: LojaEProduto, s: { variant_id: string | null; quantidade: number; motivo: string; observacao: string | null }, chave: string) => gravar(async () => {
      const r = await api.registrarSaida(a, s, chave);
      recarregar(a);
      return { texto: avisoDaSaida(r.estoque), desfazer: desfazerOperacao(a, r.operacao) };
    }),
    contar: (a: LojaEProduto, itens: Contado[], chave: string) => gravar(async () => {
      const r = await api.contar(a, itens, chave);
      recarregar(a);
      return { texto: avisoDaContagem(r.bateu), desfazer: desfazerOperacao(a, r.operacao) };
    }),
  };
}
export type AcoesDaTela = ReturnType<typeof useAcoesDoHistorico>;
