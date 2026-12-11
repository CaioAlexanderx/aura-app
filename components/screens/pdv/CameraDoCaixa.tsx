// ============================================================
// AURA. — components/screens/pdv/CameraDoCaixa.tsx (10/12/2026, hotfix)
//
// Botão de câmera na busca do Caixa + leitor em tela cheia. O redesign de
// abril trocou o ScannerBar (que embrulhava o ScannerInput, com câmera) pela
// SearchBox, e o Caixa ficou sem câmera: quem vende pelo celular não tinha
// como ler o código. Volta aqui, só onde faz sentido:
//   • web (PWA/navegador), com getUserMedia;
//   • aparelho de toque — `(hover: none) and (pointer: coarse)`. No computador
//     com mouse nada muda (o leitor USB resolve).
//   • App nativo: não renderiza nada.
//
// Leitura: BarcodeDetector quando o navegador tem (Chrome/Android), com os
// formatos que ele diz suportar; sem ele (Safari do iPhone), jsQR lê só QR
// Code — o aviso na tela diz isso. A primeira leitura vai para o mesmo
// onScan do leitor físico (o handleScan do Caixa lança o produto e dá o
// retorno), vibra, desliga a câmera e fecha.
//
// O leitor abre pelo WebPortal: o react-native-web dá z-index:0 a cada View
// e prende overlay fixo dentro do shell. role="dialog" + aria-modal param os
// atalhos do Caixa enquanto a câmera está aberta. Esc fecha.
// Mesmo desenho de câmera do WarrantyScanner (os/WarrantyScanner.tsx).
// ============================================================
import { createElement, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, Platform } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { WebPortal } from "@/components/WebPortal";

export const CONSULTA_DO_TOQUE = "(hover: none) and (pointer: coarse)";

const FORMATOS = ["qr_code", "ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e"];

export const TEXTOS_DA_CAMERA = {
  botao: "Ler código com a câmera",
  dica: "Aponte para o código de barras ou QR Code",
  dicaSoQr: "Aponte para o QR Code. Neste celular a câmera lê só QR Code; para código de barras, use o Chrome no Android ou um leitor USB/Bluetooth.",
  abrindo: "Abrindo a câmera…",
  fechar: "Fechar",
};

const IS_WEB = Platform.OS === "web";

/** Web + getUserMedia + aparelho de toque. Lido na hora. */
export function cameraDoCaixaDisponivel(): boolean {
  try {
    if (!IS_WEB || typeof window === "undefined" || typeof navigator === "undefined") return false;
    if (typeof navigator.mediaDevices?.getUserMedia !== "function") return false;
    if (typeof window.matchMedia !== "function") return false;
    return !!window.matchMedia(CONSULTA_DO_TOQUE).matches;
  } catch { return false; }
}

/** Mesmas mensagens do startCamera do ScannerInput. */
function mensagemDoErro(e: any): string {
  const name = e?.name || "";
  return name === "OverconstrainedError" ? "Nenhuma câmera compatível encontrada."
    : name === "NotAllowedError" ? "Permissão de câmera negada. Verifique as configurações do navegador."
    : name === "NotFoundError" ? "Nenhuma câmera detectada neste dispositivo."
    : name === "NotReadableError" ? "Câmera em uso por outro app. Feche e tente novamente."
    : "Não foi possível acessar a câmera (" + (name || "erro desconhecido") + ").";
}

/** jsQR só quando o navegador não tem BarcodeDetector (Safari do iPhone):
 *  carregado na hora, para a busca do Caixa não depender dele ao montar. */
function carregarJsQR(): ((data: Uint8ClampedArray, w: number, h: number, o?: any) => { data: string } | null) | null {
  try {
    const m = require("jsqr");
    return (m && m.default) || m || null;
  } catch { return null; }
}

