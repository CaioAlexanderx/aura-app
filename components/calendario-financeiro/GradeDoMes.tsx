// A grade do mês no computador: 6 semanas, até 3 linhas por dia. Clicar no
// vazio lança uma conta; arrastar uma conta em aberto muda o vencimento.
import { useCallback, useEffect } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { useDraggableCardRef, useDropZoneRef, useStudioKanbanDnD } from "@/components/studio/kanban/useStudioKanbanDnD";
import type { CalendarioFinanceiro } from "@/services/calendarioFinanceiroApi";
import { ChipDoDia } from "./pecas";
import { DIAS_CURTOS, contaPaga, cortarDia, dataLonga, gradeDoMes, itensDoDia, mesDe, type FiltroDoCalendario, type ItemDoDia } from "./regras";
import { T } from "./tema";
import type { JanelaDoCalendario } from "./JanelasDoCalendario";

const ALTURA = 118;

// O "+" some até o mouse chegar; sem mouse (toque), fica sempre visível, mais claro.
const CSS = `
[data-cal-mais]{opacity:0;transition:opacity .12s}
[data-cal-dia]:hover [data-cal-mais],[data-cal-dia]:focus-within [data-cal-mais]{opacity:1}
@media (hover:none){[data-cal-mais]{opacity:.6}}
`;
function useCss() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined" || document.getElementById("aura-cal-css")) return;
    const el = document.createElement("style");
    el.id = "aura-cal-css";
    el.textContent = CSS;
    document.head.appendChild(el);
  }, []);
}

type DnD = ReturnType<typeof useStudioKanbanDnD<string>>;

function ChipDaGrade({ item, dnd, podeArrastar, onPress }: { item: ItemDoDia; dnd: DnD; podeArrastar: boolean; onPress: () => void }) {
  const arrasta = podeArrastar && item.tipo === "conta" && item.conta.editavel && !contaPaga(item.conta);
  const ref = useDraggableCardRef(arrasta, item.tipo === "conta" ? item.conta.id : item.chave, dnd.onCardDragStart, dnd.onCardDragEnd);
  return <ChipDoDia item={item} onPress={onPress} arrastavel={ref} />;
}

function Casa({ data, indice, mes, hoje, dados, filtro, podeCriar, dnd, onAbrir }: {
  data: string; indice: number; mes: string; hoje: string; dados: CalendarioFinanceiro | undefined; filtro: FiltroDoCalendario; podeCriar: boolean; dnd: DnD; onAbrir: (j: JanelaDoCalendario) => void;
}) {
  const ref = useDropZoneRef<string>(data, dnd.onDrop, dnd.onHoverChange);
  const itens = itensDoDia(dados, data, filtro);
  const { visiveis, resto } = cortarDia(itens);
  const eHoje = data === hoje;
  const noMes = mesDe(data) === mes;
  const sobre = !!dnd.draggingId && dnd.hoverStatus === data;
  const raio = indice === 35 ? { borderBottomLeftRadius: 15 } : indice === 41 ? { borderBottomRightRadius: 15 } : null;
  return (
    <View ref={ref} testID={"cal-dia-" + data} {...({ dataSet: { calDia: data } } as any)}
      style={[s.casa, raio, indice % 7 > 0 && { borderLeftWidth: 1, borderLeftColor: T.casa }, { backgroundColor: sobre || eHoje ? T.hoje : noMes ? "transparent" : T.fora }, sobre && s.sobre]}>
      {podeCriar ? <Pressable style={StyleSheet.absoluteFill} onPress={() => onAbrir({ tipo: "nova", data })} accessibilityRole="button" accessibilityLabel={"Nova conta em " + dataLonga(data)} testID={"cal-vazio-" + data} /> : null}
      <View pointerEvents="box-none" style={s.dentro}>
        <View pointerEvents="none" style={s.topo}>
          <View style={[s.numero, eHoje && { backgroundColor: Colors.violet }]}>
            <Text accessibilityLabel={dataLonga(data) + (eHoje ? ", hoje" : "")} style={{ fontSize: 12.5, fontWeight: "600", color: eHoje ? "#fff" : noMes ? T.tinta2 : T.tinta3 }}>{Number(data.slice(8, 10))}</Text>
          </View>
          {podeCriar ? <View aria-hidden {...({ dataSet: { calMais: "1" } } as any)} style={s.mais}><Text style={{ color: "#fff", fontSize: 15, lineHeight: 17, fontWeight: "700" }}>+</Text></View> : null}
        </View>
        {visiveis.map((i) => (
          <ChipDaGrade key={i.chave} item={i} dnd={dnd} podeArrastar={podeCriar}
            onPress={() => onAbrir(i.tipo === "conta" ? { tipo: "conta", conta: i.conta } : { tipo: "parcelas", data })} />
        ))}
        {resto ? (
          <Pressable onPress={() => onAbrir({ tipo: "dia", data })} accessibilityRole="button" accessibilityLabel={"Ver as " + itens.length + " contas de " + dataLonga(data)} testID={"cal-mais-" + data} style={s.verMais}>
            <Text style={{ color: Colors.violet3, fontSize: 11.5, fontWeight: "700" }}>+{resto} mais</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function GradeDoMes({ mes, hoje, dados, filtro, podeCriar, onAbrir, onMudarData }: {
  mes: string; hoje: string; dados: CalendarioFinanceiro | undefined; filtro: FiltroDoCalendario; podeCriar: boolean;
  onAbrir: (j: JanelaDoCalendario) => void; onMudarData: (contaId: string, data: string) => void;
}) {
  useCss();
  const soltar = useCallback((id: string, data: string) => onMudarData(id, data), [onMudarData]);
  const dnd = useStudioKanbanDnD<string>(soltar);
  return (
    <View style={s.grade}>
      <View style={s.cabecalho}>
        {DIAS_CURTOS.map((d) => <Text key={d} style={s.diaDaSemana}>{d}</Text>)}
      </View>
      <View style={s.casas}>
        {gradeDoMes(mes).map((d, i) => <Casa key={d} data={d} indice={i} mes={mes} hoje={hoje} dados={dados} filtro={filtro} podeCriar={podeCriar} dnd={dnd} onAbrir={onAbrir} />)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  grade: { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linha, borderRadius: 16 },
  cabecalho: { flexDirection: "row", height: 34, alignItems: "center" },
  diaDaSemana: { width: (100 / 7 + "%") as any, paddingHorizontal: 10, fontSize: 10.5, fontWeight: "700", letterSpacing: 0.9, textTransform: "uppercase", color: T.tinta3 },
  casas: { flexDirection: "row", flexWrap: "wrap" },
  casa: { width: (100 / 7 + "%") as any, height: ALTURA, borderTopWidth: 1, borderTopColor: T.casa },
  sobre: { ...({ boxShadow: "inset 0 0 0 2px " + Colors.violet } as any) },
  dentro: { flex: 1, paddingTop: 6, paddingHorizontal: 6, gap: 3 },
  topo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 22 },
  numero: { minWidth: 22, height: 22, paddingHorizontal: 4, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  mais: { width: 20, height: 20, borderRadius: 6, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  verMais: { alignSelf: "flex-start", height: 20, paddingHorizontal: 6, borderRadius: 6, justifyContent: "center" },
});
