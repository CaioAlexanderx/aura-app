// ============================================================
// AURA. — Painel de estreia: os dados e os caminhos da tela (30/12/2026)
// ============================================================
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { CodigoDoCelular } from "@/components/manda-foto/CodigoDoCelular";
import { escolherFoto } from "@/components/screens/estoque/item-form/GaleriaDeFotos";
import { greeting } from "@/components/screens/dashboard/types";
import { toast } from "@/components/Toast";
import { pdvSettingsApi } from "@/services/api";
import type { SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { useAuthStore } from "@/stores/auth";
import { useFotoDaPrimeiraPeca } from "@/stores/fotoDaPrimeiraPeca";
import { abrirMandaFoto } from "@/utils/abrirMandaFoto";
import { ROTA_CAIXA, ROTA_NOVO_PRODUTO_E_CAIXA } from "@/utils/checkinDestino";
import { prazoEmPalavras } from "@/utils/mandaFoto";
import { FALHA_AO_REENVIAR, reenviarConfirmacao } from "@/utils/reenviarConfirmacao";
import { PainelDeEstreia } from "./PainelDeEstreia";
import { faixaDaEstreia, metaDaEstreia } from "./regras";

export function EstreiaDaLoja({ celular, loja, nome, hoje, agora, visiveis, foto, onVerCompleto }: {
  celular: boolean;
  loja: string;
  nome: string;
  hoje: string;
  agora: Date;
  visiveis: Set<string>;
  /** null = o envio de fotos está desligado, ou o servidor não respondeu. */
  foto: SituacaoMandaFoto | null;
  onVerCompleto: () => void;
}) {
  const router = useRouter();
  const { user, company, trialActive, isStaff } = useAuthStore() as any;
  const ir = (rota: string) => router.push(rota as any);
  // "Venda sem cadastrar" só é promessa com o Caixa já sabendo fazer isso. A
  // mesma consulta de usePdvSettings; sem resposta, o cartão não aparece.
  const temCaixa = visiveis.has("pdv");
  const caixa = useQuery({
    queryKey: ["pdv-settings", company?.id],
    queryFn: () => pdvSettingsApi.get(company.id),
    enabled: temCaixa && !!company?.id,
    staleTime: Infinity,
    retry: 1,
  });
  const vendeSemCadastro = (caixa.data?.settings as any)?.venda_sem_cadastro === true;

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
      saudacao={greeting() + (nome ? ", " + nome : "")}
      faixa={faixaDaEstreia({ company, trialActive: !!trialActive, isStaff: !!isStaff, temCaixa })}
      prazo={prazoEmPalavras(foto?.prazo_se_mandar_agora ?? foto?.lote?.prazo, agora)}
      codigo={foto && !celular ? <CodigoDoCelular companyId={company?.id} /> : null}
      acoes={{
        mandarFoto: foto ? () => abrirMandaFoto(router, { origem: "painel" }) : undefined,
        fotografarPeca,
        abrirCaixa: temCaixa && vendeSemCadastro ? () => ir(ROTA_CAIXA) : undefined,
        reenviar: user && user.email_verified === false && !isStaff ? reenviar : undefined,
        ajuda: visiveis.has("suporte") ? () => ir("/suporte") : undefined,
        assinar: () => ir("/planos"),
        verCompleto: onVerCompleto,
      }}
    />
  );
}
