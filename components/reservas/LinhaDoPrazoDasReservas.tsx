// ============================================================
// AURA. — Prazo das reservas do "Quero essa" (31/12/2026)
//
// Configurações › Caixa › No fechamento. Só aparece com a função ligada na
// loja e para quem tem Estoque (quem diz é o servidor). Mesmo molde do
// ValePresenteValidadeCampo: o atalho grava na hora e o "Outro" salva sozinho,
// com "Salvo · Desfazer". Grava em /reservas/prazo, fora do pdv_settings.
// ============================================================
import { useRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { EstadoDoCampo } from "@/components/screens/configuracoes/casca/CampoSalva";
import { C } from "@/components/screens/configuracoes/casca/cfgVisual";
import { LinhaAjuste, Salvo, useSalvos } from "@/components/screens/configuracoes/casca/pecas";
import { resultadoDoErro, useCampoQueSalva, type Resultado } from "@/hooks/useCampoQueSalva";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { chaveDasReservas, useReservas } from "@/hooks/useReservas";
import { reservasApi, type ReservasDaLoja } from "@/services/reservasApi";
import { useAuthStore } from "@/stores/auth";
import { PRAZOS_ATALHO, TEXTOS_DO_PRAZO as T, horasPorExtenso, prazoValido } from "./textos";

export function LinhaDoPrazoDasReservas() {
  const { company, consolidatedView } = useAuthStore() as any;
  const loja = company?.id ? String(company.id) : "";
  const { dados } = useReservas(loja, { ligado: !consolidatedView });
  if (!dados?.pode_mudar_prazo) return null;
  return <Linha key={loja} loja={loja} horas={dados.prazo_horas} />;
}

const ehAtalho = (h: number) => (PRAZOS_ATALHO as readonly number[]).includes(h);

function Linha({ loja, horas }: { loja: string; horas: number }) {
  const qc = useQueryClient();
  const moda = useFrenteDeModa();
  const { marcar, salvo } = useSalvos();

  async function gravar(h: number): Promise<Resultado> {
    try {
      const r = await reservasApi.mudarPrazo(loja, h);
      qc.setQueryData<ReservasDaLoja | null>(chaveDasReservas(loja), (d) => (d ? { ...d, prazo_horas: Number(r?.prazo_horas) || h } : d));
      return { ok: true };
    } catch (e) {
      return resultadoDoErro(e, T.naoSalvou);
    }
  }
  const escolher = (h: number) => marcar("prazo", gravar(h).then((r) => { if (r.ok === false) toast.error(r.mensagem); return r.ok; }));

  // O campo só mostra o número quando ele não é um dos atalhos. Sair vazio volta ao prazo de quando se entrou.
  const naEntrada = useRef(horas);
  const campo = useCampoQueSalva({
    valorSalvo: ehAtalho(horas) ? "" : String(horas),
    mascara: (t) => t.replace(/\D/g, "").slice(0, 3),
    validar: (v) => (prazoValido(Number(v)) ? null : T.erro),
    aoEntrar: () => { naEntrada.current = horas; },
    salvar: (v) => gravar(v === "" ? naEntrada.current : Number(v)),
  });
  const erro = campo.fase === "erro" || campo.fase === "recusado";
  return (
    <LinhaAjuste testID="prazo-das-reservas" titulo={T.titulo} texto={T.texto(moda)} salvo={<Salvo visivel={salvo("prazo")} />}
      extra={
        <View style={{ flexBasis: "100%", minWidth: 0 }}>
          <View style={s.linha}>
            {PRAZOS_ATALHO.map((h) => {
              const on = h === horas;
              return (
                <Pressable key={h} testID={`prazo-das-reservas-${h}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { if (!on) void escolher(h); }}
                  style={[s.chip, { borderColor: on ? C.selb : C.line2, backgroundColor: on ? C.sel : C.d2 }]}>
                  <Text style={[s.txt, { color: C.ink }]}>{horasPorExtenso(h)}</Text>
                </Pressable>
              );
            })}
            <View style={[s.chip, s.livre, { borderColor: erro ? C.warn : ehAtalho(horas) ? C.line2 : C.selb, backgroundColor: ehAtalho(horas) ? C.d2 : C.sel }]}>
              <TextInput testID="prazo-das-reservas-livre" value={campo.valor} onChangeText={campo.aoDigitar} onFocus={campo.aoEntrar} onBlur={campo.aoSair} onSubmitEditing={campo.aoEnviar}
                placeholder={T.outro} placeholderTextColor={C.ink3} keyboardType="number-pad" inputMode="numeric" maxLength={3} accessibilityLabel={T.acessivel}
                style={[s.campo, { color: C.ink }]} {...({ "aria-invalid": erro || undefined } as any)} />
              {campo.valor !== "" ? <Text style={{ fontSize: 13, color: C.ink3 }}>{Number(campo.valor) === 1 ? "hora" : "horas"}</Text> : null}
            </View>
            <EstadoDoCampo campo={campo} idTeste="prazo-das-reservas-livre" solto />
          </View>
          <Text testID="prazo-das-reservas-texto" style={{ fontSize: 12, lineHeight: 17, marginTop: 8, color: campo.mensagem ? C.warn : C.ink3 }}>{campo.mensagem || T.explica}</Text>
        </View>
      } />
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  livre: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12 },
  txt: { fontSize: 13, fontWeight: "600" },
  campo: { width: 48, minHeight: 42, fontSize: 13, textAlign: "center" },
});
