// ============================================================
// AURA. — app para PC (ap-24a): as impressoras do computador, num formato só.
// Sem electron aqui de propósito: o jest da raiz testa este módulo direto
// (__tests__/desktop/impressao.test.ts). O index.js só junta as peças.
//
// Criado: 12/12/2026 (ap-24a, impressão direta)
//
// O Electron 45 devolve { name, displayName, description, options } e mais
// nada: o "isDefault" e o "status" saíram da API. Por isso:
//   - padrão do sistema: Windows pelo Win32_Printer (PowerShell, ver
//     comandoDoWindows), Mac/Linux pelo "lpstat -d";
//   - situação: Windows pelo WorkOffline/PrinterStatus do Win32_Printer;
//     Mac/Linux pelo "printer-state" do CUPS que vem em options.
// Tudo isso é "melhor esforço": sem a informação, a situação fica
// "desconhecida" e a impressão segue (nunca barramos por achismo).
//
// Térmica e etiqueta são palpites pelo nome e pelo driver. Servem para
// sugerir a impressora certa na primeira vez que o app abre; o lojista
// troca na tela de Impressão quando o palpite errar.
// ============================================================
"use strict";

// Marcas e modelos de impressora de cupom (bobina 80 ou 58 mm) vendidas no
// Brasil, e os nomes que os drivers genéricos costumam ter.
const PISTAS_TERMICA = [
  /\belgin\b(?!.*\bl4[0-9])/i, // Elgin i7, i9, VOX... (L42 é etiqueta)
  /bematech/i, /\bmp-?\s?[0-9]{4}/i, // Bematech MP-4200, MP-2800
  /epson\s*tm[-\s]?/i, /\btm-?t[0-9]{2}/i,
  /daruma/i, /\bdr-?[0-9]{3}/i,
  /\btanca\b/i, /\bsweda\b/i, /\bknup\b/i, /\bcontrol\s?id\b/i, /\bgertec\b/i,
  /\bjetway\b/i, /\bxprinter\b/i, /\bpos-?(58|80)\b/i, /\b(80|58)\s?mm\b/i,
  /\bpos\b/i, /\bt[eé]rmica\b/i, /\bthermal\b/i, /\breceipt\b/i, /\bcupom\b/i,
  /generic\s*\/?\s*text\s*only/i, /gen[eé]rica\s*\/?\s*somente\s*texto/i,
];

// Impressoras de etiqueta (rolo de etiqueta adesiva).
const PISTAS_ETIQUETA = [
  /\bzebra\b/i, /\bzdesigner\b/i, /\bz[dt][0-9]{3}/i, /\bgk4[0-9]{2}/i, /\bgc4[0-9]{2}/i,
  /\bargox\b/i, /\bos-?2[0-9]{2}/i,
  /\belgin\s*l4[0-9]/i, /\bl42\s*(pro|dt)?\b/i,
  /\btsc\b/i, /\bttp-?[0-9]{3}/i, /\bgodex\b/i, /\bdatamax\b/i, /\bhoneywell\b/i,
  /\bbrother\s*ql/i, /\bdymo\b/i, /\brollo\b/i, /\bniimbot\b/i,
  /\blabel\b/i, /\betiqueta/i,
];

// Impressoras "de mentira" (salvam arquivo): nunca viram sugestão.
const PISTAS_VIRTUAL = [
  /microsoft\s*print\s*to\s*pdf/i, /microsoft\s*xps/i, /onenote/i, /\bfax\b/i,
  /\bpdf\b/i, /send\s*to/i, /enviar\s*para/i,
];

function texto(v) {
  return typeof v === "string" ? v : "";
}

/** Tudo que ajuda a adivinhar o tipo: nomes, descrição e o driver. */
function textoDaImpressora(info) {
  const o = (info && info.options) || {};
  return [
    texto(info && info.name), texto(info && info.displayName), texto(info && info.description),
    texto(o["printer-make-and-model"]), texto(o["printer-info"]), texto(o.system_driverinfo),
  ].join(" | ");
}

function bate(pistas, t) {
  return pistas.some((p) => p.test(t));
}

/** { ehTermica, ehEtiqueta, ehVirtual }. Etiqueta ganha de térmica (Elgin L42). */
function classificar(info) {
  // "Elgin_i9_80mm" (nome de fila do CUPS): _ e - viram espaço para o \b pegar.
  const t = textoDaImpressora(info).replace(/[_-]+/g, " ");
  // Virtual só pelo nome: driver de térmica às vezes cita "PDF" na descrição.
  const nomes = (texto(info && info.name) + " | " + texto(info && info.displayName)).replace(/[_-]+/g, " ");
  const ehVirtual = bate(PISTAS_VIRTUAL, nomes);
  const ehEtiqueta = !ehVirtual && bate(PISTAS_ETIQUETA, t);
  const ehTermica = !ehVirtual && !ehEtiqueta && bate(PISTAS_TERMICA, t);
  return { ehTermica, ehEtiqueta, ehVirtual };
}

