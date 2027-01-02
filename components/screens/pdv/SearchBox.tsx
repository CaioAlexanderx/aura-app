// ============================================================
// AURA. -- PDV/Caixa · Glass search box with ⌘K shortcut
// ============================================================
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { tourTarget } from "@/utils/tourTarget";
import { View, Text, TextInput, StyleSheet, Platform } from "react-native";
import { Colors, Glass } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { IS_WEB, webOnly } from "./types";
import { criarDetector, criarLeitorDeCampo, OCIOSO_MS, type LeitorDeCampo } from "@/utils/leituraRapida";
import { EtiquetaDeTecla } from "./EtiquetaDeTecla";
import { CameraDoCaixa } from "./CameraDoCaixa";

type Props = {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** 16/09/2026: a busca tinha `minWidth: 340` fixo. Num 390px isso não
   *  deixava espaço pro chip de estado do leitor ao lado — agora ela ocupa a
   *  linha e o pai decide o limite. */
  maxWidth?: number;
  /** 28/09/2026: Enter na busca. O leitor global ignora teclas quando o foco
   *  está num campo — então quem bipa com o cursor na busca (o placeholder diz
   *  "ou código") via o código parado aqui e tinha de apagar antes do próximo
   *  bipe. Com isso o Enter do leitor lança o item e o pai limpa o campo. */
  onSubmit?: (v: string) => void;
  /** 17/11/2026 (p-156): ↑ ↓ trocam o produto destacado na grade. */
  onMoverDestaque?: (passo: number) => void;
  /** 29/09/2026: leitura do leitor de código DENTRO da busca, com ou sem
   *  Enter. Uma rajada rápida (ver utils/leituraRapida) vira bipe: o campo
   *  volta ao texto de antes e o código vai para onScan. Sem isso, leitor
   *  configurado sem Enter deixava o código na busca e o próximo bipe
   *  grudava nele. Digitação normal continua sendo busca.
   *  09/10/2026: na web a leitura é reconhecida no keydown, pelo horário do
   *  próprio evento, e o código é engolido antes de entrar no campo (ver
   *  criarLeitorDeCampo). O caminho pelo onChangeText fica só para onde não
   *  há keydown (app nativo). */
  onScan?: (code: string) => void;
  /** 31/12/2026: o campo do computador. Ausente (toque) = a busca de sempre. */
  campo?: CampoDaBusca;
  /** 31/12/2026: a pílula de vidro do Caixa novo. Ausente = a busca de sempre. */
  pilula?: PilulaDaBusca;
};

export type PilulaDaBusca = { caixa: any; texto: any; selo: any; apagado: string; /** Sem a lupa, quando falta largura (celular com Comandas). */ semLupa?: boolean; /** O item que está sendo mudado (↑). */ item: string | null };

export type CampoDaBusca = {
  /** "3 ×": a quantidade que espera o próximo produto. */
  selo: string | null;
  rotulo: string;
  /** O campo está mudando a quantidade de um item do carrinho. */
  mudandoItem: boolean;
  /** Setas, Del, Esc e Enter. Devolver true = a tecla já foi usada. */
  onTecla: (key: string, texto: string, e: KeyboardEvent) => boolean;
  /** Uma rajada curta do leitor é um código? (ver criarLeitorDeCampo) */
  aceitaCurta: (code: string, comEnter: boolean) => boolean;
};

/** 17/11/2026 (p-153): o Ctrl/⌘+K (e o F6, depois) vem do listener único da
 *  tela do Caixa (hooks/useAtalhosDoCaixa), que chama `focar()` pelo ref. */
export type SearchBoxHandle = {
  focar: (opcoes?: { semRolar?: boolean }) => void;
  temFoco: () => boolean;
  /** Uma janela abriu por cima: as teclas e o bipe são dela. */
  soltar: () => void;
  /** Tecla que saiu com o foco solto: o cursor vem para cá e o navegador
   *  escreve o caractere aqui. O leitor a conta como a primeira da rajada. */
  receberTecla: (e: KeyboardEvent) => void;
};

