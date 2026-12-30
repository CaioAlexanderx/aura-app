// "Aviso da manhã", em Configurações › E-mails e avisos (30/12/2026): desligar,
// ligar de novo e mudar a hora, enquanto houver manhã por vir.
import { View } from "react-native";
import { BlocoSolido, Interruptor, LinhaAjuste, Salvo, useSalvos } from "@/components/screens/configuracoes/casca/pecas";
import { toast } from "@/components/Toast";
import { voltaApi } from "@/services/voltaApi";
import { EscolhaDaHora } from "./VoltaCombinada";
import { TEXTOS_VOLTA as T } from "./regras";
import { useVolta } from "./useVolta";

const HORAS = [5, 6, 7, 8, 9, 10, 11];

export function BlocoDaVolta() {
  const { loja, volta, guardar } = useVolta();
  const { marcar, salvo } = useSalvos();
  const c = volta?.combinado;
  if (!loja || !volta || !c) return null;

  const mudar = (o: { ligado?: boolean; hora?: number }) => {
    guardar({ ...volta, combinado: { ...c, ...o } });
    void marcar("volta", voltaApi.mudar(loja, o).then((v) => { guardar(v); return true; }, () => {
      guardar(volta);
      toast.error("Não foi possível salvar. Tente de novo.");
      return false;
    }));
  };
  return (
    <BlocoSolido id="manha" titulo={T.ajuste}>
      <LinhaAjuste
        ajuste="aviso-da-manha"
        titulo={T.ajusteTitulo}
        texto={c.ligado ? T.ajusteApoio(c.restam) : T.ajusteApoioDesligado}
        salvo={<Salvo visivel={salvo("volta")} />}
        direita={<Interruptor value={c.ligado} onValueChange={(ligado) => mudar({ ligado })} label={T.ajuste} testID="toggle-aviso-da-manha" />}
      >
        {c.ligado ? <View style={{ maxWidth: 380, marginTop: 10 }}><EscolhaDaHora hora={c.hora} horas={HORAS} onHora={(hora) => mudar({ hora })} rotulo={T.ajusteHora} /></View> : null}
      </LinhaAjuste>
    </BlocoSolido>
  );
}
