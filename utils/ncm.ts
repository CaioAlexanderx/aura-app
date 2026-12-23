// ============================================================================
// AURA. — Sugestão de NCM a partir do nome (e da categoria) do produto
//
// Este módulo existia duplicado e divergente em dois lugares (o cadastro de produto e
// DanfeImportModal), cada um com seu próprio dicionário. Agora é um só.
//
// POR QUE A REESCRITA (medido no catálogo real da Finesse, 1302 produtos):
//   - 1183 (91%) não recebiam sugestão nenhuma: só havia regra pra calçado e
//     acessório, e a loja é de roupa feminina.
//   - das 119 que recebiam, 55 (46%) estavam ERRADAS.
//
// O padrão do erro era sempre o mesmo: a regra casava com um acessório ou um
// detalhe CITADO no nome, não com o que o produto É.
//   /(bota|coturn)/i           casa com "botão"  → "bermuda jens botao dourado"
//   /(sapato|scarpin|social)/i casa com "social" → "blusa social"
//   /(...|cinto)/i             casa com a peça que VEM com cinto
//   \b(meia)\b                 casa com "meia taça"
// E um quarto, que ninguém tinha visto: \b não funciona depois de letra
// acentuada em JS, então /\b(boné)\b/ NUNCA casava com "boné" (só com "bone").
//
// AS QUATRO DEFESAS, em ordem de força:
//   1. TOKEN INTEIRO, sem acento. "botao" != "bota". Fim da classe inteira de
//      falso positivo por substring, e o problema do \b + acento some junto.
//   2. SUBSTANTIVO-NÚCLEO. Em nome de produto em português o tipo vem primeiro:
//      "Bermuda jeans com cinto corda" é bermuda, não cinto. Ganha o match de
//      menor índice; e um match logo depois de conectivo ("com", "e", "sem") é
//      descartado — ali o termo é detalhe, não o produto.
//   3. CATEGORIA COMO VETO. A lojista escolhe a categoria no mesmo formulário e
//      ela é muito mais confiável que o nome livre. Se a categoria diz calçado e
//      o nome sugere bolsa, não sugerimos nada. Veto e desempate, nunca fonte:
//      categoria sozinha é grossa demais pra apontar um NCM de 8 dígitos.
//
//   4. PÚBLICO E MATERIAL. O código oficial é de um público e de um material. O
//      que o nome não diz a tela pergunta (gerarNcm); o que não tem código
//      revisado fica em silêncio.
//
// A regra que rege tudo: NCM errado vai pra nota fiscal. Não sugerir é sempre
// melhor que sugerir errado.
// ============================================================================

export type NcmGroup =
  | 'calcado'
  | 'bolsa'
  | 'acessorio'
  | 'meia'
  | 'vestuario'
  | 'lingerie';

export type NcmFabric = 'malha' | 'plano' | 'assumido';

export type NcmSuggestion = {
  ncm: string;
  label: string;
  family: string;
  group: NcmGroup;
  /** Token do nome que disparou a regra — útil pra depurar/medir. */
  matchedTerm: string;
  /** 'assumido' = o nome não disse se é malha ou tecido plano; family avisa. */
  fabric: NcmFabric;
};

/** O material que muda o código. Roupa e boné perguntam a fibra; calçado e
 *  bolsa, o material de fora. */
export type NcmMaterial = 'algodao' | 'viscose' | 'sintetico' | 'couro' | 'tecido' | 'outro';

type Codigos = Partial<Record<NcmMaterial, string>>;

type NcmRule = {
  id: string;
  group: NcmGroup;
  /** Termos que identificam o TIPO do produto. Sempre sem acento, minúsculo. */
  terms: string[];
  /**
   * Marcas e modelos. Só valem se nenhum termo de tipo casou em nenhuma regra —
   * "Nike blusa dry fit" é blusa, não tênis, mesmo com a marca vindo primeiro.
   */
  brands?: string[];
  /**
   * Abreviações do catálogo antigo ("SAP. FEM. PRETO", "TAM. SALTO 37"). Só
   * valem no INÍCIO do nome: a tokenização come o ponto, e sem ele "tam" casaria
   * com o tamanho em "Blusa tam 38".
   */
  abbrevs?: string[];
  label?: string;
  /** Um código só, sem pergunta. */
  unico?: string;
  /** Códigos por material, conforme a construção do tecido. */
  malha?: Codigos;
  plano?: Codigos;
  /** Códigos por material de calçado, bolsa e acessório (não há malha/plano). */
  material?: Codigos;
  /** Qual tecido assumir quando o nome não diz. */
  fallback?: 'malha' | 'plano';
  /** Os códigos são de posição "de uso feminino" na tabela oficial. */
  feminino?: boolean;
  /** Quando o nome diz que é masculina. Sem isto, peça feminina fica calada. */
  masculino?: { malha?: Codigos; plano?: Codigos; fallback?: 'malha' | 'plano' };
  /** O que o cadastro sugere quando o nome não diz o material. */
  padrao?: NcmMaterial;
  /** Tem "Não sei" (cai em `padrao`, com aviso). */
  naoSei?: boolean;
};

const roupa = (algodao: string, viscose: string, sintetico: string, outro: string): Codigos =>
  ({ algodao, viscose, sintetico, outro });
