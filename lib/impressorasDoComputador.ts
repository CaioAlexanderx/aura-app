// ============================================================
// AURA. — "Neste computador": as regras puras da tela de impressoras do
// app para PC (ap-24, tela de Configurações › Impressão e etiquetas).
//
// Criado: 12/12/2026 (ap-24, tela das impressoras)
//
// Sem React aqui: a tela (components/screens/configuracoes/casca/
// impressorasDoComputador.tsx) só desenha. Aqui moram:
//   - a sugestão automática (o MESMO palpite de sugerirPadroes, em
//     desktop/src/impressao/configuracao.js), para marcar "Sugerida";
//   - para que cada impressora está sendo usada (Cupom, Etiqueta, Folha A4,
//     Gaveta);
//   - o texto da situação ("Pronta", "Desligada ou desconectada");
//   - o que dizer depois do "Imprimir teste" e do "Testar gaveta": em
//     português de balcão, dizendo o que fazer.
// ============================================================
import type {
  CodigoDaImpressao, ConfiguracaoDaImpressao, ImpressoraDoComputador, ResultadoDaImpressao, TipoDeImpressao,
} from "@/lib/impressaoDesktop";

export const TIPOS_DO_COMPUTADOR: Array<{ tipo: TipoDeImpressao; nome: string; texto: string }> = [
  { tipo: "cupom", nome: "Cupom", texto: "A bobina do caixa: o cupom de cada venda." },
  { tipo: "etiqueta", nome: "Etiqueta", texto: "O rolo de etiquetas com preço e código de barras." },
  { tipo: "a4", nome: "Folha A4", texto: "Relatórios, carnê, ordem de serviço e o que mais sair em folha." },
];

export const NOME_DO_TIPO: Record<TipoDeImpressao, string> = { cupom: "Cupom", etiqueta: "Etiqueta", a4: "Folha A4" };

/**
 * A impressora que o app sugere para o tipo, olhando a lista (o mesmo palpite
 * da primeira abertura, em configuracao.js → sugerirPadroes):
 *   cupom    → a primeira térmica (a padrão do sistema, se for térmica);
 *   etiqueta → a primeira de etiqueta (idem);
 *   a4       → a padrão do sistema, se não for térmica, etiqueta nem PDF.
 */
export function sugestaoPara(tipo: TipoDeImpressao, lista: ImpressoraDoComputador[] | null | undefined): string | null {
  const imps = Array.isArray(lista) ? lista : [];
  const primeiro = (f: (i: ImpressoraDoComputador) => boolean): string | null => {
    const padrao = imps.find((i) => i.padrao && f(i));
    const achada = padrao || imps.find(f);
    return achada ? achada.nome : null;
  };
  if (tipo === "cupom") return primeiro((i) => i.ehTermica);
  if (tipo === "etiqueta") return primeiro((i) => i.ehEtiqueta);
  const p = imps.find((i) => i.padrao);
  return p && !p.ehTermica && !p.ehEtiqueta && !p.ehVirtual ? p.nome : null;
}

/** A impressora da gaveta: a escolhida, ou (vazio) a do cupom. Mesma regra de gaveta.js → enviarRaw. */
export function impressoraDaGaveta(c: ConfiguracaoDaImpressao | null | undefined): string | null {
  if (!c) return null;
  return c.gaveta.impressora || c.impressoras.cupom || null;
}

/** Para que esta impressora está sendo usada neste computador: ["Cupom", "Gaveta"]. */
export function usosDaImpressora(nome: string, c: ConfiguracaoDaImpressao | null | undefined): string[] {
  if (!c) return [];
  const usos: string[] = [];
  TIPOS_DO_COMPUTADOR.forEach(({ tipo, nome: rotulo }) => { if (c.impressoras[tipo] === nome) usos.push(rotulo); });
  if (c.gaveta.ligada && !c.gaveta.rede && impressoraDaGaveta(c) === nome) usos.push("Gaveta");
  return usos;
}

export type TomDaSituacao = "ok" | "erro" | "neutro";

/** "Pronta" / "Desligada ou desconectada" / "Sem informação". */
export function textoDaSituacao(i: Pick<ImpressoraDoComputador, "status">): { texto: string; tom: TomDaSituacao } {
  if (i.status === "pronta") return { texto: "Pronta", tom: "ok" };
  if (i.status === "offline") return { texto: "Desligada ou desconectada", tom: "erro" };
  return { texto: "Sem informação da situação", tom: "neutro" };
}

/** O que dizer quando o teste deu certo. */
export const TESTE_OK: Record<TipoDeImpressao, string> = {
  cupom: "Mandamos o teste. Confira se o cupom saiu inteiro, sem cortar dos lados.",
  etiqueta: "Mandamos o teste. Confira se saiu certinho dentro da etiqueta.",
  a4: "Mandamos o teste. Confira a folha na impressora.",
};

