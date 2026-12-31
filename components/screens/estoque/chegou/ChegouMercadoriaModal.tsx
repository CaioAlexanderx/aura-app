// ============================================================
// AURA. — Estoque · "Chegou mercadoria" (shell do wizard)
//
// Estimativa p-171, Fase 3. Mockup aprovado: estoque-portas-mockup-17-11.html,
// parte 4. Padrão TrocaModal (DNA canônica de wizards, armadilha 5 do
// CLAUDE.md): cabeçalho com ícone, título e a loja que recebe; barra de
// quatro passos (no celular, "Passo n de 4"); corpo; rodapé com a frase da
// situação à esquerda e as ações à direita. Esc fecha pelo mesmo caminho do X.
//
// Abre por WebPortal (memória app#917: overlay dentro do shell fica preso no
// z-index do react-native-web).
//
// A `idempotency_key` nasce UMA vez ao abrir (como na TrocaModal) e vai no
// POST /products/stock-receipts do A7 (Aura-backend#1056): a mesma chave
// chegando de novo devolve o resultado guardado e não soma nada.
//
// A entrada é sempre de uma loja só (company.id). O wizard não abre no
// consolidado: quem decide é a porta (A8), que fica para depois. Nesta leva
// (A1–A4a) o wizard existe no código e não tem porta: ninguém o vê.
//
// Cards: A1 (shell + passo 1), A2 (novo fornecedor dentro do passo),
// A3 (passo 2), A4a e A4b (passo 3, conferência), A5 (passo 3, digitar),
// A6 (planilha, que cai na mesma conferência) e A7 (gravar e Pronto).
//
// A7: "Dar entrada" grava pelo POST /products/stock-receipts com a chave
// desta abertura (gravarEntrada.ts): divide acima de 300 linhas, repete com a
// MESMA chave quando a resposta não chega, e a parte que já entrou não soma
// em dobro ao tentar de novo. Desvio do Matcon (pendência 4): com
// matcon_enabled, a nota abre o DanfeImportModal de hoje, sem mudança.
//
// Fase 4 (F1, F2): a tela de Fornecedores abre o wizard já no passo 2 com o
// fornecedor escolhido (`inicio`), e "Importar a lista deste fornecedor"
// chega com a Planilha marcada. Fornecedor que só existe na nota abre o
// passo 1 com "Novo fornecedor" preenchido. A planilha SEM a coluna de
// quantidade, com fornecedor, entra no modo só ligar (pendência 7): liga os
// produtos ao fornecedor com o custo dela e não mexe no estoque
// (ligarAoFornecedor.ts). Essas portas ficam atrás de
// FORNECEDORES_ABREM_O_CHEGOU (portaDoChegou.ts), desligada até o A8.
//
// 28/12/2026 (nota com cores e tamanhos): a nota em XML passa pelo passo por
// modelo (modelos/PassoModelos), com conferência, rodapé e Pronto próprios.
// Planilha, lista digitada, "só ligar" e a Ótica seguem no Passo3Conferir; o
// Matcon segue no DanfeImportModal. A casca (cabeçalho e barra de passos) é a
// do mockup aprovado em 28/12, em todos os passos.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Platform, Dimensions, ActivityIndicator } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { WebPortal } from "@/components/WebPortal";
import { FornecedorFormSheet } from "@/components/fornecedores/FornecedorFormSheet";
import { suppliersApi, type Supplier } from "@/services/suppliersApi";
import { dialogoAbertoNaTela } from "@/hooks/useAtalhosDoCaixa";
import { FORM_VAZIO, type FormFornecedor } from "@/utils/fornecedoresUtil";
import { estoqueEntradasApi } from "@/services/estoqueEntradasApi";
import { companiesApi } from "@/services/api";
import { toast } from "@/components/Toast";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { useLoteValidade } from "@/hooks/useLoteValidade";
import { readMatconSettings } from "@/constants/matcon";
import { DanfeImportModal } from "@/components/screens/estoque/DanfeImportModal";
import type { Product } from "@/components/screens/estoque/types";
import { TEXTOS_CHEGOU as T } from "./textosChegou";
import { TM } from "./modelos/textosModelos";
import { C, SERIFA, useEstiloDosModelos } from "./modelos/visualModelos";
import { Marcador, Recado, Traco } from "./modelos/pecas";
import { PassoModelos } from "./modelos/PassoModelos";
import { RodapeDosModelos, travaDosModelos } from "./modelos/RodapeDosModelos";
import { ProntoDosModelos } from "./modelos/ProntoDosModelos";
import { useConferenciaPorModelo } from "./modelos/useConferenciaPorModelo";
import { mexeNaLoja, quantosNovos } from "./modelos/vistaModelos";
import { pedeGrade, recusaDeServidorAntigo, servidorEntendeGrade } from "./modelos/gradeNoServidor";
import { errosDosModelos, itensDosModelos, partesDosModelos } from "./modelos/gravarModelos";
import { regrasParaGuardar } from "./modelos/agrupar";
import { guardarLeitura } from "./modelos/leituraDoFornecedor";
import type { AcaoDoModelo, ParteDosModelos, ProdutoComGrade } from "./modelos/tipos";
import { Passo1Fornecedor } from "./Passo1Fornecedor";
import { Passo2Origem, type PerguntaDoCnpj } from "./Passo2Origem";
import { Passo3Conferir } from "./Passo3Conferir";
import { AvisoDoCustoReal } from "./AvisoDoCustoReal";
// 20/11/2026 (A2, D14, mockup d): os produtos novos também nas outras lojas.
import { useLojasDoLote } from "@/hooks/useLojasDoLote";
import { LojasDoChegou } from "../LojasDoLote";
import { porLojaDaResposta, toastDaLojaComErro } from "../item-form/lojasDoCadastro";
import { Passo4Pronto, ProntoDaLista } from "./Passo4Pronto";
import { ligarListaAoFornecedor } from "./ligarAoFornecedor";
import { productsBatchApi } from "@/services/productsBatchApi";
import { Passo3Digitar } from "./Passo3Digitar";
import { conferirDigitadas, type LinhaDigitada } from "./digitarRegras";
import { itensDaPlanilha, baixarModeloDeEntrada } from "./origemPlanilha";
import { lerArquivoPlanilha } from "@/hooks/useServerImport";
import { ACEITA_PLANILHA } from "@/utils/importPlanilha";
import {
  itensDaConferencia, resolverVariantes, montarCorpos, gravarEntrada, errosPorLinha, deveRepetir,
  resumoDoPronto, csvDosQueFaltam, type RespostaDaEntrada, type ItemDaEntrada, type ParteDaEntrada, type CabecalhoDaEntrada,
} from "./gravarEntrada";
import { lerNota, type NotaLida } from "./lerNota";
import { conflitosDeCodigo, TEXTOS_CODIGO } from "@/utils/codigoInterno";
import { errosDeCodigoInterno } from "./modelos/codigosInternos";
import { escolherArquivo, lerTextoDoArquivo, ACEITA_NOTA } from "./escolherArquivo";
import {
  novaChaveDaEntrada, conferirEmitente, nomeDaEscolha, consultaDaNota, entradaAnteriorDaNota,
  indexarProdutos, conferirLinha, resumirConferencia, motivoDoRodape, decisaoDeNovo, diaMes, algumLoteComErro,
  aplicarMargemAosNovos, seguirOCusto, MARGEM_PADRAO_DOS_NOVOS, marcarRepetidasDaLista, itensParaLigar,
  type EscolhaDoFornecedor, type FornecedorDaLista, type DecisaoDaLinha, type AjusteDaLinha, type ItemParaConferir,
} from "./chegouRegras";

type Passo = 1 | 2 | 3 | 4;

/**
 * F1/F2: de onde a tela de Fornecedores abre o wizard.
 * - fornecedor: passo 2 com ele escolhido; `planilha` marca a Planilha
 *   ("Importar a lista deste fornecedor");
 * - novo_fornecedor: fornecedor que só existe na nota; passo 1 com o
 *   "Novo fornecedor" já preenchido (CNPJ, nome, telefone).
 */
