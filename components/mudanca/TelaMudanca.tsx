// ============================================================
// AURA. — A sua mudança chegou (30/12/2026, F3-Mudanca-chegou)
//
// O que veio do outro sistema, em números, e um passo por vez. Loja sem carnê
// não vê o bloco de carnês; quem não cuida de uma parte não vê o número dela.
// ============================================================
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { metaDaEstreia } from "@/components/estreia/regras";
import { BotaoCheio, CartaoLuz, D, Fundo, IconeQuadrado, LinkVioleta, PilulaComIcone, cartaoDeVidro, useTela } from "@/components/manda-foto/pecas";
import { Meta, TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import type { Mudanca, RespostaDeDesfazer, SituacaoDoCrediario, TipoDeCadastro } from "@/services/mudancaApi";
import {
  MOD_MUDANCA_CADASTROS, MOD_MUDANCA_CARNES, PALAVRA, ROTA_MUDANCA_CARNES, TEXTOS_MUDANCA as T, cadastros, caminhoDaRecusa, milhar, naLoja, oQueFalta, quantos, rotaDosCadastros, textoDaChegada,
} from "@/utils/mudanca";
import { FolhaDesfazer, textoDesfeita } from "./FolhaDesfazer";
import { CAIXA, PESSOAS, Parou, SETA_VAI, numeros } from "./pecas";
import { useDepoisDeMudar } from "./useMudanca";

const ICONE: Record<TipoDeCadastro, string> = { produto: CAIXA, cliente: PESSOAS };
const h2 = tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36 });

