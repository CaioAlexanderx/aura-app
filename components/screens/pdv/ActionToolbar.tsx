// ============================================================
// AURA. -- PDV/Caixa · Barra de ações
// Cliente · Vendedora · Cupom · Troca ou devolução · [Crediário]
//
// 24/04 · theme-aware glass bg + dropdown z-index hardening.
// 05/05 · popover ganha minWidth 320 + right:0.
// 06/05 · scanner não fecha popover após bipe.
// 07/05 · ActTroca — 5º card, F5, sem popover.
// 07/05 · fix scanner: removido mousedown outside-click do ActBarcode.
// 11/05 · ActBarcode redesenhado — scanner GLOBAL, card vira indicador.
// 14/05 · ActCrediario (F6) — removido em 18/10/2026: nada o renderizava; o crediário
//          abre pela forma de pagamento (handleFinalize), não por atalho.
// 16/05 · COMPACT MODE em viewports estreitos (<960px).
// 17/05 · Threshold ajustado para <480px (só mobile portrait).
// 13/06 · ActTroca: label "Trocar" → "Trocar / Devolver".
// 29/08 · ActPerson vira forwardRef e expõe `open()` (PersonPickerHandle) —
//          é o mesmo popover de sempre, só com um jeito do rodapé do carrinho
//          pedir a abertura. Sem isso os avisos "Cliente obrigatório" /
//          "Vendedora obrigatória" continuariam sendo texto morto.
// 29/08 · ActPerson ganha `recentCount`: com a busca vazia, os N primeiros
//          options entram sob "Atendidos recentemente" e o resto sob
//          "Todos os clientes". A ordenação em si vem pronta do usePdvState.
//
// 16/09/2026 (Fase 0 · I0.3) — os cards viram BOTÕES DE TEXTO:
//   - Os cards de 52px tinham ícone grande + rótulo em duas linhas e
//     truncavam em qualquer viewport real ("Selecionar vended…",
//     "Iniciar troca ou dev…"). Pior: o Caio, que conhece o app de cor, não
//     distinguia um ícone do outro — pro lojista era ainda pior.
//   - Agora cada ação é um botão de 40px escrito por extenso, com largura
//     natural (nada de grid de colunas iguais, que era a origem do truncamento)
//     e o atalho F2–F5 ao lado.
//   - O que é obrigatório pela política do Caixa ganha um ponto âmbar até ser
//     preenchido; depois o botão passa a mostrar o valor ("Cliente: Simone").
//   - O leitor de código sai da barra: o estado virou chip na linha da busca
//     (ScannerStatusChip) e sobra aqui só o acesso discreto à digitação manual.
//   - Mobile: Cliente, Vendedora e "Mais…" — Cupom e Troca moram no Mais.
//
// 17/11/2026 (p-155 / A3): a etiqueta da tecla (F1–F5) vem do mapa único
// (utils/atalhosDoCaixa) pelo EtiquetaDeTecla: 11 px, no Mac ⌥ (a tecla F
// pede fn lá), e só com mouse e teclado — no toque some, inclusive as
// F1–F5 que apareciam antes.
// ============================================================
import { TESTID_DO_SELETOR } from "@/hooks/useCursorNaBusca";
import { useState, useRef, useEffect, forwardRef, useImperativeHandle, Fragment } from "react";
import { View, Text, Pressable, StyleSheet, Platform, TextInput, ActivityIndicator } from "react-native";
import { Colors, Glass, IS_DARK_MODE } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { IS_WEB, webOnly } from "./types";
import { EtiquetaDeTecla } from "./EtiquetaDeTecla";
import type { AcaoDoCaixa } from "@/utils/atalhosDoCaixa";
import { TEXTOS_DO_VALE } from "@/utils/valePresente";
import { ValePresentePainel } from "./ValePresentePainel";
import type { ValeDoCaixa } from "./ValePresenteBox";
// ap-32: sem internet (app para PC) cupom e troca ficam desligados com o motivo escrito.
import { MOTIVO_SEM_INTERNET } from "@/lib/offline/conexaoDoCaixa";

// ─── Rótulos ─────────────────────────────────────────────────
// `curto` é o que aparece escrito no botão (largura natural, nunca trunca);
// `longo` é a frase inteira, que vai pro accessibilityLabel e pro tooltip.
export const ACT_LABELS = {
  cliente:   { curto: "Cliente",             longo: "Vincular cliente à venda" },
  vendedora: { curto: "Vendedora",           longo: "Selecionar a vendedora da venda" },
  cupom:     { curto: "Cupom",               longo: "Aplicar cupom de desconto" },
  troca:     { curto: "Troca ou devolução",  longo: "Iniciar uma troca ou devolução" },
  vale:      { curto: TEXTOS_DO_VALE.nome,   longo: TEXTOS_DO_VALE.acao },
  leitor:    { curto: "Digitar código",      longo: "Digitar um código de barras à mão (o leitor USB/Bluetooth continua ativo)" },
  mais:      { curto: "Mais…",               longo: "Mais ações do caixa: cupom, troca ou devolução e vale-presente" },
} as const;

/** Botão preenchido mostra o valor: "Cliente: Simone". Vazio, só o rótulo. */
export function rotuloDoBotao(rotulo: string, valor?: string | null): string {
  const v = String(valor || "").trim();
  return v ? rotulo + ": " + v : rotulo;
}

