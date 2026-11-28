// ============================================================
// Termos de bastidor que a lojista nunca lê (regra do Caio, 28/11).
//
// "O lojista não faz ideia de como funciona essa conexão Loja > Aura > Meta > Aura > Loja." A tela diz o que ela pode
// fazer agora e quando algo passa a valer; o nome dos bastidores fica no código, no log e nos testID.
// Cada teste de tela chama `expectSemBastidor(texto)` com o texto VISÍVEL que renderizou.
//
// Exceção explícita: "Facebook" só existe na janela de login da conexão (ConexaoCard / useWaEmbeddedSignup), porque
// é onde a lojista de fato age. Quem renderiza essa tela passa `{ permitir: ["facebook"] }`.
// A "aprovação da arte" do Personalizados não é do WhatsApp e não entra nestas telas.
// ============================================================
export const TERMOS_PROIBIDOS: { id: string; re: RegExp }[] = [
  { id: "meta", re: /\bMeta\b/ },
  { id: "template", re: /template/i },
  { id: "janela de 24h", re: /janela de 24/i },
  { id: "cloud api", re: /cloud api/i },
  { id: "sincronizar", re: /sincroniz/i },
  { id: "fila", re: /\bfila\b/i },
  { id: "em aprovação", re: /em aprova[cç][aã]o/i },
  { id: "aprovação do whatsapp", re: /aprova[cç][aã]o do whatsapp/i },
  { id: "aprovar (convite/texto)", re: /que o whatsapp precisa aprovar|quando ele aprovar|whatsapp aprova/i },
  { id: "modo aprovação", re: /modo aprova[cç][aã]o/i },
  { id: "aguardando aprovação", re: /aguardando aprova[cç][aã]o/i },
  { id: "em análise", re: /em an[aá]lise/i },
  { id: "registro do número", re: /registro do n[uú]mero|terminou o registro/i },
  { id: "token", re: /\btoken\b/i },
  { id: "facebook", re: /facebook/i },
  { id: "categoria da mensagem", re: /categoria novidade|custam mais por mensagem/i },
];

export function achadosDeBastidor(texto: string, opcoes: { permitir?: string[] } = {}): string[] {
  const permitir = opcoes.permitir || [];
  return TERMOS_PROIBIDOS
    .filter((t) => !permitir.includes(t.id) && t.re.test(texto))
    .map((t) => `${t.id}: "${(texto.match(t.re) || [""])[0]}"`);
}

/** Falha listando o que voltou. `permitir: ["facebook"]` só na tela da janela de login da conexão. */
export function expectSemBastidor(texto: string, opcoes: { permitir?: string[] } = {}) {
  expect(achadosDeBastidor(texto, opcoes)).toEqual([]);
}