export function TelaMudanca({ companyId, loja, mudanca: m, crediario, onDesfeita }: {
  companyId: string; loja: string; mudanca: Mudanca; crediario: SituacaoDoCrediario | null; onDesfeita: (texto: string) => void;
}) {
  const router = useRouter();
  const { celular, largura } = useTela();
  const visiveis = useVisibleModules();
  const mudou = useDepoisDeMudar(companyId);
  const [desfazendo, setDesfazendo] = useState(false);
  const ir = (rota: string) => router.push(rota as any);
  const aberta = m.situacao === "pronta";
  const falta = oQueFalta(m, crediario);

  const verCarnes = visiveis.has(MOD_MUDANCA_CARNES);
  const verCadastros = visiveis.has(MOD_MUDANCA_CADASTROS);
  const tipos = (["produto", "cliente"] as const).filter((t) => verCadastros && cadastros(m, t)?.total);
  const carnes = verCarnes && m.carnes?.total ? m.carnes : null;
  const semCrediario = !!carnes?.faltam && !!crediario && !crediario.pode;
  const saida = semCrediario ? caminhoDaRecusa(crediario!.code, visiveis.has("configuracoes")) : null;
  // Os carnês chamam primeiro; se ainda não dá para eles entrarem, o que dá.
  const proximo = carnes?.faltam && !semCrediario ? "carne" : tipos.find((t) => falta.some((f) => f.tipo === t)) || (carnes?.faltam ? "carne" : null);

  const cartaoDosCarnes = carnes?.faltam ? (
    <Cartao forte={proximo === "carne"} testID="mudanca-carnes">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconeQuadrado d={D.nota} tom="acao" lado={44} raio={15} tam={20} />
        <Text accessibilityRole="header" style={[h2, { flex: 1, minWidth: 0 }]}>{quantos(carnes.faltam, "carnê em aberto", "carnês em aberto")}</Text>
      </View>
      <Text style={tx(15.5, C.ink, "400", { lineHeight: 22.5 })}>{semCrediario ? crediario!.motivo + (saida ? "" : " " + T.quemConfigura) : T.umPorUm}</Text>
      {semCrediario ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {saida ? <PilulaComIcone onPress={() => ir(saida.rota)} testID="mudanca-resolver-crediario">{saida.texto}</PilulaComIcone> : null}
          <PilulaComIcone d={D.nota} onPress={() => ir(ROTA_MUDANCA_CARNES)} testID="mudanca-ver-carnes">{T.verCarnes}</PilulaComIcone>
        </View>
      ) : <BotaoCheio estica={celular} d={SETA_VAI} onPress={() => ir(ROTA_MUDANCA_CARNES)} testID="mudanca-conferir-carnes">{T.conferirCarnes}</BotaoCheio>}
    </Cartao>
  ) : null;

  const cartaoDoCadastro = proximo && proximo !== "carne" ? (
    <Cartao forte testID={"mudanca-falta-" + proximo}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconeQuadrado d={ICONE[proximo]} tom="acao" lado={44} raio={15} tam={20} />
        <Text accessibilityRole="header" style={[h2, { flex: 1, minWidth: 0 }]}>{quantos(cadastros(m, proximo)!.faltam, PALAVRA[proximo].um, PALAVRA[proximo].varios) + " para trazer"}</Text>
      </View>
      <Text style={tx(15.5, C.ink, "400", { lineHeight: 22.5 })}>{T.olheELeve}</Text>
      <BotaoCheio estica={celular} d={SETA_VAI} onPress={() => ir(rotaDosCadastros(proximo))} testID="mudanca-conferir-cadastros">{proximo === "produto" ? T.conferirProdutos : T.conferirClientes}</BotaoCheio>
    </Cartao>
  ) : null;

  if (!tipos.length && !carnes) return <Parou erro={{ texto: "O seu acesso não inclui o que veio nesta importação.", fim: true, code: "SEM_PERMISSAO" }} />;
  const pulados = carnes && !carnes.faltam && carnes.pulados ? carnes.pulados : 0;
  return (
    <Fundo celular={celular}>
      <ScrollView testID="tela-mudanca" style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, width: "100%", maxWidth: 760, alignSelf: "center", paddingTop: celular ? 16 : 40, paddingHorizontal: 16, paddingBottom: 20, gap: 14 }}>
        <Meta tamanho={11}>{metaDaEstreia({ loja, hoje: hojeEmSaoPaulo(), celular: largura < 768 })}</Meta>
        <View style={[{ gap: 10 }, animaRise(0)]}>
          <TituloCfg tamanho={celular ? 38 : 52} testID="mudanca-titulo">{aberta ? T.pronta : T.concluida}</TituloCfg>
          <Text testID="mudanca-texto" style={tx(15.5, C.ink2, "400", { lineHeight: 22.5 })}>{aberta ? textoDaChegada(m) : T.concluidaApoio}</Text>
        </View>
        {tipos.length ? (
          <View style={{ flexDirection: "row", alignItems: "stretch", gap: 12 }}>
            {tipos.map((t) => {
              const c = cadastros(m, t)!;
              const dentro = naLoja(c);
              return (
                <View key={t} testID={"mudanca-total-" + t} style={[cartaoDeVidro, { flex: 1, minWidth: 0, padding: 14, gap: 8 }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <IconeQuadrado d={ICONE[t]} tom="neutro" lado={36} raio={12} tam={16} />
                    <Text style={tx(13, C.ink3, "400", { flexShrink: 1 })}>{c.total === 1 ? PALAVRA[t].um : PALAVRA[t].varios}</Text>
                  </View>
                  <Text style={tx(30, C.ink, "800", { letterSpacing: -0.9, lineHeight: 36, ...numeros })}>{milhar(c.total)}</Text>
                  {dentro ? <Text style={tx(12.5, C.ink3, "600", numeros)}>{c.faltam ? milhar(dentro) + " na loja" : "tudo na loja"}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : null}
        {proximo === "carne" ? cartaoDosCarnes : <>{cartaoDoCadastro}{cartaoDosCarnes}</>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {tipos.filter((t) => t !== proximo).map((t) => (
            <PilulaComIcone key={t} d={ICONE[t]} onPress={() => ir(rotaDosCadastros(t))} testID={"mudanca-ver-" + t}>{t === "produto" ? T.verProdutos : T.verClientes}</PilulaComIcone>
          ))}
          {pulados ? <PilulaComIcone d={D.nota} onPress={() => ir(ROTA_MUDANCA_CARNES + "?ver=pulados")} testID="mudanca-pulados">{quantos(pulados, "carnê pulado", "carnês pulados")}</PilulaComIcone> : null}
        </View>
        <View style={{ marginTop: "auto", alignItems: "center", gap: 2 }}>
          {aberta ? <Text style={tx(14, C.ink2, "600", { lineHeight: 20, textAlign: "center" })}>{T.nadaEntra}</Text> : null}
          <LinkVioleta onPress={() => setDesfazendo(true)} testID="mudanca-desfazer">{T.desfazer}</LinkVioleta>
        </View>
      </ScrollView>
      {desfazendo ? (
        <FolhaDesfazer companyId={companyId} mudanca={m} onFechar={() => { setDesfazendo(false); mudou(); }}
          onDesfeita={(r: RespostaDeDesfazer) => { setDesfazendo(false); onDesfeita(textoDesfeita(r)); mudou(); }} />
      ) : null}
    </Fundo>
  );
}

function Cartao({ forte, children, testID }: { forte?: boolean; children: any; testID: string }) {
  return forte
    ? <CartaoLuz forte testID={testID}>{children}</CartaoLuz>
    : <View testID={testID} style={[cartaoDeVidro, { borderRadius: 20, padding: 18, gap: 12 }]}>{children}</View>;
}

/** Depois de desfazer: a mudança não existe mais, e a tela diz o que saiu. */
export function TelaDesfeita({ texto }: { texto: string }) {
  const router = useRouter();
  const { celular } = useTela();
  return (
    <Fundo celular={celular}>
      <View testID="mudanca-desfeita" style={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: 16, paddingTop: celular ? 32 : 56, gap: 14 }}>
        <TituloCfg tamanho={celular ? 34 : 46}>Importação desfeita</TituloCfg>
        <Text style={tx(15.5, C.ink2, "400", { lineHeight: 22.5 })}>{texto}</Text>
        <PilulaComIcone onPress={() => router.replace("/" as any)} testID="mudanca-ao-painel">{T.irAoPainel}</PilulaComIcone>
      </View>
    </Fundo>
  );
}