/** Texto lido por leitor de tela / tooltip: frase inteira + atalho. */
export function a11yDoBotao(longo: string, atalho?: string | null, valor?: string | null): string {
  const v = String(valor || "").trim();
  const base = v ? longo + ". Agora: " + v : longo;
  return atalho ? base + " (" + atalho + ")" : base;
}

// ─── Shell do botão de texto ─────────────────────────────────
function ActBtn({
  rotulo, valor, pendente, acao, onClick, disabled, a11y, ativo, discreto, motivo, testID,
}: {
  rotulo: string;
  valor?: string | null;
  /** Obrigatório pela política do Caixa e ainda vazio → ponto âmbar. */
  pendente?: boolean;
  /** 17/11/2026 (p-155): a etiqueta de tecla vem do mapa (utils/atalhosDoCaixa),
   *  no sistema do aparelho, e só com mouse e teclado (EtiquetaDeTecla). */
  acao?: AcaoDoCaixa | null;
  onClick?: () => void;
  disabled?: boolean;
  a11y: string;
  ativo?: boolean;
  /** Ação secundária (entrada manual do leitor): sem preenchimento. */
  discreto?: boolean;
  /** ap-32: por que está desligado, escrito embaixo do rótulo (sem hover). */
  motivo?: string | null;
  testID?: string;
}) {
  const temValor = !!String(valor || "").trim();
  const webBox = webOnly({
    background: discreto ? "transparent" : ativo || temValor ? "rgba(124,58,237,0.14)" : Glass.card,
    border: "1px solid " + (discreto ? Glass.lineFaint : ativo || temValor ? "rgba(124,58,237,0.45)" : Glass.lineBorderCard),
    backdropFilter: discreto ? "none" : "blur(10px)",
    WebkitBackdropFilter: discreto ? "none" : "blur(10px)",
    transition: "all 0.18s cubic-bezier(0.4,0,0.2,1)",
    cursor: disabled ? "not-allowed" : "pointer",
    whiteSpace: "nowrap",
    ...(motivo ? { borderStyle: "dashed" } : null),
  });

  return (
    <Pressable
      onPress={() => { if (!disabled && onClick) onClick(); }}
      accessibilityLabel={motivo ? a11y + ". " + motivo : a11y}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      // RNW repassa className; a regra @media (hover: none) que neutraliza o
      // realce de hover em touch vive no CaixaDesignStyle (regra 7 do CLAUDE.md).
      {...(IS_WEB ? ({ className: "caixa-chip" } as any) : {})}
      style={[
        s.btn,
        motivo && s.btnComMotivo,
        disabled && s.btnDisabled,
        Platform.OS === "web"
          ? (webBox as any)
          : { backgroundColor: temValor ? Colors.violetD : Colors.bg3, borderWidth: 1, borderColor: temValor ? Colors.border2 : Colors.border },
      ] as any}
    >
      {pendente && (
        <View style={s.pendente}>
          {IS_WEB && (
            <span aria-hidden style={{
              position: "absolute", inset: -2, borderRadius: "50%",
              background: "rgba(245,158,11,0.45)",
              animation: "caixaPulse 2s ease-in-out infinite",
              pointerEvents: "none",
            } as any} />
          )}
        </View>
      )}
      {motivo ? (
        <View>
          <Text style={[s.rotulo, temValor && s.rotuloComValor]}>{temValor ? rotulo + ":" : rotulo}</Text>
          <Text style={s.motivo}>{motivo}</Text>
        </View>
      ) : (
        <Text style={[s.rotulo, temValor && s.rotuloComValor, discreto && s.rotuloDiscreto]}>
          {temValor ? rotulo + ":" : rotulo}
        </Text>
      )}
      {temValor && (
        <Text numberOfLines={1} style={s.valor}>{String(valor).trim()}</Text>
      )}
      {acao ? <EtiquetaDeTecla acao={acao} /> : null}
    </Pressable>
  );
}

// ─── Entrada manual de código (botão F1 e "Mais…" do mobile) ──
export function CodigoManualForm({
  onScan, listening, lastCode, onDone, autoFocus = true,
}: {
  onScan: (code: string) => void;
  listening?: boolean;
  lastCode?: string | null;
  onDone?: () => void;
  /** No "Mais…" quem recebe o foco é o campo do cupom, não este. */
  autoFocus?: boolean;
}) {
  const [manual, setManual] = useState("");
  const inputRef = useRef<TextInput | null>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => {
      const el: any = inputRef.current;
      if (el && typeof el.focus === "function") el.focus();
    }, 50);
    return () => clearTimeout(t);
  }, [autoFocus]);

  function submit() {
    const code = manual.trim();
    if (!code) return;
    onScan(code); setManual(""); onDone?.();
  }

  return (
    <>
      <Text style={popS.manualHint}>
        {listening
          ? "O leitor USB/Bluetooth está lendo — pode bipar a qualquer momento. Use este campo só pra digitar um código à mão."
          : "O leitor está pausado enquanto outra janela está aberta. Você ainda pode digitar o código aqui."}
        {lastCode ? " Último código lido: " + lastCode + "." : ""}
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput
          ref={inputRef} value={manual} onChangeText={setManual}
          onSubmitEditing={submit}
          placeholder="Digite o código…" placeholderTextColor={Colors.ink3}
          style={[popS.input, { flex: 1 }] as any} returnKeyType="search"
        />
        <Pressable onPress={submit} disabled={!manual.trim()}
          style={[popS.applyWide, !manual.trim() && { opacity: 0.5 }]}>
          <Text style={popS.applyWideTxt}>Adicionar</Text>
        </Pressable>
      </View>
    </>
  );
}

