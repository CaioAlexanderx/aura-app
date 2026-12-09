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

  test('o modulo do cupom nao usa require (e a copia exata do servidor)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'cupom', 'receiptHtml.js'), 'utf8');
    expect(src).not.toMatch(/\brequire\s*\(/);
  });
});
