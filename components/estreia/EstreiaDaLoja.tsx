// ============================================================
// AURA. — Painel de estreia: os dados e os caminhos da tela (30/12/2026)
// ============================================================
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { CartaoProntas, CartaoRecebemos } from "@/components/manda-foto/CartoesDoEnvio";
import { MOD_ENSAIO, ROTA_ENSAIO } from "@/components/ensaio/regras";
import { CodigoDoCelular } from "@/components/manda-foto/CodigoDoCelular";
import { greeting } from "@/components/screens/dashboard/types";
import { toast } from "@/components/Toast";
import { pdvSettingsApi } from "@/services/api";
import type { SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { useAuthStore } from "@/stores/auth";
import { abrirConferirPecas, abrirMandaFoto } from "@/utils/abrirMandaFoto";
import { ROTA_CAIXA } from "@/utils/checkinDestino";
import { fotografarPrimeiraPeca } from "@/utils/fotografarPrimeiraPeca";
import { emMontagem, esperaALoja, lotesAbertos, prazoEmPalavras } from "@/utils/mandaFoto";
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

  const reenviar = () => reenviarConfirmacao().catch((e: any) => { toast.error(e?.message || FALHA_AO_REENVIAR); });

  const mandarFoto = () => abrirMandaFoto(router, { origem: "painel" });
  const codigo = foto && !celular ? <CodigoDoCelular companyId={company?.id} /> : null;
  const lotes = lotesAbertos(foto);
  const montando = lotes.find(emMontagem);
  const prontos = lotes.filter(esperaALoja);
  const envio = montando || prontos.length ? (
    <View testID="estreia-envio" style={{ gap: 14 }}>
      {prontos.map((l) => <CartaoProntas key={l.id} lote={l} estica={celular} onConferir={(id) => abrirConferirPecas(router, id)} />)}
      {montando ? <CartaoRecebemos lote={montando} codigo={codigo} onMandarMais={mandarFoto} /> : null}
    </View>
  ) : null;

  return (
    <PainelDeEstreia
      celular={celular}
      meta={metaDaEstreia({ loja, hoje, celular })}
      saudacao={greeting() + (nome ? ", " + nome : "")}
      faixa={faixaDaEstreia({ company, trialActive: !!trialActive, isStaff: !!isStaff, temCaixa, hoje })}
      prazo={prazoEmPalavras(foto?.prazo_se_mandar_agora ?? foto?.lote?.prazo, agora)}
      codigo={codigo}
      envio={envio}
      acoes={{
        mandarFoto: foto ? mandarFoto : undefined,
        fotografarPeca: () => fotografarPrimeiraPeca(ir),
        abrirCaixa: temCaixa && vendeSemCadastro ? () => ir(ROTA_CAIXA) : undefined,
        ensaiar: visiveis.has(MOD_ENSAIO) ? () => ir(ROTA_ENSAIO) : undefined,
        reenviar: user && user.email_verified === false && !isStaff ? reenviar : undefined,
        assinar: () => ir("/planos"),
        verCompleto: onVerCompleto,
      }}
    />
  );
}
