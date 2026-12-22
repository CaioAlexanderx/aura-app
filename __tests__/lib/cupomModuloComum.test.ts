// ap-24b (05/12/2026): o cupom montado no aparelho tem de sair identico ao do
// servidor. Os .html de lib/cupom/fixtures foram gerados pelo servidor
// (Aura-backend/__tests__/cupom.moduloComum.test.js); aqui a copia do app
// roda os mesmos casos.
import fs from 'fs';
import path from 'path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { cupom } = require('../../lib/cupom');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const casos = require('../../lib/cupom/fixtures/casos.json');

const DIR = path.join(__dirname, '..', '..', 'lib', 'cupom', 'fixtures');

describe('cupom no aparelho = cupom do servidor, byte a byte', () => {
  for (const [nome, dados] of Object.entries(casos as Record<string, any>)) {
    test(nome, () => {
      const html = cupom.receiptHTML(JSON.parse(JSON.stringify(dados)));
      expect(html).toBe(fs.readFileSync(path.join(DIR, `${nome}.html`), 'utf8'));
    });
  }

  // 22/12/2026: a compra paga com vale-presente mostra o saldo no rodape, com o
  // QR; sem vale, o cupom e o mesmo byte a byte (os casos acima).
  test('saldo do vale-presente no rodape', () => {
    const dados = Object.values(casos as Record<string, any>)[0];
    const montar = (valesUsados: any) => cupom.receiptHTML({ ...JSON.parse(JSON.stringify(dados)), valesUsados });
    const vale = { codigo: 'VP-7K4M-92QX', qr: 'AURA-VALE:7K4M92QX', usado: 91.9, saldo: 8.1, valido_ate_br: '22/12/2027' };
    const com = montar([vale]);
    expect(com).toContain('Vale-presente VP-7K4M-92QX');
    expect(com).toMatch(/Saldo: R\$\s?8,10/);
    expect(com).toContain('22/12/2027');
    expect((com.match(/<svg/g) || []).length).toBe((montar(null).match(/<svg/g) || []).length + 1);
    // Gastou tudo: o saldo zero aparece, sem QR nem "guarde".
    const zerado = montar([{ ...vale, saldo: 0 }]);
    expect(zerado).not.toContain('Guarde para usar o saldo');
    expect(zerado).toMatch(/Saldo: R\$\s?0,00/);
    expect(montar([])).toBe(montar(null));
  });

  test('o modulo do cupom nao usa require (e a copia exata do servidor)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'cupom', 'receiptHtml.js'), 'utf8');
    expect(src).not.toMatch(/\brequire\s*\(/);
  });
});
