// ============================================================
// AURA. — Conferir peças: gravar enquanto a pessoa mexe (30/12/2026)
//
// Cada mudança vai sozinha para o servidor, juntando o que se digita em
// seguida. O que ainda não foi fica também guardado no aparelho e volta ao
// campo se a pessoa sair, recarregar ou ficar sem internet.
// ============================================================
import type { MudancaNaPeca, PecaMandaFoto } from "@/services/mandaFotoApi";

const JUNTA_MS = 700;
const TENTA_DE_NOVO_MS = 8000;

type Pendentes = Record<string, MudancaNaPeca>;
export type EstadoDoGravador = "gravado" | "gravando" | "falhou";

const loja = (): Storage | null => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };

export class GravadorDePecas {
  private pendentes: Pendentes;
  private emVoo: Pendentes = {};
  private relogio: ReturnType<typeof setTimeout> | undefined;
  private andamento: Promise<boolean> | null = null;
  private ouvintes = new Set<() => void>();
  private estado: EstadoDoGravador = "gravado";

  constructor(private chave: string, private enviar: (pecaId: string, m: MudancaNaPeca) => Promise<unknown>) {
    this.pendentes = this.lerDoAparelho();
  }

  ouvir = (fn: () => void) => { this.ouvintes.add(fn); return () => { this.ouvintes.delete(fn); }; };
  ler = () => this.estado;
  private muda(e: EstadoDoGravador) { if (e !== this.estado) { this.estado = e; this.ouvintes.forEach((fn) => fn()); } }

  private lerDoAparelho(): Pendentes {
    try { const v = JSON.parse(loja()?.getItem(this.chave) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
  }
  private guardarNoAparelho() {
    const tudo: Pendentes = { ...this.emVoo };
    for (const id of Object.keys(this.pendentes)) tudo[id] = { ...tudo[id], ...this.pendentes[id] };
    try {
      if (Object.keys(tudo).length) loja()?.setItem(this.chave, JSON.stringify(tudo));
      else loja()?.removeItem(this.chave);
    } catch { /* aparelho cheio ou bloqueado: segue só na memória */ }
  }

  /** O que veio do servidor com o que ainda não foi gravado por cima. */
  aplicar(pecas: PecaMandaFoto[]): PecaMandaFoto[] {
    const ids = new Set(pecas.map((p) => p.id));
    for (const id of Object.keys(this.pendentes)) if (!ids.has(id)) delete this.pendentes[id];
    this.guardarNoAparelho();
    if (Object.keys(this.pendentes).length) this.agendar(JUNTA_MS);
    return pecas.map((p) => ({ ...p, ...this.emVoo[p.id], ...this.pendentes[p.id] }));
  }

  mudar(pecaId: string, m: MudancaNaPeca) {
    const nova = { ...this.pendentes[pecaId], ...m };
    // Nome vazio não vai: vale o último até escrever outro.
    if (nova.nome !== undefined && !nova.nome.trim()) delete nova.nome;
    if (Object.keys(nova).length) this.pendentes[pecaId] = nova; else delete this.pendentes[pecaId];
    this.guardarNoAparelho();
    if (Object.keys(this.pendentes).length) { this.muda("gravando"); this.agendar(JUNTA_MS); }
  }

  private agendar(ms: number) {
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => { this.descarregar(); }, ms);
  }

  /** Grava tudo agora. true = não sobrou nada. */
  async descarregar(): Promise<boolean> {
    clearTimeout(this.relogio);
    // Já gravando: espera e confere se entrou mudança nova no meio.
    while (this.andamento) await this.andamento;
    if (!Object.keys(this.pendentes).length) { this.muda("gravado"); return true; }
    this.andamento = this.gravarTudo();
    let ok = false;
    try { ok = await this.andamento; } finally { this.andamento = null; }
    if (ok && Object.keys(this.pendentes).length) return this.descarregar();
    this.muda(ok ? "gravado" : "falhou");
    if (!ok) this.agendar(TENTA_DE_NOVO_MS);
    return ok;
  }

  private async gravarTudo(): Promise<boolean> {
    this.muda("gravando");
    let ok = true;
    for (const id of Object.keys(this.pendentes)) {
      const m = this.pendentes[id];
      if (!m) continue;
      delete this.pendentes[id];
      this.emVoo[id] = m;
      try { await this.enviar(id, m); delete this.emVoo[id]; }
      catch (e: any) {
        delete this.emVoo[id];
        // Peça já guardada, que não existe mais, ou valor que o servidor não
        // aceita: insistir não muda nada.
        if (![400, 404, 409].includes(e?.status)) { ok = false; this.pendentes[id] = { ...m, ...this.pendentes[id] }; }
      }
      this.guardarNoAparelho();
    }
    return ok;
  }
}

const gravadores = new Map<string, GravadorDePecas>();
/** Um por lote, vivo entre as telas: sair não interrompe o que está indo. */
export function gravadorDoLote(companyId: string, loteId: string, enviar: (pecaId: string, m: MudancaNaPeca) => Promise<unknown>): GravadorDePecas {
  const chave = "aura_manda_foto_" + companyId + "_" + loteId;
  let g = gravadores.get(chave);
  if (!g) { g = new GravadorDePecas(chave, enviar); gravadores.set(chave, g); }
  return g;
}
/** Só para os testes. */
export function esquecerGravadores() { gravadores.clear(); }