export const SearchBox = forwardRef<SearchBoxHandle, Props>(function SearchBox({ value, onChange, placeholder, maxWidth, onSubmit, onScan, onMoverDestaque, campo, pilula }, handleRef) {
  const ref = useRef<TextInput | null>(null);
  useImperativeHandle(handleRef, () => ({
    focar: (opcoes) => {
      const el: any = ref.current;
      if (el && typeof el.focus === "function") el.focus(opcoes?.semRolar ? { preventScroll: true } : undefined);
    },
    temFoco: () => !!ref.current && typeof document !== "undefined" && document.activeElement === (ref.current as any),
    soltar: () => { (ref.current as any)?.blur?.(); },
    receberTecla: (e) => {
      const el: any = ref.current;
      if (!el || typeof el.focus !== "function") return;
      el.focus({ preventScroll: true });
      const fim = String(el.value ?? "").length;
      el.setSelectionRange?.(fim, fim);
      leitorRef.current?.tecla(e);
    },
  }), []);
  const detector = useRef(criarDetector()).current;
  const ultimoValor = useRef(value);
  const antesDaRajada = useRef(value);
  const timer = useRef<any>(null);
  useEffect(() => { ultimoValor.current = value; }, [value]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Web: leitor reconhecido no keydown do próprio campo, em captura.
  const tecladoLigado = useRef(false);
  const onChangeRef = useRef(onChange);
  const onScanRef = useRef(onScan);
  onChangeRef.current = onChange;
  onScanRef.current = onScan;
  const campoRef = useRef(campo);
  campoRef.current = campo;
  const leitorRef = useRef<LeitorDeCampo | null>(null);
  const temLeitor = !!onScan;
  useEffect(() => {
    const el: any = ref.current;
    if (!IS_WEB || !temLeitor || !el || typeof el.addEventListener !== "function") return;
    const leitor = criarLeitorDeCampo({
      valor: () => String(el.value ?? ""),
      escrever: (v) => { ultimoValor.current = v; onChangeRef.current(v); },
      onLeitura: (code) => onScanRef.current?.(code),
      aceitaCurta: (code, comEnter) => !!campoRef.current?.aceitaCurta(code, comEnter),
    });
    leitorRef.current = leitor;
    const aoTecla = (e: KeyboardEvent) => leitor.tecla(e);
    el.addEventListener("keydown", aoTecla, true);
    tecladoLigado.current = true;
    return () => {
      el.removeEventListener("keydown", aoTecla, true);
      tecladoLigado.current = false;
      leitorRef.current = null;
      leitor.cancelar();
    };
  }, [temLeitor]);

  // 17/11/2026 (p-156): ↑ ↓ trocam o produto destacado; Esc limpa a busca.
  // Fase normal (depois do leitor, que ouve em captura).
  const valorRef = useRef(value);
  valorRef.current = value;
  const moverRef = useRef(onMoverDestaque);
  moverRef.current = onMoverDestaque;
  useEffect(() => {
    const el: any = ref.current;
    if (!IS_WEB || !el || typeof el.addEventListener !== "function") return;
    const aoTecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      if (campoRef.current?.onTecla(e.key, String(valorRef.current || ""), e)) { e.preventDefault(); return; }
      const temTexto = String(valorRef.current || "").trim() !== "";
      if (!temTexto) return;
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && moverRef.current) {
        e.preventDefault();
        moverRef.current(e.key === "ArrowDown" ? 1 : -1);
      } else if (e.key === "Escape") {
        e.preventDefault();
        ultimoValor.current = "";
        onChangeRef.current("");
      }
    };
    el.addEventListener("keydown", aoTecla);
    return () => el.removeEventListener("keydown", aoTecla);
  }, []);

  // Fecha a rajada: se foi leitura, desfaz o texto que ela digitou e lança o código.
  function fecharRajada(): boolean {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const code = detector.leitura();
    // Pedaço curto fica no detector: se o resto da leitura chegar logo depois
    // de um soluço, ele emenda (ver utils/leituraRapida).
    if (!code || !onScan) return false;
    detector.reset();
    ultimoValor.current = antesDaRajada.current;
    onChange(antesDaRajada.current);
    onScan(code);
    return true;
  }

  function aoMudar(v: string) {
    const anterior = ultimoValor.current || "";
    if (tecladoLigado.current) {
      // O keydown já cuida do leitor; aqui é só o texto.
    } else if (onScan && v.length === anterior.length + 1 && v.startsWith(anterior)) {
      // Um caractere a mais no fim: pode ser o leitor digitando.
      if (detector.tecla(v.slice(-1), Date.now())) antesDaRajada.current = anterior;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(fecharRajada, OCIOSO_MS);
    } else {
      // Apagou, colou, editou no meio: é a pessoa mexendo, não o leitor.
      detector.reset();
    }
    ultimoValor.current = v;
    onChange(v);
  }

  function aoEnviar(e: any) {
    if (!tecladoLigado.current && fecharRajada()) return;
    onSubmit?.(e?.nativeEvent?.text ?? value);
  }

  const webBox = webOnly({
    background: Glass.card,
    backdropFilter: "blur(12px)",
    WebkitBackdropFilter: "blur(12px)",
    border: "1px solid " + Glass.lineBorderCard,
  });

  if (pilula) {
    const selo = pilula.item || campo?.selo || null;
    return (
      <View {...tourTarget("pdv.busca")} {...(IS_WEB ? ({ dataSet: { cx: "busca" } } as any) : {})} style={pilula.caixa}>
        {pilula.semLupa ? null : <Icon name="search" size={19} color={pilula.apagado} />}
        {selo ? <Text style={pilula.selo} numberOfLines={1} testID={pilula.item ? "pdv-selo-item" : "pdv-selo-quantidade"}>{selo}</Text> : null}
        <TextInput
          ref={ref}
          style={pilula.texto}
          accessibilityLabel={campo ? (campo.selo ? campo.rotulo + ", " + campo.selo : campo.rotulo) : placeholder}
          value={value}
          onChangeText={aoMudar}
          onSubmitEditing={onSubmit || onScan ? aoEnviar : undefined}
          testID="pdv-busca"
          blurOnSubmit={false}
          returnKeyType="search"
          placeholder={placeholder}
          placeholderTextColor={pilula.apagado}
        />
        {onScan ? <CameraDoCaixa onScan={onScan} /> : null}
      </View>
    );
  }

  return (
    <View {...tourTarget("pdv.busca")} style={[s.box, maxWidth ? { maxWidth } : null, Platform.OS === "web" ? (webBox as any) : { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border }, campo ? s.boxDoCampo : null, campo ? (webOnly(campo.mudandoItem ? BRILHO_DO_ITEM : ANEL_DO_CAMPO) as any) : null]}>
      <Icon name="search" size={15} color={Colors.ink3} />
      {campo && campo.selo ? <Text style={s.selo} testID="pdv-selo-quantidade">{campo.selo}</Text> : null}
      <TextInput
        ref={ref}
        style={[s.input, campo ? s.inputDoCampo : null] as any}
        {...(campo ? { accessibilityLabel: campo.selo ? campo.rotulo + ", " + campo.selo : campo.rotulo } : null)}
        value={value}
        onChangeText={aoMudar}
        onSubmitEditing={onSubmit || onScan ? aoEnviar : undefined}
        testID="pdv-busca"
        blurOnSubmit={false}
        returnKeyType="search"
        placeholder={placeholder || "Buscar produto ou código…"}
        placeholderTextColor={Colors.ink3}
      />
      {/* 17/11/2026 (p-155): era "⌘K" fixo (aparecia no Windows e no toque).
          Agora a tecla do mapa, no sistema do aparelho: F6 no Windows, ⌘K
          no Mac; só com mouse e teclado. */}
      <EtiquetaDeTecla acao="busca" />
      {/* 10/12/2026 (hotfix): câmera de volta ao Caixa. Só no toque, na web,
          com getUserMedia (ver CameraDoCaixa); a leitura vai para o mesmo
          onScan do leitor físico. Com mouse e teclado não renderiza nada. */}
      {onScan ? <CameraDoCaixa onScan={onScan} /> : null}
    </View>
  );
});

const ANEL_DO_CAMPO = { border: "2px solid " + Colors.violet, boxShadow: "0 0 0 3px rgba(124,58,237,0.14)" };
const BRILHO_DO_ITEM = { border: "2px solid " + Colors.violet, boxShadow: "0 0 0 3px rgba(124,58,237,0.14), 0 0 24px rgba(124,58,237,0.38)" };

const s = StyleSheet.create({
  boxDoCampo: { minHeight: 52, paddingVertical: 8, flexGrow: 1, flexShrink: 1, flexBasis: 320, minWidth: 0 },
  inputDoCampo: { fontSize: 16, minWidth: 0 },
  selo: {
    backgroundColor: Colors.violet, color: "#fff", fontWeight: "700", fontSize: 15, borderRadius: 8,
    paddingHorizontal: 9, paddingVertical: 4, overflow: "hidden", flexShrink: 0,
  },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    flex: 1,
    minWidth: 0,
  },
  input: {
    flex: 1,
    backgroundColor: "transparent",
    color: Colors.ink,
    fontSize: 13,
    outlineStyle: "none",
    borderWidth: 0 as any,
  } as any,
});

export default SearchBox;
