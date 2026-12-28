// ============================================================
// AURA. — Nota com cores e tamanhos: a conferência viva (28/12/2026)
//
// Monta a conferência da nota (jeito do fornecedor + produtos da loja + as
// grades que faltam) e guarda o que a pessoa muda. Uma vez montada, produto
// recarregado em segundo plano não a refaz: refazer apagaria as mudanças.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { companiesApi } from "@/services/api";
import type { NotaLida } from "../lerNota";
import { agruparNota, comAsGrades, gradeDaResposta, produtosSemGradeLida } from "./agrupar";
import { editar } from "./editar";
import { buscarLeitura } from "./leituraDoFornecedor";
import { TM } from "./textosModelos";
import { semOsErrosDaAcao, textoDaAcao } from "./vistaModelos";
import type { AcaoDoModelo, ConferenciaPorModelo, ErroNoModelo, ProdutoComGrade, VarianteDaLoja } from "./tipos";

type Entrada = {
  /** Pode montar (ou refazer). Gravando ou gravada, a conferência fica como está. */
  ativo: boolean;
  companyId: string;
  nota: NotaLida | null;
  /** Nota e fornecedor: mudou um dos dois, outra conferência. */
  chave: string;
  produtos: ProdutoComGrade[];
  codigos: Record<string, string> | null;
  /** Os códigos do fornecedor ainda estão chegando. */
  esperando: boolean;
  fornecedor: string;
};

export type AvisoDaMudanca = { texto: string; n: number } | null;
const DE_CADA_VEZ = 4;

export function useConferenciaPorModelo({ ativo, companyId, nota, chave, produtos, codigos, esperando, fornecedor }: Entrada) {
  const [estado, setEstado] = useState<{ chave: string; conf: ConferenciaPorModelo } | null>(null);
  const [falhou, setFalhou] = useState<string | null>(null);
  const [vez, setVez] = useState(0);
  const [aviso, setAviso] = useState<AvisoDaMudanca>(null);
  const [erros, setErros] = useState<ErroNoModelo[]>([]);
  const conf = estado && estado.chave === chave ? estado.conf : null;
  const confRef = useRef<ConferenciaPorModelo | null>(null);
  confRef.current = conf;
  const chaveRef = useRef(chave);
  chaveRef.current = chave;
  const vivo = useRef({ nota, produtos, codigos, fornecedor });
  vivo.current = { nota, produtos, codigos, fornecedor };
  // Grades já buscadas nesta loja e o jeito do fornecedor desta chave.
  const grades = useRef<Record<string, VarianteDaLoja[]>>({});
  const montadaCom = useRef("");

  const buscarGrades = useCallback(async (ids: string[]) => {
    const faltam = ids.filter((id) => !grades.current[id]);
    for (let i = 0; i < faltam.length; i += DE_CADA_VEZ) {
      await Promise.all(faltam.slice(i, i + DE_CADA_VEZ).map(async (id) => {
        const r: any = await companiesApi.variants(companyId, id);
        grades.current[id] = gradeDaResposta(r && r.variants);
      }));
    }
  }, [companyId]);

  useEffect(() => { grades.current = {}; }, [companyId]);

  // Produtos que chegaram depois (lista ainda carregando): refaz só enquanto
  // ninguém mudou nada.
  const quantos = produtos.length;
  const intocada = !conf || conf.historico.passos.length === 0;
  const precisa = ativo && !!nota && !esperando && intocada && montadaCom.current !== chave + "#" + quantos;

  useEffect(() => {
    if (!precisa) return;
    let morto = false;
    (async () => {
      setFalhou(null);
      const v = vivo.current;
      const n = v.nota!;
      const regras = await buscarLeitura(companyId, n.emitente.cnpj);
      if (morto) return;
      const opcoes = { codigos: v.codigos, totalDosProdutos: n.totalDosProdutos };
      try {
        let c = agruparNota(n.itens, comAsGrades(v.produtos, grades.current), regras, opcoes);
        const ids = produtosSemGradeLida(c);
        if (ids.length) {
          await buscarGrades(ids);
          if (morto) return;
          c = agruparNota(n.itens, comAsGrades(v.produtos, grades.current), regras, opcoes);
        }
        // Alguém mudou algo enquanto a lista nova chegava: fica o que está na tela.
        if (confRef.current && confRef.current.historico.passos.length) return;
        montadaCom.current = chave + "#" + v.produtos.length;
        setEstado({ chave, conf: c });
        setErros([]);
        setAviso(null);
      } catch {
        if (!morto) setFalhou(chave);
      }
    })();
    return () => { morto = true; };
  }, [precisa, chave, companyId, buscarGrades, vez, quantos]);

  const aplicar = useCallback((base: ConferenciaPorModelo, acao: AcaoDoModelo) => {
    const depois = editar(base, acao);
    const mudou = depois !== base;
    if (mudou) {
      confRef.current = depois;
      setEstado({ chave: chaveRef.current, conf: depois });
      setErros((es) => semOsErrosDaAcao(es, acao));
    }
    if (mudou || acao.tipo === "aplicarMargem") {
      setAviso((a) => ({ texto: textoDaAcao(acao, base, depois, vivo.current.fornecedor), n: (a ? a.n : 0) + 1 }));
    }
  }, []);

  const mudar = useCallback((acao: AcaoDoModelo) => {
    const base = confRef.current;
    if (!base) return;
    if (acao.tipo === "ligarAoProduto" && acao.produtoId) {
      const id = acao.produtoId;
      const p = base.fonte.indice.porId.get(id) as ProdutoComGrade | undefined;
      if (p && p.has_variants && !p.grade) {
        const daVez = chaveRef.current;
        buscarGrades([id]).then(() => {
          const agora = confRef.current;
          if (!agora || chaveRef.current !== daVez) return;
          const porId = new Map(agora.fonte.indice.porId);
          porId.set(id, { ...p, grade: grades.current[id] } as ProdutoComGrade);
          aplicar({ ...agora, fonte: { ...agora.fonte, indice: { ...agora.fonte.indice, porId } } }, acao);
        }).catch(() => setAviso((a) => ({ texto: TM.gradeNaoVeio, n: (a ? a.n : 0) + 1 })));
        return;
      }
    }
    aplicar(base, acao);
  }, [aplicar, buscarGrades]);

  const zerar = useCallback(() => {
    setEstado(null); setFalhou(null); setAviso(null); setErros([]);
    montadaCom.current = "";
    grades.current = {};
  }, []);

  return {
    conf, falhou: ativo && falhou === chave && !conf, tentar: () => setVez((x) => x + 1),
    aviso, erros, setErros, mudar, zerar,
  };
}
