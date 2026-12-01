// ============================================================
// GuiaExec — o que o balão faz junto com a lojista (artboard GuiaExecucao)
//
// O balão chama as MESMAS ações e guardas da tela:
//   · conectar   — clica o botão real "Conectar" (o Embedded Signup que já existe);
//                  se ele está desabilitado (SDK carregando), o balão não finge.
//   · produto    — a lojista manda o produto na conversa de verdade; o passo
//                  segue quando o envio dá certo (contador do store).
// O passo avança pelo ESTADO (status conectado, produto enviado), nunca pelo clique. "Agora não" não liga nada.
// ============================================================
import React, { useState } from "react";
import { tourSelector } from "@/utils/tourTarget";
import type { GuiaCtx, PassoGuia } from "./guiasConteudo";

export interface ExecProps {
  passo: PassoGuia;
  ctx: GuiaCtx;
  /** Vai ao passo seguinte (ou fecha, no último). */
  proximo: () => void;
  /** Fecha o guia sem marcar como feito ("Faço depois"). */
  pular: () => void;
  /** Termina este guia e abre o guia n. */
  encadear: (n: 1 | 2 | 3) => void;
  /** O produto foi mandado depois que o passo abriu. */
  produtoFeito: boolean;
}

const Icone = () => (
  <span className="ic" aria-hidden="true">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
  </span>
);

export function BotaoPrincipal({ children, onClick, disabled, seta, wa, testID }: {
  children: React.ReactNode; onClick: () => void; disabled?: boolean; seta?: boolean; wa?: boolean; testID?: string;
}) {
  return (
    <button type="button" className={"wag-btn1" + (seta ? " seta" : "") + (wa ? " wa" : "")} onClick={onClick} disabled={disabled} data-testid={testID}>
      {children}{seta && <Icone />}
    </button>
  );
}

function Check({ on, onClick, children, testID }: { on: boolean; onClick: () => void; children: React.ReactNode; testID?: string }) {
  return (
    <button type="button" className="wag-chk" role="checkbox" aria-checked={on} onClick={onClick} data-testid={testID}>
      <span className={"wag-box" + (on ? " on" : "")} aria-hidden="true">{on ? "✓" : ""}</span>
      <span>{children}</span>
    </button>
  );
}

const Aviso = ({ children, cor, testID }: { children: React.ReactNode; cor?: string; testID?: string }) => (
  <span data-testid={testID} style={{ fontSize: 13, lineHeight: 1.45, color: cor || "rgba(184,172,223,.86)" }}>{children}</span>
);

/** Clica o botão real da tela. Devolve false se ele não está lá ou está desabilitado. */
export function tocaNaTela(chave: string): boolean {
  if (typeof document === "undefined") return false;
  try {
    const el = document.querySelector(tourSelector(chave)) as HTMLElement | null;
    if (!el) return false;
    if (el.getAttribute("aria-disabled") === "true" || (el as any).disabled) return false;
    el.click();
    return true;
  } catch { return false; }
}

// ── Guia 1 ───────────────────────────────────────────────────────────
function Antes({ proximo, pular, ctx }: ExecProps) {
  const [cel, setCel] = useState(false);
  const [fb, setFb] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const bloqueio = ctx.status?.token_expired === true ? "A conexão do número caiu. Toque em Reconectar na tela." : null;
  return (
    <>
      <div>
        <Check on={cel} onClick={() => setCel(!cel)} testID="guia-chk-cel">Estou com o celular do WhatsApp da loja</Check>
        <Check on={fb} onClick={() => setFb(!fb)} testID="guia-chk-fb">Sei entrar em um Facebook (pode ser o meu pessoal)</Check>
      </div>
      {!!bloqueio && <Aviso cor="#fcd34d">{bloqueio}</Aviso>}
      {falhou && <Aviso cor="#fcd34d" testID="guia-conectar-falhou">O botão ainda está carregando. Espere um instante e toque de novo.</Aviso>}
      {/* o botão verde acende com as duas conferências e chama o botão REAL da tela (o Embedded Signup que já existe) */}
      <BotaoPrincipal wa disabled={!(cel && fb)} testID="guia-acao" onClick={() => {
        if (tocaNaTela("wa.conectar")) { setFalhou(false); proximo(); } else setFalhou(true);
      }}>Conectar com o WhatsApp</BotaoPrincipal>
      <button type="button" className="wag-lnk" style={{ alignSelf: "flex-start", paddingLeft: 0 }} onClick={pular} data-testid="guia-faco-depois">Faço depois</button>
    </>
  );
}

function Aguardar({ ctx }: ExecProps) {
  return (
    <>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }} data-testid="guia-aguardando">
        <span className="wag-spin" aria-hidden="true" />
        <b style={{ fontSize: 16, fontWeight: 800 }}>Esperando o WhatsApp confirmar</b>
      </div>
      <Aviso>Esta tela segue sozinha quando terminar.</Aviso>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="wag-lnk" style={{ paddingLeft: 0 }} onClick={() => { tocaNaTela("wa.conectar"); }}>
          A janela não abriu? Abrir de novo
        </button>
      </div>
      {ctx.conectado && <Aviso cor="#6ee7b7">Conectado.</Aviso>}
    </>
  );
}

function Conectado({ ctx, passo, encadear }: ExecProps) {
  return (
    <>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <span className="wag-okc" aria-hidden="true">✓</span>
        <b style={{ fontSize: 17, fontWeight: 800, letterSpacing: "-.02em" }} data-testid="guia-numero-ligado">{ctx.telefone ? `${ctx.telefone} ligado` : "WhatsApp ligado"}</b>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <BotaoPrincipal seta onClick={() => encadear(3)} testID="guia-acao">{passo.cta || "Ver como usar a conversa"}</BotaoPrincipal>
      </div>
    </>
  );
}

// ── Guia 3 ───────────────────────────────────────────────────────────
function Produto({ produtoFeito, proximo }: ExecProps) {
  if (produtoFeito) {
    return (
      <>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="wag-okc" aria-hidden="true">✓</span>
          <b style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-.02em" }} data-testid="guia-produto-feito">Foi, e de graça<span style={{ color: "#9a6cf7" }}>.</span></b>
        </div>
        <p className="wag-p">Orçamento, Pix, link da loja, foto e áudio funcionam do mesmo jeito. Quando a conversa fechar, chamar a cliente é pelo WhatsApp do celular, de graça.</p>
        <div><BotaoPrincipal seta onClick={proximo} testID="guia-proximo-exec">Próximo</BotaoPrincipal></div>
      </>
    );
  }
  return (
    <>
      <p className="wag-p">Toque em Produto e escolha um. Responder pela Aura é de graça até 1.000 mensagens por mês.</p>
      <Aviso testID="guia-produto-espera">O guia segue quando o produto chegar na conversa.</Aviso>
      <div><button type="button" className="wag-lnk" style={{ paddingLeft: 0 }} onClick={proximo} data-testid="guia-pular-passo">Pular este passo</button></div>
    </>
  );
}

export function ExecBloco(p: ExecProps) {
  switch (p.passo.exec) {
    case "antes": return <Antes {...p} />;
    case "aguardar": return <Aguardar {...p} />;
    case "conectado": return <Conectado {...p} />;
    case "produto": return <Produto {...p} />;
    default: return null;
  }
}
