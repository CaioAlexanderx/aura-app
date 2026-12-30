// /mudanca/cadastros?tipo=produto|cliente  A lista para olhar e trazer (3.1,
// 30/12/2026). Módulo próprio (mudanca.cadastros), com a permissão de Estoque ou
// de Clientes; o servidor diz qual das duas partes a pessoa vê.
import { Redirect, useLocalSearchParams } from "expo-router";
import { ComMudanca } from "@/components/mudanca/ComMudanca";
import { PortaDaMudanca } from "@/components/mudanca/PortaDaMudanca";
import { TelaCadastros } from "@/components/mudanca/TelaCadastros";
import { MOD_MUDANCA_CADASTROS, ROTA_MUDANCA, cadastros } from "@/utils/mudanca";

export default function MudancaCadastrosScreen() {
  const tipo = useLocalSearchParams<{ tipo?: string }>().tipo === "cliente" ? "cliente" : "produto";
  return (
    <PortaDaMudanca mod={MOD_MUDANCA_CADASTROS}>
      {(id) => (
        <ComMudanca companyId={id}>
          {(m) => (cadastros(m, tipo)?.total
            ? <TelaCadastros key={id + m.id + tipo} companyId={id} mudanca={m} tipo={tipo} />
            : <Redirect href={ROTA_MUDANCA as any} />)}
        </ComMudanca>
      )}
    </PortaDaMudanca>
  );
}
