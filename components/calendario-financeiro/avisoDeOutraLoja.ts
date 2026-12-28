// ============================================================
// AURA. — Aviso do calendário que é de outra loja: regras puras (28/12/2026)
//
// O link do aviso leva a loja (?loja=<company_id>). Com outra loja aberta, o
// calendário não troca sozinho nem procura a conta na loja errada: mostra uma
// linha com o botão que troca. Link antigo, sem a loja, vale para a aberta.
//
// O parâmetro é `loja`, e não `empresa`: `empresa` troca a loja sem perguntar
// (hooks/useEmpresaPeloLink).
// ============================================================
import { nomeDaLojaDe, type EmpresaComNome } from "@/utils/nomeDaLoja";

/** O que veio no link do Painel ou de um aviso. */
export type LinkDoCalendario = { dia?: string; conta?: string; parcelas?: boolean; atrasadas?: boolean; loja?: string };

export type DestinoDoLink =
  /** É da loja aberta (ou "Todas as lojas"): abre o que o link pede. */
  | { caso: "abrir" }
  /** A sessão ou a lista de lojas ainda está carregando. */
  | { caso: "esperar" }
  /** É de uma loja que a pessoa não acessa: a tela fica como está. */
  | { caso: "ignorar" }
  | { caso: "outra"; id: string; nome: string };

export function destinoDoLink(loja: string | undefined, sessao: {
  companyId: string | null; consolidado: boolean; empresas: (EmpresaComNome & { id: string })[]; listaPronta: boolean;
}): DestinoDoLink {
  if (!loja || sessao.consolidado || loja === sessao.companyId) return { caso: "abrir" };
  if (!sessao.companyId) return { caso: "esperar" };
  const empresa = sessao.empresas.find((e) => e.id === loja);
  const nome = nomeDaLojaDe(empresa);
  if (nome) return { caso: "outra", id: loja, nome };
  return { caso: empresa || sessao.empresas.length || sessao.listaPronta ? "ignorar" : "esperar" };
}

/** "Esta conta é da Loja Sol." O link com a conta é de uma só; sem ela, do dia. */
export function fraseDaOutraLoja(link: LinkDoCalendario, nome: string): string {
  const inicio = link.conta ? "Esta conta é da " : link.parcelas ? "Este aviso de parcelas é da " : "Estas contas são da ";
  return inicio + nome + (nome.endsWith(".") ? "" : ".");
}

/** O mesmo link, para abrir depois da troca. A loja vai junto: se a troca não pegar, a linha volta. */
export function rotaDoLink(link: LinkDoCalendario): string {
  const partes = ["tab=calendario"];
  if (link.dia) partes.push("dia=" + encodeURIComponent(link.dia));
  if (link.conta) partes.push("conta=" + encodeURIComponent(link.conta));
  if (link.parcelas) partes.push("parcelas=1");
  if (link.atrasadas) partes.push("ver=atrasadas");
  if (link.loja) partes.push("loja=" + encodeURIComponent(link.loja));
  return "/financeiro?" + partes.join("&");
}
