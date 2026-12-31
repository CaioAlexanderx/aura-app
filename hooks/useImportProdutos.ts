// ============================================================
// AURA. — Importação de produtos por planilha: prévia -> gravar -> relatório
//
// QA de 23/09/2026: escolher o arquivo já gravava os produtos, sem prévia
// nem confirmação, e o relatório era um toast de 3 s com texto errado.
// Agora:
//   1. "lendo"      — lê a planilha (aba/cabeçalho como antes, em
//                     utils/importPlanilha) e chama o import com
//                     dry_run:true, que NÃO grava (Aura-backend#739);
//   2. "conferindo" — ImportPlanilhaModal mostra o que vai entrar, o que
//                     fica de fora e por quê. Nada grava aqui;
//   3. "gravando"   — só depois do toque em "Importar N produtos";
//   4. "pronto"     — o mesmo modal vira o relatório e fica aberto até o
//                     lojista fechar (com a lista das linhas que não
//                     entraram para baixar).
//
// 15/12/2026 (variações no nome): loja de roupa que cadastra cada cor/
// tamanho como um produto ("BODY ... M 120722 BAUNILHA"). Depois da prévia,
// utils/variacoesPeloNome sugere grupos do mesmo modelo. NADA muda sem a
// lojista marcar e tocar em "Juntar": aí as linhas marcadas ganham Nome do
// modelo + Cor + Tamanho, a prévia é refeita (dry_run, mesmo backend do
// b-import-grade) e o Importar grava exatamente essas linhas. Marcou ou
// corrigiu algo depois de juntar: Importar espera um novo "Juntar".
//
// Multi-CNPJ: a importação é sempre da empresa selecionada (company.id),
// como antes. No consolidado o Estoque mostra a visão agregada e não tem
// botão de importar.
// ============================================================
import { useCallback, useRef, useState } from "react";
import { Platform } from "react-native";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { BASE_URL } from "@/services/api";
import { downloadCSV } from "@/utils/csv";
import { lerLinhasDaMatriz } from "@/utils/importPlanilha";
import {
  gerarCsvProblemas,
  montarResultadoImport,
  montarResumoImport,
  type ContextoLeitura,
  type RespostaImport,
  type ResultadoImport,
  type ResumoImport,
} from "@/utils/importPrevia";
import { ACEITA_PLANILHA, lerArquivoPlanilha, MAX_FILE_SIZE, MAX_ROWS, PLANILHA_ILEGIVEL } from "@/hooks/useServerImport";
// 20/11/2026 (A2, D14): em quais lojas o lote entra. Com 1 loja (ou sem o
// campo), o corpo do import é o de hoje, byte a byte.
import { useLojasDoLote } from "@/hooks/useLojasDoLote";
import {
  aplicarVariacoes,
  assinaturaDosGrupos,
  gruposEscolhidos,
  linhasParaOMotor,
  sugerirVariacoes,
  type EdicaoDoGrupo,
  type GrupoSugerido,
} from "@/utils/variacoesPeloNome";
import { porLojaDaResposta, type PorLojaDoLote } from "@/components/screens/estoque/item-form/lojasDoCadastro";

export type FaseImport = "fechado" | "lendo" | "conferindo" | "gravando" | "pronto";

// Deixa o navegador pintar o "carregando" antes da leitura do .xlsx, que
// roda na thread da tela.
function proximoQuadro(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 30));
}

