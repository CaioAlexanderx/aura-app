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

// 22/12/2026: os acentos que faltavam e o vale-presente na nota explicativa.
// Só estes textos; os .html seguem congelados.
const TEXTOS_DE_22_12: [string, string][] = [
  ["Vendas do periodo", "Vendas do período"],
  ["mesmo numero da tela", "mesmo número da tela"],
  ["isso não e falta", "isso não é falta"],
  ["nesta sessao", "nesta sessão"],
  ["Ticket medio", "Ticket médio"],
  ["Conferencia de caixa", "Conferência de caixa"],
  ["Dinheiro (liquido na sessao)", "Dinheiro (líquido na sessão)"],
  ["Reforcos de troco", "Reforços de troco"],
  [">Diferenca<", ">Diferença<"],
  [">Observacao<", ">Observação<"],
  [", ja descontados", ", já descontados"],
  ["Trocas, crediário e venda com data anterior", "Trocas, crediário, vale-presente e venda com data anterior"],
];

function trocarUmaVez(html: string, de: string, para: string): string {
  const i = html.indexOf(de);
  if (i < 0 || html.indexOf(de, i + 1) >= 0) throw new Error("trecho não aparece uma vez só: " + de);
  return html.slice(0, i) + para + html.slice(i + de.length);
}

export function comAssinatura(antes: string): string {
  let h = TEXTOS_DE_22_12.reduce((html, [de, para]) => html.split(de).join(para), antes);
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