// CUPS: printer-state 3 = livre, 4 = imprimindo, 5 = parada.
function situacaoDoCups(options) {
  const estado = String((options && options["printer-state"]) || "");
  if (estado === "3" || estado === "4") return "pronta";
  if (estado === "5") return "offline";
  return "desconhecida";
}

/**
 * Windows (Win32_Printer): WorkOffline=true, ou PrinterStatus 7 (offline).
 * PrinterStatus: 1 outro, 2 desconhecido, 3 livre, 4 imprimindo, 5
 * aquecendo, 6 parado, 7 offline.
 */
function situacaoDoWindows(extra) {
  if (!extra) return "desconhecida";
  if (extra.WorkOffline === true || Number(extra.PrinterStatus) === 7) return "offline";
  const st = Number(extra.PrinterStatus);
  if (st === 3 || st === 4 || st === 5) return "pronta";
  return "desconhecida";
}

/**
 * A lista do Electron no formato do app.
 * @param {Array} infos       webContents.getPrintersAsync()
 * @param {{ padrao?: string|null, windows?: Object<string, {WorkOffline?:boolean, PrinterStatus?:number}> }} [extras]
 * @returns {Array<{nome, nomeExibicao, padrao, status, ehTermica, ehEtiqueta, ehVirtual}>}
 */
function normalizarLista(infos, extras) {
  const ex = extras || {};
  const vistos = new Set();
  const lista = [];
  for (const info of Array.isArray(infos) ? infos : []) {
    const nome = texto(info && info.name).trim();
    if (!nome || vistos.has(nome)) continue;
    vistos.add(nome);
    const doWindows = ex.windows ? ex.windows[nome] : null;
    const status = doWindows ? situacaoDoWindows(doWindows) : situacaoDoCups(info.options);
    lista.push({
      nome,
      nomeExibicao: texto(info.displayName).trim() || nome,
      padrao: !!ex.padrao && ex.padrao === nome,
      status,
      ...classificar(info),
    });
  }
  // A padrão primeiro, depois em ordem alfabética: a lista da tela fica estável.
  lista.sort((a, b) => (a.padrao === b.padrao ? a.nomeExibicao.localeCompare(b.nomeExibicao, "pt-BR") : a.padrao ? -1 : 1));
  return lista;
}

// Uma chamada de PowerShell, sem nada do usuário dentro: lista nome, padrão
// e situação de todas as impressoras.
const SCRIPT_DA_LISTA_WINDOWS =
  "$ErrorActionPreference='Stop';" +
  "[Console]::OutputEncoding=[Text.Encoding]::UTF8;" +
  "Get-CimInstance -ClassName Win32_Printer | Select-Object Name,Default,WorkOffline,PrinterStatus | ConvertTo-Json -Compress";

/** Lê a saída do SCRIPT_DA_LISTA_WINDOWS. Tolerante: saída ruim = sem extras. */
function lerListaDoWindows(saida) {
  let dados;
  try { dados = JSON.parse(String(saida || "").trim() || "null"); } catch { return { padrao: null, windows: {} }; }
  const itens = Array.isArray(dados) ? dados : dados && typeof dados === "object" ? [dados] : [];
  const windows = {};
  let padrao = null;
  for (const it of itens) {
    const nome = it && typeof it.Name === "string" ? it.Name : "";
    if (!nome) continue;
    windows[nome] = { WorkOffline: it.WorkOffline === true, PrinterStatus: Number(it.PrinterStatus) || 0 };
    if (it.Default === true && !padrao) padrao = nome;
  }
  return { padrao, windows };
}

/** "lpstat -d": "system default destination: Elgin_i9" (ou em português). */
function lerPadraoDoLpstat(saida) {
  const linha = String(saida || "").split(/\r?\n/).find((l) => /:\s*\S/.test(l) && /(default|padr)/i.test(l));
  if (!linha) return null;
  const nome = linha.slice(linha.lastIndexOf(":") + 1).trim();
  return nome || null;
}

module.exports = {
  classificar,
  normalizarLista,
  situacaoDoCups,
  situacaoDoWindows,
  SCRIPT_DA_LISTA_WINDOWS,
  lerListaDoWindows,
  lerPadraoDoLpstat,
};
