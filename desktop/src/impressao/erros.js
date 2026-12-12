// ============================================================
// AURA. — app para PC (ap-24a): o que deu errado na impressão, em códigos.
// Sem electron aqui de propósito (testado pelo jest da raiz).
//
// Criado: 12/12/2026 (ap-24a, impressão direta)
//
// O painel decide pelo código (lib/impressaoDesktop.ts):
//   SEM_IMPRESSORA  → este computador ainda não escolheu impressora para o
//                     papel: volta para a janela de impressão de sempre.
//   o resto         → aviso claro na tela (toast), sem janela.
// A mensagem já vem pronta para o lojista, em português de balcão.
// ============================================================
"use strict";

const MENSAGENS = {
  SEM_IMPRESSORA: "Nenhuma impressora escolhida para este papel neste computador.",
  IMPRESSORA_NAO_ENCONTRADA: "A impressora escolhida não está mais neste computador. Confira em Configurações > Impressão.",
  IMPRESSORA_OFFLINE: "A impressora está desligada ou desconectada. Confira o cabo e se ela está ligada.",
  TEMPO_ESGOTADO: "A impressora demorou demais para responder. Confira se ela está ligada e tente de novo.",
  PEDIDO_INVALIDO: "Não deu para montar a impressão.",
  GAVETA_DESLIGADA: "A abertura da gaveta está desligada neste computador.",
  FALHOU: "A impressão falhou. Confira a impressora e tente de novo.",
};

const CODIGOS = Object.keys(MENSAGENS);

function erro(codigo, detalhe) {
  const c = MENSAGENS[codigo] ? codigo : "FALHOU";
  const r = { ok: false, codigo: c, mensagem: MENSAGENS[c] };
  if (detalhe) r.detalhe = String(detalhe).slice(0, 300);
  return r;
}

/**
 * failureReason do webContents.print → código. O Electron não padroniza o
 * texto ("Invalid deviceName provided", "Print job canceled", "Print job
 * failed", "Invalid printer settings"...), então olhamos as palavras.
 */
function erroDoPrint(failureReason) {
  const t = String(failureReason || "");
  if (/device\s*name|no\s+printer|printer.*not\s+found|unknown\s+printer/i.test(t)) return erro("IMPRESSORA_NAO_ENCONTRADA", t);
  if (/offline|not\s+(available|connected|responding)/i.test(t)) return erro("IMPRESSORA_OFFLINE", t);
  return erro("FALHOU", t || "sem motivo informado");
}

module.exports = { MENSAGENS, CODIGOS, erro, erroDoPrint };
