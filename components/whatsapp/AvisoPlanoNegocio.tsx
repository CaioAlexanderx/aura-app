// ============================================================
// AvisoPlanoNegocio — o aviso único "Disponível no plano Negócio" (29/11/2026)
//
// Mesmo vidro escuro do anúncio do WhatsApp, sem cara de oferta e sem cartão fixo:
// só abre quando a lojista TENTA um envio pago/automático no teste (stores/waPlanoNegocio)
// ou quando o servidor recusa com PLANO_NEGOCIO. Um componente, montado uma vez no shell.
// ============================================================
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "expo-router";
import { useAvisoPlano } from "@/stores/waPlanoNegocio";
import { TEXTO_AVISO_PLANO_NEGOCIO, TEXTO_AVISO_EM_BREVE, TITULO_AVISO_EM_BREVE } from "@/utils/waTeste";
import { useWaFontes } from "./waVisual";
import { BotaoPrincipal } from "./guias/GuiaExec";
import { WEB, Z, useGuiaCss } from "./guias/guiaVisual";

export function AvisoPlanoNegocio() {
  const aberto = useAvisoPlano((s) => s.aberto);
  const fechar = useAvisoPlano((s) => s.fechar);
  const emBreve = useAvisoPlano((s) => s.variante) === "em_breve";
  const router = useRouter();
  const caixa = useRef<HTMLDivElement | null>(null);
  useGuiaCss(aberto);
  useWaFontes();

  useEffect(() => {
    if (!aberto || typeof window === "undefined") return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); fechar(); } };
    window.addEventListener("keydown", h);
    const t = setTimeout(() => { try { caixa.current?.focus({ preventScroll: true }); } catch { /* ok */ } }, 60);
    return () => { window.removeEventListener("keydown", h); clearTimeout(t); };
  }, [aberto, fechar]);

  if (!aberto || !WEB || typeof document === "undefined") return null;
  const verPlanos = () => { fechar(); router.push("/(tabs)/planos" as any); };
  return createPortal(
    <div className="wag-root" data-testid="wa-aviso-plano" style={{ position: "fixed", inset: 0, zIndex: Z.guia + 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(4,2,15,.6)" } as any}
      onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div ref={caixa} className="wag-tip" role="dialog" aria-modal="true" aria-labelledby="wag-plano-titulo" tabIndex={-1} data-pos="centro"
        style={{ position: "relative", width: "100%", maxWidth: 420, padding: "22px 22px 18px", gap: 0 }}>
        <h2 id="wag-plano-titulo" className="wag-h" style={{ fontSize: 24, margin: "0 0 8px" }} data-testid="aviso-plano-titulo">{emBreve ? TITULO_AVISO_EM_BREVE : "Disponível no plano Negócio"}<em>.</em></h2>
        <p className="wag-p" style={{ fontSize: 15 }} data-testid="aviso-plano-texto">{emBreve ? TEXTO_AVISO_EM_BREVE : TEXTO_AVISO_PLANO_NEGOCIO}</p>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 16 }}>
          <button type="button" className="wag-lnk" style={{ paddingLeft: 0 }} onClick={fechar} data-testid="aviso-plano-entendi">Entendi</button>
          {emBreve
            ? <BotaoPrincipal onClick={fechar} testID="aviso-plano-entendi-principal">Entendi</BotaoPrincipal>
            : <BotaoPrincipal seta onClick={verPlanos} testID="aviso-plano-planos">Ver os planos</BotaoPrincipal>}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default AvisoPlanoNegocio;
