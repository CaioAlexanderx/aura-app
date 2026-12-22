// ============================================================
// AURA. — Vale-presente no Caixa (22/12/2026)
//
// Liga o carrinho (hooks/useCart: vales à venda e vales lidos) ao servidor:
// consulta o código, guarda o aviso quando o vale não está em ordem e entrega
// à tela o que mostrar. As regras puras moram em utils/valePresente.ts.
//
// O vale lido fica com a venda mesmo com o carrinho vazio (é também a
// consulta de saldo) e se aplica sozinho no primeiro item: quem calcula o
// quanto é o useCart, a cada render.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { valePresenteApi } from "@/services/valePresenteApi";
import {
  avisoDoErro, normalizarCodigoDoVale, quantoUsar, valePresenteVencido,
  type AvisoDoVale, type ValeEmUso, type ValePresente,
} from "@/utils/valePresente";

/** Onde o aviso aparece: no carrinho, ou dentro do painel "Usar um vale". */
export type AvisoNoCaixa = AvisoDoVale & { noPainel: boolean };

export type ValeLidoNaTela = {
  codigo: string;
  saldo: number;
  paraQuem: string | null;
  validoAte: string;
  usado: number;
  maximo: number;
};

/** "lido" = entrou na venda; "aviso" = vencido ou recusado (ver `aviso`). */
export type ResultadoDaLeitura = "lido" | "aviso" | "nada";

export type OpcoesDoVale = {
  companyId: string | null | undefined;
  /** Uma loja aberta, fora do modo demonstrativo. */
  ligado: boolean;
  valesLidos: ValeEmUso[];
  setValesLidos: (f: (prev: ValeEmUso[]) => ValeEmUso[]) => void;
  usadoDeCadaVale: number[];
  /** Produtos e frete ainda sem pagamento, depois do crédito e dos vales. */
  faltaDosProdutos: number;
};

const mesmo = (a: string, b: string) => normalizarCodigoDoVale(a) === normalizarCodigoDoVale(b);

export function useValeNoCaixa(p: OpcoesDoVale) {
  const [aviso, setAviso] = useState<AvisoNoCaixa | null>(null);
  const [consultando, setConsultando] = useState(false);
  const vivo = useRef(p);
  vivo.current = p;
  // Trocar de loja ou começar outra venda no meio de uma consulta: a resposta
  // não vale mais. Dois bipes seguidos valem os dois.
  const geracao = useRef(0);
  const reiniciar = useCallback(() => { geracao.current++; setAviso(null); setConsultando(false); }, []);
  useEffect(() => { reiniciar(); }, [p.companyId, reiniciar]);

  const entrar = useCallback((vale: ValePresente, aceitarVencido: boolean) => {
    vivo.current.setValesLidos((prev) => [
      ...prev.filter((v) => !mesmo(v.vale.codigo, vale.codigo)),
      { vale, pedido: null, aceitarVencido },
    ]);
    setAviso(null);
  }, []);

  /** Lê um código (bipe ou digitação). `seNaoExistir: "calado"` devolve
   *  "nada" sem aviso quando o código não é um vale desta loja. */
  const ler = useCallback(async (codigo: string, opts?: { noPainel?: boolean; seNaoExistir?: "calado" }): Promise<ResultadoDaLeitura> => {
    const { companyId, ligado } = vivo.current;
    const noPainel = !!(opts && opts.noPainel);
    if (!ligado || !companyId) return "nada";
    // Nem parece um código: não gasta uma tentativa no servidor.
    if (!normalizarCodigoDoVale(codigo)) {
      if (opts && opts.seNaoExistir === "calado") return "nada";
      setAviso({ tipo: "nao_encontrado", noPainel });
      return "aviso";
    }
    const este = geracao.current;
    setConsultando(true);
    setAviso(null);
    try {
      const vale = await valePresenteApi.consultar(companyId, codigo);
      if (este !== geracao.current) return "nada";
      if (valePresenteVencido(vale)) {
        const jaAceito = vivo.current.valesLidos.some((v) => v.aceitarVencido && mesmo(v.vale.codigo, vale.codigo));
        if (!jaAceito) { setAviso({ tipo: "vencido", vale, noPainel }); return "aviso"; }
        entrar(vale, true);
        return "lido";
      }
      entrar(vale, false);
      return "lido";
    } catch (err: any) {
      if (este !== geracao.current) return "nada";
      const a = avisoDoErro(err);
      if (opts && opts.seNaoExistir === "calado" && (a.tipo === "nao_encontrado" || a.tipo === "sem_internet" || a.tipo === "erro")) return "nada";
      setAviso({ ...a, noPainel } as AvisoNoCaixa);
      return "aviso";
    } finally {
      if (este === geracao.current) setConsultando(false);
    }
  }, [entrar]);

  /** "Aceitar mesmo assim": o vencido entra na venda. */
  const aceitar = useCallback(() => {
    if (aviso && aviso.tipo === "vencido") entrar(aviso.vale, true);
  }, [aviso, entrar]);

  const fecharAviso = useCallback(() => setAviso(null), []);

  const tirar = useCallback((codigo: string) => {
    vivo.current.setValesLidos((prev) => prev.filter((v) => !mesmo(v.vale.codigo, codigo)));
  }, []);

  /** "Quanto usar": o máximo volta a acompanhar o carrinho. */
  const mudar = useCallback((codigo: string, valor: number, maximo: number) => {
    vivo.current.setValesLidos((prev) => prev.map((v) => mesmo(v.vale.codigo, codigo)
      ? { ...v, pedido: valor >= maximo - 0.005 ? null : Math.max(0, valor) }
      : v));
  }, []);

  /** A venda foi recusada por causa de um vale: lê todos de novo. O que não
   *  serve mais sai com o aviso; o saldo dos outros se atualiza. */
  const conferirDeNovo = useCallback(async () => {
    const { companyId, valesLidos, setValesLidos } = vivo.current;
    if (!companyId) return;
    const este = geracao.current;
    for (const lido of valesLidos) {
      try {
        const vale = await valePresenteApi.consultar(companyId, lido.vale.codigo);
        if (este !== geracao.current) return;
        if (valePresenteVencido(vale) && !lido.aceitarVencido) {
          tirar(vale.codigo);
          setAviso({ tipo: "vencido", vale, noPainel: false });
        } else {
          setValesLidos((prev) => prev.map((v) => (mesmo(v.vale.codigo, vale.codigo) ? { ...v, vale } : v)));
        }
      } catch (err: any) {
        if (este !== geracao.current) return;
        const a = avisoDoErro(err);
        // Sem resposta agora: o vale fica como está; a venda confere de novo.
        if (a.tipo === "sem_internet" || a.tipo === "erro") continue;
        tirar(lido.vale.codigo);
        setAviso({ ...a, noPainel: false } as AvisoNoCaixa);
      }
    }
  }, [tirar]);

  const lidos: ValeLidoNaTela[] = p.valesLidos.map((v, i) => {
    const usado = p.usadoDeCadaVale[i] || 0;
    return {
      codigo: v.vale.codigo, saldo: v.vale.saldo, paraQuem: v.vale.para_quem, validoAte: v.vale.valido_ate,
      usado, maximo: quantoUsar(v.vale.saldo, p.faltaDosProdutos + usado),
    };
  });

  return { aviso, consultando, lidos, ler, aceitar, fecharAviso, tirar, mudar, conferirDeNovo, reiniciar };
}
