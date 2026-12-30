// A arte pronta na tela: desenha quando algo muda e guarda o endereço da
// prévia. `arte` nula: ainda não há o que desenhar (a loja está carregando).
import { useEffect, useRef, useState } from "react";
import { desenharArte } from "@/utils/arte/desenhar";
import type { Arte, ArtePronta, FormatoDaArte } from "@/utils/arte/tipos";

export function useArte(arte: Arte | null, formato: FormatoDaArte) {
  const [estado, setEstado] = useState<{ pronta: ArtePronta | null; url: string | null; falhou: boolean }>({ pronta: null, url: null, falhou: false });
  const [vez, setVez] = useState(0);
  const ultimaUrl = useRef<string | null>(null);
  // A foto do aparelho vem inteira no endereço (data:): basta o tamanho e o fim.
  const assinatura = arte ? JSON.stringify([arte, formato], (k, v) => (k === "foto" && typeof v === "string" && v.length > 2000 ? v.length + v.slice(-64) : v)) : "";

  useEffect(() => {
    if (!arte) return undefined;
    let vivo = true;
    // Um respiro: quem digita o nome não desenha uma arte por letra.
    const espera = setTimeout(async () => {
      try {
        const pronta = await desenharArte(arte, formato);
        if (!vivo) return;
        const url = URL.createObjectURL(pronta.arquivo);
        if (ultimaUrl.current) URL.revokeObjectURL(ultimaUrl.current);
        ultimaUrl.current = url;
        setEstado({ pronta, url, falhou: false });
      } catch {
        if (vivo) setEstado({ pronta: null, url: null, falhou: true });
      }
    }, 120);
    // Enquanto redesenha, "Postar" espera: nunca vai a imagem de antes.
    setEstado((e) => (e.pronta ? { ...e, pronta: null } : e));
    return () => { vivo = false; clearTimeout(espera); };
  }, [assinatura, vez]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { if (ultimaUrl.current) URL.revokeObjectURL(ultimaUrl.current); }, []);

  return { ...estado, denovo: () => setVez((v) => v + 1) };
}
