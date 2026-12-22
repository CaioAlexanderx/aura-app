// ============================================================
// AURA. — Limite de 150 notas do Essencial (F1-4)
//
// Mockup aprovado: reforma-2027/f1-4-limite-notas (v2, 21/12/2026).
//   ContadorDeNotas     tela de Notas, sempre à vista na loja do Essencial
//                       (N1, "Como contamos" = N5, perto = N2)
//   AvisoDoLimite       faixa do mês (N3) ou convite firme (N4), no fluxo da
//                       página: tela de Notas e Painel. Nunca flutuante.
//   LimiteDeNotasDaLoja contador + aviso da loja em tela
//   LimiteDasLojas      "Todas as lojas": uma linha por CNPJ do Essencial (N6)
//
// O servidor decide quem vê e o estado; `limite: null` = nada. Nada trava
// venda ou nota; os botões só levam a Planos. Botões com 44 px de altura e
// nada depende de passar o mouse.
// ============================================================
import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { precoPorMes } from "@/constants/precoDosPlanos";
import { useAvisoDoLimite, useLimiteDasLojas } from "@/hooks/useLimiteDeNotas";
import {
  ITENS_DO_CONVITE, ROTA_DOS_PLANOS, TEXTO_COMO_CONTAMOS, TEXTO_DOIS_MESES, TEXTO_TODAS_AS_LOJAS,
  restoDoContador, textoPassou, textoPerto, tituloDoisMeses, tituloPassou,
  type LimiteDeNotas,
} from "@/utils/limiteDeNotas";

const irParaPlanos = () => router.push(ROTA_DOS_PLANOS as any);

