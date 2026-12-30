// ============================================================
// AURA. — Manda foto: a fila do envio (30/12/2026)
//
// Mora fora da tela: quem sai no meio e volta encontra o envio andando. Uma
// chamada por foto, em ordem; a que falhou espera o "Tentar de novo" e as que
// foram não vão outra vez. A fila é da loja (ou do código) em que a pessoa
// escolheu as fotos: trocar de loja no meio não muda o destino.
// ============================================================
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { falhaDoEnvio } from "@/utils/mandaFoto";
import { reduzirFoto, type FotoReduzida } from "./fotoNoAparelho";

export type EstadoDaFoto = "espera" | "enviando" | "foi" | "falhou";
export type FotoDaFila = { id: string; estado: EstadoDaFoto; miniatura: string | null; repete: boolean };
export type RetratoDaFila = {
  fotos: FotoDaFila[];
  enviando: boolean;
  foram: number;
  falharam: number;
  podeRepetir: boolean;
  /** Por que a última falhou. */
  motivo: string | null;
};

type Item = FotoDaFila & { arquivo: File | null; marca: string; ref: string };
type Enviar = (foto: { image_base64: string; mime: string; ref: string }) => Promise<unknown>;

const novaRef = () => (globalThis as any).crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);

/** Limite de chamadas do servidor: espera e tenta a mesma foto. */
const ESPERAS_DO_429_MS = [4000, 10000, 20000];

export class FilaDeFotos {
  private itens: Item[] = [];
  private ouvintes = new Set<() => void>();
  private rodando = false;
  private motivo: string | null = null;
  private proximo = 1;
  private retrato: RetratoDaFila = montar([], false, null);
  aoEnviar: ((resposta: unknown) => void) | null = null;

  constructor(private enviar: Enviar, private reduzir: (f: File) => Promise<FotoReduzida> = reduzirFoto,
    private dorme: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {}

  ouvir = (fn: () => void) => { this.ouvintes.add(fn); return () => { this.ouvintes.delete(fn); }; };
  ler = () => this.retrato;

  private avisar() {
    this.retrato = montar(this.itens, this.rodando, this.motivo);
    this.ouvintes.forEach((fn) => fn());
  }

  adicionar(arquivos: File[]) {
    // Envio novo: o que já terminou sai da lista (o total fica no lote).
    if (!this.rodando && !this.itens.some((i) => i.estado === "falhou")) this.itens = [];
    for (const f of arquivos) {
      const marca = [f.name, f.size, f.lastModified].join("|");
      const igual = this.itens.find((i) => i.marca === marca);
      if (igual) { if (igual.estado === "falhou") { igual.estado = "espera"; igual.repete = false; igual.arquivo = f; } continue; }
      this.itens.push({ id: "f" + this.proximo++, estado: "espera", miniatura: null, repete: false, arquivo: f, marca, ref: novaRef() });
    }
    this.motivo = null;
    this.avisar();
    return this.andar();
  }

  tentarDeNovo() {
    for (const i of this.itens) if (i.estado === "falhou" && i.repete) i.estado = "espera";
    this.motivo = null;
    this.avisar();
    return this.andar();
  }

  /** Tira da lista as que não foram (arquivo que não é foto, por exemplo). */
  esquecerFalhas() {
    this.itens = this.itens.filter((i) => i.estado !== "falhou");
    this.motivo = null;
    this.avisar();
  }

  private async andar() {
    if (this.rodando) return;
    this.rodando = true;
    try {
      for (;;) {
        const item = this.itens.find((i) => i.estado === "espera");
        if (!item) break;
        item.estado = "enviando";
        this.avisar();
        try {
          const foto = await this.reduzir(item.arquivo!);
          item.miniatura = foto.miniatura;
          this.avisar();
          const resposta = await this.mandar({ image_base64: foto.image_base64, mime: foto.mime, ref: item.ref });
          item.estado = "foi";
          item.arquivo = null; // solta a memória
          this.aoEnviar?.(resposta);
        } catch (e) {
          const f = falhaDoEnvio(e);
          item.estado = "falhou";
          item.repete = f.repete;
          this.motivo = f.texto;
          if (f.paraTudo) for (const i of this.itens) if (i.estado === "espera") { i.estado = "falhou"; i.repete = f.repete; }
        }
        this.avisar();
      }
    } finally {
      this.rodando = false;
      this.avisar();
    }
  }

  private async mandar(foto: { image_base64: string; mime: string; ref: string }): Promise<unknown> {
    for (let vez = 0; ; vez++) {
      try { return await this.enviar(foto); }
      catch (e: any) {
        if (e?.status !== 429 || vez >= ESPERAS_DO_429_MS.length) throw e;
        await this.dorme(ESPERAS_DO_429_MS[vez]);
      }
    }
  }
}

function montar(itens: Item[], enviando: boolean, motivo: string | null): RetratoDaFila {
  const falhas = itens.filter((i) => i.estado === "falhou");
  return {
    fotos: itens.map(({ id, estado, miniatura, repete }) => ({ id, estado, miniatura, repete })),
    enviando,
    foram: itens.filter((i) => i.estado === "foi").length,
    falharam: falhas.length,
    podeRepetir: falhas.some((i) => i.repete),
    motivo: falhas.length ? motivo : null,
  };
}

const filas = new Map<string, FilaDeFotos>();

/** A fila daquele destino ("loja:<id>" ou "link:<token>"), viva entre as telas. */
export function useFilaDeFotos(destino: string, enviar: Enviar, aoEnviar?: (resposta: unknown) => void): { fila: FilaDeFotos; retrato: RetratoDaFila } {
  let fila = filas.get(destino);
  if (!fila) { fila = new FilaDeFotos(enviar); filas.set(destino, fila); }
  const f = fila;
  useEffect(() => { f.aoEnviar = aoEnviar || null; });
  const retrato = useSyncExternalStore(f.ouvir, f.ler, f.ler);
  const segura = useCallback((e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; }, []);
  // Fechar a aba no meio: o navegador pergunta antes, com o texto dele.
  useEffect(() => {
    if (!retrato.enviando || typeof window === "undefined") return;
    window.addEventListener("beforeunload", segura);
    return () => window.removeEventListener("beforeunload", segura);
  }, [retrato.enviando, segura]);
  return { fila: f, retrato };
}

/** Só para os testes. */
export function esquecerFilas() { filas.clear(); }
