// /mudanca  A sua mudança chegou (3.1, 30/12/2026)
//
// Sem item no menu: abre pelo aviso do Painel. Módulo próprio (mudanca), com a
// permissão de Estoque, Clientes ou Vendas; cada parte só aparece para quem a tem.
import { useState } from "react";
import { ComMudanca } from "@/components/mudanca/ComMudanca";
import { PortaDaMudanca } from "@/components/mudanca/PortaDaMudanca";
import { TelaDesfeita, TelaMudanca } from "@/components/mudanca/TelaMudanca";
import { useAuthStore } from "@/stores/auth";
import { MOD_MUDANCA } from "@/utils/mudanca";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";

export default function MudancaScreen() {
  return <PortaDaMudanca mod={MOD_MUDANCA}>{(id) => <DaLoja key={id} companyId={id} />}</PortaDaMudanca>;
}

function DaLoja({ companyId }: { companyId: string }) {
  const { company } = useAuthStore();
  const [desfeita, setDesfeita] = useState<string | null>(null);
  if (desfeita) return <TelaDesfeita texto={desfeita} />;
  return (
    <ComMudanca companyId={companyId}>
      {(m, crediario) => <TelaMudanca companyId={companyId} loja={nomeDaLojaDe(company) || ""} mudanca={m} crediario={crediario} onDesfeita={setDesfeita} />}
    </ComMudanca>
  );
}
