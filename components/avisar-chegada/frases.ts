// ============================================================
// AURA. — Avisar quando chegar: todas as frases (30/12/2026)
//
// O mockup aprovado é o texto: "Quando a calça 42 entrar no estoque...",
// "3 clientes esperavam esta calça no 42", "A calça pantalona no 42 chegou.
// Separo uma para você?". O artigo e o "uma" pedem o gênero da PEÇA, então só
// saem quando a primeira palavra do nome está na lista abaixo. Marca ou nome
// que não conhecemos ganha a frase sem artigo, nunca um chute.
// ============================================================
const FEMININAS = ["calça", "blusa", "camisa", "camiseta", "saia", "jaqueta", "bermuda", "regata", "bolsa", "sandália", "bota", "bata", "legging",
  "sapatilha", "carteira", "mochila", "touca", "luva", "meia", "gravata", "pulseira", "tiara", "rasteirinha", "camisola", "calcinha", "cueca", "sunga", "polo", "pantalona"];
const MASCULINAS = ["vestido", "casaco", "macacão", "short", "conjunto", "sapato", "tênis", "cinto", "colete", "moletom", "cardigã", "cardigan", "blazer",
  "sutiã", "biquíni", "maiô", "pijama", "body", "cropped", "top", "boné", "chapéu", "lenço", "colar", "anel", "brinco", "kimono", "quimono", "chinelo", "salto", "perfume", "batom"];

type Genero = "f" | "m" | null;
export type Peca = { nome: string; tamanho?: string | null; cor?: string | null; rotulo?: string | null };

const primeira = (nome: string) => String(nome || "").trim().split(/\s+/)[0] || "";
export function generoDaPeca(nome: string): Genero {
  const p = primeira(nome).toLocaleLowerCase("pt-BR");
  return FEMININAS.includes(p) ? "f" : MASCULINAS.includes(p) ? "m" : null;
}
/** "Calça pantalona" no meio da frase: "calça pantalona". Nome todo em maiúsculas vira minúsculo. */
function noMeio(nome: string): string {
  const n = nome.trim();
  if (n === n.toLocaleUpperCase("pt-BR")) return n.toLocaleLowerCase("pt-BR");
  return n.charAt(0).toLocaleLowerCase("pt-BR") + n.slice(1);
}

const UNICO = /^(tamanho )?[uú]nico$/i;
/** " no 42", " no 42 na cor Preto", " na cor Preto", " (P · bojo)"; sem variação, "". */
export function noTamanho(p: Peca): string {
  const cor = p.cor ? " na cor " + p.cor : "";
  if (p.tamanho) return (UNICO.test(p.tamanho.trim()) ? " no tamanho único" : " no " + p.tamanho) + cor;
  return cor || (p.rotulo ? " (" + p.rotulo + ")" : "");
}
/** O que vai no botão do tamanho. */
export const rotuloDaPeca = (p: Omit<Peca, "nome">): string => p.rotulo || p.tamanho || p.cor || "Tamanho único";

export const primeiroNome = (nome: string | null | undefined): string => primeira(nome || "");

/** Os três nomes à vista: só o primeiro nome, a não ser que dois sejam iguais. */
export function nomesCurtos(pessoas: Array<{ id: string; name: string }>): Map<string, string> {
  const vezes = new Map<string, number>();
  pessoas.forEach((p) => { const n = primeiroNome(p.name).toLocaleLowerCase("pt-BR"); vezes.set(n, (vezes.get(n) || 0) + 1); });
  return new Map(pessoas.map((p) => [p.id, (vezes.get(primeiroNome(p.name).toLocaleLowerCase("pt-BR")) || 0) > 1 ? p.name.trim() : primeiroNome(p.name)]));
}

// ── 5.6 ─────────────────────────────────────────────────────
export function fraseDeAnotar(p: Peca, pessoa: string): string {
  const g = generoDaPeca(p.nome);
  const qual = p.tamanho && !p.cor && !UNICO.test(p.tamanho.trim()) ? " " + p.tamanho : noTamanho(p);
  const peca = g ? (g === "f" ? "a " : "o ") + primeira(p.nome).toLocaleLowerCase("pt-BR") : p.nome.trim();
  return "Quando " + peca + qual + " entrar no estoque, a Aura te lembra de chamar " + pessoa + ".";
}
export const FOLHA = {
  titulo: "Avisar quando chegar",
  quem: "Quem pediu",
  outro: "Outro cliente",
  tamanho: "Tamanho",
  cor: "Cor",
  corETamanho: "Cor e tamanho",
  anotar: "Anotar",
  // Fora do mockup:
  buscar: "Nome ou telefone",
  cadastrar: "Cadastrar cliente",
  ninguem: "Nenhum cliente com esse nome.",
  escolhaPessoa: "Escolha quem pediu.",
  escolha: { Tamanho: "Escolha o tamanho.", Cor: "Escolha a cor.", "Cor e tamanho": "Escolha a cor e o tamanho." } as Record<string, string>,
  temPeca: (moda: boolean) => "Tem " + (moda ? "peça" : "produto") + " no estoque.",
  tirar: "Tirar da lista",
  naoAbriu: "Não deu para abrir agora. Tente de novo.",
  tentar: "Tentar de novo",
  tirou: "Saiu da lista.",
  jaEsta: (pessoa: string) => pessoa + " já está na lista.",
  anotou: (pessoa: string) => "Anotado. Quando chegar, a Aura te lembra de chamar " + pessoa + ".",
};

