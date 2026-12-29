// ============================================================
// AURA. — components/screens/pdv/CarrosDoClienteBox.tsx
//
// 19/12/2026 (Mecânica e Autopeças, fase 1; contrato mecanica-fase1-
// contrato.md, "Caixa"): o carro pronto no Caixa, no molde do
// OculosDoClienteBox. Aparece só na frente mecanica, com a Ordem de Serviço
// ligada e cliente na venda: GET /service-orders?status=pronta&kind=veiculo.
//
// "Pôr no carrinho" lê a ordem (GET /:osId) e lança caixa.itens como o
// servidor montou (utils/veiculos.linhasDoCarrinho): peça do estoque com o
// product_id (a venda baixa o estoque), mão de obra e feito fora como item
// avulso com unit 'srv' e nota 'nfse' (saem da NFC-e), peça do cliente fora.
// A venda deste Caixa é a única da ordem; na tela final, OsActions entrega
// vinculando a venda.
//
// 29/12/2026 (qa-me-01): "no carrinho" vem do carrinho (`noCarrinho`), não
// desta caixa: trocar de tela, recuperar a venda ou chegar pelo "Cobrar no
// Caixa" não oferece a mesma ordem de novo.
//
// Os avisos de nota (peça sem NCM: a nota fica pendente) aparecem aqui, em âmbar,
// assim que as linhas entram no carrinho: ANTES de cobrar.
//
// Sem RENAVAM e chassi aqui (só na ficha do veículo).
// ============================================================
import { useState } from "react";
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { TEXTOS_DA_ORDEM_NO_CAIXA } from "@/hooks/useOrdemNoCaixa";
import { serviceOrdersApi, type ServiceOrder } from "@/services/serviceOrdersApi";
import {
  avisosDaOrdem, fmtReais, linhasDoCarrinho, TEXTO_PECA_DO_CLIENTE_FORA, type LinhaParaOCarrinho,
} from "@/utils/veiculos";

type Props = {
  companyId: string;
  customerId: string;
  /** Ordens com itens no carrinho agora. */
  noCarrinho?: string[];
  disabled?: boolean;
  onLancarNoCarrinho: (osId: string, itens: LinhaParaOCarrinho[]) => void;
};

/** "Onix 1.0 LT 2019 · XYZ9K88 · pronto para retirar · R$ 985,00" */
export function linhaDoCarro(os: ServiceOrder): string {
  const modelo = os.equipment_model || "Veículo";
  return [modelo, os.equipment_serial, "pronto para retirar", fmtReais(os.estimated_amount)].filter(Boolean).join(" · ");
}

/** A ordem com itens no carrinho: o que falta fazer e os avisos dela. */
function OrdemLancada({ companyId, os }: { companyId: string; os: ServiceOrder }) {
  const { data } = useQuery({
    queryKey: ["service-order", companyId, os.id],
    queryFn: () => serviceOrdersApi.get(companyId, os.id),
    staleTime: 60_000, // acabou de ser lida para entrar no carrinho
  });
  const doCliente = (data?.items || []).some((it) => it.kind === "peca_do_cliente");
  return (
    <>
      <Text style={st.ok} testID={`carro-lancada-${os.os_number}`}>No carrinho. É só finalizar a venda. Se o carro já for sair, toque em "Entregar e imprimir" na tela final.</Text>
      {doCliente && <Text style={st.hint}>{TEXTO_PECA_DO_CLIENTE_FORA}</Text>}
      {avisosDaOrdem(data?.caixa).map((t) => (
        <View key={t} style={st.aviso} testID={`carro-aviso-${os.os_number}`}>
          <Icon name="alert" size={13} color={Colors.amber} />
          <Text style={st.avisoT}>{t}</Text>
        </View>
      ))}
    </>
  );
}

