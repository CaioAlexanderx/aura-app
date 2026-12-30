// ============================================================
// AURA. — qual item do menu está aberto
//
// O nome da rota conta quando começa uma parte do endereço: "/os/12" é a
// Ordem de Serviço e "/conferencia-estoque" é o Estoque. No meio de outra
// palavra não conta (29/12/2026: "/veiculos" termina em "os" e acendia
// também a Ordem de Serviço). Depois do hífen, só vale na primeira parte:
// "/estoque/avisar-clientes" é do Estoque, não de Clientes (30/12/2026).
// "/mes-da-loja" não tem item próprio: abre pelo Painel, e é ele que acende.
// ============================================================
export function rotaDoMenuAberta(caminho: string, rota: string): boolean {
  if (rota === "/") return caminho === "/" || caminho === "" || caminho.endsWith("/index") || caminho === "/(tabs)" || caminho === "/mes-da-loja";
  return caminho.includes(rota) || caminho.split("/")[1]?.includes("-" + rota.replace("/", "")) === true;
}
