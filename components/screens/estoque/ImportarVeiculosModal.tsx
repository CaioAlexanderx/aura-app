// ============================================================
// AURA. — "Importar veículos das peças" (Mecânica e Autopeças, fase 2, 18/12/2026)
//
// Uma linha por veículo: código da peça, montadora, modelo, ano de, ano até
// e motor. Lê .xlsx/.numbers/.csv no navegador (lerArquivoPlanilha, o mesmo
// da planilha de produtos), mostra a prévia e manda tudo num POST
// /aplicacoes/importar (até 5.000 linhas, uma transação no servidor). O
// resultado traz as linhas puladas (para baixar) e "Desfazer esta importação".
// ============================================================
import { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { WebPortal } from "@/components/WebPortal";
import { toast } from "@/components/Toast";
import { arrayToCSV, downloadCSV } from "@/utils/csv";
import { ACEITA_PLANILHA, PLANILHA_ILEGIVEL, lerLinhasDaMatriz } from "@/utils/importPlanilha";
import { lerArquivoPlanilha } from "@/hooks/useServerImport";
import { aplicacoesApi, type ResultadoDaImportacao } from "@/services/aplicacoesApi";
import { CHAVE_DO_INDICE } from "@/hooks/useIndiceDePecas";
import {
  MAX_LINHAS_DA_PLANILHA, linhaProntaNaPrevia, linhasDaPlanilhaDeVeiculos, problemaNaPrevia, textoDaPrevia, textoDoResultado,
  type LinhaDeVeiculo,
} from "@/utils/aplicacoes";

export const TEXTO_DA_PLANILHA = "Uma linha por veículo: código da peça, montadora, modelo, ano de, ano até e motor.";

const MODELO = [
  { codigo: "FM-1042", montadora: "Volkswagen", modelo: "Gol", ano_de: "2009", ano_ate: "2016", motor: "1.0 1.6" },
  { codigo: "FM-1042", montadora: "Volkswagen", modelo: "Voyage", ano_de: "2009", ano_ate: "2016", motor: "1.0 1.6" },
];
const COLUNAS = [
  { key: "codigo", label: "Código" }, { key: "montadora", label: "Montadora" }, { key: "modelo", label: "Modelo" },
  { key: "ano_de", label: "Ano de" }, { key: "ano_ate", label: "Ano até" }, { key: "motor", label: "Motor" },
] as const;

function Botao({ label, onPress, primario, disabled, testID }: { label: string; onPress: () => void; primario?: boolean; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: primario ? Colors.violet : "transparent", borderWidth: primario ? 0 : 1, borderColor: Colors.border2, opacity: disabled ? 0.5 : 1 }}
    >
      <Text style={{ fontSize: 13, fontWeight: "700", color: primario ? "#fff" : Colors.violet3 }}>{label}</Text>
    </Pressable>
  );
}

