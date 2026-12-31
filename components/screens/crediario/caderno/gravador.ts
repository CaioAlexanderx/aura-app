// ============================================================
// AURA. — O que ela corrige no caderno vai para o servidor aos poucos
// (30/12/2026)
//
// Espera um instante depois da última tecla e manda só as linhas que mudaram,
// uma chamada de cada vez. Nada fica guardado no aparelho: é nome e dívida de
// cliente. Se a internet cair, as mudanças esperam aqui e vão na próxima.
// ============================================================
import type { LinhaDoCaderno, MudancaNaLinha } from "@/services/cadernoApi";

const ESPERA_MS = 700;

export class GravadorDoCaderno {
  private pendentes = new Map<string, MudancaNaLinha>();
  private relogio: ReturnType<typeof setTimeout> | null = null;
  private andando: Promise<boolean> | null = null;

  constructor(
    private enviar: (linhas: MudancaNaLinha[]) => Promise<{ linhas: LinhaDoCaderno[] }>,
    /** `esperando`: linhas que já mudaram de novo; a resposta delas é velha. */
    private aoGravar: (linhas: LinhaDoCaderno[], esperando: Set<string>) => void,
    private aoFalhar: (e: unknown) => void,
  ) {}

  mudar(m: MudancaNaLinha, ja = false) {
    this.pendentes.set(m.id, { ...this.pendentes.get(m.id), ...m });
    if (this.relogio) clearTimeout(this.relogio);
    if (ja) { void this.descarregar(); return; }
    this.relogio = setTimeout(() => { void this.descarregar(); }, ESPERA_MS);
  }

  /** Manda o que falta agora. false = não foi. */
  async descarregar(): Promise<boolean> {
    if (this.relogio) { clearTimeout(this.relogio); this.relogio = null; }
    if (this.andando) { await this.andando; return this.descarregar(); }
    if (!this.pendentes.size) return true;
    const vao = this.pendentes;
    this.pendentes = new Map();
    this.andando = (async () => {
      try {
        const r = await this.enviar([...vao.values()]);
        this.aoGravar(r?.linhas || [], new Set(this.pendentes.keys()));
        return true;
      } catch (e) {
        // Volta para a fila sem passar por cima do que ela digitou nesse meio tempo.
        for (const [id, m] of vao) this.pendentes.set(id, { ...m, ...this.pendentes.get(id) });
        this.aoFalhar(e);
        return false;
      }
    })();
    const deu = await this.andando;
    this.andando = null;
    return deu;
  }

  /** O salvar leva tudo o que está na tela: o que esperava aqui não precisa mais ir. */
  async esvaziar() {
    if (this.relogio) { clearTimeout(this.relogio); this.relogio = null; }
    if (this.andando) await this.andando;
    this.pendentes.clear();
  }
}
