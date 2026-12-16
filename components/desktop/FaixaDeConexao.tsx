// ============================================================
// AURA. — Faixa de conexão no Caixa do app para PC (ap-32, 16/12/2026)
//
// Mockup v2 aprovado ("Caixa offline", parte 1 · Conexão no Caixa), no
// visual Vidro do site (tokens de components/screens/configuracoes/casca).
// Uma faixa fina no topo do Caixa:
//   - Online: quase some (texto apagado, ponto verde).
//   - Sem internet: pêssego (#f0bf9a, aprovado), "Pode continuar vendendo",
//     quantas vendas estão guardadas e desde quando.
//   - Enviando: azul, barra de progresso e "3 de 7".
// O estado vem de lib/offline/conexaoDoCaixa.ts (o motor alimenta). Fora do
// app para PC o motor não liga e a faixa não aparece.
// Nada aqui depende de passar o mouse (CLAUDE.md, regra 7).
// ============================================================
import React, { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import { ehDesktop } from "@/lib/desktop";
import { conexaoDoCaixa, textoDaFaixa, type EstadoDaConexao, type TipoDaConexao } from "@/lib/offline/conexaoDoCaixa";
import { useWaFontes } from "@/components/whatsapp/waVisual";
import { C, ESCURO, MONO, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";

// Cores do mockup (variáveis --warn, --sync, --okM, escuro e claro).
export const CORES_DA_FAIXA: Record<TipoDaConexao, { tinta: string; fundo: string; linha: string; ponto: string }> = ESCURO
  ? {
      online:   { tinta: C.ink3, fundo: "rgba(255,255,255,.04)", linha: "transparent", ponto: "#3f9d7a" },
      offline:  { tinta: "#f0bf9a", fundo: "rgba(240,191,154,.10)", linha: "rgba(240,191,154,.45)", ponto: "#f0bf9a" },
      enviando: { tinta: "#a9b8ff", fundo: "rgba(169,184,255,.12)", linha: "rgba(169,184,255,.35)", ponto: "#a9b8ff" },
    }
  : {
      online:   { tinta: C.ink3, fundo: "rgba(255,255,255,.6)", linha: "transparent", ponto: "#1f6b4f" },
      offline:  { tinta: "#8a4a1a", fundo: "rgba(138,74,26,.08)", linha: "rgba(138,74,26,.3)", ponto: "#8a4a1a" },
      enviando: { tinta: "#3445a8", fundo: "rgba(52,69,168,.08)", linha: "rgba(52,69,168,.3)", ponto: "#3445a8" },
    };

/** O estado da conexão do Caixa (null fora do app para PC ou antes da primeira notícia do motor). */
export function useConexaoDoCaixa(): EstadoDaConexao | null {
  const e = useSyncExternalStore(conexaoDoCaixa.assinar, conexaoDoCaixa.ler, conexaoDoCaixa.ler);
  return ehDesktop() ? e : null;
}

/** A faixa desenhada para um estado (separada para teste e para o print). */
export function FaixaDeConexaoVisual({ estado }: { estado: EstadoDaConexao }) {
  const cor = CORES_DA_FAIXA[estado.tipo];
  const t = textoDaFaixa(estado);
  const pct = estado.total > 0 ? Math.max(4, Math.round((estado.enviadas / estado.total) * 100)) : 0;
  return (
    <View
      testID={"faixa-conexao-" + estado.tipo}
      // Só "Sem internet" pede atenção; online e enviando são informação.
      {...({ role: "status", "aria-live": "polite" } as any)}
      style={{
        flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 12, rowGap: 6,
        paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1,
        borderColor: cor.linha, backgroundColor: cor.fundo, marginBottom: 8,
      } as any}
    >
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: cor.ponto }} />
      <Text style={tx(14, cor.tinta, "400", { flexShrink: 1, lineHeight: 20 })}>
        {estado.tipo === "online"
          ? t.titulo + " " + t.detalhe
          : <><Text style={{ fontWeight: "700" }}>{t.titulo}</Text>{" " + t.detalhe}</>}
      </Text>
      {estado.tipo === "enviando" || t.direita.length ? (
        <View style={{ marginLeft: "auto", flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 } as any}>
          {estado.tipo === "enviando" ? (
            <View
              testID="faixa-conexao-progresso"
              accessibilityRole="progressbar"
              {...({ "aria-valuemin": 0, "aria-valuemax": estado.total, "aria-valuenow": estado.enviadas } as any)}
              style={{ width: 90, height: 6, borderRadius: 99, backgroundColor: C.line2, overflow: "hidden" }}
            >
              <View style={{ width: (pct + "%") as any, height: "100%", backgroundColor: cor.tinta, ...(WEB ? { transition: "width .3s ease" } : null) } as any} />
            </View>
          ) : null}
          {t.direita.map((d) => (
            <Text key={d} style={{ fontFamily: MONO, fontSize: 12, letterSpacing: 0.72, color: cor.tinta, lineHeight: 18 }}>{d}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A faixa no topo do Caixa. Nada fora do app para PC. */
export function FaixaDeConexao() {
  useWaFontes();
  const estado = useConexaoDoCaixa();
  if (!estado) return null;
  return <FaixaDeConexaoVisual estado={estado} />;
}
