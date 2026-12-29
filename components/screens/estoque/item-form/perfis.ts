// ============================================================
// AURA. — Cadastro de item · PERFIL DE CADASTRO por subvertical
//
// 22/09/2026 — mockup aprovado: docs/mockups/matcon-cadastro-produto.html
// (nota: docs/mockups/matcon-cadastro-produto.md).
//
// O modal continua UM só (mesmo shell, um Salvar, fila de fotos, aviso de
// duplicata, rodapé). O que muda é um PERFIL: só dados — textos, exemplos,
// ordem das seções e quais perguntas aparecem. As seções recebem o perfil
// como prop OPCIONAL, com default PERFIL_PADRAO.
//
// ZERO IMPACTO. Loja sem Matcon recebe PERFIL_PADRAO — o MESMO objeto,
// sempre (teste com toBe, igual ao unitsForProduct) — e cada texto dele é
// o texto de hoje. Com ele, o modal renderiza exatamente como antes.
//
// DESEMPATE (decisão do Caio, 22/09/2026): loja com Matcon e Ótica ligados
// usa o perfil Matcon no cadastro de produto — a Ótica não customiza este
// modal. Serviço usa sempre o padrão (o perfil é de produto).
//
// 17/12/2026 — PERFIL PERFUMARIA (frente perfumaria, fase 0; mockup
// perfumaria.html, tela 1). Vale para a empresa com segment 'perfumaria'
// e sem Matcon (Matcon ligado continua vencendo). Mostra a Marca e troca a
// grade de cor e tamanho pela grade de APRESENTAÇÃO: concentração e
// tamanho em ml, cada uma com estoque, código, custo, preço e "Não vende"
// (tester). Revisão da Nina: a grade de Cor e tamanho continua disponível
// (cosmético) e a Apresentação é o padrão no produto novo. O preço da apresentação é sempre digitado pela lojista; vazio
// usa o do produto (a Aura nunca preenche preço).
//
// 18/12/2026 — PERFIL JOIAS (frente joias, fase 0; mockup joias.html, tela 1;
// contrato joias-fase0-contrato.md). Vale para a empresa com segment 'joias'
// e sem Matcon. A ficha da peça (tipo, material, banho, pedra…) é o card
// "Peça" (SecaoPeca.tsx); a Descrição fica só com "Como cuidar". A grade é a
// de cor e tamanho de sempre, com o eixo (aro, comprimento ou tamanho)
// escolhido na própria grade (item-form/joia.ts).
// ============================================================
import { readMatconSettings, type MatconSettings } from "@/constants/matcon";

/** Campos da ficha técnica. `brand` é a marca; `cuidados` é a coluna que o
 *  Matcon rotula "Onde usar e rendimento" (decisão do Caio: sem coluna nova). */
export type CampoDaFicha = "brand" | "material" | "medidas" | "cuidados";

export type LinhaDaFicha = {
  campo: CampoDaFicha;
  /** Rótulo na prévia da loja e, com `subRotulo`, acima do campo. */
  rotulo: string;
  placeholder: string;
};

