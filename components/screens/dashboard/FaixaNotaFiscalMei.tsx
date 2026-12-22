// ============================================================
// AURA. — Faixa da nota fiscal no Painel da loja MEI (F1-3, decisão D3)
//
// Mockup aprovado em 21/12/2026 (reforma-2027/f1-3-painel-mei, "A faixa da
// nota fiscal"). No fluxo da página, acima do cartão principal, sem pop-up.
// Sem vermelho e sem a palavra "pendente". Liga em 28/12/2026 (horário de
// Brasília). Muda conforme o ponto em que a loja está (prontidão da NFC-e,
// F1-8, GET /companies/:id/nfce/ativacao):
//   a   sem nota ligada: "Ligar a nota fiscal" abre o convite que já existe
//       (os 3 passos do ConviteNotaFiscal) e "Começar" leva a Notas › NFC-e
//   b   sem inscrição estadual
//   c   pedido com a equipe Aura (estamos ligando)
//   d   nota ligada, emissão automática desligada: oferece ligar (D4: só
//       vira automática se o lojista ligar)
//   nota e automática ligadas: sem faixa.
// "Agora não" esconde por 7 dias, por empresa, neste aparelho.
// F1-4 (21/12/2026), "uma faixa fiscal por vez": quando o aviso das 150
// notas do Essencial aparece no Painel, o estado d (oferta da emissão
// automática) não aparece junto (prop semOfertaDaAutomatica).
// Nunca trava nada: é só um aviso com caminho.
// ============================================================
import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useNfceAtivacao } from "@/hooks/useNfceAtivacao";
import { nfceApi } from "@/services/nfceApi";
import { soVer } from "@/utils/nfceAtivacao";
import { PASSOS_DA_NOTA } from "@/components/nfe55/ConviteNotaFiscal";
import { abrirLink } from "@/components/nfse/nfseAcoes";
import { LINK_WHATSAPP_SUPORTE } from "@/utils/nfseAutomatica";
import { adiarFaixa, estadoDaFaixa, faixaAdiada, faixaDaNotaLigada, tituloDaRegraDaNota } from "@/utils/painelMei";

const ROTA_DA_NOTA = "/nfe?tab=nfce";

type Props = {
  companyId: string;
  /** Relógio (testes). */
  agora?: Date;
  /** F1-4: o aviso do limite de notas está no Painel; o estado d cede. */
  semOfertaDaAutomatica?: boolean;
};

