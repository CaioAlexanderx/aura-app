// ============================================================
// AURA. — app para PC (ap-24a): o que ESTE computador usa para imprimir.
// Sem electron aqui de propósito (testado pelo jest da raiz).
//
// Criado: 12/12/2026 (ap-24a, impressão direta; gaveta do ap-25)
//
// A configuração é do aparelho, não da loja: o caixa da frente tem a Elgin
// de cupom, o estoque tem a Argox de etiqueta. Fica num JSON na pasta de
// dados do app (app.getPath("userData")/impressao.json), gravado de forma
// atômica pelo index.js (arquivo temporário + rename).
//
//   impressoras: qual impressora sai cada tipo de papel. null = "ainda não
//                escolhida": a impressão volta para a janela de sempre
//                (SEM_IMPRESSORA), nunca vai para uma impressora errada.
//   cupom:       papel 80 ou 58 mm; cópias; ajuste da página
//                ("conteudo" = altura do cupom medida; "impressora" = o
//                tamanho padrão do driver, válvula para driver teimoso).
//   gaveta:      ap-25. Pulso ESC/POS pela impressora do cupom (ou outra),
//                ou por rede (IP:9100). abrirNaVendaEmDinheiro: o app chama
//                abrirGaveta() depois da venda em dinheiro.
//
// Leitura tolerante: arquivo velho, campo estranho ou JSON quebrado viram o
// padrão, campo a campo. Nunca derruba o app por causa de impressora.
// ============================================================
"use strict";

const VERSAO = 1;
const TIPOS = ["cupom", "etiqueta", "a4"];
const PAPEIS = [80, 58];
const MAX_COPIAS = 5;
const MAX_NOME = 256;

function configuracaoVazia() {
  return {
    versao: VERSAO,
    detectada: false, // true depois da sugestão automática da primeira vez
    impressoras: { cupom: null, etiqueta: null, a4: null },
    cupom: { papel: 80, copias: 1, ajuste: "conteudo" },
    gaveta: { ligada: false, impressora: null, rede: null, pino: 0, abrirNaVendaEmDinheiro: false },
  };
}

/** Nome de impressora aceitável, ou null. Sem caractere de controle. */
function nomeValido(v) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > MAX_NOME) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(t)) return null;
  return t;
}

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
const HOST = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*)$/i;

/** { host, porta } de uma impressora de rede, ou null. Porta padrão 9100. */
function redeValida(v) {
  if (!v || typeof v !== "object") return null;
  const host = typeof v.host === "string" ? v.host.trim() : "";
  if (!host || host.length > 253 || !HOST.test(host)) return null;
  // Só números e pontos tem de ser IPv4 de verdade (999.1.1.1 não).
  if (/^[\d.]+$/.test(host) && !IPV4.test(host)) return null;
  const porta = v.porta === undefined || v.porta === null || v.porta === "" ? 9100 : Number(v.porta);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) return null;
  return { host, porta };
}

function inteiroEntre(v, min, max, padrao) {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : padrao;
}

/**
 * Junta `entrada` sobre `base`, campo a campo, descartando o que não vale.
 * Serve para a leitura do arquivo (base = vazia) e para o salvar da tela
 * (base = a atual, entrada = só o que mudou).
 */
