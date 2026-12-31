// ============================================================
// AURA. — Vender sem cadastrar no Caixa (plano 2027, 2B, 30/12/2026)
//
// Mockup aprovado: F2-Caixa-sem-cadastro. Duas formas da mesma coisa:
//   - CaixaSemProdutos: a loja não tem nenhum produto. O valor ocupa a tela e
//     "Cobrar" conclui a venda ali mesmo;
//   - LinhaSemCadastro: a loja tem produtos. Abre pelo botão junto da busca e
//     põe a linha no carrinho, onde tudo segue como sempre.
//
// O leitor de código com o cursor num destes campos não escreve nele: a leitura
// segue para o carrinho (useLeitorNoCampo), como na quantidade e no preço.
// ============================================================
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula, IconeSeta } from "@/components/screens/vendas/vendasVidro";
import { GRAD_BTN } from "@/components/whatsapp/waVisual";
import { useMandaFoto } from "@/components/manda-foto/useMandaFoto";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { abrirMandaFoto } from "@/utils/abrirMandaFoto";
import { ROTA_NOVO_PRODUTO_E_CAIXA } from "@/utils/checkinDestino";
import { NOME_MAX, TEXTOS_SEM_CADASTRO as T, nomeDigitado, reais, pareceCodigo, valorDaVenda } from "@/utils/vendaSemCadastro";

export type VendaDigitada = { nome: string | null; valor: number };

const LINHA = { flexDirection: "row" as const, alignItems: "center" as const };
const CAMPO: any = {
  borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.fld, color: C.ink, paddingHorizontal: 14,
  ...(WEB ? { outlineStyle: "none" } : {}),
};

/** O valor e o nome digitados, com o leitor de código do lado de fora. */
function useDigitacao(onScan?: (code: string) => void, nomeInicial = "") {
  const [texto, setTexto] = useState("");
  const [nome, setNome] = useState(nomeInicial);
  const [falta, setFalta] = useState(false);
  const valor = valorDaVenda(texto);
  const escreverValor = (v: string) => { setFalta(false); setTexto(v.replace(/[^\d.,]/g, "").slice(0, 14)); };
  const campoDoValor = useRef<any>(null);
  const ligarNoValor = useLeitorNoCampo({ escrever: escreverValor, onLeitura: onScan });
  const ligarNoNome = useLeitorNoCampo({ escrever: setNome, onLeitura: onScan });
  return {
    texto, nome, setNome, valor, falta, escreverValor, campoDoValor, ligarNoNome,
    ligarNoValor: useRef((n: any) => {
      campoDoValor.current = n;
      ligarNoValor(n);
      // O contorno do foco é da caixa inteira, com o "R$" dentro (CampoDoValor).
      n?.style?.setProperty?.("outline", "none", "important");
    }).current,
    limpar: () => { setTexto(""); setNome(""); setFalta(false); },
    /** Só com valor. Sem ele, avisa e volta ao campo. */
    pegar: (): VendaDigitada | null => {
      if (valor === null) { if (pareceCodigo(texto)) setTexto(""); setFalta(true); campoDoValor.current?.focus?.(); return null; }
      return { nome: nomeDigitado(nome), valor };
    },
    /** Saiu do campo: "129" vira "129,00". */
    arrumar: () => { if (valor !== null) setTexto(reais(valor).slice(3)); },
  };
}

