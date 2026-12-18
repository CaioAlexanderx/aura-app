// ============================================================
// AURA. — Validades: "Tirar do estoque" (perfumaria, fase 1, 18/12/2026)
//
// Modal curto (um passo, não é wizard): quantidade (vem com o que resta no
// lote), motivo Vencido / Avariado / Tester / Outro, observação opcional e
// confirmar. POST /companies/:id/validades/:loteId/baixa; o 409 (passou do
// que resta) mostra a frase do servidor. A loja é a do lote: no "Todas as
// lojas" a baixa vai para a loja de cada linha.
// ============================================================
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { companiesApi } from "@/services/companiesApi";
import { Modal, Pressable, Text, TextInput, View, ActivityIndicator } from "react-native";
import { validadesApi, type LoteDaLista, type MotivoDaBaixa } from "@/services/validadesApi";
import { fmtQty } from "@/utils/matconUnits";
import { MOTIVOS_DA_BAIXA, TEXTOS_VALIDADES as T, apoioDaBaixa, conferirBaixa, mostraNotaDeBaixa, nomeDoLote, num } from "@/utils/validades";
import { C, WEB, alvo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { PilulaEscolha } from "@/components/screens/configuracoes/casca/pecas";

type Props = {
  lote: LoteDaLista;
  companyId: string;
  onFechar: () => void;
  onFeito: (quantidade: number) => void;
  /** A lista pode ter mudado (409 LOTE_SEM_QUANTIDADE ou sem resposta, quando
   *  o POST pode ter gravado): a tela recarrega com o modal aberto. */
  onRecarregar?: () => void;
};

/** A lista mudou por baixo (ou não se sabe): recarregar antes de tentar de novo. */
export function baixaPedeRecarregar(e: any): boolean {
  const code = e && e.data && e.data.code;
  if (e && e.status === 409 && code === "LOTE_SEM_QUANTIDADE") return true;
  // Sem resposta do servidor: o POST pode ter gravado.
  return !!e && (!!e.isNetworkError || !e.status || e.status >= 500);
}

/** A frase do servidor (409 e outros), ou a frase padrão. */
export function mensagemDaBaixa(e: any): string {
  const d = e && e.data;
  const doServidor = String((d && (d.message || d.error)) || "").trim();
  if (e && e.status === 409 && doServidor) return doServidor;
  if (doServidor && e && e.status >= 400 && e.status < 500) return doServidor;
  return T.baixaErro;
}

export function BaixaDoLote({ lote, companyId, onFechar, onFeito, onRecarregar }: Props) {
  const resta = num(lote.quantidade);
  const [qtd, setQtd] = useState(fmtQty(resta));
  const [motivo, setMotivo] = useState<MotivoDaBaixa>("vencido");
  const [obs, setObs] = useState("");
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const conferida = conferirBaixa(qtd, resta);
  // Regime da loja do lote: a mesma consulta (e a mesma chave) do perfil da
  // empresa, que o app já faz. MEI não vê o texto da nota de baixa.
  const perfil = useQuery<any>({
    queryKey: ["company-profile", companyId],
    queryFn: () => companiesApi.getProfile(companyId),
    enabled: !!companyId,
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });
  const notaDeBaixa = mostraNotaDeBaixa(perfil.data?.tax_regime);

  async function confirmar() {
    if (gravando) return;
    if (!conferida.ok) { setErro(conferida.erro); return; }
    setErro(null);
    setGravando(true);
    try {
      const corpo: { quantidade: number; motivo: MotivoDaBaixa; observacao?: string } = { quantidade: conferida.quantidade, motivo };
      if (obs.trim()) corpo.observacao = obs.trim().slice(0, 300);
      await validadesApi.baixa(companyId, lote.id, corpo);
      onFeito(conferida.quantidade);
    } catch (e: any) {
      setErro(mensagemDaBaixa(e));
      if (onRecarregar && baixaPedeRecarregar(e)) onRecarregar();
    } finally {
      setGravando(false);
    }
  }

  const campo: any = {
    minHeight: alvo(44), borderRadius: 12, borderWidth: 1, borderColor: C.fldb, backgroundColor: C.fld,
    paddingHorizontal: 12, color: C.ink, fontSize: 15, ...(WEB ? { outlineStyle: "none" } : null),
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onFechar}>
      <Pressable onPress={onFechar} style={{ flex: 1, backgroundColor: "rgba(4,2,15,.55)", alignItems: "center", justifyContent: "center", padding: 16 }}>
        <Pressable onPress={() => {}} testID="validades-baixa" style={[superficie("solid", 22), { width: "100%", maxWidth: 460, padding: 22, gap: 12 }]}>
          <View style={{ gap: 4 }}>
            <Text accessibilityRole="header" style={tx(20, C.ink, "800", { letterSpacing: -0.4 })}>{T.baixaTitulo}</Text>
            <Text style={tx(14.5, C.ink, "600")} numberOfLines={2}>{nomeDoLote(lote)}</Text>
            {apoioDaBaixa(lote) ? <Text style={tx(13, C.ink3)}>{apoioDaBaixa(lote)}</Text> : null}
          </View>

          <View style={{ gap: 6 }}>
            <Text style={tx(13, C.ink2, "600")}>{T.baixaQuantidade}</Text>
            <TextInput
              value={qtd}
              onChangeText={(t) => { setQtd(t.replace(/[^\d,]/g, "")); setErro(null); }}
              keyboardType="decimal-pad"
              accessibilityLabel={T.baixaQuantidade}
              style={[campo, { maxWidth: 160 }]}
              testID="validades-baixa-quantidade"
            />
            <Text style={tx(12.5, C.ink3)}>{T.baixaRestam(fmtQty(resta))}</Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={tx(13, C.ink2, "600")}>{T.baixaMotivo}</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel={T.baixaMotivo} style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {MOTIVOS_DA_BAIXA.map((m) => (
                <PilulaEscolha key={m.motivo} ligada={motivo === m.motivo} onPress={() => setMotivo(m.motivo)} testID={"validades-baixa-motivo-" + m.motivo}>{m.rotulo}</PilulaEscolha>
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={tx(13, C.ink2, "600")}>{T.baixaObservacao}</Text>
            <TextInput
              value={obs}
              onChangeText={(t) => setObs(t.slice(0, 300))}
              placeholder={T.baixaObservacaoExemplo}
              placeholderTextColor={C.ink3}
              accessibilityLabel={T.baixaObservacao}
              style={campo}
              testID="validades-baixa-observacao"
            />
          </View>

          {notaDeBaixa ? (
            <Text testID="validades-baixa-nota" style={tx(12.5, C.ink3, "400", { lineHeight: 18 })}>{T.baixaNotaFiscal}</Text>
          ) : null}

          {erro ? <Text role="alert" style={tx(13.5, C.erro, "600")} testID="validades-baixa-erro">{erro}</Text> : null}

          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 4, flexWrap: "wrap" }}>
            <Pressable onPress={onFechar} accessibilityRole="button" testID="validades-baixa-cancelar"
              style={{ minHeight: alvo(42), paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.line2, alignItems: "center", justifyContent: "center" }}>
              <Text style={tx(14, C.ink, "600")}>{T.baixaCancelar}</Text>
            </Pressable>
            <Pressable onPress={confirmar} disabled={gravando} accessibilityRole="button" accessibilityState={{ disabled: gravando }} testID="validades-baixa-confirmar"
              style={{ minHeight: alvo(42), paddingHorizontal: 18, borderRadius: 999, backgroundColor: "#7c3aed", alignItems: "center", justifyContent: "center", opacity: gravando ? 0.6 : 1 }}>
              {gravando ? <ActivityIndicator size="small" color="#fff" /> : <Text style={tx(14, "#fff", "700")}>{T.baixaConfirmar}</Text>}
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
