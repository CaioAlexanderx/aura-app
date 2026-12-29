// O topo do Negócio no computador (aprovado em 29/12/2026): Suporte, sino, tema,
// Configurações e a conta. "Sair" fica dentro do menu da conta de propósito, sem
// vermelho. A altura é a de sempre (46 px): o Caixa e o Crediário contam com ela.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Traco } from "./pecas";

const SOL = "M12 17a5 5 0 100-10 5 5 0 000 10z M12 1v2 M12 21v2 M4.22 4.22l1.42 1.42 M18.36 18.36l1.42 1.42 M1 12h2 M21 12h2 M4.22 19.78l1.42-1.42 M18.36 5.64l1.42-1.42";
const LUA = "M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z";
const ENGRENAGEM = "M12 15a3 3 0 100-6 3 3 0 000 6z M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z";
const PESSOA = "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2 M12 11a4 4 0 100-8 4 4 0 000 8z";
const SAIR = "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4 M16 17l5-5-5-5 M21 12H9";

/** "Nome Sobrenome" → "Nome". */
export const primeiroNomeDe = (nome: string | null | undefined): string => String(nome || "").trim().split(/\s+/)[0] || "Conta";

/** O papel de quem está na conta, em palavra que serve para qualquer pessoa. */
export function papelNaConta(papel: unknown): string | null {
  const r = String(papel == null ? "" : papel).trim();
  const k = r.toLowerCase();
  if (!r) return null;
  if (k === "owner") return "Titular";
  if (k === "admin") return "Administração";
  if (k === "member" || k === "colaborador") return "Equipe";
  return r.charAt(0).toUpperCase() + r.slice(1);
}

export function TopoDaCasca({ escuro, nome, linha, emConfiguracoes = false, onTema, onConfiguracoes, onConta, onSair, children }: {
  escuro: boolean; nome: string | null | undefined;
  /** Papel e plano: "Gerente · Plano Negócio". */
  linha: string;
  /** A pessoa está em Configurações: a engrenagem se marca como o item atual da barra. */
  emConfiguracoes?: boolean;
  onTema: () => void; onConfiguracoes: () => void; onConta: () => void; onSair: () => void;
  /** Suporte e sino. */
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement | null>(null);
  const menu = useRef<HTMLDivElement | null>(null);
  const fecha = () => { setAberto(false); botao.current?.focus?.(); };
  const escolhe = (faz: () => void) => () => { setAberto(false); faz(); };

  useEffect(() => {
    if (!aberto) return;
    (menu.current?.querySelector?.("button") as HTMLButtonElement | null)?.focus?.();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); fecha(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const itens = Array.from(menu.current?.querySelectorAll("button") || []) as HTMLButtonElement[];
      if (!itens.length) return;
      e.preventDefault();
      const i = itens.indexOf(document.activeElement as HTMLButtonElement);
      itens[(i + (e.key === "ArrowDown" ? 1 : -1) + itens.length) % itens.length].focus();
    };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [aberto]);

  const inicial = primeiroNomeDe(nome).charAt(0).toUpperCase();
  const rotuloDoTema = escuro ? "Modo claro" : "Modo escuro";
  return (
    <div className={"casca-topo" + (aberto ? " aberto" : "")} data-testid="casca-topo">
      {children}
      <button type="button" className="casca-botao gira" onClick={onTema} title={rotuloDoTema} aria-label={rotuloDoTema}><Traco d={escuro ? SOL : LUA} /></button>
      <button type="button" className="casca-botao gira" onClick={onConfiguracoes} title="Configurações" aria-label="Configurações" aria-current={emConfiguracoes ? "page" : undefined}><Traco d={ENGRENAGEM} /></button>
      <span className="casca-fio" aria-hidden="true" />
      <button type="button" ref={botao} className="casca-conta" data-testid="casca-conta" onClick={() => setAberto(!aberto)} aria-haspopup="menu" aria-expanded={aberto} aria-label={"Sua conta, " + primeiroNomeDe(nome)}>
        <span className="casca-avatar" aria-hidden="true">{inicial}</span>
        <span>{primeiroNomeDe(nome)}</span>
        <Traco px={14} d="M6 9l6 6 6-6" />
      </button>
      {aberto ? (
        <>
          <div className="casca-fecha" data-testid="casca-fecha" onClick={fecha} />
          <div ref={menu} role="menu" aria-label="Sua conta" className="casca-menu" data-testid="casca-menu">
            <div className="casca-menu-quem">
              <span className="casca-avatar grande" aria-hidden="true">{inicial}</span>
              <span><span className="casca-menu-nome">{nome || "Sua conta"}</span><span className="casca-meta">{linha}</span></span>
            </div>
            <button type="button" role="menuitem" className="casca-item" onClick={escolhe(onConta)}><span className="casca-ic"><Traco d={PESSOA} /></span><span className="casca-nome">Minha conta</span></button>
            <button type="button" role="menuitem" className="casca-item" onClick={escolhe(onSair)}><span className="casca-ic"><Traco d={SAIR} /></span><span className="casca-nome">Sair</span></button>
          </div>
        </>
      ) : null}
    </div>
  );
}
