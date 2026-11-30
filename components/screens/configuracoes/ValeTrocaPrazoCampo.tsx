// ============================================================
// AURA. — Prazo para troca do vale-troca (12/11/2026)
//
// Aparece junto do interruptor "Vale-troca no cupom" quando ele está ligado
// (Políticas do Caixa e o espelho da página Black Friday). Atalhos de 7, 15,
// 30, 60 e 90 dias e um campo livre de 1 a 365; embaixo, o efeito em
// palavras: "No cupom: troca em até 30 dias após a compra".
//
// O campo é só a escolha — quem grava é a tela que o usa (cada uma tem o seu
// caminho de save). Grava pdv_settings.vale_troca_prazo_dias (Aura-backend,
// 1 a 365; ausente = 30). O campo livre aplica ao sair do campo ou no Enter:
// um PUT por número digitado, não um por tecla.
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import {
  VALE_TROCA_ATALHOS_DIAS, VALE_TROCA_PRAZO_MAX_DIAS, VALE_TROCA_PRAZO_MIN_DIAS,
  prazoDigitado, textoDoEfeitoDoPrazo,
} from "@/utils/valeTroca";
import { useCampoQueSalva, type Resultado } from "@/hooks/useCampoQueSalva";
import { EstadoDoCampo } from "./casca/CampoSalva";

/** Cores do campo. O padrão é o de sempre (Configurações antigas e a página Black Friday). */
export type PaletaDoPrazo = {
  ink: string; ink3: string; borda: string; fundo: string; ligadoBorda: string; ligadoFundo: string; ligadoTexto: string; erro: string;
};
export const PALETA_DO_PRAZO: PaletaDoPrazo = {
  ink: Colors.ink, ink3: Colors.ink3, borda: Colors.border, fundo: Colors.bg3,
  ligadoBorda: Colors.violet, ligadoFundo: Colors.violetD, ligadoTexto: Colors.violet3, erro: Colors.red,
};

type Props = {
  /** Prazo atual da loja (lerPrazoDoValeEmDias). */
  dias: number;
  /** Opcional: outras cores (o desenho novo de Configurações). Sem ela, as de sempre. */
  paleta?: Partial<PaletaDoPrazo>;
  onEscolher: (dias: number) => void;
  /**
   * Desenho novo de Configurações (29/11/2026): o campo "outro" salva sozinho (ao sair, no Enter, 1 s depois de parar),
   * com "Salvo · Desfazer". Sem esta prop, o campo aplica ao sair ou no Enter por `onEscolher`, como sempre.
   */
  salvarLivre?: (dias: number) => Promise<Resultado>;
  disabled?: boolean;
  /** Injetável para teste. */
  hoje?: Date;
};

const ehAtalho = (d: number) => (VALE_TROCA_ATALHOS_DIAS as readonly number[]).indexOf(d) >= 0;

export function ValeTrocaPrazoCampo({ dias, onEscolher, salvarLivre, disabled, hoje, paleta }: Props) {
  const s = useMemo(() => estilosDoPrazo({ ...PALETA_DO_PRAZO, ...(paleta || {}) }), [paleta]);
  const p = { ...PALETA_DO_PRAZO, ...(paleta || {}) };
  if (salvarLivre) return <PrazoQueSalva dias={dias} onEscolher={onEscolher} salvarLivre={salvarLivre} disabled={disabled} hoje={hoje} s={s} p={p} />;
  // O campo livre mostra o prazo quando ele não é um dos atalhos.
  const [texto, setTexto] = useState(ehAtalho(dias) ? "" : String(dias));
  const [erro, setErro] = useState(false);
  useEffect(() => {
    setTexto(ehAtalho(dias) ? "" : String(dias));
    setErro(false);
  }, [dias]);

  function aplicarTexto() {
    if (texto.trim() === "") { setErro(false); return; }
    const n = prazoDigitado(texto);
    if (n === null) { setErro(true); return; }
    setErro(false);
    if (n !== dias) onEscolher(n);
  }

  return (
    <View testID="vale-troca-prazo" style={s.box}>
      <Text style={s.label}>Prazo para troca</Text>
      <View style={s.linha}>
        {VALE_TROCA_ATALHOS_DIAS.map((d) => {
          const on = d === dias;
          return (
            <Pressable
              key={d}
              testID={"vale-troca-prazo-atalho-" + d}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: !!disabled }}
              disabled={disabled}
              onPress={() => { if (!on) onEscolher(d); }}
              style={[s.chip, on && s.chipOn]}
            >
              <Text style={[s.chipTxt, on && s.chipTxtOn]}>{d + " dias"}</Text>
            </Pressable>
          );
        })}
        <View style={[s.livre, !ehAtalho(dias) && s.chipOn, erro && s.livreErro]}>
          <TextInput
            testID="vale-troca-prazo-livre"
            value={texto}
            onChangeText={(t) => { setTexto(t.replace(/\D/g, "").slice(0, 3)); setErro(false); }}
            onBlur={aplicarTexto}
            onSubmitEditing={aplicarTexto}
            placeholder="outro"
            placeholderTextColor={p.ink3}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
            editable={!disabled}
            accessibilityLabel={"Prazo em dias, de " + VALE_TROCA_PRAZO_MIN_DIAS + " a " + VALE_TROCA_PRAZO_MAX_DIAS}
            style={s.livreInput}
          />
          <Text style={s.livreSufixo}>dias</Text>
        </View>
      </View>
      {erro ? (
        <Text testID="vale-troca-prazo-erro" style={s.erro}>
          {"Use um número de " + VALE_TROCA_PRAZO_MIN_DIAS + " a " + VALE_TROCA_PRAZO_MAX_DIAS + " dias."}
        </Text>
      ) : (
        <Text testID="vale-troca-prazo-efeito" style={s.efeito}>{textoDoEfeitoDoPrazo(dias, hoje)}</Text>
      )}
    </View>
  );
}

