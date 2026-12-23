// ============================================================
// AURA. — useGlobalBarcodeScanner (11/05/2026)
// Hook que escuta teclas globalmente e detecta o padrão de scanner
// USB/Bluetooth (sequência rápida de chars terminada em Enter).
// Dispara onScan(code) ao detectar Enter com buffer válido.
//
// Padrão clássico de PDV: scanner sempre ouvindo, operador nunca
// precisa clicar em campo, basta bipar e o item entra no carrinho.
//
// Comportamento:
// - IGNORA teclas quando foco está em <input>, <textarea>, <select>
//   ou contenteditable — operador pode digitar livremente em campos
//   de cliente/cupom/preço/etc sem que vire código de barras.
// - Buffer reseta após `idleMs` de inatividade (default 500ms).
//   Scanner USB digita ~10ms/char, então 500ms cobre folgado e ainda
//   distingue de digitação humana (~200ms/char).
// - Disparado apenas por Enter com buffer >= `minLength`.
// - Filtra atalhos com Ctrl/Alt/Meta pra não interferir.
//
// Uso: chamar com onScan + enabled. Mantenha `enabled=false` quando
// houver modal full-screen abrindo (caixa, troca, variante).
// ============================================================
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { criarDetector, OCIOSO_MS } from "@/utils/leituraRapida";

type Options = {
  onScan: (code: string) => void;
  enabled?: boolean;
  minLength?: number;
  idleMs?: number;
  /** 01/12/2026: leitura menor que minLength (etiqueta "43") só vale quando
   *  veio colada, com Enter, e a loja tem este código. Ausente = não vale. */
  aceitaCurto?: (code: string) => boolean;
  /** 17/12/2026: com o leitor desligado (um aviso aberto por cima do Caixa),
   *  ainda segura o Enter de uma rajada do leitor para ele não "clicar" o
   *  botão do aviso que está com o foco. O código é descartado. */
  seguraEnterDesligado?: boolean;
};

const IS_WEB = Platform.OS === "web";

/** Leitores ligados agora, o último por cima. */
const ligados: { current: (code: string) => void }[] = [];

/** Bipe lido dentro de um campo que não é de código: segue o caminho de sempre
 *  (no Caixa, o próximo item). Sem leitor na tela, o código é descartado. */
export function encaminharLeitura(code: string) {
  ligados[ligados.length - 1]?.current(code);
}

function isEditableTarget(t: EventTarget | null): boolean {
  if (!t) return false;
  const el = t as HTMLElement;
  if (!el || !el.tagName) return false;
  const tag = (el.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  return false;
}

export function useGlobalBarcodeScanner({
  onScan,
  enabled = true,
  minLength = 3,
  idleMs = 500,
  aceitaCurto,
  seguraEnterDesligado = false,
}: Options) {
  const bufferRef = useRef<string>("");
  const lastKeyAtRef = useRef<number>(0);
  const onScanRef = useRef(onScan);
  const aceitaCurtoRef = useRef(aceitaCurto);
  aceitaCurtoRef.current = aceitaCurto;
  // 29/09/2026: leitor sem Enter no fim (ou com Tab). A rajada rápida vira
  // leitura sozinha depois de OCIOSO_MS sem tecla — ver utils/leituraRapida.
  const detectorRef = useRef(criarDetector());
  const timerRef = useRef<any>(null);

  // Mantém ref atualizada sem re-bindar o listener.
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!IS_WEB || !enabled || typeof window === "undefined") return;

    function dispararRajada() {
      timerRef.current = null;
      const code = detectorRef.current.leitura();
      // Pedaço curto fica: o resto da leitura pode chegar depois de um soluço.
      if (!code) return;
      detectorRef.current.reset();
      bufferRef.current = "";
      onScanRef.current(code);
    }

    function handler(e: KeyboardEvent) {
      // Não captura se foco está em campo editável (operador digitando).
      if (isEditableTarget(e.target)) return;
      // Modificadores → pula pra não interferir em atalhos (Ctrl+K, etc).
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      // 09/10/2026: horário do próprio evento, não o de quando o código roda —
      // com a tela ocupada o Date.now esticava a pausa e partia a leitura.
      const now = e.timeStamp || Date.now();
      // Reset buffer se passou muito tempo desde a última tecla.
      if (now - lastKeyAtRef.current > idleMs) {
        bufferRef.current = "";
      }
      lastKeyAtRef.current = now;

      if (e.key === "Tab" && detectorRef.current.leitura()) {
        // Leitor configurado com Tab no fim: é o fim da leitura, não troca de campo.
        e.preventDefault();
        if (timerRef.current) clearTimeout(timerRef.current);
        dispararRajada();
        return;
      }

      if (e.key === "Enter") {
        if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
        const curta = detectorRef.current.curta();
        detectorRef.current.reset();
        const code = bufferRef.current;
        bufferRef.current = "";
        if (code.length >= minLength || (curta !== null && curta === code && !!aceitaCurtoRef.current?.(code))) {
          e.preventDefault();
          // O Enter do leitor não pode chegar ao botão que ficou com o foco
          // (o "+" do item, a lixeira, um produto da grade): o Pressable do
          // react-native-web trata Enter como clique.
          e.stopPropagation();
          onScanRef.current(code);
        }
        return;
      }

      // Aceita apenas chars imprimíveis de 1 caractere (letras, dígitos,
      // pontuação). Filtra teclas como Shift, Tab, F1, ArrowUp, etc.
      if (e.key && e.key.length === 1) {
        bufferRef.current += e.key;
        detectorRef.current.tecla(e.key, now);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(dispararRajada, OCIOSO_MS);
      }
    }

    window.addEventListener("keydown", handler, true);
    ligados.push(onScanRef);
    return () => {
      ligados.splice(ligados.indexOf(onScanRef), 1);
      window.removeEventListener("keydown", handler, true);
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
      detectorRef.current.reset();
    };
  }, [enabled, minLength, idleMs]);

  // 17/12/2026: leitor desligado por um aviso (reserva, escolha do código,
  // troco…). O bipe não entra em lugar nenhum, mas o Enter do fim dele chegava
  // ao botão focado do aviso, que o Pressable do react-native-web trata como
  // clique. Aqui só se segura esse Enter; campo de texto e Enter digitado à
  // mão (sem rajada antes) passam como sempre.
  const guardaRef = useRef(criarDetector());
  useEffect(() => {
    if (!IS_WEB || enabled || !seguraEnterDesligado || typeof window === "undefined") return;
    const det = guardaRef.current;
    det.reset();
    function guarda(e: KeyboardEvent) {
      if (isEditableTarget(e.target)) { det.reset(); return; }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Enter") {
        const doLeitor = !!det.leitura() || det.confirmada();
        det.reset();
        if (doLeitor) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (e.key && e.key.length === 1) det.tecla(e.key, e.timeStamp || Date.now());
    }
    window.addEventListener("keydown", guarda, true);
    return () => {
      window.removeEventListener("keydown", guarda, true);
      det.reset();
    };
  }, [enabled, seguraEnterDesligado]);
}

export default useGlobalBarcodeScanner;
