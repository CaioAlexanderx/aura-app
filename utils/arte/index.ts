// A porta do módulo de artes. Quem usa: Estoque ("Chegou novidade"), Avisar
// clientes, e os pacotes de marco, mês da loja e lista das mais vendidas.
// Para mostrar na tela com Postar, Baixar e legenda: components/artes/FolhaDaArte.
export * from "./tipos";
export { coresDaArte } from "./cores";
export { desenharArte } from "./desenhar";
export { baixarArte, postarArte } from "./postar";
export { legendaDaPeca } from "./legenda";
export { montarLojaDaArte } from "./lojaDaArte";