const fora = (couro: string, sintetico: string, tecido: string, outro?: string): Codigos =>
  ({ couro, sintetico, tecido, ...(outro ? { outro } : {}) });

const CALCA_PLANO = roupa('62046200', '62046900', '62046300', '62046900');
const CALCA_MALHA = roupa('61046200', '61046900', '61046300', '61046900');
const CALCA_MASC = {
  plano: roupa('62034200', '62034900', '62034300', '62034900'),
  malha: roupa('61034200', '61034900', '61034300', '61034900'),
};
const MOLETOM = roupa('61102000', '61103000', '61103000', '61109000');
const SAPATO = fora('64039990', '64029990', '64041900');

/**
 * Avisa a lojista que o capítulo foi assumido. Ela confirma no "Gerar" — e o
 * texto da família fica visível embaixo da sugestão, no formulário.
 */
const AVISO_MALHA = ' · confira se é malha (61) ou tecido plano (62)';

// ─── Regras ──────────────────────────────────────────────────────────────────
// A ordem importa só pra desempate quando dois termos casam no MESMO índice.
// O mais específico vem antes do mais genérico.
//
// REGRA SEM CÓDIGO: reconhece o tipo e fica em silêncio. Não apague a regra por
// isso — sem ela, "Palmilha para tênis" cairia na regra do tênis. São as peças
// que a revisão fiscal deixou sem sugestão.
//
// Códigos revisados pela Célia em 22/12/2026, um a um. Todo código daqui é
// conferido contra a tabela oficial em __tests__/ncmSugestao.test.ts. Código
// novo passa pela revisão fiscal.

