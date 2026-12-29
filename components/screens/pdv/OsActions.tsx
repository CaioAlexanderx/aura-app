// ============================================================
// AURA. — components/screens/pdv/OsActions.tsx
//
// Bloco de Ordem de Serviço na tela de sucesso da venda (SaleComplete),
// ao lado de "imprimir cupom" e "emitir NFC-e" — como pedido em 31/08.
//
// Como a OS nasce ANTES da venda, este bloco não cria OS nenhuma: ele
// procura as OS **prontas** do cliente da venda e oferece fechar o ciclo
// — entregar vinculando esta venda (sale_id) e imprimir o A4. É o momento
// real do balcão: o cliente veio buscar o aparelho e pagou agora.
//
// Silencioso por desenho: sem toggle, sem cliente na venda ou sem OS
// pronta, não renderiza nada — a tela de sucesso não ganha ruído pra
// quem não usa o módulo.
// ============================================================
import { useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, Platform, ActivityIndicator } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { serviceOrdersApi, printOs, type ServiceOrder } from "@/services/serviceOrdersApi";

const fmt = (n: number | string) => `R$ ${Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

type Props = {
  companyId: string;
  saleId: string;
  customerId?: string;
};

export function OsActions({ companyId, saleId, customerId }: Props) {
  const { settings } = usePdvSettings();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [delivered, setDelivered] = useState<Record<string, ServiceOrder>>({});
  const levouOrdem = useRef<string | null>(null);

  const reparoOn = settings.os_enabled === true;
  const oticaOn = settings.otica_enabled === true;
  const enabled = (reparoOn || oticaOn) && !!customerId;

  const { data, isLoading } = useQuery({
    queryKey: ["service-orders", companyId, "pronta", customerId, "caixa"],
    queryFn: () => serviceOrdersApi.list(companyId, { status: "pronta", customer_id: customerId }),
    enabled,
    staleTime: 0, // tela de sucesso: o estado do balcão é agora, não cache
  });

  if (!enabled) return null;
  // Reparo: como sempre. Ótica (p-208, 23/11/2026): SÓ a OS aberta SEM sinal
  // e sem venda — a venda deste Caixa é a primeira e única dela. A OS de
  // óculos COM sinal nunca entra aqui: o saldo dela já é parcela do crediário
  // da venda do sinal, e vincular esta venda cobraria o cliente duas vezes
  // (o backend também recusa, 409 OS_JA_TEM_VENDA). Ela é recebida na faixa
  // "Óculos deste cliente", sem venda nova.
  // 29/12/2026: a ordem cobrada pelo Caixa já nasce ligada a esta venda.
  const jaLigada = (o: any) => !!o.sale_id && String(o.sale_id) === String(saleId);
  const candidatas: ServiceOrder[] = (data?.orders || []).filter((o: any) => {
    const kind = o.kind || "reparo";
    if (kind === "reparo") return reparoOn;
    // 19/12/2026 (Mecânica, fase 1): o carro "Disponível para retirada"
    // (status pronta) cobrado agora entrega vinculando esta venda. O
    // servidor confere a etapa e o cliente da venda (409 VEICULO_NAO_PRONTO
    // e VENDA_DE_OUTRO_CLIENTE).
    // 21/12/2026 (qa-me-01): a venda que levou a ordem no carrinho já nasce
    // ligada a ela (service_order_ids). A ordem DESTA venda continua aqui
    // para entregar e imprimir; a de outra venda, não.
    const semOutraVenda = !o.sale_id || String(o.sale_id) === String(saleId);
    // 29/12/2026: a do carro só aparece se foi cobrada nesta venda. Entregar
    // outra daqui marcaria como paga uma ordem que ninguém cobrou.
    if (kind === "veiculo") return reparoOn && jaLigada(o);
    return oticaOn && kind === "otica" && !o.deposit_sale_id && semOutraVenda;
  });
  // Pelo mesmo motivo, a venda que já levou uma ordem mostra só as dela
  // (também depois de entregue, quando ela sai desta lista).
  if (candidatas.some(jaLigada)) levouOrdem.current = saleId;
  const prontas = levouOrdem.current === saleId ? candidatas.filter(jaLigada) : candidatas;
  // A entregue sai da lista de prontas: fica aqui, para reimprimir.
  const orders = Object.values(delivered).filter((d) => !prontas.some((o) => o.id === d.id)).concat(prontas);
  if (!isLoading && orders.length === 0) return null;

  const porEntregar = orders.filter((o) => !delivered[o.id]);
  const todasLigadas = porEntregar.length > 0 && porEntregar.every(jaLigada);

  async function handleDeliver(os: ServiceOrder) {
    if (busyId) return;
    setBusyId(os.id);
    try {
      await serviceOrdersApi.setStatus(companyId, os.id, "entregue", { sale_id: saleId });
      setDelivered((prev) => ({ ...prev, [os.id]: os }));
      qc.invalidateQueries({ queryKey: ["service-orders"] });
      toast.success(jaLigada(os) ? `Ordem ${os.os_number} entregue.` : `OS #${os.os_number} entregue e vinculada à venda`);
      if (Platform.OS === "web") printOs(companyId, os.id);
    } catch (err: any) {
      toast.error(err?.data?.error || "Erro ao entregar a OS");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View style={st.box} testID="os-actions">
      <View style={st.head}>
        <Icon name="tool" size={13} color={Colors.violet3} />
        <Text style={st.title}>Ordem de Serviço</Text>
      </View>

      {isLoading ? (
        <ActivityIndicator color={Colors.violet3} size="small" />
      ) : (
        orders.map((os) => {
          const done = delivered[os.id];
          return (
            <View key={os.id} style={st.row}>
              <View style={{ flex: 1 }}>
                <Text style={st.osLabel}>#{os.os_number} · {fmt(os.estimated_amount)}</Text>
                <Text style={st.osMeta} numberOfLines={1}>
                  {(os as any).kind === "veiculo"
                    ? [os.equipment_model, os.equipment_serial].filter(Boolean).join(" · ") || os.reported_issue
                    : [os.equipment_type, os.equipment_brand, os.equipment_model].filter(Boolean).join(" ") || os.reported_issue}
                </Text>
              </View>
              {done ? (
                <Pressable onPress={() => printOs(companyId, os.id)} style={st.reprintBtn} testID={`os-reimprimir-${os.os_number}`}>
                  <Icon name="check" size={12} color={Colors.green} />
                  <Text style={st.reprintText}>Reimprimir</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => handleDeliver(os)}
                  style={[st.deliverBtn, busyId === os.id && { opacity: 0.6 }]}
                  disabled={busyId !== null}
                  testID={`os-entregar-${os.os_number}`}
                >
                  {busyId === os.id
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <Text style={st.deliverText}>Entregar e imprimir</Text>}
                </Pressable>
              )}
            </View>
          );
        })
      )}
      {porEntregar.length > 0 && <Text style={st.hint}>
        {todasLigadas
          ? porEntregar.length === 1 ? "Ordem pronta deste cliente, já cobrada nesta venda." : "Ordens prontas deste cliente, já cobradas nesta venda."
          : "Prontas deste cliente — entregar vincula a OS a esta venda."}
      </Text>}
    </View>
  );
}

const st = StyleSheet.create({
  box: { width: "100%", backgroundColor: Colors.bg4, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, padding: 12, marginTop: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  title: { fontSize: 11, color: Colors.ink3, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  osLabel: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  osMeta: { fontSize: 11, color: Colors.ink3, marginTop: 1 },
  deliverBtn: { backgroundColor: Colors.violet, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9 },
  deliverText: { fontSize: 12, color: "#fff", fontWeight: "700" },
  reprintBtn: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: Colors.border2, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8 },
  reprintText: { fontSize: 12, color: Colors.ink, fontWeight: "600" },
  hint: { fontSize: 10, color: Colors.ink3, marginTop: 6 },
});

export default OsActions;
