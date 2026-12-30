// ============================================================
// AURA. — Nota com cores e tamanhos: as palavras da nota (28/12/2026)
//
// Listas que ajudam a separar o nome do modelo da cor: nomes e abreviações de
// cor, estampas, palavras que são do produto e unidades de medida. Tudo em
// maiúsculas e sem acento. Só ajudam: quem decide é o conjunto da nota.
// ============================================================
import { PALETA, chaveDoNome } from "@/utils/paletaDeCores";
import { maiuscula } from "./tamanhos";

const lista = (s: string) => new Set(s.trim().split(/\s+/));

/** Também são nome de produto ou de tecido: só contam como cor no lugar da cor. */
const COR_SO_NO_LUGAR = lista("JEANS DENIM CAFE CHOCOLATE UVA MILITAR TABACO OURO GELO AREIA PRATA OFF GOLD SILVER CREAM CREME CRUA CRU CORAL TIFFANY ROSE CAMELO CIANO");

const COR = (() => {
  const s = lista("LILAS ROYAL FUCSIA FENDI RUBI ESMERALDA GOIABA PESSEGO CEREJA INDIGO AVELA MESCLA MARINHO CARMIM ACAFRAO LAVANDA ROSADO AZULADO BRANCOS PRETOS AZUIS");
  for (const c of PALETA) for (const n of [c.nome, ...c.apelidos]) {
    const k = maiuscula(chaveDoNome(n));
    if (!k.includes(" ") && !COR_SO_NO_LUGAR.has(k)) s.add(k);
  }
  return s;
})();

const COMPLEMENTO = lista("CLARO CLARA ESCURO ESCURA BEBE CEU MARINHO ROYAL BIC NEON MESCLA MENTA AGUA LIMAO MUSGO OLIVA MILITAR BANDEIRA CHA CHOQUE QUEIMADO QUEIMADA SECO PISCINA PASTEL FLUOR MEDIO MEDIA LIGHT DARK PETROLEO TURQUESA ANTIGO WHITE WHITTE MELANGE CHICLETE CABANA FLUORESCENTE METALICO CANDY");

const ESTAMPA = lista("FLORAL FLORIDO FLORIDA LISTRADO LISTRADA LISTRAS POA XADREZ ONCA ONCINHA ABSTRATO ABSTRATA CAMUFLADO CAMUFLADA ZEBRA DINO DINOSSAURO SAFARI BORBOLETA BORBOLETAS CORACAO CORACOES ESTRELA ESTRELAS TROPICAL URSINHO URSINHOS GEOMETRICO GEOMETRICA FOLHAGEM MARGARIDA MARGARIDAS TIEDYE TIE-DYE SORTIDO SORTIDA SORTIDOS");

/** Abreviação → cor por extenso. */
const ABREVIADA: Record<string, string> = {
  AZ: "azul", AZL: "azul", BC: "branco", BCO: "branco", BCA: "branca", BRC: "branco", BRCO: "branco", PT: "preto", PTO: "preto", PTA: "preta", PRT: "preto", PRTO: "preto",
  RS: "rosa", RSA: "rosa", VM: "vermelho", VRM: "vermelho", VERM: "vermelho", VD: "verde", VDE: "verde", VRD: "verde", AM: "amarelo", AMR: "amarelo", AMAR: "amarelo",
  LR: "laranja", LAR: "laranja", LJ: "laranja", MR: "marrom", MRM: "marrom", MRN: "marinho", RX: "roxo", CZ: "cinza", CNZ: "cinza", BG: "bege", BGE: "bege",
  VN: "vinho", VIN: "vinho", LL: "lilás", LIL: "lilás", OW: "off white", NUD: "nude", PK: "pink", GRF: "grafite", MESC: "mescla", MARINH: "marinho", VERD: "verde", VERMELH: "vermelho",
};
const COMPLEMENTO_ABREVIADO: Record<string, string> = { MAR: "marinho", CL: "claro", CLA: "claro", ESC: "escuro", ROY: "royal", BB: "bebê", MESC: "mescla", MRN: "marinho" };

