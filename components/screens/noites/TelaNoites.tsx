// ============================================================
// Noites com música ao vivo (Adegas e Bares, fase 3, 16/12/2026)
//
// Visual: tela 5 do mockup aprovado ("Aura Adegas e Bares"). Topo com
// "Copiar agenda para o WhatsApp" e "Nova noite"; à esquerda as próximas
// noites (data em destaque, atração, hora, couvert, cachê; a próxima com a
// borda âmbar); à direita "Como foi a [dia], [data] · [atração]" da última
// noite que já acabou: saldo grande, a frase e as linhas do quadro.
//
// Tocar numa noite abre a edição (com "Cancelar noite"). Todos os botões
// ficam à vista: nada de mostrar só no hover, que não existe no toque.
//
// A tela segue a loja ativa (multi-CNPJ: a rota pede a loja no consolidado).
// Sem as rotas no backend (404), um aviso curto no lugar da lista e do
// resultado; a tela não quebra.
//
// O selo "Ao vivo" no Salão é o passo 2 do contrato, depois da fase 1.
// ============================================================
import React, { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { toast } from "@/components/Toast";
import { copyText } from "@/utils/clipboard";
import { useGravarNoite, useListaDeNoites, useResultadoDaNoite } from "@/hooks/useNoites";
import {
  fraseDoSaldo, toastDoCancelamento, linhaDaNoite, linhasDoResultado, num, quadradoDaData, saldoGrande, separarNoites, textoDaAgenda, tituloDoResultado,
  type Noite, type NoiteParaGravar,
} from "@/utils/noites";
import { C, ESCURO, WEB, estiloSpot, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { BotaoDaNoite, FormularioDaNoite } from "./FormularioDaNoite";

// Âmbar do mockup (--amber) e o equivalente legível no claro.
const AMBAR = ESCURO ? "#ffc36b" : "#b45309";
// Verde do saldo (--ok) e vermelho quando o couvert não pagou (--late).
const SALDO_POSITIVO = ESCURO ? "#6ee7a8" : "#047857";
const SALDO_NEGATIVO = ESCURO ? "#ff8a8a" : "#b91c1c";

export const AVISO_SEM_ROTA = "As Noites ainda estão chegando nesta conta. Assim que estiverem no ar, a agenda aparece aqui.";
export const AVISO_PLANO = "As Noites fazem parte do plano Negócio.";
export const AVISO_COMANDA = "As Noites usam a comanda do Caixa. Ligue a comanda em Configurações para marcar a agenda.";

function Rotulo({ children, style }: { children: React.ReactNode; style?: any }) {
  // .hd do mockup: 12px, 700, caixa alta, espaçado, --ink3
  return <Text style={[tx(12, C.ink3, "700", { letterSpacing: 0.96, textTransform: "uppercase" }), style]}>{children}</Text>;
}

function CartaoDaNoite({ n, destaque, aoAbrir }: { n: Noite; destaque: boolean; aoAbrir: (n: Noite) => void }) {
  const q = quadradoDaData(n.data);
  return (
    <Pressable
      testID={"noite-" + n.id}
      accessibilityRole="button"
      accessibilityLabel={"Editar a noite de " + q.dia + " " + q.semana + ", " + n.atracao}
      onPress={() => aoAbrir(n)}
      style={({ hovered }: any) => [
        superficie("dry", 16),
        {
          flexDirection: "row", gap: 14, alignItems: "center", padding: 14, marginBottom: 12,
          ...(destaque ? { borderColor: AMBAR } : null),
          ...(hovered && !destaque ? { borderColor: C.selb } : null),
        },
      ]}
    >
      <View style={{ width: 58, alignItems: "center" }}>
        <Text style={tx(24, C.ink, "800", { lineHeight: 24, fontVariant: ["tabular-nums"] })}>{q.dia}</Text>
        <Text style={tx(11, C.ink3, "600", { letterSpacing: 1.3, marginTop: 5 })}>{q.semana}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={tx(15, C.ink, "700")}>{n.atracao}</Text>
        <Text numberOfLines={2} style={tx(13, C.ink2, "400", { marginTop: 1, fontVariant: ["tabular-nums"] })}>{linhaDaNoite(n)}</Text>
      </View>
    </Pressable>
  );
}

function QuadroDoResultado({ companyId, ultima, compacto }: { companyId: string; ultima: Noite | null; compacto: boolean }) {
  const leitura = useResultadoDaNoite(companyId, ultima ? ultima.id : null);
  const caixa = [superficie("solid", 20), { padding: compacto ? 18 : 26, paddingTop: compacto ? 18 : 22 }];

  if (!ultima) {
    return (
      <View testID="noite-resultado-vazio" style={caixa}>
        <Rotulo>Como foi</Rotulo>
        <Text style={tx(15, C.ink2, "400", { marginTop: 10 })}>O resultado aparece aqui na manhã seguinte à primeira noite.</Text>
      </View>
    );
  }
  if (leitura.isLoading) {
    return <View style={[...caixa, { alignItems: "center" }]}><ActivityIndicator color={C.acc} /></View>;
  }
  if (leitura.isError || !leitura.data || leitura.data.semRota || !leitura.data.resultado) {
    return (
      <View testID="noite-resultado-falhou" style={caixa}>
        <Rotulo>{tituloDoResultado(ultima)}</Rotulo>
        <Text style={tx(15, C.ink2, "400", { marginTop: 10 })}>
          {leitura.data && leitura.data.semRota ? AVISO_SEM_ROTA : "Não deu para carregar o resultado agora."}
        </Text>
        {leitura.isError ? (
          <View style={{ marginTop: 12, flexDirection: "row" }}>
            <BotaoDaNoite onPress={() => { void leitura.refetch(); }} testID="noite-resultado-tentar">Tentar de novo</BotaoDaNoite>
          </View>
        ) : null}
      </View>
    );
  }

  const r = { ...leitura.data.resultado, noite: leitura.data.resultado.noite || ultima };
  const positivo = Math.round(num(r.saldo) * 100) >= 0;
  const linhas = linhasDoResultado(r);
  return (
    <View testID="noite-resultado" style={caixa}>
      <Rotulo>{tituloDoResultado(r.noite)}</Rotulo>
      <Text testID="noite-saldo" style={tx(compacto ? 38 : 46, positivo ? SALDO_POSITIVO : SALDO_NEGATIVO, "800", { letterSpacing: -1.6, lineHeight: compacto ? 44 : 52, marginTop: 18, fontVariant: ["tabular-nums"] })}>
        {saldoGrande(r.saldo)}
      </Text>
      <Text testID="noite-frase" style={tx(16, C.ink2, "400", { marginBottom: 12 })}>{fraseDoSaldo(r)}</Text>
      {linhas.map((l, i) => (
        <View
          key={l.chave}
          testID={"noite-linha-" + l.chave}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderBottomWidth: i === linhas.length - 1 ? 0 : 1, borderBottomColor: C.line }}
        >
          <Text style={tx(compacto ? 15 : 17, C.ink2, "400", { flex: 1 })}>{l.rotulo}</Text>
          <Text style={tx(compacto ? 15 : 17, C.ink, "700", { fontVariant: ["tabular-nums"], whiteSpace: "nowrap" })}>{l.valor}</Text>
        </View>
      ))}
    </View>
  );
}

