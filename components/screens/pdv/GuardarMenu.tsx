// ============================================================
// AURA. — Caixa · botão "Guardar" (Pedido / Orçamento) e, com a Condicional,
// "Opções" (Orçamento / Condicional / Pedido). A1, p-63a; 29/11/2026
//
// Mockup "Pedido separado de venda", parte 1 (aprovado pelo Caio em 17/11).
// O botão do meio do rodapé do carrinho deixa de ser "Orçamento" e vira um
// menu. Hoje (Pedido ligado, equipe Aura) é "Guardar", com Pedido e Orçamento.
//
// 29/11/2026 (pedido do Caio; item 18 da Nina): com o interruptor "Venda
// condicional" da loja ligado (e a trava e o módulo), o "Orçamento" do rodapé
// vira "Opções" (no menu e para leitores de tela, "Opções de venda"), com:
//   • Orçamento: faz exatamente o que o botão "Orçamento" fazia (imprime; na
//     loja com Matcon, salva na esteira). Quem decide é o CartPanel, que
//     passa o mesmo onGenerateQuote/onSaveQuote de antes. Sempre;
//   • Condicional: a "Nova condicional" com a cliente e as peças do carrinho;
//   • Pedido: só com o Pedido ligado (utils/pedido.ts).
// Com o interruptor DESLIGADO o rodapé fica exatamente como está hoje, sem
// renomear nada ("Limpar · Orçamento · Finalizar venda").
//
// Teclado (web): o botão abre o menu, as setas andam, Enter escolhe, Esc fecha.
//
// Onde o menu abre:
//   • web largo: cartão logo acima do botão, por WebPortal (o z-index do
//     react-native-web prende overlay fixo dentro do shell). Sem campo de
//     texto, então o WebPortal serve (a exceção da JanelaEmpilhada é para
//     janela com campo por cima de outro Modal);
//   • celular (web estreito ou nativo): folha de baixo com "Fechar".
// role="dialog" + aria-modal: os atalhos do Caixa param enquanto o menu está
// aberto (dialogoAbertoNaTela). Esc fecha. Nada depende de hover.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, Platform, Modal, useWindowDimensions, ActivityIndicator } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { WebPortal } from "@/components/WebPortal";

export const TEXTOS_DO_GUARDAR = {
  botao: "Guardar",
  titulo: "Guardar esta venda como",
  condicional: "Condicional",
  condicionalSub: "A cliente leva para experimentar e decide depois. Nada é cobrado agora.",
  pedido: "Pedido",
  pedidoSub: "As peças ficam reservadas para a cliente. Dá para receber um sinal agora.",
  orcamento: "Orçamento",
  orcamentoSub: "Só o preço, para a cliente pensar. Nada fica reservado.",
  fechar: "Fechar",
} as const;

type Props = {
  /** Carrinho vazio ou venda em andamento: o botão não abre. */
  disabled?: boolean;
  /** Salvando o orçamento do Matcon: spinner no botão, como antes. */
  busy?: boolean;
  /** null = a loja não tem o Pedido (o item some). */
  onPedido: (() => void) | null;
  /** null = a loja não tem a Condicional no Caixa (o item some). */
  onCondicional?: (() => void) | null;
  /** null = a loja não tem Orçamento neste carrinho (o item some). */
  onOrcamento: (() => void) | null;
  /** Estilo do botão do meio do rodapé (o mesmo do "Orçamento"). */
  style?: any;
  textStyle?: any;
};

/** Com a Condicional no menu (interruptor da loja ligado), o botão vira "Opções" (29/11/2026, item 18 da Nina). */
export const TEXTOS_DAS_OPCOES = {
  botao: "Opções",
  titulo: "Opções de venda",
} as const;

const LARGURA_MENU = 352;

/**
 * Janela em que um Enter logo depois de teclas de texto é do leitor de código de
 * barras (o bipe termina em Enter), não de quem escolhe no menu.
 */
export const JANELA_DO_LEITOR_MS = 150;

/**
 * O Enter escolhe a opção do menu só quando o foco está DENTRO do menu e o Enter
 * não veio colado em teclas de texto (bipe do leitor). Senão o bipe com o menu aberto
 * escolheria Orçamento, Condicional ou Pedido sem ninguém querer.
 */
export function enterEscolhe(focoNoMenu: boolean, msDesdeTeclaDeTexto: number): boolean {
  return focoNoMenu && msDesdeTeclaDeTexto > JANELA_DO_LEITOR_MS;
}

