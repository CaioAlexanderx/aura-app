// ============================================================
// AURA. — Cartão fidelidade: a regra da loja e quem está perto (31/12/2026)
//
// Desenho aprovado: "Sua regra", "Como aparece no Caixa" e "Guardar". A loja que
// nunca ligou abre em 6 compras e sem prêmio: quem escreve o prêmio é a loja.
// "Guardar" liga o cartão. Muda a regra quem é responsável pela loja ou tem
// Configurações; quem tem Vendas vê a regra e a lista.
// ============================================================
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Redirect, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ListSkeleton } from "@/components/ListSkeleton";
import { toast } from "@/components/Toast";
import { BotaoCheio, BotaoRedondo, D, Fileira, Link } from "@/components/artes/pecas";
import { useAlturaDaArea } from "@/components/artes/TelaAvisarClientes";
import { FundoDoPainel } from "@/components/painel-vidro/FundoDoPainel";
import { Cartao, Selo, TituloDoCartao } from "@/components/painel-vidro/pecas";
import { LARGURA_CELULAR } from "@/components/painel-vidro/useAvisosDaConta";
import { C, ESTILO_PONTO, WEB, animaRise, estiloTitulo, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { CHAVE_DA_LISTA, CHAVE_DA_REGRA, CHAVE_DO_CARTAO, useListaDoCartao, useRegraDoCartao } from "@/hooks/useFidelidade";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { fidelidadeApi, type NaListaDoCartao, type RegraDoCartao } from "@/services/fidelidadeApi";
import {
  COMPRAS_DE_PARTIDA, MAX_PREMIO, TEXTOS_DA_FIDELIDADE as T, diaDoCartao, exemploDoCartao, faltam, fraseDoCartao, mudouARegra, premioLimpo,
} from "@/utils/fidelidade";
import { rotaDoCliente } from "@/components/historico-produto/links";
import { MAX_MARCAS, Marcas, NumeroDeCompras, Rotulo } from "./pecas";

/** Telas largas: a regra de um lado, a lista do outro. */
const DUAS_COLUNAS = 1100;
const apoio = (tam = 14) => tx(tam, C.ink2, "400", { lineHeight: tam * 1.5 });

export function TelaCartaoFidelidade({ loja }: { loja: string }) {
  useCfgBase();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const celular = width <= LARGURA_CELULAR;
  const modulos = useVisibleModules();
  const { data: regra, error, isLoading, refetch } = useRegraDoCartao(loja);
  const { raiz, altura } = useAlturaDaArea();
  const status = (error as any)?.status;
  if (status === 404 || status === 403) return <Redirect href={"/" as any} />;

  const podeMudar = modulos.has("configuracoes");
  const comLista = !!regra?.ligada && modulos.has("vendas");
  const lado = comLista && width >= DUAS_COLUNAS;
  const voltar = () => (router.canGoBack() ? router.back() : router.replace("/clientes" as any));
  return (
    <View ref={raiz} style={[{ flex: 1, position: "relative", minHeight: 0 }, altura ? { flexGrow: 0, flexShrink: 0, flexBasis: altura, height: altura } : null]} {...(WEB ? ({ dataSet: { cfgRoot: "1" } } as any) : null)}>
      <FundoDoPainel celular={celular} />
      <ScrollView testID="cartao-fidelidade" keyboardShouldPersistTaps="handled" style={{ flex: 1, position: "relative", zIndex: 1 }}
        contentContainerStyle={{ width: "100%", maxWidth: lado ? 1040 : 640, alignSelf: "center", paddingTop: 8, paddingHorizontal: 16, paddingBottom: 32, gap: 16 }}>
        <Fileira style={{ gap: 10, minHeight: 52 }}>
          <BotaoRedondo d={D.volta} rotulo="Voltar" onPress={voltar} testID="fidelidade-voltar" />
          <Text style={tx(16, C.ink, "700")}>{T.onde}</Text>
        </Fileira>
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={estiloTitulo(celular ? 32 : 38)}>
            {T.titulo}<Text style={ESTILO_PONTO}>.</Text>
          </Text>
          <Text style={apoio(15)}>{T.apoio}</Text>
        </View>
        {regra ? (
          <View style={lado ? { flexDirection: "row", alignItems: "flex-start", gap: 20 } : { gap: 16 }}>
            <View style={lado ? { flex: 1, flexBasis: 0, minWidth: 0 } : null}>
              {podeMudar ? <Editar key={JSON.stringify(regra)} loja={loja} regra={regra} celular={celular} /> : <SoLeitura regra={regra} celular={celular} />}
            </View>
            {comLista ? <View style={lado ? { flex: 1, flexBasis: 0, minWidth: 0 } : null}><Lista loja={loja} celular={celular} /></View> : null}
          </View>
        ) : isLoading ? <ListSkeleton rows={3} /> : (
          <View style={{ alignItems: "flex-start" }}>
            <Text style={apoio(15)}>{T.falhou}</Text>
            <Link onPress={() => { void refetch(); }} testID="fidelidade-de-novo">{T.tentar}</Link>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function ComoAparece({ de, celular }: { de: number; celular: boolean }) {
  const exemplo = exemploDoCartao(de);
  return (
    <Cartao nivel="segundo" celular={celular} gap={14} entra={0.06} testID="fidelidade-exemplo">
      <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)} style={tx(15, C.ink, "700")}>{T.noCaixa}</Text>
      {de <= MAX_MARCAS ? <Marcas de={de} compras={exemplo.compras} /> : null}
      <Text testID="fidelidade-frase" style={tx(15, C.ink, "600", { lineHeight: 22 })}>{fraseDoCartao("Lívia", exemplo)}</Text>
    </Cartao>
  );
}

/** `desde` só aparece ligado: desligado, a data é a da vez passada. */
const Ligado = ({ regra }: { regra: RegraDoCartao }) => (regra.ligada ? <Selo tom="bom" testID="fidelidade-ligado">{T.ligado(diaDoCartao(regra.desde))}</Selo> : null);

function SoLeitura({ regra, celular }: { regra: RegraDoCartao; celular: boolean }) {
  return (
    <View style={{ gap: 16 }}>
      <Cartao nivel="principal" celular={celular} gap={10} entra={0} testID="fidelidade-so-leitura">
        <TituloDoCartao direita={celular ? undefined : <Ligado regra={regra} />}>{T.regra}</TituloDoCartao>
        {regra.ligada && regra.compras ? (
          <>
            {celular ? <Ligado regra={regra} /> : null}
            <Text style={tx(20, C.ink, "800", { lineHeight: 26 })}>{T.aCada(regra.compras)}</Text>
            <Text style={tx(16, C.ink, "600", { lineHeight: 23, ...(WEB ? { overflowWrap: "anywhere" } : {}) })}>{regra.premio}</Text>
          </>
        ) : <Text style={tx(16, C.ink, "600", { lineHeight: 23 })}>{T.naoLigado}</Text>}
        <Text style={apoio(13)}>{T.soLeitura}</Text>
      </Cartao>
      {regra.ligada && regra.compras ? <ComoAparece de={regra.compras} celular={celular} /> : null}
    </View>
  );
}

function Editar({ loja, regra, celular }: { loja: string; regra: RegraDoCartao; celular: boolean }) {
  const qc = useQueryClient();
  const [compras, setCompras] = useState(regra.compras || COMPRAS_DE_PARTIDA);
  const [premio, setPremio] = useState(regra.premio || "");
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const preso = useRef(false);
  const [desligando, setDesligando] = useState(false);
  const mudou = mudouARegra(regra, compras, premio);

  async function gravar(corpo: { ligada: boolean; compras?: number; premio?: string }, deu: string) {
    if (preso.current) return;
    preso.current = true;
    setIndo(true);
    setErro(null);
    try {
      const nova = await fidelidadeApi.guardar(loja, corpo);
      qc.removeQueries({ queryKey: [CHAVE_DO_CARTAO, loja] });
      if (nova.ligada) qc.invalidateQueries({ queryKey: [CHAVE_DA_LISTA, loja] });
      toast.success(deu);
      preso.current = false;
      setIndo(false);
      qc.setQueryData([CHAVE_DA_REGRA, loja], nova);
    } catch (e: any) {
      setErro(e?.data?.error || T.erro);
      preso.current = false;
      setIndo(false);
    }
  }
  function guardar() {
    if (!premioLimpo(premio)) { setErro(T.faltaPremio); return; }
    void gravar({ ligada: true, compras, premio: premioLimpo(premio) }, regra.ligada ? T.guardou : T.ligou);
  }

  return (
    <View style={{ gap: 16 }}>
      <Cartao nivel="principal" celular={celular} gap={16} entra={0}>
        <TituloDoCartao mb={0} direita={<Ligado regra={regra} />}>{T.regra}</TituloDoCartao>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 12, rowGap: 8 }}>
          <Rotulo>{T.numero}</Rotulo>
          <NumeroDeCompras valor={compras} onMudar={setCompras} />
        </View>
        <View style={{ gap: 6 }}>
          <Rotulo>{T.premio}</Rotulo>
          <TextInput value={premio} onChangeText={(t) => { setPremio(t); setErro(null); }} multiline maxLength={MAX_PREMIO} placeholder={T.premioDica} placeholderTextColor={C.ink3} accessibilityLabel={T.premio} testID="fidelidade-premio"
            style={[tx(16, C.ink, "600", { lineHeight: 22 }), { minHeight: 76, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: C.fldb, backgroundColor: C.fld, textAlignVertical: "top" }]} />
        </View>
        <Text style={apoio(13)}>{T.quandoQuiser}</Text>
      </Cartao>
      <ComoAparece de={compras} celular={celular} />
      <View style={[{ gap: 10 }, animaRise(0.12)]}>
        {erro ? <Text testID="fidelidade-erro" accessibilityRole="alert" style={tx(14, C.ink, "600", { lineHeight: 20 })}>{erro}</Text> : null}
        <BotaoCheio d={D.certo} onPress={guardar} desligado={indo || !mudou} testID="fidelidade-guardar">{indo ? T.guardando : T.guardar}</BotaoCheio>
        {regra.ligada ? null : <Text style={apoio(13)}>{T.aoGuardar}</Text>}
        {!regra.ligada ? null : desligando ? (
          <Cartao nivel="segundo" celular={celular} gap={10} testID="fidelidade-desligar-confirma">
            <Text style={tx(15, C.ink, "700")}>{T.desligarPergunta}</Text>
            <Text style={apoio(14)}>{T.desligarTexto}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Pilula onPress={() => { void gravar({ ligada: false }, T.desligou); }} disabled={indo} testID="fidelidade-desligar-sim">{T.desligarSim}</Pilula>
              <Pilula onPress={() => setDesligando(false)} disabled={indo} testID="fidelidade-desligar-nao">{T.desligarNao}</Pilula>
            </View>
          </Cartao>
        ) : <View style={{ alignItems: "center" }}><Link onPress={() => setDesligando(true)} desligado={indo} testID="fidelidade-desligar">{T.desligar}</Link></View>}
      </View>
    </View>
  );
}

function Lista({ loja, celular }: { loja: string; celular: boolean }) {
  const { data, isLoading, refetch } = useListaDoCartao(loja);
  const clientes = data?.clientes || [];
  const total = (data?.completaram || 0) + (data?.perto || 0);
  if (!data) {
    return isLoading ? <ListSkeleton rows={4} /> : (
      <View style={{ alignItems: "flex-start" }} testID="fidelidade-lista-falhou">
        <Text style={apoio()}>{T.listaFalhou}</Text>
        <Link onPress={() => { void refetch(); }}>{T.tentar}</Link>
      </View>
    );
  }
  return (
    <Cartao nivel="principal" celular={celular} gap={16} entra={0.1} testID="fidelidade-lista">
      {clientes.length ? null : <Text style={apoio(15)}>{T.listaVazia}</Text>}
      <Grupo titulo={T.completaram} clientes={clientes.filter((c) => c.completou)} />
      <Grupo titulo={T.perto} clientes={clientes.filter((c) => !c.completou)} />
      {total > clientes.length ? <Text style={apoio(13)}>{T.listaMostra(clientes.length, total)}</Text> : null}
    </Cartao>
  );
}

/** O nome abre a ficha em Clientes, para quem tem Clientes; os outros só leem. */
function Grupo({ titulo, clientes }: { titulo: string; clientes: NaListaDoCartao[] }) {
  const router = useRouter();
  const abreFicha = useVisibleModules().has("clientes");
  if (!clientes.length) return null;
  return (
    <View>
      <TituloDoCartao>{titulo}</TituloDoCartao>
      {clientes.map((c, i) => (
        <View key={c.customer_id} testID={`na-lista-${c.customer_id}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
          {abreFicha ? (
            <Pressable onPress={() => router.push(rotaDoCliente(c.customer_id) as any)} accessibilityRole="link" accessibilityLabel={T.abrirFicha(c.nome)} testID={`na-lista-nome-${c.customer_id}`}
              style={{ flex: 1, minWidth: 0, minHeight: 48, marginVertical: -8, justifyContent: "center" }}>
              <Text numberOfLines={2} style={tx(15, C.acc, "700", { lineHeight: 20 })}>{c.nome}</Text>
            </Pressable>
          ) : <Text numberOfLines={2} style={tx(15, C.ink, "600", { lineHeight: 20, flex: 1, minWidth: 0 })}>{c.nome}</Text>}
          <Text style={tx(13.5, C.ink2, "500", { lineHeight: 18 })}>{c.texto}</Text>
          <Selo tom={c.completou ? "bom" : "acao"} style={{ alignSelf: "center" }}>{c.completou ? T.completo : faltam(c.faltam)}</Selo>
        </View>
      ))}
    </View>
  );
}