export const GAVETA_OK = "Mandamos abrir. Se a gaveta não abriu, troque o pino em Avançado e teste de novo.";

/** O que deu errado e o que fazer, em português de balcão. */
const ERRO_DO_TESTE: Record<CodigoDaImpressao, string> = {
  SEM_IMPRESSORA: "Escolha uma impressora acima antes de testar.",
  IMPRESSORA_NAO_ENCONTRADA: "Essa impressora não está mais neste computador. Confira o cabo USB, toque em Procurar de novo ou escolha outra.",
  IMPRESSORA_OFFLINE: "A impressora está desligada ou desconectada. Ligue a impressora e confira o cabo USB.",
  TEMPO_ESGOTADO: "A impressora não respondeu. Confira se ela está ligada, com papel e com a tampa fechada, e tente de novo.",
  PEDIDO_INVALIDO: "Não deu para montar o teste. Feche e abra o app da Aura e tente de novo.",
  GAVETA_DESLIGADA: "Ligue a opção da gaveta acima para testar.",
  FALHOU: "Não saiu. Confira o papel e o cabo USB e tente de novo. Se continuar, desligue e ligue a impressora.",
};

const ERRO_DA_GAVETA: Partial<Record<CodigoDaImpressao, string>> = {
  SEM_IMPRESSORA: "Escolha a impressora do cupom (ou a da gaveta) antes de testar.",
  IMPRESSORA_NAO_ENCONTRADA: "A impressora da gaveta não está mais neste computador. Confira o cabo USB ou escolha outra.",
  IMPRESSORA_OFFLINE: "A impressora da gaveta está desligada ou desconectada. Ligue a impressora e confira o cabo USB.",
  FALHOU: "A gaveta não abriu. Confira o cabo da gaveta na impressora e tente o outro pino em Avançado.",
};

export type Retorno = { ok: boolean; texto: string };

/** Resultado do "Imprimir teste" → frase para a tela. */
export function retornoDoTeste(tipo: TipoDeImpressao, r: ResultadoDaImpressao | null | undefined): Retorno {
  if (r && r.ok) return { ok: true, texto: TESTE_OK[tipo] };
  const codigo = r && r.ok === false ? r.codigo : "FALHOU";
  return { ok: false, texto: ERRO_DO_TESTE[codigo] || ERRO_DO_TESTE.FALHOU };
}

/** Resultado do "Testar gaveta" → frase para a tela. */
export function retornoDaGaveta(r: ResultadoDaImpressao | null | undefined): Retorno {
  if (r && r.ok) return { ok: true, texto: GAVETA_OK };
  const codigo = r && r.ok === false ? r.codigo : "FALHOU";
  return { ok: false, texto: ERRO_DA_GAVETA[codigo] || ERRO_DO_TESTE[codigo] || ERRO_DO_TESTE.FALHOU };
}

// ── O aviso no Caixa (primeira vez no app para PC) ──────────────────
const CHAVE_DO_AVISO = "aura:desktop:aviso-impressora-do-cupom";

/** A pessoa fechou o aviso "Escolha a impressora do cupom" neste computador. */
export function avisoDaImpressoraDispensado(): boolean {
  try { return typeof localStorage !== "undefined" && localStorage.getItem(CHAVE_DO_AVISO) === "1"; } catch { return false; }
}

export function dispensarAvisoDaImpressora(): void {
  try { if (typeof localStorage !== "undefined") localStorage.setItem(CHAVE_DO_AVISO, "1"); } catch { /* só não lembra */ }
}

/** Onde mora o bloco: Configurações › Impressão e etiquetas, já no "Neste computador". */
export const ROTA_DAS_IMPRESSORAS = "/configuracoes/impressao?foco=impressoras-deste-computador";

/**
 * Junta as mudanças sobre a configuração na tela, antes da volta do app
 * (a tela responde na hora). Quem grava de verdade é o processo principal
 * (configuracao.js → mesclar), que devolve a configuração final.
 */
export function mesclarNaTela(c: ConfiguracaoDaImpressao, m: MudancaDaImpressao): ConfiguracaoDaImpressao {
  return {
    ...c,
    impressoras: { ...c.impressoras, ...(m.impressoras || {}) },
    cupom: { ...c.cupom, ...(m.cupom || {}) },
    gaveta: { ...c.gaveta, ...(m.gaveta || {}) },
  };
}

export type MudancaDaImpressao = {
  impressoras?: Partial<ConfiguracaoDaImpressao["impressoras"]>;
  cupom?: Partial<ConfiguracaoDaImpressao["cupom"]>;
  gaveta?: Partial<ConfiguracaoDaImpressao["gaveta"]>;
};
