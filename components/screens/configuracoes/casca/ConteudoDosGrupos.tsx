// ============================================================
// Configurações: o conteúdo de cada grupo (PR A, 29/11/2026; PR C fecha o desenho)
//
//   loja      Logo e nome, Endereço e contato, Documento, Frente da loja (loja.tsx) e Marcos (components/marcos)
//   caixa     Em toda venda, No fechamento, Restaurante, Caixa por turno, Cartão e Cupons (caixa.tsx)
//   funcoes   a grade de cartões de Funções da loja
//   impressao Neste computador (só no app para PC, impressorasDoComputador.tsx), Cupom e Desenho da etiqueta
//   aparelhos Computadores com o app para PC (aparelhos.tsx, ap-35; no consolidado, uma seção por loja)
//             e PIN do Caixa (pinDoCaixa.tsx, ap-33; só no app para PC)
//   equipe    MembersSection (a regra de capacidade é calculada na casca)
//   avisos    E-mails (Para onde vão, Relatório, Outros), Aviso da manhã (components/volta) e Avisos no celular
//   conta     Mensalidade em aberto (mensalidade.tsx, só quando há), Plano, Indique e ganhe, Minhas lojas, Conexões com IA (conexoesIa.tsx), Seu acesso e Este aparelho (conta.tsx)
//
// Tudo salva sozinho: interruptor na hora, texto e número ao sair do campo
// (useCampoQueSalva). Um só estado de pdv_settings para todos os blocos
// (casca/pdv.tsx, montado na casca fora do consolidado). No consolidado, o
// início e os grupos da loja abrem "Escolha a loja" (EscolhaDaLoja); Plano e
// conta abre normal.
// ============================================================
import React from "react";
import { View } from "react-native";
import { tourTarget } from "@/utils/tourTarget";
import { alvoDaSecao, rotaDeConfiguracoesNaSecao } from "@/utils/focoNaSecao";
import { MembersSection } from "@/components/MembersSection";
import { LinhaDoAviso } from "@/components/screens/configuracoes/AuraNoCelularCard";
import { SecaoEmails } from "@/components/screens/configuracoes/EmailsSection";
import { useConfigProfile } from "@/components/screens/configuracoes/useConfigProfile";
import { useAuthStore } from "@/stores/auth";
import { Bloco } from "./Bloco";
import { BlocoCartao, BlocoCupons, BlocoEmTodaVenda, BlocoNoFechamento, BlocoRestaurante, BlocoTurno } from "./caixa";
import { FuncoesDaLoja } from "./funcoes";
import { BlocoCupom, BlocoDesenhoEtiqueta } from "./impressao";
import { BlocoNesteComputador } from "./impressorasDoComputador";
import { BlocoContato, BlocoDocumento, BlocoFrente, BlocoLogoENome, CarregandoPerfil } from "./loja";
import { BlocoAcesso, BlocoAparelho, BlocoIndique, BlocoLojas, BlocoPlano, DuasColunas } from "./conta";
import { BlocoConexoesIa } from "./conexoesIa";
import { BlocoAparelhos } from "./aparelhos";
import { BlocoPinDoCaixa } from "./pinDoCaixa";
import { BlocoMensalidadeEmAberto } from "./mensalidade";
import { EscolhaDaLoja } from "./EscolhaDaLoja";
import { BlocoSolido, PeSalvaSozinho } from "./pecas";
import { EtiquetaDeAlcance } from "./cfgUi";
import { useCasca } from "./cascaContext";
import { BlocoMarcos } from "@/components/marcos/ChaveDosMarcos";
import { BlocoDaVolta } from "@/components/volta/BlocoDaVolta";
import { rotaDoGrupo, type ChaveGrupo } from "./grupos";
import { mostraEscolhaDaLoja } from "./contexto";

/** A Frente da loja com o estado único da casca (os testes dos blocos montam por aqui). */
export { BlocoFrente as FrenteDoPdv } from "./loja";

// ── Sua loja ─────────────────────────────────────────────────────────
function ConteudoLoja() {
  const { ctx } = useCasca();
  const perfil = useConfigProfile();
  if (perfil.loading) return <CarregandoPerfil />;
  return (
    <>
      <BlocoLogoENome perfil={perfil} />
      <BlocoContato perfil={perfil} />
      <BlocoDocumento perfil={perfil} />
      <BlocoFrente />
      {ctx.podeTrocarFrente ? <BlocoMarcos /> : null}
    </>
  );
}

// ── Caixa e vendas ───────────────────────────────────────────────────
function ConteudoCaixa() {
  return (
    <>
      <BlocoEmTodaVenda />
      <BlocoNoFechamento />
      <BlocoRestaurante />
      <BlocoTurno />
      <BlocoCartao />
      <BlocoCupons />
    </>
  );
}