export function useImportProdutos(onComplete?: (resultado: ResultadoImport) => void) {
  const { company, token } = useAuthStore();
  const [fase, setFase] = useState<FaseImport>("fechado");
  const [resumo, setResumo] = useState<ResumoImport | null>(null);
  const [resultado, setResultado] = useState<ResultadoImport | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [porLoja, setPorLoja] = useState<PorLojaDoLote[]>([]);
  const lojas = useLojasDoLote(company?.id, fase !== "fechado");
  const rowsRef = useRef<Record<string, string>[]>([]);
  // Variações no nome: a planilha como veio, o mapa da 1ª prévia e o que
  // a lojista marcou/corrigiu.
  const originaisRef = useRef<Record<string, string>[]>([]);
  const mapaOriginalRef = useRef<Record<string, string>>({});
  const [grupos, setGrupos] = useState<GrupoSugerido[]>([]);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [edicoes, setEdicoes] = useState<Record<string, EdicaoDoGrupo>>({});
  const [aplicada, setAplicada] = useState<string>(assinaturaDosGrupos([]));
  const [juntando, setJuntando] = useState(false);
  const ctxRef = useRef<ContextoLeitura | null>(null);
  // Cada leitura ganha um número; se o lojista cancelar enquanto a prévia
  // roda, a resposta que chegar depois é descartada.
  const tentativaRef = useRef(0);

  const reset = useCallback(() => {
    tentativaRef.current += 1;
    rowsRef.current = [];
    originaisRef.current = [];
    mapaOriginalRef.current = {};
    ctxRef.current = null;
    setGrupos([]);
    setMarcados([]);
    setEdicoes({});
    setAplicada(assinaturaDosGrupos([]));
    setJuntando(false);
    setResumo(null);
    setResultado(null);
    setErro(null);
    setNomeArquivo(null);
    setPorLoja([]);
    setFase("fechado");
  }, []);

  async function postar(corpo: Record<string, unknown>): Promise<RespostaImport> {
    const res = await fetch(`${BASE_URL}/companies/${company!.id}/products/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(corpo),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as any)?.error || `Erro ${res.status}`);
    return data as RespostaImport;
  }

  async function prepararPrevia(file: File) {
    const minha = ++tentativaRef.current;
    const ainda = () => tentativaRef.current === minha;
    setNomeArquivo(file.name);
    setResumo(null);
    setResultado(null);
    setErro(null);
    setFase("lendo");
    await proximoQuadro();

    let leitura;
    try {
      leitura = await lerArquivoPlanilha(file);
    } catch {
      if (!ainda()) return;
      toast.error(PLANILHA_ILEGIVEL);
      reset();
      return;
    }
    if (!ainda()) return;

    const lidas = lerLinhasDaMatriz(leitura.matrix, leitura.linhaDoArquivo);
    if (lidas.rows.length === 0) {
      toast.error("Não encontramos produtos nessa planilha. Confira se ela tem uma linha com os nomes das colunas (NOME, PREÇO…).");
      reset();
      return;
    }
    if (lidas.rows.length > MAX_ROWS) {
      toast.error(`A planilha tem ${lidas.rows.length} linhas; o máximo por importação é ${MAX_ROWS}. Divida em partes menores.`);
      reset();
      return;
    }

    const ctx: ContextoLeitura = {
      nomeAba: leitura.nomeAba || null,
      abaNaoEaPrimeira: !!leitura.nomeAba && leitura.primeiraAba === false,
      nomeArquivo: file.name,
      cabecalho: lidas.cabecalho,
      linhas: lidas.linhas,
      linhaCabecalho: lidas.linhaCabecalho,
      rows: lidas.rows,
    };

    try {
      const resp = await postar({ rows: lidas.rows, dry_run: true });
      if (!ainda()) return;
      rowsRef.current = lidas.rows;
      originaisRef.current = lidas.rows;
      ctxRef.current = ctx;
      const r = montarResumoImport(resp, ctx);
      mapaOriginalRef.current = r.mapaColunas;
      // Só sugere; não muda nada sem a lojista marcar.
      try {
        const { elegiveis, todas } = linhasParaOMotor(lidas.rows, r.mapaColunas, resp);
        setGrupos(elegiveis.length >= 2 ? sugerirVariacoes(elegiveis, todas) : []);
      } catch {
        setGrupos([]);
      }
      setResumo(r);
      setFase("conferindo");
    } catch (e: any) {
      if (!ainda()) return;
      toast.error(e?.message || "Não conseguimos conferir a planilha. Tente de novo.");
      reset();
    }
  }

  function escolherArquivo() {
    if (Platform.OS !== "web") {
      toast.error("A importação de planilha funciona no navegador do computador.");
      return;
    }
    if (!company?.id) {
      toast.error("Sua conta não está ligada a uma empresa. Fale com o suporte.");
      return;
    }
    if (!token) return;
    if (fase === "lendo" || fase === "gravando") return;

    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACEITA_PLANILHA;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > MAX_FILE_SIZE) { toast.error("Arquivo muito grande (máximo 5 MB)."); return; }
      void prepararPrevia(file);
    };
    input.click();
  }

  const escolhidos = gruposEscolhidos(grupos, marcados, edicoes);
  const assinaturaAtual = assinaturaDosGrupos(escolhidos);
  /** Marcou/corrigiu algo que a prévia ainda não mostra. */
  const variacoesPendentes = assinaturaAtual !== aplicada;

  /** "Juntar grupos marcados": refaz a prévia (sem gravar) com as linhas juntadas. */
  async function juntarVariacoes() {
    if (fase !== "conferindo" || !ctxRef.current || juntando) return;
    const minha = tentativaRef.current;
    const alvo = assinaturaAtual;
    const { rows, mapa } = aplicarVariacoes(originaisRef.current, mapaOriginalRef.current, escolhidos);
    setErro(null);
    setJuntando(true);
    try {
      const resp = await postar({
        rows,
        dry_run: true,
        ...(Object.keys(mapa).length > 0 ? { column_map: mapa } : {}),
      });
      if (tentativaRef.current !== minha) return;
      const ctx = { ...ctxRef.current, rows };
      ctxRef.current = ctx;
      rowsRef.current = rows;
      setResumo(montarResumoImport(resp, ctx));
      setAplicada(alvo);
    } catch (e: any) {
      if (tentativaRef.current !== minha) return;
      setErro(e?.message || "Não conseguimos juntar as variações. Nada foi gravado; tente de novo.");
    } finally {
      if (tentativaRef.current === minha) setJuntando(false);
    }
  }

  function alternarGrupo(id: string) {
    setMarcados(m => (m.includes(id) ? m.filter(x => x !== id) : [...m, id]));
  }
  function marcarTodos() {
    setMarcados(grupos.map(g => g.id));
  }
  function editarModelo(id: string, modelo: string) {
    setEdicoes(e => ({ ...e, [id]: { ...e[id], modelo } }));
  }
  function editarLinha(id: string, index: number, campo: "cor" | "tamanho", valor: string) {
    setEdicoes(e => {
      const g = e[id] || {};
      const ls = { ...(g.linhas || {}) };
      ls[index] = { ...ls[index], [campo]: valor };
      return { ...e, [id]: { ...g, linhas: ls } };
    });
  }

  async function importar() {
    if (fase !== "conferindo" || !resumo || !ctxRef.current) return;
    // O que vai gravar tem de ser o que a prévia mostrou.
    if (variacoesPendentes || juntando) return;
    if (resumo.aImportar <= 0) return;
    const minha = tentativaRef.current;
    setErro(null);
    setFase("gravando");
    // A2: só com 2 ou mais lojas escolhidas; senão nem a chave vai.
    const nasLojas = lojas.corpo(true);
    try {
      const resp = await postar({
        rows: rowsRef.current,
        // O mapa que a prévia mostrou — grava exatamente o que foi conferido.
        ...(Object.keys(resumo.mapaColunas).length > 0 ? { column_map: resumo.mapaColunas } : {}),
        ...(nasLojas ? nasLojas : {}),
      });
      if (tentativaRef.current !== minha) return;
      setPorLoja(nasLojas ? porLojaDaResposta(resp) : []);
      const r = montarResultadoImport(resp, resumo, ctxRef.current);
      setResultado(r);
      setFase("pronto");
      toast.success(r.gravados === 1 ? "1 produto importado" : `${r.gravados} produtos importados`);
      onComplete?.(r);
    } catch (e: any) {
      if (tentativaRef.current !== minha) return;
      setErro(e?.message || "Não conseguimos gravar os produtos. Nada foi importado; tente de novo.");
      setFase("conferindo");
    }
  }

  function fechar() {
    // Gravando: o pedido já foi; fechar agora esconderia o resultado.
    if (fase === "gravando") return;
    reset();
  }

  function baixarProblemas() {
    const base = resultado || resumo;
    if (!base) return;
    const hoje = new Date().toISOString().slice(0, 10);
    downloadCSV(gerarCsvProblemas(base), `linhas-que-nao-entraram-${hoje}.csv`);
  }

  return {
    fase,
    aberto: fase !== "fechado",
    ocupado: fase === "lendo" || fase === "gravando",
    resumo,
    resultado,
    erro,
    nomeArquivo,
    lojas,
    porLoja,
    variacoes: grupos.length > 0 ? {
      grupos,
      marcados,
      edicoes,
      pendentes: variacoesPendentes,
      juntando,
      juntados: aplicada === assinaturaDosGrupos([]) ? 0 : (JSON.parse(aplicada) as unknown[]).length,
      alternar: alternarGrupo,
      marcarTodos,
      editarModelo,
      editarLinha,
      juntar: juntarVariacoes,
    } : null,
    escolherArquivo,
    importar,
    fechar,
    baixarProblemas,
  };
}

export type ImportProdutosController = ReturnType<typeof useImportProdutos>;
export type VariacoesDaImportacao = NonNullable<ImportProdutosController["variacoes"]>;
