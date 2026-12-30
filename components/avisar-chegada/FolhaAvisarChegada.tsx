// ============================================================
// AURA. — "Avisar quando chegar" (tela 5.6, 30/12/2026)
//
// Quem pediu + o tamanho que acabou → Anotar. Serve ao Estoque e ao Caixa:
// quem abre diz a loja, o produto e, se já souber, a variação e a pessoa.
//
// Quem já está na lista daquele tamanho pode sair dela aqui mesmo. Tamanho com
// peça no estoque aparece, mas não se anota (o servidor também recusa).
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { ResponsiveSheet, SHEET_NARROW_BP } from "@/components/ResponsiveSheet";
import { QuickCustomerModal } from "@/components/QuickCustomerModal";
import { Skeleton } from "@/components/Skeleton";
import { toast } from "@/components/Toast";
import { C, WEB, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { IconeNoTom } from "@/components/painel-vidro/pecas";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { AVISAR_CHEGADA_KEY, useFolhaDoProduto } from "@/hooks/useAvisarChegada";
import { useCustomers } from "@/hooks/useCustomers";
import { avisarChegadaApi } from "@/services/avisarChegadaApi";
import { FOLHA, fraseDeAnotar, nomesCurtos, rotuloDaPeca } from "./frases";
import { BotaoCheio, Grupo, SINO, TituloH2 } from "./pecas";

type Pessoa = { id: string; name: string; phone?: string };
type Props = {
  companyId: string;
  produtoId: string;
  /** A variação que já estava escolhida (Caixa). */
  variacaoId?: string | null;
  /** Quem já estava escolhido (Caixa). */
  pessoa?: Pessoa | null;
  onFechar: () => void;
};

const A_VISTA = 3;
const ACHADOS = 6;
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function FolhaAvisarChegada({ companyId, produtoId, variacaoId, pessoa: deFora, onFechar }: Props) {
  useCfgBase();
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const estreita = width < SHEET_NARROW_BP;
  const folha = useFolhaDoProduto(companyId, produtoId);
  const moda = useFrenteDeModa();
  const { customers } = useCustomers({ sort: "recent" });
  const dados = folha.data;

  const [pessoa, setPessoa] = useState<Pessoa | null>(deFora || null);
  const [escolhido, setEscolhido] = useState<string | null | undefined>(variacaoId || undefined);
  const [busca, setBusca] = useState<string | null>(null);
  const [cadastrando, setCadastrando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  // O primeiro tamanho que acabou já vem escolhido.
  useEffect(() => {
    if (!dados || escolhido !== undefined) return;
    const t = dados.tamanhos.find((x) => !x.tem_peca) || (dados.tamanhos.length === 1 ? dados.tamanhos[0] : null);
    if (t) setEscolhido(t.variant_id);
  }, [dados, escolhido]);

  const aVista = useMemo(() => {
    const tres = (customers as Pessoa[]).slice(0, A_VISTA);
    return pessoa && !tres.some((c) => c.id === pessoa.id) ? [pessoa, ...tres.slice(0, A_VISTA - 1)] : tres;
  }, [customers, pessoa]);
  const nomes = useMemo(() => nomesCurtos(aVista), [aVista]);
  const achados = useMemo(() => {
    const t = semAcento((busca || "").trim());
    if (!t) return [];
    const digitos = t.replace(/\D/g, "");
    return (customers as Pessoa[]).filter((c) => semAcento(c.name).includes(t) || (digitos.length >= 3 && String(c.phone || "").replace(/\D/g, "").includes(digitos))).slice(0, ACHADOS);
  }, [customers, busca]);

  const tamanho = dados?.tamanhos.find((t) => t.variant_id === escolhido) || null;
  const temVariacao = !!dados && dados.tamanhos.some((t) => t.variant_id);
  const nome = pessoa ? nomes.get(pessoa.id) || pessoa.name : "";
  const jaEsta = pessoa && tamanho ? dados?.esperando.find((e) => e.customer_id === pessoa.id && e.variant_id === tamanho.variant_id) : undefined;
  const rotuloDoGrupo = !dados ? "" : dados.tamanhos.every((t) => t.cor && !t.tamanho) ? FOLHA.cor : dados.tamanhos.some((t) => t.cor) ? FOLHA.corETamanho : FOLHA.tamanho;

  const frase = !dados ? "" : !tamanho ? FOLHA.escolha[rotuloDoGrupo]
    : tamanho.tem_peca ? FOLHA.temPeca(moda)
      : !pessoa ? FOLHA.escolhaPessoa
        : jaEsta ? FOLHA.jaEsta(nome)
          : fraseDeAnotar({ nome: dados.produto.nome, tamanho: tamanho.tamanho, cor: tamanho.cor, rotulo: tamanho.rotulo }, nome);

  function escolher(p: Pessoa) { setPessoa(p); setBusca(null); }
  async function gravar(acao: () => Promise<unknown>, deu: string) {
    if (ocupado) return;
    setOcupado(true);
    try {
      await acao();
      qc.invalidateQueries({ queryKey: [AVISAR_CHEGADA_KEY] });
      toast.success(deu);
      onFechar();
    } catch (e: any) {
      toast.error(e?.data?.error || FOLHA.naoAbriu);
      folha.refetch();
      setOcupado(false);
    }
  }
  const anotar = () => gravar(() => avisarChegadaApi.anotar(companyId, { product_id: produtoId, variant_id: tamanho!.variant_id, customer_id: pessoa!.id }), FOLHA.anotou(nome));
  const tirar = () => gravar(() => avisarChegadaApi.tirar(companyId, jaEsta!.id), FOLHA.tirou);

  const placa = { ...superficie("solid", 24), overflow: "hidden" as const };
  return (
    <>
      <ResponsiveSheet visible={!cadastrando} onClose={onFechar} maxWidth={440} dataSet={{ cfgRoot: "1" }}
        sheetStyle={estreita ? { ...placa, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomWidth: 1, width: "auto", margin: 8 } : placa}>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: estreita ? 12 : 18, paddingBottom: 18, gap: 12 }} keyboardShouldPersistTaps="handled">
          <View testID="avisar-chegada-folha" accessibilityLabel={FOLHA.titulo} {...(WEB ? ({ role: "dialog" } as any) : null)} style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <IconeNoTom d={SINO} tom="acao" lado={40} raio={14} tam={18} />
              <TituloH2>{FOLHA.titulo}</TituloH2>
            </View>

            {folha.isError ? (
              <View style={{ gap: 12, alignItems: "flex-start" }}>
                <Text style={tx(13.5, C.ink2, "400", { lineHeight: 20 })}>{(folha.error as any)?.data?.error || FOLHA.naoAbriu}</Text>
                <Pilula onPress={() => folha.refetch()}>{FOLHA.tentar}</Pilula>
              </View>
            ) : !dados ? (
              <View testID="avisar-chegada-carregando" style={{ gap: 12 }}><Skeleton width="100%" height={70} /><Skeleton width="100%" height={70} /></View>
            ) : (
              <>
                <Grupo rotulo={FOLHA.quem}>
                  {aVista.map((c) => (
                    <Pilula key={c.id} on={pessoa?.id === c.id} onPress={() => escolher(c)} testID={"avisar-chegada-pessoa-" + c.id} label={c.name}
                      extra={{ "aria-pressed": pessoa?.id === c.id }} estilo={{ maxWidth: "100%" }}>{nomes.get(c.id) || c.name}</Pilula>
                  ))}
                  <Pilula on={busca !== null} onPress={() => setBusca(busca === null ? "" : null)} testID="avisar-chegada-outro" extra={{ "aria-expanded": busca !== null }}>{FOLHA.outro}</Pilula>
                </Grupo>
                {busca !== null ? (
                  <View style={{ gap: 8 }}>
                    <TextInput value={busca} onChangeText={setBusca} autoFocus placeholder={FOLHA.buscar} placeholderTextColor={C.ink3} accessibilityLabel={FOLHA.buscar} testID="avisar-chegada-busca"
                      style={[tx(16, C.ink, "600", { lineHeight: 22 }), { minHeight: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.fldb, backgroundColor: C.fld }]} />
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      {achados.map((c) => <Pilula key={c.id} onPress={() => escolher(c)} testID={"avisar-chegada-achado-" + c.id} estilo={{ maxWidth: "100%" }}>{c.name}</Pilula>)}
                      <Pilula onPress={() => setCadastrando(true)} testID="avisar-chegada-cadastrar" cor={C.acc}>{FOLHA.cadastrar}</Pilula>
                    </View>
                    {busca.trim() && !achados.length ? <Text style={tx(13, C.ink3)}>{FOLHA.ninguem}</Text> : null}
                  </View>
                ) : null}
                {temVariacao ? (
                  <Grupo rotulo={rotuloDoGrupo}>
                    {dados.tamanhos.map((t) => {
                      const on = t.variant_id === escolhido;
                      const poucos = dados.tamanhos.length <= 5 && rotuloDoGrupo === FOLHA.tamanho;
                      return (
                        <Pilula key={t.variant_id} on={on} onPress={() => setEscolhido(t.variant_id)} testID={"avisar-chegada-tamanho-" + t.variant_id} extra={{ "aria-pressed": on }}
                          estilo={poucos ? { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 44, paddingHorizontal: 6 } : { maxWidth: "100%" }}>{rotuloDaPeca(t)}</Pilula>
                      );
                    })}
                  </Grupo>
                ) : null}
                <Text testID="avisar-chegada-frase" accessibilityLiveRegion="polite" style={tx(13.5, C.ink2, "400", { lineHeight: 20 })}>{frase}</Text>
                {jaEsta ? <Pilula onPress={tirar} disabled={ocupado} testID="avisar-chegada-tirar" estilo={{ minHeight: 54 }}>{FOLHA.tirar}</Pilula>
                  : <BotaoCheio onPress={anotar} desligado={!pessoa || !tamanho || tamanho.tem_peca} ocupado={ocupado} testID="avisar-chegada-anotar">{FOLHA.anotar}</BotaoCheio>}
              </>
            )}
          </View>
        </ScrollView>
      </ResponsiveSheet>
      {cadastrando ? (
        <QuickCustomerModal visible onClose={() => setCadastrando(false)}
          onCustomerCreated={(c) => { escolher(c); setCadastrando(false); }} />
      ) : null}
    </>
  );
}