function mesclar(base, entrada) {
  const b = base && typeof base === "object" ? base : configuracaoVazia();
  const e = entrada && typeof entrada === "object" ? entrada : {};
  const r = configuracaoVazia();

  r.detectada = typeof e.detectada === "boolean" ? e.detectada : !!b.detectada;

  const bi = b.impressoras || {};
  const ei = e.impressoras && typeof e.impressoras === "object" ? e.impressoras : {};
  for (const tipo of TIPOS) {
    // null limpa; nome válido troca; valor inválido mantém o que já estava.
    if (Object.prototype.hasOwnProperty.call(ei, tipo)) r.impressoras[tipo] = ei[tipo] === null ? null : nomeValido(ei[tipo]) || nomeValido(bi[tipo]);
    else r.impressoras[tipo] = nomeValido(bi[tipo]);
  }

  const bc = b.cupom || {};
  const ec = e.cupom && typeof e.cupom === "object" ? e.cupom : {};
  const papel = ec.papel !== undefined ? Number(ec.papel) : Number(bc.papel);
  r.cupom.papel = PAPEIS.indexOf(papel) !== -1 ? papel : PAPEIS.indexOf(Number(bc.papel)) !== -1 ? Number(bc.papel) : 80;
  r.cupom.copias = inteiroEntre(ec.copias !== undefined ? ec.copias : bc.copias, 1, MAX_COPIAS, inteiroEntre(bc.copias, 1, MAX_COPIAS, 1));
  const ajuste = ec.ajuste !== undefined ? ec.ajuste : bc.ajuste;
  r.cupom.ajuste = ajuste === "impressora" ? "impressora" : "conteudo";

  const bg = b.gaveta || {};
  const eg = e.gaveta && typeof e.gaveta === "object" ? e.gaveta : {};
  const tem = (k) => Object.prototype.hasOwnProperty.call(eg, k);
  r.gaveta.ligada = typeof eg.ligada === "boolean" ? eg.ligada : !!bg.ligada;
  r.gaveta.impressora = tem("impressora") ? (eg.impressora === null ? null : nomeValido(eg.impressora) || nomeValido(bg.impressora)) : nomeValido(bg.impressora);
  r.gaveta.rede = tem("rede") ? (eg.rede === null ? null : redeValida(eg.rede) || redeValida(bg.rede)) : redeValida(bg.rede);
  r.gaveta.pino = inteiroEntre(tem("pino") ? eg.pino : bg.pino, 0, 1, inteiroEntre(bg.pino, 0, 1, 0));
  r.gaveta.abrirNaVendaEmDinheiro = typeof eg.abrirNaVendaEmDinheiro === "boolean" ? eg.abrirNaVendaEmDinheiro : !!bg.abrirNaVendaEmDinheiro;
  return r;
}

/** Texto do arquivo → configuração. Arquivo ausente/quebrado = vazia. */
function lerTexto(textoDoArquivo) {
  if (typeof textoDoArquivo !== "string" || !textoDoArquivo.trim()) return configuracaoVazia();
  let dados;
  try { dados = JSON.parse(textoDoArquivo); } catch { return configuracaoVazia(); }
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) return configuracaoVazia();
  // Versão futura (app foi rebaixado): lê o que entende, campo a campo.
  return mesclar(configuracaoVazia(), dados);
}

function paraTexto(config) {
  return JSON.stringify(mesclar(configuracaoVazia(), config), null, 2) + "\n";
}

/**
 * Primeira vez neste computador: sugere sozinho.
 *   cupom    → a primeira térmica (a padrão do sistema, se for térmica);
 *   etiqueta → a primeira de etiqueta;
 *   a4       → a padrão do sistema, se não for térmica, etiqueta nem PDF.
 * Só preenche o que está vazio; roda uma vez (detectada = true), para não
 * desfazer a escolha do lojista que limpou um campo de propósito.
 * Gaveta nunca liga sozinha (abrir gaveta sem pedir é susto no balcão).
 */
function sugerirPadroes(config, lista) {
  const c = mesclar(configuracaoVazia(), config);
  if (c.detectada) return c;
  const imps = Array.isArray(lista) ? lista : [];
  const primeiro = (f) => {
    const padrao = imps.find((i) => i.padrao && f(i));
    return (padrao || imps.find(f) || {}).nome || null;
  };
  if (!c.impressoras.cupom) c.impressoras.cupom = primeiro((i) => i.ehTermica);
  if (!c.impressoras.etiqueta) c.impressoras.etiqueta = primeiro((i) => i.ehEtiqueta);
  if (!c.impressoras.a4) {
    const p = imps.find((i) => i.padrao);
    c.impressoras.a4 = p && !p.ehTermica && !p.ehEtiqueta && !p.ehVirtual ? p.nome : null;
  }
  if (/\b58\s?mm\b|pos-?58/i.test(c.impressoras.cupom || "")) c.cupom.papel = 58;
  // Lista vazia (spooler ainda subindo): tenta de novo na próxima abertura.
  c.detectada = imps.length > 0;
  return c;
}

module.exports = {
  VERSAO,
  TIPOS,
  PAPEIS,
  MAX_COPIAS,
  configuracaoVazia,
  nomeValido,
  redeValida,
  mesclar,
  lerTexto,
  paraTexto,
  sugerirPadroes,
};
