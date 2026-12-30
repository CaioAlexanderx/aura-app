// A data do comércio, só quando está perto. "Criar promoção" abre o assistente
// De/Por aqui mesmo; a Aura não sugere preço. Quem não tem a ferramenta (ou
// está em "Estoque só consulta") vê só a data.
import { useState } from "react";
import { Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { companiesApi } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { CHAVE_PROMOCOES } from "@/hooks/usePromocoesDePor";
import { WebPortal } from "@/components/WebPortal";
import { CriarPromocaoModal } from "@/components/screens/blackfriday/dePor/CriarPromocaoModal";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { chaveDaData, proximaData, textoDaData, tituloDaData } from "./regras/dataDoComercio";
import { adiar, foiAdiado } from "./regras/lembranca";
import { segundoNivel } from "./tons";

export function DataDoComercio({ podePromocao, celular }: { podePromocao: boolean; celular: boolean }) {
  const { company, consolidatedView } = useAuthStore();
  const qc = useQueryClient();
  const [adiada, setAdiada] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const cid = consolidatedView ? undefined : company?.id;
  const { data } = useQuery({
    queryKey: ["commercial-dates", cid],
    queryFn: () => companiesApi.commercialDates(cid as string, 400),
    enabled: !!cid,
    staleTime: 60 * 60_000,
    refetchOnWindowFocus: false,
  });
  // A chave leva o dia da data: no ano que vem ela volta.
  const d = cid ? proximaData(data?.dates || [], (chave) => chave === adiada || foiAdiado(chave + "." + cid, Date.now(), 60)) : null;
  if (!d || !cid) return null;

  function agoraNao() {
    adiar(chaveDaData(d!) + "." + cid);
    setAdiada(chaveDaData(d!));
  }

  return (
    <View testID="painel-data" style={[segundoNivel(20), { flexDirection: "row", alignItems: "center", gap: celular ? 10 : 14, flexWrap: "wrap", paddingVertical: 16, paddingHorizontal: celular ? 16 : 20 }]}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 2 }}>
        <Text style={tx(15, C.ink, "700")}>{tituloDaData(d)}</Text>
        <Text style={tx(13, C.ink2, "400", { lineHeight: 19 })}>{textoDaData(d, podePromocao)}</Text>
      </View>
      {podePromocao ? <Pilula peq={!celular} onPress={() => setCriando(true)} testID="data-criar-promocao">Criar promoção</Pilula> : null}
      <Pilula peq={!celular} onPress={agoraNao} testID="data-agora-nao">Agora não</Pilula>
      <WebPortal active={criando}>
        {criando ? (
          <CriarPromocaoModal companyId={cid} onFechar={() => setCriando(false)} onAplicada={() => {
            qc.invalidateQueries({ queryKey: [CHAVE_PROMOCOES, cid] });
            qc.invalidateQueries({ queryKey: ["products", cid] });
          }} />
        ) : null}
      </WebPortal>
    </View>
  );
}
