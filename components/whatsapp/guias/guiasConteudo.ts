// ============================================================
// guiasConteudo — os guias do WhatsApp (conectar e conversar): texto FINAL e alvo de cada balão
//
// Fonte: artboard GuiaPassos (texto, alvo, botão de cada passo) e GuiaExecucao
// (o balão que executa: `exec`). Nada aqui desenha; o motor (GuiaTour) lê isto.
//
//   alvo      chave data-tour (utils/tourTarget). Sem `alvo` e com `centro`: balão no meio.
//   aba       aba/seção da tela a abrir ANTES de procurar o alvo.
//   pula      passo que não faz sentido agora (ex.: número já conectado): é pulado.
//   completo  o ESTADO real que dá o passo por cumprido (o motor avança quando ele
//             vira verdadeiro, nunca pelo clique).
//   exec      o balão executa a ação da tela (ver GuiaExec).
// ============================================================
import type { WaStatus } from "@/services/waApi";

export type AbaGuia = "conversas" | "config";
/** Onde a tela precisa estar antes de procurar o alvo. */
export interface DestinoAba { aba: AbaGuia; secao?: "conexao"; sub?: null }

/** O que o guia precisa saber da tela (a tela do WhatsApp monta e entrega). */
export interface GuiaCtx {
  companyId: string;
  lojaNome: string;
  status: WaStatus | null;
  conectado: boolean;
  telefone: string;
  /** Aba Conversas disponível (módulo de atendimento visível). */
  hubVisible: boolean;
  /** Celular (até 768 px): o guia 1 vira um passo só. */
  celular: boolean;
  /** Produtos mandados numa conversa desde que a tela abriu (sobe, nunca desce). */
  produtosEnviados: number;
  irPara: (d: DestinoAba) => void;
}

export type ExecKind = "antes" | "aguardar" | "conectado" | "produto";

export interface PassoGuia {
  id: string;
  alvo?: string;
  centro?: boolean;
  aba?: DestinoAba;
  titulo: string;
  corpo: string;
  /** Rótulo do botão que avança (padrão: "Próximo"; no último, "Entendi"). */
  cta?: string;
  exec?: ExecKind;
  /** Deixa o toque passar pelo buraco até o alvo (o botão real continua clicável). */
  interativo?: boolean;
  pula?: (c: GuiaCtx) => boolean;
  completo?: (c: GuiaCtx) => boolean;
  /** Procura o alvo por mais tempo (a tela acabou de trocar de aba). */
  espera?: number;
  /** O balão não pode cobrir o menu lateral (fica ao lado do alvo, encolhendo se preciso). */
  evitaMenu?: boolean;
  /** Só roda com uma conversa aberta: sem o alvo, o guia fica pendente (artboard GuiaExecucao) em vez de pular. */
  exigeConversa?: boolean;
}

export interface Guia {
  n: 1 | 2 | 3;
  meta: string;
  titulo: string;
  passos: PassoGuia[];
}

export function guia1(celular: boolean): Guia {
  if (celular) {
    return {
      n: 1, meta: "Guia 1 · conectar", titulo: "Conectar o número da loja",
      passos: [{
        id: "g1-celular", alvo: "wa.conexao", aba: { aba: "config", secao: "conexao" }, espera: 4000,
        titulo: "Conecte pelo computador",
        corpo: "Conecte pelo computador, a janela do Facebook não abre no celular.",
        cta: "Entendi",
      }],
    };
  }
  // GuiaExecucao, guia 1: UM balão com as duas conferências e o botão verde, depois "esperando", depois "ligado".
  return {
    n: 1, meta: "Guia 1 · conectar", titulo: "Conectar o número da loja",
    passos: [
      {
        id: "g1-antes", alvo: "wa.conexao", aba: { aba: "config", secao: "conexao" }, espera: 4000, exec: "antes",
        titulo: "Antes de começar",
        corpo: "Tenha à mão o celular com o WhatsApp da loja e um Facebook para entrar, que pode ser o seu pessoal. É só o login: nada é publicado nele. O número continua funcionando no celular, como hoje.",
        pula: (c) => c.conectado,
      },
      {
        id: "g1-aguardando", alvo: "wa.conectar", exec: "aguardar", interativo: true,
        titulo: "Siga o que aparece no celular",
        corpo: "Na janela, escolha o WhatsApp Business que a loja já usa. O celular pede uma confirmação: faça por lá e volte para esta tela.",
        pula: (c) => c.conectado,
        completo: (c) => c.conectado,
      },
      {
        id: "g1-conectado", alvo: "wa.conexao", exec: "conectado", espera: 6000, aba: { aba: "config", secao: "conexao" },
        titulo: "Número conectado",
        corpo: "As mensagens novas das clientes chegam na aba Conversas, com a ficha de cada uma. Responder pela Aura é de graça até 1.000 mensagens por mês.",
        cta: "Ver como usar a conversa",
      },
    ],
  };
}

export function guia3(): Guia {
  return {
    n: 3, meta: "Guia 2 · conversa", titulo: "Como usar a conversa",
    passos: [
      {
        id: "g3-lista", alvo: "wa.lista", aba: { aba: "conversas" }, espera: 4000,
        titulo: "Suas conversas",
        corpo: "Busque por nome, telefone ou produto. As etiquetas separam quem pediu orçamento, quem está pagando e quem compra no crediário.",
      },
      {
        id: "g3-janela", alvo: "wa.janela", exigeConversa: true,
        titulo: "A conversa fica aberta por um dia",
        corpo: "Depois que a cliente escreve, você tem um dia para responder pela Aura. O relógio mostra até quando.",
      },
      {
        id: "g3-acoes", alvo: "wa.acoes", exec: "produto", interativo: true, evitaMenu: true,
        titulo: "Mande sem sair da conversa",
        corpo: "Produto, orçamento, Pix, link da loja, foto e etiqueta: um toque abre, outro manda.",
      },
      {
        id: "g3-microfone", alvo: "wa.microfone",
        titulo: "Áudio também vai",
        corpo: "Toque no microfone para gravar e de novo para mandar.",
      },
      {
        id: "g3-cadastro", alvo: "wa.ligar_cadastro",
        titulo: "Quem é essa cliente?",
        corpo: "Se o telefone já está no cadastro, a Aura pergunta. \"É ela\" junta a conversa com as compras, o crediário e o aniversário.",
      },
      {
        id: "g3-convite", alvo: "wa.convite",
        titulo: "Conversa fechou?",
        corpo: "Um dia sem resposta da cliente fecha a conversa para a Aura. Para chamar de novo, mande pelo WhatsApp do celular, de graça: o que você mandar aparece aqui sozinho.",
        cta: "Entendi",
      },
    ],
  };
}

export function guiaDe(n: 1 | 2 | 3, celular: boolean): Guia {
  return n === 1 ? guia1(celular) : guia3();
}

/** O que o menu mostra de cada guia (texto do artboard GuiaCentral). */
export const MENU_GUIAS: { n: 1 | 3; titulo: string; sub: (celular: boolean) => string }[] = [
  { n: 1, titulo: "Conectar o número da loja", sub: (cel) => cel ? "No computador · uns 3 minutos · precisa do celular da loja" : "3 passos · uns 3 minutos · precisa do celular da loja" },
  { n: 3, titulo: "Como usar a conversa", sub: () => "6 passos · 1 minuto" },
];
