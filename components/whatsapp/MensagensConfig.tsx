// ============================================================
// MensagensConfig — Configurações > Mensagens (artboard Editor)
//
// Modelos: as mensagens das três automáticas (Aniversário, Crediário, Venda+), cada uma com o
// texto e, quando há versão nova, o efeito ("Começa a valer em algumas horas"); Editar abre o Editor no lugar
// do grupo. Enviadas: o que já saiu, em português simples; recarrega sozinha ao abrir.
// ============================================================
import React, { useEffect, useMemo } from "react";
import { View, Text } from "react-native";
import type { WaOutboxItem } from "@/services/waApi";
import { useWaModelos } from "@/hooks/useWaAutomatica";
import { Secao } from "./configUi";
import { ModelosEditaveis } from "./ModelosEditaveis";
import { linhasEnviadas } from "./waEnviadas";
import { Selo, Superficie, V, t } from "./waVidro";

interface Props {
  companyId: string;
  lojaNome: string;
  outbox: WaOutboxItem[];
  outboxLoading: boolean;
  outboxNotConnected: boolean;
  outboxError: string | null;
  reloadOutbox: () => void;
}

/** O modelo do Crediário que vende (os outros cobram). */
export const CHAVE_CREDIARIO_VENDER = "cred_oferta";

type Auto = "aniversario" | "crediario" | "venda_mais";
const GRUPOS: { id: string; automatica: Auto; titulo: string; sub: string; so?: "cobrar" | "vender" }[] = [
  { id: "aniversario", automatica: "aniversario", titulo: "Aniversário", sub: "Sai para quem faz aniversário, com o presente da loja." },
  { id: "crediario_cobrar", automatica: "crediario", so: "cobrar", titulo: "Crediário · cobrar", sub: "Avisa antes do vencimento, no dia e quando a parcela atrasa." },
  { id: "crediario_vender", automatica: "crediario", so: "vender", titulo: "Crediário · vender", sub: "Chama para comprar quem tem limite livre." },
  { id: "venda_mais", automatica: "venda_mais", titulo: "Venda+", sub: "Chama de volta quem parou de comprar, com a peça da última compra." },
];

/** Chaves de cada grupo, a partir da lista que o servidor mandou (nenhum modelo some por falta de um filtro fixo). */
export function chavesDoGrupo(so: "cobrar" | "vender" | undefined, modelos: { key?: string | null }[] | null | undefined): string[] | undefined {
  if (!so) return undefined;
  return (modelos || []).map((m) => String(m.key)).filter((k) => (so === "vender") === (k === CHAVE_CREDIARIO_VENDER));
}

export function MensagensConfig({ companyId, lojaNome, outbox, outboxLoading, outboxNotConnected, outboxError, reloadOutbox }: Props) {
  // Ao abrir, a lista busca de novo: ninguém precisa de botão de atualizar.
  useEffect(() => { reloadOutbox(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Uma leitura por automática: os grupos de cima e o nome da mensagem em "Enviadas" usam a mesma lista.
  const aniv = useWaModelos(companyId, "aniversario", true);
  const cred = useWaModelos(companyId, "crediario", true);
  const venda = useWaModelos(companyId, "venda_mais", true);
  const modelos = useMemo(() => [...(aniv.modelos || []), ...(cred.modelos || []), ...(venda.modelos || [])], [aniv.modelos, cred.modelos, venda.modelos]);
  const porGrupo = { aniversario: aniv, crediario: cred, venda_mais: venda };
  const linhas = useMemo(() => linhasEnviadas(outbox, modelos), [outbox, modelos]);

  return (
    <View style={{ gap: 24 }} testID="wa-varejo-bloco-mensagens">
      <Secao
        meta="Modelos" titulo="As mensagens da loja"
        sub="Cada uma já vem pronta. Se quiser, escreva do seu jeito."
        variante="glass" testID="wa-mensagens-modelos"
      >
        {GRUPOS.map((g, k) => (
          <View key={g.id} style={{ gap: 12, paddingTop: k === 0 ? 0 : 6 }} testID={`wa-mensagens-grupo-${g.id}`}>
            <View style={{ gap: 2 }}>
              <Text style={t(20, V.ink, "800", { letterSpacing: -0.4 })}>{g.titulo}</Text>
              <Text style={t(14, V.ink3)}>{g.sub}</Text>
            </View>
            <ModelosEditaveis companyId={companyId} automatica={g.automatica} lojaNome={lojaNome} modelosDoPai={porGrupo[g.automatica]} chaves={chavesDoGrupo(g.so, porGrupo[g.automatica].modelos)} rotulosDoEditor />
          </View>
        ))}
      </Secao>

      <Secao meta="Enviadas" titulo="O que já saiu" sub="As últimas mensagens, da mais nova para a mais velha." variante="glass" testID="wa-mensagens-enviadas">
        {outboxLoading && linhas.length === 0 ? (
          <Text style={t(14, V.ink3)} testID="wa-enviadas-carregando">Carregando…</Text>
        ) : outboxNotConnected ? (
          <Text style={t(14, V.ink2)} testID="wa-enviadas-sem-conexao">Conecte o WhatsApp da loja para ver o que já saiu.</Text>
        ) : !!outboxError ? (
          <Text style={t(14, V.bad)} testID="wa-enviadas-erro">Não consegui carregar agora. Volte a abrir esta tela em instantes.</Text>
        ) : linhas.length === 0 ? (
          <Text style={t(14, V.ink2)} testID="wa-enviadas-vazia">Ainda não saiu nenhuma mensagem. Quando sair, ela aparece aqui.</Text>
        ) : (
          <View style={{ gap: 10 }} testID="wa-enviadas-lista">
            {linhas.map((l) => (
              <Superficie key={l.id} variante="dry" raio={20} padding={{ h: 18, v: 14 }} gap={4}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }} testID={`wa-enviada-${l.id}`}>
                  <View style={{ flexShrink: 1, minWidth: 0, gap: 2 }}>
                    <Text style={t(15, V.ink, "700")}>{l.cliente}</Text>
                    <Text style={t(14, V.ink2)}>{l.mensagem}</Text>
                    <Text style={t(13, V.ink3)}>{l.quando}</Text>
                  </View>
                  <Selo texto={l.estado.texto} tom={l.estado.tom} testID={`wa-enviada-${l.id}-estado`} />
                </View>
                {!!l.motivo && <Text style={t(13, V.ink2)} testID={`wa-enviada-${l.id}-motivo`}>{l.motivo}</Text>}
              </Superficie>
            ))}
          </View>
        )}
      </Secao>
    </View>
  );
}