// ═══════════ 1) Leitor — entrada manual de código ═══════════
// O leitor USB/Bluetooth é global e continua escutando sozinho; o estado dele
// virou chip na linha da busca. Aqui fica só o acesso discreto à digitação
// manual, com o F1 de sempre.
// 17/11/2026 (p-153): a tecla F1 saiu daqui. Quem escuta é o listener único
// da tela (hooks/useAtalhosDoCaixa), que chama `alternar()` pelo ref.
export type AlternarHandle = {
  alternar: () => void;
  /** 17/11/2026 (p-154): Esc. Devolve true se estava aberto (fechou algo). */
  fechar: () => boolean;
};

export const ActBarcode = forwardRef<AlternarHandle, {
  onScan: (code: string) => void;
  listening?: boolean;
  lastCode?: string | null;
}>(function ActBarcode({
  onScan, listening = true, lastCode = null,
}, handleRef) {
  const [open, setOpen] = useState(false);
  const abertoRef = useRef(open);
  abertoRef.current = open;
  useImperativeHandle(handleRef, () => ({
    alternar: () => setOpen(o => !o),
    fechar: () => { const estava = abertoRef.current; setOpen(false); return estava; },
  }), []);

  const wrapStyle: any = { position: "relative", zIndex: open ? 500 : 1 };

  return (
    <View style={wrapStyle}>
      <ActBtn
        rotulo={ACT_LABELS.leitor.curto}
        acao="codigoManual"
        discreto
        ativo={open}
        onClick={() => setOpen(o => !o)}
        a11y={a11yDoBotao(ACT_LABELS.leitor.longo, "F1")}
      />
      {open && (
        <PopShell align="right">
          <View style={popS.scannerHeader}>
            <Text style={popS.title}>Entrada manual</Text>
            <Pressable onPress={() => setOpen(false)} style={popS.closeBtn} accessibilityLabel="Fechar">
              <Icon name="x" size={14} color={Colors.ink3} />
            </Pressable>
          </View>
          <CodigoManualForm onScan={onScan} listening={listening} lastCode={lastCode}
            onDone={() => setOpen(false)} />
        </PopShell>
      )}
    </View>
  );
});

// ═══════════ 2) Person picker (vendedora OR cliente) ═══════════
type PersonKind = "vendedora" | "cliente";

/** Handle imperativo mínimo — só o que o rodapé do carrinho precisa. */
export type PersonPickerHandle = {
  open: () => void;
  /** 17/11/2026 (p-153): F2/F3 abrem e fecham (listener único da tela). */
  alternar: () => void;
  /** 17/11/2026 (p-154): Esc. Devolve true se estava aberto (fechou algo). */
  fechar: () => boolean;
};

type ActPersonProps = {
  kind: PersonKind;
  shortcut: string;
  value: { id: string; name: string; subtitle?: string } | null;
  onChange: (v: { id: string; name: string; subtitle?: string } | null) => void;
  /** semEndereco (09/11/2026, só cliente): true = selo "sem endereço",
   *  false = selo "entrega", ausente = sem selo (vendedora). */
  options: { id: string; name: string; subtitle?: string; semEndereco?: boolean }[];
  /** Vendedora (03/11/2026): recebe o nome já digitado na busca/nome livre. */
  onAddNew?: (nomeSugerido?: string) => void;
  fallbackText?: string;
  searchable?: boolean;
  addable?: boolean;
  disabled?: boolean;
  disabledHint?: string;
  /** Obrigatório pelas políticas do Caixa (Configurações) e ainda vazio. */
  required?: boolean;
  /** Quantos dos primeiros `options` são "recentes" (só vale com busca vazia). */
  recentCount?: number;
  /** 31/12/2026 (Caixa novo): outro desenho do botão, com o mesmo seletor. Ausente = a barra de sempre. */
  botao?: (b: { valor: string | null; pendente: boolean; aberto: boolean; disabled: boolean; a11y: string; onPress: () => void }) => React.ReactNode;
  lado?: "left" | "right";
  /** Largura da janela do seletor, quando a coluna é mais estreita que ela. */
  largura?: number;
};

