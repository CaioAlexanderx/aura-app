// Avisos do Calendário do Financeiro: o convite no topo da aba e "O que me
// avisa" (balão no computador, tela no celular). Mockup de 28/12/2026.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { TEXTO_DO_CONVITE } from "@/utils/avisosNoCelular";
import type { TipoDeAviso, useAvisosDoCalendario } from "@/hooks/useAvisosDoCalendario";
import { Chave, Fechar, Icone } from "./pecas";
import { T } from "./tema";

type Avisos = ReturnType<typeof useAvisosDoCalendario>;

export function ConviteDoCalendario({ avisos, temCrediario }: { avisos: Avisos; temCrediario: boolean }) {
  if (!avisos.mostrarConvite) return null;
  return (
    <View style={s.convite} testID="cal-convite">
      <View style={s.icone}><Icone nome="sino" tam={20} cor="#fff" /></View>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0, gap: 2 }}>
        <Text style={{ fontSize: 14, fontWeight: "700", color: Colors.ink }}>Saiba antes de cada conta vencer</Text>
        <Text style={{ fontSize: 12.5, lineHeight: 18, color: T.tinta2 }}>
          {temCrediario
            ? "Contas a pagar, a receber e parcelas do crediário chegam como notificação, mesmo com a Aura fechada."
            : "Contas a pagar e a receber chegam como notificação, mesmo com a Aura fechada."}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable onPress={avisos.alternarAparelho} disabled={avisos.mudando} accessibilityRole="button" style={s.ligar}>
          <Text style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}>{avisos.mudando ? "Ligando..." : TEXTO_DO_CONVITE.ligar}</Text>
        </Pressable>
        <Pressable onPress={avisos.dispensar} accessibilityRole="button" style={s.agoraNao}>
          <Text style={{ color: T.tinta2, fontSize: 12, fontWeight: "600" }}>{TEXTO_DO_CONVITE.agoraNao}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function linhasDosAvisos(temCrediario: boolean, celular: boolean): { tipo: TipoDeAviso; nome: string; sub: string }[] {
  return [
    { tipo: "loja_conta_vencendo", nome: "Conta a pagar vencendo", sub: "2 dias antes e no dia do vencimento, às 8h." },
    { tipo: "loja_conta_a_receber_vencendo", nome: "Conta a receber vencendo", sub: "No dia do vencimento, às 8h." },
    ...(temCrediario ? [{ tipo: "loja_parcelas_vencendo" as const, nome: "Parcelas do crediário vencendo", sub: "Um aviso por dia, com as parcelas que vencem." }] : []),
    { tipo: "loja_conta_atrasada", nome: "Conta atrasada", sub: celular ? "No dia seguinte, se continuar em aberto." : "No dia seguinte, se a conta continuar em aberto." },
  ];
}

function Linhas({ avisos, temCrediario, celular }: { avisos: Avisos; temCrediario: boolean; celular: boolean }) {
  const estado = avisos.aparelho;
  const doAparelho = estado === "ativo" ? "Ligados. Chegam mesmo com a Aura fechada."
    : estado === "bloqueado" ? TEXTO_DO_CONVITE.bloqueado
      : estado === "indisponivel" ? "Este navegador não recebe avisos." : "Desligados neste aparelho.";
  const linha = (nome: string, sub: string, ligada: boolean, onPress: () => void, desligado?: boolean) => (
    <View key={nome} style={[s.linha, celular && { borderRadius: 12, backgroundColor: Colors.bg3, borderColor: T.linha, paddingVertical: 5 }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text style={{ fontSize: celular ? 13.5 : 13, fontWeight: "600", color: Colors.ink }}>{nome}</Text>
        <Text style={{ fontSize: 11.5, lineHeight: 16, color: T.tinta3 }}>{sub}</Text>
      </View>
      <Chave ligada={ligada} onPress={onPress} rotulo={nome} desligado={desligado} />
    </View>
  );
  return (
    <View style={{ gap: celular ? 5 : 6 }}>
      {linha("Avisos neste aparelho", doAparelho, avisos.ligado, avisos.alternarAparelho, avisos.mudando || estado === "indisponivel" || estado === "carregando")}
      {linhasDosAvisos(temCrediario, celular).map((l) => linha(l.nome, l.sub, avisos.recebe(l.tipo), () => avisos.alternarTipo(l.tipo)))}
    </View>
  );
}

export function BalaoDosAvisos({ avisos, temCrediario, onFechar }: { avisos: Avisos; temCrediario: boolean; onFechar: () => void }) {
  return (
    <View role="dialog" aria-label="Avisos do calendário" style={s.balao} testID="cal-avisos">
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: Fonts.heading, fontSize: 26, lineHeight: 28, color: Colors.ink }}>O que me avisa</Text>
          <Text style={{ fontSize: 12.5, color: T.tinta2 }}>Os avisos chegam no celular e no computador.</Text>
        </View>
        <Fechar onPress={onFechar} />
      </View>
      <Linhas avisos={avisos} temCrediario={temCrediario} celular={false} />
      <Text style={{ fontSize: 11.5, lineHeight: 17, color: T.tinta3 }}>Recebe quem tem acesso ao Financeiro. No iPhone, os avisos chegam depois que você adiciona a Aura à tela de início.</Text>
    </View>
  );
}