/** BarcodeDetector com os formatos que o navegador suporta; null se não há. */
async function criarDetector(): Promise<{ detector: any; leBarras: boolean } | null> {
  const BD = typeof window !== "undefined" ? (window as any).BarcodeDetector : undefined;
  if (!BD) return null;
  let formatos = FORMATOS;
  try {
    if (typeof BD.getSupportedFormats === "function") {
      const suportados: string[] = await BD.getSupportedFormats();
      formatos = FORMATOS.filter((f) => suportados.includes(f));
    }
  } catch { /* fica com a lista inteira */ }
  if (!formatos.length) return null;
  try {
    return { detector: new BD({ formats: formatos }), leBarras: formatos.some((f) => f !== "qr_code") };
  } catch { return null; }
}

export function CameraDoCaixa({ onScan }: { onScan: (code: string) => void }) {
  // Decidido depois de montar: o primeiro render é igual em todo aparelho.
  const [disponivel, setDisponivel] = useState(false);
  const [aberta, setAberta] = useState(false);
  useEffect(() => { setDisponivel(cameraDoCaixaDisponivel()); }, []);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  if (!disponivel) return null;
  return (
    <>
      <Pressable
        onPress={() => setAberta(true)}
        style={s.botao}
        accessibilityRole="button"
        accessibilityLabel={TEXTOS_DA_CAMERA.botao}
        testID="caixa-camera-botao"
        hitSlop={4}
      >
        <Icon name="camera" size={18} color={Colors.violet3} />
      </Pressable>
      {aberta ? (
        <LeitorDaCamera
          onFechar={() => setAberta(false)}
          onLeitura={(code) => { setAberta(false); onScanRef.current(code); }}
        />
      ) : null}
    </>
  );
}

