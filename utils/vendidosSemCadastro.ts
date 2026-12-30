// ============================================================
// AURA. — Guardar os vendidos: textos e datas (mockup F2-Guardar-vendidos, 30/12/2026)
// ============================================================
import { nomeEPreco } from "@/utils/vendaSemCadastro";

/** Chave própria (regra 3 do CLAUDE.md): MODULE_PLAN_MAP e PERM_TO_MODULES. */
export const MOD_VENDIDOS = "estoque.vendidos_sem_cadastro";
export const ROTA_VENDIDOS = "/estoque/vendidos-sem-cadastro";

export const TEXTOS_VENDIDOS = {
  titulo: (n: number) => (n === 1 ? "1 venda sem cadastro" : n + " vendas sem cadastro"),
  explica: "Guarde cada uma como produto. Nome e preço você acerta depois.",
  vendida: (n: number) => "vendida " + n + " vezes",
  guardar: "Guardar",
  guardarNoEstoque: "Guardar no estoque",
  agoraNao: "Agora não",
  // Fora do mockup.
  comoProduto: (nome: string | null, preco: number) => (nome ? 'Guardar "' + nomeEPreco(nome, preco) + '" como produto' : "Guardar " + nomeEPreco(null, preco) + " como produto"),
  guardado: (nome: string) => '"' + nome + '" guardado no Estoque.',
  semQuantidade: (nome: string) => '"' + nome + '" foi guardado, mas a quantidade não. Acerte no Estoque.',
  naoDeu: "Não deu para guardar agora. Tente de novo.",
  vazioTitulo: "Nenhuma venda sem cadastro",
  vazio: "Quando vender só com o valor, a venda aparece aqui.",
  naoCarregou: "Não deu para abrir a lista agora. Confira a internet e tente de novo.",
  deNovo: "Tentar de novo",
  voltar: "Voltar ao Estoque",
  folhaTitulo: "Guardar como produto",
  campoNome: "Nome",
  faltaNome: "Dê um nome ao produto.",
  campoPreco: "Preço",
  faltaPreco: "Confira o preço.",
  campoQuantidade: "Quantas tem hoje (se quiser)",
  quais: "Quais vendas são deste produto",
  escolhaUma: "Escolha ao menos uma venda.",
  verLista: "Ver todas as vendas sem cadastro",
} as const;

const TZ = "America/Sao_Paulo";
const dia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "11h05", "10h". */
function hora(d: Date): string {
  const [h, m] = d.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).split(":");
  return Number(h) + "h" + (m === "00" ? "" : m);
}
function partes(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return { d, m, semana: SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] };
}
function rotuloDoDia(iso: string, agora: Date): string {
  if (iso === dia(agora)) return "hoje";
  if (iso === dia(new Date(agora.getTime() - 86_400_000))) return "ontem";
  const p = partes(iso);
  return p.semana + ", " + p.d + " de " + MES[p.m - 1];
}

/** "Qui, 7 de jan". */
export function dataDeHoje(agora = new Date()): string {
  const p = partes(dia(agora));
  return p.semana.charAt(0).toUpperCase() + p.semana.slice(1) + ", " + p.d + " de " + MES[p.m - 1];
}

const juntar = (l: string[]) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1]);

/** "ontem, 11h05 e 16h30" · em dias diferentes, "hoje, 9h · ontem, 11h05". Três dias no máximo. */
export function quandoFoi(datas: string[], agora = new Date()): string {
  const porDia = new Map<string, Date[]>();
  for (const d of datas.map((x) => new Date(x)).filter((x) => !isNaN(x.getTime())).sort((a, b) => a.getTime() - b.getTime())) {
    porDia.set(dia(d), [...(porDia.get(dia(d)) || []), d]);
  }
  const dias = [...porDia.entries()].reverse();
  const texto = dias.slice(0, 3).map(([k, l]) => rotuloDoDia(k, agora) + ", " + juntar(l.map(hora))).join(" · ");
  return dias.length > 3 ? texto + " · e antes" : texto;
}