function CampoDoValor({ d, grande, foco, onEnter }: { d: ReturnType<typeof useDigitacao>; grande?: boolean; foco?: boolean; onEnter: () => void }) {
  const [comFoco, setComFoco] = useState(false);
  const letra = tx(grande ? 30 : 18, C.ink, "800", { letterSpacing: grande ? -0.9 : -0.3, lineHeight: undefined });
  return (
    <View style={{ gap: 6 }}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{T.valor}</Text>
      <Pressable
        onPress={() => d.campoDoValor.current?.focus?.()} accessible={false} {...(WEB ? ({ tabIndex: -1 } as any) : {})}
        style={[CAMPO, LINHA, { gap: grande ? 8 : 6, minHeight: grande ? 68 : 52 }, comFoco && { borderColor: C.ring }, comFoco && WEB && ({ outlineStyle: "solid", outlineWidth: 2, outlineOffset: 2, outlineColor: C.ring } as any), d.falta && { borderColor: C.erro }]}
      >
        <Text style={[letra, !d.texto && { color: C.ink3 }]}>R$</Text>
        <TextInput
          ref={d.ligarNoValor}
          testID="sem-cadastro-valor"
          style={[letra, { flex: 1, minWidth: 0, minHeight: grande ? 64 : 50, padding: 0 }, WEB ? ({ outlineStyle: "none" } as any) : null]}
          value={d.texto}
          onChangeText={d.escreverValor}
          onFocus={() => setComFoco(true)}
          onBlur={() => { setComFoco(false); d.arrumar(); }}
          onSubmitEditing={onEnter}
          blurOnSubmit={false}
          autoFocus={foco}
          selectTextOnFocus
          placeholder="0,00"
          placeholderTextColor={C.ink3}
          keyboardType="decimal-pad"
          inputMode="decimal"
          autoComplete="off"
          accessibilityLabel={T.valor}
        />
      </Pressable>
      {d.falta ? <Text testID="sem-cadastro-falta" accessibilityLiveRegion="polite" style={tx(13, C.erro, "600")}>{T.faltaValor}</Text> : null}
    </View>
  );
}

function CampoDoNome({ d, campoRef, onEnter }: { d: ReturnType<typeof useDigitacao>; campoRef?: any; onEnter: () => void }) {
  const [comFoco, setComFoco] = useState(false);
  // Um ref só do começo ao fim: um novo a cada letra religaria o leitor.
  const ligar = useRef((n: any) => { if (campoRef) campoRef.current = n; d.ligarNoNome(n); }).current;
  return (
    <View style={{ gap: 6 }}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{T.nome}</Text>
      <TextInput
        ref={ligar}
        testID="sem-cadastro-nome"
        style={[CAMPO, tx(16, C.ink, "600", { lineHeight: undefined }), { minHeight: 52 }, comFoco && { borderColor: C.ring }]}
        value={d.nome}
        onChangeText={d.setNome}
        onFocus={() => setComFoco(true)}
        onBlur={() => setComFoco(false)}
        onSubmitEditing={onEnter}
        maxLength={NOME_MAX}
        placeholder={T.exemplo}
        placeholderTextColor={C.ink3}
        autoComplete="off"
        accessibilityLabel={T.nome}
      />
    </View>
  );
}

export function BotaoCobrar({ children, onPress, disabled, testID, cheio }: { children: string; onPress: () => void; disabled?: boolean; testID: string; cheio?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!disabled, busy: !!disabled }} style={[{
      ...LINHA, gap: 12, minHeight: 54, borderRadius: 999, paddingLeft: 22, paddingRight: 9, backgroundColor: "#7c3aed", opacity: disabled ? 0.6 : 1,
      alignSelf: cheio ? "stretch" : "flex-start", justifyContent: "space-between",
    }, WEB ? ({
      backgroundImage: GRAD_BTN, cursor: disabled ? "default" : "pointer",
      boxShadow: "0 0 0 1.5px rgba(236,228,255,.8), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px 0 rgba(0,0,0,.25), 0 12px 28px rgba(60,20,140,.45)",
    } as any) : null]}>
      <Text style={tx(16, "#fff", "700", { flexShrink: 1 })}>{children}</Text>
      <View style={{ width: 36, height: 36, borderRadius: 18, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(9,9,11,.28)" }}>
        <IconeSeta size={17} />
      </View>
    </Pressable>
  );
}

