// As peças da casca do Negócio (só navegador): item do menu, marca e cartão da
// loja. O visual está em cssDaCasca.ts; as regras do menu, em app/(tabs)/_layout.tsx.
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { C } from "@/components/screens/configuracoes/casca/cfgVisual";

// Do próprio app (public/), nunca do GitHub: o repositório é privado.
const LOGO_DA_AURA = "/aura-icone-192.png";

export const AJUSTES = "M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6";

/** Os dois cantos que não fecham o quadro. */
export function Cantos() {
  return (<><i className="casca-canto a" aria-hidden="true" /><i className="casca-canto b" aria-hidden="true" /></>);
}

export function Traco({ d, px = 17 }: { d: string; px?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={px} height={px} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  );
}

/** Enter e espaço valem como clique. */
export const teclaAbre = (faz: () => void) => (e: any) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); faz(); } };

export function MarcaDaAura({ recolhida, onAbrir, onAlternar }: { recolhida: boolean; onAbrir: () => void; onAlternar: () => void }) {
  return (
    <div className="casca-marca-linha">
      <a className="casca-marca" role="link" tabIndex={0} aria-label="Aura, ir para o Painel" onClick={(e: any) => { e.preventDefault(); onAbrir(); }} onKeyDown={teclaAbre(onAbrir)}>
        <img src={LOGO_DA_AURA} alt="" />
        <span className="casca-marca-nome casca-rotulo">Aura<span style={{ color: C.acc2 }}>.</span></span>
      </a>
      <button type="button" className="casca-botao pequeno" onClick={onAlternar} title={recolhida ? "Abrir o menu" : "Recolher o menu"} aria-label={recolhida ? "Abrir o menu" : "Recolher o menu"}>
        <Traco px={15} d={recolhida ? "M13 17l5-5-5-5 M6 17l5-5-5-5" : "M11 17l-5-5 5-5 M18 17l-5-5 5-5"} />
      </button>
    </div>
  );
}

/** Um item do menu. `plano`: o plano que o libera, quando está acima do da loja. */
export function ItemDoMenu({ nome, icone, atual, emBreve, plano, selo, tour, ordem = 0, onAbrir }: {
  nome: string; icone: string; atual: boolean; emBreve?: boolean; plano?: string | null; selo?: string; tour?: string;
  /** Posição na lista: cada item entra um instante depois do anterior. */
  ordem?: number; onAbrir: () => void;
}) {
  const abre = () => { if (!emBreve) onAbrir(); };
  return (
    <a
      className={"casca-item" + (atual ? " atual" : "") + (emBreve ? " breve" : "")}
      style={{ animationDelay: Math.min(ordem, 14) * 0.04 + "s" }}
      role="link"
      tabIndex={0}
      title={plano ? nome + ": disponível no plano " + plano : nome}
      aria-current={atual ? "page" : undefined}
      aria-disabled={emBreve || undefined}
      onClick={(e: any) => { e.preventDefault(); abre(); }}
      onKeyDown={teclaAbre(abre)}
      {...(tour ? { "data-tour": tour } : {})}
    >
      <Cantos />
      <span className="casca-ic"><Icon name={icone as any} size={17} color="currentColor" /></span>
      <span className="casca-nome casca-rotulo">{nome}</span>
      {selo ? <span className="casca-selo casca-rotulo" data-testid="nav-badge-novo">{selo}</span> : null}
      {emBreve ? <span className="casca-selo casca-rotulo">Em breve</span> : null}
      {plano ? <span className="casca-selo casca-rotulo" title={"Disponível no plano " + plano}>{plano}</span> : null}
    </a>
  );
}

/** A logo que a loja já tem; sem logo (ou se ela não abrir), a inicial no mesmo círculo. */
export function LogoDaLoja({ url, inicial, todas }: { url: string | null | undefined; inicial: string; todas: boolean }) {
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [url]);
  if (url && !falhou && !todas) return <span className="casca-logo"><img src={url} alt="" onError={() => setFalhou(true)} /></span>;
  return <span className="casca-logo letra">{todas ? <Icon name="globe" size={24} color="#fff" /> : <span>{inicial}</span>}</span>;
}

/** O cartão da loja, no centro da barra. Abre a troca de loja. */
export function CartaoDaLoja({ nome, linha, logo, todas, trocando, onAbrir }: {
  nome: string; linha: string; logo: string | null | undefined; todas: boolean; trocando: boolean; onAbrir: () => void;
}) {
  return (
    <button type="button" className="casca-loja" data-testid="casca-loja" onClick={onAbrir} title={nome + " · " + linha} aria-label={"Trocar de loja. Agora: " + nome} aria-busy={trocando || undefined}>
      <Cantos />
      <LogoDaLoja url={logo} inicial={(nome || "?").charAt(0).toUpperCase()} todas={todas} />
      <span className="casca-loja-textos casca-rotulo">
        <span className="casca-loja-nome"><span>{nome}</span><Traco px={13} d="M7 15l5 5 5-5 M7 9l5-5 5 5" /></span>
        <span className="casca-meta">{trocando ? "Trocando…" : linha}</span>
      </span>
    </button>
  );
}
