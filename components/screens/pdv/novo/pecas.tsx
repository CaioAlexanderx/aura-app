import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { TOM, segundoNivel, type Tom } from "@/components/painel-vidro/tons";
import { IconeSeta, Pilula } from "@/components/screens/vendas/vendasVidro";
import { Icon } from "@/components/Icon";
import { useTemTeclado } from "@/hooks/useTemTeclado";
import type { AcaoDoCaixa } from "@/utils/atalhosDoCaixa";
import { TEXTO_CONFIRA_VALORES, tituloDaVendaRecuperada } from "@/utils/vendaRecuperada";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { EtiquetaDeTecla } from "../EtiquetaDeTecla";
import { CalmaDaVenda } from "./rolagem";
import { corDoSelo, entra, peca, semQuebra, v, vidro } from "./visual";

export const Tecla = ({ acao }: { acao: AcaoDoCaixa }) => <EtiquetaDeTecla acao={acao} style={v.tecla as any} />;

export function Selo({ tom, texto, testID, label, icone }: { tom: Tom; texto: string; testID?: string; label?: string; icone?: string }) {
  return (
    <View style={[v.selo, corDoSelo(tom), icone ? { flexDirection: "row", alignItems: "center", gap: 4 } : null]} testID={testID} accessibilityLabel={label}>
      {icone ? <Icon name={icone as any} size={12} color={tom === "neutro" ? C.ink2 : TOM[tom].texto} /> : null}
      <Text style={tx(12, tom === "neutro" ? C.ink2 : TOM[tom].texto, "600", semQuebra)}>{texto}</Text>
    </View>
  );
}

/** O botão cheio da tela: um só por vez. A tecla vai na cápsula; sem teclado, a seta. */
export function BotaoCheio({ texto, acao, tecla, onPress, desligado, inativo, ocupado, estreito, testID }: {
  texto: string; acao?: AcaoDoCaixa; /** A tecla, quando ela não é de uma ação do mapa. */ tecla?: string; onPress: () => void;
  /** Não aperta. */
  desligado?: boolean;
  /** Aperta, e o aviso diz o que falta. */
  inativo?: boolean;
  ocupado?: boolean; estreito?: boolean; testID?: string;
}) {
  const teclado = useTemTeclado();
  const apagado = !!desligado && !ocupado;
  return (
    <Pressable
      onPress={onPress} disabled={desligado} aria-disabled={!!desligado || !!inativo} testID={testID}
      accessibilityRole="button" aria-busy={!!ocupado}
      {...peca("aperta")}
      style={[v.cheio, estreito && v.cheioEstreito, apagado && v.cheioDesligado]}
    >
      <Text style={tx(estreito ? 14 : 15, apagado ? C.ink3 : "#fff", "700", semQuebra)} numberOfLines={1}>{texto}</Text>
      {ocupado ? null : (acao || tecla) && teclado
        ? <EtiquetaDeTecla acao={acao} texto={tecla} style={[v.teclaDaCapsula, apagado && { backgroundColor: C.line, color: C.ink3 }] as any} />
        : <View style={[v.capsula, apagado && { backgroundColor: C.line }]}><IconeSeta size={16} cor={apagado ? C.ink3 : "#fff"} /></View>}
    </Pressable>
  );
}

