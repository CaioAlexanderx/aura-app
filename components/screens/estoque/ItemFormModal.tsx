// ============================================================
// AURA. — Estoque · ItemFormModal (cadastro aberto de item)
//
// 09/09/2026 — SUBSTITUI O ItemWizardModal, QUE DUROU UM DIA.
//
// O wizard de três passos (#857/#858) estava certo no conteúdo e errado
// no formato. Em uso real, cadastrar ficou MAIS LENTO: três telas, um
// clique entre cada, o produto nascendo no meio do caminho e os
// complementos só depois. E editar não tinha fluxo nenhum — abrir um
// produto pronto num wizard de "passos a concluir" é responder perguntas
// que já têm resposta.
//
// Agora é UMA tela. Tudo à vista, nada bloqueia, um botão só: Salvar.
// Mockup aprovado: Aura/mockup_cadastro_item_v4_aberto.html (v4).
//
// AS TRÊS DECISÕES QUE FAZEM ISSO FUNCIONAR:
//
//   1. UM SALVAR. Os campos ficam em memória e vão num POST (cadastro) ou
//      num PATCH (edição) só. Acabou o auto-save campo a campo do wizard,
//      com "Salvo" piscando a cada blur. O rodapé diz, em uma linha, o
//      que ainda impede o Salvar — nome e preço, só.
//
//   2. A GRADE DE ESTOQUE É LOCAL nos dois modos e vai inteira no PUT
//      /variations do Salvar. Assim o mesmo componente serve ao cadastro
//      (onde o produto ainda não existe) e à edição.
//
//   3. AS FOTOS DO CADASTRO ENTRAM NUMA FILA. Sem id não há upload, então
//      a escolhida fica em memória (base64) e sobe logo depois do POST,
//      uma de cada vez, com "Subindo fotos 2 de 5" no rodapé. A fila roda
//      a partir de um ref: fechar o modal no meio não cancela nada, e
//      falha de uma foto não derruba as outras — vira toast no fim.
//      Na EDIÇÃO a foto continua subindo na hora (o produto existe; fazer
//      a lojista clicar em Salvar pra ver a foto aparecer seria mentira).
//
// Shell copiado do TrocaModal (DNA canônica de modal, CLAUDE.md).
//
// 22/09/2026 — PERFIL DE CADASTRO (item-form/perfis.ts, mockup
// docs/mockups/matcon-cadastro-produto.html). A subvertical ligada no
// pdv_settings escolhe textos, exemplos, ordem e perguntas. Matcon: "Vendo
// por" antes do preço, "Como chega do fornecedor", estoque por lote ou por
// cor e medida, Entrega (peso), Nota fiscal no topo da direita e Códigos
// num card próprio. Sem Matcon: PERFIL_PADRAO e o modal de antes.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router } from "expo-router";
import {
  View, Text, Image, Pressable, ScrollView, StyleSheet,
  ActivityIndicator, Platform, Dimensions,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { useFotoDaPrimeiraPeca } from "@/stores/fotoDaPrimeiraPeca";
import { useProducts } from "@/hooks/useProducts";
import { useCategories } from "@/hooks/useCategories";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { readMatconSettings } from "@/constants/matcon";
import { lerConfigDoCartao } from "@/utils/precoNoCartao";
import { parseQtyInput, fmtQty, estoqueEmDecimal } from "@/utils/matconUnits";
import { companiesApi } from "@/services/api";
import { nfceApi } from "@/services/nfceApi";
import { productImagesApi } from "@/services/productImagesApi";
import { productsVariationsApi, matrixKey, type MatrixMap } from "@/services/productsVariationsApi";
import { hexToName, nameToHex } from "@/utils/colorNames";
import { ordenarTamanhos } from "@/utils/ordemDeTamanhos";
import type { CategorySelection } from "@/components/catalog/CategoryTreePicker";
import { IS_WEB, webOnly } from "@/components/screens/pdv/types";
import type { Product } from "./types";
import { SecaoItem, type DuplicataRow } from "./item-form/SecaoItem";
import { SecaoPreco, type MudancaDaCompra } from "./item-form/SecaoPreco";
import { contaDaCompra, mesmaUnidade } from "./conversao/conversao";
import { TC } from "./conversao/textosConversao";
import { SecaoEstoque } from "./item-form/SecaoEstoque";
import { LinkDoHistorico } from "@/components/historico-produto/Encaixes";
import { MotivoNoCadastro } from "@/components/historico-produto/MotivoNoCadastro";
import { motivoParaGravar, mudouNaGrade, perguntasDoEstoque, type Escolhas, type Pergunta } from "@/components/historico-produto/regras/motivoNoCadastro";
import type { SentidoDaMudanca } from "@/components/historico-produto/tipos";
import { ConviteDoMinimo } from "./repor/ConviteDoMinimo";
import { TR } from "./repor/textosRepor";
import { SecaoDescricao } from "./item-form/SecaoDescricao";
import { SecaoFotos } from "./item-form/SecaoFotos";
import { SecaoCodigos, SecaoNotaFiscal } from "./item-form/SecaoCodigos";
import { SecaoEntrega } from "./item-form/SecaoEntrega";
// 10/11/2026 — NFS-e no cadastro do serviço (docs/mockups/nfse-cadastro-servico.html).
import { SecaoNfse, MOSTRAR_ALIQUOTA_ISS } from "./item-form/SecaoNfse";
import { useEmiteNfse } from "@/hooks/useEmiteNfse";
// 10/11/2026 — "Sai em" (migration 442): o item escolhe a nota.
import { SecaoSaiEm } from "./item-form/SecaoSaiEm";
import { gravacaoDaNota, lerNotaFiscal, notaPadraoDoTipo, type NotaFiscal } from "@/utils/notaDoItem";
import {
  NFSE_VAZIO, bloqueiosDaNfse, gravacaoDaNfse, nfseDoProduto, temAlgoNaNfse,
  type CamposNfseDoForm,
} from "@/utils/nfseServico";
import { CategoriaSheet, useBreadcrumbLabel } from "./item-form/CategorySelector";
import { useGaleriaDoProduto } from "./item-form/GaleriaDeFotos";
import { PERFIL_PADRAO, comExemplosDaFrente, perfilDoCadastro } from "./item-form/perfis";
import { apresentacoesDoServidor, mapasDaApresentacao } from "./item-form/apresentacao";
import { usaLote } from "@/utils/matconLots";
// 03/11/2026 — custo oculto (utils/estoqueConsulta.ts, podeVerCusto).
import { useEstoqueConsulta } from "@/hooks/useEstoqueConsulta";
// 03/11/2026 — fornecedores do produto, cada um com o seu custo (mockup
// estoque-entrada-por-fornecedor.html, telas 5 e 8; Aura-backend#950).
import { SecaoFornecedores } from "./item-form/SecaoFornecedores";
import { ComprasDoProduto } from "./ComprasDoProduto";
import { fornecedoresDoProdutoApi } from "@/services/suppliersApi";
import { corpoDosFornecedores, type LinhaDeFornecedor } from "@/utils/entradaDeMercadoria";
import { matconApi } from "@/services/matconApi";
import { Aviso } from "./reajuste/Aviso";
// 17/11/2026 (p-173): a ficha de personalização do Studio no cadastro do
// Negócio. Só monta com a frente Personalizados ligada (trava geral
// PERSONALIZADOS_LIBERADO + studio_enabled + sem vertical_active).
import { personalizadosAtivo } from "@/utils/personalizados";
import { SecaoPersonalizacao } from "./item-form/SecaoPersonalizacao";
// 17/11/2026 (p-178): a ficha técnica (composição) do Studio, mesma trava.
import { SecaoComposicao } from "./item-form/SecaoComposicao";
// 18/12/2026 (Perfumaria, fase 4): card "Acordes" (mockup perfumaria.html, tela 1).
import { SecaoAcordes } from "./item-form/SecaoAcordes";
import { olfativoApi } from "@/services/olfativoApi";
import { FICHA_VAZIA, fichaDoServidor, type FichaOlfativa } from "@/utils/olfativo";
// 18/12/2026 (Mecânica e Autopeças, fase 2): os códigos que acham a peça e
// os veículos em que ela serve (mockup index.html, tela 5).
import { SecaoCodigosDaPeca } from "./item-form/SecaoCodigosDaPeca";
import { SecaoAplicacoes } from "./item-form/SecaoAplicacoes";
import { aplicacoesApi } from "@/services/aplicacoesApi";
import { CHAVE_DO_INDICE } from "@/hooks/useIndiceDePecas";
import { FICHA_DA_PECA_VAZIA as APLICACOES_VAZIAS, erroDaFichaDaPeca, fichaDaPecaDoServidor as aplicacoesDoServidor, type FichaDaPeca as FichaDeAplicacoes } from "@/utils/aplicacoes";
// 18/12/2026 (Joias e semijoias, fase 0): card "Peça", garantia do banho e o
// eixo da grade (mockup joias.html, tela 1; contrato joias-fase0-contrato.md).
import { SecaoPeca, BlocoGarantiaDoBanho } from "./item-form/SecaoPeca";
import { joiaApi } from "@/services/joiaApi";
import {
  FICHA_DA_PECA_VAZIA, TEXTO_PECA_NAO_SALVOU, TEXTO_SALVE_ANTES_DE_IMPRIMIR,
  eixoAoLigarAGrade, etiquetaDaPeca, fichaDaPecaDoServidor, perfilComEixo, type FichaDaPeca,
} from "./item-form/joia";
// 28/12/2026: o quadro de cores e tamanhos da importação da nota, no cadastro
// de um produto (mockup Cadastro.dc.html). Regras em item-form/quadroRegras.ts.
import {
  GRAVA_MINIMO_POR_TAMANHO, aplicarNoQuadro, comOsNomesDeAgora, corGravada, minimosLidos, minimosParaGravar, modeloDoCadastro, mudancasVivas, voltarOTirado,
  passosDeRenome, usaQuadro, type AcaoDoQuadro, type EstadoDoQuadro, type MudancaDeChave, type Resultado,
} from "./item-form/quadroRegras";
import { TQ } from "./item-form/textosDoQuadro";
import { avisoDePromocaoNoCadastro } from "@/components/screens/blackfriday/dePor/regrasDePor";
// 17/11/2026 (E2, estoque-portas-mockup-17-11.html, partes 2 e 3): a faixa
// "Cadastrar vários" no cadastro novo de produto. Só existe quando o pai
// passa `cadastrarVarios` (hoje, só o Estoque).
import { CadastrarVariosEscolha, FaixaCadastrarVarios, type AcoesCadastrarVarios } from "./CadastrarVarios";
// 20/11/2026 (plano empresa-do-produto, A1): "Em quais lojas este produto
// entra?". Só com 2 ou mais lojas no grupo em que a pessoa mexe no estoque;
// para o resto, o modal e o corpo do POST são os de hoje.
import { lojasDoProdutoApi, lojasDoProdutoEdicaoApi, type CampoParaAplicar } from "@/services/lojasDoProdutoApi";
import { SecaoLojas, ResultadoPorLoja, LojasDaEdicao } from "./item-form/SecaoLojas";
import { WebPortal } from "@/components/WebPortal";
import {
  campoDeLojas, lojasEscolhidas, fraseDoRodape, rotuloSalvarNasLojas, textoDeCriado,
  linhaDoResultado, linhasCriando, linhasDeFalhaGeral, mesclarResultado, idsDasVariantes, pedidoDeCopia,
  camposParaAplicar, tituloDaOferta, textoDaOferta,
  type EstoqueDaLojaNaCopia, type LinhaDoResultado,
} from "./item-form/lojasDoCadastro";
import {
  capaDa, chaveDaCor, duracaoParaMinutos, gerarCodigoServico,
  lerDuracaoDoServico, mascaraDeValor, matrizDaGrade, gravacaoDaDuracao, mesclarPaiNaGrade, motivosQueBloqueiam, ofertaDoPai, normalizarMapaDaGrade, temProgressoAlemDoNome, totalDaMatriz,
  nomeDoTipo, ordenarFilaDeFotos, preservarValores, resumoDoItem, rotuloDoBotaoSalvar,
  rotuloDoProgresso, subtituloDoModal, textoDeEdicao, textoDoBloqueio, tituloDoModal,
  usaDuasColunas, valorDaMascara, novaLinhaDeLote, lotesParaGravar, totalDosLotes,
  gravacaoDoPrecoNoCartao, removidasComEstoque, textoDaRemocaoComEstoque,
  coresDoServidor, nomeDaCorParaGravar,
  type CorDoItem, type FotoPendente, type ItemType, type LinhaDeLote, type StockMode,
} from "./item-form/types";
import { avisarPecaNova, pecaParaArte } from "@/components/artes/avisarPecaNova";

// "Salvar e cadastrar outro" no perfil Matcon: o que passa para o próximo
// produto (decisão do Caio, 22/09/2026). O resto — nome, preço, custo,
// estoque, fotos, descrição — começa limpo.
//
// A categoria é outra regra, valendo para todo perfil (decisão do Caio,
// 19/10/2026): o cadastro novo abre SEM categoria, e ela só passa adiante
// no "Salvar e cadastrar outro", da sessão atual do modal para o próximo
// item, em memória — nada vai para o localStorage nem sobrevive ao fechar.
type Manter = {
  unidade: string;
  purchaseUnit: string | null;
  purchaseFactorTxt: string;
  ncm: string;
  cest: string;
  icmsStPaid: boolean | null;
  origem: number | null;
};

const NADA_CHEGOU = { quantidade: null, valor: null };
// O campo lê "1.200" como 1,2 (parseQtyInput): vai sem ponto de milhar.
const qtdParaCampo = (n: number) => fmtQty(n).replace(/\./g, "");
const VAZIO: CategorySelection = { primaryCategoryId: null, alsoInIds: [] };
const MAPAS_LIMPOS: EstadoDoQuadro["sujos"] = { precos: false, custos: false, minimos: false, naoVende: false };

// A categoria que o "Salvar e cadastrar outro" leva para o próximo item.
type CategoriaHerdada = { selecao: CategorySelection; legado: string };

// 20/11/2026 (A1): o que vai para as outras lojas depois que tudo estiver
// gravado na loja ativa. Fica num ref: a grade que falha deixa a cópia
// esperando o próximo Salvar (já como edição do mesmo produto).
type CopiaPendente = {
  origem: string;
  pid: string;
  comGrade: boolean;
  lojas: Array<{ company_id: string; nome: string; estoque: EstoqueDaLojaNaCopia }>;
  linhaDaOrigem: LinhaDoResultado;
};

// A largura manda no layout inteiro: duas colunas no desktop, uma coluna
// em folha de baixo abaixo de 900 (e sempre no nativo).
function useLarguraDaJanela(): number {
  const [w, setW] = useState(
    Platform.OS === "web" && typeof window !== "undefined"
      ? window.innerWidth
      : Dimensions.get("window").width
  );
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const h = () => setW(window.innerWidth);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return w;
}

type Props = {
  visible: boolean;
  onClose: () => void;
  initialType?: ItemType;
  editProduct?: Product | null;
  onSaved?: () => void;
  /** E2: com isto, o cadastro novo de produto ganha a faixa "Cadastrar vários". */
  cadastrarVarios?: AcoesCadastrarVarios;
  /** 18/12/2026 (Joias, fase 0): "Imprimir etiquetas" no topo da ficha da
   *  peça abre a aba Etiquetas com o produto marcado (caminho do p-53).
   *  Ausente: o botão não aparece. */
  onImprimirEtiquetas?: (productId: string) => void;
  /** 28/12/2026: o endereço do histórico do produto. Ausente: sem "Ver histórico". */
  historicoDe?: (productId: string) => string;
  /** 29/12/2026: abre já na escolha da categoria (/estoque?editar=<id>&campo=categoria). */
  abrirNaCategoria?: boolean;
};

export function ItemFormModal({ visible, onClose, initialType = "product", editProduct, onSaved, cadastrarVarios, onImprimirEtiquetas, historicoDe, abrirNaCategoria }: Props) {
  const largura = useLarguraDaJanela();
  const duasColunas = usaDuasColunas(largura, IS_WEB);
  const narrow = !duasColunas;

  const qc = useQueryClient();
  const { company, consolidatedView, isDemo } = useAuthStore();
  const { products, addProduct, updateProduct } = useProducts();
  const { byId: categoriaPorId, assignProductCategories, assignProductCategoriesAsync } = useCategories() as ReturnType<typeof useCategories>;
  const breadcrumbLabel = useBreadcrumbLabel();
  const { semCusto, consulta: soConsulta } = useEstoqueConsulta();
  // 22/09/2026 (Matcon M0): única leitura das configs do módulo neste
  // modal. Loja sem o toggle recebe o perfil padrão e as seções
  // renderizam exatamente como antes do Matcon.
  const { settings: pdvSettings } = usePdvSettings();
  const matcon = readMatconSettings(pdvSettings);
  // 22/09/2026 — perfil de cadastro (item-form/perfis.ts). Loja sem Matcon:
  // PERFIL_PADRAO, e o modal é o de hoje. Vem do pdv_settings da empresa
  // ativa (usePdvSettings), então no multi-CNPJ cada loja tem a sua cara.
  // 17/12/2026: a frente perfumaria (company.segment) liga a ficha de
  // perfumaria; Matcon ligado continua vencendo.
  const perfilDaLoja = comExemplosDaFrente(perfilDoCadastro(pdvSettings, (company as any)?.segment ?? null), (company as any)?.segment ?? null);
  // 22/09/2026 (preço no cartão, docs/mockups/preco-no-cartao.html tela 2).
  // Desligada: `cartaoCfg.enabled` false, a seção Preço é a de hoje e o
  // Salvar nem manda card_price (undefined some do PATCH).
  const cartaoCfg = lerConfigDoCartao(pdvSettings);
  const taxaDoCredito = pdvSettings.card_fee_enabled === true ? Number(pdvSettings.card_fee_credit_pct || 0) : 0;

  // Alvo da edição: vem da prop, mas o banner de duplicata pode TROCAR
  // pra edição do produto que já existe sem fechar o modal.
  const [alvo, setAlvo] = useState<Product | null>(null);
  // 18/12/2026 (Perfumaria, fase 2): o item aberto é um kit? O estoque dele vem de Kits.
  const ehKit = !!(alvo && alvo.kitModo);
  const [salvando, setSalvando] = useState(false);
  const [sujo, setSujo] = useState(false);

  const [type, setType] = useState<ItemType>(initialType);
  const [nome, setNome] = useState("");
  const [preco, setPreco] = useState("");
  // Preço no cartão: o texto só vale quando `cartaoManual` (ajustado à mão);
  // no automático o campo mostra o que o % da loja dá e o Salvar grava null.
  const [cartaoTxt, setCartaoTxt] = useState("");
  const [cartaoManual, setCartaoManual] = useState(false);
  const [custo, setCusto] = useState("");
  const [unidade, setUnidade] = useState("un");
  const [stockMode, setStockMode] = useState<StockMode>("single");
  const [estoqueTxt, setEstoqueTxt] = useState("");
  const [minimoTxt, setMinimoTxt] = useState("");
  // 22/09/2026 (Matcon M0): "Compro por [x] de [n] u." — null/"" = compra
  // na mesma unidade que vende (comportamento de hoje pra quem não mexe).
  const [purchaseUnit, setPurchaseUnit] = useState<string | null>(null);
  const [purchaseFactorTxt, setPurchaseFactorTxt] = useState("");
  // Por que o estoque mudou à mão (histórico do produto). Nunca segura o Salvar.
  const [motivos, setMotivos] = useState<Escolhas>({});
  const [motivosPulados, setMotivosPulados] = useState<SentidoDaMudanca[]>([]);
  // 28/12/2026 (Matcon, produto novo): "chegaram 2 · R$ 189,00 cada". Enche o
  // estoque e o custo na medida de venda; mexer neles à mão desliga a conta.
  const [chegaram, setChegaram] = useState<{ quantidade: number | null; valor: number | null }>(NADA_CHEGOU);
  // R$ 0,084 não cabe no campo de duas casas: o valor exato vai no corpo.
  const [custoExato, setCustoExato] = useState<number | null>(null);
  const [duracao, setDuracao] = useState("");
  const [descricao, setDescricao] = useState("");
  const [material, setMaterial] = useState("");
  const [medidas, setMedidas] = useState("");
  const [cuidados, setCuidados] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [ncm, setNcm] = useState("");
  // 22/09/2026 (Matcon M2, docs/CONTRACT_MATCON.md §M2): fiscal do Simples.
  // Só o perfil Matcon mostra as perguntas (SecaoNotaFiscal); a
  // semente/gravação abaixo é neutra pra loja sem o módulo (ncm/cest
  // seguem o mesmo padrão: string vazia no estado, null no PATCH).
  const [cest, setCest] = useState("");
  const [icmsStPaid, setIcmsStPaid] = useState<boolean | null>(null);
  const [origem, setOrigem] = useState<number | null>(null);
  // 10/11/2026 (NFS-e do serviço, migration 437): só o serviço mostra e
  // grava. Produto nunca manda nenhum destes campos (undefined some do JSON).
  const [nfse, setNfse] = useState<CamposNfseDoForm>(NFSE_VAZIO);
  // 10/11/2026 (migration 442): "Sai em". null = segue o tipo (produto na
  // NFC-e, serviço na NFS-e); só a escolha diferente do tipo é gravada.
  const [notaEscolha, setNotaEscolha] = useState<NotaFiscal | null>(null);
  // 22/09/2026 (perfil Matcon): marca da ficha, peso por unidade (Entrega,
  // weight_kg) e as pilhas que já estão na prateleira (lotes do M4).
  const [marca, setMarca] = useState("");
  const [pesoTxt, setPesoTxt] = useState("");
  const [lotes, setLotes] = useState<LinhaDeLote[]>([]);
  const [cores, setCores] = useState<CorDoItem[]>([]);
  const [tamanhos, setTamanhos] = useState<string[]>([]);
  const [celulas, setCelulas] = useState<Record<string, string>>({});
  const [barras, setBarras] = useState<Record<string, string>>({});
  // 17/12/2026 (perfumaria): preço, custo e "Não vende" por apresentação,
  // com a chave do matrix. Só o perfil perfumaria mostra e grava.
  const [precosApr, setPrecosApr] = useState<Record<string, string>>({});
  const [custosApr, setCustosApr] = useState<Record<string, string>>({});
  const [naoVendeApr, setNaoVendeApr] = useState<Record<string, boolean>>({});
  // 17/12/2026 (revisão da Nina): na perfumaria a grade pode ser de
  // Apresentação (padrão no produto novo) ou de Cor e tamanho (cosmético:
  // batom, esmalte, P/M/G). Produto com cor gravada abre em Cor e tamanho.
  const [modoApresentacao, setModoApresentacao] = useState(true);
  // "Não vende" mexido fora da grade de Apresentação: o PUT leva só o
  // nao_vende. Testers lidos do GET: o controle mínimo da grade de cor e
  // tamanho só aparece para eles (em qualquer frente).
  const [naoVendeSujo, setNaoVendeSujo] = useState(false);
  const [testersLidos, setTestersLidos] = useState<string[]>([]);
  const [gradeSuja, setGradeSuja] = useState(false);
  // Quadro de cores e tamanhos (loja comum): o mínimo de cada tamanho, os
  // tamanhos que mudaram de nome desde que abriu e os mapas que ela mexeu (o
  // PUT só leva o que mudou; o resto o servidor mantém).
  const [minimosDoQuadro, setMinimosDoQuadro] = useState<Record<string, string>>({});
  const [mudancasDeNome, setMudancasDeNome] = useState<MudancaDeChave[]>([]);
  const [mapasSujos, setMapasSujos] = useState<EstadoDoQuadro["sujos"]>(MAPAS_LIMPOS);
  // Cada abertura do modal ganha um número. A hidratação da grade depende
  // dele: o modal nunca desmonta, então reabrir o MESMO produto trazia a
  // variação do cache com a mesma referência e a grade abria vazia.
  const [semente, setSemente] = useState(0);
  // Cor/tamanho gravados no próprio produto entraram na grade: o Salvar
  // grava a grade mesmo sem a lojista ter mexido nela.
  const [migrarPai, setMigrarPai] = useState(false);
  const [avisoPai, setAvisoPai] = useState<string | null>(null);
  // 15/12/2026 (Lulume): produto sem variação com cor/tamanho no próprio
  // cadastro abre em "Quantidade única". paiPendente = há cor/tamanho que
  // só vira grade se a lojista escolher "Por cor e tamanho".
  const [paiPendente, setPaiPendente] = useState(false);

  const [selecao, setSelecao] = useState<CategorySelection>(VAZIO);
  const [legado, setLegado] = useState("");
  const [ultimaUsada, setUltimaUsada] = useState(false);
  const [categoriaSuja, setCategoriaSuja] = useState(false);
  const [catSheet, setCatSheet] = useState(false);

  const [duplicatas, setDuplicatas] = useState<DuplicataRow[]>([]);
  const [dupDispensada, setDupDispensada] = useState(false);

  const [pendentes, setPendentes] = useState<FotoPendente[]>([]);
  const [progresso, setProgresso] = useState<{ feitas: number; total: number } | null>(null);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  // p-173: o editor de personalização aberto por cima do cadastro.
  const [fichaAberta, setFichaAberta] = useState(false);
  // E2: o miolo do modal trocado pela escolha "Cadastrar vários". E, com
  // algo digitado, a confirmação de saída leva para lá em vez de fechar.
  const [varios, setVarios] = useState(false);
  const [saidaParaVarios, setSaidaParaVarios] = useState(false);
  // 28/12/2026: "Ver histórico" com algo por salvar passa pela mesma pergunta.
  const [saidaParaHistorico, setSaidaParaHistorico] = useState<string | null>(null);
  // p-178: a ficha técnica (composição) aberta por cima do cadastro.
  const [composicaoAberta, setComposicaoAberta] = useState(false);
  // 20/11/2026 (A1): lojas marcadas além da ativa (a ativa está sempre),
  // a quantidade e a grade de cada outra loja, de qual loja a grade mostra
  // as quantidades e, depois do Salvar, o resultado por loja (D15).
  const [lojasMarcadas, setLojasMarcadas] = useState<string[]>([]);
  const [qtdPorLoja, setQtdPorLoja] = useState<Record<string, string>>({});
  const [celulasPorLoja, setCelulasPorLoja] = useState<Record<string, Record<string, string>>>({});
  const [gradeDe, setGradeDe] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{ pid: string; linhas: LinhaDoResultado[] } | null>(null);
  const copiaPendenteRef = useRef<CopiaPendente | null>(null);
  const copiaFeitaRef = useRef<CopiaPendente | null>(null);
  const filaEmCursoRef = useRef<Promise<void> | null>(null);
  const proximoRef = useRef<{ manter: Manter | null; herdar: CategoriaHerdada } | null>(null);
  // 20/11/2026 (A4, D13): na edição, "Levar para outra loja" e, ao salvar
  // preço ou nome de um produto que está em outras lojas, a oferta de
  // aplicar lá também.
  const [levando, setLevando] = useState<string | null>(null);
  const [levados, setLevados] = useState<Record<string, LinhaDoResultado>>({});
  const [oferta, setOferta] = useState<{ pid: string; campos: CampoParaAplicar[]; lojas: Array<{ company_id: string; nome: string }> } | null>(null);
  const [aplicando, setAplicando] = useState(false);
  // Duplicata escolhida com um cadastro em andamento: espera confirmação.
  const [dupPendente, setDupPendente] = useState<DuplicataRow | null>(null);
  // 10/11/2026 (fix estoque preso): tirar da grade cor/tamanho que ainda
  // tem peças pede confirmação antes de gravar qualquer coisa.
  const [remocaoPendente, setRemocaoPendente] = useState<{ mensagem: string; cadastrarOutro: boolean } | null>(null);
  const confirmouRemocaoRef = useRef(false);
  // A matriz que a grade leu do servidor ao abrir (por produto). Vai no PUT
  // como matrix_lida: célula igual a ela não foi mexida e o backend fica
  // com o estoque do banco — venda feita com o editor aberto não volta.
  const gradeLidaRef = useRef<{ pid: string; matriz: Record<string, number> } | null>(null);
  const quadroRef = useRef<EstadoDoQuadro | null>(null);
  /** O quadro antes da última cor ou tamanho tirado: é o que o "Desfazer" devolve. */
  const antesDeTirarRef = useRef<EstadoDoQuadro | null>(null);

  const modoEdicao = !!alvo;

  // Fornecedores do produto: estado local, gravado no Salvar (como a grade).
  const [fornLinhas, setFornLinhas] = useState<LinhaDeFornecedor[]>([]);
  const [fornSujos, setFornSujos] = useState(false);
  const { data: fornDoServidor, isLoading: fornCarregando } = useQuery({
    queryKey: ["product-suppliers", company?.id, alvo?.id],
    queryFn: () => fornecedoresDoProdutoApi.list(company!.id, alvo!.id),
    enabled: visible && !!company?.id && !!alvo?.id && !consolidatedView,
    staleTime: 30_000,
    retry: 1,
  });
  useEffect(() => {
    if (fornSujos) return;
    setFornLinhas((fornDoServidor?.suppliers || []).map((f) => ({
      supplier_id: f.supplier_id, name: f.name,
      custo: f.cost ? mascaraDeValor(Number(f.cost)) : "",
      codigo: f.supplier_code || "", principal: f.is_main,
    })));
  }, [fornDoServidor, fornSujos]);

  // 18/12/2026 (Perfumaria, fase 4): acordes da linha (família, notas,
  // fixação...). Mesmo jeito dos fornecedores: estado local, gravado no
  // Salvar depois do produto. Só o perfil perfumaria, produto, fora da visão
  // "Todas as lojas". Outras frentes: nem a leitura acontece.
  const [acordes, setAcordes] = useState<FichaOlfativa>(FICHA_VAZIA);
  const [acordesSujos, setAcordesSujos] = useState(false);
  const comAcordes = perfilDaLoja.id === "perfumaria" && type === "product" && !consolidatedView && !!company?.id;
  const { data: acordesDoServidor, isError: acordesFalhou, refetch: recarregarAcordes } = useQuery({
    queryKey: ["olfativo-ficha", company?.id, alvo?.id],
    queryFn: () => olfativoApi.ficha(company!.id, alvo!.id),
    enabled: visible && comAcordes && !!alvo?.id && !isDemo,
    staleTime: 30_000,
    retry: 1,
  });
  // O PUT troca a ficha inteira: editar sem a ficha do servidor apagaria a
  // família e as notas gravadas. Produto já salvo: o card só abre (e só
  // grava) depois que a ficha chegou. `!data` e não `isLoading`: a leitura
  // pausada (sem internet) não conta como carregada. Produto novo: não há
  // ficha a esperar.
  const acordesProntos = !alvo?.id || isDemo || acordesDoServidor !== undefined;
  const estadoDosAcordes: "pronto" | "carregando" | "erro" = acordesProntos ? "pronto" : acordesFalhou ? "erro" : "carregando";
  useEffect(() => {
    if (acordesSujos) return;
    setAcordes(fichaDoServidor(acordesDoServidor?.ficha));
    // `semente`: reabrir o MESMO produto traz o cache com a mesma referência.
  }, [acordesDoServidor, acordesSujos, semente]); // eslint-disable-line react-hooks/exhaustive-deps

  // 18/12/2026 (Joias e semijoias, fase 0): a ficha da peça (tipo, banho,
  // pedra, peso, eixo da grade…). Mesmo jeito dos acordes: estado local,
  // gravado no Salvar depois do produto (PUT /joia/produtos/:pid). Só o perfil
  // joias, produto, fora da visão "Todas as lojas". Outras frentes: nem a
  // leitura acontece. Material e dimensões vão com o produto.
  const [peca, setPeca] = useState<FichaDaPeca>(FICHA_DA_PECA_VAZIA);
  const [pecaSuja, setPecaSuja] = useState(false);
  const comPeca = perfilDaLoja.id === "joias" && type === "product" && !consolidatedView && !!company?.id;
  const { data: pecaDoServidor, isError: pecaFalhou, refetch: recarregarPeca } = useQuery({
    queryKey: ["joia-ficha", company?.id, alvo?.id],
    queryFn: () => joiaApi.ficha(company!.id, alvo!.id),
    enabled: visible && comPeca && !!alvo?.id && !isDemo,
    staleTime: 30_000,
    retry: 1,
  });
  // O PUT troca a ficha inteira: produto já salvo só abre (e só grava) a
  // ficha depois que ela chegou. Produto novo: não há ficha a esperar.
  const pecaPronta = !alvo?.id || isDemo || pecaDoServidor !== undefined;
  const estadoDaPeca: "pronto" | "carregando" | "erro" = pecaPronta ? "pronto" : pecaFalhou ? "erro" : "carregando";
  useEffect(() => {
    if (pecaSuja) return;
    setPeca(fichaDaPecaDoServidor(pecaDoServidor?.ficha));
  }, [pecaDoServidor, pecaSuja, semente]); // eslint-disable-line react-hooks/exhaustive-deps
  function mudarPeca(f: FichaDaPeca) { setPeca(f); setPecaSuja(true); setSujo(true); }

  async function salvarPeca(id: string, ficha: FichaDaPeca = peca): Promise<boolean> {
    if (!pecaSuja || !comPeca || !company?.id || !pecaPronta || isDemo) return true;
    try {
      await joiaApi.gravarFicha(company.id, id, ficha);
      qc.invalidateQueries({ queryKey: ["joia-ficha", company.id, id] });
      setPecaSuja(false);
      return true;
    } catch (err: any) {
      toast.error(err?.message || TEXTO_PECA_NAO_SALVOU);
      return false;
    }
  }

  // Falha não desfaz o produto (já gravado): avisa e deixa o modal aberto.
  async function salvarAcordes(id: string, ficha: FichaOlfativa = acordes): Promise<boolean> {
    if (!acordesSujos || !comAcordes || !company?.id || !acordesProntos) return true;
    try {
      await olfativoApi.gravarFicha(company.id, id, ficha);
      qc.invalidateQueries({ queryKey: ["olfativo-ficha", company.id, id] });
      qc.invalidateQueries({ queryKey: ["olfativo-fichas", company.id] });
      setAcordesSujos(false);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "O produto foi salvo, mas os acordes não. Salve de novo.");
      return false;
    }
  }

  // 18/12/2026 (Mecânica e Autopeças, fase 2): a ficha da peça (códigos e
  // veículos). Mesmo jeito dos acordes: estado local, gravado no Salvar
  // depois do produto; só o perfil mecânica, produto, fora da visão "Todas
  // as lojas". O PUT troca a lista inteira: só grava depois que a ficha do
  // servidor chegou (produto novo não tem o que esperar).
  const [fichaDaPeca, setFichaDaPeca] = useState<FichaDeAplicacoes>(APLICACOES_VAZIAS);
  const [fichaDaPecaSuja, setFichaDaPecaSuja] = useState(false);
  const comFichaDaPeca = perfilDaLoja.id === "mecanica" && type === "product" && !consolidatedView && !!company?.id;
  const { data: fichaDaPecaDoServidor_, isError: fichaDaPecaFalhou, refetch: recarregarFichaDaPeca } = useQuery({
    queryKey: ["aplicacoes-peca", company?.id, alvo?.id],
    queryFn: () => aplicacoesApi.ficha(company!.id, alvo!.id),
    enabled: visible && comFichaDaPeca && !!alvo?.id && !isDemo,
    staleTime: 30_000,
    retry: 1,
  });
  const fichaDaPecaPronta = !alvo?.id || isDemo || fichaDaPecaDoServidor_ !== undefined;
  const estadoDaFichaDaPeca: "pronto" | "carregando" | "erro" = fichaDaPecaPronta ? "pronto" : fichaDaPecaFalhou ? "erro" : "carregando";
  useEffect(() => {
    if (fichaDaPecaSuja) return;
    setFichaDaPeca(fichaDaPecaDoServidor_ ? aplicacoesDoServidor(fichaDaPecaDoServidor_) : APLICACOES_VAZIAS);
  }, [fichaDaPecaDoServidor_, fichaDaPecaSuja, semente]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvarFichaDaPeca(id: string, ficha: FichaDeAplicacoes = fichaDaPeca, nova = false): Promise<boolean> {
    if (!fichaDaPecaSuja || !comFichaDaPeca || !company?.id || !fichaDaPecaPronta) return true;
    try {
      const gravada = await aplicacoesApi.gravarFicha(company.id, id, ficha);
      qc.setQueryData(["aplicacoes-peca", company.id, id], gravada);
      qc.invalidateQueries({ queryKey: [CHAVE_DO_INDICE] });
      qc.invalidateQueries({ queryKey: ["aplicacoes-catalogo", company.id] });
      setFichaDaPecaSuja(false);
      return true;
    } catch (err: any) {
      // Peça nova: o modal já fechou, então "salve de novo" não serve.
      const motivo = err?.message ? ` (${String(err.message).replace(/\.$/, "")})` : "";
      toast.error(nova
        ? `A peça foi criada, mas os veículos e códigos não foram gravados${motivo}. Abra a peça e adicione de novo.`
        : `Os veículos e códigos não foram gravados${motivo}. O resto da peça foi salvo; salve de novo.`);
      return false;
    }
  }

  // Falha aqui não desfaz o produto (já gravado): avisa e deixa o modal
  // aberto para tentar de novo.
  async function salvarFornecedores(id: string): Promise<boolean> {
    if (!fornSujos || !company?.id) return true;
    try {
      await fornecedoresDoProdutoApi.save(company.id, id, corpoDosFornecedores(fornLinhas, semCusto));
      qc.invalidateQueries({ queryKey: ["product-suppliers", company.id, id] });
      qc.invalidateQueries({ queryKey: ["products"] });
      setFornSujos(false);
      return true;
    } catch (err: any) {
      toast.error(err?.message || "O produto foi salvo, mas os fornecedores não. Salve de novo.");
      return false;
    }
  }
  const productId = alvo?.id || null;
  const isProduto = type === "product";
  // O perfil é de produto: serviço usa sempre o padrão.
  // Joias: os textos da grade seguem o eixo escolhido (aro, comprimento).
  const perfil = isProduto ? perfilComEixo(perfilDaLoja, comPeca && estadoDaPeca === "pronto" ? peca.eixo : null) : PERFIL_PADRAO;
  // Perfumaria no modo Apresentação (grade sem cor).
  const gradeDeApresentacao = perfil.estoque.apresentacoes && modoApresentacao && cores.length === 0;
  const comQuadro = usaQuadro({ perfil, pdvSettings: pdvSettings as any, company: company as any, isProduto, ehKit });
  // "Por lote e tonalidade": perfil Matcon + lote ligado na config + m²/m³,
  // e só no cadastro (depois, o lote entra pela nota do fornecedor).
  const lotesDisponiveis = isProduto && !modoEdicao && perfil.estoque.lotes && usaLote(matcon, unidade);

  // ── em quais lojas o produto entra (20/11/2026, A1) ──────
  // A lista vem do servidor a cada abertura do cadastro (staleTime 0), nunca
  // do token. Só no cadastro novo de produto, fora do consolidado e do demo.
  // Sem resposta, com erro ou com menos de 2 lojas: o campo não existe e o
  // Salvar é o de hoje.
  const ativaId = company?.id ? String(company.id) : "";
  const consultaLojas = visible && !!ativaId && !alvo && !consolidatedView && !isDemo;
  const { data: lojasResp } = useQuery({
    queryKey: ["lojas-para-cadastro", ativaId],
    queryFn: () => lojasDoProdutoApi.lojasParaCadastro(ativaId),
    enabled: consultaLojas,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const campo = campoDeLojas(consultaLojas && isProduto ? lojasResp : null, ativaId);
  // A ativa está sempre marcada (A1: fixa).
  const escolhidas = lojasEscolhidas(campo, [ativaId, ...lojasMarcadas]);
  const variasLojas = escolhidas.length >= 2;
  const gradeDaLoja = variasLojas && gradeDe && gradeDe !== ativaId && escolhidas.some((l) => String(l.company_id) === gradeDe)
    ? gradeDe
    : ativaId;
  const estoqueFracionadoNasLojas = matcon.matcon_enabled && estoqueEmDecimal(unidade);
  function lerQtdDaLoja(txt: string): number {
    return estoqueFracionadoNasLojas ? (parseQtyInput(txt || "") ?? 0) : (parseInt(txt || "", 10) || 0);
  }
  function celulasDaLoja(id: string): Record<string, string> {
    return id === ativaId ? celulas : (celulasPorLoja[id] || {});
  }
  // A4: na edição, em quais lojas o par existe. Só produto próprio da loja
  // (o compartilhado já aparece em todas). Uma loja só, erro ou backend sem
  // a rota: a seção não existe e o Salvar é o de hoje.
  const consultaDaEdicao = visible && !!ativaId && !!alvo?.id && !consolidatedView && !isDemo
    && alvo?.unit !== "srv" && !alvo?.isGroupShared;
  const { data: lojasDoAlvo } = useQuery({
    queryKey: ["lojas-do-produto", ativaId, alvo?.id],
    queryFn: () => lojasDoProdutoEdicaoApi.lojasDoProduto(ativaId, String(alvo!.id)),
    enabled: consultaDaEdicao,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const emLojas = consultaDaEdicao && lojasDoAlvo && Array.isArray(lojasDoAlvo.em) ? lojasDoAlvo.em : [];
  const podeLevarPara = consultaDaEdicao && lojasDoAlvo && Array.isArray(lojasDoAlvo.pode_levar_para) ? lojasDoAlvo.pode_levar_para : [];
  const ativaNaEdicao = emLojas.some((l) => String(l.company_id) === ativaId);
  const mostraLojasDaEdicao = modoEdicao && ativaNaEdicao && (emLojas.length >= 2 || podeLevarPara.length > 0);
  // As outras lojas onde o par existe (a oferta de aplicar o preço e o nome).
  const outrasDoAlvo = emLojas.filter((l) => String(l.company_id) !== ativaId);

  async function levarPara(companyId: string) {
    if (!alvo?.id || levando) return;
    const loja = podeLevarPara.find((l) => String(l.company_id) === companyId);
    if (!loja) return;
    setLevando(companyId);
    try {
      const resp = await lojasDoProdutoApi.copiarParaLojas(ativaId, String(alvo.id), { lojas: [{ company_id: companyId, stock_qty: 0 }] });
      const r = (resp?.resultados || []).find((x) => String(x.company_id) === companyId);
      const linha = r
        ? linhaDoResultado({ ...r, company_id: companyId, nome: r.nome || loja.nome })
        : linhasDeFalhaGeral([{ company_id: companyId, nome: loja.nome }])[0];
      setLevados((m) => ({ ...m, [companyId]: linha }));
      if (linha.estado !== "erro") {
        qc.invalidateQueries({ queryKey: ["lojas-do-produto", ativaId, String(alvo.id)] });
        qc.invalidateQueries({ queryKey: ["products"] });
      }
    } catch (e: any) {
      setLevados((m) => ({ ...m, [companyId]: linhasDeFalhaGeral([{ company_id: companyId, nome: loja.nome }], e)[0] }));
    } finally {
      setLevando(null);
    }
  }

  async function aplicarNasOutras() {
    if (!oferta || aplicando) return;
    setAplicando(true);
    const nomes = oferta.lojas.map((l) => l.nome);
    try {
      const resp = await lojasDoProdutoEdicaoApi.aplicarNasLojas(ativaId, oferta.pid, {
        campos: oferta.campos, lojas: oferta.lojas.map((l) => String(l.company_id)),
      });
      const falharam = (resp?.resultados || []).filter((r) => r && r.status === "erro");
      if (falharam.length > 0) {
        const nomesQueFalharam = falharam.map((r) => r.nome || (oferta.lojas.find((l) => String(l.company_id) === String(r.company_id))?.nome) || "");
        toast.error("Não deu para aplicar na " + nomesQueFalharam.filter(Boolean).join(" e ") + ". Tente de novo pela edição.");
      } else {
        toast.success("Aplicado também na " + (nomes.length === 1 ? nomes[0] : nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1]) + ".");
      }
      qc.invalidateQueries({ queryKey: ["products"] });
    } catch (_) {
      toast.error("Não deu para aplicar na " + nomes.join(" e ") + ". Tente de novo pela edição.");
    } finally {
      setAplicando(false);
      setOferta(null);
      onClose();
    }
  }

  function alternarLoja(id: string) {
    if (id === ativaId) return;
    setLojasMarcadas((m) => (m.indexOf(id) >= 0 ? m.filter((x) => x !== id) : [...m, id]));
  }

  const filaRef = useRef<FotoPendente[]>([]);
  const panelRef = useRef<any>(null);
  // Trava SÍNCRONA do Salvar. No web o Enter chega por dois caminhos (o
  // listener de teclado do painel e o onSubmitEditing do campo) e
  // `salvando` só existe no render seguinte — sem este ref, um Enter
  // criaria o produto duas vezes.
  const salvandoRef = useRef(false);

  // ── config fiscal: a empresa emite NFC-e? ────────────────
  const { data: nfceCfg } = useQuery({
    queryKey: ["nfce-config", company?.id],
    queryFn: () => nfceApi.getConfig(company!.id),
    enabled: !!company?.id && visible,
    staleTime: 300_000,
    retry: 1,
  });
  const emiteNota = !!(nfceCfg as any)?.config?.is_active;
  // ── e NFS-e? ─────────────────────────────────────────────
  // Decisão do dono (10/11/2026): a seção só existe para quem emite NFS-e
  // (nfse_config ativa; no consolidado, ao menos uma loja). Para as outras
  // some, e o Salvar não manda nem trava nada dela.
  // Migration 442: o produto também pergunta — quem emite NFS-e vê o "Sai
  // em", e o produto que sai na NFS-e ganha a seção (o estoque não muda).
  const emiteNfse = useEmiteNfse(visible);
  const unitDoItem = isProduto ? unidade : "srv";
  const notaDoItem: NotaFiscal = notaEscolha ?? notaPadraoDoTipo(unitDoItem);
  const comNfse = emiteNfse && notaDoItem === "nfse";

  // ── variações do item em edição ──────────────────────────
  const { data: variacoes } = useQuery({
    queryKey: ["productVariations", company?.id, productId],
    queryFn: () => productsVariationsApi.get(company!.id, productId!),
    enabled: !!company?.id && !!productId && visible,
    staleTime: 30000,
  });
  const variacoesRef = useRef<any>(null);
  useEffect(() => { variacoesRef.current = variacoes || null; }, [variacoes]);

  // Hidratação da grade (suporte 10/09/2026). Três regras:
  //  1. roda a cada ABERTURA (semente), não só quando `variacoes` muda;
  //  2. dado mais novo (o refetch depois de um Salvar, ou o cache velho
  //     sendo trocado pelo fresco) re-hidrata — a menos que a lojista já
  //     tenha mexido na grade, e aí o que está na tela vence;
  //  3. cor e tamanho gravados no próprio produto entram na grade
  //     (mesclarPaiNaGrade) e o Salvar os formaliza como variação.
  const gradeTocadaRef = useRef(false);
  useEffect(() => {
    if (!visible || !alvo || !variacoes) return;
    const doProduto = String((variacoes as any).product_id || "");
    if (doProduto && doProduto !== String(alvo.id)) return;
    if (gradeTocadaRef.current) return;
    // 14/11/2026: cor sem nome gravado mostra o pedaço do sufixo (ou a
    // paleta), mas esse nome não volta no Salvar (nomeDaCorParaGravar).
    const cs: CorDoItem[] = coresDoServidor(variacoes.colors, (h) => hexToName(h));
    const zs = variacoes.sizes || [];
    const cel: Record<string, string> = {};
    const matriz = normalizarMapaDaGrade<number>(variacoes.matrix);
    Object.keys(matriz).forEach((k) => { cel[k] = String(matriz[k] ?? 0); });
    gradeLidaRef.current = { pid: String(alvo.id), matriz: { ...matriz } };
    const temVariacoes = cs.length > 0 || zs.length > 0;
    // 15/12/2026 (Lulume): sem variação no servidor, cor/tamanho do produto
    // NÃO vira grade sozinho. Antes, abrir um produto simples com "M" no
    // tamanho trocava para a grade: o campo de quantidade sumia e o que a
    // lojista digitava não gravava. A conversão agora é escolha dela
    // (onStockMode("variants") -> converterPaiEmGrade).
    if (!temVariacoes) {
      setPaiPendente(!!(String(alvo.color || "").trim() || String(alvo.size || "").trim()));
      setMigrarPai(false);
      setAvisoPai(null);
      return;
    }
    setPaiPendente(false);
    const m = mesclarPaiNaGrade({
      cores: cs, tamanhos: zs, celulas: cel,
      paiCor: alvo.color, paiTamanho: alvo.size,
      // Com variações, `stock` já é a soma delas (mapApiProduct).
      paiEstoque: temVariacoes ? 0 : alvo.stock,
      nomeParaHex: nameToHex,
      hexParaNome: (h) => hexToName(h) || h,
      keyFn: matrixKey,
    });
    if (!m.cores.length && !m.tamanhos.length) {
      setMigrarPai(false);
      setAvisoPai(null);
      return;
    }
    setCores(m.cores);
    // 23/11/2026 (p-200): o banco devolve os tamanhos fora de ordem
    // (36, 44, 42...; M, P, G). Ordena ao ler; as cores ficam como vieram.
    setTamanhos(ordenarTamanhos(m.tamanhos));
    // A grade nasce com o que está no banco e daí em diante é local: só
    // o Salvar a manda de volta.
    setCelulas(m.celulas);
    setBarras(normalizarMapaDaGrade<string>(variacoes.barcodes));
    const apr = apresentacoesDoServidor(variacoes, normalizarMapaDaGrade);
    setPrecosApr(apr.precos);
    setCustosApr(apr.custos);
    setNaoVendeApr(apr.naoVende);
    setTestersLidos(Object.keys(apr.naoVende));
    setNaoVendeSujo(false);
    setMinimosDoQuadro(minimosLidos(normalizarMapaDaGrade<number | null>(variacoes.stock_min)));
    setMudancasDeNome([]);
    setMapasSujos(MAPAS_LIMPOS);
    setModoApresentacao(m.cores.length === 0);
    setStockMode("variants");
    setGradeSuja(false);
    setMigrarPai(m.mesclou);
    setAvisoPai(m.aviso);
  }, [variacoes, semente, visible, alvo]);
  const servidorTemVariacoes = !!variacoes && (((variacoes.colors || []).length > 0) || ((variacoes.sizes || []).length > 0));
  const variacoesCarregadas = !!variacoes && !!alvo
    && (!(variacoes as any).product_id || String((variacoes as any).product_id) === String(alvo.id));

  // ── galeria (só existe com produto persistido) ───────────
  const galeria = useGaleriaDoProduto(productId);
  const capaDoServidor = capaDa(galeria.principal)?.url || null;
  const primeiraPendente = pendentes.find((f) => f.corHex == null);
  const capaUrl = modoEdicao
    ? capaDoServidor
    : (primeiraPendente ? "data:" + primeiraPendente.contentType + ";base64," + primeiraPendente.base64 : null);

  // ── semear / limpar ──────────────────────────────────────
  const semear = useCallback((prod: Product | null, tipo: ItemType, manter?: Manter | null, herdar?: CategoriaHerdada | null) => {
    const t: ItemType = prod ? (prod.unit === "srv" ? "service" : "product") : tipo;
    setAlvo(prod);
    setFichaAberta(false);
    setComposicaoAberta(false);
    setType(t);
    setFornLinhas([]);
    setFornSujos(false);
    setAcordes(FICHA_VAZIA);
    setAcordesSujos(false);
    setFichaDaPeca(APLICACOES_VAZIAS);
    setFichaDaPecaSuja(false);
    setPeca(FICHA_DA_PECA_VAZIA);
    setPecaSuja(false);
    setNome(prod?.name || "");
    setPreco(prod ? mascaraDeValor(prod.price) : "");
    const cardPrice = prod && prod.cardPrice != null && prod.cardPrice > 0 ? prod.cardPrice : null;
    setCartaoManual(cardPrice != null);
    setCartaoTxt(cardPrice != null ? mascaraDeValor(cardPrice) : "");
    setCusto(prod ? mascaraDeValor(prod.cost) : "");
    setUnidade(manter ? manter.unidade : (prod && prod.unit && prod.unit !== "srv" ? prod.unit : "un"));
    // Matcon M0: estoque/mínimo em decimal com vírgula quando a unidade é
    // fracionada e o toggle está ligado — senão, o mesmo String(inteiro)
    // de sempre (fmtQty de um inteiro sem unit é só o número).
    const unidadeSemente = prod && prod.unit && prod.unit !== "srv" ? prod.unit : "un";
    const decimalNaSemente = matcon.matcon_enabled && estoqueEmDecimal(unidadeSemente);
    setEstoqueTxt(prod ? (decimalNaSemente ? qtdParaCampo(prod.stock) : String(prod.stock)) : "");
    setMinimoTxt(prod ? (decimalNaSemente ? qtdParaCampo(prod.minStock) : String(prod.minStock)) : "");
    setChegaram(NADA_CHEGOU);
    setMotivos({}); setMotivosPulados([]);
    setCustoExato(null);
    setPurchaseUnit(manter ? manter.purchaseUnit : ((prod as any)?.purchaseUnit ?? null));
    setPurchaseFactorTxt(manter ? manter.purchaseFactorTxt : ((prod as any)?.purchaseFactor != null ? qtdParaCampo((prod as any).purchaseFactor) : ""));
    setMarca(prod?.brand || "");
    setPesoTxt(prod?.weightKg != null && prod.weightKg > 0 ? fmtQty(prod.weightKg) : "");
    setLotes([]);
    const bruto = prod?.notes || "";
    if (t === "service") {
      // A coluna manda; sem coluna, o sufixo antigo da descrição é lido e
      // migra na próxima gravação. Um sufixo que não vira número
      // ("meio período") FICA na descrição — migrar apagando o que ela
      // escreveu seria pior que não migrar.
      const d = lerDuracaoDoServico(bruto, prod?.durationMinutes ?? null);
      setDescricao(d.descricao);
      setDuracao(d.duracaoTxt);
    } else {
      setDescricao(bruto);
      setDuracao("");
    }
    setMaterial((prod as any)?.material || "");
    setMedidas((prod as any)?.medidas || "");
    setCuidados((prod as any)?.cuidados || "");
    setSku(prod && prod.code && prod.code !== "---" ? prod.code : "");
    setBarcode(prod?.barcode || "");
    setNcm(manter ? manter.ncm : (prod?.ncm || ""));
    setCest(manter ? manter.cest : ((prod as any)?.cest || ""));
    setIcmsStPaid(manter ? manter.icmsStPaid : ((prod as any)?.icmsStPaid ?? null));
    setOrigem(manter ? manter.origem : ((prod as any)?.origem ?? null));
    setNfse(nfseDoProduto(prod));
    setNotaEscolha(lerNotaFiscal(prod?.notaFiscal));
    setCores([]);
    setTamanhos([]);
    setCelulas({});
    setBarras({});
    setPrecosApr({});
    setCustosApr({});
    setNaoVendeApr({});
    setTestersLidos([]);
    setNaoVendeSujo(false);
    setMinimosDoQuadro({});
    setMudancasDeNome([]);
    setMapasSujos(MAPAS_LIMPOS);
    setModoApresentacao(true);
    setGradeSuja(false);
    // Perfumaria: produto novo já abre na grade de Apresentação.
    const aprNoNovo = !prod && t === "product" && perfilDaLoja.estoque.apresentacoes;
    setStockMode(prod?.has_variants || aprNoNovo ? "variants" : "single");
    gradeTocadaRef.current = false;
    setMigrarPai(false);
    setAvisoPai(null);
    setPaiPendente(false);
    setSemente((n) => n + 1);
    setDuplicatas([]);
    setDupDispensada(false);
    setPendentes([]);
    setProgresso(null);
    setSujo(false);
    setCategoriaSuja(false);
    setCatSheet(false);
    setConfirmarSaida(false);
    setDupPendente(null);
    setLojasMarcadas([]);
    setQtdPorLoja({});
    setCelulasPorLoja({});
    setGradeDe(null);
    setResultado(null);
    copiaPendenteRef.current = null;
    setLevando(null);
    setLevados({});
    setOferta(null);
    setAplicando(false);

    if (prod) {
      setSelecao(VAZIO);
      setLegado(prod.category || "");
      setUltimaUsada(false);
    } else {
      // Cadastro novo abre sem categoria. Só o "cadastrar outro" traz a
      // do item que acabou de ser salvo.
      setSelecao(herdar ? herdar.selecao : VAZIO);
      setLegado(herdar ? herdar.legado : "");
      setUltimaUsada(!!herdar && (!!herdar.selecao.primaryCategoryId || !!herdar.legado));
    }
  }, [company?.id, matcon.matcon_enabled, perfilDaLoja]);

  useEffect(() => {
    if (!visible) return;
    semear(editProduct || null, initialType);
    setCatSheet(!!abrirNaCategoria);
    setSaidaParaVarios(false);
    setVarios(!!cadastrarVarios?.abrirNaEscolha && !editProduct && initialType === "product");
    // Semeia UMA vez por abertura: o modal é dono do próprio estado
    // depois disso (salvar invalida a lista de produtos, e a prop
    // editProduct chegaria de volta sobrescrevendo o que está na tela).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Painel de estreia (30/12/2026): a foto da primeira peça, tirada no próprio
  // toque do botão, entra na fila como se fosse escolhida aqui. Depois do
  // semear, que limpa a fila.
  const chegouFoto = useFotoDaPrimeiraPeca((s) => !!s.foto);
  useEffect(() => {
    if (!visible || !chegouFoto || editProduct || initialType !== "product") return;
    const foto = useFotoDaPrimeiraPeca.getState().pegar();
    if (!foto) return;
    setPendentes((f) => [...f, { id: "primeira-" + foto.em, corHex: null, base64: foto.base64, contentType: foto.contentType }]);
    // Quem fotografou tem a peça na mão: a quantidade começa em 1, à vista e
    // editável. Com zero ela não apareceria no Caixa.
    setEstoqueTxt((q) => q || "1");
  }, [visible, chegouFoto, editProduct, initialType]);

  // ── categoria ────────────────────────────────────────────
  const noEscolhido = selecao.primaryCategoryId ? categoriaPorId[selecao.primaryCategoryId] : null;
  const categoriaRotulo = selecao.primaryCategoryId
    ? (breadcrumbLabel(selecao.primaryCategoryId) || noEscolhido?.name || legado)
    : legado;
  // Na edição a tela só conhece o nome da categoria. Se ele é de uma
  // categoria só da árvore, a folha já abre com ela como principal: o "+"
  // acrescenta outra em vez de trocar a que o produto tem.
  const daArvore = !selecao.primaryCategoryId && legado
    ? Object.values(categoriaPorId || {}).filter((c) => c.name === legado)
    : [];
  const selecaoDaFolha = daArvore.length === 1 ? { ...selecao, primaryCategoryId: daArvore[0].id } : selecao;
  const categoriaFinal = noEscolhido ? noEscolhido.name : (legado || (isProduto ? "Produtos" : "Servicos"));
  const categoriaEscolhida = noEscolhido ? noEscolhido.name : (legado || null);
  const categoriasLegado = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products]
  );

  // ── checagem de duplicata ────────────────────────────────
  useEffect(() => {
    const trimmed = nome.trim();
    if (!visible || modoEdicao || !isProduto || dupDispensada || trimmed.length < 2 || !company?.id) {
      setDuplicatas([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await companiesApi.checkDuplicate(company.id, trimmed);
        setDuplicatas((res.duplicates || []) as DuplicataRow[]);
      } catch (_) {
        setDuplicatas([]);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [nome, company?.id, visible, modoEdicao, isProduto, dupDispensada]);

  // ── o que impede salvar ──────────────────────────────────
  const precoNum = valorDaMascara(preco);
  // Serviço: código da NFS-e pela metade também trava (vazio não).
  const bloqueios = comNfse
    ? [...motivosQueBloqueiam({ nome, preco: precoNum, ncm, isProduto }), ...bloqueiosDaNfse(nfse, MOSTRAR_ALIQUOTA_ISS)]
    : motivosQueBloqueiam({ nome, preco: precoNum, ncm, isProduto });
  const podeSalvar = bloqueios.length === 0 && !salvando;

  function converterPaiEmGrade() {
    if (!alvo) return;
    const m = mesclarPaiNaGrade({
      cores: [], tamanhos: [], celulas: {},
      paiCor: alvo.color, paiTamanho: alvo.size,
      // A quantidade que está no campo agora, não a de quando abriu.
      paiEstoque: parseInt(estoqueTxt || "0", 10) || 0,
      nomeParaHex: nameToHex,
      hexParaNome: (h) => hexToName(h) || h,
      keyFn: matrixKey,
    });
    gradeTocadaRef.current = true;
    setCores(m.cores);
    setTamanhos(ordenarTamanhos(m.tamanhos));
    setCelulas(m.celulas);
    setStockMode("variants");
    setMigrarPai(m.mesclou);
    setAvisoPai(m.aviso);
    setPaiPendente(false);
    setGradeSuja(true);
    setSujo(true);
  }

  // ── montar o corpo do produto ────────────────────────────
  function montarProduto(id: string): Product {
    const temVariantes = isProduto && stockMode === "variants" && (cores.length > 0 || tamanhos.length > 0);
    // Se a grade vai ser gravada neste Salvar, o PATCH já leva o total
    // dela: o PUT /variations grava o mesmo número logo depois, e se ele
    // falhar o estoque do pai não fica zerado (era o risco de converter
    // um produto antigo com cor/tamanho no próprio item).
    const vaiGravarGrade = temVariantes && (!modoEdicao || gradeSuja || migrarPai);
    const estoqueDaGrade = vaiGravarGrade
      ? totalDaMatriz(matrizQueVaiNoPut())
      : 0;
    // 22/09/2026 (Matcon M0): unidade fracionada (m², kg…) com o toggle
    // ligado aceita decimal (parseQtyInput, vírgula BR); qualquer outro
    // caso continua parseInt — igual a hoje, inclusive pra quem não é
    // Matcon (a unidade decide, não a loja).
    // Milheiro entra junto (estoqueEmDecimal): depois de vender 500 tijolos
    // o estoque fica em 19,5 mlh, e o parseInt salvaria 19 — 500 tijolos a
    // menos a cada vez que alguém mexe no preço (QA 22/09/2026).
    const estoqueFracionado = matcon.matcon_enabled && estoqueEmDecimal(unidade);
    const estoqueSimples = estoqueFracionado ? (parseQtyInput(estoqueTxt) ?? 0) : (parseInt(estoqueTxt, 10) || 0);
    const minimoSimples = estoqueFracionado ? (parseQtyInput(minimoTxt) ?? 0) : (parseInt(minimoTxt, 10) || 0);
    const fatorCompra = purchaseFactorTxt.trim() ? parseQtyInput(purchaseFactorTxt) : null;
    // 22/09/2026 (perfil Matcon): por lote, o estoque do produto é a soma
    // das pilhas — ninguém digita o total duas vezes. Cada pilha vira um
    // lote depois do POST (gravarLotes).
    const porLote = isProduto && stockMode === "lots";
    const estoqueDosLotes = porLote ? totalDosLotes(lotes, parseQtyInput) : 0;
    return {
      id,
      name: nome.trim(),
      code: sku.trim() || (alvo?.code && alvo.code !== "---" ? alvo.code : "---"),
      barcode: barcode.trim(),
      category: categoriaFinal,
      price: precoNum,
      // Preço no cartão: undefined com a opção desligada (não toca na
      // coluna), null no automático, o valor quando ajustado à mão.
      cardPrice: gravacaoDoPrecoNoCartao(cartaoCfg.enabled, cartaoManual, valorDaMascara(cartaoTxt)),
      // 03/11/2026 — custo oculto: quem não vê o custo não manda o campo
      // (undefined some do JSON e o PATCH não toca no custo gravado).
      cost: semCusto ? (undefined as any) : custoExato ?? valorDaMascara(custo),
      // Produto com variantes guarda o estoque NAS variantes (migration
      // que zerou products.stock_qty do pai). Reescrever o total aqui
      // ressuscitaria o estoque fantasma no pai.
      // Com variações e grade que NÃO vai ser gravada, stock fica undefined
      // e some do JSON: o PATCH não toca no estoque do pai, que é a soma
      // das variações gravada pelo último PUT (auditoria 10/09).
      // 18/12/2026 (Perfumaria, fase 2): kit (kitModo) nunca grava estoque
      // aqui. No "na hora" o número da tela é o "dá para montar"; no pronto
      // quem mexe é o Montar kits / Desmontar. undefined some do PATCH.
      stock: !isProduto ? 0 : (ehKit ? (undefined as any) : temVariantes ? (vaiGravarGrade ? estoqueDaGrade : (undefined as any)) : (porLote ? estoqueDosLotes : estoqueSimples)),
      minStock: isProduto ? minimoSimples : 0,
      unit: isProduto ? unidade : "srv",
      // 22/09/2026 (Matcon M0): "Compro por [x] de [n] u." — fator vazio
      // vira null NOS DOIS (limpa a conversão inteira), nunca undefined:
      // undefined some do PATCH e deixaria uma conversão antiga presa.
      purchaseUnit: isProduto && fatorCompra != null ? (purchaseUnit || null) : null,
      purchaseFactor: isProduto ? (fatorCompra ?? null) : null,
      // "Vendo a embalagem fechada" num produto que tinha conversão: o corpo
      // precisa levar null (useProducts.buildBody troca null por "não mexe").
      ...(perfil.vendoPorNoPreco && isProduto && fatorCompra == null && (alvo as any)?.purchaseFactor ? { limparConversao: true } : {}),
      brand: alvo?.brand || "",
      // A descrição é só a descrição. A duração tem coluna própria desde
      // a migration 323 — e gravar aqui SEM o sufixo é o que tira o
      // "| Duração: 45 min" do serviço antigo na primeira gravação.
      // Serviço: duração que não vira número ("sob consulta") volta para o
      // fim da descrição em vez de sumir (gravacaoDaDuracao).
      notes: isProduto ? descricao.trim() : gravacaoDaDuracao(descricao, duracao).notes,
      durationMinutes: isProduto ? undefined : gravacaoDaDuracao(descricao, duracao).durationMinutes,
      material: isProduto ? material.trim() : "",
      medidas: isProduto ? medidas.trim() : "",
      cuidados: isProduto ? cuidados.trim() : "",
      color: alvo?.color || "",
      size: alvo?.size || "",
      ncm: isProduto ? ncm : "",
      // 22/09/2026 (Matcon M2): vazio vira null (limpa), nunca undefined —
      // undefined sumiria do PATCH e deixaria um valor antigo preso
      // (mesma regra do purchaseUnit/purchaseFactor do M0, useProducts.buildBody).
      cest: isProduto && cest.trim() ? cest.trim() : null,
      icmsStPaid: isProduto ? icmsStPaid : null,
      origem: isProduto ? origem : null,
      // 22/09/2026 (perfil Matcon). Fora do perfil os dois ficam undefined,
      // somem do JSON e o POST/PATCH não toca nas colunas — igual a hoje.
      // Dentro dele, vazio vira null (limpa), como o purchaseFactor.
      weightKg: isProduto && perfil.entrega
        ? (pesoTxt.trim() ? parseQtyInput(pesoTxt) : null)
        : undefined,
      marca: isProduto && perfil.descricao.ficha.some((l) => l.campo === "brand") ? marca.trim() : undefined,
      // 10/11/2026 (NFS-e do serviço): vazio vira null (segue o padrão da
      // empresa). Produto, ou loja que não emite NFS-e (seção fora da
      // tela): nada — as chaves nem existem no objeto e o que estiver
      // gravado fica como está.
      ...(comNfse ? gravacaoDaNfse(nfse, MOSTRAR_ALIQUOTA_ISS) : {}),
      // "Sai em" (migration 442): só quem emite NFS-e e só quando muda o que
      // está gravado (no cadastro novo, só a escolha diferente do tipo).
      // undefined = não vai no corpo; null = volta a seguir o tipo.
      notaFiscal: notaDoCorpo(),
    } as Product;
  }

  function notaDoCorpo(): NotaFiscal | null | undefined {
    if (!emiteNfse) return undefined;
    const gravada = gravacaoDaNota(notaDoItem, unitDoItem);
    const antes = alvo ? lerNotaFiscal(alvo.notaFiscal) : null;
    return gravada === antes ? undefined : gravada;
  }

  // ── gravações ────────────────────────────────────────────
  // Nome da cor que a lojista conhece, mesmo depois de ela sair da tela.
  function nomeDaCorDoServidor(hex: string): string {
    const h = String(hex || "").toUpperCase();
    const doServidor = ((variacoesRef.current?.colors || []) as Array<{ hex: string; name: string | null; name_sugerido?: string | null }>)
      .find((c) => String(c.hex || "").toUpperCase() === h);
    return (doServidor && (doServidor.name || doServidor.name_sugerido)) || hexToName(h) || h;
  }

  function matrizQueVaiNoPut(): MatrixMap {
    return matrizDaGrade(cores, tamanhos, celulas, matrizDoServidor(), matrixKey);
  }
  // O que o servidor tem, com os nomes de tamanho que estão na tela.
  function matrizDoServidor(): Record<string, number> {
    return comOsNomesDeAgora<number>(variacoesRef.current?.matrix, mudancasDeNome);
  }

  // Tamanho que mudou de nome é a MESMA linha no servidor: muda o nome nela
  // antes do PUT. Só pelo PUT, a linha antiga sairia e nasceria outra, sem a
  // foto, a promoção e o histórico.
  async function renomearNoServidor(id: string, chaves: string[]): Promise<boolean> {
    const mudancas = mudancasVivas(mudancasDeNome, chaves);
    if (!mudancas.length) return true;
    try {
      const r: any = await companiesApi.variants(company!.id, id);
      for (const passo of passosDeRenome(r?.variants, mudancas)) {
        await companiesApi.updateVariant(company!.id, id, passo.id, { attributes: passo.attributes });
      }
      return true;
    } catch (_) {
      toast.error(TQ.nomeNaoMudou);
      return false;
    }
  }

  // O que mudou de número à mão no produto que já existia, e a pergunta disso.
  function perguntasDoMotivo(): Pergunta[] {
    if (!modoEdicao || !alvo || !historicoDe || !isProduto || ehKit) return [];
    if (stockMode === "single") {
      if (servidorTemVariacoes || !estoqueTxt.trim()) return [];
      const de = Number(alvo.stock) || 0;
      const para = Number(montarProduto(alvo.id).stock) || 0;
      return de === para ? [] : perguntasDoEstoque([{ chave: "", rotulo: "", de, para }]);
    }
    const lida = gradeLidaRef.current && gradeLidaRef.current.pid === String(alvo.id) ? gradeLidaRef.current.matriz : null;
    if (stockMode !== "variants" || !gradeSuja || !lida) return [];
    return perguntasDoEstoque(mudouNaGrade(comOsNomesDeAgora<number>(lida, mudancasDeNome), matrizQueVaiNoPut(), (k) => {
      const [hex, tamanho] = k.split("|");
      const cor = hex ? (cores.find((c) => c.hex.toUpperCase() === hex.toUpperCase())?.name || nomeDaCorDoServidor(hex)) : "";
      return [cor, tamanho].filter(Boolean).join(" · ");
    }));
  }

  async function salvarVariacoes(id: string, confirmouRemocao = false): Promise<boolean> {
    if (!company?.id) return false;
    try {
      const anterior = variacoesRef.current || {};
      const matriz: MatrixMap = matrizQueVaiNoPut();
      const chaves = Object.keys(matriz);
      // Código de barras: o que está na tela vence; o que não está na
      // tela mas sobreviveu à mudança de cores/tamanhos é preservado.
      const guardados = preservarValores<string>(chaves, comOsNomesDeAgora<string>(anterior.barcodes, mudancasDeNome));
      // No quadro, apagar o código apaga mesmo.
      if (comQuadro) chaves.forEach((k) => { if (barras[k] === "") delete guardados[k]; });
      if (!(await renomearNoServidor(id, chaves))) return false;
      const doForm: Record<string, string> = {};
      chaves.forEach((k) => { if ((barras[k] || "").trim()) doForm[k] = barras[k].trim(); });
      const lida = gradeLidaRef.current && gradeLidaRef.current.pid === String(id) ? gradeLidaRef.current.matriz : null;
      const motivo = motivoParaGravar(perguntasDoMotivo(), motivos);
      await productsVariationsApi.save(company.id, id, {
        // 14/11/2026: só o nome gravado ou escolhido; o que a tela só mostrava vai null.
        // 14/11/2026 (CP4a): nome que ela escreveu ou trocou vai confirmado.
        colors: cores.map((c) => ({ hex: c.hex, name: nomeDaCorParaGravar(c), ...(c.nomeConfirmado ? { name_confirmado: true } : {}) })),
        sizes: tamanhos,
        matrix: matriz,
        barcodes: { ...guardados, ...doForm },
        // 17/12/2026: só o perfil perfumaria manda os mapas. Sem eles (as
        // outras frentes), o servidor mantém o que está gravado.
        // Revisão da Nina: só no modo Apresentação. Na grade de cor e
        // tamanho vai só o nao_vende, e só se ele foi mexido.
        ...(gradeDeApresentacao
          ? mapasDaApresentacao(chaves, precosApr, custosApr, naoVendeApr, { semCusto })
          : naoVendeSujo ? { nao_vende: mapasDaApresentacao(chaves, {}, {}, naoVendeApr).nao_vende } : {}),
        // 28/12/2026 (quadro): "Outro preço para alguns tamanhos", o custo e o
        // mínimo de cada tamanho. O mapa vai inteiro, e só se ela mexeu nele.
        ...(comQuadro && mapasSujos.precos ? { prices: mapasDaApresentacao(chaves, precosApr, {}, {}).prices } : {}),
        ...(comQuadro && mapasSujos.custos && !semCusto ? { costs: mapasDaApresentacao(chaves, {}, custosApr, {}).costs } : {}),
        ...(comQuadro && GRAVA_MINIMO_POR_TAMANHO && mapasSujos.minimos ? { stock_min: minimosParaGravar(chaves, minimosDoQuadro) } : {}),
        ...(lida ? { matrix_lida: comOsNomesDeAgora<number>(lida, mudancasDeNome) } : {}),
        ...(confirmouRemocao ? { confirmar_remocao_com_estoque: true } : {}),
        ...(motivo ? { motivo_estoque: motivo } : {}),
      });
      qc.invalidateQueries({ queryKey: ["productVariations", company.id, id] });
      qc.invalidateQueries({ queryKey: ["products", company.id] });
      return true;
    } catch (e: any) {
      // O servidor viu peças que a tela não via (chegou estoque com o
      // editor aberto): a mesma pergunta, com o texto dele.
      if (e?.status === 409 && e?.data?.code === "GRADE_REMOCAO_COM_ESTOQUE") {
        setRemocaoPendente({ mensagem: e?.message || "", cadastrarOutro: false });
        return false;
      }
      toast.error(e?.message || "Erro ao salvar cores e tamanhos");
      return false;
    }
  }

  async function gravarLotes(id: string) {
    if (!company?.id) return;
    const linhas = lotesParaGravar(lotes, parseQtyInput);
    let falhas = 0;
    for (const l of linhas) {
      try {
        await matconApi.createLot(company.id, id, l);
      } catch (_) {
        falhas++;
      }
    }
    if (linhas.length > 0) qc.invalidateQueries({ queryKey: ["products", company.id] });
    if (falhas > 0) {
      toast.error(falhas === 1
        ? "O produto foi salvo com o estoque total, mas um lote não foi gravado."
        : "O produto foi salvo com o estoque total, mas " + falhas + " lotes não foram gravados.");
    }
  }

  function vincularCategoria(id: string) {
    if (!selecao.primaryCategoryId) return;
    try {
      assignProductCategories(id, {
        primary_category_id: selecao.primaryCategoryId,
        also_in: selecao.alsoInIds,
      });
    } catch (_) { /* o produto já existe; o vínculo vira pendência */ }
  }

  // A1: com cópia para outras lojas, a cópia espera o vínculo da categoria
  // (a outra loja recebe a categoria da origem). Falha não trava a cópia:
  // o toast do vínculo já avisa.
  async function vincularCategoriaEsperando(id: string): Promise<void> {
    if (!selecao.primaryCategoryId) return;
    if (typeof assignProductCategoriesAsync !== "function") { vincularCategoria(id); return; }
    try {
      await assignProductCategoriesAsync(id, {
        primary_category_id: selecao.primaryCategoryId,
        also_in: selecao.alsoInIds,
      });
    } catch (_) { /* o produto já existe; o vínculo vira pendência */ }
  }

  // A fila roda a partir do ref: fechar o modal no meio não cancela nada,
  // e uma foto que falha não derruba as outras — o toast conta no fim.
  async function subirFila(id: string) {
    const fila = ordenarFilaDeFotos(filaRef.current, cores.map((c) => c.hex));
    filaRef.current = [];
    if (!fila.length || !company?.id) { setProgresso(null); return; }
    let falhas = 0;
    for (let i = 0; i < fila.length; i++) {
      setProgresso({ feitas: i, total: fila.length });
      try {
        await productImagesApi.upload(company.id, id, {
          content: fila[i].base64,
          content_type: fila[i].contentType,
          color_hex: fila[i].corHex ? chaveDaCor(fila[i].corHex) : null,
        });
      } catch (_) {
        falhas++;
      }
    }
    setProgresso(null);
    qc.invalidateQueries({ queryKey: ["productImages", company.id, id] });
    qc.invalidateQueries({ queryKey: ["products", company.id] });
    if (falhas > 0) {
      toast.error(falhas === 1
        ? "Uma foto não subiu. Abra o item e tente de novo."
        : falhas + " fotos não subiram. Abra o item e tente de novo.");
    }
  }

  // ── cópia para as outras lojas (20/11/2026, A1) ──────────
  // O que cada outra loja recebe, lido da tela no momento do Salvar.
  function montarCopia(pid: string, pecasDaOrigem: number): CopiaPendente | null {
    if (!variasLojas || !ativaId) return null;
    const comGrade = isProduto && stockMode === "variants" && (cores.length > 0 || tamanhos.length > 0);
    const outras = escolhidas.filter((l) => String(l.company_id) !== ativaId);
    if (!outras.length) return null;
    const daOrigem = escolhidas.find((l) => String(l.company_id) === ativaId);
    return {
      origem: ativaId,
      pid,
      comGrade,
      lojas: outras.map((l) => {
        const id = String(l.company_id);
        const estoque: EstoqueDaLojaNaCopia = comGrade
          ? { tipo: "grade", matriz: matrizDaGrade(cores, tamanhos, celulasPorLoja[id] || {}, null, matrixKey) }
          : (stockMode === "lots" ? { tipo: "zero" } : { tipo: "simples", qtd: lerQtdDaLoja(qtdPorLoja[id] || "") });
        return { company_id: id, nome: l.nome, estoque };
      }),
      linhaDaOrigem: {
        company_id: ativaId, nome: daOrigem ? daOrigem.nome : "",
        estado: "criado", texto: textoDeCriado(pecasDaOrigem), podeTentar: false, avisoFiscal: false,
      },
    };
  }

  function aplicarNoResultado(pid: string, linhas: LinhaDoResultado[]) {
    setResultado((r) => (r && r.pid === pid ? { ...r, linhas: mesclarResultado(r.linhas, linhas) } : r));
  }

  // Só sai depois da última foto da fila (a outra loja nasce com as fotos)
  // e, com grade, com o id de cada variante da origem. Falha de rede vira
  // "Tentar de novo" em cada loja pedida; o produto da origem fica.
  async function executarCopia(copia: CopiaPendente, espera: Promise<void> | null, so?: string[]) {
    const alvos = so ? copia.lojas.filter((l) => so.indexOf(l.company_id) >= 0) : copia.lojas;
    if (!alvos.length) return;
    aplicarNoResultado(copia.pid, linhasCriando(alvos));
    if (espera) { try { await espera; } catch (_) { /* a fila já avisa por toast */ } }
    let ids: Record<string, string> | null = null;
    if (copia.comGrade) {
      try {
        const v: any = await companiesApi.variants(copia.origem, copia.pid);
        ids = idsDasVariantes(v?.variants);
      } catch (_) {
        ids = null;
      }
    }
    const { pedido, faltouVariante } = pedidoDeCopia(alvos.map((l) => ({ company_id: l.company_id, estoque: l.estoque })), ids);
    if ((copia.comGrade && !ids) || faltouVariante) {
      aplicarNoResultado(copia.pid, linhasDeFalhaGeral(alvos));
      return;
    }
    try {
      const resp = await lojasDoProdutoApi.copiarParaLojas(copia.origem, copia.pid, pedido);
      const nomes: Record<string, string> = {};
      alvos.forEach((l) => { nomes[l.company_id] = l.nome; });
      const voltaram = (resp?.resultados || [])
        .filter((r) => r && r.company_id && nomes[String(r.company_id)] !== undefined)
        .map((r) => linhaDoResultado({ ...r, company_id: String(r.company_id), nome: r.nome || nomes[String(r.company_id)] }));
      const semResposta = alvos.filter((l) => !voltaram.some((x) => x.company_id === l.company_id));
      aplicarNoResultado(copia.pid, [...voltaram, ...linhasDeFalhaGeral(semResposta)]);
    } catch (e: any) {
      aplicarNoResultado(copia.pid, linhasDeFalhaGeral(alvos, e));
    }
    qc.invalidateQueries({ queryKey: ["products"] });
  }

  function mostrarResultadoECopiar(copia: CopiaPendente, espera: Promise<void> | null) {
    copiaFeitaRef.current = copia;
    setResultado({ pid: copia.pid, linhas: [copia.linhaDaOrigem, ...linhasCriando(copia.lojas)] });
    void executarCopia(copia, espera);
  }

  async function salvar(cadastrarOutro: boolean) {
    if (!podeSalvar || salvandoRef.current) return;
    // Mecânica: os limites dos veículos e códigos antes de gravar qualquer coisa.
    const erroDaFicha = comFichaDaPeca && fichaDaPecaSuja ? erroDaFichaDaPeca(fichaDaPeca) : null;
    if (erroDaFicha) { toast.error(erroDaFicha); return; }
    salvandoRef.current = true;
    setSalvando(true);
    // A confirmação vale para ESTE Salvar só.
    const confirmouRemocao = confirmouRemocaoRef.current;
    confirmouRemocaoRef.current = false;
    try {
      if (modoEdicao) {
        // Grade gravada quando foi mexida (ou herdou cor/tamanho do pai) no
        // modo por cor e tamanho — ou esvaziada por quem voltou para a
        // quantidade única num produto que tinha variações.
        const gravarGrade = isProduto && (gradeSuja || migrarPai) && (stockMode === "variants" || servidorTemVariacoes);
        // Um PUT com a grade vazia desativa TODAS as variações: sem a grade
        // do servidor lida, não se grava nada (auditoria 10/09).
        if (gravarGrade && !variacoesCarregadas) {
          toast.error("As cores e tamanhos ainda estão carregando. Espere um instante e salve de novo.");
          return;
        }
        // Cor/tamanho que sai da grade com peças: pergunta ANTES de gravar
        // o produto (o backend recusa sem a confirmação).
        if (gravarGrade && !confirmouRemocao) {
          const lista = removidasComEstoque(matrizDoServidor(), matrizQueVaiNoPut(), nomeDaCorDoServidor);
          if (lista.length > 0) {
            setRemocaoPendente({ mensagem: textoDaRemocaoComEstoque(lista), cadastrarOutro });
            return;
          }
        }
        const motivo = gravarGrade ? undefined : motivoParaGravar(perguntasDoMotivo(), motivos);
        const ok = await updateProduct({ ...montarProduto(alvo!.id), ...(motivo ? { motivoEstoque: motivo } : {}) } as Product);
        if (!ok) return;
        if (gravarGrade) {
          const okVar = await salvarVariacoes(alvo!.id, confirmouRemocao);
          if (!okVar) return;
        }
        if (!(await salvarFornecedores(alvo!.id))) return;
        if (!(await salvarAcordes(alvo!.id))) return;
        if (!(await salvarFichaDaPeca(alvo!.id))) return;
        if (!(await salvarPeca(alvo!.id))) return;
        // Fotos de cores que só passaram a existir neste Salvar esperaram na
        // fila: sobem agora que a grade foi gravada. Quem sai sem salvar não
        // deixa foto gravada para uma cor que não existe (suporte 10/09).
        if (pendentes.length > 0) {
          const coresVivasEd = stockMode === "variants" ? cores.map((c) => chaveDaCor(c.hex)) : [];
          filaRef.current = pendentes.filter((f) => f.corHex != null && coresVivasEd.indexOf(chaveDaCor(f.corHex)) >= 0);
          setPendentes([]);
          filaEmCursoRef.current = subirFila(alvo!.id);
        }
        if (categoriaSuja) vincularCategoria(alvo!.id);
        setSujo(false);
        setGradeSuja(false);
        setMudancasDeNome([]);
        setMapasSujos(MAPAS_LIMPOS);
        setCategoriaSuja(false);
        onSaved?.();
        // A1: o cadastro em várias lojas cuja grade falhou no primeiro Salvar
        // copia agora, com a grade gravada, e mostra o resultado por loja.
        const pendente = copiaPendenteRef.current;
        if (pendente && pendente.pid === String(alvo!.id)) {
          copiaPendenteRef.current = null;
          mostrarResultadoECopiar(pendente, filaEmCursoRef.current);
          return;
        }
        // A4 (pergunta 5 do plano): preço ou nome mudou e o produto está em
        // outras lojas: oferece aplicar lá também. Vale só para a loja ativa
        // até ela escolher; o estoque nunca vai junto.
        const mudou = camposParaAplicar({ name: alvo!.name, price: alvo!.price }, { name: nome.trim(), price: precoNum });
        if (mudou.length > 0 && outrasDoAlvo.length > 0) {
          setOferta({ pid: String(alvo!.id), campos: mudou, lojas: outrasDoAlvo });
          return;
        }
        onClose();
        return;
      }

      const base = montarProduto(Date.now().toString());
      const corpo: Product = {
        ...base,
        code: isProduto ? base.code : (sku.trim() || gerarCodigoServico()),
      };
      // 30/12/2026: a arte da peça nova. Com a folha "Peça guardada", o aviso
      // "Produto cadastrado!" não aparece: a folha já diz.
      const arte = cadastrarOutro ? null : pecaParaArte({ produto: corpo, loja: ativaId, tamanhos, grade: stockMode === "variants" ? matrizQueVaiNoPut() : null, chave: matrixKey, cores, fotos: pendentes });
      const criado: any = await addProduct(corpo, { silent: !!arte });
      if (!criado?.id) return;
      // A1: com 2 ou mais lojas, o que vai para as outras, lido agora (o
      // corpo acima é o de sempre; a cópia é uma chamada à parte).
      const copia = montarCopia(String(criado.id), Number(corpo.stock) || 0);

      // Vínculo da árvore: só existe depois que a linha existe. Com cópia,
      // a promessa entra na espera da cópia (junto com a fila de fotos).
      const vinculo: Promise<void> | null = copia ? vincularCategoriaEsperando(String(criado.id)) : null;
      if (!copia) vincularCategoria(criado.id);
      // Fornecedores: idem. Falhar não desfaz o produto (já avisa). Com
      // cópia, espera: a outra loja recebe os fornecedores da origem.
      if (fornLinhas.length) {
        if (copia) await salvarFornecedores(String(criado.id));
        else void salvarFornecedores(String(criado.id));
      }
      // Perfumaria, fase 4: os acordes também (falhar avisa e não desfaz).
      void salvarAcordes(String(criado.id), acordes);
      // Mecânica, fase 2: os veículos e códigos da peça (idem).
      void salvarFichaDaPeca(String(criado.id), fichaDaPeca, true);
      // Joias, fase 0: a ficha da peça também (falhar avisa e não desfaz).
      void salvarPeca(String(criado.id), peca);

      // Foto de uma cor que saiu da grade antes do Salvar não sobe órfã.
      const coresVivas = isProduto && stockMode === "variants" ? cores.map((c) => chaveDaCor(c.hex)) : [];
      filaRef.current = pendentes.filter((f) => f.corHex == null || coresVivas.indexOf(chaveDaCor(f.corHex)) >= 0);
      setPendentes([]);

      if (isProduto && stockMode === "variants" && (cores.length > 0 || tamanhos.length > 0)) {
        const okVar = await salvarVariacoes(criado.id);
        if (!okVar) {
          if (arte) toast.success("Produto cadastrado!"); // sem a folha, o aviso de sempre
          // O produto existe; a grade não. O modal fica aberto, já como
          // edição desse produto e com a grade na tela, para tentar de novo.
          gradeTocadaRef.current = true;
          setAlvo({ ...corpo, id: String(criado.id) });
          setGradeSuja(true);
          onSaved?.();
          // A1: as outras lojas esperam a grade (a cópia leva as variantes).
          copiaPendenteRef.current = copia;
          filaEmCursoRef.current = Promise.all([subirFila(criado.id), vinculo]).then(() => undefined);
          return;
        }
      }

      // Perfil Matcon, por lote: o produto já nasceu com o total; cada pilha
      // vira um lote (POST /products/:id/lots, M4). Linha em branco não
      // grava nada. Falha não desfaz o produto — avisa.
      if (isProduto && stockMode === "lots") {
        await gravarLotes(String(criado.id));
      }

      onSaved?.();
      // Só avisa; quem oferece a arte é o Estoque, com o cadastro fechado.
      if (arte) avisarPecaNova({ ...arte, produtoId: String(criado.id) });
      // O Salvar termina aqui. As fotos sobem soltas a partir do ref: fechar
      // ou começar o próximo item não espera o upload nem é atropelado por
      // ele — o fim só avisa por toast (auditoria 10/09).
      const fila = subirFila(criado.id);
      // A1: a cópia espera a última foto E o vínculo da categoria.
      const espera = vinculo ? Promise.all([fila, vinculo]).then(() => undefined) : fila;
      filaEmCursoRef.current = espera;

      if (copia) {
        // A1: o modal fica aberto com o resultado por loja (D15). A cópia
        // sai depois da última foto. "Cadastrar outro" leva a categoria
        // (e, no Matcon, o que o perfil manda manter), como o botão de hoje.
        proximoRef.current = {
          manter: perfil.manterNoProximo ? { unidade, purchaseUnit, purchaseFactorTxt, ncm, cest, icmsStPaid, origem } : null,
          herdar: {
            selecao: { primaryCategoryId: selecao.primaryCategoryId, alsoInIds: selecao.alsoInIds },
            legado: categoriaEscolhida || "",
          },
        };
        mostrarResultadoECopiar(copia, espera);
        return;
      }

      if (cadastrarOutro) {
        // A categoria passa para o próximo produto em qualquer perfil (em
        // memória, só desta sessão do modal). Perfil Matcon: unidade,
        // "compro por" e as respostas fiscais também.
        semear(null, type, perfil.manterNoProximo ? {
          unidade, purchaseUnit, purchaseFactorTxt, ncm, cest, icmsStPaid, origem,
        } : null, {
          selecao: { primaryCategoryId: selecao.primaryCategoryId, alsoInIds: selecao.alsoInIds },
          legado: categoriaEscolhida || "",
        });
        toast.success("Salvo. Próximo item");
      } else {
        onClose();
      }
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  // ── duplicata vira edição do que já existe ───────────────
  function executarDuplicata(d: DuplicataRow) {
    const existente = products.find((p) => p.id === d.id);
    if (!existente) { toast.error("Produto não encontrado na lista. Recarregue o estoque."); return; }
    semear(existente, "product");
    toast.info("Abrindo " + existente.name);
  }

  // Abrir o produto que já existe descarta este cadastro. Só o nome
  // digitado não justifica perguntar; preço, grade, fotos ou códigos sim.
  function abrirDuplicata(d: DuplicataRow) {
    if (temProgressoAlemDoNome(camposDoCadastro())) { setDupPendente(d); return; }
    executarDuplicata(d);
  }

  // ── sair ─────────────────────────────────────────────────
  function camposDoCadastro() {
    return {
      preco: precoNum, custo: valorDaMascara(custo), pendentes: pendentes.length,
      cores: cores.length, tamanhos: tamanhos.length, estoque: estoqueTxt,
      descricao, sku, barcode, ncm, duracao, cest,
      nfse: comNfse && temAlgoNaNfse(nfse),
      lotes: stockMode === "lots" ? lotes.filter((l) => (l.codigo + l.qtd + l.tonalidade + l.bitola).trim()).length : 0,
    };
  }
  // Na edição, foto de cor nova esperando na fila também é algo a perder.
  // No cadastro, quem começou bipando o código ou montando a grade também.
  const temProgresso = modoEdicao
    ? (sujo || gradeSuja || categoriaSuja || pendentes.length > 0)
    : (!!nome.trim() || temProgressoAlemDoNome(camposDoCadastro()));

  function pedirFechar() {
    if (varios) { onClose(); return; }
    // A1: com o resultado por loja na tela, fechar é "Concluir" — e espera
    // a cópia terminar (sem isso a loja que falhou some sem aviso).
    if (resultado) {
      if (resultado.linhas.some((l) => l.estado === "criando")) return;
      concluirResultado();
      return;
    }
    setSaidaParaVarios(false);
    setSaidaParaHistorico(null);
    if (temProgresso) setConfirmarSaida(true);
    else onClose();
  }
  /** Antes de abrir o histórico: com algo por salvar, pergunta e não sai. */
  function sairParaOHistorico(rota: string): void | false {
    if (temProgresso) { setSaidaParaVarios(false); setSaidaParaHistorico(rota); setConfirmarSaida(true); return false; }
    onClose();
  }

  // ── A1: depois do Salvar em várias lojas ─────────────────
  function concluirResultado() {
    setResultado(null);
    copiaFeitaRef.current = null;
    onClose();
  }
  function cadastrarOutroDoResultado() {
    const prox = proximoRef.current;
    copiaFeitaRef.current = null;
    semear(null, "product", prox ? prox.manter : null, prox ? prox.herdar : null);
  }
  function tentarDeNovo(companyId: string) {
    const copia = copiaFeitaRef.current;
    if (!copia) return;
    void executarCopia(copia, null, [companyId]);
  }

  // ── E2: "Cadastrar vários" ───────────────────────────────
  // Só no cadastro novo de produto, fora do demo e do consolidado (onde o
  // Estoque nem tem barra), e só quando o pai entrega as ações.
  // Quem fotografou a primeira peça vê a foto no alto, e só o que falta nela.
  const primeiraFoto = pendentes.find((f) => String(f.id).startsWith("primeira-"));
  const mostraFaixaVarios = !primeiraFoto && !!cadastrarVarios && !modoEdicao && type === "product" && !isDemo && !consolidatedView;
  function irParaVarios() {
    // O que já foi digitado se perde na troca: pergunta antes, com o mesmo
    // aviso do fechar.
    if (temProgresso) { setSaidaParaVarios(true); setConfirmarSaida(true); return; }
    entrarEmVarios();
  }
  function entrarEmVarios() {
    semear(null, "product");
    setSaidaParaVarios(false);
    setVarios(true);
  }

  // Teclado (web): no cadastro, Enter em qualquer campo de uma linha
  // salva — é o gesto de quem cadastra quarenta peças. Na edição, só
  // Ctrl/Cmd+Enter: lá o Enter pode estar no meio da grade de estoque, e
  // salvar sem querer um produto que já existe é pior que um clique a
  // mais. Escape pede pra fechar (com confirmação se houver o que perder).
  const acoesRef = useRef({
    salvar: (_o: boolean) => {}, fechar: () => {}, fecharSheet: () => {},
    edicao: false, pode: false, sheet: false, ficha: false,
  });
  acoesRef.current = {
    salvar,
    // Escape fecha uma camada por vez: a confirmação aberta antes do modal.
    fechar: () => {
      // A4: Esc na oferta é "Só nesta loja" (o Salvar já foi feito).
      if (oferta) { if (!aplicando) { setOferta(null); onClose(); } return; }
      if (remocaoPendente) setRemocaoPendente(null);
      else if (dupPendente) setDupPendente(null);
      else if (confirmarSaida) { setConfirmarSaida(false); setSaidaParaVarios(false); }
      else pedirFechar();
    },
    fecharSheet: () => setCatSheet(false),
    edicao: modoEdicao, pode: podeSalvar && !resultado && !oferta, sheet: catSheet, ficha: fichaAberta || composicaoAberta,
  };
  useEffect(() => {
    if (!visible || !IS_WEB || typeof document === "undefined") return;
    function onKey(e: any) {
      const painel = panelRef.current;
      // p-173: com a personalização aberta por cima, as teclas são dela
      // (o painel e as folhas dele). O Escape não fecha o cadastro embaixo.
      if (acoesRef.current.ficha) return;
      if (e.key === "Escape") {
        // Dentro de um campo do quadro de cores e tamanhos, o Esc é do campo:
        // volta ao que era e sai dele. O próximo fecha o cadastro.
        const doQuadro = e.target?.tagName === "INPUT" && typeof e.target.closest === "function" && e.target.closest("[data-quadro-cores]");
        if (doQuadro) { const campo = e.target; setTimeout(() => campo.blur(), 0); return; }
        e.preventDefault();
        // A folha de categoria fecha primeiro: Escape fecha uma camada
        // por vez, não o cadastro inteiro.
        if (acoesRef.current.sheet) acoesRef.current.fecharSheet();
        else acoesRef.current.fechar();
        return;
      }
      if (e.key !== "Enter") return;
      // Enter num botão focado é do botão, não do cadastro.
      if (e.target?.tagName !== "INPUT") return;
      if (!painel || typeof painel.contains !== "function" || !painel.contains(e.target)) return;
      if (e.target?.tagName === "TEXTAREA") return;
      // Folha de categoria aberta: Enter é da busca dela, não do cadastro.
      if (acoesRef.current.sheet) return;
      // Campos cujo Enter tem sentido próprio (novo tamanho, célula da
      // grade, código de barras, seletor de cor) marcam data-enter-local.
      if (typeof e.target?.closest === "function" && e.target.closest("[data-enter-local]")) return;
      if (acoesRef.current.edicao && !(e.ctrlKey || e.metaKey)) return;
      if (!acoesRef.current.pode) return;
      e.preventDefault();
      acoesRef.current.salvar(false);
    }
    // CAPTURA: o TextInput do react-native-web chama stopPropagation em toda
    // tecla, e na fase de bolha o Ctrl+Enter e o Escape nunca chegavam aqui.
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [visible]);

  // Celular: o campo em foco rola até o centro, longe do teclado.
  useEffect(() => {
    if (!visible || !IS_WEB || !narrow || typeof document === "undefined") return;
    function onFocusIn(e: any) {
      const t = e?.target;
      const painel = panelRef.current;
      if (!t || !painel || typeof painel.contains !== "function" || !painel.contains(t)) return;
      setTimeout(() => {
        try { t.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (_) { /* noop */ }
      }, 60);
    }
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [visible, narrow]);

  if (!visible) return null;

  const painelWeb = webOnly({
    background: IS_DARK_MODE ? "rgba(18,10,35,0.98)" : "rgba(255,255,255,0.98)",
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
    border: "1px solid rgba(124,58,237,0.3)",
    boxShadow: IS_DARK_MODE
      ? "0 24px 60px -10px rgba(0,0,0,0.7)"
      : "0 24px 60px -10px rgba(124,58,237,0.22)",
  });

  // ── rodapé: o que impede, ou o que vai ser salvo ─────────
  const progressoTxt = progresso ? rotuloDoProgresso(progresso.feitas, progresso.total) : "";
  const bloqueioTxt = textoDoBloqueio(bloqueios);
  const info = progressoTxt
    || bloqueioTxt
    || (modoEdicao
      ? textoDeEdicao(sujo || gradeSuja || categoriaSuja)
      : resumoDoItem({
          nome, preco: precoNum, isProduto, stockMode, cores, tamanhos,
          minutos: duracaoParaMinutos(duracao),
          abreviacaoDoTamanho: perfil.estoque.abreviacaoDoTamanho,
          apresentacoes: gradeDeApresentacao,
          aros: comPeca && peca.eixo === "aro",
        }));
  const atalho = modoEdicao ? "Ctrl+Enter" : "Enter";
  // A1 (mockup a, b e f): com o campo de lojas à vista, o rodapé diz em
  // quais lojas o produto entra, e quantas peças em cada uma.
  function pecasNaLoja(id: string): number | null {
    if (stockMode === "lots") return null;
    if (stockMode === "variants") {
      if (!(cores.length > 0 || tamanhos.length > 0)) return 0;
      return totalDaMatriz(matrizDaGrade(cores, tamanhos, celulasDaLoja(id), null, matrixKey));
    }
    return lerQtdDaLoja(id === ativaId ? estoqueTxt : (qtdPorLoja[id] || ""));
  }
  const fraseDasLojas = campo.modo === "escolha" && !modoEdicao && !progressoTxt && !bloqueioTxt
    ? fraseDoRodape(escolhidas.map((l) => ({ nome: l.nome, qtd: pecasNaLoja(String(l.company_id)) })), narrow)
    : null;
  const rotuloDoSalvar = variasLojas && !modoEdicao ? rotuloSalvarNasLojas(escolhidas.length) : rotuloDoBotaoSalvar(type, modoEdicao);

  // Devolve JSX, não um componente: um componente declarado aqui dentro
  // seria um tipo novo a cada render e remontaria o botão no meio do
  // clique.
  function tipoBtn(alvoTipo: ItemType, icone: string, rotulo: string) {
    const ativo = type === alvoTipo;
    // A1: com o resultado por loja na tela, o tipo também não muda.
    const travado = (modoEdicao || !!resultado) && !ativo;
    return (
      <Pressable
        key={alvoTipo}
        onPress={travado || ativo ? undefined : () => {
          setType(alvoTipo);
          setSujo(true);
          // Categoria de produto não vale para serviço (e vice-versa).
          setSelecao(VAZIO);
          setLegado("");
          setUltimaUsada(false);
        }}
        disabled={travado}
        accessibilityLabel={travado ? rotulo + " (o tipo não muda depois de criado)" : rotulo}
        style={[s.tipoBtn, ativo && s.tipoBtnAtivo, travado && { opacity: 0.45 }, narrow && { flex: 1, justifyContent: "center" }]}
      >
        <Icon name={icone as any} size={13} color={ativo ? "#fff" : Colors.ink3} />
        <Text style={[s.tipoTxt, ativo && { color: "#fff" }]}>{rotulo}</Text>
      </Pressable>
    );
  }

  const secItem = (
    <SecaoItem
      type={type}
      nome={nome}
      onNome={(v) => { setNome(v); setSujo(true); }}
      duplicatas={duplicatas}
      onDupMerge={abrirDuplicata}
      onDupNao={() => { setDupDispensada(true); setDuplicatas([]); }}
      categoriaRotulo={categoriaRotulo}
      categoriaUltimaUsada={ultimaUsada}
      onAbrirCategoria={() => setCatSheet(true)}
      onSubmit={() => { if (!modoEdicao) salvar(false); }}
      autoFocus={!modoEdicao}
      narrow={narrow}
      perfil={perfil}
    />
  );

  // A1: logo depois do Item, como no mockup (a). Fora do campo, nada.
  const secLojas = !modoEdicao && campo.modo !== "nenhum" ? (
    <SecaoLojas campo={campo} marcadas={[ativaId, ...lojasMarcadas]} onAlternar={alternarLoja} narrow={narrow} />
  ) : mostraLojasDaEdicao ? (
    // A4 (mockup "Na edição"): onde está e "Levar para outra loja".
    <LojasDaEdicao
      em={emLojas}
      podeLevarPara={podeLevarPara}
      ativaId={ativaId}
      levando={levando}
      resultados={levados}
      onLevar={(id) => { void levarPara(id); }}
      sujo={sujo || gradeSuja || categoriaSuja}
    />
  ) : null;

  // Trocar a unidade: se o estoque estava "por lote" e a unidade nova não
  // tem lote (só m²/m³), volta para a quantidade única — as linhas de lote
  // ainda não foram gravadas, nada se perde no servidor.
  function mudarUnidade(v: string) {
    setUnidade(v);
    setSujo(true);
    if (stockMode === "lots" && !usaLote(matcon, v)) setStockMode("single");
  }

  function mudarCompra(m: MudancaDaCompra) {
    const un = m.purchaseUnit !== undefined ? m.purchaseUnit : purchaseUnit;
    const fatorTxt = m.purchaseFactor !== undefined ? m.purchaseFactor : purchaseFactorTxt;
    const agora = {
      quantidade: m.quantidade !== undefined ? m.quantidade : chegaram.quantidade,
      valor: m.valor !== undefined ? m.valor : chegaram.valor,
    };
    if (m.purchaseUnit !== undefined) setPurchaseUnit(un);
    if (m.purchaseFactor !== undefined) setPurchaseFactorTxt(fatorTxt);
    if (m.unidade !== undefined && m.unidade !== unidade) mudarUnidade(m.unidade);
    setChegaram(agora);
    setSujo(true);
    const emEmbalagem = !!un || !!fatorTxt.trim();
    const conta = contaDaCompra({ ...agora, custo: agora.valor, fator: emEmbalagem ? parseQtyInput(fatorTxt) : 1 });
    if (agora.quantidade || m.quantidade !== undefined) setEstoqueTxt(conta.entram ? qtdParaCampo(conta.entram) : "");
    if (agora.valor || m.valor !== undefined) { setCusto(conta.custo ? mascaraDeValor(conta.custo) : ""); setCustoExato(conta.custo); }
  }

  // Mudou a unidade de venda de um produto que já existe: 1.200 m passariam a
  // ser 1.200 rolos, a R$ 3,02 o rolo. Some do que a pessoa já corrigiu.
  const avisoDeUnidade = alvo && isProduto && !mesmaUnidade(alvo.unit && alvo.unit !== "srv" ? alvo.unit : "un", unidade)
    ? TC.mesmosNumeros({
      estoque: Number(alvo.stock) > 0 && (stockMode !== "single" || parseQtyInput(estoqueTxt) === Number(alvo.stock)) ? Number(alvo.stock) : null,
      preco: Number(alvo.price) > 0 && valorDaMascara(preco) === Number(alvo.price) ? preco.trim() : null,
      sigla: unidade,
    })
    : null;

  const secPreco = (
    <SecaoPreco
      type={type}
      narrow={narrow}
      preco={preco} onPreco={(v) => { setPreco(v); setSujo(true); }}
      custo={custo} onCusto={(v) => { setCusto(v); setCustoExato(null); setChegaram((c) => ({ ...c, valor: null })); setSujo(true); }}
      semCusto={semCusto}
      duracao={duracao} onDuracao={(v) => { setDuracao(v); setSujo(true); }}
      onSubmit={() => { if (!modoEdicao) salvar(false); }}
      perfil={perfil}
      unidade={unidade} onUnidade={mudarUnidade}
      unidadesDaLoja={matcon.matcon_units}
      purchaseUnit={purchaseUnit} purchaseFactor={purchaseFactorTxt} onCompra={mudarCompra} avisoDeUnidade={avisoDeUnidade}
      chegaram={!modoEdicao && stockMode === "single" ? chegaram : null}
      nome={nome} chave={semente}
      cartao={cartaoCfg.enabled ? {
        pct: cartaoCfg.pct,
        valor: cartaoTxt,
        manual: cartaoManual,
        onValor: (v) => { setCartaoTxt(v); setCartaoManual(true); setSujo(true); },
        onVoltar: () => { setCartaoManual(false); setCartaoTxt(""); setSujo(true); },
        taxaPct: taxaDoCredito,
      } : null}
    />
  );
  // 08/11/2026 (De/Por, p-86): produto em promoção avisa que o preço daqui
  // é o normal; a promoção segue até o fim. Backend antigo: nada aparece.
  const avisoPromo = alvo ? avisoDePromocaoNoCadastro(alvo) : null;
  const secPrecoComAviso = avisoPromo ? (
    <View>
      {secPreco}
      <View style={{ marginTop: 10 }}>
        <Aviso tipo={valorDaMascara(preco) !== Number(alvo!.price) ? "aviso" : "info"} testID="item-aviso-promocao">{avisoPromo}</Aviso>
      </View>
    </View>
  ) : secPreco;

  // 03/11/2026 — fornecedores + compras (o card só aparece com entrada).
  // Sem botão de entrada aqui dentro: o campo Estoque deste formulário,
  // salvo depois, sobrescreveria a entrada.
  const secFornecedores = isProduto && !consolidatedView ? (
    <View>
      <SecaoFornecedores
        linhas={fornLinhas}
        onLinhas={(l) => { setFornLinhas(l); setFornSujos(true); setSujo(true); }}
        semCusto={semCusto}
        carregando={!!alvo && fornCarregando}
      />
      {alvo ? <ComprasDoProduto productId={alvo.id} unit={alvo.unit} price={alvo.price} semCusto={semCusto} /> : null}
    </View>
  ) : null;

  // 18/12/2026 (Perfumaria, fase 4): o painel "Acordes" do mockup.
  const secAcordes = comAcordes ? (
    <SecaoAcordes
      ficha={acordes}
      onFicha={(f) => { setAcordes(f); setAcordesSujos(true); setSujo(true); }}
      estado={estadoDosAcordes}
      onTentarDeNovo={() => { void recarregarAcordes(); }}
      soLeitura={soConsulta}
    />
  ) : null;

  // 18/12/2026 (Mecânica e Autopeças, fase 2): os cards da tela 5.
  const mudarFichaDaPeca = (parte: Partial<FichaDeAplicacoes>) => {
    setFichaDaPeca((f) => ({ ...f, ...parte }));
    setFichaDaPecaSuja(true);
    setSujo(true);
  };
  const secCodigosDaPeca = comFichaDaPeca ? (
    <SecaoCodigosDaPeca
      codigos={fichaDaPeca.codigos}
      onCodigos={(c) => mudarFichaDaPeca({ codigos: c })}
      soLeitura={soConsulta || estadoDaFichaDaPeca !== "pronto"}
      carregando={estadoDaFichaDaPeca === "carregando"}
    />
  ) : null;
  const secAplicacoes = comFichaDaPeca ? (
    <SecaoAplicacoes
      companyId={company!.id}
      productId={alvo?.id ? String(alvo.id) : null}
      qualquerCarro={fichaDaPeca.qualquer_carro}
      aplicacoes={fichaDaPeca.aplicacoes}
      onMudar={(m) => mudarFichaDaPeca(m)}
      soLeitura={soConsulta}
      estado={estadoDaFichaDaPeca}
      onTentarDeNovo={() => { void recarregarFichaDaPeca(); }}
    />
  ) : null;
  // 18/12/2026 (Joias, fase 0): o card "Peça" e a garantia do banho do mockup.
  const secPeca = comPeca ? (
    <SecaoPeca
      ficha={peca}
      onFicha={mudarPeca}
      material={material} onMaterial={(v) => { setMaterial(v); setSujo(true); }}
      medidas={medidas} onMedidas={(v) => { setMedidas(v); setSujo(true); }}
      estado={estadoDaPeca}
      onTentarDeNovo={() => { void recarregarPeca(); }}
      soLeitura={soConsulta}
      narrow={narrow}
      ehAnel={peca.eixo === "aro" && stockMode === "variants" && tamanhos.length > 0}
      // Cada produto abre com a ficha recolhida.
      key={"peca-" + semente}
    />
  ) : null;
  const secGarantia = comPeca ? (
    <BlocoGarantiaDoBanho ficha={peca} onFicha={mudarPeca} estado={estadoDaPeca} soLeitura={soConsulta} />
  ) : null;
  const podeImprimirEtiquetas = comPeca && !!alvo?.id && !isDemo && !!onImprimirEtiquetas;
  function imprimirEtiquetas() {
    if (!alvo?.id || !onImprimirEtiquetas) return;
    if (sujo) { toast.info(TEXTO_SALVE_ANTES_DE_IMPRIMIR); return; }
    onImprimirEtiquetas(alvo.id);
  }

  function mudarStockMode(v: StockMode) {
    if (v === stockMode) return;
    if (v !== "variants" && modoEdicao && servidorTemVariacoes && (cores.length > 0 || tamanhos.length > 0)) {
      toast.info(gradeDeApresentacao
        ? "Para voltar à quantidade única, remova antes as apresentações."
        : "Para voltar à quantidade única, remova antes as cores e os " + perfil.estoque.rotuloDosTamanhos.toLowerCase() + ".");
      return;
    }
    // Joias: a grade começa no aro (a lojista troca nos chips). Vai na ficha,
    // no Salvar, como quando ela toca no chip.
    if (v === "variants" && comPeca && estadoDaPeca === "pronto") {
      const eixo = eixoAoLigarAGrade(peca.eixo, tamanhos, alvo?.size);
      if (eixo !== peca.eixo) mudarPeca({ ...peca, eixo });
    }
    // 15/12/2026: "Por cor e tamanho" num produto simples com cor/tamanho
    // no cadastro leva esses dados (e a quantidade de agora) para a grade.
    if (v === "variants" && paiPendente && cores.length === 0 && tamanhos.length === 0) {
      converterPaiEmGrade();
      return;
    }
    // Por lote: nasce com uma linha em branco para a primeira pilha.
    if (v === "lots") {
      if (lotes.length === 0) setLotes([novaLinhaDeLote()]);
      setStockMode(v); setSujo(true);
      return;
    }
    setStockMode(v); setSujo(true); gradeTocadaRef.current = true; setGradeSuja(true);
  }

  // Perfumaria (revisão da Nina): "Apresentação" ou "Cor e tamanho".
  function escolherGradeDaPerfumaria(apr: boolean) {
    if (apr && cores.length > 0) {
      toast.info("Para usar Apresentação, remova antes as cores.");
      return;
    }
    if (stockMode === "variants" && apr === modoApresentacao) return;
    setModoApresentacao(apr);
    if (stockMode !== "variants" && !apr) { mudarStockMode("variants"); return; }
    // Apresentação não leva a cor do próprio produto para a grade.
    setStockMode("variants"); setSujo(true); gradeTocadaRef.current = true; setGradeSuja(true);
  }

  function mudarNaoVende(k: string, v: boolean) {
    setNaoVendeApr((m) => ({ ...m, [k]: v }));
    setNaoVendeSujo(true);
    gradeTocadaRef.current = true; setGradeSuja(true); setSujo(true);
  }

  // ── quadro de cores e tamanhos (28/12/2026) ──────────────
  // Duas mudanças no mesmo toque (sair de um campo e tocar em outro lugar)
  // partem do último estado, não do último desenho da tela.
  quadroRef.current = {
    cores, tamanhos, celulas, porLoja: celulasPorLoja, barras, precos: precosApr, custos: custosApr, minimos: minimosDoQuadro,
    naoVende: naoVendeApr, testers: testersLidos, mudancas: mudancasDeNome, sujos: mapasSujos,
  };
  const outraLojaDaGrade = gradeDaLoja !== ativaId ? gradeDaLoja : null;
  const chavesDoServidor = Object.keys(variacoes?.matrix || {});
  function mudarNoQuadro(a: AcaoDoQuadro): string | undefined {
    if (a.tipo === "mudarMinimo") { setMinimoTxt(a.minimo ? String(Math.round(a.minimo)) : ""); setSujo(true); return undefined; }
    if (a.tipo === "mudarNcm") { setNcm(a.ncm || ""); setSujo(true); return undefined; }
    // Antes de a grade gravada chegar, mexer aqui a esconderia.
    if (modoEdicao && !variacoesCarregadas) return TQ.carregando;
    const antes = quadroRef.current!;
    const r = a.tipo === "desfazerTirar" ? { estado: voltarOTirado(antes, antesDeTirarRef.current) } as Resultado : aplicarNoQuadro(antes, a, { doServidor: chavesDoServidor, outraLoja: outraLojaDaGrade, custoDoProduto: valorDaMascara(custo) });
    antesDeTirarRef.current = a.tipo === "tirarCor" || a.tipo === "tirarTamanho" ? antes : null;
    const d = r.estado;
    if (d === antes) return r.aviso;
    quadroRef.current = d;
    setSujo(true);
    setCelulasPorLoja(d.porLoja);
    // Só a quantidade de outra loja: o quadro da loja ativa não mudou.
    if (a.tipo === "mudarQuantidade" && outraLojaDaGrade) return r.aviso;
    setCores(d.cores); setTamanhos(d.tamanhos); setCelulas(d.celulas); setBarras(d.barras);
    setPrecosApr(d.precos); setCustosApr(d.custos); setMinimosDoQuadro(d.minimos);
    setNaoVendeApr(d.naoVende); setTestersLidos(d.testers);
    setMudancasDeNome(d.mudancas); setMapasSujos(d.sujos);
    // A foto que espera na fila segue a cor.
    const troca = r.hexTrocado;
    if (troca) setPendentes((f) => f.map((x) => (x.corHex && x.corHex.toUpperCase() === troca.de ? { ...x, corHex: troca.para } : x)));
    gradeTocadaRef.current = true; setGradeSuja(true);
    return r.aviso;
  }
  const quadro = comQuadro ? {
    modelo: modeloDoCadastro(quadroRef.current, {
      nome, preco: precoNum, custo: valorDaMascara(custo), ncm, minimo: minimoTxt,
      matriz: outraLojaDaGrade ? matrizDaGrade(cores, tamanhos, celulasDaLoja(outraLojaDaGrade), null, matrixKey) : matrizQueVaiNoPut(),
    }),
    semCusto,
    coresGravadas: cores.map((c) => c.hex).filter((h) => corGravada(h, { doServidor: chavesDoServidor }, mudancasDeNome)),
    aoMudar: mudarNoQuadro,
  } : null;

  // Definiu um mínimo agora: o convite para ligar os avisos neste aparelho.
  // Kit fica de fora (o aviso sai pelos itens dele).
  const minimoDigitado = parseQtyInput(minimoTxt) ?? 0;
  const definiuMinimo = isProduto && !ehKit && !isDemo && (
    (minimoDigitado > 0 && minimoDigitado !== (alvo?.minStock || 0))
    || (comQuadro && mapasSujos.minimos && Object.values(minimosDoQuadro).some((v) => Number(v) > 0))
  );

  const secEstoque = isProduto ? (
    <>
    <SecaoEstoque
      narrow={narrow}
      estoqueDoKit={ehKit}
      quadro={quadro}
      nomeDoProduto={nome}
      modoEdicao={modoEdicao}
      verHistorico={modoEdicao && alvo && historicoDe ? (
        <LinkDoHistorico href={historicoDe(String(alvo.id))} label={"Histórico de " + (alvo.name || nome)} testID="cadastro-ver-historico"
          aoAbrir={() => sairParaOHistorico(historicoDe(String(alvo.id)))} estilo={{ minHeight: 44, marginVertical: -10, justifyContent: "center", paddingHorizontal: 6 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: Colors.violet3 }}>Ver histórico</Text>
        </LinkDoHistorico>
      ) : null}
      avisoDoPai={stockMode === "variants" ? avisoPai : null}
      ofertaDoPai={stockMode === "single" && paiPendente && alvo
        ? ofertaDoPai({ paiCor: alvo.color, paiTamanho: alvo.size, hexParaNome: (h) => hexToName(h) || null, rotuloDaGrade: perfil.estoque.rotuloDaGrade })
        : null}
      unidade={unidade} onUnidade={mudarUnidade}
      stockMode={stockMode} onStockMode={mudarStockMode}
      estoque={estoqueTxt} onEstoque={(v) => { setEstoqueTxt(v); setChegaram((c) => ({ ...c, quantidade: null })); setSujo(true); }}
      minimo={minimoTxt} onMinimo={(v) => { setMinimoTxt(v); setSujo(true); }}
      cores={cores} onCores={(v) => { setCores(v); gradeTocadaRef.current = true; setGradeSuja(true); setSujo(true); }}
      tamanhos={tamanhos} onTamanhos={(v) => { setTamanhos(v); gradeTocadaRef.current = true; setGradeSuja(true); setSujo(true); }}
      celulas={celulasDaLoja(gradeDaLoja)} onCelula={(k, v) => {
        // A1: com outra loja escolhida no seletor, a célula é dela; a grade
        // da loja ativa (a do PUT /variations) não muda.
        if (gradeDaLoja !== ativaId) {
          setCelulasPorLoja((m) => ({ ...m, [gradeDaLoja]: { ...(m[gradeDaLoja] || {}), [k]: v } }));
          setSujo(true);
          return;
        }
        setCelulas((c) => ({ ...c, [k]: v })); gradeTocadaRef.current = true; setGradeSuja(true); setSujo(true);
      }}
      barras={barras} onBarra={(k, v) => { setBarras((b) => ({ ...b, [k]: v })); gradeTocadaRef.current = true; setGradeSuja(true); setSujo(true); }}
      onSubmit={() => { if (!modoEdicao) salvar(false); }}
      perfil={perfil}
      joia={comPeca && estadoDaPeca === "pronto" ? { eixo: peca.eixo, onEixo: (e) => mudarPeca({ ...peca, eixo: e }) } : null}
      purchaseUnit={purchaseUnit}
      purchaseFactor={purchaseFactorTxt}
      lotesDisponiveis={lotesDisponiveis}
      lotes={lotes} onLotes={(v) => { setLotes(v); setSujo(true); }}
      lojas={variasLojas ? {
        linhas: escolhidas.map((l) => {
          const id = String(l.company_id);
          return { id, nome: l.nome, ativa: id === ativaId, qtd: id === ativaId ? estoqueTxt : (qtdPorLoja[id] ?? "") };
        }),
        onQtd: (id, v) => {
          if (id === ativaId) setEstoqueTxt(v);
          else setQtdPorLoja((m) => ({ ...m, [id]: v }));
          setSujo(true);
        },
        gradeDe: gradeDaLoja,
        onGradeDe: (id) => setGradeDe(id),
        totais: Object.fromEntries(escolhidas.map((l) => {
          const id = String(l.company_id);
          return [id, totalDaMatriz(matrizDaGrade(cores, tamanhos, celulasDaLoja(id), null, matrixKey))];
        })),
      } : null}
      apresentacao={perfil.estoque.apresentacoes ? {
        precos: precosApr,
        custos: custosApr,
        naoVende: naoVendeApr,
        precoDoProduto: precoNum,
        custoDoProduto: valorDaMascara(custo),
        semCusto,
        onPreco: (k, v) => { setPrecosApr((m) => ({ ...m, [k]: v })); gradeTocadaRef.current = true; setGradeSuja(true); setSujo(true); },
        onCusto: (k, v) => { setCustosApr((m) => ({ ...m, [k]: v })); gradeTocadaRef.current = true; setGradeSuja(true); setSujo(true); },
        onNaoVende: mudarNaoVende,
        ativa: modoApresentacao,
        onModo: escolherGradeDaPerfumaria,
      } : null}
      testers={testersLidos.length > 0 ? { marcadas: testersLidos, naoVende: naoVendeApr, onNaoVende: mudarNaoVende } : null}
    />
    {modoEdicao && historicoDe ? (
      <MotivoNoCadastro perguntas={perguntasDoMotivo()} escolhas={motivos} puladas={motivosPulados}
        onEscolher={(sentido, m) => setMotivos((e) => ({ ...e, [sentido]: m || undefined }))}
        onPular={(sentido) => { setMotivos((e) => ({ ...e, [sentido]: undefined })); setMotivosPulados((l) => [...l, sentido]); }} />
    ) : null}
    <ConviteDoMinimo companyId={company?.id} visivel={definiuMinimo} texto={comQuadro && tamanhos.length > 0 ? TR.primeiroTexto : TR.primeiroTextoProduto} estilo={{ marginBottom: 14 }} />
    </>
  ) : null;

  // Perfil Matcon: "Cada m² pesa [21,5] kg." (weight_kg).
  const secEntrega = isProduto && perfil.entrega ? (
    <SecaoEntrega
      unidade={unidade}
      peso={pesoTxt} onPeso={(v) => { setPesoTxt(v); setSujo(true); }}
      purchaseUnit={purchaseUnit}
      purchaseFactor={purchaseFactorTxt}
      onSubmit={() => { if (!modoEdicao) salvar(false); }}
    />
  ) : null;

  const secDescricao = (
    <SecaoDescricao
      type={type}
      narrow={narrow}
      nome={nome}
      preco={precoNum}
      capaUrl={capaUrl}
      descricao={descricao} onDescricao={(v) => { setDescricao(v); setSujo(true); }}
      material={material} onMaterial={(v) => { setMaterial(v); setSujo(true); }}
      medidas={medidas} onMedidas={(v) => { setMedidas(v); setSujo(true); }}
      cuidados={cuidados} onCuidados={(v) => { setCuidados(v); setSujo(true); }}
      perfil={perfil}
      marca={marca} onMarca={(v) => { setMarca(v); setSujo(true); }}
      unidade={unidade}
      purchaseUnit={purchaseUnit}
      purchaseFactor={purchaseFactorTxt}
      peso={pesoTxt}
    />
  );

  const secFotos = (
    <SecaoFotos
      type={type}
      narrow={narrow}
      persistido={modoEdicao}
      galeria={galeria}
      pendentes={pendentes}
      onAdicionarPendente={(corHex, base64, contentType) => {
        setPendentes((f) => [...f, {
          id: String(Date.now()) + "-" + Math.random().toString(36).slice(2, 7),
          corHex, base64, contentType,
        }]);
      }}
      onRemoverPendente={(id) => setPendentes((f) => f.filter((x) => x.id !== id))}
      onFotoMudou={() => { /* na edição a foto já está salva; nada a marcar */ }}
      coresSalvas={(variacoes?.colors || []).map((c) => chaveDaCor(c.hex))}
      cores={stockMode === "variants" ? cores : []}
      perfil={perfil}
    />
  );

  const secCodigos = isProduto ? (
    <SecaoCodigos
      type={type}
      emiteNota={emiteNota}
      nome={nome}
      preco={precoNum}
      categoriaEscolhida={categoriaEscolhida}
      material={material}
      cores={stockMode === "variants" ? cores : []}
      tamanhos={stockMode === "variants" ? tamanhos : []}
      gradeDeApresentacao={stockMode === "variants" && gradeDeApresentacao}
      sku={sku} onSku={(v) => { setSku(v); setSujo(true); }}
      barcode={barcode} onBarcode={(v) => { setBarcode(v); setSujo(true); }}
      ncm={ncm} onNcm={(v) => { setNcm(v); setSujo(true); }}
      cest={cest} onCest={(v) => { setCest(v); setSujo(true); }}
      icmsStPaid={icmsStPaid} onIcmsStPaid={(v) => { setIcmsStPaid(v); setSujo(true); }}
      origem={origem} onOrigem={(v) => { setOrigem(v); setSujo(true); }}
      perfil={perfil}
    />
  ) : null;

  // 10/11/2026 — Nota de serviço (NFS-e): só serviço, só para quem emite.
  // No grupo (item compartilhado), a nota avisa que os códigos valem para
  // todas as lojas.
  // 10/11/2026 — "Sai em" (migration 442): só para quem emite NFS-e.
  const secSaiEm = emiteNfse ? (
    <SecaoSaiEm
      nota={notaDoItem}
      onNota={(n) => { setNotaEscolha(n); setSujo(true); }}
    />
  ) : null;

  const secNfse = comNfse ? (
    <SecaoNfse
      // Remonta a cada abertura/semente: a busca em andamento e a sanfona
      // da reforma não passam de um item para o outro.
      key={semente}
      nome={nome}
      grupo={!!alvo?.isGroupShared}
      campos={nfse}
      onCampos={(patch) => { setNfse((f) => ({ ...f, ...patch })); setSujo(true); }}
    />
  ) : null;

  // Perfil Matcon: "Nota fiscal" sai dos códigos e sobe para o topo da
  // coluna direita (no celular, logo depois da entrega). Com o M2, o CEST,
  // a pergunta do imposto e a origem moram aqui; fora do Matcon, desde
  // 11/11/2026, no complemento fiscal do card "Códigos e fiscal".
  const secNotaFiscal = isProduto && perfil.notaFiscalSeparada ? (
    <SecaoNotaFiscal
      emiteNota={emiteNota}
      nome={nome}
      categoriaEscolhida={categoriaEscolhida}
      material={material}
      ncm={ncm} onNcm={(v) => { setNcm(v); setSujo(true); }}
      cest={cest} onCest={(v) => { setCest(v); setSujo(true); }}
      icmsStPaid={icmsStPaid} onIcmsStPaid={(v) => { setIcmsStPaid(v); setSujo(true); }}
      origem={origem} onOrigem={(v) => { setOrigem(v); setSujo(true); }}
    />
  ) : null;

  // 17/11/2026 (p-173): Personalização. Com a trava PERSONALIZADOS_LIBERADO
  // em false (ou a frente desligada na empresa) nem monta: o cadastro é o
  // de sempre. Quem decide o resto (plano, permissão, consolidado, item do
  // grupo) é components/personalizados/regrasDaFicha.ts.
  const secPersonalizacao = isProduto && modoEdicao && personalizadosAtivo(pdvSettings, (company as any)?.vertical_active) ? (
    <SecaoPersonalizacao
      produtoId={productId}
      nome={alvo?.name || nome}
      preco={alvo?.price ?? precoNum}
      isProduto={isProduto}
      ownerCompanyId={alvo?.ownerCompanyId ?? null}
      fotos={[capaDoServidor, ...galeria.principal.map((f) => f.url)].filter(Boolean) as string[]}
      aberta={fichaAberta}
      onAbrir={() => setFichaAberta(true)}
      onFechar={() => setFichaAberta(false)}
    />
  ) : null;

  // 17/11/2026 (p-178): Ficha técnica (composição). Mesma trava da
  // Personalização: com PERSONALIZADOS_LIBERADO em false (ou a frente
  // desligada) nem monta. O resto (módulo personalizados.insumos,
  // consolidado, item do grupo) é components/personalizados/regrasDosInsumos.ts.
  const secComposicao = isProduto && modoEdicao && personalizadosAtivo(pdvSettings, (company as any)?.vertical_active) ? (
    <SecaoComposicao
      produtoId={productId}
      nome={alvo?.name || nome}
      preco={alvo?.price ?? precoNum}
      isProduto={isProduto}
      ownerCompanyId={alvo?.ownerCompanyId ?? null}
      aberta={composicaoAberta}
      onAbrir={() => setComposicaoAberta(true)}
      onFechar={() => setComposicaoAberta(false)}
    />
  ) : null;

  // 28/12/2026: direto no body. A troca de página anima com transform, e aí o
  // "fixed" se prende à página inteira: no celular a janela ia para o fim dela,
  // e a escolha "Cadastrar vários", mais baixa, sumia da tela.
  return (
    <WebPortal active>
    <View style={[s.overlay, narrow && s.overlayNarrow]}>
      <Pressable style={s.backdrop} onPress={pedirFechar} />
      <View
        ref={panelRef}
        style={[
          s.panel,
          narrow && s.panelNarrow,
          IS_WEB ? (painelWeb as any) : { backgroundColor: Colors.bg3 },
        ]}
      >
        {varios && cadastrarVarios && (
          <CadastrarVariosEscolha
            narrow={narrow}
            onVoltar={() => setVarios(false)}
            onFechar={onClose}
            onPlanilha={cadastrarVarios.onPlanilha}
            onLista={cadastrarVarios.onLista}
            planilhaOcupada={cadastrarVarios.planilhaOcupada}
            onChegou={cadastrarVarios.onChegou}
          />
        )}
        {/* cabeçalho — escondido (não desmontado) na escolha "Cadastrar vários" */}
        <View style={[s.header, narrow && { flexWrap: "wrap" }, varios && s.oculto]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}>
            {primeiraFoto ? (
              <Image testID="item-form-primeira-foto" accessibilityLabel="Foto da peça" source={{ uri: "data:" + primeiraFoto.contentType + ";base64," + primeiraFoto.base64 }}
                style={{ width: 52, height: 52, borderRadius: 14, borderWidth: 1, borderColor: Colors.border }} />
            ) : (
              <View style={s.headerIco}>
                <Icon name={isProduto ? "package" : "star"} size={16} color={Colors.violet3} />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              {perfil.etiqueta ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Text style={s.headerTitle} numberOfLines={1}>{tituloDoModal(type, modoEdicao)}</Text>
                  <View style={s.etiqueta} testID="item-form-etiqueta"><Text style={s.etiquetaTxt}>{comPeca ? etiquetaDaPeca(peca.tipo) : perfil.etiqueta}</Text></View>
                </View>
              ) : (
                <Text style={s.headerTitle} numberOfLines={1}>{tituloDoModal(type, modoEdicao)}</Text>
              )}
              <Text style={s.headerSub} numberOfLines={narrow ? 2 : 1}>{subtituloDoModal(modoEdicao)}</Text>
            </View>
          </View>

          {podeImprimirEtiquetas ? (
            <Pressable onPress={imprimirEtiquetas} style={s.imprimirBtn} accessibilityRole="button" testID="peca-imprimir-etiquetas">
              <Icon name="printer" size={14} color={Colors.violet3} />
              {!narrow ? <Text style={s.imprimirTxt}>Imprimir etiquetas</Text> : null}
            </Pressable>
          ) : null}

          {!narrow && (
            <View style={s.tipo}>
              {tipoBtn("product", "package", "Produto")}
              {tipoBtn("service", "star", "Serviço")}
            </View>
          )}

          <Pressable onPress={pedirFechar} style={s.headerBtn} accessibilityLabel="Fechar">
            <Icon name="x" size={16} color={Colors.ink3} />
          </Pressable>

          {narrow && (
            <View style={[s.tipo, { width: "100%", marginLeft: 0, marginTop: 10 }]}>
              {tipoBtn("product", "package", "Produto")}
              {tipoBtn("service", "star", "Serviço")}
            </View>
          )}
        </View>

        {/* corpo — as seções nunca desmontam; a ScrollView é uma só */}
        {resultado && (
          <ResultadoPorLoja
            linhas={resultado.linhas}
            progressoTxt={progressoTxt}
            onTentar={tentarDeNovo}
            onConcluir={concluirResultado}
            onCadastrarOutro={cadastrarOutroDoResultado}
            narrow={narrow}
          />
        )}
        <ScrollView style={[s.body, (varios || !!resultado) && s.oculto]} contentContainerStyle={s.bodyContent} keyboardShouldPersistTaps="handled">
          {mostraFaixaVarios ? <FaixaCadastrarVarios narrow={narrow} onPress={irParaVarios} /> : null}
          {perfil.notaFiscalSeparada ? (
            // Perfil Matcon: o que é do balcão vem antes do que é da vitrine.
            duasColunas ? (
              <View style={s.cols}>
                <View style={s.colEsq}>
                  {secItem}
                  {secLojas}
                  {secPrecoComAviso}
                  {secPeca}
                  {secFornecedores}
                  {secEstoque}
                  {secGarantia}
                  {secEntrega}
                  {secDescricao}
                  {secAcordes}
                </View>
                <View style={s.colDir}>
                  {secSaiEm}
                  {secNfse}
                  {secNotaFiscal}
                  {secCodigos}
                  {secFotos}
                  {secPersonalizacao}
                  {secComposicao}
                </View>
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                {secItem}
                {secLojas}
                {secPrecoComAviso}
                {secPeca}
                {secFornecedores}
                {secEstoque}
                {secGarantia}
                {secEntrega}
                {secSaiEm}
                {secNfse}
                {secNotaFiscal}
                {secCodigos}
                {secFotos}
                {secPersonalizacao}
                {secComposicao}
                {secDescricao}
                {secAcordes}
              </View>
            )
          ) : duasColunas ? (
            <View style={s.cols}>
              <View style={s.colEsq}>
                {secItem}
                {secCodigosDaPeca}
                {secAplicacoes}
                {secLojas}
                {secPrecoComAviso}
                {secPeca}
                {secFornecedores}
                {secEstoque}
                {secGarantia}
                {secDescricao}
                {secAcordes}
              </View>
              <View style={s.colDir}>
                {secSaiEm}
                {secNfse}
                {secFotos}
                {secPersonalizacao}
                {secComposicao}
                {secCodigos}
              </View>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {secItem}
              {secCodigosDaPeca}
              {secAplicacoes}
              {secLojas}
              {secPrecoComAviso}
              {secPeca}
              {secFornecedores}
              {secEstoque}
              {secGarantia}
              {secFotos}
              {secPersonalizacao}
              {secComposicao}
              {secDescricao}
              {secAcordes}
              {secSaiEm}
              {secNfse}
              {secCodigos}
            </View>
          )}
        </ScrollView>

        {/* rodapé */}
        <View style={[s.footer, narrow && s.footerNarrow, (varios || !!resultado) && s.oculto]}>
          <View style={s.footerInfoBox}>
            {!!bloqueioTxt && !progressoTxt && <Icon name="alert" size={13} color={Colors.amber} />}
            <Text
              style={[s.footerInfo, !!bloqueioTxt && !progressoTxt && { color: Colors.amber }]}
              numberOfLines={narrow ? 2 : 1}
            >
              {fraseDasLojas ? (
                <Text testID="rodape-lojas">
                  {fraseDasLojas.antes}
                  <Text style={{ fontWeight: "700", color: Colors.ink }}>{fraseDasLojas.forte}</Text>
                  {fraseDasLojas.depois}
                </Text>
              ) : info}
            </Text>
            {!narrow && !progressoTxt && (
              <View style={s.kbd}><Text style={s.kbdTxt}>{atalho + " salva"}</Text></View>
            )}
          </View>

          <View style={[s.footerActions, narrow && { flexDirection: "column", width: "100%" }]}>
            {!narrow && (
              <Pressable style={s.btnSec} onPress={pedirFechar}>
                <Text style={s.btnSecTxt}>Cancelar</Text>
              </Pressable>
            )}
            {!modoEdicao && !variasLojas && (
              <Pressable
                style={[s.btnSec, !podeSalvar && { opacity: 0.45 }, narrow && { alignItems: "center" }]}
                onPress={podeSalvar ? () => salvar(true) : undefined}
                disabled={!podeSalvar}
              >
                <Text style={s.btnSecTxt}>Salvar e cadastrar outro</Text>
              </Pressable>
            )}
            <Pressable
              style={[
                modoEdicao ? s.btnPri : s.btnOk,
                !podeSalvar && { opacity: 0.45 },
                narrow && { justifyContent: "center" },
              ]}
              onPress={podeSalvar ? () => salvar(false) : undefined}
              disabled={!podeSalvar}
            >
              {salvando ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Icon name="check" size={14} color="#fff" />
                  <Text style={s.btnPriTxt}>{rotuloDoSalvar}</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>

        {catSheet && (
          <CategoriaSheet
            type={type}
            selecao={selecaoDaFolha}
            onChangeSelecao={(v) => { setSelecao(v); setUltimaUsada(false); setCategoriaSuja(true); setSujo(true); }}
            legado={legado}
            onChangeLegado={(v) => { setLegado(v); setUltimaUsada(false); setSujo(true); }}
            categoriasLegado={categoriasLegado}
            onClose={() => setCatSheet(false)}
            sugeridas={perfil.item.categoriasSugeridas.length ? perfil.item.categoriasSugeridas : undefined}
          />
        )}
      </View>

      {oferta && (
        <View style={s.exitOverlay} testID="oferta-aplicar-nas-lojas">
          <View style={s.exitCard}>
            <Text style={s.exitTitle}>{tituloDaOferta(oferta.lojas.map((l) => l.nome))}</Text>
            <Text style={s.exitMsg}>{textoDaOferta(oferta.campos, oferta.lojas.map((l) => l.nome))}</Text>
            <View style={[s.exitActions, narrow && { flexDirection: "column-reverse", alignItems: "stretch" }]}>
              <Pressable
                testID="oferta-so-nesta"
                style={[s.exitStay, { minHeight: 44, justifyContent: "center" }]}
                onPress={aplicando ? undefined : () => { setOferta(null); onClose(); }}
                disabled={aplicando}
              >
                <Text style={[s.exitStayTxt, { textAlign: "center" }]}>Só nesta loja</Text>
              </Pressable>
              <Pressable
                testID="oferta-aplicar"
                style={[s.btnPri, { minHeight: 44, justifyContent: "center" }]}
                onPress={aplicando ? undefined : () => { void aplicarNasOutras(); }}
                disabled={aplicando}
              >
                {aplicando ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.btnPriTxt}>Aplicar também</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {remocaoPendente && (
        <View style={s.exitOverlay} testID="confirmar-remocao-com-estoque">
          <View style={s.exitCard}>
            <Text style={s.exitTitle}>Tirar da grade com peças no estoque?</Text>
            <Text style={s.exitMsg}>
              {remocaoPendente.mensagem + " Se tirar mesmo assim, essas peças deixam de contar no estoque deste produto."}
            </Text>
            <View style={s.exitActions}>
              <Pressable style={s.exitStay} onPress={() => setRemocaoPendente(null)}>
                <Text style={s.exitStayTxt}>Voltar e ajustar</Text>
              </Pressable>
              <Pressable
                testID="confirmar-remocao-sim"
                style={s.exitLeave}
                onPress={() => {
                  const c = remocaoPendente.cadastrarOutro;
                  setRemocaoPendente(null);
                  confirmouRemocaoRef.current = true;
                  void salvar(c);
                }}
              >
                <Text style={s.exitLeaveTxt}>Tirar mesmo assim</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {(confirmarSaida || dupPendente) && (
        <View style={s.exitOverlay}>
          <View style={s.exitCard}>
            {/* 23/09/2026 (QA em produção): título e botão diziam coisas
                diferentes no cadastro novo ("Descartar...") e na edição
                ("Sair sem salvar") — padronizado para "Sair sem salvar"
                nos dois, título e botão coerentes. */}
            <Text style={s.exitTitle}>
              {dupPendente ? "Abrir o produto que já existe?" : "Sair sem salvar?"}
            </Text>
            <Text style={s.exitMsg}>
              {dupPendente
                ? "O que você preencheu aqui (preço, grade, fotos, códigos) será descartado. Se for a mesma peça em outra " + perfil.item.eixoDaDuplicata + ", é no produto existente que ela entra."
                : modoEdicao
                  ? "Você tem alterações não salvas."
                  : "Você começou a cadastrar um " + nomeDoTipo(type) + ". Se sair agora, o que preencheu será perdido."}
            </Text>
            <View style={s.exitActions}>
              <Pressable testID="confirmar-saida-ficar" accessibilityRole="button" style={s.exitStay} onPress={() => { setConfirmarSaida(false); setDupPendente(null); setSaidaParaVarios(false); }}>
                <Text style={s.exitStayTxt}>{dupPendente ? "Continuar aqui" : "Continuar"}</Text>
              </Pressable>
              <Pressable
                testID="confirmar-saida-sair"
                accessibilityRole="button"
                style={s.exitLeave}
                onPress={() => {
                  if (dupPendente) { const d = dupPendente; setDupPendente(null); executarDuplicata(d); return; }
                  setConfirmarSaida(false);
                  if (saidaParaVarios) { entrarEmVarios(); return; }
                  onClose();
                  if (saidaParaHistorico) { setSaidaParaHistorico(null); router.push(saidaParaHistorico as any); }
                }}
              >
                <Text style={s.exitLeaveTxt}>{dupPendente ? "Descartar e abrir" : "Sair sem salvar"}</Text>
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
    position: (Platform.OS === "web" ? "fixed" : "absolute") as any,
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center", justifyContent: "center",
    zIndex: 100, padding: 20,
  },
  overlayNarrow: { padding: 0, justifyContent: "flex-end" },
  backdrop: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0 },
  panel: {
    width: "100%", maxWidth: 1040, maxHeight: "95%",
    borderRadius: 18, overflow: "hidden", flexDirection: "column",
  },
  panelNarrow: {
    maxWidth: undefined as any, maxHeight: "94%",
    borderRadius: 0, borderTopLeftRadius: 20, borderTopRightRadius: 20,
  },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12,
    paddingHorizontal: 22, paddingTop: 14, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.15)",
  },
  headerIco: {
    width: 32, height: 32, borderRadius: 9,
    backgroundColor: "rgba(124,58,237,0.18)",
    alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  headerBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: IS_DARK_MODE ? "rgba(255,255,255,0.06)" : "rgba(109,40,217,0.06)",
    borderWidth: 1, borderColor: IS_DARK_MODE ? "rgba(255,255,255,0.1)" : "rgba(109,40,217,0.18)",
    alignItems: "center", justifyContent: "center", flexShrink: 0,
  },
  headerTitle: { fontSize: 17, fontWeight: "700", color: Colors.ink, letterSpacing: -0.2 },
  headerSub: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  // Perfil de cadastro: "materiais de construção" ao lado do título.
  etiqueta: {
    borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2,
    backgroundColor: "rgba(124,58,237,0.14)", borderWidth: 1, borderColor: "rgba(124,58,237,0.3)",
  },
  // 18/12/2026 (joias): "Imprimir etiquetas" no topo da ficha da peça.
  imprimirBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, marginRight: 8 },
  imprimirTxt: { fontSize: 12.5, color: Colors.violet3, fontWeight: "600" },
  etiquetaTxt: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", color: Colors.violet3 },
  // Tipo: um segmentado pequeno no cabeçalho, não dois cartões grandes.
  tipo: {
    flexDirection: "row", alignItems: "center", gap: 2, padding: 2, borderRadius: 9,
    backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border,
  },
  tipoBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 7, paddingHorizontal: 12, paddingVertical: 6 },
  tipoBtnAtivo: { backgroundColor: Colors.violet },
  tipoTxt: { fontSize: 12.5, fontWeight: "600", color: Colors.ink3 },
  body: { flex: 1 },
  oculto: { display: "none" },
  bodyContent: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 12 },
  cols: { flexDirection: "row", alignItems: "flex-start", gap: 16 },
  colEsq: { flex: 1.35, gap: 14, minWidth: 0 },
  colDir: { flex: 1, gap: 14, minWidth: 0 },
  footer: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12,
    paddingHorizontal: 22, paddingVertical: 12,
    borderTopWidth: 1, borderTopColor: "rgba(124,58,237,0.15)",
    backgroundColor: IS_DARK_MODE ? "rgba(0,0,0,0.18)" : "rgba(124,58,237,0.04)",
  },
  footerNarrow: { flexDirection: "column", alignItems: "stretch", gap: 8 },
  footerInfoBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
  footerInfo: { flexShrink: 1, fontSize: 12.5, color: Colors.ink2, fontWeight: "500" },
  kbd: {
    borderWidth: 1, borderColor: Colors.border, borderRadius: 4,
    paddingHorizontal: 5, paddingVertical: 1, flexShrink: 0,
  },
  kbdTxt: { fontSize: 10.5, color: Colors.ink3 },
  footerActions: { flexDirection: "row", gap: 8, flexShrink: 0 },
  btnPri: {
    backgroundColor: Colors.violet,
    paddingVertical: 11, paddingHorizontal: 18, borderRadius: 10,
    flexDirection: "row", alignItems: "center", gap: 6,
  },
  btnOk: {
    backgroundColor: "#10b981",
    paddingVertical: 11, paddingHorizontal: 18, borderRadius: 10,
    flexDirection: "row", alignItems: "center", gap: 6,
  },
  btnPriTxt: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  btnSec: {
    backgroundColor: IS_DARK_MODE ? "rgba(255,255,255,0.06)" : "rgba(109,40,217,0.06)",
    borderWidth: 1, borderColor: IS_DARK_MODE ? "rgba(255,255,255,0.1)" : "rgba(109,40,217,0.18)",
    paddingVertical: 11, paddingHorizontal: 16, borderRadius: 10,
  },
  btnSecTxt: { color: Colors.ink, fontSize: 13, fontWeight: "500" },
  exitOverlay: {
    position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center", justifyContent: "center", zIndex: 200, padding: 24,
  },
  exitCard: {
    width: "100%", maxWidth: 380, borderRadius: 16, padding: 22,
    backgroundColor: Colors.bg3, borderWidth: 1, borderColor: "rgba(124,58,237,0.25)",
  },
  exitTitle: { fontSize: 16, fontWeight: "700", color: Colors.ink, marginBottom: 8 },
  exitMsg: { fontSize: 13, color: Colors.ink2, lineHeight: 19, marginBottom: 18 },
  exitActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  exitStay: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
    backgroundColor: "rgba(124,58,237,0.18)", borderWidth: 1, borderColor: "rgba(124,58,237,0.4)",
  },
  exitStayTxt: { fontSize: 13, fontWeight: "700", color: Colors.violet3 },
  exitLeave: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
    backgroundColor: "rgba(239,68,68,0.12)", borderWidth: 1, borderColor: "rgba(239,68,68,0.35)",
  },
  exitLeaveTxt: { fontSize: 13, fontWeight: "700", color: Colors.red },
});

export default ItemFormModal;