export function ImportarVeiculosModal({ companyId, onFechar, estadoInicial }: {
  companyId: string; onFechar: () => void;
  /** Prévia ou resultado já prontos (testes e capturas de tela). */
  estadoInicial?: { linhas?: LinhaDeVeiculo[]; resultado?: ResultadoDaImportacao };
}) {
  const qc = useQueryClient();
  const [linhas, setLinhas] = useState<LinhaDeVeiculo[] | null>(estadoInicial?.linhas || null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoDaImportacao | null>(estadoInicial?.resultado || null);
  const [desfeita, setDesfeita] = useState(false);
  const prontas = linhas ? linhas.filter(linhaProntaNaPrevia).length : 0;

  function escolherArquivo() {
    if (Platform.OS !== "web") { toast.error("A planilha abre só no navegador."); return; }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACEITA_PLANILHA;
    input.onchange = async (e: any) => {
      const file: File | undefined = e.target?.files?.[0];
      if (!file) return;
      try {
        const leitura = await lerArquivoPlanilha(file);
        const lidas = lerLinhasDaMatriz(leitura.matrix, leitura.linhaDoArquivo);
        const r = linhasDaPlanilhaDeVeiculos(lidas.rows, lidas.linhas);
        if (r.faltam.length) { setErro(`Não achamos a coluna ${r.faltam.join(" nem a de ")}. ${TEXTO_DA_PLANILHA}`); setLinhas(null); return; }
        if (r.linhas.length === 0) { setErro("A planilha não tem linhas."); setLinhas(null); return; }
        if (r.linhas.length > MAX_LINHAS_DA_PLANILHA) { setErro(`No máximo ${MAX_LINHAS_DA_PLANILHA} linhas por vez. Divida a planilha.`); setLinhas(null); return; }
        setErro(null); setResultado(null); setDesfeita(false); setLinhas(r.linhas);
      } catch {
        setErro(PLANILHA_ILEGIVEL);
      }
    };
    input.click();
  }

  async function importar() {
    if (!linhas || enviando) return;
    setEnviando(true);
    try {
      const r = await aplicacoesApi.importar(companyId, linhas);
      setResultado(r);
      qc.invalidateQueries({ queryKey: [CHAVE_DO_INDICE] });
      qc.invalidateQueries({ queryKey: ["aplicacoes-peca", companyId] });
      qc.invalidateQueries({ queryKey: ["aplicacoes-catalogo", companyId] });
    } catch (e: any) {
      setErro(e?.message || "Não deu para importar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  async function desfazer() {
    if (!resultado || enviando) return;
    setEnviando(true);
    try {
      const r = await aplicacoesApi.desfazerImportacao(companyId, resultado.batch_id);
      setDesfeita(true);
      toast.success(r.apagadas === 1 ? "1 veículo tirado das peças." : `${r.apagadas} veículos tirados das peças.`);
      qc.invalidateQueries({ queryKey: [CHAVE_DO_INDICE] });
      qc.invalidateQueries({ queryKey: ["aplicacoes-peca", companyId] });
    } catch (e: any) {
      toast.error(e?.message || "Não deu para desfazer agora.");
    } finally {
      setEnviando(false);
    }
  }

  const tela = (
    <View style={{ position: (Platform.OS === "web" ? "fixed" : "absolute") as any, top: 0, left: 0, right: 0, bottom: 0, zIndex: 9000, justifyContent: "center", alignItems: "center" }}>
      <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.55)" }} onPress={onFechar} accessibilityLabel="Fechar" />
      <View style={{ width: "94%", maxWidth: 560, maxHeight: "90%", backgroundColor: Colors.bg3, borderRadius: 18, borderWidth: 1, borderColor: Colors.border2, padding: 20 }} testID="importar-veiculos">
        <Text style={{ fontSize: 17, fontWeight: "700", color: Colors.ink }}>Importar veículos das peças</Text>
        <Text style={{ fontSize: 13, color: Colors.ink2, marginTop: 6 }}>{TEXTO_DA_PLANILHA}</Text>
        <ScrollView style={{ marginTop: 14 }} contentContainerStyle={{ gap: 10 }}>
          {!resultado ? (
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <Botao label={linhas ? "Escolher outra planilha" : "Escolher a planilha"} onPress={escolherArquivo} testID="importar-veiculos-arquivo" />
              <Botao label="Baixar o modelo" onPress={() => downloadCSV(arrayToCSV(MODELO, COLUNAS as any), "modelo-veiculos-das-pecas.csv")} />
            </View>
          ) : null}
          {linhas && !resultado ? (
            <Text style={{ fontSize: 14, color: Colors.ink, fontWeight: "600" }} testID="importar-veiculos-previa">{textoDaPrevia(linhas.length, prontas)}</Text>
          ) : null}
          {linhas && !resultado && prontas < linhas.length
            ? linhas.filter((l) => !linhaProntaNaPrevia(l)).slice(0, 8).map((l) => (
              <Text key={l.linha} style={{ fontSize: 12, color: Colors.ink2 }}>{`Linha ${l.linha}: ${problemaNaPrevia(l)}`}</Text>
            ))
            : null}
          {resultado ? (
            <>
              <Text style={{ fontSize: 14, color: Colors.ink, fontWeight: "600" }} testID="importar-veiculos-resultado">
                {textoDoResultado(resultado.gravadas, resultado.pecas, resultado.puladas.length)}
              </Text>
              {resultado.ja_tinha ? (
                <Text style={{ fontSize: 12, color: Colors.ink3 }}>{resultado.ja_tinha === 1 ? "1 linha já estava na peça." : `${resultado.ja_tinha} linhas já estavam nas peças.`}</Text>
              ) : null}
              {resultado.puladas.slice(0, 8).map((p) => (
                <Text key={p.linha} style={{ fontSize: 12, color: Colors.ink2 }}>{`Linha ${p.linha}: ${p.motivo}`}</Text>
              ))}
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {resultado.puladas.length ? (
                  <Botao
                    label="Baixar as linhas puladas"
                    onPress={() => downloadCSV(arrayToCSV(resultado.puladas, [{ key: "linha", label: "Linha" }, { key: "motivo", label: "Motivo" }] as any), "linhas-puladas.csv")}
                  />
                ) : null}
                {resultado.gravadas > 0 && !desfeita ? <Botao label="Desfazer esta importação" onPress={desfazer} disabled={enviando} testID="importar-veiculos-desfazer" /> : null}
              </View>
            </>
          ) : null}
          {erro ? <Text style={{ fontSize: 12, color: Colors.red }} testID="importar-veiculos-erro">{erro}</Text> : null}
        </ScrollView>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
          <Botao label={resultado ? "Fechar" : "Cancelar"} onPress={onFechar} />
          {!resultado ? <Botao label={enviando ? "Importando…" : "Importar"} primario disabled={!linhas || prontas === 0 || enviando} onPress={importar} testID="importar-veiculos-confirmar" /> : null}
        </View>
      </View>
    </View>
  );
  if (Platform.OS === "web") return <WebPortal active>{tela}</WebPortal>;
  return <Modal visible transparent animationType="fade" onRequestClose={onFechar}>{tela}</Modal>;
}
