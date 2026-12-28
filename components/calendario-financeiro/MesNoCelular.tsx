// O mês no celular: grade com pontos e o dia escolhido embaixo, em lista.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import type { CalendarioFinanceiro } from "@/services/calendarioFinanceiroApi";
import { Icone, useDinheiro } from "./pecas";
import {
  dataLonga, ddmm, diasEntre, gradeDoMes, itensDoDia, mesDe, plural, seloDaConta, totaisDoDia,
  type FiltroDoCalendario, type ItemDoDia, type TomDoCalendario,
} from "./regras";
import { SELOS, T, TONS } from "./tema";
import type { JanelaDoCalendario } from "./JanelasDoCalendario";
import { rotuloDaCategoria } from "@/utils/categoriasFinanceiro";

const ORDEM: TomDoCalendario[] = ["atraso", "pagar", "receber", "crediario"];

/** Um ponto por situação em aberto; dia só com contas resolvidas, um ponto apagado. */
export function pontosDoDia(itens: ItemDoDia[]): TomDoCalendario[] {
  const tons = ORDEM.filter((t) => itens.some((i) => i.tom === t));
  return tons.length || !itens.length ? tons : ["feito"];
}
const NOME_DO_PONTO: Record<TomDoCalendario, string> = { atraso: "atrasado", pagar: "a pagar", receber: "a receber", crediario: "crediário", feito: "tudo resolvido" };

