import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { ativarAviso, estadoDoAviso, type EstadoDoAviso } from "@/services/webPush";

// "Ligar avisos" neste aparelho (28/12/2026): a inscrição de notificação que
// já existe (services/webPush), para o Repor estoque e para o convite de quem
// define o primeiro mínimo. `ligar` precisa ser chamada direto do toque: o
// navegador só pergunta depois de um gesto.
export function useAvisosNoAparelho(companyId: string | null | undefined, olhar = true) {
  const [estado, setEstado] = useState<EstadoDoAviso | "carregando">("carregando");
  const [ligando, setLigando] = useState(false);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  useEffect(() => {
    if (!olhar) return;
    if (Platform.OS !== "web") { setEstado("indisponivel"); return; }
    let atual = true;
    Promise.resolve().then(estadoDoAviso)
      .then((e) => { if (atual) setEstado(e); })
      .catch(() => { if (atual) setEstado("indisponivel"); });
    return () => { atual = false; };
  }, [olhar]);

  /** O novo estado, ou null quando não deu. */
  const ligar = useCallback(async (): Promise<EstadoDoAviso | null> => {
    if (!companyId) return null;
    setLigando(true);
    try {
      const novo = await ativarAviso(companyId);
      if (vivo.current) setEstado(novo);
      return novo;
    } catch {
      return null;
    } finally {
      if (vivo.current) setLigando(false);
    }
  }, [companyId]);

  return { estado, ligando, ligar };
}
