// ============================================================
// AURA. — Fechamento de caixa: os .html gravados + a assinatura (18/12/2026)
//
// Os .html ao lado continuam congelados (nunca regravar). A assinatura
// "Documento emitido pela Aura - www.getaura.com.br" (utils/assinaturaAura.ts)
// é a ÚNICA mudança de 18/12 no relatório: esta função aplica exatamente ela
// ao HTML de antes, e os testes comparam byte a byte com o resultado. Se
// qualquer outra coisa mudar no relatório, o teste quebra como antes.
// ============================================================
import { assinaturaRodapeHtml, assinaturaTopoHtml, cssAssinaturaHtml } from "@/utils/assinaturaAura";

function trocarUmaVez(html: string, de: string, para: string): string {
  const i = html.indexOf(de);
  if (i < 0 || html.indexOf(de, i + 1) >= 0) throw new Error("trecho não aparece uma vez só: " + de);
  return html.slice(0, i) + para + html.slice(i + de.length);
}

export function comAssinatura(antes: string): string {
  let h = antes;
  // CSS: o "Aura" roxo do rodapé saiu; entra o CSS da assinatura.
  h = trocarUmaVez(h, ".foot .brand { color: #6d28d9; font-weight: 700; }", ".foot .aura-assin-fim { margin-top: 0; }");
  h = trocarUmaVez(h, "@media print { body { padding: 0; }",
    cssAssinaturaHtml({ margemDaFolha: "10mm 10mm 14mm 10mm" }) + "@media print { body { padding: 0; }");
  // Canto do cabeçalho.
  h = trocarUmaVez(h, '<div class="meta">', '<div class="meta">' + assinaturaTopoHtml("rgba(255,255,255,0.9)"));
  // Rodapé: sai o "Gerado por Aura", a data vai para a esquerda e a assinatura para a direita.
  h = trocarUmaVez(h, '<span>Gerado por <span class="brand">Aura</span> - getaura.com.br</span>', "");
  const fimDoRodape = h.indexOf("</span></div>", h.indexOf('<div class="foot">'));
  if (fimDoRodape < 0) throw new Error("rodapé não encontrado");
  const corte = fimDoRodape + "</span>".length;
  h = h.slice(0, corte) + assinaturaRodapeHtml() + h.slice(corte);
  return h;
}