function LinkSimples({ children, onPress, testID, alto = 44 }: { children: string; onPress: () => void; testID: string; alto?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ minHeight: alto, minWidth: alto, justifyContent: "center", flexShrink: 1 }}>
      <Text style={tx(14, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}

/** Pix, Cartão e Dinheiro. "Cartão" é crédito até a pessoa dizer que é débito: a nota precisa saber. */
function FormaDePagamento({ forma, onForma }: { forma: string; onForma: (f: string) => void }) {
  const cartao = forma === "cartao" || forma === "debito";
  const pilula = (texto: string, marcada: boolean, aoTocar: () => void, testID: string, peq?: boolean) => (
    <Pilula key={testID} on={marcada} onPress={aoTocar} testID={testID} peq={peq}
      extra={{ accessibilityState: { selected: marcada }, "aria-pressed": marcada }}
      estilo={{ flexGrow: peq ? 0 : 1, flexShrink: 1, flexBasis: peq ? "auto" : 0, minWidth: 0, paddingHorizontal: peq ? 14 : 6, minHeight: 44 }}>
      <Text style={tx(13.5, C.ink, marcada ? "700" : "600", WEB ? { whiteSpace: "nowrap" } : undefined)}>{texto}</Text>
    </Pilula>
  );
  return (
    <View style={{ gap: 6 }} accessibilityRole={"group" as any} accessibilityLabel={T.forma}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{T.forma}</Text>
      <View style={{ ...LINHA, gap: 8 }}>
        {pilula("Pix", forma === "pix", () => onForma("pix"), "sem-cadastro-pix")}
        {pilula("Cartão", cartao, () => { if (!cartao) onForma("cartao"); }, "sem-cadastro-cartao")}
        {pilula("Dinheiro", forma === "dinheiro", () => onForma("dinheiro"), "sem-cadastro-dinheiro")}
      </View>
      {cartao ? (
        <View style={{ ...LINHA, gap: 8 }}>
          {pilula(T.credito, forma === "cartao", () => onForma("cartao"), "sem-cadastro-credito", true)}
          {pilula(T.debito, forma === "debito", () => onForma("debito"), "sem-cadastro-debito", true)}
        </View>
      ) : null}
    </View>
  );
}

function Caminhos({ companyId, centro }: { companyId: string | null | undefined; centro: boolean }) {
  const router = useRouter();
  const modulos = useVisibleModules();
  const comEstoque = modulos.has("estoque");
  const foto = useMandaFoto(companyId, comEstoque && !!companyId);
  if (!comEstoque) return null;
  return (
    <View style={{ ...LINHA, gap: 12, justifyContent: centro ? "center" : "flex-start" }}>
      <LinkSimples testID="sem-cadastro-cadastrar" onPress={() => router.push(ROTA_NOVO_PRODUTO_E_CAIXA as any)}>{T.cadastrar}</LinkSimples>
      {foto.data?.ligado ? <Text style={tx(14, C.ink3)}>·</Text> : null}
      {foto.data?.ligado ? <LinkSimples testID="sem-cadastro-foto" onPress={() => abrirMandaFoto(router, { origem: "estoque" })}>{T.mandarFoto}</LinkSimples> : null}
    </View>
  );
}

export function CaixaSemProdutos({ celular, companyId, forma, onForma, comItens, ocupado, onCobrar, onAdicionar, onScan, antes }: {
  celular: boolean;
  companyId: string | null | undefined;
  forma: string;
  onForma: (f: string) => void;
  /** Já há uma venda no carrinho: quem cobra é o carrinho, aqui só se acrescenta. */
  comItens: boolean;
  ocupado: boolean;
  onCobrar: (v: VendaDigitada) => void;
  onAdicionar: (v: VendaDigitada) => void;
  onScan?: (code: string) => void;
  /** No celular, entre o título e o cartão: o botão do caixa aberto ou fechado. */
  antes?: ReactNode;
}) {
  useCfgBase();
  const d = useDigitacao(onScan);
  const nomeRef = useRef<any>(null);
  const fazer = (acao: (v: VendaDigitada) => void) => () => {
    if (ocupado) return;
    const v = d.pegar();
    if (!v) return;
    d.limpar();
    acao(v);
  };
  const adicionar = fazer(onAdicionar);
  const principal = comItens ? adicionar : fazer(onCobrar);
  const irParaONome = () => { if (d.valor === null) d.pegar(); else nomeRef.current?.focus?.(); };

  return (
    <View {...(WEB ? ({ dataSet: { cfgRoot: "" } } as any) : {})} testID="caixa-sem-produtos" style={{ gap: 14, width: "100%", maxWidth: celular ? undefined : 560 }}>
      {celular ? <Meta tamanho={11}>{T.meta}</Meta> : null}
      {celular ? <TituloCfg tamanho={38}>{T.titulo}</TituloCfg> : null}
      {antes}
      <View style={[superficie("dry", 20), { padding: 14 }]}>
        <Text style={tx(14.5, C.ink, "400", { lineHeight: 21 })}>{T.estoqueVazio}</Text>
      </View>
      <View style={[superficie("glass", 28), { padding: 16, gap: 14 }, animaRise(0)]}>
        <CampoDoValor d={d} grande foco={!celular && !comItens} onEnter={irParaONome} />
        <CampoDoNome d={d} campoRef={nomeRef} onEnter={principal} />
        {comItens ? null : <FormaDePagamento forma={forma} onForma={onForma} />}
      </View>
      <BotaoCobrar cheio onPress={principal} disabled={ocupado} testID="sem-cadastro-cobrar">{comItens ? T.adicionar : T.cobrar(d.valor)}</BotaoCobrar>
      {!comItens && d.valor !== null ? (
        <View style={{ alignItems: "center" }}>
          <LinkSimples testID="sem-cadastro-mais" onPress={adicionar}>{T.mais}</LinkSimples>
        </View>
      ) : null}
      <Caminhos companyId={companyId} centro />
    </View>
  );
}

/** O botão junto da busca, na loja que já tem produtos. */
export function BotaoVenderSemCadastro({ aberta, onPress }: { aberta: boolean; onPress: () => void }) {
  return (
    <Pilula onPress={onPress} on={aberta} testID="pdv-vender-sem-cadastro" extra={{ accessibilityState: { expanded: aberta } }} estilo={{ flexShrink: 0 }}>
      {T.vender}
    </Pilula>
  );
}

export function LinhaSemCadastro({ celular, solta, nomeInicial, onAdicionar, onFechar, onScan }: {
  celular: boolean;
  /** Dentro da folha do Caixa de uma mão: sem o cartão em volta. */
  solta?: boolean;
  /** O que a pessoa procurou e não achou. */
  nomeInicial?: string;
  onAdicionar: (v: VendaDigitada) => void;
  onFechar: () => void;
  onScan?: (code: string) => void;
}) {
  useCfgBase();
  const d = useDigitacao(onScan, nomeInicial || "");
  const raiz = useRef<any>(null);
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  // Esc aqui fecha só este bloco (os atalhos do Caixa não chegam a ver a tecla).
  useEffect(() => {
    const no = raiz.current;
    if (!WEB || !no || typeof no.addEventListener !== "function") return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); e.preventDefault();
      fechar.current();
    };
    no.addEventListener("keydown", tecla);
    return () => no.removeEventListener("keydown", tecla);
  }, []);
  const adicionar = () => { const v = d.pegar(); if (v) onAdicionar(v); };
  return (
    <View ref={raiz} {...(WEB ? ({ dataSet: { cfgRoot: "" } } as any) : {})} testID="linha-sem-cadastro"
      style={[solta ? null : [superficie("dry", 20), { padding: 14, marginBottom: 12 }], { gap: 12, flexDirection: celular ? "column" : "row", flexWrap: celular ? "nowrap" : "wrap", alignItems: celular ? "stretch" : "flex-end" }]}>
      <View style={celular ? null : { width: 170 }}><CampoDoValor d={d} foco onEnter={adicionar} /></View>
      <View style={celular ? null : { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 }}><CampoDoNome d={d} onEnter={adicionar} /></View>
      <View style={{ ...LINHA, gap: 10, justifyContent: "space-between" }}>
        <BotaoCobrar onPress={adicionar} testID="sem-cadastro-adicionar">{T.adicionar}</BotaoCobrar>
        <LinkSimples onPress={onFechar} testID="sem-cadastro-fechar" alto={solta ? 48 : undefined}>{T.fechar}</LinkSimples>
      </View>
    </View>
  );
}
