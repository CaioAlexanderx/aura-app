// ============================================================
// AURA. — "Cole a lista aqui" (1.6b, 30/12/2026)
//
// O texto do campo é a única verdade: a prévia lê dele e escreve nele, e é
// ele inteiro que vai para a equipe montar as peças. Linha que o aparelho não
// entendeu aparece para corrigir e não impede o envio.
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { TituloCfg } from "@/components/screens/configuracoes/casca/cfgUi";
import { C, SANS, WEB, animaRise, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { BotaoCheio, CartaoLuz, D, IconeQuadrado, Marca, PilulaComIcone, TelaComVolta, TextInput, cartaoDeVidro, estiloDoCampo, letraDoCampo, useTela } from "@/components/manda-foto/pecas";
import { comLote } from "@/components/manda-foto/TelaMandarFoto";
import { chaveMandaFoto } from "@/components/manda-foto/useMandaFoto";
import { LISTA_MAX, ROTA_ENTRADA_CHATGPT, TEXTOS_LISTA, TEXTOS_LISTA_DIGITADA } from "@/constants/entradaChatgpt";
import { mandaFotoApi, type LoteMandaFoto, type SituacaoMandaFoto } from "@/services/mandaFotoApi";
import { falhaDaLista, juntarColado, temPeca } from "@/utils/entradaChatgpt";
import { lerLista } from "@/utils/lerLista";
import { prazoEmPalavras, textoFicamProntos, textoRecebemos } from "@/utils/mandaFoto";
import { DESENHO } from "./pecas";
import { PreviaDaLista } from "./PreviaDaLista";

type Textos = typeof TEXTOS_LISTA | typeof TEXTOS_LISTA_DIGITADA;

export function TelaColarLista({ companyId, situacao, doEstoque }: { companyId: string; situacao: SituacaoMandaFoto; doEstoque?: boolean }) {
  const T: Textos = doEstoque ? TEXTOS_LISTA_DIGITADA : TEXTOS_LISTA;
  const router = useRouter();
  const qc = useQueryClient();
  const { celular } = useTela();
  const campo = useRef<any>(null);
  const [texto, setTexto] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recebida, setRecebida] = useState<LoteMandaFoto | null>(null);
  const lida = useMemo(() => lerLista(texto), [texto]);
  const prazo = prazoEmPalavras(situacao.prazo_se_mandar_agora);

  const mudar = (t: string) => { setTexto(t); setAviso(null); };
  const voltar = () => { if (router.canGoBack?.()) router.back(); else router.replace((doEstoque ? "/estoque" : ROTA_ENTRADA_CHATGPT) as any); };
  const parar = (recado: string) => { setAviso(recado); campo.current?.focus?.(); };

  async function colar() {
    try {
      const novo = await (navigator as any).clipboard.readText();
      if (!String(novo || "").trim()) return parar(T.coleNoCampo);
      mudar(juntarColado(texto, novo));
    } catch { parar(T.coleNoCampo); }
  }

  async function enviar() {
    if (enviando) return;
    if (!texto.trim()) return parar(T.vazia);
    if (texto.trim().length > LISTA_MAX) return parar(T.grande);
    if (!temPeca(lida.itens)) return parar(T.semPeca);
    setEnviando(true);
    setAviso(null);
    try {
      const lote = await mandaFotoApi.enviarLista(companyId, texto.trim());
      qc.setQueryData<SituacaoMandaFoto>(chaveMandaFoto(companyId), (antes) => comLote(antes, lote));
      setRecebida(lote);
    } catch (e) { setAviso(falhaDaLista(e)); } finally { setEnviando(false); }
  }

  if (recebida) return <Recebida T={T} lote={recebida} onEstoque={() => router.replace("/estoque" as any)} />;

  const botao = <BotaoCheio d={D.certo} estica onPress={enviar} ocupado={enviando} testID="lista-enviar">{T.enviar}</BotaoCheio>;
  return (
    <TelaComVolta titulo={T.barra} onVoltar={voltar} rodape={celular ? botao : undefined} testID="tela-colar-lista">
      <View style={[{ gap: 12, marginBottom: 2 }, animaRise(0)]}>
        <TituloCfg tamanho={celular ? 36 : 46}>{T.titulo}</TituloCfg>
        <Text style={tx(15, C.ink2, "400", { lineHeight: 22 })}>{T.apoio}</Text>
      </View>
      <View style={[cartaoDeVidro, { padding: 16, gap: 10 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{T.campo}</Text>
          <PilulaComIcone d={DESENHO.copiar} onPress={colar} testID="lista-colar">{T.colar}</PilulaComIcone>
        </View>
        <TextInput ref={campo} value={texto} onChangeText={mudar} multiline editable={!enviando} testID="lista-texto" accessibilityLabel={T.campo}
          {...(WEB ? ({ "aria-invalid": !!aviso, "aria-describedby": aviso ? "lista-aviso" : undefined, spellCheck: false } as any) : null)}
          style={[estiloDoCampo, { fontFamily: SANS, minHeight: 230, height: celular ? 230 : 280, paddingVertical: 12, fontSize: letraDoCampo(celular, 14), lineHeight: letraDoCampo(celular, 14) === 16 ? 23 : 21, fontWeight: "500", textAlignVertical: "top" },
            aviso ? { borderColor: C.acc } : null]} />
        <Text nativeID="lista-aviso" accessibilityRole="alert" testID="lista-aviso" style={aviso ? tx(13.5, C.ink, "600", { lineHeight: 19 }) : { height: 0 }}>{aviso || ""}</Text>
      </View>
      <PreviaDaLista texto={texto} lida={lida} onMudar={mudar} travada={enviando} />
      <Text style={tx(14.5, C.ink, "400", { lineHeight: 21 })}>{T.promessa}</Text>
      {prazo ? <Marca tom="neutro" d={D.relogio} testID="lista-prazo">{T.prazo(prazo)}</Marca> : null}
      {celular ? null : botao}
    </TelaComVolta>
  );
}

function Recebida({ T, lote, onEstoque }: { T: Textos; lote: LoteMandaFoto; onEstoque: () => void }) {
  const titulo = useRef<any>(null);
  useEffect(() => { titulo.current?.focus?.(); }, []);
  return (
    <TelaComVolta titulo={T.barra} testID="tela-lista-recebida">
      <CartaoLuz testID="lista-recebida">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <IconeQuadrado d={D.certo} tom="bom" lado={44} raio={15} tam={21} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text ref={titulo} accessibilityRole="header" {...(WEB ? ({ tabIndex: -1 } as any) : null)} style={tx(18, C.ink, "800", { lineHeight: 23 })}>{textoRecebemos(lote)}</Text>
            <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{textoFicamProntos(lote)}</Text>
          </View>
        </View>
        <PilulaComIcone onPress={onEstoque} testID="lista-ir-estoque">{T.irEstoque}</PilulaComIcone>
      </CartaoLuz>
    </TelaComVolta>
  );
}