export type PerfilDoCadastro = {
  id: "padrao" | "matcon" | "perfumaria" | "joias" | "mecanica";
  /** Etiqueta ao lado do título do modal. null = nenhuma. */
  etiqueta: string | null;
  item: {
    exemploDoNome: string;
    dicaDoNome: string | null;
    /** "outra cor ou tamanho" / "outra cor ou medida" no aviso de repetido. */
    eixoDaDuplicata: string;
    /** Sugestões do ramo na folha de categoria, quando a loja ainda não tem nenhuma. */
    categoriasSugeridas: readonly string[];
    /** Exemplo do código interno. */
    exemploDoCodigo: string;
  };
  /** "Vendo por" antes do preço, preço "por m²" e "Como chega do fornecedor"
   *  no mesmo card. false = unidade no Estoque, como hoje. */
  vendoPorNoPreco: boolean;
  estoque: {
    /** Frase "Tenho [x] m² em estoque, e me avise quando restar [y] m²." em
     *  qualquer unidade (inteira ou com vírgula). */
    fraseDoEstoque: boolean;
    rotuloDaGrade: string;
    rotuloDosTamanhos: string;
    botaoDeTamanho: string;
    exemploDeTamanho: string;
    abreviacaoDoTamanho: string;
    /** "Por lote e tonalidade" em m²/m³ quando a loja liga o lote. */
    lotes: boolean;
    /** Perfumaria: a grade é de apresentação (sem cor), com custo, preço,
     *  margem e "Não vende" por apresentação. false = a grade de hoje. */
    apresentacoes: boolean;
    /** Atalhos de roupa ("P M G GG", "34 a 44") na lista de tamanhos. */
    atalhosDeRoupa: boolean;
  };
  /** Card "Entrega" com o peso (weight_kg). */
  entrega: boolean;
  /** "Nota fiscal" no topo da coluna direita e "Códigos" num card próprio. */
  notaFiscalSeparada: boolean;
  fotos: {
    /** true = os textos de hoje ("Vai para a sua loja online…", "Tem
     *  cores?"). false = o `aviso` neutro e a `dica` no lugar do "Tem cores?". */
    lojaOnline: boolean;
    aviso: string | null;
    dica: string | null;
    /** Produto sem cor: o convite para as fotos por cor. null = sem convite. */
    dicaDeCores: string | null;
  };
  descricao: {
    placeholder: string;
    ficha: readonly LinhaDaFicha[];
    /** Rótulo acima de cada campo (Matcon) ou só placeholder (hoje). */
    subRotulos: boolean;
    dicaDaFicha: string | null;
    /** Caixa e peso na prévia, calculados da compra e da entrega. */
    fichaAutomatica: boolean;
  };
  /** "Salvar e cadastrar outro" mantém categoria, unidade, "compro por" e as
   *  respostas fiscais do produto anterior (decisão do Caio, 22/09/2026). */
  manterNoProximo: boolean;
};

export const PERFIL_PADRAO: PerfilDoCadastro = {
  id: "padrao",
  etiqueta: null,
  item: {
    exemploDoNome: "Ex.: Vestido midi floral",
    dicaDoNome: null,
    eixoDaDuplicata: "cor ou tamanho",
    categoriasSugeridas: [],
    exemploDoCodigo: "VES-001",
  },
  vendoPorNoPreco: false,
  estoque: {
    fraseDoEstoque: false,
    rotuloDaGrade: "Por cor e tamanho",
    rotuloDosTamanhos: "Tamanhos",
    botaoDeTamanho: "+ Tamanho",
    exemploDeTamanho: "P, M, G, 38, 500ml…",
    abreviacaoDoTamanho: "tam.",
    lotes: false,
    apresentacoes: false,
    atalhosDeRoupa: true,
  },
  entrega: false,
  notaFiscalSeparada: false,
  fotos: {
    lojaOnline: true,
    aviso: null,
    dica: null,
    dicaDeCores: 'Tem cores? Marque "por cor e tamanho" em Estoque e cada cor ganha sua fileira aqui.',
  },
  descricao: {
    placeholder: "Do que é feito, como veste, como cuidar.",
    ficha: [
      { campo: "material", rotulo: "Material", placeholder: "Material" },
      { campo: "medidas", rotulo: "Medidas", placeholder: "Medidas" },
      { campo: "cuidados", rotulo: "Cuidados", placeholder: "Cuidados" },
    ],
    subRotulos: false,
    dicaDaFicha: null,
    fichaAutomatica: false,
  },
  manterNoProximo: false,
};

