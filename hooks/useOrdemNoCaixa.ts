// ============================================================
// AURA. — Mecânica: o Caixa abre com a ordem do carro (`/pdv?ordem=<id>`)
//
// 29/12/2026 (QA qa-me-02). "Cobrar no Caixa", na ordem pronta para retirar,
// traz para cá o cliente e os itens. É o mesmo lançamento do "Pôr no
// carrinho" (usePdvState.lancarOsNoCarrinho), então a venda já nasce ligada
// à ordem (qa-me-01).
//
//   - a ordem é lida de novo no servidor: a que já foi cobrada, ou que saiu
//     da retirada, só avisa;
//   - a que já está no carrinho não entra duas vezes;
//   - com outra venda começada, pergunta antes: nunca mistura nem apaga em
//     silêncio;
//   - o parâmetro sai do endereço no fim: recarregar não lança de novo.
//
// Sem `?ordem=`, ou fora da oficina com Ordem de Serviço ligada, nada roda.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { useLimparEndereco, valorDoLink } from "@/hooks/useLimparEndereco";
import { serviceOrdersApi, type RespostaDaOs } from "@/services/serviceOrdersApi";
import { linhasDoCarrinho, type LinhaParaOCarrinho } from "@/utils/veiculos";

export const TEXTOS_DA_ORDEM_NO_CAIXA = {
  jaCobrada: (n: string) => `A ordem ${n} já foi cobrada.`,
  naoEstaPronta: (n: string) => `A ordem ${n} não está pronta para cobrar. Abra a ordem para conferir.`,
  jaNoCarrinho: (n: string) => `A ordem ${n} já está no carrinho.`,
  semValor: "A ordem não tem itens com valor para cobrar",
  noCarrinho: (n: string) => `Ordem ${n} no carrinho`,
  naoAbriu: "Não deu para abrir a ordem de serviço. Tente de novo.",
  vendaPresa: "Termine a venda que está aberta no Caixa antes de cobrar a ordem.",
  perguntaTitulo: "Já tem uma venda começada",
  perguntaTexto: (n: string) => `Para cobrar a ordem ${n}, o Caixa precisa limpar a venda que está aberta. Os itens dela saem do carrinho.`,
  limpar: "Limpar e cobrar a ordem",
  ficar: "Ficar na venda",
};

type Params = {
  /** `ordem` cru de useLocalSearchParams. */
  ordemParam: unknown;
  companyId: string | null | undefined;
  /** Oficina com Ordem de Serviço ligada. */
  ligado: boolean;
  /** Catálogo carregado e nenhuma venda sendo gravada. */
  pronto: boolean;
  /** Condicional ou mudança à mão no Caixa: não se mistura com ordem. */
  vendaPresa: boolean;
  temVenda: boolean;
  ordensNoCarrinho: string[];
  limpar: () => void;
  selectCustomer: (id: string | null, name: string | null, phone?: string | null) => void;
  lancar: (osId: string, itens: LinhaParaOCarrinho[]) => void;
};

export function useOrdemNoCaixa(p: Params) {
  const qc = useQueryClient();
  const osId = valorDoLink(p.ordemParam) || null;
  const limparEndereco = useLimparEndereco("ordem");
  const pedida = useRef<string | null>(null);
  const [resposta, setResposta] = useState<RespostaDaOs | null>(null);
  const [perguntando, setPerguntando] = useState(false);
  const { companyId, ligado, pronto } = p;

  function terminar() {
    setResposta(null);
    setPerguntando(false);
    limparEndereco();
  }

  useEffect(() => {
    if (!osId) { pedida.current = null; setResposta(null); setPerguntando(false); return; }
    if (!ligado || !companyId || pedida.current === osId) return;
    pedida.current = osId;
    let vivo = true;
    let terminou = false;
    qc.fetchQuery({ queryKey: ["service-order", companyId, osId], queryFn: () => serviceOrdersApi.get(companyId, osId), staleTime: 0 })
      .then((r) => { if (!vivo) return; terminou = true; setResposta(r); })
      .catch((err: any) => {
        if (!vivo) return;
        terminou = true;
        toast.error(err?.data?.error || TEXTOS_DA_ORDEM_NO_CAIXA.naoAbriu);
        terminar();
      });
    return () => { vivo = false; if (!terminou) pedida.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [osId, ligado, companyId]);

  function lancar(r: RespostaDaOs) {
    const os = r.order;
    // Venda nova sempre: a tela final da anterior e o cliente dela saem.
    p.limpar();
    p.selectCustomer(os.customer_id, os.customer_name || null, os.customer_phone || null);
    p.lancar(os.id, linhasDoCarrinho(r.caixa?.itens));
    toast.success(TEXTOS_DA_ORDEM_NO_CAIXA.noCarrinho(String(os.os_number ?? "")));
    terminar();
  }

  // Roda num render depois da resposta: o carrinho recuperado já está aqui.
  useEffect(() => {
    if (!resposta || !pronto || perguntando) return;
    const os = resposta.order;
    const n = String(os.os_number ?? "");
    const T = TEXTOS_DA_ORDEM_NO_CAIXA;
    const recusa = os.sale_id ? T.jaCobrada(n)
      : os.status !== "pronta" ? T.naoEstaPronta(n)
      : p.ordensNoCarrinho.includes(os.id) ? T.jaNoCarrinho(n)
      : linhasDoCarrinho(resposta.caixa?.itens).length === 0 ? T.semValor
      : p.vendaPresa ? T.vendaPresa
      : null;
    if (recusa) { toast.info(recusa); terminar(); return; }
    if (p.temVenda) { setPerguntando(true); return; }
    lancar(resposta);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resposta, pronto, perguntando]);

  return {
    pergunta: perguntando && resposta ? { numero: String(resposta.order.os_number ?? "") } : null,
    confirmar: () => { if (resposta) lancar(resposta); },
    ficar: terminar,
  };
}