// ── Impressão e etiquetas ────────────────────────────────────────────
function ConteudoImpressao() {
  return (
    <>
      {/* ap-24 (12/12/2026): no app para PC as impressoras deste computador vêm primeiro. No navegador, nada. */}
      <BlocoNesteComputador />
      <BlocoCupom />
      <BlocoDesenhoEtiqueta />
    </>
  );
}

// ── Equipe ───────────────────────────────────────────────────────────
function ConteudoEquipe() {
  const { ctx } = useCasca();
  // 13/11/2026 (hotfix, regra do Caio): no Essencial o que o plano não tem some,
  // sem cadeado. Sem capacidade de equipe, o grupo nem aparece no menu.
  if (!ctx.equipe) return null;
  return (
    <Bloco id="equipe" ctx={ctx}>
      <MembersSection />
    </Bloco>
  );
}

// ── Avisos no celular ────────────────────────────────────────────────
/** Só com o app instalado e o navegador com suporte (a regra de hoje, já calculada em ctx.avisoNoCelular). */
function BlocoAvisosNoCelular() {
  const { company } = useAuthStore() as any;
  return (
    <BlocoSolido
      id="celular"
      titulo="Avisos no celular"
      sub="Venda, crediário, orçamento e pedido online chegam como notificação."
      seco
      direita={<EtiquetaDeAlcance>Vale para este aparelho</EtiquetaDeAlcance>}
    >
      <LinhaDoAviso visual="novo" companyId={company?.id} />
    </BlocoSolido>
  );
}

// ── E-mails e avisos ─────────────────────────────────────────────────
function ConteudoAvisos() {
  const { ctx, empresasDoDono } = useCasca();
  return (
    <>
      {/* E-mails: só o dono (tq-89, 24/10/2026). */}
      {!ctx.consolidado && ctx.dono ? <SecaoEmails /> : null}
      {/* No consolidado, "Escolha a loja" com as lojas de que a pessoa é dona, e volta direto na seção E-mails. */}
      {ctx.consolidado && empresasDoDono.length > 0 ? (
        <View testID="emails-consolidado" {...tourTarget(alvoDaSecao("emails"))}>
          <EscolhaDaLoja destino={rotaDeConfiguracoesNaSecao("emails")} lojas={empresasDoDono} />
        </View>
      ) : null}
      {!ctx.consolidado && ctx.avisoDaManha ? <BlocoDaVolta /> : null}
      {ctx.avisoNoCelular ? <BlocoAvisosNoCelular /> : null}
    </>
  );
}

// ── Plano e conta ────────────────────────────────────────────────────
function ConteudoConta() {
  const { ctx } = useCasca();
  return (
    <>
      {/* 08/12/2026: mensalidade em aberto, da loja: só o dono e fora do consolidado (como o atalho do Assento). */}
      {!ctx.consolidado && ctx.dono ? <BlocoMensalidadeEmAberto /> : null}
      <DuasColunas>
        <BlocoPlano />
        <BlocoIndique />
      </DuasColunas>
      <BlocoLojas />
      <BlocoConexoesIa />
      <DuasColunas>
        <BlocoAcesso />
        <BlocoAparelho />
      </DuasColunas>
    </>
  );
}

const COM_CAMPOS: ChaveGrupo[] = ["loja", "caixa", "funcoes", "impressao", "avisos"];

export function ConteudoDoGrupo({ chave }: { chave: ChaveGrupo }) {
  const { ctx, empresasDoDono } = useCasca();
  // Visão consolidada: o grupo da loja pede para escolher a loja e volta nele depois de trocar.
  if (mostraEscolhaDaLoja(chave, ctx.consolidado, empresasDoDono.length) && chave !== "avisos") {
    return <EscolhaDaLoja destino={rotaDoGrupo(chave)} />;
  }
  let corpo: React.ReactNode = null;
  switch (chave) {
    case "loja": corpo = <ConteudoLoja />; break;
    case "caixa": corpo = <ConteudoCaixa />; break;
    case "funcoes": corpo = <FuncoesDaLoja />; break;
    case "impressao": corpo = <ConteudoImpressao />; break;
    // ap-33: o PIN do Caixa só aparece no app para PC (o bloco decide).
    case "aparelhos": corpo = <><BlocoAparelhos /><BlocoPinDoCaixa /></>; break;
    case "equipe": corpo = <ConteudoEquipe />; break;
    case "avisos": corpo = <ConteudoAvisos />; break;
    case "conta": corpo = <ConteudoConta />; break;
    default: corpo = null;
  }
  return (
    <>
      {corpo}
      {!ctx.consolidado && COM_CAMPOS.indexOf(chave) >= 0 ? <PeSalvaSozinho /> : null}
    </>
  );
}