/** "Uma mão" (31/12/2026): liga o Caixa de uma mão. O desenho é o dos vizinhos (44 px); o toque tem 48. */
export function ActUmaMao({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: false }} aria-checked={false} accessibilityLabel="Caixa de uma mão" testID="chave-uma-mao"
      style={[{ minHeight: 48, justifyContent: "center" }, webOnly({ cursor: "pointer" }) as any]}>
      <View {...(IS_WEB ? ({ className: "caixa-chip" } as any) : {})} style={[s.btn, webOnly({ background: Glass.card, border: "1px solid " + Glass.lineBorderCard, backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", whiteSpace: "nowrap" }) as any]}>
        <Text style={s.rotulo}>Uma mão</Text>
      </View>
    </Pressable>
  );
}

export const ActPerson = forwardRef<PersonPickerHandle, ActPersonProps>(function ActPerson({
  kind, shortcut, value, onChange, options,
  onAddNew, fallbackText, searchable, addable, disabled, disabledHint, required, recentCount, botao, lado, largura,
}, handleRef) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [freeText, setFreeText] = useState("");
  const wrapRef = useRef<any>(null);
  const abertoRef = useRef(open);
  abertoRef.current = open;
  const rot = kind === "vendedora" ? ACT_LABELS.vendedora : ACT_LABELS.cliente;

  // Mesma porta que o atalho de teclado já usava — só exposta pra fora.
  useImperativeHandle(handleRef, () => ({
    open: () => {
      if (disabled) return;
      setOpen(true);
      // No mobile o carrinho fica bem abaixo da toolbar: abrir o popover sem
      // trazer o card pra tela deixaria o lojista sem ver onde clicar.
      const el: any = wrapRef.current;
      if (IS_WEB && el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    },
    alternar: () => {
      if (disabled) return;
      setOpen(o => !o);
    },
    fechar: () => { const estava = abertoRef.current; setOpen(false); return estava; },
  }), [disabled]);

  useEffect(() => {
    if (!IS_WEB) return;
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  // 17/11/2026 (p-153): a tecla (F2/F3) saiu daqui. O listener único da tela
  // chama `alternar()` pelo ref; `shortcut` segue sendo a etiqueta do botão.

  // 29/08/2026: com busca vazia a lista NÃO é alfabética — o pai manda os
  // recentes primeiro (01/09/2026: agora ordenados pelo servidor, ?sort=recent).
  // `nRecent` marca onde termina esse bloco pra desenhar os dois cabeçalhos.
  // Digitou algo, volta a ser busca pura — sobre a lista INTEIRA, não só sobre
  // o trecho exibido.
  const searching = !!searchable && query.trim().length >= 1;
  const nRecent = searching ? 0 : Math.min(recentCount || 0, options.length);
  // 01/09/2026: o placeholder promete "Nome ou telefone…" mas o filtro só olhava
  // o nome. O subtítulo é o telefone (ou e-mail) — entra na busca.
  const needle = query.trim().toLowerCase();
  const filtered = searching
    ? options.filter(o =>
        o.name.toLowerCase().includes(needle) ||
        (o.subtitle || "").toLowerCase().includes(needle)
      ).slice(0, 8)
    : options.slice(0, nRecent + 10);

  const wrapStyle: any = { position: "relative", opacity: disabled ? 0.5 : 1, zIndex: open ? 500 : 1, ...(botao ? { flex: 1, minWidth: 0 } : null) };
  // No Caixa novo o nome aparece como foi digitado.
  const semMaiusculas = botao ? { textTransform: "none" as const } : null;
  const valorNoBotao = disabled ? null : value ? value.name : fallbackText || null;

  return (
    <View style={wrapStyle} ref={wrapRef as any}>
      {botao ? botao({
        valor: valorNoBotao, pendente: !!required && !value && !disabled, aberto: open, disabled: !!disabled,
        a11y: a11yDoBotao(disabled ? disabledHint || rot.longo : rot.longo, shortcut, valorNoBotao),
        onPress: () => { if (disabled) return; setOpen(o => !o); },
      }) : <ActBtn
        rotulo={rot.curto}
        valor={valorNoBotao}
        pendente={!!required && !value && !disabled}
        acao={kind}
        ativo={open}
        disabled={!!disabled}
        onClick={() => { if (disabled) return; setOpen(o => !o); }}
        a11y={a11yDoBotao(disabled ? disabledHint || rot.longo : rot.longo, shortcut, valorNoBotao)}
      />}

      {open && !disabled && (
        <PopShell align={lado || "left"} largura={largura}>
          <Text style={popS.title}>{kind === "vendedora" ? "Selecionar vendedora" : "Buscar cliente"}</Text>

          {searchable && (
            <TextInput autoFocus value={query} onChangeText={setQuery}
              placeholder={kind === "vendedora" ? "Digite o nome…" : "Nome ou telefone…"}
              placeholderTextColor={Colors.ink3} style={[popS.input, semMaiusculas] as any} />
          )}

          <View style={{ maxHeight: 240, overflow: IS_WEB ? ("auto" as any) : ("scroll" as any) }}>
            {filtered.length === 0 && (
              <Text style={{ padding: 12, fontSize: 11, color: Colors.ink3 }}>
                {options.length === 0 ? "Nenhum registro disponível" : "Nenhum resultado"}
              </Text>
            )}
            {filtered.map((opt, i) => {
              const selected = value && value.id === opt.id;
              return (
                <Fragment key={opt.id}>
                  {nRecent > 0 && i === 0 && (
                    <Text style={popS.section}>Atendidos recentemente</Text>
                  )}
                  {nRecent > 0 && i === nRecent && (
                    <Text style={popS.section}>Todos os clientes</Text>
                  )}
                  <Pressable
                    onPress={() => { onChange({ id: opt.id, name: opt.name, subtitle: opt.subtitle }); setOpen(false); setQuery(""); }}
                    style={[popS.item, selected && popS.itemActive]}>
                    <View style={popS.avatar}>
                      <Text style={popS.avatarTxt}>
                        {opt.name.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={popS.itemName} numberOfLines={1}>{opt.name}</Text>
                      {opt.subtitle ? <Text style={popS.itemSub} numberOfLines={1}>{opt.subtitle}</Text> : null}
                    </View>
                    {opt.semEndereco === true && (
                      <Text style={[popS.pill, popS.pillSem]} testID={`cliente-sem-endereco-${opt.id}`}>sem endereço</Text>
                    )}
                    {opt.semEndereco === false && (
                      <Text style={[popS.pill, popS.pillOk]} testID={`cliente-com-endereco-${opt.id}`}>entrega</Text>
                    )}
                  </Pressable>
                </Fragment>
              );
            })}
          </View>

          {kind === "vendedora" && (
            <View style={{ borderTopWidth: 1, borderTopColor: "rgba(124,58,237,0.2)", paddingTop: 10, marginTop: 6 }}>
              <Text style={{ fontSize: 10, color: Colors.ink3, marginBottom: 4 }}>
                {addable && onAddNew ? "nome que não está na lista:" : "ou digite um nome livre:"}
              </Text>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <TextInput value={freeText} onChangeText={setFreeText}
                  placeholder="Nome da vendedora…" placeholderTextColor={Colors.ink3}
                  style={[popS.input, { flex: 1 }, semMaiusculas] as any}
                  onSubmitEditing={() => {
                    if (!freeText.trim()) return;
                    onChange({ id: "__free__" + freeText.trim(), name: freeText.trim() });
                    setFreeText(""); setOpen(false);
                  }} />
                <Pressable
                  onPress={() => {
                    if (!freeText.trim()) return;
                    onChange({ id: "__free__" + freeText.trim(), name: freeText.trim() });
                    setFreeText(""); setOpen(false);
                  }}
                  style={popS.applyBtn}
                  accessibilityLabel="Usar só nesta venda">
                  <Icon name="check" size={14} color="#fff" />
                </Pressable>
              </View>
              {/* 03/11/2026: o ✓ vale só nesta venda (não entra em ranking
                  nem comissão). Quem pode cadastrar equipe ganha a opção de
                  salvar o nome como vendedora (utils/vendedoraNoCaixa.ts). */}
              <Text style={{ fontSize: 10, color: Colors.ink3, marginTop: 4 }}>✓ usa só nesta venda, sem entrar no ranking</Text>
            </View>
          )}

          {addable && onAddNew && (
            <Pressable
              onPress={() => {
                const nome = kind === "vendedora" ? (freeText.trim() || query.trim()) : undefined;
                onAddNew(nome); setOpen(false); setFreeText(""); setQuery("");
              }}
              style={popS.addNew}
              testID={kind === "vendedora" ? "pdv-cadastrar-vendedora" : undefined}>
              <View style={popS.addIco}>
                <Icon name="plus" size={14} color={Colors.violet3} />
              </View>
              <Text style={popS.addTxt}>
                {kind === "vendedora"
                  ? ((freeText.trim() || query.trim()) ? `Cadastrar "${(freeText.trim() || query.trim())}" como vendedora` : "Cadastrar nova vendedora")
                  : "Cadastrar novo cliente"}
              </Text>
            </Pressable>
          )}

          {value && (
            <Pressable onPress={() => { onChange(null); setOpen(false); }} style={popS.removeBtn}>
              <Text style={popS.removeTxt}>Remover {rot.curto.toLowerCase()}</Text>
            </Pressable>
          )}
        </PopShell>
      )}
    </View>
  );
});

// ─── Formulário do cupom (usado pelo botão Cupom e pelo "Mais…") ──
export type CupomProps = {
  value: { code: string; discount: number } | null;
  onChange: (v: { code: string; discount: number } | null) => void;
  onValidate: (code: string) => Promise<{ ok: boolean; code?: string; discount?: number; error?: string }>;
  loading?: boolean;
  onDone?: () => void;
  /** ap-32: sem internet só dá para tirar o cupom já aplicado. */
  semInternet?: boolean;
};

export const CUPOM_SEM_INTERNET = "Sem internet o cupom não é conferido e a venda com cupom não é guardada. Tire o cupom para continuar vendendo.";

/** Conferir e aplicar o cupom: o mesmo na barra, no "Mais…" e na tela nova. */
export function useCupom({ onChange, onValidate, onDone }: Pick<CupomProps, "onChange" | "onValidate" | "onDone">) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function apply() {
    if (!code.trim()) return;
    setBusy(true); setErr("");
    try {
      const res = await onValidate(code.trim().toUpperCase());
      if (res.ok && res.code) {
        onChange({ code: res.code, discount: res.discount || 0 });
        setCode(""); onDone?.();
      } else {
        setErr(res.error || "Código inválido ou expirado");
      }
    } catch (e: any) {
      setErr(e?.message || "Erro ao validar cupom");
    } finally { setBusy(false); }
  }
  return { code, err, busy, apply, escrever: (v: string) => { setCode(v.toUpperCase()); setErr(""); } };
}

function CupomForm({ value, onChange, onValidate, loading, onDone, semInternet }: CupomProps) {
  const { code, err, busy, apply, escrever } = useCupom({ onChange, onValidate, onDone });

  return (
    <>
      <Text style={popS.title}>{semInternet ? "Cupom precisa de internet" : "Aplicar cupom de desconto"}</Text>
      {semInternet ? (
        <Text testID="cupom-sem-internet" style={popS.hint}>
          {CUPOM_SEM_INTERNET}
        </Text>
      ) : (
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <TextInput autoFocus value={code}
          onChangeText={escrever}
          placeholder="DIGITE O CÓDIGO" placeholderTextColor={Colors.ink3}
          style={[popS.input, { flex: 1, letterSpacing: 1.2 }] as any}
          onSubmitEditing={apply} autoCapitalize="characters" />
        <Pressable onPress={apply} disabled={busy || !code.trim()}
          style={[popS.applyWide, (!code.trim() || busy) && { opacity: 0.5 }]}>
          {busy || loading ? <ActivityIndicator size="small" color="#fff" /> : <Text style={popS.applyWideTxt}>Aplicar</Text>}
        </Pressable>
      </View>
      )}
      {err ? <Text style={[popS.hint, { color: Colors.red }]}>{err}</Text> : null}
      {value && (
        <Pressable onPress={() => { onChange(null); onDone?.(); }} style={popS.removeBtn}>
          <Text style={popS.removeTxt}>Remover cupom</Text>
        </Pressable>
      )}
    </>
  );
}

// ═══════════ 3) Cupom ═══════════
export const ActCoupon = forwardRef<AlternarHandle, CupomProps & { semInternet?: boolean }>(function ActCoupon({ value, onChange, onValidate, loading, semInternet }, handleRef) {
  const [open, setOpen] = useState(false);
  const ref = useRef<any>(null);
  // ap-32: sem internet o cupom não é conferido (nem vai pela fila). Com um
  // cupom já aplicado o botão segue abrindo, só para tirar o cupom.
  const desligado = !!semInternet && !value;
  const desligadoRef = useRef(desligado);
  desligadoRef.current = desligado;
  useEffect(() => { if (desligado) setOpen(false); }, [desligado]);
  // 17/11/2026 (p-153): F4 vem do listener único da tela; o Esc (p-154) fecha.
  const abertoRef = useRef(open);
  abertoRef.current = open;
  useImperativeHandle(handleRef, () => ({
    alternar: () => { if (!desligadoRef.current) setOpen(o => !o); },
    fechar: () => { const estava = abertoRef.current; setOpen(false); return estava; },
  }), []);

  useEffect(() => {
    if (!IS_WEB) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const wrapStyle: any = { position: "relative", zIndex: open ? 500 : 1 };

  return (
    <View style={wrapStyle} ref={ref as any}>
      <ActBtn
        rotulo={ACT_LABELS.cupom.curto}
        valor={value ? value.code : null}
        acao="cupom"
        ativo={open}
        disabled={desligado}
        motivo={semInternet ? MOTIVO_SEM_INTERNET : null}
        testID="caixa-acao-cupom"
        onClick={() => setOpen(o => !o)}
        a11y={a11yDoBotao(ACT_LABELS.cupom.longo, "F4", value ? value.code : null)}
      />
      {open && !desligado && (
        <PopShell align="left">
          <CupomForm value={value} onChange={onChange} onValidate={onValidate} loading={loading}
            semInternet={semInternet}
            onDone={() => setOpen(false)} />
        </PopShell>
      )}
    </View>
  );
});

// ═══════════ 4) Troca / Devolução ═══════════
// 17/11/2026 (p-153): F5 vem do listener único da tela (abre a Troca direto).
export function ActTroca({ onOpen, semInternet }: { onOpen: () => void; semInternet?: boolean }) {
  return (
    <ActBtn
      rotulo={ACT_LABELS.troca.curto}
      acao="troca"
      disabled={!!semInternet}
      motivo={semInternet ? MOTIVO_SEM_INTERNET : null}
      testID="caixa-acao-troca"
      onClick={onOpen}
      a11y={a11yDoBotao(ACT_LABELS.troca.longo, "F5")}
    />
  );
}

// ═══════════ 5) Vale-presente (22/12/2026) ═══════════
// Um botão para as duas coisas: vender um vale ou usar um. Só existe com uma
// loja aberta (o pai não passa `vale` em "Todas as lojas" nem no demo).
export const ActVale = forwardRef<AlternarHandle, {
  vale: ValeDoCaixa; onScan: (code: string) => void; semInternet?: boolean;
}>(function ActVale({ vale, onScan, semInternet }, handleRef) {
  const [open, setOpen] = useState(false);
  const [lado, setLado] = useState<"left" | "right">("left");
  const ref = useRef<any>(null);
  const desligado = !!semInternet;
  const desligadoRef = useRef(desligado);
  desligadoRef.current = desligado;
  useEffect(() => { if (desligado) setOpen(false); }, [desligado]);
  const abertoRef = useRef(open);
  abertoRef.current = open;
  useImperativeHandle(handleRef, () => ({
    alternar: () => { if (!desligadoRef.current) { setLado(ladoDoPopover(ref.current)); setOpen(o => !o); } },
    fechar: () => { const estava = abertoRef.current; setOpen(false); return estava; },
  }), []);

  useEffect(() => {
    if (!IS_WEB) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const wrapStyle: any = { position: "relative", zIndex: open ? 500 : 1 };

  return (
    <View style={wrapStyle} ref={ref as any}>
      <ActBtn
        rotulo={ACT_LABELS.vale.curto}
        ativo={open}
        disabled={desligado}
        motivo={semInternet ? MOTIVO_SEM_INTERNET : null}
        testID="caixa-acao-vale-presente"
        onClick={() => { setLado(ladoDoPopover(ref.current)); setOpen(o => !o); }}
        a11y={ACT_LABELS.vale.curto + ". " + ACT_LABELS.vale.longo}
      />
      {open && !desligado && (
        <PopShell align={lado}>
          <ValePresentePainel vale={vale} onScan={onScan} onDone={() => setOpen(false)} />
        </PopShell>
      )}
    </View>
  );
});

// ═══════════ 6) "Mais…" — overflow do mobile ═══════════
// Cupom e Troca não cabem escritos numa tela de 390px junto com Cliente e
// Vendedora. Em vez de voltar pros ícones indistinguíveis, eles entram aqui.
// 17/11/2026 (p-153): no layout estreito F1 e F4 abrem o "Mais…" (é onde
// moram o código manual e o cupom) e F5 fecha antes de abrir a Troca. As
// teclas vêm do listener único da tela, pelo ref.
export type MaisHandle = {
  abrir: () => void;
  /** Devolve true se estava aberto (o Esc só segura a tecla se fechou algo). */
  fechar: () => boolean;
};

export const ActMais = forwardRef<MaisHandle, {
  coupon: { code: string; discount: number } | null;
  onCouponChange: (v: { code: string; discount: number } | null) => void;
  onValidateCoupon: CupomProps["onValidate"];
  onTroca: () => void;
  onScan: (code: string) => void;
  listening?: boolean;
  lastCode?: string | null;
  /** ap-32: sem internet (app para PC) cupom e troca ficam desligados. */
  semInternet?: boolean;
  /** 22/12/2026: vender ou usar um vale-presente (null = sem a linha). */
  vale?: ValeDoCaixa | null;
}>(function ActMais({
  coupon, onCouponChange, onValidateCoupon, onTroca, onScan, listening, lastCode, semInternet, vale,
}, handleRef) {
  const [open, setOpen] = useState(false);
  // O vale-presente toma o popover inteiro: numa tela de 390 px, embaixo das
  // outras ações ele abriria fora da vista.
  const [noVale, setNoVale] = useState(false);
  useEffect(() => { if (!open || semInternet) setNoVale(false); }, [open, semInternet]);
  const ref = useRef<any>(null);
  const abertoRef = useRef(open);
  abertoRef.current = open;
  useImperativeHandle(handleRef, () => ({
    abrir: () => setOpen(true),
    fechar: () => { const estava = abertoRef.current; setOpen(false); return estava; },
  }), []);

  useEffect(() => {
    if (!IS_WEB) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  // Os atalhos continuam valendo mesmo com as ações dentro do "Mais".
  const wrapStyle: any = { position: "relative", zIndex: open ? 500 : 1 };

  return (
    <View style={wrapStyle} ref={ref as any}>
      <ActBtn
        rotulo={ACT_LABELS.mais.curto}
        valor={coupon ? coupon.code : null}
        ativo={open}
        onClick={() => setOpen(o => !o)}
        a11y={a11yDoBotao(ACT_LABELS.mais.longo, null, coupon ? "cupom " + coupon.code : null)}
      />
      {open && (
        <PopShell align="right">
          {noVale && vale ? (
            <ValePresentePainel vale={vale} onScan={onScan} onDone={() => setOpen(false)} />
          ) : (<>
          {semInternet && !coupon ? (
            <View testID="mais-cupom-sem-internet" style={{ opacity: 0.55 }}>
              <Text style={popS.maisTxt}>{ACT_LABELS.cupom.curto}</Text>
              <Text style={s.motivo}>{MOTIVO_SEM_INTERNET}</Text>
            </View>
          ) : (
            <CupomForm value={coupon} onChange={onCouponChange} onValidate={onValidateCoupon}
              semInternet={semInternet}
              onDone={() => setOpen(false)} />
          )}
          <Pressable
            onPress={() => { if (semInternet) return; setOpen(false); onTroca(); }}
            disabled={!!semInternet}
            testID="mais-troca"
            style={[popS.maisRow, semInternet && { opacity: 0.55 }]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !!semInternet }}
            accessibilityLabel={a11yDoBotao(ACT_LABELS.troca.longo, "F5") + (semInternet ? ". " + MOTIVO_SEM_INTERNET : "")}
          >
            <View>
              <Text style={popS.maisTxt}>{ACT_LABELS.troca.curto}</Text>
              {semInternet ? <Text style={s.motivo}>{MOTIVO_SEM_INTERNET}</Text> : null}
            </View>
            <EtiquetaDeTecla acao="troca" />
          </Pressable>
          {vale ? (
            <Pressable
              onPress={() => { if (!semInternet) setNoVale(true); }}
              disabled={!!semInternet}
              testID="mais-vale-presente"
              style={[popS.maisRow, popS.maisVale, semInternet && { opacity: 0.55 }]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!semInternet }}
              accessibilityLabel={ACT_LABELS.vale.curto + ". " + ACT_LABELS.vale.longo + (semInternet ? ". " + MOTIVO_SEM_INTERNET : "")}
            >
              <View>
                <Text style={popS.maisTxt}>{ACT_LABELS.vale.curto}</Text>
                <Text style={s.motivo}>{semInternet ? MOTIVO_SEM_INTERNET : ACT_LABELS.vale.longo}</Text>
              </View>
              {semInternet ? null : <Icon name="chevron_right" size={16} color={Colors.violet3} />}
            </Pressable>
          ) : null}
          <View style={popS.maisRow}>
            <Text style={popS.maisTxt}>{ACT_LABELS.leitor.curto}</Text>
            <EtiquetaDeTecla acao="codigoManual" />
          </View>
          <CodigoManualForm onScan={onScan} listening={listening} lastCode={lastCode}
            autoFocus={false} onDone={() => setOpen(false)} />
          </>)}
        </PopShell>
      )}
    </View>
  );
});

/** Largura mínima do popover (popS.pop). */
const LARGURA_DO_POPOVER = 320;

/** 22/12/2026: "Vale-presente" é o último botão da barra. Num notebook de
 *  1366 px o painel aberto para a direita ficava embaixo do carrinho: quando
 *  não cabe até o fim da barra, abre para o outro lado. */
export function ladoDoPopover(botao: any): "left" | "right" {
  const barra = botao?.parentElement;
  if (!barra?.getBoundingClientRect || !botao.getBoundingClientRect) return "left";
  return botao.getBoundingClientRect().left + LARGURA_DO_POPOVER > barra.getBoundingClientRect().right ? "right" : "left";
}

// ─── Popover container ───────────────────────────────────────
export function PopShell({ children, align = "left", largura }: { children: React.ReactNode; align?: "left" | "right"; largura?: number }) {
  const webBox = webOnly({
    background: Glass.pop,
    backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
    border: "1px solid rgba(124,58,237,0.3)",
    boxShadow: IS_DARK_MODE
      ? "0 20px 40px -10px rgba(0,0,0,0.6)"
      : "0 20px 40px -10px rgba(124,58,237,0.25)",
    animation: "caixaFadeUp 0.2s cubic-bezier(0.4,0,0.2,1) both",
  });
  return (
    <View testID={TESTID_DO_SELETOR} style={[
      popS.pop, align === "right" ? popS.popRight : popS.popLeft, largura ? { width: largura, minWidth: 0 } : null,
      Platform.OS === "web" ? (webBox as any) : { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border2 },
    ]}>{children}</View>
  );
}

// ─── Styles ─────────────────────────────────────────────────
const s = StyleSheet.create({
  btn: {
    flexDirection: "row", alignItems: "center", gap: 7,
    // 22/12/2026: 44 px, o alvo de toque (era 40). O "Mais…" do celular é este.
    height: 44, paddingHorizontal: 12,
    borderRadius: 10, position: "relative",
    alignSelf: "flex-start",
  },
  btnDisabled: { opacity: 0.55 },
  // ap-32: com o motivo embaixo o botão cresce (o rótulo nunca corta).
  btnComMotivo: { height: "auto" as any, minHeight: 44, paddingVertical: 4 },
  motivo: { fontSize: 11, color: Colors.ink3, fontWeight: "500" },
  pendente: {
    width: 7, height: 7, borderRadius: 4,
    backgroundColor: Colors.amber, position: "relative", flexShrink: 0,
  },
  rotulo: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  rotuloComValor: { color: Colors.ink3, fontWeight: "500" },
  rotuloDiscreto: { color: Colors.ink3, fontWeight: "500", fontSize: 12 },
  valor: { fontSize: 13, color: Colors.ink, fontWeight: "700", maxWidth: 180 },
});

const popS = StyleSheet.create({
  pop: {
    position: "absolute" as any, top: "100%" as any, marginTop: 8,
    padding: 14, borderRadius: 12, zIndex: 999, minWidth: LARGURA_DO_POPOVER, maxWidth: 420,
  },
  popLeft:  { left: 0 as any },
  popRight: { right: 0 as any },
  scannerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  closeBtn: { width: 24, height: 24, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" },
  manualHint: { fontSize: 11, color: Colors.ink3, lineHeight: 16, marginBottom: 12 },
  title: { fontSize: 10, fontWeight: "700", color: Colors.ink3, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 0 },
  section: {
    fontSize: 9, fontWeight: "700", color: Colors.violet3,
    letterSpacing: 1, textTransform: "uppercase",
    marginTop: 8, marginBottom: 2, paddingHorizontal: 10,
  },
  input: {
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8,
    backgroundColor: Glass.bgInput, borderWidth: 1, borderColor: Glass.bgInputBorder,
    color: Colors.ink, fontSize: 13, outlineStyle: "none", textTransform: "uppercase" as any,
  } as any,
  item:       { flexDirection: "row", alignItems: "center", gap: 10, padding: 9, paddingHorizontal: 10, borderRadius: 8 },
  itemActive: { backgroundColor: "rgba(124,58,237,0.15)" },
  avatar:     { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  avatarTxt:  { fontSize: 11, color: "#fff", fontWeight: "700" },
  itemName:   { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  // 09/11/2026: selo do endereço (mockup "Entrega no Caixa", seção B).
  pill:       { fontSize: 10, fontWeight: "700", borderRadius: 99, paddingHorizontal: 7, paddingVertical: 2, overflow: "hidden", flexShrink: 0 },
  pillSem:    { color: Colors.amber, backgroundColor: Colors.amberD },
  pillOk:     { color: Colors.green, backgroundColor: Colors.greenD },
  itemSub:    { fontSize: 10, color: Colors.ink3, marginTop: 1, fontFamily: Platform.OS === "web" ? ("ui-monospace, monospace" as any) : "monospace" },
  applyBtn:   { width: 38, height: 38, borderRadius: 8, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  applyWide:  { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, backgroundColor: Colors.violet, justifyContent: "center", alignItems: "center", minWidth: 84 },
  applyWideTxt: { color: "#fff", fontSize: 12, fontWeight: "700" },
  hint:       { fontSize: 10, color: Colors.ink3, marginTop: 8 },
  addNew:     { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, marginTop: 4, borderTopWidth: 1, borderTopColor: "rgba(124,58,237,0.2)" },
  addIco:     { width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(124,58,237,0.12)", borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(124,58,237,0.4)", alignItems: "center", justifyContent: "center" },
  addTxt:     { color: Colors.violet3, fontSize: 12, fontWeight: "600" },
  removeBtn:  { paddingVertical: 8, alignItems: "center", marginTop: 4 },
  removeTxt:  { color: Colors.red, fontSize: 11, fontWeight: "600" },
  maisRow:    { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 12, marginTop: 8, borderTopWidth: 1, borderTopColor: "rgba(124,58,237,0.2)" },
  // Vale-presente: faixa de ponta a ponta do popover (mockup v3, 1b).
  maisVale:   { minHeight: 44, marginTop: 0, marginHorizontal: -14, paddingHorizontal: 14, backgroundColor: Colors.violetD },
  maisTxt:    { color: Colors.ink, fontSize: 13, fontWeight: "600" },
});

export default null;
