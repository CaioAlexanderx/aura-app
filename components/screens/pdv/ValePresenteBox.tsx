// ============================================================
// AURA. — Caixa: caixa "Vale-presente" do carrinho (22/12/2026)
//
// No molde de CreditoDaClienteBox, acima das formas de pagamento. Mostra o
// vale lido (com o carrinho vazio é a consulta de saldo), quanto ele cobre e,
// quando o vale não está em ordem, o porquê. Mockup v3, telas 2a a 2c.
// ============================================================
import { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import type { AvisoNoCaixa, ResultadoDaLeitura, ValeLidoNaTela } from "@/hooks/useValeNoCaixa";
import { lerValorDoVale, TEXTOS_DO_VALE as T, textosDoAviso, type AvisoDoVale } from "@/utils/valePresente";

/** O que o Caixa entrega às telas do vale (hooks/usePdvState `vale`). */
export type ValeDoCaixa = {
  /** Vender ligado na loja e venda sem orçamento, comanda, OS ou condicional. */
  podeVender: boolean;
  /** Validade de um vale vendido hoje (AAAA-MM-DD). */
  validoAte: string;
  vender: (v: { valor: number; paraQuem: string | null }) => boolean;
  carrinhoVazio: boolean;
  /** O que falta pagar na venda, fora do vale. */
  aPagar: number;
  aviso: AvisoNoCaixa | null;
  consultando: boolean;
  lidos: ValeLidoNaTela[];
  ler: (codigo: string, opts?: { noPainel?: boolean }) => Promise<ResultadoDaLeitura>;
  aceitar: () => void;
  fecharAviso: () => void;
  tirar: (codigo: string) => void;
  mudar: (codigo: string, valor: number, maximo: number) => void;
};

function paraTexto(v: number): string {
  return (Math.round((Number(v) || 0) * 100) / 100).toFixed(2).replace(".", ",");
}

export function ValePresenteBox({ vale, disabled, onScan }: { vale: ValeDoCaixa; disabled?: boolean; onScan?: (code: string) => void }) {
  const aviso = vale.aviso && !vale.aviso.noPainel ? vale.aviso : null;
  if (!aviso && vale.lidos.length === 0) return null;
  return (
    <>
      {aviso ? <AvisoDoValePresente aviso={aviso} onAceitar={vale.aceitar} onFechar={vale.fecharAviso} disabled={disabled} /> : null}
      {vale.lidos.map((l, i) => (
        <ValeLido key={l.codigo} lido={l} vale={vale} ultimo={i === vale.lidos.length - 1} disabled={disabled} onScan={onScan} />
      ))}
    </>
  );
}

function ValeLido({ lido, vale, ultimo, disabled, onScan }: {
  lido: ValeLidoNaTela; vale: ValeDoCaixa; ultimo: boolean; disabled?: boolean; onScan?: (code: string) => void;
}) {
  const { saldo, usado, maximo } = lido;
  const emUso = !vale.carrinhoVazio;
  const [texto, setTexto] = useState(paraTexto(usado));
  // O total da venda mudou: o campo acompanha.
  useEffect(() => { setTexto(paraTexto(usado)); }, [usado]);
  const ligarLeitor = useLeitorNoCampo({ escrever: setTexto, onLeitura: onScan });

  function gravar() {
    const v = lerValorDoVale(texto);
    // Vazio ou inválido: volta ao que vale. Quem tira é o "Não usar".
    if (v === null) { setTexto(paraTexto(usado)); return; }
    const vai = Math.min(v, maximo);
    vale.mudar(lido.codigo, vai, maximo);
    setTexto(paraTexto(vai));
  }

  const sobra = Math.round((saldo - usado) * 100) / 100;
  const falta = vale.aPagar > 0.005;

  return (
    <View testID="caixa-vale-presente" style={[st.box, emUso && st.boxOn]}>
      <View style={st.top}>
        <Icon name="gift" size={16} color={emUso ? Colors.violet3 : Colors.ink2} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.title}>{emUso ? T.nome : T.lido}</Text>
          <Text testID="vale-presente-saldo" style={st.sub}>
            {emUso ? T.saldo(saldo, lido.paraQuem) : T.saldoEValidade(saldo, lido.validoAte)}
          </Text>
        </View>
        <Pressable
          testID="vale-presente-tirar"
          onPress={() => vale.tirar(lido.codigo)}
          disabled={disabled}
          accessibilityRole="button"
          style={[st.toque, disabled && { opacity: 0.5 }]}
        >
          <Text style={st.action}>{emUso ? T.naoUsar : T.tirar}</Text>
        </Pressable>
      </View>
      {emUso ? (
        <View style={st.body}>
          <View style={st.row}>
            <Text style={st.label}>{T.quantoUsar}</Text>
            <View style={st.inputBox}>
              <Text style={st.prefix}>R$</Text>
              <TextInput
                ref={ligarLeitor}
                testID="vale-presente-valor"
                value={texto}
                onChangeText={setTexto}
                onBlur={gravar}
                onSubmitEditing={gravar}
                keyboardType="decimal-pad"
                editable={!disabled}
                selectTextOnFocus
                style={st.input}
                accessibilityLabel={T.quantoUsar}
              />
            </View>
          </View>
          {ultimo ? (
            <Text testID="vale-presente-falta" style={[st.resto, falta && { color: Colors.amber }]}>
              {falta ? T.faltaPagar(vale.aPagar) : T.todaNoVale}
            </Text>
          ) : null}
          {sobra > 0.005 ? <Text testID="vale-presente-fica" style={st.sub}>{T.fica(sobra)}</Text> : null}
        </View>
      ) : ultimo ? (
        <Text style={st.sub}>{T.passeOsProdutos}</Text>
      ) : null}
    </View>
  );
}