export function ContadorDeNotas({ dados }: { dados: LimiteDeNotas }) {
  const [comoAberto, setComoAberto] = useState(false);
  const limite = dados.limite as number;
  return (
    <View style={s.contador}>
      <View style={s.linha}>
        <Text style={s.contadorT} testID="contador-notas">
          <Text style={s.numero}>{dados.usadas}</Text>
          {" " + restoDoContador(dados.usadas, limite)}
        </Text>
        <Pressable
          onPress={() => setComoAberto((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: comoAberto }}
          style={s.link}
          testID="contador-notas-como-contamos"
        >
          <Text style={s.linkT}>Como contamos</Text>
        </Pressable>
      </View>
      {comoAberto ? <Text style={s.nota} testID="contador-notas-como">{TEXTO_COMO_CONTAMOS}</Text> : null}
      {dados.estado === "perto" ? <Text style={s.perto} testID="contador-notas-perto">{textoPerto(dados.usadas, limite)}</Text> : null}
    </View>
  );
}

type PropsDoAviso = {
  dados: LimiteDeNotas;
  aviso: "passou" | "passou_dois_meses";
  onAgoraNao: () => void;
};

export function AvisoDoLimite({ dados, aviso, onAgoraNao }: PropsDoAviso) {
  const limite = dados.limite as number;
  if (aviso === "passou") {
    return (
      <View style={s.faixa} testID="aviso-limite-notas">
        <View style={s.ic}><Icon name="info" size={18} color="#fff" /></View>
        <View style={s.tx}>
          <Text style={s.t} accessibilityRole="header">{tituloPassou(dados.usadas)}</Text>
          <Text style={s.sub}>{textoPassou(limite)}</Text>
        </View>
        <View style={s.ac}>
          <Botao tipo="go" rotulo="Ver o plano Negócio" onPress={irParaPlanos} testID="aviso-limite-notas-planos" />
          <Botao tipo="gh" rotulo="Agora não" onPress={onAgoraNao} testID="aviso-limite-notas-agora-nao" />
        </View>
      </View>
    );
  }
  return (
    <View style={[s.faixa, s.convite]} testID="convite-limite-notas">
      <View style={s.tx}>
        <Text style={s.t} accessibilityRole="header">{tituloDoisMeses(limite)}</Text>
        <Text style={s.sub}>{TEXTO_DOIS_MESES}</Text>
        <View style={s.itens}>
          {ITENS_DO_CONVITE.map((i) => (
            <View key={i} style={s.item}>
              <Icon name="check" size={13} color={Colors.green} />
              <Text style={s.itemT}>{i}</Text>
            </View>
          ))}
        </View>
        <View style={[s.ac, { marginTop: 12 }]}>
          <Botao tipo="go" rotulo="Conhecer o plano Negócio" onPress={irParaPlanos} testID="convite-limite-notas-planos" />
          <Botao tipo="gh" rotulo="Agora não" onPress={onAgoraNao} testID="convite-limite-notas-agora-nao" />
        </View>
      </View>
      {/* Lado a lado do mockup: preços de tabela da vitrine de Planos. */}
      <View style={s.comparar} testID="convite-limite-notas-comparar">
        <View style={s.coluna}>
          <Text style={s.colEtiqueta}>Hoje</Text>
          <Text style={s.colNome}>Essencial</Text>
          <Text style={s.colPreco}>{precoPorMes("essencial")}</Text>
          <Text style={s.colDet}>{limite} notas por mês</Text>
        </View>
        <View style={[s.coluna, s.colunaNegocio]}>
          <Text style={[s.colEtiqueta, { color: Colors.violet3 }]}>Sem limite de notas</Text>
          <Text style={s.colNome}>Negócio</Text>
          <Text style={s.colPreco}>{precoPorMes("negocio")}</Text>
          <Text style={s.colDet}>Tudo do Essencial, e mais</Text>
        </View>
      </View>
    </View>
  );
}

/** Tela de Notas: contador sempre; faixa ou convite logo abaixo. */
export function LimiteDeNotasDaLoja({ companyId, agora }: { companyId: string | null | undefined; agora?: Date }) {
  const { dados, aviso, agoraNao } = useAvisoDoLimite(companyId, true, agora);
  if (!dados) return null;
  return (
    <View testID="limite-notas">
      <ContadorDeNotas dados={dados} />
      {aviso ? <AvisoDoLimite dados={dados} aviso={aviso} onAgoraNao={agoraNao} /> : null}
    </View>
  );
}

/** "Todas as lojas": uma linha por CNPJ do Essencial; nada se soma. */
export function LimiteDasLojas() {
  const { lojas } = useLimiteDasLojas(true);
  if (!lojas.length) return null;
  return (
    <View style={s.lojas} testID="limite-notas-lojas">
      <View style={s.lojasTopo}>
        <Text style={s.lojasT} accessibilityRole="header">Notas deste mês, por CNPJ</Text>
        <View style={s.pilula}><Text style={s.pilulaT}>Essencial</Text></View>
      </View>
      {lojas.map((l) => (
        <View key={l.company_id} style={s.loja} testID={"limite-notas-loja-" + l.company_id}>
          <Text style={s.lojaNome} numberOfLines={1}>{l.nome}</Text>
          <Text style={[s.lojaConta, l.usadas > (l.limite as number) && { color: Colors.amber }]}>
            {l.usadas + " / " + l.limite}
          </Text>
        </View>
      ))}
      <Text style={s.nota}>{TEXTO_TODAS_AS_LOJAS}</Text>
    </View>
  );
}

function Botao({ tipo, rotulo, onPress, testID }: { tipo: "go" | "gh"; rotulo: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[s.btn, tipo === "go" ? s.go : s.gh]} testID={testID}>
      <Text style={tipo === "go" ? s.goT : s.ghT}>{rotulo}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  contador: { marginBottom: 12 },
  linha: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10 },
  contadorT: { fontSize: 13.5, color: Colors.ink2, flexShrink: 1 },
  numero: { fontSize: 16, fontWeight: "800", color: Colors.ink },
  link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  linkT: { fontSize: 13, fontWeight: "700", color: Colors.violet3, textDecorationLine: "underline" },
  nota: { fontSize: 12.5, lineHeight: 18, color: Colors.ink3, marginTop: 2 },
  perto: { fontSize: 13, lineHeight: 19, color: Colors.ink2, marginTop: 4 },

  faixa: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 12,
    paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16,
    backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2, marginBottom: 14,
  },
  convite: { alignItems: "flex-start" },
  ic: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(139,92,246,0.55)" },
  tx: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0 },
  t: { fontSize: 14.5, lineHeight: 19, fontWeight: "700", color: Colors.ink },
  sub: { marginTop: 3, fontSize: 13, lineHeight: 19, color: Colors.ink2 },
  ac: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  btn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  go: { backgroundColor: Colors.violet },
  gh: { borderWidth: 1.5, borderColor: Colors.border2 },
  goT: { color: "#fff", fontWeight: "700", fontSize: 13.5 },
  ghT: { color: Colors.ink, fontWeight: "700", fontSize: 13.5 },
  itens: { marginTop: 10, gap: 6 },
  item: { flexDirection: "row", alignItems: "center", gap: 8 },
  itemT: { fontSize: 13, color: Colors.ink, fontWeight: "600", flexShrink: 1 },
  comparar: { flexDirection: "row", gap: 8, flexGrow: 0, flexShrink: 1, flexBasis: 260, minWidth: 0 },
  coluna: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, gap: 2 },
  colunaNegocio: { borderColor: Colors.violet + "66" },
  colEtiqueta: { fontSize: 11, fontWeight: "700", color: Colors.ink3 },
  colNome: { fontSize: 14, fontWeight: "800", color: Colors.ink },
  colPreco: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  colDet: { fontSize: 11.5, color: Colors.ink3 },

  lojas: { marginTop: 16, padding: 16, borderRadius: 16, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, gap: 4 },
  lojasTopo: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  lojasT: { fontSize: 15, fontWeight: "800", color: Colors.ink, flexShrink: 1 },
  pilula: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2 },
  pilulaT: { fontSize: 11, fontWeight: "700", color: Colors.violet3 },
  loja: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  lojaNome: { fontSize: 13.5, color: Colors.ink, fontWeight: "600", flexShrink: 1 },
  lojaConta: { fontSize: 13.5, color: Colors.ink, fontWeight: "800" },
});
