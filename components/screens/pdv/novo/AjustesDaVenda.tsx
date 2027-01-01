// Caixa novo: Desconto, Cupom, CPF na nota e Frete, embaixo dos itens. Um clique
// abre o campo já com o cursor. O valor vale enquanto se digita, como hoje.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TOM } from "@/components/painel-vidro/tons";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { Icon } from "@/components/Icon";
import { pedirCursorNaBusca } from "@/hooks/useCursorNaBusca";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { LIMITE_SEM_CONFIRMACAO_PCT, avisoDoLimite, resolverDescontoManual, textoDoPct } from "@/utils/descontoManual";
import { textoDoFrete } from "@/utils/frete";
import { maskCpf } from "@/lib/validators";
import { CUPOM_SEM_INTERNET, useCupom, type AlternarHandle, type CupomProps } from "../ActionToolbar";
import { DocDeQuemContratou, estadoDoCpf, type PropsDoCarrinho } from "../CartPanel";
import { PerguntaDoDesconto } from "../DiscountSection";
import { ParaOndeVai } from "../FreteSection";
import { fmtCurrency } from "../types";
import { entra, peca, semQuebra, v } from "./visual";

type Qual = "desconto" | "cupom" | "cpf" | "frete";
export type AjustesHandle = AlternarHandle & { abrirDesconto: () => void };

export type CupomDaVenda = Pick<CupomProps, "value" | "onChange" | "onValidate"> & { semInternet: boolean };

/** O campo em pílula, com o cursor ao abrir. O bipe com o cursor nele vai para a venda. */
function Campo({ valor, escrever, vazio, onEnter, onBlur, onScan, testID, numero, maiusculo, max, label, erro }: {
  valor: string; escrever: (v: string) => void; vazio: string; onEnter: () => void; onBlur?: () => void; onScan?: (c: string) => void;
  testID: string; numero?: boolean; maiusculo?: boolean; max?: number; label: string; erro?: boolean;
}) {
  const caixa = useRef<any>(null);
  const ligar = useLeitorNoCampo({ escrever, onLeitura: onScan });
  useEffect(() => { caixa.current?.focus?.(); caixa.current?.select?.(); }, []);
  return (
    <TextInput
      ref={(no) => { caixa.current = no; ligar(no as any); }} testID={testID} value={valor} onChangeText={escrever} onSubmitEditing={onEnter} onBlur={onBlur}
      placeholder={vazio} placeholderTextColor={C.ink3} accessibilityLabel={label} maxLength={max} blurOnSubmit={false}
      keyboardType={numero ? "decimal-pad" : "default"} autoCapitalize={maiusculo ? "characters" : "none"}
      style={[v.campo, erro && { borderColor: TOM.ruim.cheio }]}
    />
  );
}