export const PERFIL_MATCON: PerfilDoCadastro = {
  id: "matcon",
  etiqueta: "materiais de construção",
  item: {
    exemploDoNome: "Ex.: Porcelanato Bianco 60×60 acetinado",
    dicaDoNome: "Como está na caixa: o quê, marca e medida. É o que o vendedor procura no Caixa.",
    eixoDaDuplicata: "cor ou medida",
    categoriasSugeridas: [
      "Pisos e revestimentos", "Cimento e argamassa", "Tintas", "Elétrica",
      "Hidráulica", "Ferragens", "Telhas e tijolos", "Ferramentas",
    ],
    // Não aparece: no Matcon o exemplo nasce do nome (exemploDeCodigo).
    exemploDoCodigo: "CIM-001",
  },
  vendoPorNoPreco: true,
  estoque: {
    fraseDoEstoque: true,
    rotuloDaGrade: "Por cor e medida",
    rotuloDosTamanhos: "Medidas",
    botaoDeTamanho: "+ Medida",
    exemploDeTamanho: "1,5 mm, 2,5 mm, 20 mm, ½\"…",
    abreviacaoDoTamanho: "med.",
    lotes: true,
    apresentacoes: false,
    atalhosDeRoupa: false,
  },
  entrega: true,
  notaFiscalSeparada: true,
  fotos: {
    lojaOnline: false,
    aviso: "Aparece na lista, no Caixa e no link do produto que você manda. Até 4; duas já resolvem.",
    dica: "Foto da caixa e do piso assentado ajudam o cliente a escolher.",
    dicaDeCores: null,
  },
  descricao: {
    placeholder: "Onde usar, como assentar, o que vem na caixa.",
    ficha: [
      { campo: "brand", rotulo: "Marca", placeholder: "Ex.: Cerâmica Vila Nova" },
      { campo: "medidas", rotulo: "Medidas", placeholder: "Ex.: 60 × 60 cm, 50 kg, 18 L" },
      { campo: "material", rotulo: "Material", placeholder: "Ex.: porcelanato esmaltado" },
      { campo: "cuidados", rotulo: "Onde usar e rendimento", placeholder: "Ex.: piso interno, área molhada" },
    ],
    subRotulos: true,
    // 23/09/2026 (QA em produção): a dica citava a frase "Compro por" mesmo
    // quando ela não está na tela (produto "do mesmo jeito que vendo") — o
    // trecho condicional mora em SecaoDescricao.tsx, que sabe se "Compro
    // por" está visível. Aqui fica só o texto que vale sempre.
    dicaDaFicha: 'Para tinta e argamassa, escreva o rendimento aqui: "rende 250 m² por demão".',
    fichaAutomatica: true,
  },
  manterNoProximo: true,
};

export const PERFIL_PERFUMARIA: PerfilDoCadastro = {
  id: "perfumaria",
  etiqueta: "perfumaria",
  item: {
    exemploDoNome: "Ex.: Noite de Âmbar",
    dicaDoNome: "O nome da fragrância. Os tamanhos e as versões entram no Estoque, como apresentação.",
    eixoDaDuplicata: "apresentação",
    categoriasSugeridas: [],
    exemploDoCodigo: "NOI-001",
  },
  vendoPorNoPreco: false,
  estoque: {
    fraseDoEstoque: false,
    // A outra opção da grade, ao lado de "Apresentação" (revisão da Nina,
    // 17/12/2026: cosmético tem cor e tamanho). Os textos dela são os de
    // sempre; os da Apresentação moram em apresentacao.ts.
    rotuloDaGrade: "Cor e tamanho",
    rotuloDosTamanhos: "Tamanhos",
    botaoDeTamanho: "+ Tamanho",
    exemploDeTamanho: "30 ml, 50 ml, 100 ml…",
    abreviacaoDoTamanho: "tam.",
    lotes: false,
    apresentacoes: true,
    // "Cor e tamanho" é a grade de sempre, com os atalhos (revisão da Nina).
    atalhosDeRoupa: true,
  },
  entrega: false,
  notaFiscalSeparada: false,
  fotos: {
    lojaOnline: true,
    aviso: null,
    dica: null,
    dicaDeCores: 'Batom ou esmalte em várias cores? Marque "Cor e tamanho" em Estoque e cada cor ganha sua fileira aqui.',
  },
  descricao: {
    placeholder: "Como é a fragrância e como usar.",
    ficha: [
      { campo: "brand", rotulo: "Marca", placeholder: "Marca" },
      // As mesmas colunas de sempre (material, medidas e cuidados), com a
      // pergunta do ramo.
      { campo: "material", rotulo: "Frasco", placeholder: "Ex.: vidro com spray" },
      { campo: "medidas", rotulo: "Tamanho da embalagem", placeholder: "Ex.: 5 × 5 × 15 cm" },
      { campo: "cuidados", rotulo: "Como guardar", placeholder: "Ex.: longe do sol e do calor" },
    ],
    // Rótulo acima de cada campo: é o jeito de a ficha mostrar a Marca
    // (o desenho sem rótulos só tem material, medidas e cuidados).
    subRotulos: true,
    dicaDaFicha: null,
    fichaAutomatica: false,
  },
  manterNoProximo: false,
};

