// ============================================================
// AURA. — Repor estoque: "De quem você compra este produto?" (28/12/2026)
//
// Grava no cadastro do produto, na loja do cartão. Vários produtos sem
// fornecedor no mesmo cartão: a lojista marca quais são daquele fornecedor
// (a Aura nunca supõe que são todos).
// ============================================================
import { useState } from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { suppliersApi } from "@/services/suppliersApi";
import { C, t } from "../chegou/modelos/visualModelos";
import { Elo } from "../chegou/modelos/pecas";
import { TR } from "./textosRepor";
import { BotaoLinha } from "./pecasRepor";

const A_VISTA = 6;

export function EscolherFornecedor({ companyId, varios, todosMarcados, aoMarcarTodos, ocupado, aoEscolher, aoOutro }: {
  companyId: string;
  varios: boolean;
  todosMarcados: boolean;
  aoMarcarTodos: () => void;
  ocupado: boolean;
  aoEscolher: (supplierId: string) => void;
  aoOutro: () => void;
}) {
  const [todos, setTodos] = useState(false);
  const { data } = useQuery({
    queryKey: ["suppliers", companyId], queryFn: () => suppliersApi.list(companyId), enabled: !!companyId, staleTime: 60000, retry: 1,
  });
  const lista = ((data && data.suppliers) || []).filter((f) => f.is_active !== false);
  const vista = todos ? lista : lista.slice(0, A_VISTA);
  return (
    <View testID="repor-escolher-fornecedor" style={{ marginHorizontal: 14, marginBottom: 10, padding: 12, borderRadius: 12, backgroundColor: C.amberD, borderWidth: 1, borderColor: C.amber, gap: 8 }}>
      <Text style={t(13.5, C.amberT, "700")}>{varios ? TR.deQuemVarios : TR.deQuem}</Text>
      {varios ? (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <Text style={t(12.5, C.ink2, "400", { flexShrink: 1 })}>{TR.marqueEToque}</Text>
          <Elo texto={todosMarcados ? TR.desmarcarTodos : TR.marcarTodos} ao={aoMarcarTodos} altura={44} testID="repor-marcar-todos" />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {vista.map((f) => (
          <BotaoLinha key={f.id} texto={f.name} ao={() => aoEscolher(f.id)} ocupado={ocupado} tam={13} peso="700" fundo={C.bg3} borda={C.amber} grossa testID={"repor-fornecedor-" + f.id} />
        ))}
        <BotaoLinha texto={TR.outroFornecedor} ao={aoOutro} ocupado={ocupado} tam={13} peso="700" fundo={C.bg3} borda={C.amber} grossa testID="repor-outro-fornecedor" />
      </View>
      {lista.length > vista.length ? <Elo texto={TR.verMaisFornecedores} ao={() => setTodos(true)} altura={44} /> : null}
      <Text style={t(12, C.ink2, "400", { lineHeight: 17 })}>{TR.guardaNoCadastro}</Text>
    </View>
  );
}
