// ============================================================
// AURA. — "Serviço entregue fora da loja" (F2-1 entrega B, 22/12/2026)
//
// Mockup aprovado: reforma-2027/f2-1-entrega-b-mockup (Nina, 22/12). Peças
// usadas pelo NfseDaOrigem (estado "Esta venda ainda não tem NFS-e") e pelo
// CompletarTomador ("Completar o cliente"):
//   - CaixinhaEntregueFora: o interruptor (44 x 26, alvo de 44 px), nasce
//     desligado;
//   - EnderecoDoCliente: estado 2, "Vamos usar o endereço de {nome}: ...";
//   - EnderecoDaNota: estado 3, CEP (teclado de números; o ViaCEP de
//     components/endereco/endereco.ts completa rua, bairro e cidade),
//     número e complemento. Sem campo novo: só os três do mockup.
//
// O endereço digitado vale SÓ para esta nota; nada vai para o cadastro do
// cliente. Nenhum código fiscal na tela. Sem hover: tudo por toque.
// ============================================================
import { useRef } from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { buscarCep as buscarCepPadrao, formatarCep, type EnderecoDoCepComIbge } from "@/components/endereco/endereco";
import type { ClienteDaNfse } from "@/services/nfseAutomaticaApi";
import {
  TEXTO_ENTREGUE_FORA as T, fraseDoEnderecoDoCliente, linhaDoCepAchado, motivoDoEnderecoTravado,
  type EnderecoDigitado,
} from "@/utils/nfseEntregueFora";

export function CaixinhaEntregueFora({ value, onChange, testID = "nfse-fora" }: {
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      style={[s.caixa, value && s.caixaOn]}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={T.caixinha}
      testID={testID}
    >
      <View style={[s.sw, value && s.swOn]} testID={`${testID}-${value ? "ligada" : "desligada"}`}>
        <View style={[s.bola, value && s.bolaOn]} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.caixaTit}>{T.caixinha}</Text>
        <Text style={s.caixaSub}>{T.apoio}</Text>
      </View>
    </Pressable>
  );
}

/** Estado 2: o cliente já tem endereço no cadastro. */
export function EnderecoDoCliente({ cliente, testID = "nfse-fora-cliente" }: { cliente: ClienteDaNfse | null | undefined; testID?: string }) {
  return (
    <View style={s.usa} testID={testID}>
      <Text style={s.usaIco}>✓</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.usaTxt}>{fraseDoEnderecoDoCliente(cliente)}</Text>
        <Text style={s.mut}>{T.trocar}</Text>
      </View>
    </View>
  );
}

