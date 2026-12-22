// ============================================================
// AURA. — Aba "Emitir NFC-e" da tela Notas fiscais (F1-8, 20/12/2026)
//
// Mockup aprovado: docs/mockups/nfce-pronto-para-emitir.html.
//   - Em cima, o "Pronto para emitir?": a loja liga a própria NFC-e.
//   - Embaixo, a emissão avulsa de hoje (`children`), travada até ligar.
//   - Servidor sem a rota, sem rede ou com erro: a aba fica como sempre foi,
//     só com a emissão avulsa. A prontidão nunca atrapalha quem já emite.
//   - Multi-CNPJ: tudo da empresa ativa; "Trocar empresa" abre a lista.
// ============================================================
import { useState, type ReactNode } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { useViewport } from "@/hooks/useViewport";
import { useNfceAtivacao } from "@/hooks/useNfceAtivacao";
import { nfceApi } from "@/services/nfceApi";
import { fmtCnpjDaLoja, soVer, type PassoDoAssistente } from "@/utils/nfceAtivacao";
import { AvulsaTravada, CartaoProntoParaEmitir, CupomPrecisaDeCnpj, type Destino } from "@/components/nfce/ativacao/CartaoProntoParaEmitir";
import { CupomNasEmpresas, lojasDoGrupo } from "@/components/nfce/ativacao/CupomNasEmpresas";
import { AssistenteNfce } from "@/components/nfce/ativacao/AssistenteNfce";
import { Caixinha } from "@/components/nfce/ativacao/pecas";

type Props = {
  companyId: string;
  semCnpj: boolean;
  onIrParaCertificado: () => void;
  onSair: () => void;
  children: ReactNode;
};

export function AbaEmitirNfce({ companyId, semCnpj, onIrParaCertificado, onSair, children }: Props) {
  const { company, availableCompanies, isDemo } = useAuthStore() as any;
  const estreito = useViewport().width < 720;
  const temGrupo = lojasDoGrupo(availableCompanies).length > 1;
  const { consulta, atualizar, avisarQueLigou } = useNfceAtivacao(isDemo ? null : companyId); // na demonstração, a aba de sempre
  const [passo, setPasso] = useState<PassoDoAssistente | null>(null);
  const [vendoTodas, setVendoTodas] = useState(false);
  const [mudando, setMudando] = useState(false);
  const p = consulta.data;

  function irPara(d: Destino | "caixa") {
    if (typeof d === "number") setPasso(d);
    else if (d === "certificado") onIrParaCertificado();
    else router.push((d === "caixa" ? "/pdv" : "/configuracoes/loja?foco=cnpj-e-regime") as any);
  }

  async function mudarAutomatica() {
    if (!p || mudando) return;
    setMudando(true);
    try {
      await nfceApi.saveConfig(companyId, { auto_emit_nfce: !p.emissao_automatica });
      atualizar({ ...p, emissao_automatica: !p.emissao_automatica });
      avisarQueLigou();
    } catch {
      toast.error("Não deu para mudar agora. Tente de novo em alguns minutos.");
    } finally {
      setMudando(false);
    }
  }

  if (!p) {
    // Espera só na primeira leitura. Depois de um erro, o React Query volta a
    // "pending" a cada nova tentativa (ao voltar à aba): isLoading voltaria a
    // trocar o formulário avulso, com o que a pessoa digitou, por espera.
    if (consulta.isFetching && !consulta.isFetched) {
      return (
        <View style={s.espera} testID="nfce-aba-carregando">
          <ActivityIndicator color={Colors.violet3} />
          <Text style={s.mudo}>Vendo se a sua loja está pronta para emitir…</Text>
        </View>
      );
    }
    return <View testID="nfce-aba-como-antes">{children}</View>;
  }
  if (semCnpj || p.situacao === "sem_cnpj") return <CupomPrecisaDeCnpj onInformar={() => irPara("cnpj")} onDepois={onSair} />;

  return (
    <View testID="nfce-aba">
      <View style={s.empresa}>
        <Icon name="store" size={14} color={Colors.ink3} />
        <Text style={s.empresaT} numberOfLines={2}>
          {vendoTodas ? "Vendo: " : "Empresa ativa: "}
          <Text style={s.forte}>{vendoTodas ? "Todas as empresas" : nomeDaLojaDe(company) || p.empresa.nome}</Text>
          {vendoTodas ? "" : "  ·  " + fmtCnpjDaLoja(p.empresa.cnpj)}
        </Text>
        {temGrupo ? (
          <Pressable onPress={() => setVendoTodas(!vendoTodas)} style={s.trocar} accessibilityRole="button" testID="nfce-trocar-empresa">
            <Text style={s.trocarT}>{vendoTodas ? "Voltar" : "Trocar empresa"}</Text>
            <Icon name={vendoTodas ? "chevron_up" : "chevron_down"} size={14} color={Colors.violet3} />
          </Pressable>
        ) : null}
      </View>

      {vendoTodas ? <CupomNasEmpresas atual={companyId} onAbrirAtual={() => setVendoTodas(false)} /> : (
        <>
          <CartaoProntoParaEmitir p={p} estreito={estreito} onIr={irPara} />
          {p.situacao === "ativa" ? (
            <>
              {soVer(p) ? <View style={{ height: 14 }} /> : <View style={{ marginVertical: 14 }}>
                <Caixinha
                  marcada={p.emissao_automatica} onPress={mudarAutomatica} testID="nfce-automatica-ligada"
                  titulo="Emitir a nota fiscal sozinha ao finalizar cada venda"
                  texto={p.emissao_automatica ? "Ligado: a nota fiscal sai sozinha quando a venda termina no Caixa." : "Desligado: você escolhe na hora, venda por venda."}
                />
              </View>}
              {children}
            </>
          ) : <AvulsaTravada />}
        </>
      )}

      {passo ? (
        <AssistenteNfce
          key={companyId} p={p} companyId={companyId} passoInicial={passo} estreito={estreito}
          nomeDaEmpresa={temGrupo ? nomeDaLojaDe(company) : null}
          onProntidao={atualizar} onLigou={avisarQueLigou} onFechar={() => setPasso(null)} onIrPara={irPara}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  espera: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 40 },
  mudo: { fontSize: 13, color: Colors.ink3 },
  forte: { fontWeight: "700", color: Colors.ink },
  empresa: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, alignSelf: "flex-start", maxWidth: "100%", minHeight: 44, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 12, marginBottom: 14 },
  empresaT: { fontSize: 12.5, color: Colors.ink2, flexShrink: 1 },
  trocar: { flexDirection: "row", alignItems: "center", gap: 3, minHeight: 44, paddingHorizontal: 4 },
  trocarT: { fontSize: 12.5, fontWeight: "700", color: Colors.violet3 },
});

export default AbaEmitirNfce;