export function FaixaNotaFiscalMei({ companyId, agora, semOfertaDaAutomatica }: Props) {
  const hoje = agora || new Date();
  const ligada = faixaDaNotaLigada(hoje);
  const tituloDaRegra = tituloDaRegraDaNota(hoje);
  const [adiada, setAdiada] = useState(() => faixaAdiada(companyId, hoje));
  const [convite, setConvite] = useState(false);
  const [mudando, setMudando] = useState(false);
  const { consulta, atualizar, avisarQueLigou } = useNfceAtivacao(companyId, ligada && !adiada);

  if (!ligada || adiada) return null;
  // Espera a primeira leitura; erro ou rota antiga = estado a.
  if (consulta.isLoading) return null;
  const p = consulta.data || null;
  const estado = estadoDaFaixa(p);
  if (!estado) return null;
  // Quem só vê a nota (não é dono) não liga a emissão automática.
  if (estado === "d" && p && soVer(p)) return null;
  // F1-4: uma faixa fiscal por vez; o aviso do limite de notas vem antes do d.
  if (estado === "d" && semOfertaDaAutomatica) return null;

  function agoraNao() {
    adiarFaixa(companyId, hoje);
    setAdiada(true);
  }
  const irParaNota = () => router.push(ROTA_DA_NOTA as any);

  async function ligarAutomatica() {
    if (!p || mudando) return;
    setMudando(true);
    try {
      await nfceApi.saveConfig(companyId, { auto_emit_nfce: true } as any);
      atualizar({ ...p, emissao_automatica: true });
      avisarQueLigou();
    } catch {
      toast.error("Não deu para mudar agora. Tente de novo em alguns minutos.");
    } finally {
      setMudando(false);
    }
  }

  if (estado === "a" && convite) {
    return (
      <View style={s.faixa} testID="faixa-nota-mei">
        <View style={s.tx}><Text style={s.t}>{tituloDaRegra}</Text></View>
        <View style={s.convite} testID="faixa-nota-mei-convite">
          <View style={s.passos}>
            {PASSOS_DA_NOTA.map(([t, d]) => (
              <View key={t} style={s.passo}><Text style={s.passoT}>{t}</Text><Text style={s.passoS}>{d}</Text></View>
            ))}
          </View>
          <View style={[s.ac, { marginTop: 10 }]}>
            <Botao tipo="go" rotulo="Começar" onPress={irParaNota} testID="faixa-nota-mei-comecar" />
            <Botao tipo="gh" rotulo="Agora não" onPress={agoraNao} testID="faixa-nota-mei-agora-nao" />
          </View>
        </View>
      </View>
    );
  }

  if (estado === "b") {
    return (
      <View style={s.faixa} testID="faixa-nota-mei">
        <View style={s.tx}>
          <Text style={s.t}>Falta um passo antes de ligar a nota: a inscrição estadual</Text>
          <Text style={s.sub}>Sem inscrição estadual, nenhum estado autoriza a nota de venda (NFC-e). Se a loja já tem, é só informar. Se não tem, o pedido é feito na Secretaria da Fazenda do seu estado; o seu contador ou o suporte da Aura ajudam.</Text>
          <Text style={s.obs}>Vende só serviço? A nota de serviço (NFS-e) não precisa de inscrição estadual e se liga em outro lugar.</Text>
        </View>
        <View style={s.ac}>
          <Botao tipo="go" rotulo="Já tenho a inscrição" onPress={irParaNota} testID="faixa-nota-mei-ie" />
          <Botao tipo="gh" rotulo="Falar com o suporte" onPress={() => abrirLink(LINK_WHATSAPP_SUPORTE)} testID="faixa-nota-mei-suporte" />
          <Botao tipo="lk" rotulo="Agora não" onPress={agoraNao} testID="faixa-nota-mei-agora-nao" />
        </View>
      </View>
    );
  }

  if (estado === "c") {
    return (
      <View style={s.faixa} testID="faixa-nota-mei">
        <View style={s.tx}>
          <Text style={s.t}>Estamos ligando a nota fiscal da loja</Text>
          <Text style={s.sub}>Recebemos o seu certificado. Quando terminar, avisamos aqui e a nota passa a sair do Caixa.</Text>
        </View>
        <View style={s.ac}>
          <Botao tipo="gh" rotulo="Ver o andamento" onPress={irParaNota} testID="faixa-nota-mei-andamento" />
        </View>
      </View>
    );
  }

  if (estado === "d") {
    return (
      <View style={[s.faixa, s.ok]} testID="faixa-nota-mei">
        <View style={s.tx}>
          <Text style={s.t}>A nota fiscal da loja está ligada</Text>
          <Text style={s.sub}>Quer que ela saia sozinha, assim que cada venda é finalizada? Você escolhe e pode desligar quando quiser.</Text>
        </View>
        <View style={s.ac}>
          <Botao tipo="go" rotulo="Ligar emissão automática" onPress={ligarAutomatica} desligado={mudando} testID="faixa-nota-mei-automatica" />
          <Botao tipo="gh" rotulo="Agora não" onPress={agoraNao} testID="faixa-nota-mei-agora-nao" />
        </View>
      </View>
    );
  }

  // a · sem nota ligada
  return (
    <View style={s.faixa} testID="faixa-nota-mei">
      <View style={s.ic}><Icon name="info" size={18} color="#fff" /></View>
      <View style={s.tx}>
        <Text style={s.t}>{tituloDaRegra}</Text>
        <Text style={s.sub}>A Aura nunca trava uma venda por falta de nota. Quando quiser, você liga a nota fiscal da loja e ela sai direto do Caixa.</Text>
      </View>
      <View style={s.ac}>
        <Botao tipo="go" rotulo="Ligar a nota fiscal" onPress={() => setConvite(true)} testID="faixa-nota-mei-ligar" />
        <Botao tipo="gh" rotulo="Agora não" onPress={agoraNao} testID="faixa-nota-mei-agora-nao" />
      </View>
    </View>
  );
}

function Botao({ tipo, rotulo, onPress, desligado, testID }: { tipo: "go" | "gh" | "lk"; rotulo: string; onPress: () => void; desligado?: boolean; testID: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desligado }}
      style={[s.btn, tipo === "go" ? s.go : tipo === "gh" ? s.gh : s.lk, desligado && { opacity: 0.6 }]}
      testID={testID}
    >
      <Text style={tipo === "go" ? s.goT : tipo === "gh" ? s.ghT : s.lkT}>{rotulo}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  faixa: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 12,
    paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16,
    backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.border2, marginBottom: 14,
  },
  ok: { backgroundColor: Colors.greenD, borderColor: "rgba(52,211,153,0.3)" },
  ic: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(139,92,246,0.55)" },
  tx: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0 },
  t: { fontSize: 14.5, lineHeight: 19, fontWeight: "700", color: Colors.ink },
  sub: { marginTop: 3, fontSize: 13, lineHeight: 19, color: Colors.ink2 },
  obs: { marginTop: 5, fontSize: 12, color: Colors.ink3 },
  ac: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  btn: { minHeight: 38, paddingHorizontal: 16, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  go: { backgroundColor: Colors.violet },
  gh: { borderWidth: 1.5, borderColor: Colors.border2 },
  lk: { paddingHorizontal: 6 },
  goT: { color: "#fff", fontWeight: "700", fontSize: 13.5 },
  ghT: { color: Colors.ink, fontWeight: "700", fontSize: 13.5 },
  lkT: { color: Colors.violet3, fontWeight: "700", fontSize: 13.5, textDecorationLine: "underline" },
  convite: { flexBasis: "100%", padding: 14, borderRadius: 14, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border },
  passos: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  passo: { flexGrow: 1, flexShrink: 1, flexBasis: 130, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border },
  passoT: { fontSize: 12.5, fontWeight: "700", color: Colors.ink },
  passoS: { fontSize: 12, color: Colors.ink2 },
});
