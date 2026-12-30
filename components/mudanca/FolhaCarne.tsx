// ============================================================
// AURA. — Corrigir um carnê antes de ele entrar (30/12/2026)
//
// Cliente, dia, valor e cada parcela. Quem confere a conta é o servidor: aqui
// só se vê a soma enquanto digita, e o motivo dele aparece como ele escreveu.
// ============================================================
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { maskBrDate, parseBrDate } from "@/components/inputs/DateInput";
import { reais } from "@/components/calendario-financeiro/regras";
import { BotaoCheio, Chave, D, LinkVioleta, PilulaComIcone } from "@/components/manda-foto/pecas";
import { segundoNivel } from "@/components/painel-vidro/tons";
import { C, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import type { CorrecaoDoCarne, ItemCarne, ParcelaDoCarne } from "@/services/mudancaApi";
import { TEXTOS_MUDANCA as T, diaParaCampo, mesSeguinte, numeroDigitado, parcelaParaForm, telefoneBonito, valorParaCampo, type FormDaParcela } from "@/utils/mudanca";
import { Aviso, Campo, numeros } from "./pecas";

const soValor = (v: string) => v.replace(/[^\d.,]/g, "").slice(0, 14);
const dinheiroNoCampo = { keyboardType: "decimal-pad", inputMode: "decimal", selectTextOnFocus: true } as const;
const diaNoCampo = { keyboardType: "number-pad", inputMode: "numeric", placeholder: "dd/mm/aaaa" } as const;
const metade = { flexGrow: 1, flexShrink: 1, flexBasis: 130, minWidth: 0 } as const;

export function FolhaCarne({ item, onSalvar, onFechar }: {
  item: ItemCarne;
  /** Devolve o que o servidor recusou, ou null quando salvou. */
  onSalvar: (c: CorrecaoDoCarne) => Promise<string | null>;
  onFechar: () => void;
}) {
  useCfgBase();
  const c = item.na_aura;
  const [nome, setNome] = useState(c.cliente.nome || "");
  const [telefone, setTelefone] = useState(telefoneBonito(c.cliente.telefone));
  const [cpf, setCpf] = useState(c.cliente.cpf || "");
  const [novo, setNovo] = useState(!!c.cliente.novo);
  const [dia, setDia] = useState(diaParaCampo(c.compra_em));
  const [valor, setValor] = useState(valorParaCampo(c.valor));
  const [parcelas, setParcelas] = useState<FormDaParcela[]>(() => c.parcelas.map(parcelaParaForm));
  const [falta, setFalta] = useState<{ onde: string; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  const mudar = (i: number, m: Partial<FormDaParcela>) => { setFalta(null); setParcelas((l) => l.map((p, k) => (k === i ? { ...p, ...m } : p))); };
  const juntar = () => setParcelas((l) => {
    const u = l[l.length - 1];
    const vence = u ? parseBrDate(u.vence) : null;
    return [...l, { valor: u ? u.valor : "", vence: vence ? diaParaCampo(mesSeguinte(vence)) : "", paga: false, pagoEm: "", parte: "" }];
  });
  const soma = parcelas.reduce((s, p) => s + Math.round((numeroDigitado(p.valor) || 0) * 100), 0) / 100;
  const total = numeroDigitado(valor);
  const jaExiste = item.cliente_na_loja?.situacao === "ja_existe" ? item.cliente_na_loja : null;

  async function salvar() {
    if (salvando) return;
    const erro = (onde: string, texto: string) => { setFalta({ onde, texto }); return undefined; };
    const lerDia = (t: string, onde: string, qual: string): string | null | undefined => {
      if (!t.trim()) return null;
      return parseBrDate(t) || erro(onde, "Confira " + qual + ". Use dia, mês e ano.");
    };
    const compra = lerDia(dia, "dia", "o dia da compra");
    if (compra === undefined) return;
    if (total === undefined) { erro("valor", "Confira o valor da compra."); return; }
    const novas: ParcelaDoCarne[] = [];
    for (let i = 0; i < parcelas.length; i++) {
      const p = parcelas[i];
      const n = "Parcela " + (i + 1) + ": ";
      const v = numeroDigitado(p.valor);
      if (v === undefined) { erro("p" + i + "v", n + "confira o valor."); return; }
      const vence = lerDia(p.vence, "p" + i + "d", "o vencimento da parcela " + (i + 1));
      if (vence === undefined) return;
      const parte = p.paga ? null : numeroDigitado(p.parte);
      if (parte === undefined) { erro("p" + i + "x", n + "confira quanto já foi pago."); return; }
      const pago = p.paga || parte ? lerDia(p.pagoEm, "p" + i + "p", "o dia do pagamento da parcela " + (i + 1)) : null;
      if (pago === undefined) return;
      novas.push({ valor: v, vence_em: vence, paga: p.paga, pago_em: pago, valor_pago: parte || null });
    }
    // O cliente só vai quando mudou: senão a escolha já feita se perderia.
    const mudouContato = nome.trim() !== (c.cliente.nome || "") || telefone !== telefoneBonito(c.cliente.telefone) || cpf.trim() !== (c.cliente.cpf || "");
    const cliente = mudouContato || novo !== !!c.cliente.novo ? {
      nome: nome.trim() || null, telefone: telefone.trim() || null, cpf: cpf.trim() || null,
      ...(mudouContato ? {} : { codigo: c.cliente.codigo ?? null }), ...(novo ? { novo: true } : {}),
    } : null;
    setFalta(null);
    setSalvando(true);
    const recusa = await onSalvar({ compra_em: compra, valor: total, parcelas: novas, ...(cliente ? { cliente } : {}) });
    if (recusa) { setFalta({ onde: "geral", texto: recusa }); setSalvando(false); }
  }

  const ruim = (onde: string) => falta?.onde === onde;
  return (
    <ResponsiveSheet visible onClose={onFechar} onBackdropPress={() => {}} maxWidth={560} dataSet={{ cfgRoot: "" }} sheetStyle={[superficie("solid", 24), { padding: 0 }] as any}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 18, gap: 14 }} testID="folha-carne">
        <Text accessibilityRole="header" style={tx(19, C.ink, "800", { letterSpacing: -0.38 })}>{T.corrigir}</Text>
        <Campo rotulo="Cliente" valor={nome} escrever={(v: string) => { setFalta(null); setNome(v); }} testID="carne-cliente" maxLength={200} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <View style={metade}><Campo rotulo="Telefone" valor={telefone} escrever={(v: string) => setTelefone(telefoneBonito(v))} testID="carne-telefone" keyboardType="phone-pad" inputMode="tel" maxLength={25} /></View>
          <View style={metade}><Campo rotulo="CPF ou CNPJ" valor={cpf} escrever={setCpf} testID="carne-cpf" maxLength={30} /></View>
        </View>
        {jaExiste || novo ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
            <Text style={tx(14, C.ink2, "400", { flex: 1, minWidth: 0, lineHeight: 20 })}>
              {novo ? "Vai ser cadastrado como cliente novo." : "Vai para " + [jaExiste!.nome, telefoneBonito(jaExiste!.telefone)].filter(Boolean).join(", ") + ", que já está na loja. É outra pessoa?"}
            </Text>
            <Chave ligada={novo} onMudar={setNovo} rotulo="Cadastrar como cliente novo" testID="carne-cliente-novo" />
          </View>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          <View style={metade}><Campo rotulo="Dia da compra" valor={dia} escrever={(v: string) => { setFalta(null); setDia(maskBrDate(v)); }} testID="carne-dia" erro={ruim("dia")} {...diaNoCampo} /></View>
          <View style={metade}><Campo rotulo="Valor da compra" valor={valor} escrever={(v: string) => { setFalta(null); setValor(soValor(v)); }} testID="carne-valor" erro={ruim("valor")} {...dinheiroNoCampo} /></View>
        </View>

        {parcelas.map((p, i) => (
          <View key={i} testID={"carne-parcela-" + (i + 1)} style={[segundoNivel(18), { padding: 12, gap: 10 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
              <Text style={tx(14.5, C.ink, "800", { flex: 1, minWidth: 0 })}>{"Parcela " + (i + 1)}</Text>
              <LinkVioleta tamanho={13.5} onPress={() => { setFalta(null); setParcelas((l) => l.filter((_, k) => k !== i)); }} testID={"parcela-tirar-" + (i + 1)}>Tirar</LinkVioleta>
              <Text style={tx(13.5, C.ink2, "600", { marginLeft: 6 })}>Paga</Text>
              <Chave ligada={p.paga} onMudar={(v) => mudar(i, { paga: v, parte: "", pagoEm: v ? p.pagoEm : "" })} rotulo={"Parcela " + (i + 1) + " paga"} testID={"parcela-paga-" + (i + 1)} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <View style={metade}><Campo rotulo="Valor" valor={p.valor} escrever={(v: string) => mudar(i, { valor: soValor(v) })} testID={"parcela-valor-" + (i + 1)} erro={ruim("p" + i + "v")} {...dinheiroNoCampo} /></View>
              <View style={metade}><Campo rotulo="Vencimento" valor={p.vence} escrever={(v: string) => mudar(i, { vence: maskBrDate(v) })} testID={"parcela-vence-" + (i + 1)} erro={ruim("p" + i + "d")} {...diaNoCampo} /></View>
              {p.paga ? null : <View style={metade}><Campo rotulo="Já pago desta parcela" valor={p.parte} escrever={(v: string) => mudar(i, { parte: soValor(v) })} testID={"parcela-parte-" + (i + 1)} erro={ruim("p" + i + "x")} placeholder="0,00" {...dinheiroNoCampo} /></View>}
              {p.paga || numeroDigitado(p.parte) ? <View style={metade}><Campo rotulo="Dia do pagamento" valor={p.pagoEm} escrever={(v: string) => mudar(i, { pagoEm: maskBrDate(v) })} testID={"parcela-pago-" + (i + 1)} erro={ruim("p" + i + "p")} {...diaNoCampo} /></View> : null}
            </View>
          </View>
        ))}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <PilulaComIcone onPress={juntar} testID="carne-mais-parcela">Mais uma parcela</PilulaComIcone>
          <Text testID="carne-soma" style={tx(14, C.ink2, "600", { flexGrow: 1, flexShrink: 1, flexBasis: 180, lineHeight: 20, ...numeros })}>
            {"As parcelas somam " + reais(soma) + "." + (total && Math.round(total * 100) !== Math.round(soma * 100) ? " A compra é de " + reais(total) + "." : "")}
          </Text>
        </View>
        {falta ? <Aviso testID="carne-erro" texto={falta.texto} /> : null}
        <BotaoCheio estica d={D.certo} onPress={salvar} ocupado={salvando} testID="carne-salvar">Salvar</BotaoCheio>
        <View style={{ alignItems: "center" }}><LinkVioleta onPress={onFechar} testID="carne-cancelar">Voltar sem mudar</LinkVioleta></View>
      </ScrollView>
    </ResponsiveSheet>
  );
}
