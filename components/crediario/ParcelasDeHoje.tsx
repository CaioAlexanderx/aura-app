// ============================================================
// AURA. — Crediário: as parcelas que vencem hoje (28/12/2026)
//
// /crediario?parcelas=hoje (atalho "Parcelas de hoje" e "Precisa de você" do
// Painel). A janela é a do Calendário do Financeiro, a mesma do cartão do
// Painel: receber, abrir a ficha, ver no Crediário. Só aparece com os dados
// na mão. Em "Todas as lojas" é leitura, com a loja em cada parcela; loja sem
// crediário não mostra nada.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { useCalendarioFinanceiro } from "@/hooks/useCalendarioFinanceiro";
import { JanelasDoCalendario } from "@/components/calendario-financeiro/JanelasDoCalendario";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { toast } from "@/components/Toast";

const nada = () => {};

export function ParcelasDeHoje({ onFechar }: { onFechar: () => void }) {
  const [hoje, setHoje] = useState(() => hojeEmSaoPaulo());
  const { data, isError, consolidado, companyId } = useCalendarioFinanceiro({ start: hoje, end: hoje });
  // O dia do servidor vale mais que o relógio do aparelho.
  const outroDia = data && data.hoje && data.hoje !== hoje ? data.hoje : null;
  useEffect(() => { if (outroDia) setHoje(outroDia); }, [outroDia]);
  const chegou = !!data && !outroDia && data.periodo.start === hoje;

  const falhou = isError && !data;
  const semCrediario = chegou && !data?.crediario;
  const avisou = useRef(false);
  useEffect(() => {
    if (!falhou && !semCrediario) return;
    if (falhou && !avisou.current) {
      avisou.current = true;
      toast.error("Não foi possível buscar as parcelas deste vencimento agora.");
    }
    onFechar();
  }, [falhou, semCrediario, onFechar]);

  if (!chegou || semCrediario) return null;
  return (
    <JanelasDoCalendario
      janela={{ tipo: "parcelas", data: hoje }}
      dados={data}
      companyId={companyId}
      somenteLeitura={consolidado}
      onTrocar={(j) => { if (!j) onFechar(); }}
      onMudou={nada}
    />
  );
}