const MENSAGEM_DO_PRAZO = "Use um número de " + VALE_TROCA_PRAZO_MIN_DIAS + " a " + VALE_TROCA_PRAZO_MAX_DIAS + " dias.";

/** O mesmo campo, no desenho novo: o "outro" prazo salva sozinho. Os atalhos continuam gravando na hora. */
function PrazoQueSalva({ dias, onEscolher, salvarLivre, disabled, hoje, s, p }: Props & { salvarLivre: (dias: number) => Promise<Resultado>; s: ReturnType<typeof estilosDoPrazo>; p: PaletaDoPrazo }) {
  // O campo mostra o prazo só quando ele não é um dos atalhos. Sair do campo vazio (ou Desfazer até ele) volta ao prazo de quando se entrou.
  const diasNaEntrada = useRef(dias);
  const campo = useCampoQueSalva({
    valorSalvo: ehAtalho(dias) ? "" : String(dias),
    mascara: (t) => t.replace(/\D/g, "").slice(0, 3),
    validar: (v) => (prazoDigitado(v) === null ? MENSAGEM_DO_PRAZO : null),
    aoEntrar: () => { diasNaEntrada.current = dias; },
    salvar: (v) => {
      const n = v === "" ? diasNaEntrada.current : prazoDigitado(v);
      if (n === null) return Promise.resolve({ ok: false, tipo: "servidor", mensagem: MENSAGEM_DO_PRAZO } as Resultado);
      return salvarLivre(n);
    },
  });
  const erro = campo.fase === "erro" || campo.fase === "recusado";
  return (
    <View testID="vale-troca-prazo" style={s.box}>
      <Text style={s.label}>Prazo para troca</Text>
      <View style={s.linha}>
        {atalhosDoPrazo(dias, onEscolher, disabled, s)}
        <View style={[s.livre, !ehAtalho(dias) && s.chipOn, erro && s.livreErro]}>
          <TextInput
            testID="vale-troca-prazo-livre"
            value={campo.valor}
            onChangeText={campo.aoDigitar}
            onFocus={campo.aoEntrar}
            onBlur={campo.aoSair}
            onSubmitEditing={campo.aoEnviar}
            placeholder="outro"
            placeholderTextColor={p.ink3}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
            editable={!disabled}
            accessibilityLabel={"Prazo em dias, de " + VALE_TROCA_PRAZO_MIN_DIAS + " a " + VALE_TROCA_PRAZO_MAX_DIAS}
            style={s.livreInput}
            {...({ "aria-invalid": erro || undefined } as any)}
          />
          <Text style={s.livreSufixo}>dias</Text>
        </View>
        <EstadoDoCampo campo={campo} idTeste="vale-troca-prazo-livre" solto />
      </View>
      {campo.mensagem ? (
        <Text testID="vale-troca-prazo-erro" style={s.erro}>{campo.mensagem}</Text>
      ) : (
        <Text testID="vale-troca-prazo-efeito" style={s.efeito}>{textoDoEfeitoDoPrazo(dias, hoje)}</Text>
      )}
    </View>
  );
}

function atalhosDoPrazo(dias: number, onEscolher: (d: number) => void, disabled: boolean | undefined, s: ReturnType<typeof estilosDoPrazo>) {
  return VALE_TROCA_ATALHOS_DIAS.map((d) => {
    const on = d === dias;
    return (
      <Pressable
        key={d}
        testID={"vale-troca-prazo-atalho-" + d}
        accessibilityRole="button"
        accessibilityState={{ selected: on, disabled: !!disabled }}
        disabled={disabled}
        onPress={() => { if (!on) onEscolher(d); }}
        style={[s.chip, on && s.chipOn]}
      >
        <Text style={[s.chipTxt, on && s.chipTxtOn]}>{d + " dias"}</Text>
      </Pressable>
    );
  });
}

const estilosDoPrazo = (p: PaletaDoPrazo) => StyleSheet.create({
  box:        { marginTop: 4, marginBottom: 6 },
  label:      { fontSize: 12, color: p.ink, fontWeight: "600" },
  linha:      { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  chip:       { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: p.borda, backgroundColor: p.fundo },
  chipOn:     { borderColor: p.ligadoBorda, backgroundColor: p.ligadoFundo },
  chipTxt:    { fontSize: 12, color: p.ink, fontWeight: "600" },
  chipTxtOn:  { color: p.ligadoTexto },
  livre:      { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: p.borda, backgroundColor: p.fundo },
  livreErro:  { borderColor: p.erro },
  livreInput: { width: 44, paddingVertical: 6, fontSize: 12, color: p.ink, textAlign: "right" },
  livreSufixo:{ fontSize: 12, color: p.ink3 },
  efeito:     { fontSize: 11, color: p.ink3, marginTop: 8 },
  erro:       { fontSize: 11, color: p.erro, marginTop: 8 },
});

export default ValeTrocaPrazoCampo;