export const PERFIL_JOIAS: PerfilDoCadastro = {
  id: "joias",
  etiqueta: "joias e semijoias",
  item: {
    exemploDoNome: "Ex.: Anel Solitário Aurora",
    dicaDoNome: null,
    eixoDaDuplicata: "aro, comprimento ou cor",
    categoriasSugeridas: [],
    exemploDoCodigo: "ANE-001",
  },
  vendoPorNoPreco: false,
  estoque: {
    fraseDoEstoque: false,
    // Sem eixo escolhido, os textos de sempre (joia.ts troca por aro ou
    // comprimento quando a lojista escolhe).
    rotuloDaGrade: "Por aro, comprimento ou cor",
    rotuloDosTamanhos: "Tamanhos",
    botaoDeTamanho: "+ Tamanho",
    exemploDeTamanho: "pequeno, médio, grande…",
    abreviacaoDoTamanho: "tam.",
    lotes: false,
    apresentacoes: false,
    atalhosDeRoupa: false,
  },
  entrega: false,
  notaFiscalSeparada: false,
  fotos: {
    lojaOnline: true,
    aviso: null,
    dica: null,
    dicaDeCores: 'Tem mais de uma cor? Marque "Por aro, comprimento ou cor" em Estoque e cada cor ganha sua fileira aqui.',
  },
  descricao: {
    placeholder: "Como é a peça e como usar.",
    // Material e dimensões estão no card Peça (as mesmas colunas
    // products.material e products.medidas): aqui fica só o cuidado.
    ficha: [
      { campo: "cuidados", rotulo: "Como cuidar", placeholder: "Ex.: evite perfume, cloro e água do mar" },
    ],
    subRotulos: true,
    dicaDaFicha: null,
    fichaAutomatica: false,
  },
  manterNoProximo: false,
};

/**
 * 18/12/2026 (Mecânica e Autopeças, fase 2; mockup index.html, tela 5):
 * a peça. Etiqueta "autopeças", a Marca da peça na ficha e as categorias do
 * ramo. Os códigos (original e similares) e os veículos em que a peça serve
 * são cards próprios (SecaoCodigosDaPeca e SecaoAplicacoes), não do perfil.
 */
export const PERFIL_MECANICA: PerfilDoCadastro = {
  ...PERFIL_PADRAO,
  id: "mecanica",
  etiqueta: "autopeças",
  item: {
    exemploDoNome: "Ex.: Pastilha de freio dianteira",
    dicaDoNome: null,
    eixoDaDuplicata: "versão",
    categoriasSugeridas: ["Freios", "Suspensão", "Motor", "Filtros", "Elétrica", "Arrefecimento", "Transmissão", "Óleos e fluidos"],
    exemploDoCodigo: "PAS-001",
  },
  estoque: { ...PERFIL_PADRAO.estoque, exemploDeTamanho: "1 L, 5 L, 20 L…", atalhosDeRoupa: false },
  fotos: { lojaOnline: true, aviso: null, dica: null, dicaDeCores: null },
  descricao: {
    placeholder: "Para que serve, o que vem no jogo, cuidados na instalação.",
    ficha: [
      { campo: "brand", rotulo: "Marca da peça", placeholder: "Ex.: Freiomax" },
      { campo: "medidas", rotulo: "Medidas", placeholder: "Medidas" },
    ],
    subRotulos: true,
    dicaDaFicha: null,
    fichaAutomatica: false,
  },
};

/**
 * 29/12/2026: frentes sem perfil próprio (o cadastro é o padrão, com o quadro
 * de cores e tamanhos), só com os exemplos trocados: a adega não cadastra
 * vestido.
 */
const EXEMPLOS_DA_ADEGA: PerfilDoCadastro = {
  ...PERFIL_PADRAO,
  item: { ...PERFIL_PADRAO.item, exemploDoNome: "Ex.: Vinho tinto seco 750 ml", exemploDoCodigo: "VIN-001" },
  estoque: { ...PERFIL_PADRAO.estoque, exemploDeTamanho: "350 ml, 750 ml, 1 L…", atalhosDeRoupa: false },
  fotos: { ...PERFIL_PADRAO.fotos, dicaDeCores: null },
  descricao: {
    ...PERFIL_PADRAO.descricao,
    placeholder: "Como é o sabor, com o que combina, como servir.",
  },
};
const EXEMPLOS_DA_OTICA: PerfilDoCadastro = {
  ...PERFIL_PADRAO,
  item: { ...PERFIL_PADRAO.item, exemploDoNome: "Ex.: Armação retangular preta", exemploDoCodigo: "ARM-001" },
  descricao: { ...PERFIL_PADRAO.descricao, placeholder: "Do que é feita, para qual formato de rosto, como cuidar." },
};
const EXEMPLOS_DA_ASSISTENCIA: PerfilDoCadastro = {
  ...PERFIL_PADRAO,
  item: { ...PERFIL_PADRAO.item, exemploDoNome: "Ex.: Carregador USB-C 20 W", exemploDoCodigo: "CAR-001" },
  descricao: { ...PERFIL_PADRAO.descricao, placeholder: "Para que serve, com quais aparelhos funciona." },
};

