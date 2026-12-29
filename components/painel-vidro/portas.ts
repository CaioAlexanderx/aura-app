// Para onde vai quem não pode ver o Painel: a primeira tela liberada.
export const PRIMEIRA_TELA: { mod: string; route: string }[] = [
  { mod: "pdv", route: "/pdv" },
  { mod: "estoque", route: "/estoque" },
  { mod: "financeiro", route: "/financeiro" },
  { mod: "clientes", route: "/clientes" },
  { mod: "nfe", route: "/nfe" },
  { mod: "contabilidade", route: "/contabilidade" },
  { mod: "folha", route: "/folha" },
  { mod: "agendamento", route: "/agendamento" },
  { mod: "canal", route: "/canal" },
  { mod: "agentes", route: "/agentes" },
  { mod: "configuracoes", route: "/configuracoes" },
];
export function primeiraTelaLiberada(visiveis: Set<string>): string | null {
  return PRIMEIRA_TELA.find((t) => visiveis.has(t.mod))?.route ?? null;
}