const NCM_RULES: NcmRule[] = [
  // ── Vestuário (capítulos 61 e 62) ──────────────────────────────────────────
  {
    id: 'vestido', group: 'vestuario', label: 'Vestido', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['vestido', 'chemise', 'chemisier'],
    plano: roupa('62044200', '62044400', '62044300', '62044900'),
    malha: roupa('61044200', '61044400', '61044300', '61044900'),
  },
  {
    id: 'saia', group: 'vestuario', label: 'Saia', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['saia', 'saia-shorts', 'shortsaia'],
    plano: roupa('62045200', '62045900', '62045300', '62045900'),
    malha: roupa('61045200', '61045900', '61045300', '61045900'),
  },
  {
    id: 'conjunto', group: 'vestuario', label: 'Conjunto', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['conjunto', 'conjuntinho', 'twinset'],
    plano: roupa('62042200', '62042900', '62042300', '62042900'),
    malha: roupa('61042200', '61042990', '61042300', '61042990'),
  },
  {
    // Peça única que cobre o tronco e as pernas: "outro vestuário", não calça.
    id: 'macacao', group: 'vestuario', label: 'Macacão', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['macacao', 'macaquinho'],
    plano: roupa('62114200', '62114300', '62114300', '62114900'),
    malha: roupa('61142000', '61143000', '61143000', '61149090'),
  },
  {
    id: 'calca', group: 'vestuario', label: 'Calça', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['calca', 'pantalona', 'legging', 'jogger', 'jardineira'],
    plano: CALCA_PLANO, malha: CALCA_MALHA, masculino: CALCA_MASC,
  },
  {
    id: 'short', group: 'vestuario', label: 'Short/bermuda', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['short', 'shorts', 'bermuda', 'ciclista'],
    plano: CALCA_PLANO, malha: CALCA_MALHA, masculino: CALCA_MASC,
  },
  {
    id: 'blazer', group: 'vestuario', label: 'Blazer', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['blazer', 'terninho'],
    plano: roupa('62043200', '62043900', '62043300', '62043900'),
    malha: roupa('61043200', '61043900', '61043300', '61043900'),
  },
  {
    id: 'colete', group: 'vestuario', label: 'Colete', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['colete'],
    plano: roupa('62114200', '62114300', '62114300', '62114900'),
    malha: MOLETOM,
  },
  {
    id: 'jaqueta', group: 'vestuario', label: 'Jaqueta/casaco', feminino: true, fallback: 'plano', padrao: 'sintetico', naoSei: true,
    terms: ['jaqueta', 'parka', 'casaco', 'sobretudo', 'trench'],
    plano: roupa('62023000', '62024000', '62024000', '62029000'),
    malha: roupa('61022000', '61023000', '61023000', '61029000'),
    masculino: { plano: { algodao: '62013000', sintetico: '62014000' } },
  },
  {
    id: 'tricot', group: 'vestuario', label: 'Moletom/suéter', padrao: 'sintetico', naoSei: true,
    terms: ['moletom', 'sueter', 'cardiga', 'cardigan', 'pulover', 'blusao'],
    malha: MOLETOM,
  },
  {
    // A posição não separa masculino de feminino.
    id: 'camiseta', group: 'vestuario', label: 'Camiseta/cropped', padrao: 'algodao', naoSei: true,
    terms: ['camiseta', 'cropped', 'croped', 'regata', 'top', 't-shirt', 'tshirt', 'baby look'],
    malha: roupa('61091000', '61099000', '61099000', '61099000'),
  },
  {
    id: 'camisa', group: 'vestuario', label: 'Blusa/camisa', feminino: true, fallback: 'malha', padrao: 'sintetico', naoSei: true,
    terms: ['camisa', 'polo'],
    plano: roupa('62063000', '62064000', '62064000', '62069000'),
    malha: roupa('61061000', '61062000', '61062000', '61069000'),
    masculino: {
      plano: roupa('62052000', '62053000', '62053000', '62059090'),
      malha: roupa('61051000', '61052000', '61052000', '61059000'),
      fallback: 'plano',
    },
  },
  {
    id: 'blusa', group: 'vestuario', label: 'Blusa/camisa', feminino: true, fallback: 'malha', padrao: 'sintetico', naoSei: true,
    terms: ['blusa', 'bata', 'cropped-blusa'],
    plano: roupa('62063000', '62064000', '62064000', '62069000'),
    malha: roupa('61061000', '61062000', '61062000', '61069000'),
  },
  {
    id: 'body', group: 'vestuario', label: 'Body', padrao: 'sintetico', naoSei: true,
    terms: ['body', 'bodysuit'],
    malha: roupa('61142000', '61143000', '61143000', '61149090'),
  },
  {
    id: 'praia', group: 'vestuario', label: 'Biquíni/maiô', feminino: true,
    terms: ['biquini', 'maio', 'cortininha'],
    unico: '61124100',
  },
  { id: 'sunga', group: 'vestuario', label: 'Sunga', terms: ['sunga'], unico: '61123100' },

  // ── Lingerie e modeladores (posições 6108, 6208 e 6212) ────────────────────
  { id: 'sutia', group: 'lingerie', label: 'Sutiã', terms: ['sutia', 'top-sutia'], unico: '62121000' },
  { id: 'cinta', group: 'lingerie', label: 'Cinta', terms: ['cinta'], unico: '62122000' },
  { id: 'modelador', group: 'lingerie', label: 'Modelador', terms: ['modelador', 'body modelador'], unico: '62123000' },
  { id: 'corselet', group: 'lingerie', label: 'Corselet', terms: ['corselet', 'corselete', 'corset', 'espartilho'], unico: '62129000' },
  {
    id: 'calcinha', group: 'lingerie', label: 'Calcinha', feminino: true, padrao: 'sintetico', naoSei: true,
    terms: ['calcinha', 'tanga', 'fio dental'],
    malha: roupa('61082100', '61082200', '61082200', '61082900'),
  },
  {
    id: 'pijama', group: 'lingerie', label: 'Pijama/camisola', feminino: true, fallback: 'malha', padrao: 'sintetico', naoSei: true,
    terms: ['pijama', 'camisola'],
    malha: roupa('61083100', '61083200', '61083200', '61083900'),
    plano: roupa('62082100', '62082200', '62082200', '62082900'),
  },
  {
    id: 'robe', group: 'lingerie', label: 'Robe/roupão', feminino: true, fallback: 'malha', padrao: 'sintetico', naoSei: true,
    terms: ['robe', 'roupao'],
    malha: roupa('61089100', '61089200', '61089200', '61089900'),
    plano: roupa('62089100', '62089200', '62089200', '62089900'),
  },

  // ── Meias ──────────────────────────────────────────────────────────────────
  // "meia" é sempre risco: casa com "meia taça", "meia manga", "meia estação".
  // Hoje o substantivo-núcleo resolve — "Vestido midi tricot meia taça" tem
  // "vestido" no índice 0 e vestido ganha.
  // Meia-calça: o código depende do título do fio, que ninguém sabe na loja.
  { id: 'meia-calca', group: 'meia', terms: ['meia calca'] },
  {
    id: 'meia', group: 'meia', label: 'Meia', padrao: 'algodao', naoSei: true,
    terms: ['meia', 'meiao', 'soquete'],
    malha: roupa('61159500', '61159900', '61159600', '61159900'),
  },

  // ── Bolsas e acessórios (capítulos 42 e 65) ────────────────────────────────
  { id: 'necessaire', group: 'bolsa', terms: ['necessaire', 'pochete'] },
  { id: 'bolsa', group: 'bolsa', label: 'Bolsa', terms: ['bolsa', 'bolsinha', 'clutch'], material: fora('42022100', '42022210', '42022220', '42022900') },
  { id: 'carteira', group: 'bolsa', label: 'Carteira', terms: ['carteira'], material: fora('42023100', '42023200', '42023200') },
  { id: 'mochila', group: 'bolsa', label: 'Mochila', terms: ['mochila'], material: fora('42029100', '42029200', '42029200') },
  // Só de couro: o sintético e o de tecido dependem da construção.
  { id: 'cinto', group: 'acessorio', label: 'Cinto', terms: ['cinto'], material: { couro: '42033000' } },
  { id: 'bone', group: 'acessorio', label: 'Boné', terms: ['bone'], material: { algodao: '65050011', sintetico: '65050012', outro: '65050019' } },
  { id: 'gorro', group: 'acessorio', label: 'Gorro', terms: ['gorro'], material: { algodao: '65050021', sintetico: '65050022', outro: '65050029' } },
  { id: 'chapeu', group: 'acessorio', terms: ['chapeu', 'viseira'] },

  // ── Calçados (capítulo 64) ─────────────────────────────────────────────────
  // Os códigos supõem sola de borracha ou plástico (ver SOLA_FORA_DA_REGRA).
  // Removidos daqui: "social", "casual", "flat", "esportivo". São adjetivos —
  // descrevem "blusa social", "conjunto esportivo", e não o tipo do calçado.
  { id: 'chuteira', group: 'calcado', terms: ['chuteira'] },
  {
    id: 'tenis', group: 'calcado', label: 'Tênis', padrao: 'tecido',
    terms: ['tenis', 'sneaker'],
    brands: ['jordan', 'nike', 'adidas', 'olympikus', 'asics', 'mizuno', 'wave prophecy',
             'mizuno wave', 'all star', 'allstar', 'airwalk'],
    material: fora('64039990', '64029990', '64041100'),
  },
  { id: 'chinelo-de-dedo', group: 'calcado', label: 'Chinelo de dedo', terms: ['chinelo de dedo'], unico: '64022000' },
  {
    // "Chinelo" sozinho pode ser slide: sem "de dedo", não há como afirmar.
    id: 'chinelo', group: 'calcado',
    terms: ['chinelo', 'papete', 'patete', 'babuche', 'slip'],
    abbrevs: ['chin'],
    brands: ['havaianas', 'havaiana', 'ipanema', 'kenner', 'crocs', 'rider', 'mormaii'],
  },
  {
    id: 'bota', group: 'calcado', label: 'Bota', padrao: 'couro',
    terms: ['bota', 'botina', 'coturno'],
    material: fora('64039190', '64029190', '64041900'),
  },
  {
    id: 'tamanco', group: 'calcado', label: 'Tamanco/anabela', padrao: 'sintetico',
    terms: ['tamanco', 'anabela', 'plataforma'],
    abbrevs: ['tam'],
    material: SAPATO,
  },
  {
    id: 'sapatilha', group: 'calcado', label: 'Sapatilha/mule', padrao: 'tecido',
    terms: ['sapatilha', 'sapatinha', 'bailarina', 'mule', 'loafer', 'mocassim'],
    material: SAPATO,
  },
  {
    id: 'sapato', group: 'calcado', label: 'Sapato',
    terms: ['sapato', 'scarpin', 'peep toe', 'peep-toe'],
    abbrevs: ['sap'],
    material: SAPATO,
  },
  {
    id: 'sandalia', group: 'calcado', label: 'Sandália', padrao: 'sintetico',
    terms: ['sandalia', 'rasteira', 'rasteirinha', 'slide'],
    abbrevs: ['sand', 'san'],
    brands: ['zaxy', 'azaleia'],
    material: SAPATO,
  },
  // "Calçado" não diz o que é, e palmilha e cadarço são outra coisa.
  { id: 'calcado-generico', group: 'calcado', terms: ['calcado', 'palmilha', 'cadarco', 'solado'] },
];

