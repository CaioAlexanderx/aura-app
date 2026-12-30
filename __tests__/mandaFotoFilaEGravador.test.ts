// Manda foto (30/12/2026): a fila do envio (uma chamada por foto, repete só as
// que falharam) e o gravador da conferência (nada digitado se perde).
import { FilaDeFotos } from "@/components/manda-foto/filaDeFotos";
import { GravadorDePecas } from "@/components/manda-foto/gravador";

const arq = (nome: string) => ({ name: nome, size: nome.length, lastModified: 1, type: "image/jpeg" }) as any;
const reduzir = async (f: any) => ({ image_base64: f.name, mime: "image/jpeg", miniatura: "mini-" + f.name });
const semEspera = async () => {};

describe("fila de fotos", () => {
  test("uma de cada vez e em ordem; a que falhou espera, e só ela vai de novo com a mesma marca", async () => {
    const idas: any[] = [];
    let juntas = 0, maximo = 0, cai = true;
    const fila = new FilaDeFotos(async (foto) => {
      juntas++; maximo = Math.max(maximo, juntas);
      await Promise.resolve();
      juntas--;
      idas.push(foto);
      if (foto.image_base64 === "b" && cai) throw { isNetworkError: true };
      return { id: "l1", fotos: idas.length };
    }, reduzir, semEspera);
    const respostas: any[] = [];
    fila.aoEnviar = (r) => respostas.push(r);
    await fila.adicionar([arq("a"), arq("b"), arq("c")]);
    expect(maximo).toBe(1);
    expect(idas.map((i) => i.image_base64)).toEqual(["a", "b", "c"]);
    expect(fila.ler()).toMatchObject({ enviando: false, foram: 2, falharam: 1, podeRepetir: true });
    expect(respostas).toHaveLength(2);
    cai = false;
    await fila.tentarDeNovo();
    expect(idas.map((i) => i.image_base64)).toEqual(["a", "b", "c", "b"]);
    expect(idas[3].ref).toBe(idas[1].ref);
    expect(new Set(idas.map((i) => i.ref)).size).toBe(3);
    expect(fila.ler()).toMatchObject({ foram: 3, falharam: 0, motivo: null });
  });

  test("lote cheio para o resto sem insistir; escolher a mesma foto duas vezes não repete", async () => {
    const enviar = jest.fn(async (f: any) => { if (f.image_base64 === "b") throw { status: 409, data: { code: "LOTE_CHEIO" } }; return {}; });
    const fila = new FilaDeFotos(enviar, reduzir, semEspera);
    await fila.adicionar([arq("a"), arq("a"), arq("b"), arq("c")]);
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(fila.ler()).toMatchObject({ foram: 1, falharam: 2, podeRepetir: false });
    fila.esquecerFalhas();
    expect(fila.ler()).toMatchObject({ falharam: 0, motivo: null });
  });

  test("arquivo que não abre não derruba os outros; muitas chamadas espera e tenta a mesma", async () => {
    let vez = 0;
    const enviar = jest.fn(async () => { if (++vez === 1) throw { status: 429 }; return {}; });
    const fila = new FilaDeFotos(enviar, async (f: any) => { if (f.name === "ruim") throw { code: "NAO_ABRE" }; return reduzir(f); }, semEspera);
    await fila.adicionar([arq("ruim"), arq("boa")]);
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(fila.ler()).toMatchObject({ foram: 1, falharam: 1, podeRepetir: false });
  });

  test("escolher mais enquanto envia entra na mesma fila", async () => {
    let solta: () => void = () => {};
    const enviar = jest.fn((f: any) => (f.image_base64 === "a" ? new Promise<void>((r) => { solta = r; }) : Promise.resolve()));
    const fila = new FilaDeFotos(enviar as any, reduzir, semEspera);
    const andamento = fila.adicionar([arq("a")]);
    await new Promise((r) => setTimeout(r, 0));
    fila.adicionar([arq("b")]);
    expect(fila.ler()).toMatchObject({ enviando: true });
    expect(fila.ler().fotos).toHaveLength(2);
    solta();
    await andamento;
    expect(fila.ler()).toMatchObject({ enviando: false, foram: 2 });
  });
});

describe("gravador da conferência", () => {
  const CHAVE = "aura_manda_foto_c1_l1";
  const peca = (x: any = {}) => ({ id: "p1", ordem: 1, nome: "Blusa", tamanhos: [], cor: null, quantidade: null, quantidade_na_lista: null, preco: null, confira: false, foto_url: null, descartada: false, ...x });
  beforeEach(() => { localStorage.clear(); jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  test("junta o que se digita e manda só o que mudou", async () => {
    const enviar = jest.fn(async () => {});
    const g = new GravadorDePecas(CHAVE, enviar);
    g.mudar("p1", { preco: 1 });
    g.mudar("p1", { preco: 18 });
    g.mudar("p1", { quantidade: 2 });
    expect(enviar).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(CHAVE)!)).toEqual({ p1: { preco: 18, quantidade: 2 } });
    await jest.advanceTimersByTimeAsync(700);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith("p1", { preco: 18, quantidade: 2 });
    expect(localStorage.getItem(CHAVE)).toBeNull();
    expect(g.ler()).toBe("gravado");
  });

  test("sair antes do tempo: descarregar grava já", async () => {
    const enviar = jest.fn(async () => {});
    const g = new GravadorDePecas(CHAVE, enviar);
    g.mudar("p1", { preco: 5 });
    await expect(g.descarregar()).resolves.toBe(true);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  test("sem internet: fica no aparelho, volta ao campo depois de recarregar e tenta de novo sozinho", async () => {
    const enviar = jest.fn().mockRejectedValueOnce({ isNetworkError: true, status: 0 }).mockResolvedValue({});
    const g = new GravadorDePecas(CHAVE, enviar);
    g.mudar("p1", { preco: 69.9 });
    await expect(g.descarregar()).resolves.toBe(false);
    expect(g.ler()).toBe("falhou");
    // Outra abertura da página lê o que ficou.
    const outra = new GravadorDePecas(CHAVE, jest.fn(async () => {}));
    expect(outra.aplicar([peca()] as any)[0].preco).toBe(69.9);
    await jest.advanceTimersByTimeAsync(8000);
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(g.ler()).toBe("gravado");
  });

  test("o que se digita durante a gravação vai na próxima, sem perder a ordem", async () => {
    const idas: any[] = [];
    let solta: () => void = () => {};
    const enviar = jest.fn((id: string, m: any) => { idas.push(m); return idas.length === 1 ? new Promise<void>((r) => { solta = r; }) : Promise.resolve(); });
    const g = new GravadorDePecas(CHAVE, enviar);
    g.mudar("p1", { preco: 1 });
    const fim = g.descarregar();
    g.mudar("p1", { preco: 2 });
    solta();
    await expect(fim).resolves.toBe(true);
    expect(idas).toEqual([{ preco: 1 }, { preco: 2 }]);
  });

  test("nome vazio não vai; peça que já foi guardada não trava as outras", async () => {
    const enviar = jest.fn(async (id: string) => { if (id === "p1") throw { status: 409 }; });
    const g = new GravadorDePecas(CHAVE, enviar);
    g.mudar("p1", { nome: "  " });
    await g.descarregar();
    expect(enviar).not.toHaveBeenCalled();
    g.mudar("p1", { preco: 1 });
    g.mudar("p2", { preco: 2 });
    await expect(g.descarregar()).resolves.toBe(true);
    expect(enviar).toHaveBeenCalledTimes(2);
  });
});
