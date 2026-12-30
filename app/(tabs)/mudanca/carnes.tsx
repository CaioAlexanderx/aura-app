// /mudanca/carnes  Conferir os carnês, um por vez (3.1, 30/12/2026)
// ?ver=pulados: os que ficaram para trás. Módulo próprio (mudanca.carnes), com a
// permissão de Vendas, a mesma do Crediário.
import { Redirect, useLocalSearchParams } from "expo-router";
import { ComMudanca } from "@/components/mudanca/ComMudanca";
import { PortaDaMudanca } from "@/components/mudanca/PortaDaMudanca";
import { TelaCarnes } from "@/components/mudanca/TelaCarnes";
import { MOD_MUDANCA_CARNES, ROTA_MUDANCA } from "@/utils/mudanca";

export default function MudancaCarnesScreen() {
  const pulados = useLocalSearchParams<{ ver?: string }>().ver === "pulados";
  return (
    <PortaDaMudanca mod={MOD_MUDANCA_CARNES}>
      {(id) => (
        <ComMudanca companyId={id}>
          {(m, crediario) => (m.carnes?.total
            ? <TelaCarnes key={id + m.id + pulados} companyId={id} mudanca={m} crediario={crediario} pulados={pulados} />
            : <Redirect href={ROTA_MUDANCA as any} />)}
        </ComMudanca>
      )}
    </PortaDaMudanca>
  );
}