const DO_PRODUTO = lista(`
MANGA MANGAS CURTA CURTO LONGA LONGO REGATA CANELADO CANELADA MALHA MOLETOM MOLETINHO COTTON ALGODAO COM SEM C/ S/ C S DE DA DO DAS DOS EM PARA P/ E
BASICO BASICA LISO LISA ESTAMPADO ESTAMPADA INFANTIL FEMININO FEMININA MASCULINO MASCULINA MASC FEM KIDS BABY BEBE ADULTO JUVENIL UNISSEX MENINO MENINA
CINTURA ALTA ALTO BAIXA BAIXO BOLSO BOLSOS GOLA CAPUZ ZIPER BOTAO BOTOES RENDA SUEDINE RIBANA PLUSH SOFT TACTEL MICROFIBRA VISCOSE LINHO SARJA POLIAMIDA
SUPLEX FITNESS CROPPED SLIM SKINNY RETO RETA LARGO LARGA OVERSIZED KIT CONJUNTO CONJ PECAS PECA PCS PC UN UND PAR PARES TERMICO TERMICA FORRADO FORRADA
CAMISETA CAMISA CALCA BLUSA BODY MACACAO MACAQUINHO VESTIDO SAIA SHORT SHORTS BERMUDA JAQUETA CASACO PIJAMA CUECA CALCINHA SUTIA MEIA TENIS SANDALIA BOTA CHINELO SAPATO
JARDINEIRA LEGGING JOGGER POLO TOP BIQUINI MAIO SUNGA COLETE CARDIGAN BLUSAO CONJUNTINHO CULOTE MIJAO LUVA TOUCA BONE SOBRE LEGITIMO COURO NAPA VERNIZ SOLADO SALTO
ELASTICO CORDAO ALCA ALCAS LACO TULE BABADO DUPLA DUPLO FACE LAVAGEM DESTROYED CARGO WIDE LEG PANTALONA MOM FLARE MIDI MINI MAXI TRICOT TRICO JACQUARD PIQUET
`);

const ROUPA = lista(`
CAMISETA CAMISETAS CAMISA CAMISAS CALCA CALCAS BLUSA BLUSAS BODY BODIES MACACAO MACAQUINHO VESTIDO VESTIDOS SAIA SHORT SHORTS BERMUDA JAQUETA CASACO PIJAMA CUECA CALCINHA SUTIA
MEIA MEIAS TENIS SANDALIA BOTA BOTINHA CHINELO SAPATO SAPATILHA SAPATENIS CONJUNTO CONJ JARDINEIRA LEGGING JOGGER POLO TOP BIQUINI MAIO SUNGA COLETE CARDIGAN BLUSAO
CONJUNTINHO CULOTE MIJAO REGATA CROPPED MOLETOM UNIFORME JALECO AVENTAL ROUPAO KIMONO CINTO ANEL ALIANCA RASTEIRA TAMANCO MOCASSIM SCARPIN PAPETE CUEIRO SAIDA VESTIDINHO SHORTINHO CAMISOLA
`);

/** Depois do número, dizem que ele é quantidade ou medida. */
const UNIDADE_DEPOIS = lista("PECAS PECA PCS PC PÇ UN UND UNID UNIDADES UNIDADE PARES CM MM MT MTS METROS METRO ML LT LITROS LITRO KG KGS GR GRS GRAMAS FIOS FIO BOTOES LISTRAS CAMADAS FOLHAS BOCAS FUROS EM X POL POLEGADAS CORES DIAS VOLTS WATTS % ITENS BOLSOS CABOS PONTAS");
/** Antes do número, dizem que ele não é tamanho. */
const ANTES_NAO_E_TAMANHO = lista("KIT C/ COM PACK PCT PACOTE CX CAIXA DUPLA REF REF. REFERENCIA MOD MOD. MODELO ART ART. ARTIGO LINHA COLECAO EDICAO VERSAO NIVEL X FIO PONTO JOGO");

/** Dizem como a peça é feita: nem depois da sigla da cor viram cor. */
const FEITIO = lista("COM SEM C/ S/ KIT MANGA MANGAS GOLA CAPUZ BOLSO BOLSOS ZIPER BOTAO BOTOES CINTURA ALCA ALCAS CURTA CURTO LONGA LONGO");

export const ehFeitio = (k: string) => FEITIO.has(k);
export const ehUnidade = (k: string) => UNIDADE_DEPOIS.has(k);
export const naoEhTamanhoDepoisDe = (k: string) => ANTES_NAO_E_TAMANHO.has(k);
export const ehRoupa = (k: string) => ROUPA.has(k);
export const ehDoProduto = (k: string) => DO_PRODUTO.has(k);
export const ehEstampa = (k: string) => ESTAMPA.has(k);
export const ehComplemento = (k: string) => COMPLEMENTO.has(k) || COMPLEMENTO_ABREVIADO[k] !== undefined;
export const corAbreviada = (k: string): string | null => ABREVIADA[k] || null;
export const ehAbreviada = (k: string) => ABREVIADA[k] !== undefined;

/** "AZUL", "OFF-WHITE", "AZUL/BRANCO": cor em qualquer lugar da linha. */
export function ehCor(k: string): boolean {
  if (COR.has(k)) return true;
  if (k === "OFF-WHITE" || k === "OFFWHITE") return true;
  const partes = k.split(/[/+-]/);
  return partes.length > 1 && COR.has(partes[0]) && partes.every((p) => COR.has(p) || COMPLEMENTO.has(p) || COR_SO_NO_LUGAR.has(p));
}

