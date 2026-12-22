// ============================================================
// 08/11/2026 — texto honesto do certificado e regime fiscal de verdade
//
//  1. Depois de enviar o A1, a tela não diz mais que a empresa "já pode
//     emitir notas fiscais": sem CSC e inscrição estadual a nota não sai, e
//     desde 20/12/2026 (F1-8) é a própria loja que termina essa parte, na
//     aba "Emitir NFC-e".
//  2. O RegimeFiscal (Matcon) lê o regime do topo da resposta de
//     GET /nfce/config — o backend o tira de companies.tax_regime e o devolve
//     também para empresa sem nfce_config — e continua salvando só
//     { regime } (o backend não mexe em nenhum outro campo fiscal).
// ============================================================
import fs from "fs";
import path from "path";

const raiz = path.resolve(__dirname, "..");
const ler = (p: string) => fs.readFileSync(path.join(raiz, p), "utf8");

describe("certificado enviado: sem promessa", () => {
  const aba = ler("components/screens/nfe/TabCertificado.tsx");

  it("não diz que a empresa já pode emitir", () => {
    expect(aba).not.toMatch(/já pode emitir notas/);
  });

  it("diz que o certificado foi salvo e onde a loja termina o resto", () => {
    expect(aba).toMatch(/texto="Certificado salvo\. O próximo passo está na aba Emitir NFC-e: lá você vê o que falta para o cupom fiscal sair\. A senha não ficou salva\."/);
    expect(aba).not.toMatch(/falta a equipe da Aura terminar/);
  });
});

describe("regime fiscal", () => {
  const cfg = ler("components/screens/nfe/TabConfig.tsx");
  const api = ler("services/nfceApi.ts");

  it("lê o regime do topo da resposta antes de config.regime", () => {
    expect(cfg).toMatch(/const regimeAtual = data\?\.regime \|\| data\?\.config\?\.regime \|\| "simples";/);
    expect(api).toMatch(/export type NfceConfigResponse = \{\n  config: NfceConfig \| null;\n(?:  \/\/.*\n)*  regime\?: "mei" \| "simples" \| "presumido" \| "real";/);
  });

  it("salva só o regime, nada mais da config fiscal", () => {
    expect(cfg).toMatch(/nfceApi\.saveConfig\(companyId, \{ regime \}\)/);
  });
});
