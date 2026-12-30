// ============================================================
// AURA. — Meu ano: a loja MEI contra o limite do ano (30/12/2026)
//
// Desenho: mockup F5-Sou-MEI (tela 5.5), com as peças do Painel no Vidro.
// Os números e o estado vêm prontos do servidor (hooks/useMeuAno); as palavras,
// de utils/meuAno. Avisos em violeta com o ponto que pulsa: nada de vermelho
// nem âmbar, e a cor sempre ao lado da palavra.
// ============================================================
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { CompanySwitcher } from "@/components/CompanySwitcher";
import { OlhoValores } from "@/components/OlhoValores";
import { toast } from "@/components/Toast";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Ponto, enche, sobe } from "@/components/painel-vidro/movimento";
import { Cartao, IconeNoTom, Linha, LinkTexto, Traco, numero } from "@/components/painel-vidro/pecas";
import { ICONE, TOM, cheia } from "@/components/painel-vidro/tons";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useMenuCurto, type MenuCurto } from "@/hooks/useMenuCurto";
import { useMeuAno } from "@/hooks/useMeuAno";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { useAuthStore } from "@/stores/auth";
import { useValoresOcultos } from "@/stores/valoresOcultos";
import { ROTA_NOTAS, SELO_DO_ANO, ariaDasBarras, barrasDoAno, nomesDoMenuCurto, telaDoAno, type EstadoDoAno, type TelaDoAno } from "@/utils/meuAno";

/** Dentro do limite: menta com o "certo". Nos outros: violeta com o ponto vivo. */
function SeloDoAno({ estado }: { estado: EstadoDoAno }) {
  const dentro = estado === "dentro";
  const c = TOM[dentro ? "bom" : "acao"];
  return (
    <View testID="meu-ano-selo" style={{
      flexDirection: "row", alignItems: "center", gap: 6, minHeight: 24, paddingHorizontal: 9, borderRadius: 12,
      backgroundColor: c.fundo, borderWidth: 1, borderColor: c.linha,
    }}>
      {dentro ? <Traco d={ICONE.certo} tam={12} cor={c.texto} traco={2.8} /> : <Ponto cor={c.cheio} tam={7} />}
      <Text style={tx(12, c.texto, "700", { lineHeight: 16, ...(WEB ? { whiteSpace: "nowrap" } : {}) })}>{SELO_DO_ANO[estado]}</Text>
    </View>
  );
}

function CartaoDoAno({ t, ocultos, celular }: { t: TelaDoAno; ocultos: boolean; celular: boolean }) {
  const { grafico: g, estado } = t;
  const barras = barrasDoAno(g.porMes);
  const altura = celular ? 84 : 132;
  return (
    <Cartao nivel="principal" celular={celular} entra={0.06} gap={10} rotulo="O ano contra o limite" testID="meu-ano-limite"
      style={[celular ? { padding: 18 } : { flexGrow: 1.7, flexShrink: 1, flexBasis: 520, padding: 24, gap: 14 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 10, rowGap: 6 }}>
        <Text style={numero(44, 48)} testID="meu-ano-pct">{t.pct}</Text>
        <Text style={tx(14.5, C.ink, "700", { lineHeight: 20 })}>do limite do ano</Text>
        {estado ? <SeloDoAno estado={estado} /> : null}
        {/* Só com os valores escondidos: sem ele, não haveria como voltar daqui. */}
        {ocultos ? <OlhoValores size={16} color={C.ink3} /> : null}
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: C.sw, overflow: "hidden" }}>
        {ocultos ? null : (
          <View testID="meu-ano-barra" style={[{ height: 10, borderRadius: 5, width: `${Math.min(100, Math.max(0, g.usadoPct))}%` }, cheia(estado === "dentro" ? "bom" : "acao"), enche(0.15)] as any} />
        )}
      </View>
      {t.mensagem ? <Text testID="meu-ano-mensagem" style={tx(13.5, C.ink2, "500", { lineHeight: 19 })}>{t.mensagem}</Text> : null}
      <View accessible accessibilityRole="image" accessibilityLabel={ocultos ? "Vendas do ano por mês, com os valores escondidos" : ariaDasBarras(g.ano, g.porMes)} testID="meu-ano-meses"
        style={{ flexDirection: "row", gap: celular ? 6 : 10, marginTop: 6 }}>
        {barras.map((b, i) => (
          <View key={i} style={{ flex: 1, alignItems: "center", gap: 6 }}>
            <View style={{ height: altura, alignSelf: "stretch", justifyContent: "flex-end" }}>
              <View style={[
                { height: (ocultos ? "8%" : `${b.altura}%`) as any, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
                !ocultos && b.vendeu ? cheia("bom") : { backgroundColor: C.sw },
                sobe(0.12 + i * 0.03),
              ]} />
            </View>
            <Text style={tx(10.5, i === g.mesAtual ? C.ink : C.ink3, i === g.mesAtual ? "700" : "500", { lineHeight: 14 })}>{b.letra}</Text>
          </View>
        ))}
      </View>
      <Text testID="meu-ano-frase" style={tx(14, C.ink, "500", { lineHeight: 20, ...(WEB ? { fontVariant: ["tabular-nums"] } : {}) })}>{t.frase}</Text>
    </Cartao>
  );
}