/** Cores que também são nome (ROSE, CORAL): numa peça de roupa, no fim da descrição, são cor. */
const COR_DO_FIM_DA_ROUPA = lista("ROSE CORAL TIFFANY CIANO CAMELO GELO AREIA");
export const ehCorDoFimDaRoupa = (k: string) => COR_DO_FIM_DA_ROUPA.has(k);

/** No lugar da cor (depois do código ou do tamanho), estas também valem. */
export function ehCorNoLugar(k: string): boolean {
  if (ehCor(k) || COR_SO_NO_LUGAR.has(k) || ehEstampa(k) || ehAbreviada(k)) return true;
  const partes = k.split(/[/+]/);
  return partes.length > 1 && partes.every((p) => ehCorNoLugar(p));
}

/** Peso ou medida escrito junto: "500ML", "50X100", "100%", "2,20". */
export function ehMedida(k: string): boolean {
  return /%|["”]/.test(k)
    || /^\d+([.,]\d+)?X\d+/.test(k)
    || /^\d+[.,]\d+(M|MT|MTS|CM|MM|L|LT|ML|KG|G|GR)?$/.test(k)
    || /^\d+(ML|LT|L|KG|KGS|G|GR|GRS|CM|MM|MT|MTS|M2|M²|W|V|POL|PCS|PC|UN|FIOS|GSM|MG|MAH|GB)$/.test(k) && !/^\d{1,2}GB$/.test(k)
    || /^\d{3,}M$/.test(k);
}

/** Referência ou código: "31476", "AB2611", "1020A", "112.511". */
export function ehCodigo(k: string): boolean {
  return /^\d{3,}$/.test(k) || /^[A-Z]{1,4}[-.]?\d{3,}[A-Z]{0,2}$/.test(k) || /^\d{3,}[A-Z]{1,2}$/.test(k) || /^\d{2,}[.-]\d{2,}$/.test(k);
}

// ── Como o texto aparece ─────────────────────────────────────

const COM_ACENTO: Record<string, string> = (() => {
  const o: Record<string, string> = {};
  for (const w of ("bebê céu água lilás petróleo salmão bordô café médio média limão chá açafrão avelã pêssego fúcsia rubi índigo metálico calça calças calção calções básica básico básicas básicos macacão macacões "
    + "sutiã tênis sandália maiô biquíni algodão laço laços coração corações zíper botão botões cordão elástico alça alças térmica térmico blusão roupão ação saída mijão boné "
    + "tricô piquê aliança rústico rústica orgânico único única onça poá geométrico geométrica malhão são não").split(" ")) {
    o[maiuscula(w)] = w;
  }
  delete o.SAO; delete o.NAO; delete o.ACAO;
  return o;
})();

/** "MACACAO DE BEBE" → "Macacão de bebê". Texto que já tem minúsculas fica como veio. */
export function emFrase(texto: string): string {
  const t = texto.replace(/\s+/g, " ").trim();
  if (!t || t !== t.toLocaleUpperCase("pt-BR")) return t;
  const baixo = t.split(" ").map((p) => {
    const pedacos = p.split(/([/-])/).map((x) => {
      const k = maiuscula(x);
      if (/\d/.test(x)) return x;
      return COM_ACENTO[k] && k === x ? COM_ACENTO[k] : x.toLocaleLowerCase("pt-BR");
    });
    return pedacos.join("");
  }).join(" ");
  return baixo.charAt(0).toLocaleUpperCase("pt-BR") + baixo.slice(1);
}

/** O nome da cor para a tela: abreviações por extenso, acentos e só a primeira maiúscula. */
export function nomeDaCorLida(palavras: Array<{ t: string; k: string }>): string {
  const partes = palavras.map((p, i) => {
    if (i === 0 && ABREVIADA[p.k]) return ABREVIADA[p.k];
    if (i > 0 && COMPLEMENTO_ABREVIADO[p.k]) return COMPLEMENTO_ABREVIADO[p.k];
    if (i > 0 && palavras.length > 1 && ABREVIADA[p.k] && ehAbreviada(palavras[i - 1].k) === false && /^(E|\/|C\/|COM)$/.test(palavras[i - 1].k)) return ABREVIADA[p.k];
    if (/^[A-Z]+(\/[A-Z]+)+$/.test(p.k)) return p.k.split("/").map((x, j) => ABREVIADA[x] || p.t.split("/")[j]).join("/");
    return p.t;
  });
  const texto = partes.join(" ");
  return emFrase(palavras.every((p) => p.t === p.t.toLocaleUpperCase("pt-BR")) ? texto.toLocaleUpperCase("pt-BR") : texto);
}
