// O detector de termos proibidos precisa pegar o que o Caio mandou tirar e deixar passar o texto novo.
import { achadosDeBastidor } from "./semBastidor";

describe("termos de bastidor", () => {
  it.each([
    "A Meta cobra por conversa iniciada.",
    "O template ainda não foi aprovado.",
    "Janela de 24h fechada",
    "Fila da Cloud API",
    "Toque em Sincronizar",
    "Na fila",
    "Texto em aprovação",
    "passa pela aprovação do WhatsApp",
    "Em análise",
    "O registro do número não foi concluído",
    "falta o token",
    "Modo aprovação (recomendado no começo)",
    "✦ Resposta sugerida pela Aurinha — aguardando aprovação",
    "convites que o WhatsApp precisa aprovar antes",
  ])("pega: %s", (texto) => {
    expect(achadosDeBastidor(texto).length).toBeGreaterThan(0);
  });

  it.each([
    "A Ana não escreve há mais de um dia. Para chamar, use um convite.",
    "Os convites ficam prontos em algumas horas. A Aura avisa no sino.",
    "Começa a valer em algumas horas",
    "A conexão do número caiu. Toque em Reconectar na tela.",
    "Vai sair",
    "Precisa de um ajuste",
    "Muitas mensagens de uma vez. A Aura tenta de novo sozinha em alguns minutos.",
    "Ver a resposta da Aurinha antes de sair (recomendado no começo)",
  ])("deixa passar: %s", (texto) => {
    expect(achadosDeBastidor(texto)).toEqual([]);
  });

  it("Facebook só passa com a exceção explícita da janela de login", () => {
    expect(achadosDeBastidor("A janela do Facebook não abriu.").length).toBe(1);
    expect(achadosDeBastidor("A janela do Facebook não abriu.", { permitir: ["facebook"] })).toEqual([]);
  });
});