function LinhaDasNotas({ t, onAbrir, celular }: { t: TelaDoAno; onAbrir?: () => void; celular: boolean }) {
  const { titulo, pendentes } = t.notas;
  return (
    <Cartao nivel="principal" celular={celular} entra={0.12} style={{ padding: 14 }}>
      <Linha altura={56} onPress={onAbrir} testID="meu-ano-notas" rotulo={titulo + (pendentes ? ". " + pendentes : "") + ". Abrir as notas"}>
        <IconeNoTom d={ICONE.doc} tom="acao" lado={40} raio={14} tam={18} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={tx(14.5, C.ink, "700", { lineHeight: 20 })}>{titulo}</Text>
          {pendentes ? <Text testID="meu-ano-pendentes" style={tx(13, C.chipt, "600", { lineHeight: 18 })}>{pendentes}</Text> : null}
        </View>
      </Linha>
    </Cartao>
  );
}

/** Ligado: a porta de volta, como no mockup. Desligado: como deixar o menu curto. */
function EscolhaDoMenu({ menu, celular, visiveis }: { menu: MenuCurto; celular: boolean; visiveis: Set<string> }) {
  if (!menu.lojaMei || !visiveis.has("meu_ano")) return null;
  const mudar = async (ligar: boolean) => {
    if (!(await menu.mudar(ligar))) toast.error("Não deu para guardar o menu. Tente de novo.");
  };
  return (
    <View testID="meu-ano-menu" style={[{ paddingHorizontal: 4 }, animaRise(0.18)]}>
      <Text style={tx(13.5, C.ink3, "500", { lineHeight: 19 })}>
        {menu.ligado ? "A Aura completa continua disponível." : "O menu pode ficar só com " + nomesDoMenuCurto(visiveis) + "."}
      </Text>
      {menu.ligado
        ? <LinkTexto celular={celular} onPress={() => mudar(false)} testID="meu-ano-ver-tudo">Ver tudo</LinkTexto>
        : <LinkTexto celular={celular} onPress={() => mudar(true)} testID="meu-ano-menu-curto">Usar o menu curto</LinkTexto>}
    </View>
  );
}

/** No celular o fundo vai até a barra de baixo mesmo com pouco conteúdo (topo 52, barra curta 64, a de sempre 60). */
const telaCheia = (curto: boolean): any => ({ minHeight: `calc(100dvh - ${curto ? 116 : 112}px)` });

export function TelaMeuAno() {
  const { width } = useWindowDimensions();
  const celular = width <= LARGURA_CELULAR;
  const router = useRouter();
  const { ocultos } = useValoresOcultos();
  const visiveis = useVisibleModules();
  const lojas = useAuthStore((s: any) => s.availableCompanies);
  const { mei, carregando, tentarDeNovo } = useMeuAno();
  const menu = useMenuCurto();
  const t = telaDoAno(mei, ocultos);
  const verNotas = visiveis.has("nfe") ? () => router.push(ROTA_NOTAS as any) : undefined;

  return (
    <View style={[{ flex: 1, position: "relative" }, celular && WEB ? telaCheia(menu.ligado) : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={celular
          ? { padding: 16, paddingBottom: 24, gap: 14, width: "100%" }
          : { paddingTop: 22, paddingHorizontal: 32, paddingBottom: 44, gap: 20, maxWidth: 1160, alignSelf: "center", width: "100%" }}>
        {/* No menu curto não existe o "Mais", onde mora a troca de loja. */}
        {celular && menu.ligado && (lojas?.length || 0) > 1 ? <CompanySwitcher variant="mobile" /> : null}
        <View style={{ gap: 4 }}>
          <Meta tamanho={11} testID="meu-ano-meta">{t ? t.meta : "MEI"}</Meta>
          <TituloCfg tamanho={celular ? 38 : 46}>Meu ano</TituloCfg>
        </View>
        {t ? (
          <View style={celular ? { gap: 14 } : { flexDirection: "row", alignItems: "flex-start", gap: 20 }}>
            <CartaoDoAno t={t} ocultos={ocultos} celular={celular} />
            <View style={celular ? { gap: 14 } : { flexGrow: 1, flexShrink: 1, flexBasis: 300, gap: 14, minWidth: 0 }}>
              {verNotas || mei.mesAtual ? <LinhaDasNotas t={t} celular={celular} onAbrir={verNotas} /> : null}
              <EscolhaDoMenu menu={menu} celular={celular} visiveis={visiveis} />
            </View>
          </View>
        ) : (
          <>
            {carregando ? <Espera celular={celular} /> : (
              <Cartao nivel="principal" celular={celular} gap={4} testID="meu-ano-erro">
                <Text style={tx(14.5, C.ink, "700", { lineHeight: 20 })}>Não deu para carregar o seu ano.</Text>
                <LinkTexto celular={celular} onPress={tentarDeNovo} testID="meu-ano-tentar">Tentar de novo</LinkTexto>
              </Cartao>
            )}
            {/* Sem os números, a volta para o menu inteiro continua aqui. */}
            <EscolhaDoMenu menu={menu} celular={celular} visiveis={visiveis} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Espera({ celular }: { celular: boolean }) {
  return (
    <Cartao nivel="principal" celular={celular} gap={12} testID="meu-ano-espera" rotulo="Carregando">
      <View style={{ width: 200, height: 40, borderRadius: 12, backgroundColor: C.line }} />
      <View style={{ height: 10, borderRadius: 5, backgroundColor: C.line }} />
      <View style={{ height: celular ? 104 : 152, borderRadius: 12, backgroundColor: C.line }} />
    </Cartao>
  );
}
