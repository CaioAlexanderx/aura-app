// ============================================================
// AURA. — Repor estoque: o que avisa e quem recebe (28/12/2026)
//
// Os dois interruptores são os mesmos de Configurações › Avisos (o servidor
// guarda num lugar só). "Ligar avisos" é a inscrição de notificação deste
// aparelho, a mesma dos avisos de venda.
// ============================================================
import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { reporApi, type AvisosDoEstoque, type LojaDoItem, type MudancaDosAvisos } from "@/services/reporApi";
import { REPOR_KEY } from "@/hooks/useRepor";
import type { EstadoDoAviso } from "@/services/webPush";
import { C, t } from "../chegou/modelos/visualModelos";
import { Recado } from "../chegou/modelos/pecas";
import { TR } from "./textosRepor";
import { Apoio, BotaoCheio, BotaoLinha, Chave, Chip } from "./pecasRepor";

const TIPOS = [
  { k: "minimo", nome: TR.tipoMinimo, texto: TR.tipoMinimoTexto },
  { k: "zerado", nome: TR.tipoZerado, texto: TR.tipoZeradoTexto },
] as const;
const QUEM = [
  { k: "dono", nome: TR.quemDono }, { k: "estoque", nome: TR.quemEstoque }, { k: "vendedores", nome: TR.quemVendedores },
] as const;
const cartao: any = { padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.cel, backgroundColor: C.card };

export function AvisosDoRepor({ lojas, aparelho }: {
  lojas: LojaDoItem[];
  aparelho: { estado: EstadoDoAviso | "carregando"; ligando: boolean; ligar: () => Promise<EstadoDoAviso | null> };
}) {
  const qc = useQueryClient();
  const [lojaId, setLojaId] = useState(lojas[0] ? lojas[0].company_id : "");
  const [erro, setErro] = useState<string | null>(null);
  const chave = [REPOR_KEY, "avisos", lojaId];
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: chave, queryFn: () => reporApi.avisos(lojaId), enabled: !!lojaId, staleTime: 30000, retry: 0 });

  async function mudar(body: MudancaDosAvisos) {
    if (!data) return;
    const antes = data;
    setErro(null);
    qc.setQueryData<AvisosDoEstoque>(chave, { ...data, tipos: { ...data.tipos, ...body.tipos }, quem: { ...data.quem, ...body.quem } });
    try {
      qc.setQueryData(chave, await reporApi.mudarAvisos(lojaId, body));
    } catch (e: any) {
      qc.setQueryData(chave, antes);
      setErro((e && e.status < 500 && e.data && e.data.error) || TR.avisosNaoSalvou);
    }
  }
  async function ligar() {
    setErro(null);
    const novo = await aparelho.ligar();
    if (novo === "bloqueado") setErro(TR.avisosBloqueados);
    else if (novo === null) setErro(TR.avisosNaoLigou);
  }

  return (
    <>
      {aparelho.estado === "inativo" ? (
        <View testID="repor-ligar-avisos" style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", padding: 14, borderRadius: 14, backgroundColor: C.violetD, borderWidth: 1, borderColor: C.line }}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 2 } as any}>
            <Text style={t(14, C.ink, "700")}>{TR.conviteTitulo}</Text>
            <Text style={t(12.5, C.ink2, "400", { lineHeight: 17 })}>{TR.conviteTexto}</Text>
          </View>
          <BotaoCheio texto={aparelho.ligando ? TR.ligando : TR.ligarAvisos} ao={ligar} ocupado={aparelho.ligando} testID="repor-ligar" />
        </View>
      ) : null}
      {erro ? <Recado texto={erro} testID="repor-avisos-erro" /> : null}
      {lojas.length > 1 ? (
        <View style={{ gap: 8 }}>
          <Text style={t(12.5, C.ink3, "600")}>{TR.avisosDaLoja}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {lojas.map((l) => <Chip key={l.company_id} texto={l.nome} ligado={l.company_id === lojaId} ao={() => setLojaId(l.company_id)} testID={"repor-avisos-loja-" + l.company_id} />)}
          </View>
        </View>
      ) : null}
      {isLoading ? <ActivityIndicator color={C.violet} /> : null}
      {isError && !data ? (
        <View style={{ gap: 10 }}><Recado texto={TR.avisosNaoAbriu} /><BotaoLinha texto={TR.tentarDeNovo} ao={() => refetch()} /></View>
      ) : null}
      {data ? (
        <>
          {TIPOS.map((x) => (
            <View key={x.k} style={[cartao, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={t(14.5, C.ink, "700")}>{x.nome}</Text>
                <Text style={t(12.5, C.ink2, "400", { lineHeight: 18 })}>{x.texto}</Text>
              </View>
              <Chave rotulo={x.nome} ligada={data.tipos[x.k]} travada={!data.pode_editar} ao={() => mudar({ tipos: { [x.k]: !data.tipos[x.k] } })} testID={"repor-aviso-" + x.k} />
            </View>
          ))}
          <View style={[cartao, { gap: 8 }]}>
            <Text style={t(14.5, C.ink, "700")}>{TR.quemRecebe}</Text>
            <View {...({ role: "group" } as any)} accessibilityLabel={TR.quemRecebe} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {QUEM.map((x) => (
                <Chip key={x.k} texto={x.nome} ligado={data.quem[x.k]} ao={() => { if (data.pode_editar) mudar({ quem: { [x.k]: !data.quem[x.k] } }); }} testID={"repor-quem-" + x.k} />
              ))}
            </View>
          </View>
        </>
      ) : null}
      <Apoio>{TR.juntos}</Apoio>
      <Text style={t(12, C.ink3, "400", { lineHeight: 17, textAlign: "center" })}>{TR.iphone}</Text>
    </>
  );
}