function mensagemDoErro(e: unknown): string {
  const m = e && (e as any).message;
  return typeof m === "string" && m ? m : "Não deu para salvar agora. Tente de novo.";
}

export function TelaNoites({ agora }: { agora?: number } = {}) {
  useCfgBase();
  const { width } = useWindowDimensions();
  const [largura, setLargura] = useState<number | null>(null);
  const compacto = (largura ?? (width <= 768 ? width : width - 240)) < 820;
  const company = useAuthStore((s: any) => s.company);
  const companyId: string | null = company && company.id ? String(company.id) : null;

  const lista = useListaDeNoites(companyId, agora);
  const { salvar, cancelar } = useGravarNoite(companyId);
  const { proximas, ultima } = useMemo(() => separarNoites(lista.data ? lista.data.noites : [], agora), [lista.data, agora]);
  const semRota = !!(lista.data && lista.data.semRota);
  const bloqueio = lista.data ? lista.data.bloqueio || null : null;

  const [form, setForm] = useState<{ aberto: boolean; noite: Noite | null }>({ aberto: false, noite: null });
  const [erroDoServidor, setErroDoServidor] = useState<string | null>(null);

  function abrir(noite: Noite | null) {
    setErroDoServidor(null);
    setForm({ aberto: true, noite });
  }
  function fechar() { setForm({ aberto: false, noite: null }); }

  async function aoSalvar(corpo: NoiteParaGravar) {
    setErroDoServidor(null);
    try {
      await salvar.mutateAsync({ id: form.noite ? form.noite.id : null, corpo });
      fechar();
      toast.success(form.noite ? "Noite atualizada." : "Noite marcada.");
    } catch (e) {
      setErroDoServidor(mensagemDoErro(e));
    }
  }
  async function aoCancelarNoite(n: Noite) {
    setErroDoServidor(null);
    try {
      const r = await cancelar.mutateAsync(n.id);
      fechar();
      toast.success(toastDoCancelamento(r));
    } catch (e) {
      setErroDoServidor(mensagemDoErro(e));
    }
  }
  function copiarAgenda() {
    const texto = textoDaAgenda(proximas);
    if (!texto) { toast.info("Nenhuma noite marcada para copiar."); return; }
    copyText(texto, "Agenda copiada. É só colar no WhatsApp.");
  }

  const carregando = !!companyId && lista.isLoading;
  const botoesDesligados = semRota || !!bloqueio || carregando;

  return (
    <ScrollView testID="noites" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ flexGrow: 1 }} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : {})}>
      <View
        onLayout={(e: any) => { const w = Math.round(e?.nativeEvent?.layout?.width || 0); if (w > 0 && w !== largura) setLargura(w); }}
        style={{ flexGrow: 1, width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: compacto ? 16 : 28, paddingTop: compacto ? 22 : 24, paddingBottom: 48 }}
      >
        {WEB ? (
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, overflow: "hidden", pointerEvents: "none" } as any}>
            <View style={estiloSpot({ left: "-15%", top: -160, width: 900, height: 620 })} />
          </View>
        ) : null}

        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <TituloCfg tamanho={32} testID="noites-titulo">Noites</TituloCfg>
          <View style={{ flex: 1 }} />
          <BotaoDaNoite onPress={copiarAgenda} desligado={botoesDesligados} testID="noites-copiar">Copiar agenda para o WhatsApp</BotaoDaNoite>
          <BotaoDaNoite primario onPress={() => abrir(null)} desligado={botoesDesligados} testID="noites-nova">Nova noite</BotaoDaNoite>
        </View>

        {carregando ? (
          <View style={{ paddingVertical: 48, alignItems: "center" }}><ActivityIndicator color={C.acc} /></View>
        ) : semRota || bloqueio ? (
          <View testID={semRota ? "noites-sem-rota" : "noites-bloqueio-" + bloqueio} style={[superficie("dry", 16), { marginTop: 18, padding: 18 }]}>
            <Text style={tx(15, C.ink2, "400")}>{semRota ? AVISO_SEM_ROTA : bloqueio === "plano" ? AVISO_PLANO : AVISO_COMANDA}</Text>
          </View>
        ) : lista.isError ? (
          <View testID="noites-falhou" style={[superficie("dry", 16), { marginTop: 18, padding: 18, gap: 12 }]}>
            <Text style={tx(15, C.ink2, "400")}>Não deu para carregar as noites agora.</Text>
            <View style={{ flexDirection: "row" }}>
              <BotaoDaNoite onPress={() => { void lista.refetch(); }} testID="noites-tentar">Tentar de novo</BotaoDaNoite>
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: compacto ? "column" : "row", gap: 18, marginTop: 18, alignItems: "flex-start" }}>
            <View style={{ width: compacto ? "100%" : 400, flexShrink: 0 }}>
              <Rotulo style={{ marginBottom: 10 }}>Próximas</Rotulo>
              {proximas.length === 0 ? (
                <View testID="noites-vazio" style={[superficie("dry", 16), { padding: 16 }]}>
                  <Text style={tx(14, C.ink2, "400")}>Nenhuma noite marcada. Toque em Nova noite para pôr a primeira na agenda.</Text>
                </View>
              ) : (
                proximas.map((n, i) => <CartaoDaNoite key={n.id} n={n} destaque={i === 0} aoAbrir={abrir} />)
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0, width: compacto ? "100%" : undefined }}>
              {companyId ? <QuadroDoResultado companyId={companyId} ultima={ultima} compacto={compacto} /> : null}
            </View>
          </View>
        )}
      </View>

      <FormularioDaNoite
        aberto={form.aberto}
        noite={form.noite}
        salvando={salvar.isPending}
        cancelando={cancelar.isPending}
        erroDoServidor={erroDoServidor}
        aoSalvar={(c) => { void aoSalvar(c); }}
        aoCancelarNoite={(n) => { void aoCancelarNoite(n); }}
        aoFechar={fechar}
      />
    </ScrollView>
  );
}
