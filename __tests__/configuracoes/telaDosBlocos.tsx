// ============================================================================
// AURA. — A tela dos blocos de pdv_settings, para os testes (PR B, 29/11/2026)
//
// O PdvSettingsCard antigo foi dividido em blocos (Caixa e vendas, Funções da
// loja, Impressão e etiquetas, Frente da loja) que leem um só estado, o da
// casca. Os testes que montavam o cartão inteiro montam este conjunto: o mesmo
// provider da casca e os blocos que cada grupo mostra. Sem a prop `partes`,
// todos os grupos, na ordem de hoje do cartão (caixa, funções, impressão, frente).
// ============================================================================
import React from "react";
import { PdvSettingsProvider } from "@/components/screens/configuracoes/casca/pdv";
import { BlocoCartao, BlocoCupons, BlocoEmTodaVenda, BlocoNoFechamento, BlocoRestaurante, BlocoTurno } from "@/components/screens/configuracoes/casca/caixa";
import { FuncoesDaLoja } from "@/components/screens/configuracoes/casca/funcoes";
import { BlocoCupom, BlocoDesenhoEtiqueta } from "@/components/screens/configuracoes/casca/impressao";
import { FrenteDoPdv } from "@/components/screens/configuracoes/casca/ConteudoDosGrupos";

export type ParteDaTela = "caixa" | "funcoes" | "impressao" | "frente";

export function TelaDosBlocos({ partes }: { partes?: ParteDaTela[] } = {}) {
  const mostra = (p: ParteDaTela) => !partes || partes.indexOf(p) >= 0;
  return (
    <PdvSettingsProvider>
      {mostra("caixa") && (
        <>
          <BlocoEmTodaVenda />
          <BlocoNoFechamento />
          <BlocoRestaurante />
          <BlocoTurno />
          <BlocoCartao />
          <BlocoCupons />
        </>
      )}
      {mostra("funcoes") && <FuncoesDaLoja />}
      {mostra("impressao") && (
        <>
          <BlocoCupom />
          <BlocoDesenhoEtiqueta />
        </>
      )}
      {mostra("frente") && <FrenteDoPdv />}
    </PdvSettingsProvider>
  );
}