/** Capítulo do código, para o texto embaixo do campo. */
function familiaDoCodigo(ncm: string): string {
  if (ncm.startsWith('6112')) return 'Capítulo 61 — moda praia de malha';
  if (ncm.startsWith('6108')) return 'Capítulo 61 — roupa íntima de malha';
  if (ncm.startsWith('6208')) return 'Capítulo 62 — roupa íntima de tecido plano';
  if (ncm.startsWith('6212')) return 'Capítulo 62 — lingerie e modeladores';
  if (ncm.startsWith('6115')) return 'Capítulo 61 — meias';
  if (ncm.startsWith('4202')) return 'Capítulo 42 — bolsas, carteiras e mochilas';
  if (ncm.startsWith('4203')) return 'Capítulo 42 — cintos de couro';
  if (ncm.startsWith('6403')) return 'Capítulo 64 — calçado de couro';
  if (ncm.startsWith('6402')) return 'Capítulo 64 — calçado plástico/borracha';
  if (ncm.startsWith('6404')) return 'Capítulo 64 — calçado têxtil';
  if (ncm.startsWith('65')) return 'Capítulo 65 — acessórios de cabeça';
  return ncm.startsWith('61') ? 'Capítulo 61 — vestuário de malha' : 'Capítulo 62 — vestuário de tecido plano';
}

function codigosDaRegra(rule: NcmRule): string[] {
  const tabelas = [rule.malha, rule.plano, rule.material, rule.masculino?.malha, rule.masculino?.plano];
  const todos = tabelas.flatMap((t) => (t ? (Object.values(t) as string[]) : []));
  return Array.from(new Set(rule.unico ? [rule.unico, ...todos] : todos));
}

// ─── Sinais auxiliares ───────────────────────────────────────────────────────

/**
 * Depois de conectivo o termo é detalhe, não produto: "bermuda COM cinto",
 * "vestido COM bolso". Descartamos o match.
 */
const CONECTIVOS = new Set([
  'com', 'sem', 'detalhe', 'detalhes', 'estampa', 'estampado',
  'estampada', 'forro', 'forrado', 'aplicacao', 'bordado', 'bordada',
]);
// "e" ficou de fora de propósito: em "Kit bolsa e cinto" é enumeração, e os
// dois itens são produtos de verdade. Quem resolve esse caso é o
// substantivo-núcleo (ganha o primeiro) e, se houver, a categoria.

