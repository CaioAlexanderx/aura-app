// "Baixar a lista": o que a lista mostra, com o filtro e o período de agora.
import { useState } from "react";
import { Platform, Pressable, Text } from "react-native";
import { Colors } from "@/constants/colors";
import { toast } from "@/components/Toast";
import { tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { MSG_ERRO_PLANILHA } from "@/components/screens/vendas/BaixarPlanilhaDeVendas";
import { historicoProdutoApi, type AlvoDoHistorico, type FiltroDaLista } from "@/services/historicoProdutoApi";
import type { HistoricoDoProduto } from "./tipos";
import { avisoDeCorte, montarLista, nomeDoArquivo } from "./regras/planilha";

export function BaixarLista({ alvo, filtro, dados, lojaDe, xlsx }: {
  alvo: AlvoDoHistorico; filtro: FiltroDaLista; dados: HistoricoDoProduto;
  lojaDe: (id: string | null) => string | null;
  /** Testes: troca a SheetJS. */
  xlsx?: () => any;
}) {
  const [gerando, setGerando] = useState(false);
  if (Platform.OS !== "web") return null;
  async function baixar() {
    if (gerando) return;
    setGerando(true);
    try {
      const r = await historicoProdutoApi.lista(alvo, filtro);
      const aviso = r.truncada ? avisoDeCorte(r.linhas.length, r.total) : null;
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const XLSX: any = xlsx ? xlsx() : require("xlsx");
      const wb = montarLista(XLSX, r.linhas, { comCusto: dados.permissoes.custo, comLoja: dados.todas, lojaDe, aviso });
      XLSX.writeFile(wb, nomeDoArquivo(dados.produto.nome, dados.periodo.de, dados.periodo.ate));
      if (aviso) toast.info(aviso);
    } catch (e) {
      console.warn("[historico-produto] lista", e);
      toast.error(MSG_ERRO_PLANILHA);
    } finally {
      setGerando(false);
    }
  }
  return (
    <Pressable onPress={baixar} disabled={gerando} accessibilityRole="button" testID="historico-baixar" style={{ minHeight: 44, justifyContent: "center", opacity: gerando ? 0.6 : 1 }}>
      <Text style={tx(13.5, Colors.violet3, "600")}>{gerando ? "Gerando…" : "Baixar a lista"}</Text>
    </Pressable>
  );
}