function LeitorDaCamera({ onFechar, onLeitura }: { onFechar: () => void; onLeitura: (code: string) => void }) {
  const videoRef = useRef<any>(null);
  const [pronta, setPronta] = useState(false);
  const [leBarras, setLeBarras] = useState(true);
  const onFecharRef = useRef(onFechar);
  const onLeituraRef = useRef(onLeitura);
  onFecharRef.current = onFechar;
  onLeituraRef.current = onLeitura;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let parado = false;
    let canvas: HTMLCanvasElement | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    let detector: any = null;
    let jsQR: ReturnType<typeof carregarJsQR> = null;

    // Fechar, ler ou desmontar: sempre para o quadro e desliga a câmera.
    function desligar() {
      parado = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
      const video = videoRef.current;
      if (video) { try { video.srcObject = null; } catch { /* nada */ } }
    }

    function achou(raw: string) {
      const code = String(raw || "").trim();
      if (parado || !code) return;
      desligar();
      try { if (typeof navigator.vibrate === "function") navigator.vibrate(80); } catch { /* nada */ }
      onLeituraRef.current(code);
    }

    async function quadro() {
      if (parado) return;
      const video = videoRef.current as HTMLVideoElement | null;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        try {
          if (detector) {
            const r = await detector.detect(video);
            if (r && r.length && r[0].rawValue) { achou(r[0].rawValue); return; }
          } else {
            if (!canvas) {
              jsQR = carregarJsQR();
              canvas = document.createElement("canvas");
              ctx = canvas.getContext("2d", { willReadFrequently: true } as any) as CanvasRenderingContext2D | null;
            }
            if (ctx && jsQR) {
              // jsQR roda no processador a cada quadro: até 640 px de largura
              // basta para o QR e não trava iPhone mais antigo.
              const escala = Math.min(1, 640 / video.videoWidth);
              canvas.width = Math.round(video.videoWidth * escala);
              canvas.height = Math.round(video.videoHeight * escala);
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const q = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
              if (q && q.data) { achou(q.data); return; }
            }
          }
        } catch { /* quadro ruim: tenta o próximo */ }
      }
      if (!parado) raf = requestAnimationFrame(quadro);
    }

    (async () => {
      try {
        const d = await criarDetector();
        if (parado) return;
        detector = d?.detector ?? null;
        setLeBarras(!!d?.leBarras);
        const novo = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (parado) { novo.getTracks().forEach((t) => t.stop()); return; }
        stream = novo;
        const video = videoRef.current as HTMLVideoElement | null;
        if (!video) { desligar(); return; }
        video.srcObject = novo;
        video.setAttribute("playsinline", "true");
        video.muted = true;
        await video.play();
        if (parado) return;
        setPronta(true);
        quadro();
      } catch (e: any) {
        if (parado) return;
        console.warn("[CameraDoCaixa] erro ao abrir a câmera:", e?.name, e?.message);
        desligar();
        toast.error(mensagemDoErro(e));
        onFecharRef.current();
      }
    })();

    return desligar;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onFecharRef.current();
    }
    window.addEventListener("keydown", aoTecla);
    return () => window.removeEventListener("keydown", aoTecla);
  }, []);

  const dialogo = { role: "dialog", "aria-modal": true, "aria-label": TEXTOS_DA_CAMERA.botao } as any;
  return (
    <WebPortal active>
      <View style={s.fundo} testID="caixa-camera-leitor" {...dialogo}>
        {createElement("video", {
          ref: videoRef,
          style: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", background: "#000" },
          muted: true,
          playsInline: true,
          autoPlay: true,
        })}
        <View style={s.mira} />
        <View style={s.topo}>
          <Pressable
            onPress={() => onFecharRef.current()}
            style={s.fechar}
            accessibilityRole="button"
            accessibilityLabel={TEXTOS_DA_CAMERA.fechar}
            testID="caixa-camera-fechar"
          >
            <Icon name="x" size={18} color="#fff" />
            <Text style={s.fecharTxt}>{TEXTOS_DA_CAMERA.fechar}</Text>
          </Pressable>
        </View>
        <View style={s.rodape}>
          {!pronta ? <Text style={s.abrindo}>{TEXTOS_DA_CAMERA.abrindo}</Text> : null}
          <Text style={s.dica} testID="caixa-camera-dica">{leBarras ? TEXTOS_DA_CAMERA.dica : TEXTOS_DA_CAMERA.dicaSoQr}</Text>
        </View>
      </View>
    </WebPortal>
  );
}

const s = StyleSheet.create({
  // 40×40 de toque sem engordar a busca (a margem negativa come o padding).
  botao: {
    width: 40, height: 40, marginVertical: -8, marginRight: -8, flexShrink: 0,
    borderRadius: 10, alignItems: "center", justifyContent: "center",
  },
  fundo: {
    position: "absolute" as any, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "#000", alignItems: "center", justifyContent: "center", overflow: "hidden",
  },
  mira: {
    width: "78%", maxWidth: 360, aspectRatio: 1.6, borderRadius: 16,
    borderWidth: 3, borderColor: "rgba(255,255,255,0.85)", pointerEvents: "none",
  },
  topo: {
    position: "absolute" as any, top: 0, left: 0, right: 0,
    flexDirection: "row", justifyContent: "flex-end", padding: 16, paddingTop: 20,
  },
  fechar: {
    flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16,
    borderRadius: 22, backgroundColor: "rgba(0,0,0,0.6)", borderWidth: 1, borderColor: "rgba(255,255,255,0.5)",
  },
  fecharTxt: { color: "#fff", fontSize: 15, fontWeight: "700" },
  rodape: {
    position: "absolute" as any, left: 0, right: 0, bottom: 0,
    padding: 20, paddingBottom: 32, alignItems: "center", gap: 6, pointerEvents: "none",
  },
  abrindo: { color: "#fff", fontSize: 13 },
  dica: {
    color: "#fff", fontSize: 14, fontWeight: "600", textAlign: "center", lineHeight: 20,
    backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, maxWidth: 420,
  },
});

export default CameraDoCaixa;