export function GuardarMenu({ disabled, busy, onPedido, onCondicional, onOrcamento, style, textStyle }: Props) {
  const [aberto, setAberto] = useState(false);
  // Item com o foco do teclado (setas); -1 = nenhum ainda.
  const [foco, setFoco] = useState(0);
  const [ancora, setAncora] = useState<{ left: number; bottom: number; width: number } | null>(null);
  const botaoRef = useRef<any>(null);
  const menuRef = useRef<any>(null);
  const ultimaTeclaDeTexto = useRef(0);
  const { width: larguraTela, height: alturaTela } = useWindowDimensions();
  const folha = Platform.OS !== "web" || larguraTela < 640;

  // Com a Condicional no menu: "Opções", na ordem Orçamento, Condicional, Pedido. Sem ela, o menu de
  // sempre ("Guardar": Pedido e Orçamento), com o texto e a ordem de antes.
  const comOpcoes = !!onCondicional;
  const rotuloDoBotao = comOpcoes ? TEXTOS_DAS_OPCOES.botao : TEXTOS_DO_GUARDAR.botao;
  const tituloDoMenu = comOpcoes ? TEXTOS_DAS_OPCOES.titulo : TEXTOS_DO_GUARDAR.titulo;
  const itens: Array<{ key: string; acao: () => void }> = [];
  if (comOpcoes) {
    if (onOrcamento) itens.push({ key: "orcamento", acao: onOrcamento });
    if (onCondicional) itens.push({ key: "condicional", acao: onCondicional });
    if (onPedido) itens.push({ key: "pedido", acao: onPedido });
  } else {
    if (onPedido) itens.push({ key: "pedido", acao: onPedido });
    if (onOrcamento) itens.push({ key: "orcamento", acao: onOrcamento });
  }

  function abrir() {
    if (disabled || busy) return;
    setFoco(0);
    if (!folha) {
      const r = botaoRef.current?.getBoundingClientRect?.();
      if (r) {
        const left = Math.max(12, Math.min(r.left + r.width / 2 - LARGURA_MENU / 2, larguraTela - LARGURA_MENU - 12));
        setAncora({ left, bottom: Math.max(12, alturaTela - r.top + 8), width: LARGURA_MENU });
      } else setAncora(null);
    }
    setAberto(true);
  }
  function fechar() { setAberto(false); }
  function escolher(acao: () => void) { setAberto(false); acao(); }

  // O listener lê o estado de agora sem se reinscrever a cada seta.
  const itensRef = useRef(itens);
  itensRef.current = itens;
  const focoRef = useRef(foco);
  focoRef.current = foco;

  useEffect(() => {
    if (!aberto || Platform.OS !== "web" || typeof window === "undefined") return;
    function aoTecla(e: KeyboardEvent) {
      // Tecla de texto (dígito do leitor, letra): marca a hora, para o Enter do bipe não escolher nada.
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) ultimaTeclaDeTexto.current = Date.now();
      if (e.key === "Escape") { e.preventDefault(); setAberto(false); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setFoco((f) => {
          const n = itensRef.current.length;
          if (!n) return 0;
          return e.key === "ArrowDown" ? (f + 1) % n : (f - 1 + n) % n;
        });
        return;
      }
      if (e.key === "Enter") {
        const el = menuRef.current;
        const ativo = typeof document !== "undefined" ? document.activeElement : null;
        const focoNoMenu = !!el && typeof el.contains === "function" && !!ativo && el.contains(ativo);
        if (!enterEscolhe(focoNoMenu, Date.now() - ultimaTeclaDeTexto.current)) return;
        const it = itensRef.current[focoRef.current];
        if (!it) return;
        e.preventDefault();
        setAberto(false);
        it.acao();
      }
    }
    window.addEventListener("keydown", aoTecla);
    // O foco vai para dentro do menu ao abrir: é daí que o Enter escolhe.
    const t = setTimeout(() => { try { menuRef.current?.focus?.(); } catch { /* sem foco */ } }, 0);
    return () => { clearTimeout(t); window.removeEventListener("keydown", aoTecla); };
  }, [aberto]);

  const DADOS: Record<string, { icone: string; corIco?: string; nome: string; sub: string; testID: string }> = {
    orcamento: { icone: "file_text", nome: TEXTOS_DO_GUARDAR.orcamento, sub: TEXTOS_DO_GUARDAR.orcamentoSub, testID: "guardar-opcao-orcamento" },
    condicional: { icone: "hanger", corIco: "#67e8f9", nome: TEXTOS_DO_GUARDAR.condicional, sub: TEXTOS_DO_GUARDAR.condicionalSub, testID: "guardar-opcao-condicional" },
    pedido: { icone: "bag", nome: TEXTOS_DO_GUARDAR.pedido, sub: TEXTOS_DO_GUARDAR.pedidoSub, testID: "guardar-opcao-pedido" },
  };

  const opcoes = (
    <View ref={menuRef} accessibilityRole={"menu" as any} accessibilityLabel={tituloDoMenu} {...({ tabIndex: -1 } as any)}>
      <Text style={s.titulo}>{tituloDoMenu}</Text>
      {itens.map((it, i) => {
        const d = DADOS[it.key];
        const focado = i === foco;
        return (
          <Pressable
            key={it.key}
            testID={d.testID}
            accessibilityRole={"menuitem" as any}
            onPress={() => escolher(it.acao)}
            onHoverIn={() => setFoco(i)}
            style={({ pressed }: any) => [s.opcao, i > 0 && s.opcaoSep, (pressed || focado) && s.opcaoFoco]}
          >
            <View style={[s.opcaoIco, it.key === "condicional" && s.opcaoIcoCond]}>
              <Icon name={d.icone} size={18} color={d.corIco || Colors.violet3} />
            </View>
            <View style={s.opcaoTxt}>
              <Text style={s.opcaoNome}>{d.nome}</Text>
              <Text style={s.opcaoSub}>{d.sub}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const dialogo = { role: "dialog", "aria-modal": true, "aria-label": tituloDoMenu } as any;

  const menuFolha = (
    <View style={s.fundo} testID="guardar-menu">
      <Pressable style={StyleSheet.absoluteFill} onPress={fechar} accessibilityLabel={TEXTOS_DO_GUARDAR.fechar} />
      <View style={s.folha} {...(Platform.OS === "web" ? dialogo : {})}>
        <View style={s.alca} />
        {opcoes}
        <Pressable testID="guardar-fechar" onPress={fechar} style={s.fecharBtn} accessibilityRole="button">
          <Text style={s.fecharTxt}>{TEXTOS_DO_GUARDAR.fechar}</Text>
        </Pressable>
      </View>
    </View>
  );

  const menuCartao = (
    <View style={s.fundoClaro} testID="guardar-menu">
      <Pressable style={StyleSheet.absoluteFill} onPress={fechar} accessibilityLabel={TEXTOS_DO_GUARDAR.fechar} />
      <View
        style={[s.cartao, ancora ? { left: ancora.left, bottom: ancora.bottom, width: ancora.width } : s.cartaoCentro]}
        {...dialogo}
      >
        {opcoes}
      </View>
    </View>
  );

  return (
    <>
      <Pressable
        ref={botaoRef}
        testID="cta-guardar"
        onPress={abrir}
        disabled={!!disabled || !!busy}
        accessibilityRole="button"
        accessibilityLabel={comOpcoes ? tituloDoMenu : undefined}
        accessibilityState={{ expanded: aberto, disabled: !!disabled }}
        aria-expanded={aberto}
        aria-haspopup="menu"
        style={[style, (disabled || busy) && { opacity: 0.5 }]}
      >
        {busy ? (
          <ActivityIndicator color={Colors.violet3} size="small" />
        ) : (
          <>
            <Icon name="bag" size={15} color={Colors.violet3} />
            <Text style={textStyle} numberOfLines={1}>{rotuloDoBotao}</Text>
            <Icon name={aberto ? "chevron_down" : "chevron_up"} size={13} color={Colors.violet3} />
          </>
        )}
      </Pressable>
      {Platform.OS === "web" ? (
        <WebPortal active={aberto}>{folha ? menuFolha : menuCartao}</WebPortal>
      ) : (
        <Modal visible={aberto} transparent animationType="fade" onRequestClose={fechar}>
          {menuFolha}
        </Modal>
      )}
    </>
  );
}

const s = StyleSheet.create({
  fundo: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
  fundoClaro: { position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0 },
  folha: {
    backgroundColor: Colors.bg3, borderTopLeftRadius: 18, borderTopRightRadius: 18,
    borderTopWidth: 1, borderColor: "rgba(124,58,237,0.48)", padding: 10, paddingBottom: 14,
  },
  alca: { width: 40, height: 4, borderRadius: 4, backgroundColor: "rgba(120,100,240,0.28)", alignSelf: "center", marginTop: 2, marginBottom: 8 },
  cartao: {
    position: "absolute" as any, backgroundColor: Colors.bg3, borderRadius: 14, padding: 6,
    borderWidth: 1, borderColor: "rgba(124,58,237,0.48)",
    shadowColor: "#000", shadowOpacity: 0.45, shadowRadius: 30, shadowOffset: { width: 0, height: 18 },
  },
  cartaoCentro: { left: "50%" as any, bottom: 96, width: LARGURA_MENU, marginLeft: -LARGURA_MENU / 2 },
  titulo: { fontSize: 11, fontWeight: "700", letterSpacing: 1.1, textTransform: "uppercase", color: Colors.ink3, paddingHorizontal: 10, paddingTop: 8, paddingBottom: 4 },
  opcao: { flexDirection: "row", gap: 12, alignItems: "flex-start", padding: 10, minHeight: 60, borderRadius: 10 },
  opcaoSep: { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)" },
  opcaoFoco: { backgroundColor: "rgba(124,58,237,0.16)" },
  opcaoIco: { width: 36, height: 36, borderRadius: 10, backgroundColor: "rgba(124,58,237,0.16)", alignItems: "center", justifyContent: "center" },
  opcaoIcoCond: { backgroundColor: "rgba(14,116,144,0.25)" },
  opcaoTxt: { flex: 1, minWidth: 0 },
  opcaoNome: { fontSize: 14, fontWeight: "700", color: Colors.ink },
  opcaoSub: { fontSize: 12, color: Colors.ink2, lineHeight: 17, marginTop: 2 },
  fecharBtn: {
    minHeight: 44, marginTop: 6, borderRadius: 10, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.055)", borderWidth: 1, borderColor: "rgba(120,100,240,0.28)",
  },
  fecharTxt: { fontSize: 13.5, fontWeight: "500", color: Colors.ink },
});

export default GuardarMenu;
