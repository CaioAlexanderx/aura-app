// ============================================================
// AURA. — Volta combinada: os textos e o caminho do aviso (30/12/2026)
//
// Mockups aprovados: F2-Volta-combinada e F2-Manha-seguinte. A tela só promete
// o que este aparelho faz: sem como receber aviso, ela diz que vai por e-mail.
// ============================================================
import type { EstadoDoAviso } from "@/services/webPush";
import type { Volta } from "@/services/voltaApi";

export type Momento = "fotos" | "venda";

export const as = (hora: number) => "às " + hora + "h";

export const TEXTOS_VOLTA = {
  titulo: "Até amanhã",
  pergunta: "A que horas a loja abre?",
  prontas: (hora: number) => "Suas peças ficam prontas até as " + hora + "h.",
  outra: "Outra",
  recebe: (hora: number) => "Amanhã, " + as(hora) + ", você recebe",
  noCelular: "Avisar no meu celular",
  noComputador: "Avisar neste computador",
  porEmail: "Avisar por e-mail",
  instalar: "Pôr a Aura na tela do celular",
  tresManhas: "O aviso chega por três manhãs.",
  depois: "Depois, o resumo da loja chega uma vez por semana.",
  iphone: "No iPhone, o aviso só chega no celular com a Aura na tela inicial. Por enquanto, ele vai para o seu e-mail.",
  bloqueado: "As notificações da Aura estão bloqueadas neste aparelho. O aviso vai para o seu e-mail.",
  combinado: (hora: number) => "Combinado. Amanhã, " + as(hora) + ".",
  chegaNoCelular: "O aviso chega neste celular.",
  chegaNoComputador: "O aviso chega neste computador.",
  chegaPorEmail: "O aviso chega no seu e-mail.",
  fechar: "Fechar",
  erro: "Não deu para combinar agora. Tente de novo.",
  // Depois da primeira venda
  convite: "Amanhã, quando a loja abrir, a Aura conta quanto você vendeu hoje.",
  escolher: "Escolher a hora",
  // Configurações
  ajuste: "Aviso da manhã",
  ajusteTitulo: "Avisar por três manhãs",
  ajusteApoio: (restam: number) =>
    (restam === 1 ? "Falta uma manhã." : "Faltam " + (restam === 2 ? "duas" : "três") + " manhãs.") + " Chega como notificação ou, sem ela, no seu e-mail.",
  ajusteApoioDesligado: "Chega como notificação ou, sem ela, no seu e-mail.",
  ajusteHora: "A que horas a loja abre",
} as const;

const oi = (nome?: string | null) => (nome ? "Bom dia, " + nome : "Bom dia");

/** O começo da mensagem de amanhã, na hora escolhida. null: não há o que mostrar sem inventar. */
export function previaDaMensagem(v: Volta, momento: Momento, hora: number): string | null {
  const f = v.previas?.fotos;
  const frase = momento === "venda" ? v.previas?.venda?.frase : f && f.pronta_as !== null ? (hora < f.pronta_as ? f.antes : f.depois) : null;
  return frase ? oi(v.nome) + "! " + frase.replace(/R\$ /g, "R$\u00a0") : null;
}

export function textoDaPergunta(v: Volta, momento: Momento): string {
  const hora = momento === "fotos" ? v.previas?.fotos?.pronta_as : null;
  return (hora ? TEXTOS_VOLTA.prontas(hora) + " " : "") + TEXTOS_VOLTA.pergunta;
}

export const textoDoRodape = (semanal?: boolean) => TEXTOS_VOLTA.tresManhas + (semanal ? " " + TEXTOS_VOLTA.depois : "");

/** As horas que ficam à vista; o resto abre em "Outra". */
export const HORAS_A_VISTA = [8, 9, 10];
export const outrasHoras = (horas: number[] = []) => horas.filter((h) => !HORAS_A_VISTA.includes(h));

export function textoDaFaixa(v: Volta | undefined): string | null {
  if (!v?.hoje) return null;
  const q = v.hoje.pecas;
  return oi(v.nome) + ". " + (q === 1 ? "Sua peça já está no Caixa." : "Suas " + q + " peças já estão no Caixa.");
}

export type Caminho = {
  /** Por onde o aviso chega a partir deste aparelho. */
  canal: "aparelho" | "email";
  botao: string;
  nota: string | null;
  /** O convite do navegador (Android), o guia (iPhone) ou nada a oferecer. */
  instalar: "convite" | "guia" | null;
};

export function caminhoDoAviso(p: {
  estado: EstadoDoAviso | "carregando";
  instalado: boolean;
  podeInstalar: boolean;
  /** iPhone fora do app: lá o aviso não existe. */
  ehIphone: boolean;
  computador: boolean;
}): Caminho {
  const T = TEXTOS_VOLTA;
  const instalar = p.instalado || p.computador ? null : p.ehIphone ? "guia" : p.podeInstalar ? "convite" : null;
  if (p.ehIphone && !p.instalado) return { canal: "email", botao: T.porEmail, nota: T.iphone, instalar };
  if (p.estado === "bloqueado") return { canal: "email", botao: T.porEmail, nota: T.bloqueado, instalar };
  if (p.estado === "indisponivel") return { canal: "email", botao: T.porEmail, nota: null, instalar };
  return { canal: "aparelho", botao: p.computador ? T.noComputador : T.noCelular, nota: null, instalar };
}