const EXEMPLOS = [
  { hora: "8:00", titulo: "2 contas a pagar vencem hoje", texto: "Internet e Bella Jeans · R$ 2.279,90", crediario: false },
  { hora: "8:00", titulo: "3 parcelas do crediário vencem hoje", texto: "R$ 550,00 a receber de 3 clientes", crediario: true },
  { hora: "ontem", titulo: "Uma conta ficou atrasada", texto: "Malhas Sul · R$ 1.460,00 venceu dia 08/01", crediario: false },
];

export function TelaDosAvisos({ avisos, temCrediario, onVoltar }: { avisos: Avisos; temCrediario: boolean; onVoltar: () => void }) {
  return (
    <View style={{ gap: 14 }} testID="cal-avisos">
      <View>
        <Pressable onPress={onVoltar} accessibilityRole="button" accessibilityLabel="Voltar ao Calendário" style={{ height: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ fontSize: 20, lineHeight: 22, color: Colors.violet3 }}>‹</Text>
          <Text style={{ fontSize: 14, fontWeight: "600", color: Colors.violet3 }}>Calendário</Text>
        </Pressable>
        <Text role="heading" style={{ fontFamily: Fonts.heading, fontSize: 36, lineHeight: 42, letterSpacing: -0.7, color: Colors.ink }}>Avisos<Text style={{ color: Colors.violet3 }}>.</Text></Text>
        <Text style={{ fontSize: 13, lineHeight: 18, color: T.tinta2 }}>Recebe quem tem acesso ao Financeiro.</Text>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={s.secao}>Como chega no celular</Text>
        <Text style={{ fontSize: 12.5, lineHeight: 17, color: T.tinta2 }}>Tocar no aviso abre direto a conta ou as parcelas daquele dia.</Text>
        {EXEMPLOS.filter((e) => temCrediario || !e.crediario).map((e) => (
          <View key={e.titulo} style={s.exemplo}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
              <View style={{ width: 16, height: 16, borderRadius: 5, backgroundColor: Colors.violet }} />
              <Text style={[s.secao, { flex: 1, letterSpacing: 0.9 }]}>Aura.</Text>
              <Text style={{ fontSize: 11, fontWeight: "500", color: T.tinta3 }}>{e.hora}</Text>
            </View>
            <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: "700", color: Colors.ink }}>{e.titulo}</Text>
            <Text style={{ fontSize: 13, lineHeight: 18, color: T.tinta2 }}>{e.texto}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        <Text style={s.secao}>O que me avisa</Text>
        <Linhas avisos={avisos} temCrediario={temCrediario} celular />
      </View>
      <Text style={{ fontSize: 12, lineHeight: 17, color: T.tinta3 }}>No iPhone, adicione a Aura à tela de início.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  convite: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14, marginBottom: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: T.violetaD, borderWidth: 1, borderColor: T.linha },
  icone: { width: 44, height: 44, borderRadius: 12, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  ligar: { backgroundColor: Colors.violet, borderRadius: 10, minHeight: 44, paddingVertical: 9, paddingHorizontal: 14, justifyContent: "center" },
  agoraNao: { minHeight: 44, borderWidth: 1, borderColor: T.linha, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, justifyContent: "center" },
  linha: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 11, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: T.casa },
  balao: { position: "absolute", right: 0, top: 44, zIndex: 40, width: 388, maxWidth: "100%", gap: 12, padding: 16, borderRadius: 16, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linhaForte, ...({ boxShadow: T.sombra } as any) },
  secao: { fontSize: 11, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: T.tinta3 },
  exemplo: { gap: 3, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: T.linha, backgroundColor: Colors.bg3 },
});