/** Vencido (com a escolha da loja), sem saldo, de outra loja, não encontrado
 *  ou sem internet. */
export function AvisoDoValePresente({ aviso, onAceitar, onFechar, disabled }: {
  aviso: AvisoDoVale; onAceitar: () => void; onFechar: () => void; disabled?: boolean;
}) {
  const { titulo, detalhe } = textosDoAviso(aviso);
  const vencido = aviso.tipo === "vencido";
  // Mockup v3, seção 5: âmbar = a loja decide; vermelho = não tem como usar;
  // neutro = o vale está em ordem, falta a internet (ou a consulta).
  const tom = vencido ? "aviso" : TRAVADOS.has(aviso.tipo) ? "travado" : "neutro";
  return (
    <View testID={"vale-presente-aviso-" + aviso.tipo} style={[st.box, tom === "aviso" && st.boxAviso, tom === "travado" && st.boxTravado]} accessibilityLiveRegion="polite">
      <View style={st.top}>
        <Icon name="alert" size={16} color={tom === "aviso" ? Colors.amber : tom === "travado" ? Colors.red : Colors.ink2} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.title}>{titulo}</Text>
          {detalhe ? <Text style={st.sub}>{detalhe}</Text> : null}
        </View>
        {vencido ? null : (
          <Pressable testID="vale-presente-fechar-aviso" onPress={onFechar} accessibilityRole="button" accessibilityLabel="Fechar" style={[st.toque, st.fechar]}>
            <Icon name="x" size={14} color={Colors.ink3} />
          </Pressable>
        )}
      </View>
      {vencido ? (
        <View style={st.botoes}>
          <Pressable testID="vale-presente-aceitar" onPress={onAceitar} disabled={disabled} accessibilityRole="button" style={[st.botao, st.botaoPri, disabled && { opacity: 0.5 }]}>
            <Text style={st.botaoPriTxt}>{T.aceitar}</Text>
          </Pressable>
          <Pressable testID="vale-presente-nao-aceitar" onPress={onFechar} disabled={disabled} accessibilityRole="button" style={[st.botao, st.botaoSec]}>
            <Text style={st.botaoSecTxt}>{T.naoAceitar}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const TRAVADOS = new Set<AvisoDoVale["tipo"]>(["sem_saldo", "outra_loja", "nao_encontrado"]);

const st = StyleSheet.create({
  box: {
    padding: 11, marginBottom: 10, gap: 8,
    borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3,
  },
  boxOn: { borderColor: Colors.violet, backgroundColor: Colors.violet + "14" },
  boxAviso: { borderColor: Colors.amber, backgroundColor: Colors.amberD },
  boxTravado: { borderColor: Colors.red, backgroundColor: Colors.redD },
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  sub: { fontSize: 11, color: Colors.ink3, marginTop: 1 },
  action: { fontSize: 12, fontWeight: "700", color: Colors.violet3 },
  // Alvo de toque de 44 px sem engordar a caixa.
  toque: { minHeight: 44, minWidth: 44, marginVertical: -8, alignItems: "center", justifyContent: "center" },
  // O X encosta na borda da caixa: sobra largura para o aviso em 390 px.
  fechar: { marginLeft: -6, marginRight: -11 },
  body: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  label: { fontSize: 12, color: Colors.ink2 },
  inputBox: {
    flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: Colors.border2,
    borderRadius: 8, paddingHorizontal: 8, backgroundColor: Colors.bg2,
  },
  prefix: { fontSize: 12, color: Colors.ink3 },
  input: { width: 84, minHeight: 44, paddingVertical: 6, fontSize: 13, fontWeight: "700", color: Colors.ink, textAlign: "right" },
  resto: { fontSize: 12, fontWeight: "700", color: Colors.ink },
  botoes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  botao: { flexGrow: 1, minHeight: 44, paddingHorizontal: 12, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  botaoPri: { backgroundColor: Colors.violet },
  botaoPriTxt: { fontSize: 13, fontWeight: "700", color: "#fff" },
  botaoSec: { borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg2 },
  botaoSecTxt: { fontSize: 13, fontWeight: "700", color: Colors.ink2 },
});
