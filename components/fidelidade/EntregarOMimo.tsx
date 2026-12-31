// A confirmação de "Entregar o mimo": uma folha da própria tela. A internet pode
// cair no meio; tentar de novo é seguro (o servidor devolve a entrega já feita).
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { toast } from "@/components/Toast";
import { BotaoCheio, D } from "@/components/artes/pecas";
import { IconeNoTom } from "@/components/painel-vidro/pecas";
import { C, ESCURO, WEB, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { CHAVE_DA_LISTA, CHAVE_DO_CARTAO, chaveDoCartao } from "@/hooks/useFidelidade";
import { fidelidadeApi, type SituacaoDoCartao } from "@/services/fidelidadeApi";
import { TEXTOS_DA_FIDELIDADE as T } from "@/utils/fidelidade";
import { PRESENTE } from "./pecas";

export function EntregarOMimo({ loja, cliente, venda, nome, premio, onFechar }: {
  loja: string; cliente: string; venda?: string | null; nome: string; premio: string; onFechar: () => void;
}) {
  useCfgBase();
  const qc = useQueryClient();
  const [indo, setIndo] = useState(false);
  // Dois toques no mesmo instante: o segundo chega antes de a tela se redesenhar.
  const preso = useRef(false);
  const [erro, setErro] = useState<string | null>(null);
  const fechar = () => { if (!indo) onFechar(); };

  async function entregar() {
    if (preso.current) return;
    preso.current = true;
    setIndo(true);
    setErro(null);
    try {
      const r = await fidelidadeApi.entregar(loja, cliente);
      qc.setQueryData<SituacaoDoCartao>(chaveDoCartao(loja, cliente, venda), (antes) => (antes ? { ...antes, cartao: r.cartao, ultima_entrega: r.entrega } : antes));
      qc.invalidateQueries({ queryKey: [CHAVE_DA_LISTA, loja] });
      if (r.repetido) toast.info(T.jaEntregue); else toast.success(T.entregou);
      onFechar();
    } catch (e: any) {
      // Recusa do servidor (o cartão mudou, foi desligado): tentar de novo não
      // resolve. Diz o motivo e lê a linha outra vez.
      if (e?.status >= 400 && e.status < 500) {
        toast.error(e?.data?.error || T.erro);
        qc.invalidateQueries({ queryKey: [CHAVE_DO_CARTAO, loja, cliente] });
        onFechar();
        return;
      }
      setErro(e?.data?.error || T.erro);
      preso.current = false;
      setIndo(false);
    }
  }

  return (
    <ResponsiveSheet visible onClose={fechar} maxWidth={420} dataSet={{ cfgRoot: "1" }}
      sheetStyle={{ backgroundColor: ESCURO ? "#120c2b" : "#ffffff", borderColor: C.gb, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <View testID="entregar-o-mimo" accessibilityLabel={T.entregarPergunta(nome)} {...(WEB ? ({ role: "dialog", "aria-modal": true } as any) : null)} style={{ padding: 20, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <IconeNoTom d={PRESENTE} tom="acao" lado={44} raio={14} tam={20} />
          <Text accessibilityRole="header" style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36, flex: 1, minWidth: 0 })}>{T.entregarPergunta(nome)}</Text>
        </View>
        <View style={{ gap: 6 }}>
          <Text testID="mimo-premio" style={tx(16, C.ink, "700", { lineHeight: 23, ...(WEB ? { overflowWrap: "anywhere" } : {}) })}>{premio}</Text>
          <Text style={tx(14, C.ink2, "400", { lineHeight: 21 })}>{T.entregarTexto}</Text>
        </View>
        {erro ? <Text testID="mimo-erro" accessibilityRole="alert" style={tx(14, C.ink, "600", { lineHeight: 20 })}>{erro}</Text> : null}
        <View style={{ gap: 10 }}>
          <BotaoCheio d={D.certo} onPress={entregar} desligado={indo} testID="mimo-confirmar">{indo ? T.entregando : T.entregar}</BotaoCheio>
          <Pilula onPress={fechar} disabled={indo} testID="mimo-agora-nao">{T.agoraNao}</Pilula>
        </View>
      </View>
    </ResponsiveSheet>
  );
}
