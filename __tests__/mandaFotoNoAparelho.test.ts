// Manda foto (30/12/2026): do aparelho só sai JPG, mesmo com HEIC na galeria.
import { FilaDeFotos } from "@/components/manda-foto/filaDeFotos";
import { escolherFotos, reduzirFoto } from "@/components/manda-foto/fotoNoAparelho";
import { TEXTOS_ENVIO } from "@/utils/mandaFoto";

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
const HEIC = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
const arquivo = (bytes: Uint8Array, nome: string, type: string) => new File([bytes as any], nome, { type });

let abre: (f: File) => boolean;
let desenhos: any[];
let saida: string;
beforeEach(() => {
  abre = () => true; desenhos = []; saida = "data:image/jpeg;base64,/9j/reduzida";
  (globalThis as any).createImageBitmap = jest.fn(async (f: File) => { if (!abre(f)) throw new Error("não abre"); return { width: 4000, height: 3000, close: () => {} }; });
  (globalThis as any).Image = class { onload: any; onerror: any; naturalWidth = 0; set src(_: string) { setTimeout(() => this.onerror(), 0); } };
  (URL as any).createObjectURL = () => "blob:x"; (URL as any).revokeObjectURL = () => {};
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({ fillRect: () => {}, drawImage: (...a: any[]) => desenhos.push(a.slice(3)) })) as any);
  jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(((tipo: string) => { expect(tipo).toBe("image/jpeg"); return saida; }) as any);
});
afterEach(() => { jest.restoreAllMocks(); });

test.each([["heic", "image/heic"], ["heic", ""], ["png", "image/png"], ["webp", "image/webp"]])("o navegador abre o .%s (%s): sai JPG com 2000 px no lado maior", async (ext, tipo) => {
  const r = await reduzirFoto(arquivo(HEIC, "IMG_0001." + ext, tipo));
  expect(r).toMatchObject({ mime: "image/jpeg", image_base64: "/9j/reduzida" });
  expect(desenhos[0]).toEqual([2000, 1500]);
});

test("onde o HEIC não abre, só ele falha, com a frase; as outras vão", async () => {
  abre = (f) => !/heic$/i.test(f.name);
  const idas: any[] = [];
  const fila = new FilaDeFotos(async (f) => { idas.push(f); }, reduzirFoto, async () => {});
  await fila.adicionar([arquivo(JPG, "a.jpg", "image/jpeg"), arquivo(HEIC, "b.HEIC", "image/heic"), arquivo(JPG, "c.jpg", "image/jpeg")]);
  expect(idas).toHaveLength(2);
  expect(idas.every((f) => f.mime === "image/jpeg")).toBe(true);
  expect(fila.ler()).toMatchObject({ foram: 2, falharam: 1, podeRepetir: false, motivo: TEXTOS_ENVIO.naoAbre });
  // A que caiu por outro motivo vai de novo; a frase da que não abriu continua na tela.
  const cai = jest.fn().mockRejectedValueOnce(Object.assign(new Error("x"), { status: 502 })).mockResolvedValue({});
  const mista = new FilaDeFotos(cai, reduzirFoto, async () => {});
  await mista.adicionar([arquivo(JPG, "a.jpg", "image/jpeg"), arquivo(HEIC, "b.HEIC", "image/heic")]);
  expect(mista.ler()).toMatchObject({ falharam: 2, podeRepetir: true, motivo: TEXTOS_ENVIO.naoDeu + "\n" + TEXTOS_ENVIO.naoAbre });
  await mista.tentarDeNovo();
  expect(mista.ler()).toMatchObject({ foram: 1, falharam: 1, podeRepetir: false, motivo: TEXTOS_ENVIO.naoAbre });
  expect(TEXTOS_ENVIO.naoAbre).not.toMatch(/heic|formato/i);
});

test("HEIC com nome e tipo de JPG não passa disfarçado; JPG de verdade que não coube na memória vai inteiro", async () => {
  abre = () => false;
  await expect(reduzirFoto(arquivo(HEIC, "a.jpg", "image/jpeg"))).rejects.toMatchObject({ code: "NAO_ABRE" });
  await expect(reduzirFoto(arquivo(HEIC, "a.png", "image/png"))).rejects.toMatchObject({ code: "NAO_ABRE" });
  await expect(reduzirFoto(arquivo(JPG, "a.jpg", "image/jpeg"))).resolves.toMatchObject({ mime: "image/jpeg", miniatura: null });
  // O canvas sem memória devolve "data:,".
  abre = () => true; saida = "data:,";
  await expect(reduzirFoto(arquivo(JPG, "a.jpg", "image/jpeg"))).resolves.toMatchObject({ mime: "image/jpeg" });
  await expect(reduzirFoto(arquivo(HEIC, "a.txt", "text/plain"))).rejects.toMatchObject({ code: "NAO_E_FOTO" });
});

test("iPhone pede só o que ele converte; os outros aceitam qualquer foto, com .heic", async () => {
  const pedido = async (ua: string) => {
    jest.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
    const clique = jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: any) { this.dispatchEvent(new Event("cancel")); });
    await escolherFotos({});
    return (clique.mock.contexts[0] as any).accept;
  };
  expect(await pedido("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("image/jpeg,image/png,image/webp");
  jest.restoreAllMocks();
  expect(await pedido("Mozilla/5.0 (Windows NT 10.0)")).toContain(".heic");
});
