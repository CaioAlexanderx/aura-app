// ============================================================
// AURA. — Cadastro de um produto · quadro de cores e tamanhos: só textos
//
// Mockup aprovado em 28/12/2026 (Cadastro.dc.html e Celular-Cadastro.dc.html).
// O que a importação da nota já diz igual vem de textosModelos.ts (TM); aqui
// ficam só os textos próprios do cadastro. "NOVO (fora do mockup)" marca o que
// não está nas telas aprovadas.
// ============================================================
import { TM } from "../chegou/modelos/textosModelos";

export const TQ = {
  titulo: "Cores e tamanhos",
  comecar: "Começar por uma grade pronta",
  // 30/12/2026: "Markup" (era "Margem"): a conta é sobre o custo.
  margemUma: (pct: number) => "Markup de " + pct + "% sobre o custo",
  margemFaixa: TM.margemFaixa,

  // NOVO (fora do mockup): o quadro ainda sem cor nem tamanho.
  vazio: "Escolha uma grade pronta ou acrescente o primeiro tamanho ou a primeira cor.",
  // NOVO (fora do mockup): tirar do produto.
  tirarCor: (nome: string) => "Tirar a cor " + nome,
  tirarTamanho: (nome: string) => "Tirar o tamanho " + nome,
  tirar: "Tirar cor ou tamanho",
  tirarPronto: "Pronto",
  corTirada: (nome: string) => "Cor " + nome + " tirada.",
  tamanhoTirado: (nome: string) => "Tamanho " + nome + " tirado.",
  desfazer: "Desfazer",
  // NOVO (fora do mockup): a bolinha da cor (a mesma que aparece na loja online).
  bolinhaDe: (nome: string) => "Bolinha da cor " + nome,
  escolherBolinha: (nome: string) => "Qual é o tom de " + nome + "?",
  escolherBolinhaApoio: "É a bolinha que aparece ao lado do nome da cor.",
  codigoDaCor: "Código da cor",
  bolinhaPronta: "Pronto",
  semTom: (nome: string) => "A Aura não conhece o tom de " + nome + ". Toque na bolinha para escolher.",
  // NOVO (fora do mockup): códigos de barras gerados (o cadastro já tinha).
  gerar: "Gerar",
  gerarDe: (quem: string) => "Gerar o código de barras de " + quem,
  gerarFaltam: (n: number) => "Gerar os que faltam (" + n + ")",
  // NOVO (fora do mockup): avisos de quando uma mudança não pode ser feita.
  jaTem: (nome: string) => "Este produto já tem " + nome.trim() + ".",
  limiteDeCores: (n: number) => "Um produto pode ter até " + n + " cores.",
  limiteDeTamanhos: (n: number) => "Um produto pode ter até " + n + " tamanhos.",
  salveAntes: (nome: string) => "Salve o produto antes de usar o nome " + nome.trim() + " de novo.",
  carregando: "As cores e os tamanhos ainda estão carregando. Espere um instante.",
  soInteiras: "Aqui a quantidade é em peças inteiras.",
  // NOVO (fora do mockup): o servidor não deixou mudar o nome.
  nomeNaoMudou: "Não deu para mudar o nome da cor ou do tamanho. Nada foi perdido. Tente salvar de novo.",
};

/** "Começar por uma grade pronta": só acrescenta os tamanhos que faltam. */
export const GRADES_PRONTAS: Array<{ id: string; texto: string; tamanhos: string[] }> = [
  { id: "bebe", texto: "Bebê, do RN ao GG", tamanhos: ["RN", "P", "M", "G", "GG"] },
  { id: "infantil", texto: "Infantil, do 1 ao 8", tamanhos: ["1", "2", "3", "4", "6", "8"] },
  { id: "adulto", texto: "Adulto, do P ao GG", tamanhos: ["P", "M", "G", "GG"] },
];
