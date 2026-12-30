// ============================================================
// AURA. — Nota com cores e tamanhos: o código interno repetido (30/12/2026)
//
// O código interno (SKU) que a lojista dá ao produto novo não pode repetir
// o de outro produto novo da nota, nem o de um produto que a loja já tem.
// O servidor não confere (grava como vier), então a tela confere aqui: cada
// repetido vira um aviso no lugar do campo (ErroNoModelo com codigoInterno)
// e trava o "Dar entrada" (travaDosModelos).
// ============================================================
import { conflitosDeCodigo, type CodigoDoNovo, type ProdutoComCodigo } from "@/utils/codigoInterno";
import { esperaResposta } from "./resumir";
import { semAgruparEste } from "./vistaModelos";
import type { ConferenciaPorModelo, ErroNoModelo } from "./tipos";

const SEP = "\u0001";
const idDaCelula = (modeloId: string, corId: string | null, tamanho: string | null) => [modeloId, corId ?? "", tamanho ?? ""].join(SEP);

/** Os produtos novos que esta entrada cria, com o código interno de cada um. */
function codigosDosNovos(conf: ConferenciaPorModelo): CodigoDoNovo[] {
  const out: CodigoDoNovo[] = [];
  for (const m of conf.modelos) {
    if (m.foraDaEntrada || esperaResposta(m) || m.produtoId || (m.tipo !== "novo" && m.tipo !== "unico")) continue;
    const chegou = m.celulas.filter((c) => c.quantidade > 0);
    if (!chegou.length) continue;
    if (m.tipo === "novo" && semAgruparEste(m, conf.semAgrupar)) {
      for (const c of chegou) {
        const cor = c.corId ? m.cores.find((x) => x.id === c.corId)?.nome : null;
        out.push({ id: idDaCelula(m.id, c.corId, c.tamanho), codigo: c.codigoInterno, nome: [m.nome.trim() || m.nomeOriginal, cor, c.tamanho].filter(Boolean).join(" ") });
      }
    } else {
      out.push({ id: m.id, codigo: m.codigoInterno, nome: m.nome.trim() || m.nomeOriginal });
    }
  }
  return out;
}

/** Cada código interno repetido, no modelo (ou na peça, sem agrupar) em que está. */
export function errosDeCodigoInterno(conf: ConferenciaPorModelo | null, daLoja: ProdutoComCodigo[]): ErroNoModelo[] {
  if (!conf) return [];
  const conflitos = conflitosDeCodigo(codigosDosNovos(conf), daLoja);
  const out: ErroNoModelo[] = [];
  conflitos.forEach((texto, id) => {
    const partes = id.split(SEP);
    if (partes.length === 3) out.push({ modeloId: partes[0], corId: partes[1] || null, tamanho: partes[2] || null, texto, codigoInterno: true });
    else out.push({ modeloId: id, texto, codigoInterno: true });
  });
  return out;
}