export function CarrosDoClienteBox({ companyId, customerId, noCarrinho, disabled, onLancarNoCarrinho }: Props) {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["carros-no-caixa", companyId, customerId],
    queryFn: () => serviceOrdersApi.list(companyId, { status: "pronta", kind: "veiculo", customer_id: customerId }),
    staleTime: 0, // balcão: o estado é agora
  });
  const orders: ServiceOrder[] = (data?.orders || []).filter((o) => !o.sale_id);
  const [busy, setBusy] = useState<string | null>(null);

  async function lancar(os: ServiceOrder) {
    if (busy) return;
    setBusy(os.id);
    try {
      const r = await serviceOrdersApi.get(companyId, os.id);
      // Cobrada em outro aparelho (ou agora mesmo): a lista daqui está velha.
      if (r.order?.sale_id) { toast.info(TEXTOS_DA_ORDEM_NO_CAIXA.jaCobrada(String(os.os_number ?? ""))); refetch(); return; }
      const linhas = linhasDoCarrinho(r.caixa?.itens);
      if (!linhas.length) { toast.error("A ordem não tem itens com valor para cobrar"); return; }
      qc.setQueryData(["service-order", companyId, os.id], r);
      onLancarNoCarrinho(os.id, linhas);
      toast.success(`Ordem ${os.os_number} no carrinho`);
    } catch (err: any) {
      toast.error(err?.data?.error || "Não deu para abrir a ordem de serviço");
    } finally {
      setBusy(null);
    }
  }

  if (!isLoading && !isError && orders.length === 0) return null;

  return (
    <View style={st.box} testID="carros-do-cliente">
      <View style={st.head}>
        <Icon name="car" size={14} color={Colors.violet3} />
        <Text style={st.title}>Carros deste cliente</Text>
      </View>
      {isLoading ? (
        <ActivityIndicator color={Colors.violet3} size="small" />
      ) : isError ? (
        <Text style={st.hint}>Não deu para ver os carros deste cliente. <Text style={st.link} onPress={() => refetch()}>Tentar de novo</Text></Text>
      ) : null}
      {orders.map((os) => {
        return (
          <View key={os.id} style={st.os} testID={`carro-os-${os.os_number}`}>
            <Text style={st.osT}>{linhaDoCarro(os)}</Text>
            {(noCarrinho || []).includes(os.id) ? (
              <OrdemLancada companyId={companyId} os={os} />
            ) : (
              <View style={st.acoes}>
                <Pressable
                  onPress={() => lancar(os)}
                  style={[st.btn, (busy === os.id || disabled) && st.off]}
                  disabled={!!busy || disabled}
                  testID={`carro-lancar-${os.os_number}`}
                >
                  {busy === os.id ? <ActivityIndicator color="#fff" size="small" /> : <Text style={st.btnT}>Pôr no carrinho</Text>}
                </Pressable>
                <Text style={st.hint}>{TEXTO_PECA_DO_CLIENTE_FORA}</Text>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  box: { width: "100%", backgroundColor: Colors.bg4, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, padding: 12, marginBottom: 10, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontSize: 11, color: Colors.ink3, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5, flex: 1 },
  os: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 8, gap: 4 },
  osT: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  acoes: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 4 },
  btn: { backgroundColor: Colors.violet, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9, minHeight: 36, justifyContent: "center" },
  btnT: { fontSize: 12, color: "#fff", fontWeight: "700" },
  off: { opacity: 0.5 },
  hint: { fontSize: 10.5, color: Colors.ink3, lineHeight: 15, flexShrink: 1 },
  ok: { fontSize: 11.5, color: Colors.green, lineHeight: 16 },
  link: { color: Colors.violet3, fontWeight: "700" },
  aviso: { flexDirection: "row", gap: 6, alignItems: "flex-start", backgroundColor: Colors.amber + "18", borderRadius: 8, borderWidth: 1, borderColor: Colors.amber + "55", padding: 8 },
  avisoT: { fontSize: 11.5, color: Colors.amber, lineHeight: 16, flex: 1, fontWeight: "600" },
});