export type InicioDoChegou =
  | { tipo: "fornecedor"; fornecedor: FornecedorDaLista; planilha?: boolean }
  | { tipo: "novo_fornecedor"; inicial: FormFornecedor };

type Props = {
  visible: boolean;
  companyId: string;
  /** Nome da loja que recebe ("Entrada na loja [loja]"). */
  lojaNome?: string | null;
  /** Produtos da loja (useProducts), para a conferência do passo 3. */
  products: Product[];
  /** Quem não vê custo dá entrada sem custo (o backend também corta). */
  semCusto: boolean;
  onClose: () => void;
  /** A7: a entrada gravou (inteira ou em parte). */
  onFeito?: (respostas: RespostaDaEntrada[]) => void;
  /** A7: "Ver os produtos novos" (ids cadastrados agora). Sem a prop, o botão some. */
  onVerNovos?: (ids: string[]) => void;
  /** F1/F2: abrir já com o fornecedor (vale a cada abertura). */
  inicio?: InicioDoChegou | null;
};

const IS_WEB = Platform.OS === "web";

// Mesma régua do ItemFormModal: no web, a largura da janela (o
// useWindowDimensions do RNW não acompanha o jsdom dos testes).
function useLarguraDaJanela(): number {
  const [w, setW] = useState(
    IS_WEB && typeof window !== "undefined" ? window.innerWidth : Dimensions.get("window").width,
  );
  useEffect(() => {
    if (!IS_WEB || typeof window === "undefined") return;
    const h = () => setW(window.innerWidth);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return w;
}

export function ChegouMercadoriaModal({ visible, companyId, lojaNome, products, semCusto, onClose, onFeito, onVerNovos, inicio }: Props) {
  const estreito = useLarguraDaJanela() < 640;
  const qc = useQueryClient();

  const [passo, setPasso] = useState<Passo>(1);
  const [chave, setChave] = useState("");
  const [escolha, setEscolha] = useState<EscolhaDoFornecedor>(null);
  // Formulário "Novo fornecedor" no lugar do miolo (padrão p-167 da Troca).
  const [novoFornecedor, setNovoFornecedor] = useState<{ inicial: FormFornecedor | null } | null>(null);
  const [nota, setNota] = useState<NotaLida | null>(null);
  const [arquivoErrado, setArquivoErrado] = useState(false);
  const [lendoNota, setLendoNota] = useState(false);
  const [perguntaSair, setPerguntaSair] = useState(false);
  // Respostas do passo 2, presas à nota e ao fornecedor da hora: trocou um
  // dos dois, a pergunta volta.
  const [cnpjRespondido, setCnpjRespondido] = useState<string | null>(null);
  const [repetidaVista, setRepetidaVista] = useState<string | null>(null);
  // Passo 3: decisões e ajustes por linha (n do item), "Usar o custo médio"
  // e "Mostrar os outros n".
  const [decisoes, setDecisoes] = useState<Record<number, DecisaoDaLinha>>({});
  const [ajustes, setAjustes] = useState<Record<number, AjusteDaLinha>>({});
  const [usarMedio, setUsarMedio] = useState(true);
  const [mostrarTodas, setMostrarTodas] = useState(false);
  // A4b: margem do lote para o preço sugerido dos produtos novos.
  const [margemDosNovos, setMargemDosNovos] = useState(MARGEM_PADRAO_DOS_NOVOS);
  // A7: gravando, o que o servidor recusou por linha, as respostas, a parte
  // que não entrou e o desvio do Matcon.
  const [gravando, setGravando] = useState<{ feitos: number; total: number } | null>(null);
  const [errosDasLinhas, setErrosDasLinhas] = useState<Record<number, string>>({});
  const [respostas, setRespostas] = useState<RespostaDaEntrada[] | null>(null);
  const [falha, setFalha] = useState<{ feitos: number; total: number } | null>(null);
  const [pendentes, setPendentes] = useState<ItemDaEntrada[]>([]);
  const [danfeMatcon, setDanfeMatcon] = useState(false);
  // A5: de onde vêm os itens (a nota lida ou a lista digitada).
  const [origem, setOrigem] = useState<"nota" | "digitar" | "planilha">("nota");
  // A6: a planilha lida (ou a que não deu para ler).
  const [planilha, setPlanilha] = useState<{ nome: string; itens: ItemParaConferir[]; semQuantidade: boolean } | null>(null);
  const [planilhaIlegivel, setPlanilhaIlegivel] = useState(false);
  const [digitadas, setDigitadas] = useState<LinhaDigitada[]>([]);
  const [numeroDigitado, setNumeroDigitado] = useState("");
  // F2: "Importar a lista deste fornecedor" (Planilha marcada), os produtos
  // novos já cadastrados (não cadastra em dobro ao tentar de novo), ligando e
  // o Pronto da lista.
  const [planilhaMarcada, setPlanilhaMarcada] = useState(false);
  const [criadosDaLista, setCriadosDaLista] = useState<Record<number, string>>({});
  const [ligando, setLigando] = useState<number | null>(null);
  const [prontoDaLista, setProntoDaLista] = useState<{ jaTinha: number; cadastrados: number; naoAchados: number } | null>(null);
  // Nota por modelo: a frase do que voltou com problema.
  const [recado, setRecado] = useState<{ texto: string; antigo?: boolean } | null>(null);
  const inicioRef = useRef(inicio);
  inicioRef.current = inicio;

  useEstiloDosModelos();
  const zerarModelosRef = useRef<() => void>(() => {});

  // Zera tudo ao fechar; a chave nasce ao abrir.
  useEffect(() => {
    if (!visible) {
      setPasso(1);
      setChave("");
      setEscolha(null);
      setNovoFornecedor(null);
      setNota(null);
      setArquivoErrado(false);
      setLendoNota(false);
      setPerguntaSair(false);
      setCnpjRespondido(null);
      setRepetidaVista(null);
      setUsarMedio(true);
      setMargemDosNovos(MARGEM_PADRAO_DOS_NOVOS);
      setGravando(null);
      setErrosDasLinhas({});
      setRespostas(null);
      setFalha(null);
      setPendentes([]);
      setDanfeMatcon(false);
      setOrigem("nota");
      setPlanilha(null);
      setPlanilhaIlegivel(false);
      setDigitadas([]);
      setNumeroDigitado("");
      setPlanilhaMarcada(false);
      setCriadosDaLista({});
      setLigando(null);
      setProntoDaLista(null);
      setRecado(null);
      zerarModelosRef.current();
    } else {
      setChave(novaChaveDaEntrada());
      // F1/F2: a tela de Fornecedores já sabe quem mandou.
      const ini = inicioRef.current;
      if (ini && ini.tipo === "fornecedor") {
        setEscolha({ tipo: "existente", fornecedor: ini.fornecedor });
        setPlanilhaMarcada(!!ini.planilha);
        setPasso(2);
      } else if (ini && ini.tipo === "novo_fornecedor") {
        setNovoFornecedor({ inicial: ini.inicial });
      }
    }
  }, [visible]);

  const { data: dadosFornecedores, isLoading: carregandoFornecedores, isError: erroFornecedores } = useQuery({
    queryKey: ["suppliers", companyId],
    queryFn: () => suppliersApi.list(companyId),
    enabled: visible && !!companyId,
    staleTime: 60_000,
  });
  const fornecedores = (dadosFornecedores?.suppliers || []) as FornecedorDaLista[];
  const fornecedoresRef = useRef(fornecedores);
  fornecedoresRef.current = fornecedores;

  // Pendência 4: no Matcon a nota segue pelo DanfeImportModal (custo da nota).
  const { settings: pdvDaLoja } = usePdvSettings();
  const matcon = readMatconSettings(pdvDaLoja as any).matcon_enabled;
  const otica = (pdvDaLoja as any)?.otica_enabled === true;
  // Perfumaria, fase 1: "Lote" e "Validade" por linha, só com o controle ligado.
  const loteLigado = useLoteValidade().ligado;
  const matconRef = useRef(matcon);
  matconRef.current = matcon;

  // ── Arquivo da nota (atalho do passo 1 e origem "Nota" do passo 2) ──
  const abrirNota = useCallback(async () => {
    if (matconRef.current) { setDanfeMatcon(true); return; }
    const arquivo = await escolherArquivo(ACEITA_NOTA);
    if (!arquivo) return;
    setLendoNota(true);
    try {
      const texto = await lerTextoDoArquivo(arquivo);
      const r = lerNota(texto, arquivo.name);
      if (!r.ok) {
        setNota(null);
        setArquivoErrado(true);
      } else {
        setArquivoErrado(false);
        setNota(r.nota);
        setOrigem("nota");
        setPlanilha(null);
        setPlanilhaIlegivel(false);
        // Sem escolha ainda (atalho): a Aura ACHA pelo CNPJ. Com escolha, nunca
        // troca sozinha: o passo 2 pergunta (pendência 2).
        setEscolha((atual) => {
          if (atual !== null) return atual;
          const c = conferirEmitente(r.nota.emitente, null, fornecedoresRef.current);
          return c.tipo === "achou" ? { tipo: "existente", fornecedor: c.fornecedor } : null;
        });
      }
    } catch {
      setNota(null);
      setArquivoErrado(true);
    } finally {
      setLendoNota(false);
      setPasso((p) => (p < 2 ? 2 : p));
    }
  }, []);

  // ── A6 · planilha ──
  async function abrirPlanilha() {
    const arquivo = await escolherArquivo(ACEITA_PLANILHA);
    if (!arquivo) return;
    try {
      const leitura = await lerArquivoPlanilha(arquivo);
      const r = itensDaPlanilha(leitura.matrix);
      if (!r.ok) throw new Error("ilegivel");
      setPlanilha({ nome: arquivo.name, itens: r.itens, semQuantidade: r.semQuantidade });
      setPlanilhaIlegivel(false);
      setNota(null);
      setArquivoErrado(false);
      setOrigem("planilha");
    } catch {
      setPlanilha(null);
      setPlanilhaIlegivel(true);
    }
  }

  function escolherFornecedor(f: FornecedorDaLista) {
    setEscolha({ tipo: "existente", fornecedor: f });
  }

  function aoSalvarFornecedor(s: Supplier) {
    qc.invalidateQueries({ queryKey: ["suppliers", companyId] });
    setEscolha({ tipo: "existente", fornecedor: s as FornecedorDaLista });
    setNovoFornecedor(null);
    if (passo === 1) setPasso(2);
  }

  function aoUsarExistente(e: { id: string; name: string }) {
    const daLista = fornecedores.find((f) => f.id === e.id);
    setEscolha({ tipo: "existente", fornecedor: daLista || ({ id: e.id, name: e.name, cnpj: null } as FornecedorDaLista) });
    setNovoFornecedor(null);
    if (passo === 1) setPasso(2);
  }

  // ── Passo 2 · nota de outro CNPJ (pendência 2) e nota repetida (B3) ──
  const chaveDaNota = nota ? (nota.chave || nota.numero + "|" + (nota.emitente.cnpj || "")) : "";
  const ehPlanilha = origem === "planilha" && !!planilha;
  const chaveDaFonte = ehPlanilha ? "planilha|" + planilha!.nome + "|" + planilha!.itens.length : chaveDaNota;
  const chaveDaEscolha = escolha === null ? "nada" : escolha.tipo === "sem" ? "sem" : escolha.fornecedor.id;
  const respostaAtual = chaveDaNota + "|" + chaveDaEscolha;
  const conferencia = nota && !arquivoErrado ? conferirEmitente(nota.emitente, escolha, fornecedores) : { tipo: "ok" as const };
  // A lista chegou depois da nota (atalho do passo 1): a Aura acha pelo CNPJ.
  const achouId = conferencia.tipo === "achou" ? conferencia.fornecedor.id : null;
  useEffect(() => {
    if (conferencia.tipo === "achou") setEscolha({ tipo: "existente", fornecedor: conferencia.fornecedor });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [achouId]);
  const pergunta: PerguntaDoCnpj | null = conferencia.tipo === "perguntar" && cnpjRespondido !== respostaAtual
    ? { atual: conferencia.atual, achado: conferencia.achado }
    : null;

  const consultaNota = passo === 2 && escolha !== null && !pergunta ? consultaDaNota(nota, escolha) : null;
  const { data: dadosRepetida, isLoading: procurandoRepetida } = useQuery({
    queryKey: ["stock-receipts-nota", companyId, consultaNota?.nfe_key, consultaNota?.invoice_number, consultaNota?.supplier_id],
    queryFn: () => estoqueEntradasApi.notaJaLancada(companyId, consultaNota!),
    enabled: visible && !!consultaNota,
    staleTime: 30_000,
    retry: false,
  });
  // Consulta que falhou não trava ninguém: sem resposta, sem aviso.
  const anterior = consultaNota ? entradaAnteriorDaNota(dadosRepetida) : null;
  const repetidaPendente = !!anterior && repetidaVista !== respostaAtual;

  // ── Passo 3 · conferência (A4a) ──
  // Outra nota: decisões e ajustes da anterior não valem mais.
  useEffect(() => {
    setDecisoes({});
    setAjustes({});
    setMostrarTodas(false);
    setCriadosDaLista({});
  }, [chaveDaFonte]);
  const fornecedorId = escolha && escolha.tipo === "existente" ? escolha.fornecedor.id : null;
  // F2 (pendência 7): planilha sem quantidade + fornecedor = só ligar.
  const soLigar = ehPlanilha && !!planilha!.semQuantidade && !!fornecedorId;
  // "Só ligar" não mexe no estoque: sem lote.
  const comLote = loteLigado && !soLigar;
  const { data: dadosCodigos, isLoading: carregandoCodigos } = useQuery({
    queryKey: ["supplier-codes", companyId, fornecedorId],
    queryFn: () => estoqueEntradasApi.codigosDoFornecedor(companyId, fornecedorId!),
    enabled: visible && passo === 3 && !!fornecedorId,
    staleTime: 60_000,
    retry: false,
  });
  const codigos = fornecedorId ? (dadosCodigos?.map || null) : null;
  // 18/12/2026 (Perfumaria, fase 2): kit não recebe mercadoria; entra pelos itens dele.
  const produtosSemKit = useMemo(() => products.filter((p) => !p.kitModo), [products]);
  const indice = useMemo(() => indexarProdutos(produtosSemKit), [produtosSemKit]);
  // A nota por modelo (28/12): só a nota em XML, fora do Matcon e da Ótica.
  const porModelos = origem === "nota" && !!nota && !matcon && !otica;
  const nomeDoFornecedor = nomeDaEscolha(escolha) || (nota ? nota.emitente.nome : "") || "";
  const cnpjDaNota = nota ? String(nota.emitente.cnpj || "").replace(/\D/g, "") : "";
  const guardaOJeito = cnpjDaNota.length === 14 && !!nomeDoFornecedor;
  const modelos = useConferenciaPorModelo({
    ativo: visible && porModelos && passo === 3 && !gravando && !respostas,
    companyId, nota, chave: chaveDaNota + "|" + (fornecedorId || ""), produtos: produtosSemKit as ProdutoComGrade[],
    codigos, esperando: !!fornecedorId && carregandoCodigos, fornecedor: nomeDoFornecedor,
  });
  zerarModelosRef.current = modelos.zerar;
  const linhas = useMemo(
    () => {
      const itens = ehPlanilha ? planilha!.itens : nota && !porModelos ? nota.itens : [];
      const conferidas = itens.map((item) => conferirLinha(item, {
        indice, codigos, decisao: decisoes[item.n], ajuste: ajustes[item.n], semCusto, soLigar,
      }));
      return soLigar ? marcarRepetidasDaLista(conferidas) : conferidas;
    },
    [nota, porModelos, planilha, ehPlanilha, indice, codigos, decisoes, ajustes, semCusto, soLigar],
  );
  const resumo = useMemo(() => resumirConferencia(linhas, !ehPlanilha && nota ? nota.totalDosProdutos : null), [linhas, nota, ehPlanilha]);
  const motivo = motivoDoRodape(linhas, resumo);
  // A5: a lista digitada.
  const ehDigitar = origem === "digitar";
  const digitada = useMemo(() => conferirDigitadas(digitadas, indice.porId, semCusto, comLote), [digitadas, indice, semCusto, comLote]);
  // 30/12/2026: código interno do produto novo repetido (na nota ou na loja) trava a entrada.
  const codigosRepetidos = useMemo(() => conflitosDeCodigo(
    linhas.filter((l) => l.entra && l.decisao && l.decisao.tipo === "novo").map((l) => {
      const d = l.decisao as Extract<DecisaoDaLinha, { tipo: "novo" }>;
      return { id: String(l.item.n), codigo: d.codigoInterno, nome: d.nome.trim() || l.item.descricao };
    }),
    products,
  ), [linhas, products]);
  const errosDeCodigo = useMemo(() => (porModelos ? errosDeCodigoInterno(modelos.conf, products) : []), [porModelos, modelos.conf, products]);
  const errosDosModelosNaTela = useMemo(() => (errosDeCodigo.length ? modelos.erros.concat(errosDeCodigo) : modelos.erros), [modelos.erros, errosDeCodigo]);
  const podeDarEntrada = ehDigitar ? digitada.podeDarEntrada : resumo.podeDarEntrada && !(comLote && algumLoteComErro(linhas)) && codigosRepetidos.size === 0;
  // A2: a entrada é sempre na loja ativa; os produtos novos podem nascer
  // também nas outras lojas do grupo, sem estoque.
  const lojasDoLote = useLojasDoLote(companyId, visible);
  const novosNaEntrada = passo === 3 && !soLigar && lojasDoLote.campo.modo === "escolha"
    ? porModelos ? (modelos.conf ? quantosNovos(modelos.conf) : 0) : (ehDigitar ? digitada.itens : itensDaConferencia(linhas, semCusto, comLote)).filter((i) => !!i.novo).length
    : 0;
  const quantasEntram = ehDigitar ? digitada.itens.length : resumo.entram;

  function decidir(n: number, d: DecisaoDaLinha | null) {
    setDecisoes((atual) => {
      const novo = { ...atual };
      if (d) novo[n] = d; else delete novo[n];
      return novo;
    });
  }
  function aplicarMargem(pct: number) {
    setMargemDosNovos(pct);
    const custos: Record<number, number> = {};
    for (const l of linhas) custos[l.item.n] = l.custo;
    setDecisoes((atual) => aplicarMargemAosNovos(atual, custos, pct));
  }
  function ajustar(n: number, a: Partial<AjusteDaLinha>) {
    setAjustes((atual) => ({ ...atual, [n]: { ...(atual[n] || {}), ...a } }));
    // 30/12/2026: custo corrigido, o preço que veio do markup acompanha.
    if (typeof a.custo === "number") {
      const custo = a.custo;
      setDecisoes((atual) => {
        const d = seguirOCusto(atual[n], custo);
        return d === atual[n] ? atual : { ...atual, [n]: d! };
      });
    }
    setErrosDasLinhas((atual) => {
      if (!atual[n]) return atual;
      const b = { ...atual };
      delete b[n];
      return b;
    });
  }

  // ── A7 · gravar ──
  function invalidarDepoisDaEntrada() {
    for (const k of ["products", "productsAggregated", "stock-receipts-nota", "supplier-codes", "product-suppliers", "product-purchases", "estoque-consulta-variantes"]) {
      qc.invalidateQueries({ queryKey: [k] });
    }
    qc.invalidateQueries({ queryKey: ["suppliers", companyId] });
  }

  async function darEntrada() {
    if (!podeDarEntrada || gravando) return;
    setErrosDasLinhas({});
    let itens = ehDigitar ? digitada.itens : itensDaConferencia(linhas, semCusto, comLote);
    if (!itens.length) return;
    setGravando({ feitos: 0, total: itens.length });
    const rv = await resolverVariantes(itens, (pid) => companiesApi.variants(companyId, pid));
    if (rv.semVariante.length) {
      setGravando(null);
      setAjustes((atual) => {
        const b = { ...atual };
        for (const n of rv.semVariante) b[n] = { ...(b[n] || {}), forcarGrade: true };
        return b;
      });
      setErrosDasLinhas(Object.fromEntries(rv.semVariante.map((n) => [n, T.erroVariante])));
      toast.error(T.erroVariante);
      return;
    }
    itens = rv.itens;
    const partes = montarCorpos(itens, {
      ...cabecalho(),
      origem: ehDigitar ? "digitar" : ehPlanilha ? "planilha" : "nota",
      numeroDaNota: ehDigitar ? numeroDigitado.trim() || null : !ehPlanilha && nota ? nota.numero || null : null,
      chaveDaNota: ehDigitar || ehPlanilha ? null : nota ? nota.chave : null,
    });
    await enviarPartes(partes, itens, (e, parte) => {
      setErrosDasLinhas(errosPorLinha(e, parte));
      toast.error(T.erroLinhas);
    });
  }

  function cabecalho(): CabecalhoDaEntrada {
    return {
      chave, origem: "nota", fornecedorId, numeroDaNota: (nota && nota.numero) || null, chaveDaNota: nota ? nota.chave : null,
      usarMedio, lojas: lojasDoLote.corpo(false)?.lojas || null,
    };
  }

  // ── Nota por modelo ──
  async function darEntradaPorModelo() {
    const conf = modelos.conf;
    if (!conf || gravando || !conf.resumo.podeDarEntrada || travaDosModelos(conf, comLote, products)) return;
    setRecado(null);
    modelos.setErros([]);
    const itens = itensDosModelos(conf, semCusto, comLote, nota ? nota.itens : null);
    if (!itens.length) return;
    const servidorAntigo = { antigo: true, texto: itens.some((i) => !!i.novo && pedeGrade(i)) ? TM.erroServidorAntigo : TM.erroServidorAntigoNaLoja };
    setGravando({ feitos: 0, total: itens.length });
    if (itens.some(pedeGrade) && !(await servidorEntendeGrade(companyId, cnpjDaNota))) {
      setGravando(null);
      setRecado(servidorAntigo);
      return;
    }
    const partes = partesDosModelos(itens, cabecalho());
    const ok = await enviarPartes(partes, partes.flatMap((p) => p.itens), (e, parte) => {
      if (recusaDeServidorAntigo(e, parte as ParteDosModelos)) { setRecado(servidorAntigo); return; }
      modelos.setErros(errosDosModelos(e, parte as ParteDosModelos));
      setRecado({ texto: TM.erroModelos });
    });
    // Só depois de gravada: na próxima nota, a Aura já separa do mesmo jeito.
    if (ok && guardaOJeito) guardarLeitura(companyId, { cnpj: cnpjDaNota, supplier_id: fornecedorId, regras: regrasParaGuardar(conf) });
  }

  function mudarModelo(a: AcaoDoModelo) {
    if (gravando) return;
    setRecado((r) => (r && r.antigo ? null : r));
    modelos.mudar(a);
  }

  /** Envia as partes e cuida do resultado. true = entrou tudo. */
  async function enviarPartes(partes: ParteDaEntrada[], itens: ItemDaEntrada[], aoRecusar: (e: any, parte: ParteDaEntrada) => void): Promise<boolean> {
    const total = itens.length;
    const r = await gravarEntrada(
      partes,
      (corpo) => estoqueEntradasApi.darEntrada(companyId, corpo),
      (feitos) => setGravando({ feitos, total }),
    );
    setGravando(null);
    // A2: loja que não recebeu algum produto novo avisa; a entrada fica.
    for (const resp of r.respostas) {
      for (const p of porLojaDaResposta(resp)) {
        if (p.erros && p.erros.length > 0) toast.error(toastDaLojaComErro(p));
      }
    }
    if (r.ok) {
      setRespostas(r.respostas);
      setFalha(null);
      setPendentes([]);
      setPasso(4);
      invalidarDepoisDaEntrada();
      onFeito?.(r.respostas);
      return true;
    }
    if (r.itensFeitos > 0) {
      // Parte entrou: o que entrou fica; o resto espera "Dar entrada nos y".
      setRespostas(r.respostas);
      setFalha({ feitos: r.itensFeitos, total });
      setPendentes(itens.slice(r.itensFeitos));
      setPasso(4);
      invalidarDepoisDaEntrada();
      onFeito?.(r.respostas);
      return false;
    }
    const e: any = r.erro;
    const code = e && e.data && e.data.code;
    if (e && e.status === 400 && code === "LINHAS_COM_ERRO") {
      aoRecusar(e, r.parteComErro);
    } else if (e && e.status === 403 && code === "LIMITE_DO_PLANO") {
      toast.error(T.erroLimite(Number(e.data.limit) || 0));
    } else if (e && e.status === 503) {
      toast.error(T.erroIndisponivel);
    } else if (deveRepetir(e)) {
      toast.error(T.erroSemResposta);
    } else {
      toast.error((e && e.message) || T.erroGenerico);
    }
    return false;
  }

  // ── F2 · ligar a lista ao fornecedor (só ligar, sem estoque) ──
  async function ligarLista() {
    if (!soLigar || !fornecedorId || !resumo.podeDarEntrada || codigosRepetidos.size > 0 || ligando !== null) return;
    const { existentes, novos } = itensParaLigar(linhas, semCusto);
    const total = existentes.length + novos.length;
    if (!total) return;
    setLigando(total);
    const r = await ligarListaAoFornecedor(
      { existentes, novos, criadosAntes: criadosDaLista },
      {
        criar: (produtos) => productsBatchApi.batchCreate(companyId, produtos as any),
        ligar: (items) => suppliersApi.linkItems(companyId, fornecedorId, items, false),
      },
    );
    setLigando(null);
    setCriadosDaLista(r.criados);
    if (Object.keys(r.criados).length) qc.invalidateQueries({ queryKey: ["products"] });
    if (r.ok) {
      setProntoDaLista({ jaTinha: r.jaTinha, cadastrados: r.cadastrados, naoAchados: r.naoAchados.length });
      setPasso(4);
      for (const k of ["products", "productsAggregated", "supplier-codes", "product-suppliers", "supplier"]) {
        qc.invalidateQueries({ queryKey: [k] });
      }
      qc.invalidateQueries({ queryKey: ["suppliers", companyId] });
      return;
    }
    const e: any = r.erro;
    if (r.etapa === "cadastrar" && e && e.status === 403 && e.data && e.data.limit) toast.error(T.erroLimite(Number(e.data.limit) || 0));
    else toast.error(r.etapa === "cadastrar" ? T.erroLigarCadastrar : T.erroLigar);
  }

  function baixarPendentes() {
    if (typeof document === "undefined" || !pendentes.length) return;
    try {
      const blob = new Blob(["\uFEFF" + csvDosQueFaltam(pendentes)], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "chegou-mercadoria-faltam.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {}
  }

  function usarAchado(f: FornecedorDaLista) {
    setEscolha({ tipo: "existente", fornecedor: f });
  }
  function manterFornecedor() {
    const mantida: EscolhaDoFornecedor = escolha ?? { tipo: "sem" };
    setEscolha(mantida);
    setCnpjRespondido(chaveDaNota + "|" + (mantida.tipo === "sem" ? "sem" : mantida.fornecedor.id));
  }
  function cadastrarEmitente() {
    if (!nota) return;
    setNovoFornecedor({
      inicial: { ...FORM_VAZIO, name: nota.emitente.nome || "", cnpj: nota.emitente.cnpj || "", phone: nota.emitente.telefone || "" },
    });
  }

  // ── Navegação ──
  const podeContinuar = passo === 1
    ? escolha !== null
    : passo === 2
      ? ehPlanilha || !!nota && !arquivoErrado && !lendoNota && escolha !== null && !pergunta && !repetidaPendente && !(consultaNota && procurandoRepetida)
      : false;

  function continuar() {
    if (!podeContinuar) return;
    setPasso((p) => (Math.min(4, p + 1) as Passo));
  }
  function voltar() {
    setPasso((p) => (Math.max(1, p - 1) as Passo));
  }

  const temProgresso = passo < 4 && (!!nota || !!planilha || passo >= 3);
  const pedirFechar = () => {
    if (gravando || ligando !== null) return;
    if (temProgresso) setPerguntaSair(true);
    else onClose();
  };

  // Esc: pergunta aberta → fica; formulário aberto → volta para a lista;
  // senão, o mesmo caminho do X. Janela de diálogo por cima: o Esc é dela.
  const novoAberto = !!novoFornecedor;
  const escRef = useRef({ pedirFechar, perguntaSair, novoAberto });
  escRef.current = { pedirFechar, perguntaSair, novoAberto };
  useEffect(() => {
    if (!visible || !IS_WEB || typeof window === "undefined") return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (dialogoAbertoNaTela()) return;
      e.preventDefault();
      if (escRef.current.perguntaSair) setPerguntaSair(false);
      else if (escRef.current.novoAberto) setNovoFornecedor(null);
      else escRef.current.pedirFechar();
    }
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, [visible]);

  if (!visible) return null;

  // Pendência 4: Matcon segue pelo modal de hoje, sem mudança.
  if (danfeMatcon) {
    return (
      <WebPortal active={visible}>
        <DanfeImportModal
          visible
          companyId={companyId}
          lojaNome={lojaNome}
          onClose={() => { setDanfeMatcon(false); onClose(); }}
          onSuccess={() => { qc.invalidateQueries({ queryKey: ["products"] }); }}
        />
      </WebPortal>
    );
  }

  // ── Barra de passos ──
  const nomeFornecedor = nomeDaEscolha(escolha);
  function rotuloDoPasso(n: Passo): string {
    if (passo > n && n === 1 && nomeFornecedor) return T.passoFeitoFornecedor(nomeFornecedor);
    if (passo > n && n === 2 && ehDigitar) return T.passoFeitoDigitar;
    if (passo > n && n === 2 && ehPlanilha) return T.passoFeitoPlanilha;
    if (passo > n && n === 2 && nota && nota.numero) return T.passoFeitoNota(nota.numero);
    return T.passos[n];
  }

  // ── Rodapé ──
  let rodapeInfo = "";
  if (passo === 1) {
    rodapeInfo = escolha === null
      ? T.rodapeSemEscolha
      : escolha.tipo === "sem" ? T.rodapeSemFornecedor : T.rodapeFornecedor(escolha.fornecedor.name);
  } else if (passo === 2) {
    rodapeInfo = T.rodapePdf;
  } else if (passo === 3 && ehDigitar) {
    rodapeInfo = digitada.faltam > 0
      ? T.digitarFaltam(digitada.faltam)
      : T.digitarRodape(digitada.itens.length, semCusto || !digitada.total ? null : "R$ " + digitada.total.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  } else if (passo === 3) {
    rodapeInfo =
      motivo.tipo === "faltam" ? (estreito ? T.rodapeFaltaCelular(motivo.n) : T.rodapeFaltam(motivo.n))
        : motivo.tipo === "falta_ligar" ? (estreito ? T.rodapeFaltaCelular(1) : T.rodapeFaltaLigar(motivo.nome))
          : motivo.tipo === "falta_grade" ? (estreito ? T.rodapeFaltaCelular(1) : T.rodapeFaltaGrade(motivo.nome))
            : motivo.tipo === "nada" ? T.rodapeNada
              : codigosRepetidos.size > 0 ? TEXTOS_CODIGO.trava(codigosRepetidos.size)
              : ehPlanilha ? T.planilhaLida(planilha!.nome, planilha!.itens.length)
                : nota ? T.resumoNota(nota.numero || "—", diaMes(nota.emitidaEm)) : "";
  }
  const rodapeTravado = passo === 3 && (ehDigitar ? digitada.faltam > 0 : resumo.falta > 0 || (motivo.tipo === "pronto" && codigosRepetidos.size > 0));
  const pronto = respostas ? resumoDoPronto(respostas) : null;
  if (passo === 4) rodapeInfo = prontoDaLista ? T.ligadosRodape : falha ? "" : T.prontoSemDobro;
  if (gravando) rodapeInfo = T.gravandoTitulo;
  if (ligando !== null) rodapeInfo = T.ligandoTitulo;
  const idsNovos = prontoDaLista
    ? Object.values(criadosDaLista)
    : (respostas || []).flatMap((r) => (r.lines || []).filter((l) => l.created).map((l) => l.product_id));
  const fora = ehDigitar ? [] : linhas
    .filter((l) => l.estado === "fora" || l.estado === "erro")
    .map((l) => ({ nome: l.item.descricao, motivo: l.estado === "erro" ? T.motivoQtdZero : T.motivoFora }));

  const painelWeb = IS_WEB ? {
    // No celular o painel é a tela toda: fundo cheio, sem o app por trás.
    backgroundColor: estreito ? C.bg2 : C.vidro,
    backgroundImage: C.brilho,
    border: estreito ? "0" : "1px solid " + C.line2,
    boxShadow: C.sombra,
    backdropFilter: "blur(18px)",
  } : { backgroundColor: C.bg3 };
  // Os passos 3 e 4 da nota por modelo têm rolagem, rodapé e ações próprios.
  const conferindoModelos = passo === 3 && porModelos;
  const feitaPorModelo = passo === 4 && porModelos && !!pronto && !falha && !gravando && !!modelos.conf;

  return (
    <WebPortal active={visible}>
      <View style={[s.overlay, estreito && s.overlayEstreito]} testID="chegou-mercadoria">
        <Pressable style={s.fundo} onPress={pedirFechar} accessibilityLabel={T.fechar} />
        <View style={[s.painel, estreito && s.painelEstreito, painelWeb as any]}>

          <View style={[s.cabecalho, estreito && s.cabecalhoEstreito]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
              <View style={[s.cabecalhoIco, estreito && s.cabecalhoIcoEstreito]}><Traco nome="package" tam={estreito ? 17 : 19} cor={C.violet3} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.titulo, estreito && s.tituloEstreito, SERIFA]}>{T.titulo}<Text style={{ color: estreito ? C.violet3 : C.violet }}>.</Text></Text>
                <Text style={s.subtitulo} numberOfLines={1} testID="chegou-loja">
                  {lojaNome ? (estreito ? lojaNome : T.subtitulo(lojaNome)) : T.subtituloSemLoja}
                </Text>
              </View>
            </View>
            <Pressable onPress={pedirFechar} style={[s.fechar, estreito && s.fecharEstreito]} accessibilityRole="button" accessibilityLabel={T.fechar} testID="chegou-fechar">
              <Traco nome="x" tam={estreito ? 18 : 16} cor={C.ink2} grosso={2.2} />
            </Pressable>
          </View>

          {estreito ? (
            <View style={s.barraCelular}>
              {conferindoModelos ? (
                <Pressable onPress={gravando ? undefined : voltar} style={s.barraVoltar} accessibilityRole="button" accessibilityLabel={T.voltar} testID="chegou-voltar">
                  <Traco nome="chevron_left" tam={16} cor={C.violet3} grosso={2.2} />
                </Pressable>
              ) : null}
              <Text style={s.barraCelularTxt} testID="chegou-passo-celular">{T.passoCelular(passo, T.passos[passo])}</Text>
            </View>
          ) : (
            <View style={s.barra} testID="chegou-barra-passos">
              {([1, 2, 3, 4] as const).map((n) => {
                const feito = passo > n;
                const ativo = passo === n;
                return (
                  <View key={n} style={s.passoItem}>
                    <View style={[s.bolinha, feito && s.bolinhaFeita, ativo && s.bolinhaAtiva]}>
                      {feito
                        ? <Text style={[s.bolinhaTxt, { color: "#fff" }]}>✓</Text>
                        : <Text style={[s.bolinhaTxt, (ativo || feito) && { color: "#fff" }]}>{n}</Text>}
                    </View>
                    <Text
                      style={[s.passoRotulo, (ativo || feito) && { color: ativo ? C.ink : C.ink3, fontWeight: ativo ? "700" : "500" }]}
                      numberOfLines={1}
                    >
                      {rotuloDoPasso(n)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}

          {novoFornecedor && (
            <ScrollView style={s.corpo} contentContainerStyle={[s.corpoConteudo, estreito && s.corpoConteudoEstreito]} keyboardShouldPersistTaps="handled">
              <Pressable onPress={() => setNovoFornecedor(null)} style={s.voltarLista} accessibilityRole="button" testID="chegou-voltar-lista">
                <Icon name="chevron_left" size={14} color={Colors.violet3} />
                <Text style={s.voltarListaTxt}>{T.voltarParaLista}</Text>
              </Pressable>
              <FornecedorFormSheet
                visible
                companyId={companyId}
                supplier={null}
                inicial={novoFornecedor.inicial}
                onClose={() => setNovoFornecedor(null)}
                onSalvo={aoSalvarFornecedor}
                onAbrirExistente={() => {}}
                noPasso={{
                  rotuloSalvar: T.novoSalvar,
                  rotuloVoltar: T.voltar,
                  rotuloUsar: T.usarExistente,
                  rodape: T.novoRodape,
                  rodapeExistente: T.existenteRodape,
                  onVoltar: () => setNovoFornecedor(null),
                  onUsarExistente: aoUsarExistente,
                }}
              />
            </ScrollView>
          )}

          <ScrollView
            // Escondido, não desmontado, com o formulário aberto: a busca fica no lugar.
            style={[s.corpo, (novoAberto || (conferindoModelos && !gravando) || feitaPorModelo) && s.escondido]}
            contentContainerStyle={[s.corpoConteudo, estreito && s.corpoConteudoEstreito]}
            keyboardShouldPersistTaps="handled"
          >
            {passo === 1 && (
              <Passo1Fornecedor
                fornecedores={fornecedores}
                carregando={carregandoFornecedores}
                erro={erroFornecedores}
                escolha={escolha}
                estreito={estreito}
                lendoNota={lendoNota}
                onEscolher={escolherFornecedor}
                onSemFornecedor={() => { setEscolha({ tipo: "sem" }); setPasso(2); }}
                onNovoFornecedor={() => setNovoFornecedor({ inicial: null })}
                onTenhoANota={abrirNota}
              />
            )}
            {gravando ? (
              <View style={s.gravando} testID="chegou-gravando">
                <ActivityIndicator size="small" color={Colors.violet3} />
                <Text style={s.gravandoTitulo}>{T.gravandoTitulo}</Text>
                <Text style={s.gravandoTexto}>{T.gravandoTexto(gravando.feitos, gravando.total)}</Text>
              </View>
            ) : null}
            {ligando !== null ? (
              <View style={s.gravando} testID="chegou-ligando">
                <ActivityIndicator size="small" color={Colors.violet3} />
                <Text style={s.gravandoTitulo}>{T.ligandoTitulo}</Text>
                <Text style={s.gravandoTexto}>{T.ligandoTexto(ligando)}</Text>
              </View>
            ) : null}
            {passo === 4 && prontoDaLista && ligando === null && (
              <ProntoDaLista
                fornecedor={nomeFornecedor || ""}
                semCusto={semCusto}
                jaTinha={prontoDaLista.jaTinha}
                cadastrados={prontoDaLista.cadastrados}
                naoAchados={prontoDaLista.naoAchados}
              />
            )}
            {passo === 4 && pronto && !gravando && !feitaPorModelo && (
              <Passo4Pronto
                estreito={estreito}
                semCusto={semCusto}
                numeroDaNota={ehDigitar ? numeroDigitado.trim() || null : !ehPlanilha && nota ? nota.numero || null : null}
                resumo={pronto}
                fora={fora}
                falha={falha}
                onRepetir={porModelos ? darEntradaPorModelo : darEntrada}
                onBaixar={IS_WEB ? baixarPendentes : undefined}
              />
            )}
            {passo === 3 && !gravando && ligando === null && !porModelos && novosNaEntrada > 0 && (
              <LojasDoChegou lojas={lojasDoLote} nNovos={novosNaEntrada} />
            )}
            {passo === 3 && ehDigitar && !gravando && (
              <Passo3Digitar
                estreito={estreito}
                semCusto={semCusto}
                companyId={companyId}
                produtos={produtosSemKit}
                porId={indice.porId}
                linhas={digitadas}
                onMudar={(ls) => { setDigitadas(ls); setErrosDasLinhas({}); }}
                numeroDaNota={numeroDigitado}
                onNumeroDaNota={setNumeroDigitado}
                errosDasLinhas={errosDasLinhas}
                comLote={comLote}
              />
            )}
            {passo === 3 && !ehDigitar && !porModelos && (ehPlanilha || nota) && !gravando && ligando === null && (
              <Passo3Conferir
                estreito={estreito}
                semCusto={semCusto}
                companyId={companyId}
                titulo={ehPlanilha ? T.planilhaLida(planilha!.nome, planilha!.itens.length) : T.resumoNota(nota!.numero || "—", diaMes(nota!.emitidaEm))}
                totalEsperado={ehPlanilha ? null : nota!.totalDosProdutos}
                fonte={ehPlanilha ? "planilha" : "nota"}
                produtos={produtosSemKit}
                comFornecedor={!!fornecedorId}
                margemDosNovos={margemDosNovos}
                onAplicarMargem={aplicarMargem}
                linhas={linhas}
                resumo={resumo}
                carregando={!!fornecedorId && carregandoCodigos}
                mostrarTodas={mostrarTodas}
                onMostrarTodas={() => setMostrarTodas(true)}
                usarMedio={usarMedio}
                onUsarMedio={setUsarMedio}
                onDecidir={decidir}
                onAjustar={ajustar}
                errosDasLinhas={errosDasLinhas}
                novoPara={(l) => decisaoDeNovo({ ...l.item, custoUnitario: l.custo }, semCusto, margemDosNovos)}
                soLigar={soLigar ? { fornecedor: nomeFornecedor || "" } : null}
                comLote={comLote}
                codigosRepetidos={codigosRepetidos}
                avisoDoCusto={ehPlanilha ? null : <AvisoDoCustoReal itens={nota!.itens} semCusto={semCusto} />}
              />
            )}
            {passo === 2 && (
              <Passo2Origem
                estreito={estreito}
                nota={nota}
                arquivoErrado={arquivoErrado}
                lendoNota={lendoNota}
                pergunta={pergunta}
                anterior={repetidaPendente ? anterior : null}
                onNota={abrirNota}
                onUsarAchado={usarAchado}
                onCadastrarEmitente={cadastrarEmitente}
                onManter={manterFornecedor}
                onSeguirMesmoAssim={() => setRepetidaVista(respostaAtual)}
                onDigitar={() => { setOrigem("digitar"); setPasso(3); }}
                planilha={ehPlanilha ? { nome: planilha!.nome, itens: planilha!.itens.length } : null}
                planilhaIlegivel={planilhaIlegivel}
                onPlanilha={abrirPlanilha}
                onBaixarModelo={IS_WEB ? baixarModeloDeEntrada : undefined}
                destaquePlanilha={planilhaMarcada && nomeFornecedor ? { dica: T.planilhaDaListaDica(nomeFornecedor) } : null}
              />
            )}
          </ScrollView>

          {conferindoModelos && nota ? (
            <PassoModelos
              companyId={companyId}
              key={chaveDaNota + "|" + (fornecedorId || "")}
              conf={modelos.conf} falhou={modelos.falhou} aoTentar={modelos.tentar}
              estreito={estreito} semCusto={semCusto} comLote={comLote} nota={nota}
              fornecedor={nomeDoFornecedor} guardaOJeito={guardaOJeito}
              produtos={produtosSemKit} erros={errosDosModelosNaTela} aoMudar={mudarModelo} oculto={!!gravando}
              topo={(
                <>
                  {recado && (recado.antigo || modelos.erros.length > 0) ? <Recado texto={recado.texto} testID="modelos-recado" /> : null}
                  <AvisoDoCustoReal itens={nota ? nota.itens : null} semCusto={semCusto} />
                </>
              )}
              fim={(
                <>
                  {novosNaEntrada > 0 ? <LojasDoChegou lojas={lojasDoLote} nNovos={novosNaEntrada} /> : null}
                  {!semCusto && modelos.conf && mexeNaLoja(modelos.conf) ? (
                    <Marcador texto={T.usarMedio} apoio={T.usarMedioApoio} ligado={usarMedio} ao={() => setUsarMedio(!usarMedio)} testID="chegou-usar-medio" />
                  ) : null}
                </>
              )}
            />
          ) : null}
          {conferindoModelos ? (
            <RodapeDosModelos
              conf={modelos.conf} estreito={estreito} comLote={comLote} daLoja={products} aviso={modelos.aviso} gravando={!!gravando}
              aoMudar={mudarModelo} aoDarEntrada={darEntradaPorModelo} aoVoltar={voltar}
            />
          ) : null}
          {feitaPorModelo ? (
            <ProntoDosModelos
              conf={modelos.conf!} estreito={estreito} semCusto={semCusto} numero={(nota && nota.numero) || ""} fornecedor={nomeDoFornecedor} guardaOJeito={guardaOJeito}
              aoVerNovos={idsNovos.length > 0 && onVerNovos ? () => onVerNovos(idsNovos) : undefined} aoFechar={onClose}
            />
          ) : null}

          {!novoAberto && !conferindoModelos && !feitaPorModelo && (
            <View style={[s.rodape, estreito && s.rodapeEstreito]}>
              {rodapeTravado ? (
                <View style={s.rodapeTravado} testID="chegou-rodape-travado">
                  <Icon name="alert" size={15} color={Colors.amber} />
                  <Text style={s.rodapeTravadoTxt} numberOfLines={2} testID="chegou-rodape-info">{rodapeInfo}</Text>
                </View>
              ) : (
                <Text style={s.rodapeInfo} numberOfLines={2} testID="chegou-rodape-info">{rodapeInfo}</Text>
              )}
              <View style={s.rodapeAcoes}>
                {passo === 1 ? (
                  <Pressable style={s.btnSec} onPress={pedirFechar} testID="chegou-cancelar">
                    <Text style={s.btnSecTxt}>{T.cancelar}</Text>
                  </Pressable>
                ) : (
                  <Pressable style={s.btnSec} onPress={voltar} testID="chegou-voltar">
                    <Text style={s.btnSecTxt}>{T.voltar}</Text>
                  </Pressable>
                )}
                {passo < 3 && (
                  <Pressable
                    style={[s.btnPri, !podeContinuar && { opacity: 0.45 }]}
                    onPress={podeContinuar ? continuar : undefined}
                    disabled={!podeContinuar}
                    accessibilityState={{ disabled: !podeContinuar }}
                    testID="chegou-continuar"
                  >
                    <Text style={s.btnPriTxt}>{T.continuar}</Text>
                  </Pressable>
                )}
                {passo === 3 && soLigar && (
                  <Pressable
                    style={[s.btnConfirmar, (!podeDarEntrada || ligando !== null) && { opacity: 0.45 }]}
                    onPress={podeDarEntrada && ligando === null ? ligarLista : undefined}
                    disabled={!podeDarEntrada || ligando !== null}
                    accessibilityState={{ disabled: !podeDarEntrada || ligando !== null }}
                    testID="chegou-ligar-lista"
                  >
                    {ligando !== null ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="link" size={14} color="#fff" />}
                    <Text style={s.btnPriTxt}>{estreito ? T.ligarNCelular(quantasEntram) : T.ligarN(quantasEntram, nomeFornecedor || "")}</Text>
                  </Pressable>
                )}
                {passo === 3 && !soLigar && (
                  <Pressable
                    style={[s.btnConfirmar, (!podeDarEntrada || !!gravando) && { opacity: 0.45 }]}
                    onPress={podeDarEntrada && !gravando ? darEntrada : undefined}
                    disabled={!podeDarEntrada || !!gravando}
                    accessibilityState={{ disabled: !podeDarEntrada || !!gravando }}
                    testID="chegou-dar-entrada"
                  >
                    {gravando ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="check" size={14} color="#fff" />}
                    <Text style={s.btnPriTxt}>{estreito ? T.darEntradaCelular : T.darEntrada(quantasEntram)}</Text>
                  </Pressable>
                )}
                {passo === 4 && (pronto || prontoDaLista) && !falha && idsNovos.length > 0 && onVerNovos ? (
                  <Pressable style={s.btnSec} onPress={() => onVerNovos(idsNovos)} testID="chegou-ver-novos">
                    <Text style={s.btnSecTxt}>{estreito ? T.verNovosCelular : T.verNovos}</Text>
                  </Pressable>
                ) : null}
                {passo === 4 && (
                  <Pressable style={s.btnPri} onPress={onClose} disabled={!!gravando} testID="chegou-fechar-pronto">
                    <Text style={s.btnPriTxt}>{T.fechar}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </View>

        {perguntaSair && (
          <View style={s.sairFundo}>
            <View style={s.sairCartao} testID="chegou-pergunta-sair">
              <Text style={s.sairTitulo}>{T.sairTitulo}</Text>
              <Text style={s.sairTexto}>{T.sairTexto}</Text>
              <View style={s.sairAcoes}>
                <Pressable style={s.sairFicar} onPress={() => setPerguntaSair(false)} testID="chegou-sair-ficar">
                  <Text style={s.sairFicarTxt}>{T.sairFicar}</Text>
                </Pressable>
                <Pressable style={s.sairSair} onPress={() => { setPerguntaSair(false); onClose(); }} testID="chegou-sair-sair">
                  <Text style={s.sairSairTxt}>{T.sairSair}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </View>
    </WebPortal>
  );
}

const s = StyleSheet.create({
  overlay: {
    position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: C.overlay, alignItems: "center", justifyContent: "center",
    zIndex: 100, padding: 20,
  },
  overlayEstreito: { padding: 0, justifyContent: "flex-end" },
  fundo: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0 },
  painel: { width: "100%", maxWidth: 1040, maxHeight: "94%", borderRadius: 22, overflow: "hidden", flexDirection: "column" },
  painelEstreito: { maxHeight: "100%", height: "100%", borderRadius: 0 },
  cabecalho: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 14 },
  cabecalhoEstreito: { gap: 10, paddingTop: 14, paddingRight: 8, paddingBottom: 10, paddingLeft: 16 },
  cabecalhoIco: { width: 38, height: 38, borderRadius: 11, backgroundColor: C.violetD, alignItems: "center", justifyContent: "center" },
  cabecalhoIcoEstreito: { width: 34, height: 34, borderRadius: 10 },
  titulo: { fontSize: 29, lineHeight: 32, color: C.ink, letterSpacing: -0.29 },
  tituloEstreito: { fontSize: 25, lineHeight: 28, letterSpacing: 0 },
  subtitulo: { fontSize: 12, color: C.ink3 },
  fechar: {
    width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center",
    backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line,
  },
  fecharEstreito: { width: 44, height: 44, backgroundColor: "transparent", borderWidth: 0 },
  barra: {
    flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, paddingHorizontal: 24, paddingVertical: 12,
    backgroundColor: C.faixa, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.cel,
  },
  barraCelular: {
    flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: C.faixa, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.cel,
  },
  barraCelularTxt: { fontSize: 12.5, fontWeight: "700", color: C.violet3 },
  // Alvo de 44 sem engordar a faixa.
  barraVoltar: { width: 44, height: 44, marginVertical: -14, marginLeft: -14, alignItems: "center", justifyContent: "center" },
  passoItem: { flexDirection: "row", alignItems: "center", gap: 8, marginRight: 14, maxWidth: 260 },
  bolinha: {
    width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0,
    backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line2,
  },
  bolinhaAtiva: { backgroundColor: C.violet, borderColor: C.violet },
  bolinhaFeita: { backgroundColor: "#059669", borderColor: "#059669" },
  bolinhaTxt: { color: C.ink3, fontSize: 12, fontWeight: "700" },
  passoRotulo: { color: C.ink3, fontSize: 12.5, fontWeight: "500", flexShrink: 1 },
  corpo: { flex: 1 },
  gravando: { alignItems: "center", gap: 8, paddingVertical: 32, paddingHorizontal: 12 },
  gravandoTitulo: { fontSize: 15, fontWeight: "700", color: Colors.ink },
  gravandoTexto: { fontSize: 12.5, color: Colors.ink2, lineHeight: 18, textAlign: "center", maxWidth: 460 },
  escondido: { display: "none" },
  corpoConteudo: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 12 },
  corpoConteudoEstreito: { paddingHorizontal: 16, paddingTop: 14 },
  voltarLista: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, alignSelf: "flex-start" },
  voltarListaTxt: { fontSize: 13, fontWeight: "600", color: Colors.violet3 },
  rodape: {
    paddingHorizontal: 24, paddingVertical: 14,
    borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.pe,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12,
  },
  rodapeEstreito: { paddingHorizontal: 16, flexWrap: "wrap" },
  rodapeInfo: { flex: 1, minWidth: 160, fontSize: 12.5, color: Colors.ink2, fontWeight: "500" },
  rodapeAcoes: { flexDirection: "row", gap: 8, flexShrink: 0 },
  rodapeTravado: { flex: 1, minWidth: 160, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  rodapeTravadoTxt: { flex: 1, fontSize: 13, color: Colors.amber, fontWeight: "700", lineHeight: 18 },
  btnConfirmar: {
    backgroundColor: "#059669", minHeight: 44, paddingHorizontal: 20, borderRadius: 10,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
  },
  btnPri: {
    backgroundColor: Colors.violet, minHeight: 44, paddingHorizontal: 20, borderRadius: 10,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
  },
  btnPriTxt: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  btnSec: {
    minHeight: 44, paddingHorizontal: 16, borderRadius: 10, alignItems: "center", justifyContent: "center",
    backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2,
  },
  btnSecTxt: { color: Colors.ink, fontSize: 13, fontWeight: "600" },
  sairFundo: {
    position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 24,
  },
  sairCartao: { width: "100%", maxWidth: 380, borderRadius: 16, padding: 22, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border2 },
  sairTitulo: { fontSize: 16, fontWeight: "700", color: Colors.ink, marginBottom: 8 },
  sairTexto: { fontSize: 13, color: Colors.ink2, lineHeight: 19, marginBottom: 18 },
  sairAcoes: { flexDirection: "row", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" },
  sairFicar: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, justifyContent: "center", backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.violet },
  sairFicarTxt: { fontSize: 13, fontWeight: "700", color: Colors.violet3 },
  sairSair: { minHeight: 44, paddingHorizontal: 16, borderRadius: 10, justifyContent: "center", backgroundColor: Colors.redD, borderWidth: 1, borderColor: Colors.red },
  sairSairTxt: { fontSize: 13, fontWeight: "700", color: Colors.red },
});

export default ChegouMercadoriaModal;