const TERMOS_MALHA = new Set([
  'malha', 'tricot', 'trico', 'moletom', 'moletinho', 'ribana', 'canelado',
  'canelada', 'jersey', 'suplex', 'viscolycra', 'cotton',
]);

/** Na camisa, estas palavras dizem que o tecido é plano. */
const CAMISA_DE_TECIDO_PLANO = new Set(['social', 'sociais', 'xadrez', 'botao', 'botoes']);

const TERMOS_PLANO = new Set([
  'jeans', 'jean', 'sarja', 'alfaiataria', 'alfaiate', 'linho', 'tricoline',
  'chiffon', 'cetim', 'popeline', 'brim', 'tafeta', 'organza',
]);

// ─── Público e material ──────────────────────────────────────────────────────
// A posição da tabela oficial diz o público e o material. O nome, a ficha e a
// categoria dizem os dois; o que eles não dizem, a tela pergunta.
// "Unissex" fica de fora de propósito: a tabela manda a peça que não se
// identifica como masculina ou feminina para a posição feminina.

const TERMOS_MASCULINO = new Set([
  'masculino', 'masculina', 'masculinos', 'masculinas', 'masc', 'homem', 'homens',
  'sunga', 'sungas',
]);

const TERMOS_FEMININO = new Set([
  'feminino', 'feminina', 'femininos', 'femininas', 'fem', 'mulher', 'mulheres',
]);

// "baby" sozinho não entra: "baby look" e "baby doll" são peças de adulto.
const TERMOS_INFANTIL = new Set([
  'infantil', 'infantis', 'juvenil', 'juvenis', 'infanto', 'kids', 'crianca',
  'criancas', 'bebe', 'bebes', 'menino', 'meninos', 'menina', 'meninas',
]);

const FIBRAS: Array<[NcmMaterial, Set<string>]> = [
  ['algodao', new Set(['algodao', 'cotton', 'jeans', 'jean', 'denim', 'sarja', 'brim', 'tricoline', 'popeline'])],
  ['viscose', new Set(['viscose', 'viscolycra', 'modal', 'lyocell', 'tencel'])],
  ['sintetico', new Set(['poliester', 'poliamida', 'nylon', 'microfibra', 'acrilico', 'suplex', 'helanca', 'dry', 'sintetico', 'sintetica'])],
  ['outro', new Set(['linho'])],
];
/** Têm código próprio, fora das opções. "lã" chega aqui como "la". */
const SEM_CODIGO_NA_ROUPA = new Set(['seda', 'la', 'cashmere', 'couro']);

const COURO_FALSO = new Set(['sintetico', 'sintetica', 'ecologico', 'ecologica', 'eco', 'ecocouro', 'corino', 'courino', 'pu', 'pvc']);
const PLASTICO = new Set(['plastico', 'plastica', 'borracha', 'eva']);
const TEXTIL = new Set(['tecido', 'lona', 'canvas', 'nylon', 'poliester', 'jeans', 'algodao']);

/** Dali em diante o nome fala do detalhe: "bolsa de tecido com alça de couro". */
const INICIO_DO_DETALHE = new Set(['com', 'detalhe', 'detalhes', 'forro', 'forrado', 'forrada', 'aplicacao']);
const semODetalhe = (tokens: string[]): string[] => {
  const i = tokens.findIndex((t) => INICIO_DO_DETALHE.has(t));
  return i < 0 ? tokens : tokens.slice(0, i);
};

/** Os materiais que o nome e a ficha dizem. Mais de um: não dá para afirmar. */
function materiaisDitos(rule: NcmRule, tokens: string[]): NcmMaterial[] {
  const tem = (s: Set<string>) => tokens.some((t) => s.has(t));
  if (rule.material && rule.material.couro) {
    const falso = tem(COURO_FALSO);
    const ditos: NcmMaterial[] = [];
    if (tokens.includes('couro') && !falso) ditos.push('couro');
    if (falso || tem(PLASTICO)) ditos.push('sintetico');
    if (tem(TEXTIL)) ditos.push('tecido');
    return ditos;
  }
  const ditos = FIBRAS.filter(([, termos]) => tem(termos)).map(([m]) => m);
  // Boné: "sintéticas ou artificiais" é um código só.
  return rule.material ? ditos.map((m) => (m === 'viscose' ? 'sintetico' : m)) : ditos;
}

/** Sola de couro ou de madeira muda a posição do calçado. */
function solaForaDaRegra(tokens: string[]): boolean {
  return tokens.includes('madeira') || /\b(sola|solado)( de)? couro\b/.test(tokens.join(' '));
}

