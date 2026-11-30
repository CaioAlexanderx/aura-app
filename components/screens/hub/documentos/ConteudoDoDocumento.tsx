// ============================================================
// Hub — o miolo dos painéis Comprovante, Carnê e Vale-troca (E6), no padrão do EnvioRapido:
// lista de compras com data, resumo e total; um toque manda. A folha de vidro em volta é do EnvioRapido.
// Estados que não mandam dizem o porquê: sem cadastro (com o link para ligar a cliente), sem parcela,
// vale vencido ou desligado.
// ============================================================
import { useState } from "react";
import { View, Pressable, TextInput, ScrollView } from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fmt } from "@/constants/helpers";
import { formatarTelefone } from "@/utils/telefone";
import { hubApi, type HubDocumentos, type HubDocVenda, type HubCliente } from "@/services/hubApi";
import { K, Tx, Meta, Ico, superficie, web, SANS } from "../conversasUi";
import { diaMesBR, motivoDoVale, TEXTO_SEM_CADASTRO, TEXTO_SEM_PARCELA } from "./useDocumentos";
import type { TipoDeDocumento } from "./BolhaDeDocumento";

const linha = { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 18, borderWidth: 1, borderColor: "transparent", minHeight: 52 } as const;

/** Sem cadastro ligado: o texto do contrato e o caminho para ligar (busca na própria folha). */
export function SemCadastro({ companyId, convId, texto = TEXTO_SEM_CADASTRO }: { companyId: string; convId: string; texto?: string }) {
  const qc = useQueryClient();
  const [buscando, setBuscando] = useState(false);
  const [q, setQ] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { data: achados } = useQuery({
    queryKey: ["hub-clientes-busca", companyId, q.trim()],
    queryFn: () => hubApi.buscarClientes(companyId, q.trim()),
    enabled: buscando && q.trim().length >= 2,
  });
  const mLigar = useMutation({
    mutationFn: (id: string) => hubApi.ligarCliente(companyId, convId, id),
    onSuccess: () => {
      setBuscando(false); setQ("");
      for (const k of [["hub-cliente", companyId, convId], ["hub-documentos", companyId, convId], ["hub-orcamentos", companyId, convId], ["hub-thread", companyId, convId], ["hub-conversations", companyId]]) qc.invalidateQueries({ queryKey: k });
    },
    onError: (e: any) => setErro(e?.message || "Não foi possível ligar a cliente."),
  });
  return (
    <View testID="hub-doc-sem-cadastro" style={{ gap: 6 }}>
      <Tx style={{ fontSize: 14, color: K.ink2, lineHeight: 20, paddingHorizontal: 6 }}>{texto}</Tx>
      <Pressable testID="hub-doc-ligar" accessibilityRole="button" {...({ dataSet: { opcao: "1" } } as any)} onPress={() => setBuscando((v) => !v)}
        style={[{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 6 }, web({ cursor: "pointer" })]}>
        <Tx style={{ fontSize: 14, fontWeight: "600", color: K.acc, lineHeight: 18 }}>Ligar a uma cliente</Tx>
      </Pressable>
      {buscando && (
        <View style={{ gap: 6 }}>
          <View style={[superficie.seca(999), { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 14 }]}>
            <Ico nome="busca" size={16} cor={K.ink3} />
            <TextInput testID="hub-doc-ligar-busca" value={q} onChangeText={setQ} autoFocus accessibilityLabel="Buscar cliente"
              placeholder="Buscar cliente por nome, telefone ou e-mail" placeholderTextColor={K.ink3}
              style={[{ flex: 1, minWidth: 0, fontSize: 14, color: K.ink, fontFamily: SANS }, web({ outlineStyle: "none", border: 0, background: "none" })]} />
          </View>
          <ScrollView style={{ maxHeight: 180 }} keyboardShouldPersistTaps="handled">
            {(achados?.clientes || []).map((c: Pick<HubCliente, "id" | "name" | "phone" | "email">) => (
              <Pressable key={c.id} testID={`hub-doc-achado-${c.id}`} accessibilityRole="button" disabled={mLigar.isPending} {...({ dataSet: { opcao: "1" } } as any)} onPress={() => mLigar.mutate(c.id)}
                style={[linha, web({ cursor: "pointer" })]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Tx numberOfLines={1} style={{ fontWeight: "700" }}>{c.name}</Tx>
                  <Tx numberOfLines={1} style={{ fontSize: 13, color: K.ink2, lineHeight: 18 }}>{[formatarTelefone(c.phone), c.email].filter(Boolean).join(" · ") || "sem telefone"}</Tx>
                </View>
                <Tx style={{ fontSize: 13, fontWeight: "700", color: K.acc, lineHeight: 18 }}>É ela</Tx>
              </Pressable>
            ))}
            {achados && achados.clientes.length === 0 && <Tx style={{ fontSize: 13, color: K.ink2, padding: 8 }}>Nenhum cliente encontrado nesta loja.</Tx>}
          </ScrollView>
          {erro && <Tx style={{ fontSize: 13, color: K.warn, lineHeight: 18, paddingHorizontal: 6 }}>{erro}</Tx>}
        </View>
      )}
    </View>
  );
}

function LinhaDeCompra({ venda, sub, subCor, onPress, apagada }: {
  venda: HubDocVenda; sub: string; subCor?: string; onPress?: () => void; apagada?: boolean;
}) {
  const miolo = (
    <>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Tx numberOfLines={1} style={{ fontWeight: "700" }}>{`${diaMesBR(venda.quando)} · ${venda.resumo || "Compra"}`}</Tx>
        <Tx numberOfLines={2} style={{ fontSize: 13, color: subCor || K.ink2, lineHeight: 18 }}>{sub}</Tx>
      </View>
      <Tx style={{ fontWeight: "700", lineHeight: 22 }}>{fmt(Number(venda.total))}</Tx>
    </>
  );
  if (!onPress) {
    return <View testID={`hub-doc-venda-${venda.id}`} accessibilityState={{ disabled: true }} style={[linha, { opacity: apagada ? 0.6 : 1 }]}>{miolo}</View>;
  }
  return (
    <Pressable testID={`hub-doc-venda-${venda.id}`} accessibilityRole="button" accessibilityLabel={`${diaMesBR(venda.quando)}, ${venda.resumo || "compra"}, ${fmt(Number(venda.total))}`}
      {...({ dataSet: { opcao: "1" } } as any)} onPress={onPress} style={[linha, web({ cursor: "pointer" })]}>
      {miolo}
    </Pressable>
  );
}

export function ConteudoDoDocumento({ tipo, docs, nome, companyId, convId, pendente, onEnviar }: {
  tipo: TipoDeDocumento; docs: HubDocumentos; nome: string; companyId: string; convId: string;
  pendente: boolean;
  onEnviar: (body: { type: TipoDeDocumento; sale_id?: string }) => void;
}) {
  const de = nome === "o cliente" ? "do cliente" : `da ${nome}`;
  if (!docs.cliente) return <SemCadastro companyId={companyId} convId={convId} />;

  if (tipo === "carne") {
    const c = docs.carne;
    if (!c || c.disponivel !== true) {
      return <Tx testID="hub-doc-carne-indisponivel" style={{ fontSize: 14, color: K.ink2, lineHeight: 20, paddingHorizontal: 6 }}>{TEXTO_SEM_PARCELA}</Tx>;
    }
    const n = Number(c.abertas) || 0;
    return (
      <View style={{ gap: 8 }}>
        <Meta style={{ paddingHorizontal: 6, paddingTop: 4 }}>{`Carnê ${de}`}</Meta>
        <Pressable testID="hub-doc-carne-mandar" accessibilityRole="button" disabled={pendente} {...({ dataSet: { opcao: "1" } } as any)}
          accessibilityLabel={`Mandar o carnê, ${n} ${n === 1 ? "parcela" : "parcelas"} em aberto`}
          onPress={() => onEnviar({ type: "carne" })} style={[linha, { opacity: pendente ? 0.6 : 1 }, web({ cursor: "pointer" })]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Tx style={{ fontWeight: "700" }}>{n ? `${n} ${n === 1 ? "parcela em aberto" : "parcelas em aberto"}` : "Parcelas em aberto"}</Tx>
            <Tx style={{ fontSize: 13, color: K.ink2, lineHeight: 18 }}>Parcela, vencimento e valor, sem o Pix</Tx>
          </View>
          {c.total != null && <Tx style={{ fontWeight: "700", lineHeight: 22 }}>{fmt(Number(c.total))}</Tx>}
        </Pressable>
      </View>
    );
  }

  const comprovante = tipo === "comprovante";
  if (docs.vendas.length === 0) {
    return <Tx testID="hub-doc-sem-compras" style={{ fontSize: 14, color: K.ink2, lineHeight: 20, paddingHorizontal: 6 }}>Nenhuma compra nos últimos 180 dias.</Tx>;
  }
  return (
    <View style={{ gap: 6 }}>
      <Meta style={{ paddingHorizontal: 6, paddingTop: 4, paddingBottom: 2 }}>{comprovante ? "Toque para mandar" : `Compras ${de}`}</Meta>
      <ScrollView style={{ maxHeight: 280 }} keyboardShouldPersistTaps="handled">
        {docs.vendas.map((v) => {
          if (comprovante) {
            return <LinhaDeCompra key={v.id} venda={v} sub="Comprovante em imagem" onPress={pendente ? undefined : () => onEnviar({ type: "comprovante", sale_id: v.id })} apagada={pendente} />;
          }
          const porque = motivoDoVale(v.vale);
          if (porque || !v.vale?.disponivel) {
            return <LinhaDeCompra key={v.id} venda={v} sub={porque || "O vale-troca não sai para esta compra"} subCor={K.warn} apagada />;
          }
          return (
            <LinhaDeCompra key={v.id} venda={v} sub={v.vale.ate ? `Troca até ${diaMesBR(v.vale.ate)}` : "Vale-troca em QR"}
              onPress={pendente ? undefined : () => onEnviar({ type: "vale_troca", sale_id: v.id })} apagada={pendente} />
          );
        })}
      </ScrollView>
    </View>
  );
}
