// ============================================================
// ModelosLista — o texto que o cliente lê, por automática
//
// Cada modelo vem pronto. Se a lojista muda o texto, ele passa pela
// aprovação do WhatsApp (algumas horas); até lá vai o anterior. Esta
// lista mostra o estado (contrato do agente B): PRONTA, EM_APROVACAO
// (texto novo apagado e o atual valendo), NAO_APROVADA (com o motivo e o
// atual continuando) e AGUARDANDO_PADRAO (o texto da Aura ainda não foi
// aprovado pela Meta: a automática que o usa não liga).
// ============================================================
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Lnk, Selo, Superficie, V, t } from "./waVidro";
import { renderizar } from "./waMensagem";
import type { WaModeloRaw } from "@/services/waConfigApi";

/** O estado do modelo como a lojista lê: só o efeito (quando a versão dela começa a valer). Pronto não leva selo. */
export function rotuloEstadoModelo(estado: string | null | undefined): { texto: string; tom: "ok" | "warn" | "danger" } | null {
  switch (estado) {
    case "PRONTA": return null;
    case "EM_APROVACAO": return { texto: "Começa a valer em algumas horas", tom: "warn" };
    case "AGUARDANDO_PADRAO": return { texto: "Fica pronta em algumas horas", tom: "warn" };
    case "NAO_APROVADA": return { texto: "Precisa de um ajuste", tom: "danger" };
    // Estado desconhecido: não afirma que está pronta.
    default: return { texto: "Conferindo", tom: "warn" };
  }
}

/** Motivo numa linha simples: "O texto parece propaganda." */
function fraseDoMotivo(motivo: string | null | undefined): string {
  const m = String(motivo || "").trim().replace(/[.\s]+$/, "");
  return m ? `${m.charAt(0).toUpperCase()}${m.slice(1)}. ` : "";
}

/** Rodapé que a Aura põe em toda mensagem (o mesmo do servidor, RODAPE em modelos.js). */
export const RODAPE_DA_MENSAGEM = "Para não receber mais, responda SAIR.";
interface Props {
  automatica: string;
  modelos: WaModeloRaw[] | null;
  carregando: boolean;
  /** Abre o editor. Sem ela, a lista é só leitura. */
  onEditar?: (m: WaModeloRaw) => void;
  /** "Ficar com o da Aura": descarta o texto não aprovado. */
  onRestaurar?: (m: WaModeloRaw) => void;
  /** Só estes modelos (chaves). Sem ela, todos da automática. */
  chaves?: string[];
  /** Estados como no artboard Editor ("Aprovado" / "Em análise pelo WhatsApp"). */
  rotulosDoEditor?: boolean;
}

export function ModelosLista({ automatica, modelos, carregando, onEditar, onRestaurar, chaves, rotulosDoEditor }: Props) {
  if (!modelos) {
    return (
      <Text style={s.aviso} testID={`wa-modelos-${automatica}-indisponivel`}>
        {carregando ? "Carregando as mensagens…" : "Não consegui carregar as mensagens agora."}
      </Text>
    );
  }
  const lista = modelos.filter((m) => m && m.automatica === automatica && typeof m.texto_em_uso === "string" && (!chaves || chaves.includes(String(m.key))));
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }} testID={`wa-modelos-${automatica}`}>
      {lista.map((m) => {
        const est = rotuloEstadoModelo(m.estado);
        const emAprovacao = m.estado === "EM_APROVACAO";
        return (
          <Superficie key={m.key || m.titulo} variante="dry" raio={22} padding={{ h: 18, v: 16 }} gap={8} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 300 }}>
            <View style={{ gap: 8 }} testID={`wa-modelo-${m.key}`}>
              <View style={s.topo}>
                <Text style={t(15, V.ink, "700")}>{m.titulo}</Text>
                {!!est && !(emAprovacao && !!m.texto_novo) && <Selo texto={est.texto} tom={est.tom} testID={`wa-modelo-${m.key}-estado`} />}
              </View>
              {emAprovacao && !!m.texto_novo ? (
                <>
                  {/* Texto novo x texto de hoje: dois rótulos, nada de linha apagada. */}
                  <Text style={t(12, V.warn, "700")} testID={`wa-modelo-${m.key}-rotulo-novo`}>Começa a valer em algumas horas:</Text>
                  <Text style={t(14, V.ink2)} testID={`wa-modelo-${m.key}-texto-novo`}>{renderizar(String(m.texto_novo))}</Text>
                  <Text style={t(12, V.ink3, "700", { marginTop: 4 })} testID={`wa-modelo-${m.key}-rotulo-hoje`}>Até lá, vai este:</Text>
                  <Text style={t(14, V.ink2)} testID={`wa-modelo-${m.key}-texto`}>{renderizar(String(m.texto_em_uso))}</Text>
                </>
              ) : (
                <Text style={t(14, V.ink2)} testID={`wa-modelo-${m.key}-texto`}>{renderizar(String(m.texto_em_uso))}</Text>
              )}
              {rotulosDoEditor && (
                <>
                  <Text style={t(12, V.ink3)} testID={`wa-modelo-${m.key}-rodape`}>{RODAPE_DA_MENSAGEM}</Text>
                  {!!m.botoes && m.botoes.length > 0 && (
                    <Text style={t(12, V.ink3)} testID={`wa-modelo-${m.key}-botoes`}>{`Botão: ${m.botoes.map((b) => b.texto).join(" · ")}`}</Text>
                  )}
                </>
              )}
              {emAprovacao && !m.texto_novo && (
                <Text style={t(13, V.ink3)}>A sua versão começa a valer em algumas horas; a Aura avisa no sino. Até lá, vai este.</Text>
              )}
              {m.estado === "NAO_APROVADA" && (
                <Text style={t(13, V.bad)}>
                  {fraseDoMotivo(m.motivo)}O texto atual continua valendo.
                </Text>
              )}
              <View style={s.acoes}>
                {!!onEditar && !emAprovacao && m.estado !== "AGUARDANDO_PADRAO" && (
                  <Lnk onPress={() => onEditar(m)} testID={`wa-modelo-${m.key}-editar`} tour="wa.editar">
                    {m.estado === "NAO_APROVADA" ? "Ajustar para mim" : "Editar"}
                  </Lnk>
                )}
                {!!onRestaurar && m.estado === "NAO_APROVADA" && (
                  <Lnk onPress={() => onRestaurar(m)} testID={`wa-modelo-${m.key}-restaurar`}>Ficar com o da Aura</Lnk>
                )}
              </View>
            </View>
          </Superficie>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  aviso: { fontSize: 14, fontWeight: "600", color: V.warn, lineHeight: 20 },
  topo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  acoes: { flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
} as any);