/** Estado 3: pedir CEP, número e complemento. */
export function EnderecoDaNota({ value, onChange, estreito = false, buscarCep = buscarCepPadrao, testID = "nfse-fora-end" }: {
  value: EnderecoDigitado;
  onChange: (e: EnderecoDigitado) => void;
  /** Celular: só a primeira frase e os campos um embaixo do outro. */
  estreito?: boolean;
  buscarCep?: (cep8: string) => Promise<EnderecoDoCepComIbge | null>;
  testID?: string;
}) {
  // o ViaCEP responde depois: o valor mais novo vem do ref
  const ref = useRef(value);
  ref.current = value;
  const busca = useRef(0);
  const numeroRef = useRef<TextInput | null>(null);

  async function aoMudarCep(bruto: string) {
    const cep = formatarCep(bruto);
    const d = cep.replace(/\D/g, "");
    const base = { ...ref.current, cep, achado: null };
    if (d.length !== 8) { onChange({ ...base, fase: "vazio" }); return; }
    const minha = ++busca.current;
    onChange({ ...base, fase: "buscando" });
    try {
      const e = await buscarCep(d);
      if (minha !== busca.current) return;
      if (!e) { onChange({ ...ref.current, fase: "nao_achou", achado: null }); return; }
      onChange({ ...ref.current, fase: "achou", achado: { rua: e.rua, bairro: e.bairro, cidade: e.cidade, uf: e.uf, ibge: e.ibge } });
      setTimeout(() => { try { numeroRef.current?.focus(); } catch { /* sem foco */ } }, 0);
    } catch {
      if (minha !== busca.current) return;
      onChange({ ...ref.current, fase: "falhou", achado: null });
    }
  }

  const achado = linhaDoCepAchado(value);
  const motivo = motivoDoEnderecoTravado(value);
  const cepOk = value.fase === "achou";

  return (
    <View style={s.end} testID={testID}>
      <Text style={s.endTxt} testID={`${testID}-texto`}>
        {estreito ? T.faltaEndereco : `${T.faltaEndereco} ${T.faltaEnderecoResto}`}
      </Text>
      <Text style={s.lbl}>CEP</Text>
      <TextInput
        style={[s.in, cepOk && { borderColor: Colors.green }, value.fase === "nao_achou" && { borderColor: Colors.amber }]}
        value={value.cep}
        onChangeText={aoMudarCep}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={9}
        placeholder="00000-000"
        placeholderTextColor={Colors.ink3}
        accessibilityLabel="CEP"
        testID={`${testID}-cep`}
      />
      {!!achado && <Text style={s.found} testID={`${testID}-achado`}>{achado}</Text>}
      <View style={[s.two, estreito && s.twoEstreito]}>
        <View style={estreito ? s.campoEstreito : s.campo}>
          <Text style={s.lbl}>Número</Text>
          <TextInput
            ref={numeroRef}
            style={s.in}
            value={value.numero}
            onChangeText={(v) => onChange({ ...ref.current, numero: v })}
            placeholder="Ex.: 120"
            placeholderTextColor={Colors.ink3}
            accessibilityLabel="Número"
            testID={`${testID}-numero`}
          />
        </View>
        <View style={estreito ? s.campoEstreito : s.campo}>
          <Text style={s.lbl}>Complemento (opcional)</Text>
          <TextInput
            style={s.in}
            value={value.complemento}
            onChangeText={(v) => onChange({ ...ref.current, complemento: v })}
            placeholder="Apto, bloco…"
            placeholderTextColor={Colors.ink3}
            accessibilityLabel="Complemento (opcional)"
            testID={`${testID}-complemento`}
          />
        </View>
      </View>
      {/* o motivo do botão travado, sempre junto (tabela de textos do mockup) */}
      {!!motivo && <Text style={s.falta} testID={`${testID}-motivo`}>{motivo}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  caixa: {
    width: "100%", flexDirection: "row", alignItems: "flex-start", gap: 12, minHeight: 44,
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1,
    borderColor: Colors.border, backgroundColor: Colors.bg3,
  },
  caixaOn: { borderColor: Colors.violet + "66", backgroundColor: Colors.bg4 },
  sw: { width: 44, height: 26, borderRadius: 99, backgroundColor: Colors.border2, justifyContent: "center", paddingHorizontal: 3, marginTop: 1 },
  swOn: { backgroundColor: Colors.violet },
  bola: { width: 20, height: 20, borderRadius: 10, backgroundColor: Colors.ink3 },
  bolaOn: { backgroundColor: "#fff", alignSelf: "flex-end" },
  caixaTit: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  caixaSub: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  usa: {
    width: "100%", flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 12, borderRadius: 12,
    backgroundColor: Colors.greenD, borderWidth: 1, borderColor: Colors.green + "55",
  },
  usaIco: { fontSize: 13, fontWeight: "800", color: Colors.green },
  usaTxt: { fontSize: 13, color: Colors.ink2, lineHeight: 18 },
  mut: { fontSize: 12, color: Colors.ink3, marginTop: 2 },
  end: { width: "100%", padding: 12, borderRadius: 12, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border },
  endTxt: { fontSize: 13, color: Colors.ink2, lineHeight: 18, marginBottom: 4 },
  lbl: { fontSize: 11, fontWeight: "700", color: Colors.ink2, marginTop: 8, marginBottom: 4 },
  in: {
    width: "100%", minHeight: 44, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10,
    paddingHorizontal: 12, fontSize: 14, color: Colors.ink, backgroundColor: Colors.bg2,
  },
  found: { marginTop: 6, fontSize: 12, color: Colors.green },
  two: { width: "100%", flexDirection: "row", gap: 10 },
  twoEstreito: { flexDirection: "column", gap: 0 },
  campo: { flex: 1, minWidth: 0 },
  campoEstreito: { width: "100%" },
  falta: { marginTop: 8, fontSize: 12, color: Colors.amber },
});