/** Categoria → grupo. Casado por token, mesma normalização do nome. */
const CATEGORIA_PARA_GRUPO: Array<{ tokens: string[]; group: NcmGroup }> = [
  { group: 'calcado', tokens: ['calcado', 'calcados', 'sapato', 'sapatos', 'tenis',
      'bota', 'botas', 'sandalia', 'sandalias', 'chinelo', 'chinelos', 'rasteirinha'] },
  { group: 'bolsa', tokens: ['bolsa', 'bolsas', 'mochila', 'mochilas'] },
  { group: 'meia', tokens: ['meia', 'meias'] },
  { group: 'lingerie', tokens: ['lingerie', 'intimo', 'intima', 'pijama', 'pijamas'] },
  { group: 'acessorio', tokens: ['acessorio', 'acessorios', 'cinto', 'cintos',
      'bijuteria', 'bijuterias', 'chapeu', 'oculos'] },
  { group: 'vestuario', tokens: ['roupa', 'roupas', 'vestuario', 'confeccao', 'moda',
      'vestido', 'vestidos', 'blusa', 'blusas', 'camisa', 'camisas', 'camiseta',
      'camisetas', 'saia', 'saias', 'calca', 'calcas', 'short', 'shorts', 'bermuda',
      'bermudas', 'conjunto', 'conjuntos', 'macacao', 'macacoes', 'blazer', 'blazers',
      'jaqueta', 'jaquetas', 'casaco', 'casacos', 'tricot', 'body', 'cropped',
      'praia', 'biquini', 'biquinis', 'maio'] },
];

// ─── Normalização e tokenização ──────────────────────────────────────────────

// Marcas de acento que o NFD separa da letra (U+0300–U+036F). Montado por
// fromCharCode de propósito: a fonte fica ASCII puro, e o range não depende de
// nenhum editor preservar caractere combinante solto no arquivo.
const DIACRITICOS = new RegExp(
  '[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g'
);

/**
 * Minúsculo, sem acento, pontuação virando separador. É isto que torna o match
 * por token inteiro possível — e de quebra resolve o bug do \b depois de letra
 * acentuada, que fazia /\b(boné)\b/ nunca casar com "boné".
 */
