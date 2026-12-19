// ============================================================
// Configurações › Funções da loja › Decants (Perfumaria, fase 3, 18/12/2026)
//
// Só na frente Perfumaria e com o módulo `decants` (plano Negócio e a
// permissão do Estoque). Quem liga é a dona: ligar sem o aceite vigente
// abre o texto da regra no próprio cartão; o aceite grava a versão e, em
// seguida, liga. Antes de 01/01/2027 o servidor não liga (o cartão avisa).
// Desligar não apaga nada: frascos, decants e o registro ficam guardados.
// ============================================================
import React, { useState } from "react";
import { Text } from "react-native";
import { useEstadoDecants, useGravarDecants } from "@/hooks/useDecants";
import { fraseDoMotivo } from "@/utils/decants";
import { mensagemDoErro } from "@/utils/kits";
import { CartaoDaFuncao, LinkSeta, TextoMiudo } from "@/components/screens/configuracoes/casca/pecas";
import { ICONES_DAS_FUNCOES as I } from "@/components/screens/configuracoes/casca/iconesDasFuncoes";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { AceiteDosDecants } from "./AceiteDosDecants";

export function CartaoDosDecants({ companyId, segmento, modulos }: { companyId: string | null; segmento: string | null | undefined; modulos: ReadonlySet<string> }) {
  const visivel = !!companyId && segmento === "perfumaria" && modulos.has("decants");
  const estado = useEstadoDecants(companyId, visivel);
  const g = useGravarDecants(companyId);
  const [pedindoAceite, setPedindoAceite] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  if (!visivel || !estado.data) return null;
  const e = estado.data;
  const podeMexer = !!e.sou_dono && (e.liberado || e.ligado);

  async function trocar(v: boolean) {
    setErro(null);
    if (v && !e.aceite_vigente) { setPedindoAceite(true); return; }
    try { await g.ligar.mutateAsync(v); } catch (x) { setErro(mensagemDoErro(x, "Não deu para trocar agora.")); }
  }

  async function aceitarELigar(versao: string) {
    setErro(null);
    try {
      await g.aceitar.mutateAsync(versao);
      await g.ligar.mutateAsync(true);
      setPedindoAceite(false);
    } catch (x) {
      setErro(mensagemDoErro(x, "Não deu para gravar o aceite agora."));
    }
  }

  return (
    <CartaoDaFuncao
      idDoInterruptor="toggle-decants"
      icone={I.decants}
      titulo="Decants"
      texto="Fracionar perfume em frascos menores, feitos na hora da venda, com lote, validade e o registro de cada um."
      ligado={e.ligado}
      onValueChange={podeMexer ? (v) => { void trocar(v); } : undefined}
      rodape={!e.liberado ? (
        <TextoMiudo testID="decants-cartao-data">{fraseDoMotivo({ motivo: "DECANTS_ANTES_DE_2027", liberado_em: e.liberado_em })}</TextoMiudo>
      ) : e.ligado ? (
        <LinkSeta href="/decants" testID="link-ver-decants">Ver os decants</LinkSeta>
      ) : (
        <TextoMiudo>{e.rodape ? e.rodape.texto : ""}{!e.sou_dono ? " Só a dona da loja liga." : ""}</TextoMiudo>
      )}
    >
      {pedindoAceite && !e.aceite_vigente ? (
        <AceiteDosDecants estado={e} gravando={g.aceitar.isPending || g.ligar.isPending} erro={erro} aoAceitar={(v) => { void aceitarELigar(v); }} />
      ) : null}
      {erro && !pedindoAceite ? <Text testID="decants-cartao-erro" style={tx(13, C.erro, "600")}>{erro}</Text> : null}
      {e.ligado && e.motivo && e.motivo !== "DECANTS_DESLIGADO" ? <Text style={tx(13, C.ink3, "400")}>{fraseDoMotivo(e)}</Text> : null}
    </CartaoDaFuncao>
  );
}
