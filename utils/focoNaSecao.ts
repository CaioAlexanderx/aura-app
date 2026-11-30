// ============================================================
// Foco numa seção de Configurações (18/10/2026, card p-19)
//
// /configuracoes?foco=<chave> abre Configurações já rolada até a seção
// marcada com a chave, com um destaque breve (spotlight + dica ancorada,
// CLAUDE.md armadilha 6). Nasceu só para o cartão "Indique e ganhe"
// (tq-11, app#1070); agora qualquer tela pode mandar a pessoa para uma
// seção: registre a chave aqui, marque a seção com
// {...tourTarget(alvoDaSecao(chave))} e leve para rotaDeConfiguracoesNaSecao(chave).
//
// Funções puras, sem React nem expo-router, para testar sem montar tela.
// ============================================================

import { AJUSTES } from "@/components/screens/configuracoes/casca/ajustes";

export const ROTA_CONFIGURACOES = "/configuracoes";
export const PARAM_FOCO = "foco";

export type SecaoComFoco = {
  chave: string;
  // Marcador data-tour da seção (utils/tourTarget).
  alvo: string;
  // Dica que aparece ancorada na seção.
  titulo: string;
  texto: string;
  // 29/11/2026 (Configurações em grupos): o grupo onde a seção mora. O início
  // (/configuracoes?foco=<chave>) manda para /configuracoes/<grupo>?foco=<chave>.
  grupo?: string;
};

// Uma entrada por seção que aceita foco. A chave vai na URL: minúsculas,
// sem acento nem espaço.
//
// As três primeiras já existiam antes dos grupos e seus alvos moram dentro dos
// componentes (links de e-mails já enviados e o banner do sino apontam para
// elas). As outras vêm do registro dos 35 ajustes da busca
// (components/screens/configuracoes/casca/ajustes.ts), com a mesma chave do
// ajuste e o alvo "configuracoes.<chave>".
const SECOES_ANTIGAS: Record<string, SecaoComFoco> = {
  indicacao: {
    chave: "indicacao",
    alvo: "configuracoes.indicacao",
    titulo: "Seu código de indicação fica aqui",
    texto: "Copie o código ou mande pelo WhatsApp para um lojista que você conhece.",
    grupo: "conta",
  },
  // 18/10/2026 (card p-36): "Desenho: ... · mudar" na aba Etiquetas do Estoque.
  "desenho-etiqueta": {
    chave: "desenho-etiqueta",
    alvo: "configuracoes.desenho-etiqueta",
    titulo: "Desenho da etiqueta",
    texto: "Toque em Clássico ou Editorial. Vale para as próximas impressões.",
    grupo: "impressao",
  },
  // 24/10/2026 (tq-89): "Ajustar meus e-mails" no rodapé dos e-mails da Aura
  // (Aura-backend#896) leva a /configuracoes?foco=emails&empresa=<id>.
  emails: {
    chave: "emails",
    alvo: "configuracoes.emails",
    titulo: "Seus e-mails da Aura",
    texto: "Escolha para onde vão os avisos, o dia do relatório e o que você quer receber.",
    grupo: "avisos",
  },
};

const SECOES_DOS_AJUSTES: Record<string, SecaoComFoco> = {};
AJUSTES.forEach((a) => {
  if (Object.prototype.hasOwnProperty.call(SECOES_ANTIGAS, a.id)) return;
  SECOES_DOS_AJUSTES[a.id] = { chave: a.id, alvo: "configuracoes." + a.id, titulo: a.nome, texto: a.dica, grupo: a.grupo };
});

export const SECOES_COM_FOCO: Record<string, SecaoComFoco> = { ...SECOES_ANTIGAS, ...SECOES_DOS_AJUSTES };

export function secaoRegistrada(chave: string): SecaoComFoco | null {
  return Object.prototype.hasOwnProperty.call(SECOES_COM_FOCO, chave) ? SECOES_COM_FOCO[chave] : null;
}

// Marcador para a seção usar com tourTarget. Chave fora do registro é erro
// de programação: falha alto em vez de marcar um alvo que ninguém procura.
export function alvoDaSecao(chave: string): string {
  const s = secaoRegistrada(chave);
  if (!s) throw new Error("Seção sem registro em SECOES_COM_FOCO: " + chave);
  return s.alvo;
}

export function rotaDeConfiguracoesNaSecao(chave: string): string {
  return ROTA_CONFIGURACOES + "?" + PARAM_FOCO + "=" + encodeURIComponent(chave);
}

// expo-router entrega o parâmetro como string, array ou undefined
// (e, por armadilha conhecida do setParams, a string "undefined").
export function focoDoParametro(raw: unknown): string | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v !== "string") return null;
  const t = v.trim().toLowerCase();
  if (!t || t === "undefined" || t === "null") return null;
  return t;
}

// Seção pedida pelo parâmetro, ou null (sem parâmetro, lixo ou chave que
// não existe). Devolve sempre o mesmo objeto do registro, então serve de
// dependência estável num useEffect.
export function secaoDoFoco(raw: unknown): SecaoComFoco | null {
  const chave = focoDoParametro(raw);
  return chave ? secaoRegistrada(chave) : null;
}