/** Um aviso entre o cliente e os itens. */
export function Aviso({ icone, tom, titulo, texto, children, direita, testID }: {
  icone: string; tom: Tom; titulo: string; texto?: string | null; children?: React.ReactNode; direita?: React.ReactNode; testID?: string;
}) {
  return (
    <View testID={testID} style={[segundoNivel(18), { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 8, paddingRight: 8, paddingLeft: 12 }, entra]}>
      <View style={{ width: 32, height: 32, borderRadius: 11, borderWidth: 1, borderColor: TOM[tom].linha, backgroundColor: TOM[tom].fundo, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Icon name={icone as any} size={16} color={TOM[tom].texto} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={tx(13, C.ink, "600", { lineHeight: 18 })}>{titulo}</Text>
        {texto ? <Text style={tx(12.5, C.ink2, "400", { lineHeight: 17 })}>{texto}</Text> : null}
        {children}
      </View>
      {direita}
    </View>
  );
}

/** A reserva com itens na venda: uma linha, com "Ver" de vidro. Um botão cheio só na tela. */
export function ReservaEmLinha({ texto, mais, quantas, ver }: { texto: string; mais: string | null; quantas: number; ver: () => void }) {
  const calma = useContext(CalmaDaVenda);
  const raiz = useRef<any>(null);
  const [posto, setPosto] = useState(() => (calma?.ocupada() ? null : { texto, mais, quantas }));
  // Com um campo em uso ou um item sendo mudado, espera a pessoa terminar: a linha não empurra nada.
  const emDia = !!posto && posto.texto === texto && posto.mais === mais && posto.quantas === quantas;
  useEffect(() => {
    if (emDia) return;
    const por = () => { if (calma?.ocupada()) return false; setPosto({ texto, mais, quantas }); return true; };
    if (por()) return;
    const t = setInterval(() => { if (por()) clearInterval(t); }, 300);
    return () => clearInterval(t);
  }, [emDia, texto, mais, quantas, calma]);
  // Reserva que acabou de chegar com a lista rolada: rola até ela.
  const vistas = useRef(0);
  const noAr = posto?.quantas || 0;
  useLayoutEffect(() => { if (noAr > vistas.current) calma?.trazer(raiz.current); vistas.current = noAr; }, [noAr, calma]);
  if (!posto) return null;
  return <View ref={raiz}><LinhaDaReserva texto={posto.texto} mais={posto.mais} ver={ver} /></View>;
}
const LinhaDaReserva = ({ texto, mais, ver }: { texto: string; mais: string | null; ver: () => void }) => (
  <Aviso testID="reserva-em-linha" icone="bag" tom="acao" titulo={texto} texto={mais} direita={<Pilula peq onPress={ver} testID="reserva-ver" extra={peca("aperta")} estilo={[{ paddingHorizontal: 16 }, vidro]}>{T.ver}</Pilula>} />
);

/** Dois cliques em sequência. O segundo vale por `ms`. */
export function useSegundoClique(acao: () => void, ms = 3000) {
  const [armado, setArmado] = useState(false);
  const espera = useRef<any>(null);
  useEffect(() => () => clearTimeout(espera.current), []);
  const apertar = () => {
    clearTimeout(espera.current);
    if (armado) { setArmado(false); acao(); return; }
    setArmado(true);
    espera.current = setTimeout(() => setArmado(false), ms);
  };
  return { armado, apertar, soltar: () => { clearTimeout(espera.current); setArmado(false); } };
}

/** A faixa "Venda recuperada", com os mesmos textos e ações (AvisoVendaRecuperada). */
export function VendaRecuperada({ itens, conferirValores, onLimpar, onDispensar }: { itens: number; conferirValores?: boolean; onLimpar: () => void; onDispensar: () => void }) {
  return (
    <View style={{ paddingTop: 10 }}>
      <Aviso testID="caixa-venda-recuperada" icone="cart" tom="acao" titulo={tituloDaVendaRecuperada(itens)} texto={conferirValores ? TEXTO_CONFIRA_VALORES : null} direita={
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pilula peq onPress={onLimpar} testID="caixa-venda-recuperada-limpar" label="Limpar a venda recuperada e começar do zero" estilo={{ paddingHorizontal: 14 }}>{T.limpar}</Pilula>
          <Pressable onPress={onDispensar} testID="caixa-venda-recuperada-dispensar" accessibilityRole="button" accessibilityLabel="Fechar o aviso e manter a venda" style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
            <Icon name="x" size={14} color={C.ink3} />
          </Pressable>
        </View>
      } />
    </View>
  );
}

/** Uma faixa que já existe, no lugar dos avisos da venda. Vazia, não ocupa nada (ver CSS_DO_CAIXA_NOVO). */
export const FaixaNaVenda = ({ children }: { children?: React.ReactNode }) => <View {...peca("faixa")}>{children}</View>;