export function GradeDoCelular({ mes, hoje, dados, filtro, escolhido, onEscolher }: {
  mes: string; hoje: string; dados: CalendarioFinanceiro | undefined; filtro: FiltroDoCalendario; escolhido: string; onEscolher: (d: string) => void;
}) {
  return (
    <View>
      <View style={{ flexDirection: "row", height: 20 }} aria-hidden>
        {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <Text key={i} style={s.inicial}>{d}</Text>)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {gradeDoMes(mes).map((d) => {
          const noMes = mesDe(d) === mes;
          if (!noMes) {
            return <View key={d} style={s.dia} aria-hidden><View style={s.numero}><Text style={[s.numeroTxt, { color: T.apagado }]}>{Number(d.slice(8, 10))}</Text></View></View>;
          }
          const sel = d === escolhido;
          const pontos = pontosDoDia(itensDoDia(dados, d, filtro));
          return (
            <Pressable key={d} onPress={() => onEscolher(d)} accessibilityRole="button" accessibilityState={{ selected: sel }} aria-pressed={sel} testID={"cal-dia-" + d}
              accessibilityLabel={dataLonga(d) + (d === hoje ? ", hoje" : "") + (pontos.length ? ": " + pontos.map((p) => NOME_DO_PONTO[p]).join(", ") : "")} style={s.dia}>
              <View style={[s.numero, sel ? { backgroundColor: Colors.violet } : d === hoje ? { borderColor: Colors.violet3 } : null]}>
                <Text style={[s.numeroTxt, { color: sel ? "#fff" : Colors.ink }]}>{Number(d.slice(8, 10))}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 3, height: 6 }}>
                {pontos.map((p) => <View key={p} style={{ width: 6, height: 6, borderRadius: p === "atraso" ? 1 : 3, backgroundColor: TONS[p].ponto }} />)}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function linhaDoItem(i: ItemDoDia, hoje: string): { nome: string; meta: string; situacao: string; cor: string } {
  if (i.tipo === "conta") {
    const c = i.conta;
    const selo = seloDaConta(c, hoje);
    const situacao = selo.tom === "breve" && c.due_date !== hoje || selo.tom === "neutro" ? (c.type === "expense" ? "A pagar" : "A receber") : selo.texto;
    return {
      nome: i.nome,
      meta: [i.loja, rotuloDaCategoria(c.category || "Outros"), c.recurrence_type ? "Recorrente" : null].filter(Boolean).join(" · "),
      situacao, cor: situacao === selo.texto ? SELOS[selo.tom].cor : T.tinta2,
    };
  }
  const { n, n_pagas, n_atrasadas, parcelas, data } = i.dia;
  const d = diasEntre(hoje, data);
  if (n === 0) return { nome: "Crediário · " + plural(n_pagas, "recebida", "recebidas"), meta: "Tudo recebido", situacao: "Recebido", cor: T.verdeT };
  const clientes = new Set(parcelas.filter((p) => p.situacao !== "paga").map((p) => p.customer_id)).size;
  return {
    nome: "Crediário · " + plural(n, "parcela", "parcelas"),
    meta: n_pagas ? n_pagas + (n_pagas === 1 ? " já recebida" : " já recebidas") : plural(clientes || n, "cliente", "clientes"),
    situacao: n_atrasadas ? (n === 1 ? "Atrasada há " : "Atrasadas há ") + plural(Math.max(1, -d), "dia", "dias")
      : d < 0 ? (n === 1 ? "Venceu dia " : "Venceram dia ") + Number(data.slice(8, 10)) : d === 0 ? (n === 1 ? "Vence hoje" : "Vencem hoje") : "A receber",
    cor: n_atrasadas ? T.vermelhoT : d <= 0 ? T.ambarT : T.tinta2,
  };
}

/** Uma linha da lista do dia (e da lista de atrasadas). */
export function LinhaDoDia({ item, hoje, data, onPress }: { item: ItemDoDia; hoje: string; /** Mostra o dia (lista que junta várias datas). */ data?: string; onPress: () => void }) {
  const din = useDinheiro();
  const tom = TONS[item.tom];
  const l = linhaDoItem(item, hoje);
  const corDoNome = item.tom === "feito" ? T.tinta3 : Colors.ink;
  const valor = item.tipo === "crediario" && item.dia.n > 0 ? item.dia.total : item.valor;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={l.nome + ", " + din.reais(valor) + ", " + l.situacao} testID={"cal-item-" + item.chave} style={s.linha}>
      <View style={[s.icone, { backgroundColor: tom.fundo, borderColor: item.tom === "feito" ? T.linha : tom.borda }]}><Icone nome={tom.icone} tam={16} cor={tom.cor} traco={2.4} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: corDoNome }}>{l.nome}</Text>
        <Text style={{ fontSize: 12, color: T.tinta3 }}>{(data ? ddmm(data) + " · " : "") + l.meta} · <Text style={{ fontWeight: "700", color: l.cor }}>{l.situacao}</Text></Text>
      </View>
      <Text style={{ fontFamily: Fonts.mono, fontSize: 14, fontWeight: "500", color: corDoNome }}>{din.curto(valor)}</Text>
      <Icone nome="seta" tam={16} cor={T.tinta3} />
    </Pressable>
  );
}

export function PainelDoDia({ data, hoje, dados, filtro, margem, onAbrir }: {
  data: string; hoje: string; dados: CalendarioFinanceiro | undefined; filtro: FiltroDoCalendario; margem: number; onAbrir: (j: JanelaDoCalendario) => void;
}) {
  const din = useDinheiro();
  const itens = itensDoDia(dados, data, filtro);
  const { sai, entra } = totaisDoDia(dados, data, filtro);
  const resumo = [sai ? "Sai " + din.reais(sai) : null, entra ? "Entra " + din.reais(entra) : null].filter(Boolean).join(" · ")
    || (itens.length ? "Tudo em dia por aqui." : "Dia livre.");
  return (
    <View role="region" aria-label="Contas do dia" style={[s.painel, { marginHorizontal: -margem }]}>
      <View style={{ gap: 3, paddingBottom: 10 }} aria-live="polite">
        <Text style={{ fontSize: 15, fontWeight: "700", color: Colors.ink }}>{(data === hoje ? "Hoje · " : "") + dataLonga(data)}</Text>
        <Text style={{ fontSize: 12.5, color: T.tinta2 }}>{resumo}</Text>
      </View>
      {itens.map((i) => <LinhaDoDia key={i.chave} item={i} hoje={hoje} onPress={() => onAbrir(i.tipo === "conta" ? { tipo: "conta", conta: i.conta } : { tipo: "parcelas", data })} />)}
      {itens.length ? null : <View style={s.vazio}><Text style={{ fontSize: 13.5, color: T.tinta2 }}>Nada vence neste dia.</Text></View>}
    </View>
  );
}

const s = StyleSheet.create({
  inicial: { width: (100 / 7 + "%") as any, textAlign: "center", fontSize: 10.5, fontWeight: "700", letterSpacing: 0.8, color: T.tinta3 },
  dia: { width: (100 / 7 + "%") as any, height: 44, paddingTop: 2, alignItems: "center", gap: 3 },
  numero: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  numeroTxt: { fontSize: 13.5, fontWeight: "600" },
  painel: { flexGrow: 1, marginTop: 8, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 84, minHeight: 280, backgroundColor: Colors.bg3, borderTopWidth: 1, borderTopColor: T.linhaForte, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  linha: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, borderTopWidth: 1, borderTopColor: T.linha },
  icone: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  vazio: { borderTopWidth: 1, borderTopColor: T.linha, paddingVertical: 22 },
});
