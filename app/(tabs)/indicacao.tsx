// ============================================================
// /indicacao  Indicação (6.2, 30/12/2026)
//
// Sem item no menu: abre por Configurações, Plano e conta. Módulo próprio
// (regra 3) e /auth/me refeito antes de decidir (armadilha 1). A indicação é
// da conta, então vale igual em Todas as lojas. Desligada no servidor, ou para
// quem não é dono da conta, a tela não existe.
// ============================================================
import { Redirect } from "expo-router";
import { useMeAtualizado } from "@/components/screens/conferencia/PortaDaConferencia";
import { TelaIndicacao } from "@/components/indicacao/TelaIndicacao";
import { useIndicacao } from "@/hooks/useIndicacao";
import { useVisibleModulesProntos } from "@/hooks/useVisibleModules";

export default function IndicacaoScreen() {
  const meAtualizado = useMeAtualizado();
  const prontos = useVisibleModulesProntos();
  const { indisponivel } = useIndicacao(meAtualizado && prontos);
  if (!meAtualizado || !prontos) return null;
  if (indisponivel) return <Redirect href={"/" as any} />;
  return <TelaIndicacao />;
}