// ── 5.7 ─────────────────────────────────────────────────────
export function quantosEsperavam(p: Peca, n: number): string {
  const g = generoDaPeca(p.nome);
  const peca = g ? (g === "f" ? "esta " : "este ") + primeira(p.nome).toLocaleLowerCase("pt-BR") : p.nome.trim();
  return (n === 1 ? "1 cliente esperava " : n + " clientes esperavam ") + peca + noTamanho(p);
}

/** Onde entra o nome de cada pessoa na mensagem que a loja editou. */
export const MARCA_DO_NOME = "{nome}";
export function mensagemPronta(p: Peca): string {
  const g = generoDaPeca(p.nome);
  if (!g) return "Oi, " + MARCA_DO_NOME + "! Chegou o que você esperava: " + p.nome.trim() + noTamanho(p) + ". Quer que eu separe para você?";
  return "Oi, " + MARCA_DO_NOME + "! " + (g === "f" ? "A " : "O ") + noMeio(p.nome) + noTamanho(p) + " chegou. Separo " + (g === "f" ? "uma" : "um") + " para você?";
}
export const comNome = (modelo: string, nome: string | null): string => modelo.split(MARCA_DO_NOME).join(primeiroNome(nome));
/** O texto editado com o nome de uma pessoa volta a servir para todas. */
export function semNome(texto: string, nome: string | null): string {
  const n = primeiroNome(nome);
  if (!n) return texto;
  // Só o nome inteiro: "Ana" não troca o começo de "Anágua".
  const achado = new RegExp("(^|[^\\p{L}])" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?!\\p{L})", "u").exec(texto);
  if (!achado) return texto;
  const i = achado.index + achado[1].length;
  return texto.slice(0, i) + MARCA_DO_NOME + texto.slice(i + n.length);
}

const NUMERO = (n: number) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
// "Peça" é palavra de moda; nas outras frentes, "produto" (Nina, 30/12/2026).
const pecas = (n: number, moda: boolean) => NUMERO(n) + (moda ? " peça" : " produto") + (n === 1 ? "" : "s");
const dia = (iso: string, tz = "America/Sao_Paulo") => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
export function diaCurto(iso: string): string {
  const [, m, d] = dia(iso).split("-");
  return d + "/" + m;
}
/** "Entrada de hoje · 8 peças". */
export function entradaDe(iso: string, n: number, moda: boolean, agora = new Date()): string {
  const quando = dia(iso);
  const hoje = dia(agora.toISOString());
  const ontem = dia(new Date(agora.getTime() - 86400000).toISOString());
  return "Entrada de " + (quando === hoje ? "hoje" : quando === ontem ? "ontem" : diaCurto(iso)) + (n > 0 ? " · " + pecas(n, moda) : "");
}
const MAX_TAMANHOS = 8;
/** "entraram 4 · 40, 42, 42, 44". */
export function entraram(e: { pecas: number; tamanhos: Array<{ nome: string; qtd: number }> } | null): string | null {
  if (!e || !(e.pecas > 0)) return null;
  const um = e.pecas === 1 ? "entrou 1" : "entraram " + NUMERO(e.pecas);
  // Poucas peças inteiras: uma a uma, como na arara. Senão, a conta de cada tamanho.
  const soltos = e.tamanhos.flatMap((t) => Array.from({ length: Math.min(Math.ceil(t.qtd), MAX_TAMANHOS + 1) }, () => t.nome));
  const lista = soltos.length <= MAX_TAMANHOS && e.tamanhos.every((t) => Number.isInteger(t.qtd)) ? soltos : e.tamanhos.map((t) => (t.qtd === 1 ? t.nome : t.nome + " (" + NUMERO(t.qtd) + ")"));
  return lista.length ? um + " · " + lista.join(", ") : um;
}

export const TELA = {
  titulo: "Chegou mercadoria",
  noEstoque: "no estoque",
  avisar: "Avisar",
  mensagem: "Mensagem pronta, dá para editar",
  rodape: "A mensagem sai do seu WhatsApp.",
  pediuEm: (iso: string) => "pediu em " + diaCurto(iso),
  // Fora do mockup:
  semAviso: "Quem esperava",
  acabou: "acabou",
  avisado: "Avisei",
  estaEm: (loja: string, moda: boolean) => (moda ? "A peça" : "O produto") + " está no estoque de " + loja + ".",
  daLoja: (loja: string) => "Pedido da loja " + loja,
  excluido: "Cadastro excluído",
  semTelefone: "Sem telefone no cadastro",
  semDDD: "Telefone sem DDD",
  telefoneIncompleto: "Telefone incompleto",
  verCadastro: "Ver cadastro",
  tirar: "Tirar da lista",
  naoMarcou: "O WhatsApp abriu, mas não deu para marcar aqui. O nome continua na lista.",
  naoTirou: "Não deu para tirar agora. Tente de novo.",
  vazio: "Ninguém esperando agora.",
  vazioFrase: (moda: boolean) => "Quando chegar " + (moda ? "uma peça" : "um produto") + " que alguém pediu, o nome aparece aqui.",
  semAcesso: "Seu acesso não inclui os pedidos de clientes desta loja.",
  naoAbriu: "A lista não abriu agora.",
  tentar: "Tentar de novo",
};
