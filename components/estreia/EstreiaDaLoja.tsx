// ============================================================
// AURA. — Painel de estreia: os dados e os caminhos da tela (30/12/2026)
// ============================================================
import type { ReactNode } from "react";
import { useRouter } from "expo-router";
import { escolherFoto } from "@/components/screens/estoque/item-form/GaleriaDeFotos";
import { greeting } from "@/components/screens/dashboard/types";
import { toast } from "@/components/Toast";
import type { SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { useAuthStore } from "@/stores/auth";
import { useFotoDaPrimeiraPeca } from "@/stores/fotoDaPrimeiraPeca";
import { abrirMandaFoto } from "@/utils/abrirMandaFoto";
import { ROTA_CAIXA, ROTA_NOVO_PRODUTO_E_CAIXA } from "@/utils/checkinDestino";
import { FALHA_AO_REENVIAR, reenviarConfirmacao } from "@/utils/reenviarConfirmacao";
import { PainelDeEstreia } from "./PainelDeEstreia";
import { faixaDaEstreia, metaDaEstreia, prazoDasFotos } from "./regras";

export function EstreiaDaLoja({ celular, loja, nome, hoje, agora, visiveis, foto, codigo, onVerCompleto }: {
  celular: boolean;
  loja: string;
  nome: string;
  hoje: string;
  agora: Date;
  visiveis: Set<string>;
  /** null = o envio de fotos está desligado, ou o servidor não respondeu. */
  foto: SituacaoMandaFoto | null;
  /** O código que abre o envio no celular (só aparece no computador). */
  codigo?: ReactNode;
  onVerCompleto: () => void;
}) {
  const router = useRouter();
  const { user, company, trialActive, isStaff } = useAuthStore() as any;
  const ir = (rota: string) => router.push(rota as any);

  const fotografarPeca = () => {
    const { limpar, guardar } = useFotoDaPrimeiraPeca.getState();
    limpar();
    // A câmera primeiro: fora do toque, o navegador do celular não abre.
    escolherFoto(guardar);
    ir(ROTA_NOVO_PRODUTO_E_CAIXA);
  };
  const reenviar = () => reenviarConfirmacao().catch((e: any) => { toast.error(e?.message || FALHA_AO_REENVIAR); });

  return (
    <PainelDeEstreia
      celular={celular}
      meta={metaDaEstreia({ loja, hoje, celular })}
      saudacao={greeting() + (nome ? ", " + nome : "") + "."}
      faixa={faixaDaEstreia({ company, trialActive: !!trialActive, isStaff: !!isStaff, temCaixa: visiveis.has("pdv") })}
      prazo={prazoDasFotos(foto?.prazo_se_mandar_agora ?? foto?.lote?.prazo, agora)}
      codigo={celular ? null : codigo}
      acoes={{
        mandarFoto: foto ? () => abrirMandaFoto(router, { origem: "painel" }) : undefined,
        fotografarPeca,
        abrirCaixa: visiveis.has("pdv") ? () => ir(ROTA_CAIXA) : undefined,
        reenviar: user && user.email_verified === false && !isStaff ? reenviar : undefined,
        ajuda: visiveis.has("suporte") ? () => ir("/suporte") : undefined,
        assinar: () => ir("/planos"),
        verCompleto: onVerCompleto,
      }}
    />
  );
}
