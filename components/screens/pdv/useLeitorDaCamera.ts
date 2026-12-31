// ============================================================
// AURA. — O motor da câmera do Caixa (saiu do CameraDoCaixa em 31/12/2026)
//
// Um só para o leitor em tela cheia e para a câmera do Caixa de uma mão.
//   • BarcodeDetector quando o navegador tem, com os formatos que ele diz
//     suportar; sem ele (Safari do iPhone), jsQR lê só QR Code.
//   • Lê UMA vez: a primeira leitura desliga a câmera. É a proteção contra a
//     mesma etiqueta somar sozinha enquanto está na frente.
//   • `ligada` falso, desmontar, bloquear o celular ou trocar de aba: a câmera
//     desliga na hora. Voltou para a tela com `ligada`, abre de novo.
// ============================================================
import { useEffect, useRef, useState } from "react";

const FORMATOS = ["qr_code", "ean_13", "ean_8", "code_128", "code_39", "upc_a", "upc_e"];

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

const escondida = () => typeof document !== "undefined" && document.visibilityState === "hidden";

export function useLeitorDaCamera({ ligada, onLeitura, onErro, aoLer }: {
  ligada: boolean;
  onLeitura: (code: string) => void;
  onErro: (e: any) => void;
  /** Com a imagem ainda na tela, logo antes de desligar. */
  aoLer?: (video: HTMLVideoElement) => void;
}) {
  const videoRef = useRef<any>(null);
  const [pronta, setPronta] = useState(false);
  const [leBarras, setLeBarras] = useState(true);
  const [aVista, setAVista] = useState(() => !escondida());
  const vivo = useRef({ onLeitura, onErro, aoLer });
  vivo.current = { onLeitura, onErro, aoLer };
  const desligarAgora = useRef<(() => void) | null>(null);

  // Bloquear o celular ou sair do app: desliga aqui mesmo, sem esperar a tela
  // se redesenhar (a página pode congelar antes).
  useEffect(() => {
    if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
    const sumiu = () => { desligarAgora.current?.(); setAVista(false); };
    const mudou = () => { if (escondida()) sumiu(); else setAVista(true); };
    const voltou = () => { if (!escondida()) setAVista(true); };
    document.addEventListener("visibilitychange", mudou);
    window.addEventListener("pagehide", sumiu);
    window.addEventListener("pageshow", voltou);
    return () => {
      document.removeEventListener("visibilitychange", mudou);
      window.removeEventListener("pagehide", sumiu);
      window.removeEventListener("pageshow", voltou);
    };
  }, []);

  const acesa = ligada && aVista;
  useEffect(() => {
    if (!acesa) return;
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
    desligarAgora.current = desligar;

    function achou(raw: string) {
      const code = String(raw || "").trim();
      if (parado || !code) return;
      try { vivo.current.aoLer?.(videoRef.current); } catch { /* só a imagem parada */ }
      desligar();
      try { if (typeof navigator.vibrate === "function") navigator.vibrate(80); } catch { /* nada */ }
      vivo.current.onLeitura(code);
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
        vivo.current.onErro(e);
      }
    })();

    return () => { desligar(); desligarAgora.current = null; setPronta(false); };
  }, [acesa]);

  return { videoRef, pronta, leBarras };
}