export const AjustesDaVenda = forwardRef<AjustesHandle, { cart: PropsDoCarrinho; cupom: CupomDaVenda; temItens: boolean; soVales: boolean; lados: number; /** No passo Receber só a conta fica; as teclas de cada campo continuam abrindo o dele. */ recebendo?: boolean; /** O campo abriu (true) ou a conta mudou: a venda acerta a rolagem. */ onAbrir?: (campo: boolean) => void }>(
  function AjustesDaVenda({ cart, cupom, temItens, soVales, lados, recebendo, onAbrir }, handleRef) {
    const [qual, setQual] = useState<Qual | null>(null);
    const agora = useRef(qual);
    agora.current = qual;
    const f = cart.frete;
    const confirmacao = cart.discountConfirm;
    const semCupom = cupom.semInternet && !cupom.value;

    const abrir = (q: Qual) => { if (q === "frete" && f && !f.open) f.onToggle(); setQual(q); };
    const fechar = () => {
      const estava = agora.current;
      if (!estava) return false;
      // Frete aberto e sem valor: o mesmo que "Sem frete".
      if (estava === "frete" && f && !(f.amount > 0)) f.onClear();
      setQual(null);
      pedirCursorNaBusca();
      return true;
    };
    const vivo = useRef({ abrir, fechar });
    vivo.current = { abrir, fechar };
    useImperativeHandle(handleRef, () => ({
      alternar: () => { if (agora.current === "cupom") vivo.current.fechar(); else vivo.current.abrir("cupom"); },
      abrirDesconto: () => vivo.current.abrir("desconto"),
      fechar: () => vivo.current.fechar(),
    }), []);
    // Venda limpa: nenhum campo fica aberto para a próxima.
    const tinha = useRef(temItens);
    useEffect(() => { if (tinha.current && !temItens) setQual(null); tinha.current = temItens; }, [temItens]);
    useEffect(() => { if (recebendo) setQual(null); }, [recebendo]);
    useEffect(() => { if (semCupom && agora.current === "cupom") setQual(null); }, [semCupom]);
    const c = useCupom({ onChange: cupom.onChange, onValidate: cupom.onValidate, onDone: () => { setQual(null); pedirCursorNaBusca(); } });

    const comDesconto = !!cart.setDiscountType && !!cart.setDiscountValue && !!cart.clearDiscount && !soVales;
    const tipo = cart.discountType || "%";
    const d = resolverDescontoManual(cart.subtotal, tipo, cart.discountValue || "");
    const avisoDoDesconto = avisoDoLimite(d);
    const comCpf = !!cart.onCpfNaNotaChange && !soVales;
    const cpf = estadoDoCpf(cart.cpfNaNota);
    const temDoc = !!(cart.cpfNaNota || "").trim();
    // Enquanto se digita, o valor do desconto já está embaixo do campo: a linha dele na conta espera o campo fechar.
    const digitando = qual === "desconto" && comDesconto && (cart.manualDiscountAmount || 0) > 0 && Math.abs(cart.discountAmount - (cart.manualDiscountAmount || 0)) < 0.005;
    const linhaDoDesconto = cart.discountAmount > 0 && !digitando;
    const temResumo = linhaDoDesconto || !!(f && f.amount > 0);
    // O campo e as linhas da conta tiram altura dos itens: o escolhido continua à vista.
    useEffect(() => { if (qual || temResumo) onAbrir?.(!!qual); }, [qual, temResumo, cart.discountAmount > 0, !!avisoDoDesconto]);
    const pergunta = confirmacao ? <PerguntaDoDesconto confirmacao={confirmacao} /> : null;
    // Venda vazia: pronto e escondido, para o primeiro item só mostrar.
    const escondido: any = (!temItens || recebendo) && !qual && !temResumo && !cart.discountPending && !(cupom.value && !recebendo) ? { display: "none" } : null;

    const terminarDesconto = () => { confirmacao?.aoTerminarDeDigitar?.(); fechar(); };
    const botao = (q: Qual, texto: string, tem?: boolean, extra?: { desligado?: boolean; ruim?: boolean; testID: string }) => (
      <Pressable
        key={q} testID={extra?.testID} disabled={extra?.desligado} accessibilityRole="button"
        {...(WEB ? ({ "aria-expanded": qual === q } as any) : null)} onPress={() => (qual === q ? fechar() : abrir(q))}
        style={({ hovered }: any) => ({ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 4, opacity: extra?.desligado ? 0.5 : hovered ? 0.8 : 1, flexShrink: 1, minWidth: 0 })}
      >
        {tem ? null : <Text style={tx(13, C.acc2, "600")}>+</Text>}
        <Text style={tx(13, extra?.ruim ? TOM.ruim.texto : tem ? TOM.bom.texto : qual === q ? C.ink : C.ink3, "600", semQuebra)} numberOfLines={1}>{texto}</Text>
      </Pressable>
    );
    const linha: any = { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 2, paddingBottom: 8 };
    const aplicar = (fazer: () => void, desligado?: boolean) => <Pilula onPress={fazer} disabled={desligado} testID="ajuste-aplicar">{T.aplicar}</Pilula>;
    const recado = (texto: string, cor: string, testID?: string) => <Text testID={testID} style={[tx(12.5, cor, "600", { lineHeight: 17 }), { paddingBottom: 6 }]}>{texto}</Text>;
    const conta = (rotulo: string, valor: string, bom?: boolean, tirar?: { fazer: () => void; label: string; testID: string }, testID?: string) => (
      <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 24 }}>
        <Text style={[tx(13, C.ink3), { flexShrink: 1 }]} numberOfLines={1}>{rotulo}</Text>
        {tirar ? (
          <Pressable onPress={tirar.fazer} hitSlop={8} accessibilityRole="button" accessibilityLabel={tirar.label} testID={tirar.testID} style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center" }}>
            <Icon name="x" size={12} color={C.ink3} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }} />
        <Text style={tx(13, bom ? TOM.bom.texto : C.ink3, bom ? "700" : "400", semQuebra)}>{valor}</Text>
      </View>
    );

    return (
      <>
      <View style={[{ paddingHorizontal: lados, paddingTop: 4 }, escondido]} testID="caixa-novo-ajustes">
        {recebendo ? null : <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 4 }}>
          {comDesconto ? botao("desconto", T.desconto, false, { testID: "ajuste-desconto" }) : null}
          {botao("cupom", cupom.value ? cupom.value.code : T.cupom, !!cupom.value, { testID: "caixa-acao-cupom", desligado: semCupom })}
          {comCpf ? botao("cpf", T.cpf, temDoc, { testID: "ajuste-cpf", ruim: !cart.tomador && cpf === "invalid" }) : null}
          {f && !soVales ? botao("frete", T.frete, false, { testID: "cta-frete", desligado: !!cart.isProcessing }) : null}
        </View>}

        {qual === "desconto" && comDesconto ? (
          <View style={entra} {...peca("campo")}>
            <View style={linha}>
              <View style={{ flexDirection: "row", borderRadius: 999, borderWidth: 1, borderColor: C.line2, minHeight: 44, padding: 3 }}>
                {(["%", "R$"] as const).map((t) => (
                  <Pressable key={t} onPress={() => cart.setDiscountType!(t)} accessibilityRole="button" accessibilityLabel={T.desconto + " em " + t} {...(WEB ? ({ "aria-pressed": tipo === t } as any) : null)}
                    testID={"desconto-em-" + (t === "%" ? "porcento" : "reais")}
                    style={{ minWidth: 36, paddingHorizontal: 8, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: tipo === t ? C.sel : "transparent" }}>
                    <Text style={tx(13, tipo === t ? C.ink : C.ink3, "600")}>{t}</Text>
                  </Pressable>
                ))}
              </View>
              <Campo testID="desconto-campo" label={tipo === "%" ? T.descontoEmPorcento : T.descontoEmReais} vazio={tipo === "%" ? T.descontoEmPorcento : T.descontoEmReais} valor={cart.discountValue || ""}
                escrever={cart.setDiscountValue!} onEnter={terminarDesconto} onBlur={() => confirmacao?.aoTerminarDeDigitar?.()} onScan={cart.onScan} numero max={10} erro={!!avisoDoDesconto || !!cart.discountPending} />
              {aplicar(terminarDesconto)}
            </View>
            {avisoDoDesconto ? recado(avisoDoDesconto, TOM.ruim.texto, "desconto-aviso-limite") : null}
            {!avisoDoDesconto && d.valor > 0 ? recado(textoDoPct(d.pct) + " de " + fmtCurrency(cart.subtotal) + " = -" + fmtCurrency(cart.manualDiscountAmount || 0), C.ink3, "desconto-valor") : null}
          </View>
        ) : null}
        {cart.discountPending ? recado(`Acima de ${LIMITE_SEM_CONFIRMACAO_PCT}%: confirme o desconto antes de finalizar.`, TOM.atenc.texto, "desconto-pendente") : null}

        {qual === "cupom" ? (
          <View style={entra} {...peca("campo")}>
            {cupom.semInternet ? recado(CUPOM_SEM_INTERNET, C.ink3, "cupom-sem-internet") : (
              <View style={linha}>
                <Campo testID="cupom-campo" label={T.codigoDoCupom} vazio={T.codigoDoCupom} valor={c.code} escrever={c.escrever} onEnter={c.apply} maiusculo />
                {aplicar(c.apply, c.busy || !c.code.trim())}
              </View>
            )}
            {c.err ? recado(c.err, TOM.ruim.texto, "cupom-erro") : null}
            {cupom.value ? (
              <Pressable onPress={() => { cupom.onChange(null); fechar(); }} accessibilityRole="button" testID="cupom-remover" style={{ minHeight: 32, justifyContent: "center", alignSelf: "flex-start" }}>
                <Text style={tx(13, TOM.ruim.texto, "600")}>Remover cupom</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {qual === "cpf" && comCpf ? (cart.tomador ? (
          <View style={[entra, { paddingBottom: 8 }]}><DocDeQuemContratou valor={cart.cpfNaNota || ""} onChange={(x) => cart.onCpfNaNotaChange?.(x)} tomador={cart.tomador} /></View>
        ) : (
          <View style={entra} {...peca("campo")}>
            <View style={linha}>
              <Campo testID="cpf-campo" label={T.cpf} vazio={T.cpf} valor={cart.cpfNaNota || ""} escrever={(x) => cart.onCpfNaNotaChange?.(maskCpf(x))} onEnter={fechar} onScan={cart.onScan} numero max={14} erro={cpf === "invalid"} />
              {aplicar(fechar)}
            </View>
          </View>
        )) : null}
        {comCpf && !cart.tomador && cpf === "invalid" ? recado("CPF inválido — confira os dígitos", TOM.ruim.texto) : null}

        {qual === "frete" && f && !soVales ? (
          <View style={[entra, { paddingBottom: 6 }]} testID="frete-secao" {...peca("campo")}>
            <View style={linha}>
              <Campo testID="frete-valor" label={T.valorDoFrete} vazio={T.valorDoFrete} valor={f.value} escrever={(x) => f.onChange(textoDoFrete(x))} onEnter={fechar} onScan={cart.onScan} numero max={9} />
              {aplicar(fechar)}
            </View>
            <ParaOndeVai customerName={f.customerName} onPickCustomer={f.onPickCustomer} entregaResumo={f.entregaResumo} faltaEndereco={f.faltaEndereco} />
          </View>
        ) : null}

        {temResumo ? (
          <View style={{ paddingBottom: 4 }}>
            {conta(cart.subtotalLabel || T.subtotal, fmtCurrency(cart.subtotal + (cart.vales ? cart.vales.total : 0)), false, undefined, "resumo-subtotal")}
            {linhaDoDesconto ? conta(T.desconto + (cart.discountLabel ? " · " + cart.discountLabel : ""), "− " + fmtCurrency(cart.discountAmount), true,
              (cart.manualDiscountAmount || 0) > 0 && cart.clearDiscount ? { fazer: cart.clearDiscount, label: T.tirarDesconto, testID: "desconto-tirar" } : undefined, "resumo-desconto") : null}
            {f && f.amount > 0 ? conta(T.frete, fmtCurrency(f.amount), false, { fazer: f.onClear, label: T.tirarFrete, testID: "frete-tirar" }, "resumo-frete") : null}
          </View>
        ) : null}
      </View>
      {pergunta}
      </>
    );
  },
);
