// ============================================================
// RespostasDaAura — a aba "Respostas da Aura" do WhatsApp (artboard RespostaAuto, contrato E4)
//
// Quando a cliente escreve, a Aura responde na hora o que está no sistema: parcelas, Pix, comprovante e horário.
// O resto fica para a lojista. Quatro opções com interruptor, o cartão do crediário e a conversa de exemplo.
//
//   - O interruptor muda na hora (otimista); o servidor confirma. Se recusar, volta e a frase dele aparece na opção.
//   - Opção indisponível mostra o motivo e não liga. Horário indisponível (sem horário no Canal digital) some.
//   - O horário mostra o texto exato que a cliente vai ler, com o link para mudar no Canal digital.
//   - Teclado: Tab chega no interruptor, Espaço e Enter ligam e desligam (role switch, aria-checked).
// O retrato mora em stores/waRespostasAura (a tela monta duas vezes e nada se perde).
// ============================================================
import React from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { Lnk, Pilula, Superficie, Meta, V, t } from "@/components/whatsapp/waVidro";
import { ESCURO } from "@/components/whatsapp/waVisual";
import { FOCO, useFocoVisivel, web } from "../conversasUi";
import { CHAVES_RESPOSTA, type ChaveResposta, type OpcaoResposta } from "@/services/respostasAuraApi";
import { lerRespostas, mudarOpcao, useWaRespostasAura, useWaRespostasAuraStore } from "@/stores/waRespostasAura";
import { ExemploDaConversa } from "./ExemploDaConversa";

const TEXTOS: Record<ChaveResposta, { titulo: string; exemplo: string; descricao: string }> = {
  parcelas: { titulo: "Parcelas em aberto", exemplo: "\"quanto eu devo?\", \"minha parcela\"", descricao: "manda as parcelas, os valores e as datas" },
  pix: { titulo: "Pix da parcela", exemplo: "\"me manda o pix\"", descricao: "manda o Pix da parcela mais antiga, com o botão de copiar" },
  comprovante: { titulo: "Comprovante da compra", exemplo: "\"meu comprovante\"", descricao: "manda o cupom da última compra" },
  horario: { titulo: "Horário e endereço", exemplo: "\"que horas abre?\"", descricao: "manda o horário e o endereço do cadastro" },
};

const TEXTO_CREDIARIO = "Só responde se o telefone for o do cadastro da cliente. Se não for, a conversa fica marcada para você.";

const SW = ESCURO
  ? { on: "rgba(167,139,250,.55)", onLinha: "rgba(196,181,253,.7)", off: "rgba(255,255,255,.12)", offLinha: "rgba(255,255,255,.28)", knobOff: "#cfc7ef", knobOn: "#ffffff" }
  : { on: "#7c3aed", onLinha: "#6d28d9", off: "rgba(24,23,43,.12)", offLinha: "rgba(24,23,43,.55)", knobOff: "#ffffff", knobOn: "#ffffff" };

/** Interruptor 52x30 do artboard, com a área de toque de 44 px de altura. */
export function Interruptor({ ligado, desabilitado, rotulo, testID, onAlternar }: {
  ligado: boolean; desabilitado: boolean; rotulo: string; testID: string; onAlternar: () => void;
}) {
  return (
    <Pressable
      testID={testID} accessibilityRole="switch" accessibilityLabel={rotulo}
      accessibilityState={{ checked: ligado, disabled: desabilitado }}
      {...({ "aria-checked": ligado, "aria-disabled": desabilitado || undefined, onKeyDown: (e: any) => {
        if (e?.key === " " || e?.key === "Enter") { e.preventDefault?.(); e.stopPropagation?.(); if (!desabilitado) onAlternar(); }
      } } as any)}
      onPress={desabilitado ? undefined : onAlternar}
      style={[{ flexShrink: 0, width: 56, height: 44, alignItems: "flex-end", justifyContent: "center", opacity: desabilitado ? 0.55 : 1 }, web({ cursor: desabilitado ? "not-allowed" : "pointer" })]}
    >
      <View style={{ width: 52, height: 30, borderRadius: 999, borderWidth: 1, backgroundColor: ligado ? SW.on : SW.off, borderColor: ligado ? SW.onLinha : SW.offLinha }}>
        <View style={[{ position: "absolute", top: 3, left: ligado ? 25 : 3, width: 22, height: 22, borderRadius: 11, backgroundColor: ligado ? SW.knobOn : SW.knobOff }, web({ transition: "left .2s cubic-bezier(.2,.8,.2,1)", boxShadow: "0 1px 4px rgba(0,0,0,.35)" })]} />
      </View>
    </Pressable>
  );
}