/** O perfil com os exemplos da frente. Frente com perfil próprio, ou sem
 *  exemplos aqui (varejo, sem frente): o MESMO objeto que entrou. */
export function comExemplosDaFrente(perfil: PerfilDoCadastro, segment?: string | null): PerfilDoCadastro {
  if (perfil !== PERFIL_PADRAO) return perfil;
  if (segment === "adega") return EXEMPLOS_DA_ADEGA;
  if (segment === "otica") return EXEMPLOS_DA_OTICA;
  if (segment === "assistencia") return EXEMPLOS_DA_ASSISTENCIA;
  return perfil;
}

/** O título da janela que escolhe a variação no Caixa, na troca e na venda. */
export function perguntaDoSeletor(segment?: string | null): string {
  if (segment === "perfumaria") return "Qual apresentação?";
  if (segment === "joias" || segment === "adega") return "Qual tamanho?";
  if (segment === "matcon") return "Qual medida?";
  if (segment === "mecanica") return "Qual versão?";
  return "Qual opção?";
}

/** "↑ ↓ troca …" no pé da mesma janela (em aro, quem chama diz "o aro"). */
export function trocaDoSeletor(segment?: string | null): string {
  return segment === "perfumaria" || segment === "mecanica" || segment === "matcon" ? "a opção" : "o tamanho";
}

/**
 * O perfil do cadastro de produto da empresa ativa, pelo pdv_settings dela.
 * Sem Matcon devolve PERFIL_PADRAO — o mesmo objeto, nunca uma cópia.
 * `otica_enabled` não entra na conta: com os dois ligados, vale o Matcon.
 *
 * 17/12/2026: `segment` é a frente da empresa ativa (company.segment).
 * 'perfumaria' sem Matcon usa PERFIL_PERFUMARIA; 'mecanica', PERFIL_MECANICA (18/12). Sem o segundo argumento,
 * ou com qualquer outra frente, o resultado é o de antes.
 * 18/12/2026: 'joias' sem Matcon usa PERFIL_JOIAS.
 */
export function perfilDoCadastro(
  pdvSettings: Partial<MatconSettings> | Record<string, unknown> | null | undefined,
  segment?: string | null
): PerfilDoCadastro {
  if (readMatconSettings(pdvSettings as Partial<MatconSettings>).matcon_enabled) return PERFIL_MATCON;
  if (segment === "perfumaria") return PERFIL_PERFUMARIA;
  if (segment === "mecanica") return PERFIL_MECANICA;
  return segment === "joias" ? PERFIL_JOIAS : PERFIL_PADRAO;
}

// ── embalagem de compra ("Compro por cx de 2,32 m²") ─────────
// Nome por extenso da unidade de compra, pra frase do preço da embalagem
// e para a prévia ("R$ 127,37 a caixa"). Fora da lista: "embalagem".
const EMBALAGENS: Record<string, { nome: string; artigo: "a" | "o" }> = {
  cx: { nome: "caixa", artigo: "a" },
  pct: { nome: "pacote", artigo: "o" },
  sc: { nome: "saco", artigo: "o" },
  rolo: { nome: "rolo", artigo: "o" },
  lata: { nome: "lata", artigo: "a" },
  balde: { nome: "balde", artigo: "o" },
  mlh: { nome: "milheiro", artigo: "o" },
  un: { nome: "unidade", artigo: "a" },
};

export function nomeDaEmbalagem(purchaseUnit: string | null | undefined): { nome: string; artigo: "a" | "o" } {
  return EMBALAGENS[String(purchaseUnit || "cx").trim().toLowerCase()] || { nome: "embalagem", artigo: "a" };
}

/** Exemplo do código interno a partir do nome: "Porcelanato…" → "POR-001".
 *  Sem nome (ou sem letra), "CIM-001". Acento some antes (Área → ARE). */
export function exemploDeCodigo(nome: string): string {
  const letras = String(nome || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toUpperCase().replace(/[^A-Z]/g, "")
    .slice(0, 3);
  return (letras.length === 3 ? letras : "CIM") + "-001";
}
