// ============================================================
// WhatsApp · Conversas — contador das respostas do mês pela Aura (Contador.dc.html).
//
// "Respostas em novembro  312 de 1.000" com a barra, no topo das Conversas (desktop) e
// no cabeçalho da conversa (celular). Três estados, vindos do servidor (`nivel`):
//   normal  só o número e a barra, nenhum aviso;
//   perto   (900 a 979) o número e a barra em âmbar; a faixa "Faltam N respostas…" é a
//           FaixaPertoDoLimite, uma vez por mês e loja;
//   limite  (980) a barra cheia; o campo de mensagem vira "Responder pelo celular".
// Sem retrato do servidor (backend antigo, dojô, equipe, sem número) nada aparece.
// ============================================================
import { View } from "react-native";
import type { Respostas } from "@/stores/waRespostas";
import { K, Tx, superficie, web } from "./conversasUi";

const AMBAR = "rgba(252,211,77,.4)";

/** "1.000", "312": pontos de milhar do pt-BR sem depender do Intl do ambiente. */
export function milhar(n: number): string {
  return String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function rotuloDoMes(r: Respostas): string {
  return r.mes_nome ? `Respostas em ${r.mes_nome}` : "Respostas no mês";
}

/** No limite não há número: o rótulo diz "limite do mês". */
export function textoDoContador(r: Respostas): string {
  return r.nivel === "limite" ? "limite do mês" : `${milhar(r.usadas)} de ${milhar(r.limite)}`;
}

/** A fração da barra: cheia no freio (980), que é onde a Aura para de responder. */
export function fracaoDoContador(r: Respostas): number {
  const base = r.freio > 0 ? r.freio : r.limite;
  return Math.max(0, Math.min(1, r.usadas / base));
}

function Barra({ r, altura, largura }: { r: Respostas; altura: number; largura?: number }) {
  const perto = r.nivel === "perto";
  const cheia = r.nivel === "limite";
  return (
    <View style={{ height: altura, width: largura as any, borderRadius: 999, backgroundColor: K.trilho, overflow: "hidden" }}>
      <View style={[
        { width: `${fracaoDoContador(r) * 100}%`, height: "100%", borderRadius: 999, backgroundColor: perto ? "#fcd34d" : cheia ? K.ink3 : "#a78bfa" },
        web({ backgroundImage: perto ? "linear-gradient(90deg,#fcd34d,#fde68a)" : cheia ? "none" : "linear-gradient(90deg,#a78bfa,#f3efff)" }),
      ]} />
    </View>
  );
}

/** O contador do topo (desktop): pílula seca de 50 px, rótulo e número em cima, barra de 6 px embaixo. */
export function ContadorRespostas({ respostas: r }: { respostas: Respostas | null | undefined }) {
  if (!r || !r.conta) return null;
  const perto = r.nivel === "perto";
  return (
    <View testID="hub-contador" accessibilityRole="image"
      accessibilityLabel={r.nivel === "limite" ? `Respostas em ${r.mes_nome || "este mês"}: limite do mês` : `${textoDoContador(r)} respostas em ${r.mes_nome || "este mês"}`}
      style={[superficie.seca(999), { flexDirection: "row", alignItems: "center", minHeight: 50, paddingVertical: 7, paddingHorizontal: 18 }, perto ? { borderColor: AMBAR } : null]}>
      <View style={{ minWidth: 200, gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
          <Tx style={{ fontSize: 13, lineHeight: 17, color: K.ink2 }}>{r.nivel === "limite" ? `${rotuloDoMes(r)} · limite do mês` : rotuloDoMes(r)}</Tx>
          {r.nivel !== "limite" && <Tx testID="hub-contador-numero" style={{ fontSize: 13, lineHeight: 17, fontWeight: "700", color: perto ? K.warn : K.ink }}>{textoDoContador(r)}</Tx>}
        </View>
        <Barra r={r} altura={6} />
      </View>
    </View>
  );
}

/** O contador do cabeçalho da conversa no celular: barra de 58 px e "312 de 1.000" embaixo. */
export function ContadorCompacto({ respostas: r }: { respostas: Respostas | null | undefined }) {
  if (!r || !r.conta) return null;
  return (
    <View testID="hub-contador-compacto" accessibilityRole="image"
      accessibilityLabel={r.nivel === "limite" ? `Respostas em ${r.mes_nome || "este mês"}: limite do mês` : `${textoDoContador(r)} respostas em ${r.mes_nome || "este mês"}`}
      style={{ alignItems: "flex-end", gap: 4, paddingRight: 6 }}>
      <Barra r={r} altura={5} largura={58} />
      <Tx style={{ fontSize: 12, lineHeight: 16, color: r.nivel === "perto" ? K.warn : K.ink2 }}>{textoDoContador(r)}</Tx>
    </View>
  );
}

/** "Faltam 88 respostas pela Aura em novembro. Depois delas, responda pelo WhatsApp do celular até o dia 1º." */
export function textoPertoDoLimite(r: Respostas): string {
  const n = r.restantes;
  const mes = r.mes_nome || "este mês";
  return `${n === 1 ? "Falta 1 resposta" : `Faltam ${milhar(n)} respostas`} pela Aura em ${mes}. Depois delas, responda pelo WhatsApp do celular até o dia 1º.`;
}

/** Chave do "já vi" da faixa: uma vez por mês e loja. */
export function chaveDaFaixa(companyId: string, r: Respostas): string {
  return `respostas:${companyId}:${r.mes || r.mes_nome || "mes"}`;
}