function Opcao({ chave, op, aviso, onAlternar }: { chave: ChaveResposta; op: OpcaoResposta; aviso?: string; onAlternar: () => void }) {
  const x = TEXTOS[chave];
  const indisponivel = op.disponivel === false;
  const ligada = op.ligada === true && !indisponivel;
  const detalhe = chave === "horario" && typeof op.detalhe === "string" ? op.detalhe.trim() : "";
  return (
    <View
      testID={`resposta-opcao-${chave}`}
      style={{ gap: 10, paddingVertical: 12, paddingLeft: 16, paddingRight: 10, borderRadius: 20, borderWidth: 1, borderColor: ligada ? (ESCURO ? "rgba(196,181,253,.4)" : "rgba(109,40,217,.45)") : V.dryLine, backgroundColor: ligada ? (ESCURO ? "rgba(167,139,250,.1)" : "rgba(124,58,237,.08)") : V.fill }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={t(15.5, V.ink, "700", { lineHeight: 22 })} testID={`resposta-titulo-${chave}`}>{x.titulo}</Text>
          <Text style={t(13.5, V.ink2, "400", { lineHeight: 20 })}>{`${x.exemplo} · ${x.descricao}`}</Text>
        </View>
        <Interruptor
          ligado={ligada} desabilitado={indisponivel} rotulo={x.titulo} testID={`resposta-sw-${chave}`}
          onAlternar={onAlternar}
        />
      </View>
      {indisponivel && !!op.motivo && (op.motivo.includes("Canal digital") ? (
        <Pressable
          testID={`resposta-motivo-${chave}`} accessibilityRole="link" onPress={() => router.push("/canal" as any)}
          style={{ minHeight: 44, justifyContent: "center", paddingRight: 6 }}
        >
          <Text style={t(13.5, V.warn, "600", { lineHeight: 20 })}>
            {op.motivo.split("Canal digital")[0]}
            <Text style={{ textDecorationLine: "underline" }}>Canal digital</Text>
            {op.motivo.split("Canal digital").slice(1).join("Canal digital")}
          </Text>
        </Pressable>
      ) : (
        <Text testID={`resposta-motivo-${chave}`} style={t(13.5, V.warn, "600", { lineHeight: 20, paddingRight: 6 })}>{op.motivo}</Text>
      ))}
      {chave === "horario" && (
        <View style={{ gap: 2, paddingRight: 6 }}>
          {!!detalhe && (
            <View style={{ gap: 4, padding: 12, borderRadius: 14, backgroundColor: V.fill2 }}>
              <Text style={t(12, V.ink3, "600", { lineHeight: 16 })}>A cliente vai ler</Text>
              <Text testID="resposta-horario-texto" style={t(14, V.ink, "400", { lineHeight: 21 })}>{detalhe}</Text>
            </View>
          )}
          <Lnk onPress={() => router.push("/canal" as any)} testID="resposta-horario-mudar">Mudar no Canal digital</Lnk>
        </View>
      )}
      {!!aviso && <Text testID={`resposta-aviso-${chave}`} accessibilityRole="alert" style={t(13.5, V.bad, "600", { lineHeight: 20, paddingRight: 6 })}>{aviso}</Text>}
    </View>
  );
}

export function RespostasDaAura({ companyId, largo, lojaNome }: { companyId: string; largo: boolean; lojaNome?: string }) {
  useFocoVisivel();
  const { estado, dados, erro } = useWaRespostasAura(companyId, true);
  const aviso = useWaRespostasAuraStore((s) => s.aviso);

  if (estado === "nada" || estado === "carregando") {
    return (
      <View testID="respostas-carregando" style={{ paddingVertical: 40, alignItems: "center" }}>
        <ActivityIndicator size="small" color={V.acc} />
      </View>
    );
  }

  if (estado === "erro" || !dados) {
    const texto = erro?.status === 409 ? "As respostas da Aura estão sendo preparadas. Tente de novo daqui a pouco."
      : erro?.status === 403 ? (erro?.mensagem || "As respostas da Aura não estão disponíveis para esta conta.")
      : (erro?.mensagem || "Não consegui carregar as respostas da Aura agora.");
    return (
      <Superficie variante="glass" raio={30} padding={{ h: 24, v: 24 }} gap={14} testID="respostas-erro">
        <Text accessibilityRole="alert" style={t(17, V.ink, "700", { lineHeight: 24 })}>{texto}</Text>
        {erro?.status !== 403 && (
          <Pilula ligada onPress={() => { void lerRespostas(companyId, true); }} testID="respostas-tentar-de-novo"><Text style={t(14, V.onTxt, "600")}>Tentar de novo</Text></Pilula>
        )}
      </Superficie>
    );
  }

  // Horário indisponível (sem horário gravado no Canal digital) some; as outras ficam com o motivo.
  const chaves = CHAVES_RESPOSTA.filter((k) => !!dados.opcoes[k] && !(k === "horario" && dados.opcoes[k]!.disponivel === false));

  return (
    <View testID="respostas-aura" {...FOCO} style={{ flexDirection: largo ? "row" : "column", alignItems: largo ? "stretch" : "stretch", gap: 24, zIndex: 1 }}>
      <Superficie variante="glass" raio={30} padding={22} gap={12} style={largo ? { flexBasis: 560, flexGrow: 0, flexShrink: 0, width: 560 } : { width: "100%" }}>
        <Meta>O que a Aura responde sozinha</Meta>
        {chaves.map((k) => (
          <Opcao
            key={k} chave={k} op={dados.opcoes[k]!} aviso={aviso?.chave === k ? aviso.texto : undefined}
            onAlternar={() => { void mudarOpcao(companyId, k, !(dados.opcoes[k]!.ligada === true)); }}
          />
        ))}
        <View testID="respostas-cartao-crediario" style={{ gap: 6, padding: 16, paddingVertical: 14, borderRadius: 20, borderWidth: 1, borderColor: V.dryLine, backgroundColor: V.fill }}>
          <Text accessibilityRole="header" style={t(14.5, V.ink, "700", { lineHeight: 20 })}>Antes de mandar dado do crediário</Text>
          <Text style={t(13.5, V.ink2, "400", { lineHeight: 20 })}>{TEXTO_CREDIARIO}</Text>
        </View>
      </Superficie>
      <ExemploDaConversa largo={largo} loja={lojaNome} />
    </View>
  );
}