export function normalizeProductName(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(DIACRITICOS, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenize(raw: string): string[] {
  const n = normalizeProductName(raw);
  return n ? n.split(' ') : [];
}

/** Match por token inteiro, tolerando plural simples. */
function tokenMatches(token: string, term: string): boolean {
  return token === term || token === term + 's' || token === term + 'es';
}

/**
 * Índice do primeiro token onde `term` (que pode ser frase) casa por inteiro.
 * -1 se não casa.
 */
function indexOfTerm(tokens: string[], term: string): number {
  const parts = normalizeProductName(term).split(' ').filter(Boolean);
  if (parts.length === 0) return -1;
  for (let i = 0; i + parts.length <= tokens.length; i++) {
    let ok = true;
    for (let j = 0; j < parts.length; j++) {
      const ultimo = j === parts.length - 1;
      const casa = ultimo ? tokenMatches(tokens[i + j], parts[j]) : tokens[i + j] === parts[j];
      if (!casa) { ok = false; break; }
    }
    if (ok) return i;
  }
  return -1;
}

// ─── Núcleo ──────────────────────────────────────────────────────────────────

type Match = {
  rule: NcmRule;
  index: number;
  term: string;
  weak: boolean;
  /** Tokens do termo. Empatou no índice, ganha o mais específico: em
   *  "Top sutiã sem bojo" a frase "top sutia" tem que vencer o "top" solto. */
  size: number;
};

/** Menor índice > frase mais longa > termo forte. Nesta ordem. */
function melhorQue(a: Match, b: Match | null): boolean {
  if (!b) return true;
  if (a.index !== b.index) return a.index < b.index;
  if (a.size !== b.size) return a.size > b.size;
  return !a.weak && b.weak;
}

function coletarMatches(tokens: string[]): Match[] {
  const out: Match[] = [];
  for (const rule of NCM_RULES) {
    let melhor: Match | null = null;
    const candidatos: Array<{ list: string[]; weak: boolean; onlyFirst: boolean }> = [
      { list: rule.terms, weak: false, onlyFirst: false },
      { list: rule.abbrevs || [], weak: false, onlyFirst: true },
      { list: rule.brands || [], weak: true, onlyFirst: false },
    ];
    for (const { list, weak, onlyFirst } of candidatos) {
      for (const term of list) {
        const i = indexOfTerm(tokens, term);
        if (i < 0) continue;
        if (onlyFirst && i !== 0) continue;
        // Defesa 2b: logo depois de conectivo, o termo é detalhe da peça.
        if (i > 0 && CONECTIVOS.has(tokens[i - 1])) continue;
        const candidato: Match = {
          rule, index: i, term, weak,
          size: normalizeProductName(term).split(' ').filter(Boolean).length,
        };
        if (melhorQue(candidato, melhor)) melhor = candidato;
      }
    }
    if (melhor) out.push(melhor);
  }
  return out;
}

/** Marca/modelo só vale se nada identificou o tipo — "Nike blusa" é blusa. */
function escolherMatch(matches: Match[], grupoPreferido: NcmGroup | null): Match | null {
  const fortes = matches.filter(m => !m.weak);
  const pool = fortes.length > 0 ? fortes : matches;
  if (pool.length === 0) return null;

  const doGrupo = grupoPreferido ? pool.filter(m => m.rule.group === grupoPreferido) : [];
  const finalistas = doGrupo.length > 0 ? doGrupo : pool;

  // Defesa 2a: substantivo-núcleo — o tipo do produto vem primeiro no nome.
  let melhor: Match | null = null;
  for (const m of finalistas) {
    if (melhorQue(m, melhor)) melhor = m;
  }
  return melhor;
}

function detectarTecido(tokens: string[], extra?: string | null): NcmFabric {
  const todos = extra ? tokens.concat(tokenize(extra)) : tokens;
  for (const t of todos) {
    if (TERMOS_MALHA.has(t)) return 'malha';
    if (TERMOS_PLANO.has(t)) return 'plano';
  }
  return 'assumido';
}

/**
 * O veto compara BALDES, não grupos. Bolsa guardada em "Acessórios" e biquíni
 * em "Moda praia" são o normal do varejo — vetar por diferença fina só
 * apagaria sugestão certa. O grupo fino continua valendo pra desempate.
 */
const BALDE: Record<NcmGroup, string> = {
  calcado: 'calcado',
  bolsa: 'acessorio',
  acessorio: 'acessorio',
  meia: 'acessorio',
  vestuario: 'vestuario',
  lingerie: 'vestuario',
};

export function groupFromCategory(category?: string | null): NcmGroup | null {
  const tokens = tokenize(category || '');
  if (tokens.length === 0) return null;
  for (const { tokens: alvos, group } of CATEGORIA_PARA_GRUPO) {
    for (const t of tokens) {
      if (alvos.includes(t)) return group;
    }
  }
  return null;
}

export type SuggestNcmOptions = {
  /**
   * Só passe quando a lojista de fato escolheu a categoria. O formulário
   * pré-seleciona a primeira da lista, e categoria pré-selecionada não é
   * escolha — usá-la como sinal transformaria o default num veto errado.
   */
  category?: string | null;
  /** Ficha técnica (migration 305). Ajuda a decidir malha vs. tecido plano. */
  material?: string | null;
};

export type NcmOpcao = { material: NcmMaterial; ncm: string };

export type NcmGerado = {
  /** A regra que respondeu (pode não ser a do termo: jaqueta de moletom é da regra do moletom). */
  regra: string;
  group: NcmGroup;
  matchedTerm: string;
  fabric: NcmFabric;
  /** Tecido que ninguém disse e a regra supôs: a tela avisa. */
  tecidoSuposto: 'malha' | 'plano' | null;
} & (
  | { tipo: 'direto'; ncm: string }
  | {
      tipo: 'pergunta';
      /** 'fibra' = "De que tecido é?"; 'material' = "De que material é?". */
      sobre: 'fibra' | 'material';
      opcoes: NcmOpcao[];
      naoSei: NcmOpcao | null;
      /** O que o cadastro sugere sem perguntar. */
      padrao: NcmOpcao | null;
    }
);

const ORDEM: NcmMaterial[] = ['couro', 'algodao', 'viscose', 'sintetico', 'tecido', 'outro'];

function acharRegra(name: string, opts: SuggestNcmOptions): { rule: NcmRule; term: string; tokens: string[]; sinais: string[] } | null {
  if (!name || name.trim().length < 3) return null;
  const tokens = tokenize(name);
  if (tokens.length === 0) return null;

  const grupoCategoria = groupFromCategory(opts.category);
  const matches = coletarMatches(tokens);
  const escolhido = matches.length ? escolherMatch(matches, grupoCategoria) : null;
  if (!escolhido) return null;

  // Defesa 3: categoria confiável que contradiz o nome → não sugere nada.
  if (grupoCategoria && BALDE[escolhido.rule.group] !== BALDE[grupoCategoria]) return null;

  const sinais = tokens.concat(tokenize(opts.material || ''), tokenize(opts.category || ''));
  const porId = (id: string) => NCM_RULES.find((r) => r.id === id) as NcmRule;
  const tem = (...termos: string[]) => sinais.some((t) => termos.includes(t));
  let rule = escolhido.rule;
  const demalha = tem('moletom', 'moletinho', 'tricot', 'trico');
  // Agasalho de moletom ou tricô é da posição do suéter, não da jaqueta.
  // A blusa também, nem é a camisa de malha.
  if ((rule.id === 'jaqueta' || rule.id === 'blusa') && demalha) rule = porId('tricot');
  if (rule.id === 'chinelo' && / de dedo\b/.test(tokens.join(' '))) rule = porId('chinelo-de-dedo');
  // "Conjunto de calcinha e sutiã" e "conjunto de biquíni" não são o conjunto da 6204.
  if (rule.id === 'conjunto' && matches.some((m) => m.rule.group === 'lingerie' || m.rule.id === 'praia')) return null;
  // Peça que modela o corpo não segue a roupa comum.
  if (rule.group === 'vestuario' && tem('modelador', 'modeladora', 'modeladores', 'modeladoras')) return null;
  return { rule, term: escolhido.term, tokens, sinais };
}

/**
 * O código a partir do nome: direto quando o nome já diz tudo, uma pergunta só
 * quando falta o material, null quando não dá para afirmar.
 */
export function gerarNcm(name: string, opts: SuggestNcmOptions = {}): NcmGerado | null {
  const achado = acharRegra(name, opts);
  if (!achado) return null;
  const { rule, term, tokens, sinais } = achado;
  const tem = (s: Set<string>) => sinais.some((t) => s.has(t));

  // Defesa 4: público e material.
  if (tem(TERMOS_INFANTIL)) return null;
  const ditos = materiaisDitos(rule, semODetalhe(tokens).concat(tokenize(opts.material || '')));
  const base = { regra: rule.id, group: rule.group, matchedTerm: term, fabric: 'assumido' as NcmFabric, tecidoSuposto: null as null | 'malha' | 'plano' };
  const deRoupa = rule.group === 'vestuario' || rule.group === 'lingerie' || rule.group === 'meia';
  const masculina = !!rule.feminino && tem(TERMOS_MASCULINO);
  if (masculina && !rule.masculino) return null;
  // Camisa é das duas: sem dizer de quem é, não dá para afirmar o código.
  if (rule.id === 'camisa' && !masculina && !tem(TERMOS_FEMININO)) return null;

  if (rule.unico) {
    // Moda praia só tem código revisado para fibra sintética.
    const praia = rule.unico.startsWith('6112');
    if (praia && (tem(SEM_CODIGO_NA_ROUPA) || ditos.some((m) => m !== 'sintetico'))) return null;
    return { ...base, tipo: 'direto', ncm: rule.unico };
  }

  let codigos: Codigos | undefined = rule.material;
  if (rule.group === 'calcado' && solaForaDaRegra(tokens.concat(tokenize(opts.material || '')))) return null;
  if (!codigos) {
    if (deRoupa && tem(SEM_CODIGO_NA_ROUPA)) return null;
    const tabela = masculina ? rule.masculino! : rule;
    let dito: NcmFabric = tokens.some((t) => t === 'polo' || t === 'polos') ? 'malha' : detectarTecido(tokens, opts.material);
    if (dito === 'assumido' && rule.id === 'camisa' && tokens.some((t) => CAMISA_DE_TECIDO_PLANO.has(t))) dito = 'plano';
    const soUm = !(tabela.malha && tabela.plano);
    base.fabric = dito;
    const efetivo = dito !== 'assumido' ? dito
      : soUm ? (tabela.malha ? 'malha' : 'plano')
      : tabela.fallback || rule.fallback || 'plano';
    codigos = efetivo === 'malha' ? tabela.malha : tabela.plano;
    if (dito === 'assumido' && !soUm) base.tecidoSuposto = efetivo;
  }
  if (!codigos) return null;

  const tabela = codigos;
  const opcao = (m: NcmMaterial | undefined): NcmOpcao | null => (m && tabela[m] ? { material: m, ncm: tabela[m] as string } : null);
  if (ditos.length === 1) {
    const o = opcao(ditos[0]);
    return o ? { ...base, tipo: 'direto', ncm: o.ncm } : null;
  }
  const opcoes = ORDEM.map(opcao).filter(Boolean) as NcmOpcao[];
  if (opcoes.length < 2) return null;
  return {
    ...base, tipo: 'pergunta', sobre: tabela.couro ? 'material' : 'fibra', opcoes,
    naoSei: rule.naoSei ? opcao(rule.padrao) : null,
    padrao: ditos.length ? null : opcao(rule.padrao),
  };
}

/**
 * Sugere um NCM para o cadastro, sem perguntar nada. Devolve null quando não
 * tem confiança — o que é o resultado desejado sempre que houver conflito,
 * porque NCM errado vai pra nota fiscal.
 */
export function suggestNcm(name: string, opts: SuggestNcmOptions = {}): NcmSuggestion | null {
  const g = gerarNcm(name, opts);
  if (!g) return null;
  const ncm = g.tipo === 'direto' ? g.ncm : g.padrao && g.padrao.ncm;
  if (!ncm) return null;
  const rule = NCM_RULES.find((r) => r.id === g.regra) as NcmRule;
  const familia = familiaDoCodigo(ncm);
  const construcao = rule.malha && rule.plano ? (ncm.startsWith('61') ? ' (malha)' : ' (tecido plano)') : '';
  return {
    ncm,
    label: (rule.label || '') + construcao,
    family: g.tecidoSuposto ? familia + AVISO_MALHA : familia,
    group: g.group,
    matchedTerm: g.matchedTerm,
    fabric: g.fabric,
  };
}

// ─── Helpers de exibição (usados pelos formulários) ──────────────────────────

/** "64041100" → "6404.11.00" */
export function formatNcmDisplay(ncm: string): string {
  if (!ncm || ncm.length !== 8) return ncm;
  return `${ncm.slice(0, 4)}.${ncm.slice(4, 6)}.${ncm.slice(6, 8)}`;
}

/** Família curta pro hint do campo já preenchido. */
export function ncmFamilyByCode(ncm: string): string | null {
  if (!ncm || ncm.length !== 8) return null;
  return NCM_RULES.some((rule) => codigosDaRegra(rule).includes(ncm)) ? familiaDoCodigo(ncm) : null;
}

export type NcmStatus = 'empty' | 'partial' | 'valid';
export function getNcmStatus(ncm: string): NcmStatus {
  if (!ncm) return 'empty';
  if (ncm.length === 8) return 'valid';
  return 'partial';
}

/** Exportado só pros testes e pra medição contra catálogo real. */
export const __NCM_RULES__ = NCM_RULES;
export const __codigosDaRegra__ = codigosDaRegra;
