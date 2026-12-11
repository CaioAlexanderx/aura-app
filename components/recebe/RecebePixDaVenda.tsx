// ============================================================
// Recebe na Aura — Pix do Caixa na tela final da venda (RA-10, 11/12/2026)
//
// O servidor estava pronto desde 25/11 (Aura-backend, routes/pdvRecebePix.js);
// faltava a tela. Na tela final de uma venda com parte em Pix:
//   1. O cartão só aparece se GET /pdv/recebe-pix/disponivel disser sim
//      (trava RECEBE_NA_AURA_ENABLED ligada, split e aviso configurados,
//      subconta da loja aprovada). Com a trava desligada, nada muda na tela.
//   2. A lojista toca "Gerar QR do Pix": a cobrança nasce na subconta da
//      loja. O QR é desenhado aqui, a partir do copia-e-cola.
//   3. Enquanto espera, a tela pergunta ao servidor a cada 3 s (só banco; a
//      confirmação vem do aviso da Asaas). Pago → "Pix recebido".
//   4. Desistiu: "Cancelar este Pix" cancela a cobrança na Asaas. A venda
//      não é cancelada (a lojista troca a forma ou cancela a venda, como hoje).
//   5. Sem CPF/CNPJ de quem paga, o servidor recusa (RECEBE_PIX_PEDE_CPF):
//      a tela pede o documento ali mesmo.
// Sair da tela não perde nada: o Pix segue vivo no servidor e a venda é
// confirmada quando o aviso chegar.
// A Aura nunca move dinheiro: nada aqui estorna nem devolve.
// ============================================================
import { useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { QrCode } from "@/components/QrCode";
import { copyText } from "@/utils/clipboard";
import { recebeApi, type RecebePixDaVenda as PixDaVenda } from "@/services/recebeApi";
import { RECEBE_NA_AURA_NAME } from "@/constants/recebeNaAura";
import {
  INTERVALO_DA_CONFERENCIA_MS, PEDE_DOCUMENTO, codigoDoErro, documentoValido, esperandoPagamento,
  pixQueVeioNoErro, podeGerar, textoDoErro,
} from "@/utils/recebePixDaVenda";

const fmt = (n: number) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

type Props = {
  companyId: string;
  saleId: string;
  /** Parte da venda em Pix (utils/recebePixDaVenda.valorPixDaVenda). */
  valorPix: number;
  /** CPF/CNPJ que a venda já conhece (CPF na nota), para não pedir de novo. */
  documentoDaVenda?: string | null;
  customerName?: string | null;
};

export function RecebePixDaVenda({ companyId, saleId, valorPix, documentoDaVenda, customerName }: Props) {
  const disp = useQuery({
    queryKey: ["recebe-pix-disponivel", companyId],
    queryFn: () => recebeApi.pixDisponivel(companyId),
    enabled: !!companyId && valorPix > 0,
    retry: false,
    staleTime: 60_000,
  });

  const [pix, setPix] = useState<PixDaVenda | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pedeDoc, setPedeDoc] = useState(false);
  const [doc, setDoc] = useState("");
  // O copia-e-cola da criação. A conferência não devolve o QR de novo.
  const [payload, setPayload] = useState<string | null>(null);

  // Conferência curta enquanto o Pix está vivo. Só banco no servidor.
  useQuery({
    queryKey: ["recebe-pix-venda", companyId, saleId],
    queryFn: async () => {
      const atual = await recebeApi.pixDaVenda(companyId, saleId);
      setPix((antes) => ({ ...atual, pix: atual.pix || (esperandoPagamento(atual.status) ? antes?.pix || null : null) }));
      return atual;
    },
    enabled: !!pix && esperandoPagamento(pix.status),
    refetchInterval: INTERVALO_DA_CONFERENCIA_MS,
    retry: false,
  });

  if (!(valorPix > 0) || !disp.data || !disp.data.disponivel) return null;

  async function gerar() {
    if (ocupado) return;
    setErro(null);
    const documento = pedeDoc ? doc : (documentoDaVenda || "");
    if (pedeDoc && !documentoValido(doc)) {
      setErro("Digite um CPF (11 números) ou CNPJ (14 números).");
      return;
    }
    setOcupado(true);
    try {
      const customer = documento && documentoValido(documento)
        ? { name: customerName || undefined, cpf_cnpj: documento.replace(/\D/g, "") }
        : null;
      const r = await recebeApi.gerarPixDaVenda(companyId, saleId, customer);
      setPix(r);
      if (r.pix?.payload) setPayload(r.pix.payload);
      setPedeDoc(false);
    } catch (e: any) {
      if (codigoDoErro(e) === PEDE_DOCUMENTO) setPedeDoc(true);
      const veio = pixQueVeioNoErro(e);
      if (veio) setPix(veio);
      setErro(textoDoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  async function cancelar() {
    if (ocupado) return;
    setErro(null);
    setOcupado(true);
    try {
      setPix(await recebeApi.cancelarPixDaVenda(companyId, saleId));
      setPayload(null);
    } catch (e: any) {
      const veio = pixQueVeioNoErro(e);
      if (veio) setPix(veio);
      setErro(textoDoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  const status = pix?.status || "nenhum";
  const copiaECola = pix?.pix?.payload || payload;
  const valor = pix?.value ?? valorPix;

  return (
    <View style={s.box} testID="recebe-pix">
      <Text style={s.titulo}>Pix pelo {RECEBE_NA_AURA_NAME}</Text>

      {status === "confirmado" ? (
        <View style={s.okLinha} testID="recebe-pix-confirmado">
          <Text style={s.okTexto}>Pix recebido: {fmt(valor)}</Text>
        </View>
      ) : esperandoPagamento(status) && copiaECola ? (
        <View style={s.qrArea} testID="recebe-pix-aguardando">
          <Text style={s.valor}>{fmt(valor)}</Text>
          <View style={s.qr}><QrCode value={copiaECola} size={200} /></View>
          <Pressable
            onPress={() => copyText(copiaECola, "Pix copia e cola copiado")}
            style={s.botaoSecundario}
            accessibilityRole="button"
            testID="recebe-pix-copiar"
          >
            <Text style={s.botaoSecundarioTexto}>Copiar Pix copia e cola</Text>
          </Pressable>
          <View style={s.esperaLinha}>
            <ActivityIndicator size="small" color={Colors.violet} />
            <Text style={s.espera}>Esperando o pagamento. A venda é confirmada sozinha quando o Pix cair.</Text>
          </View>
          <Pressable onPress={cancelar} disabled={ocupado} accessibilityRole="button" testID="recebe-pix-cancelar">
            <Text style={s.link}>Cancelar este Pix</Text>
          </Pressable>
        </View>
      ) : (
        <View style={s.gerarArea}>
          {status === "expirado" && <Text style={s.aviso}>O Pix anterior venceu sem pagamento.</Text>}
          {status === "cancelado" && <Text style={s.aviso}>O Pix anterior foi cancelado.</Text>}
          {pedeDoc && (
            <TextInput
              value={doc}
              onChangeText={setDoc}
              placeholder="CPF ou CNPJ de quem paga"
              keyboardType="number-pad"
              style={s.input}
              testID="recebe-pix-documento"
            />
          )}
          {podeGerar(status) && (
            <Pressable
              onPress={gerar}
              disabled={ocupado}
              style={[s.botao, ocupado && s.botaoOcupado]}
              accessibilityRole="button"
              testID="recebe-pix-gerar"
            >
              <Text style={s.botaoTexto}>
                {ocupado ? "Gerando…" : status === "nenhum" ? `Gerar QR do Pix (${fmt(valorPix)})` : "Gerar outro QR"}
              </Text>
            </Pressable>
          )}
          {status === "nenhum" && !pedeDoc && (
            <Text style={s.dica}>A cliente paga pelo QR e a venda é confirmada sozinha, sem conferir extrato.</Text>
          )}
        </View>
      )}

      {pix?.atencao_texto ? <Text style={s.atencao} testID="recebe-pix-atencao">{pix.atencao_texto}</Text> : null}
      {erro ? <Text style={s.erro} testID="recebe-pix-erro">{erro}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  box: { width: "100%", borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 14, marginTop: 12, gap: 8 },
  titulo: { fontSize: 11, color: Colors.ink3, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  valor: { fontSize: 22, fontWeight: "800", color: Colors.ink, textAlign: "center" },
  qrArea: { alignItems: "center", gap: 10 },
  qr: { padding: 10, backgroundColor: "#ffffff", borderRadius: 10 },
  gerarArea: { gap: 8 },
  botao: { minHeight: 44, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  botaoOcupado: { opacity: 0.6 },
  botaoTexto: { color: "#ffffff", fontWeight: "700", fontSize: 14 },
  botaoSecundario: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: Colors.violet, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  botaoSecundarioTexto: { color: Colors.violet, fontWeight: "700", fontSize: 14 },
  esperaLinha: { flexDirection: "row", alignItems: "center", gap: 8 },
  espera: { flex: 1, fontSize: 13, color: Colors.ink2 },
  link: { fontSize: 13, color: Colors.ink3, textDecorationLine: "underline", paddingVertical: 8 },
  okLinha: { borderRadius: 10, padding: 12, backgroundColor: Colors.greenD },
  okTexto: { fontSize: 15, fontWeight: "700", color: Colors.green },
  dica: { fontSize: 12, color: Colors.ink3 },
  aviso: { fontSize: 13, color: Colors.ink2 },
  input: { minHeight: 44, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, paddingHorizontal: 12, color: Colors.ink, fontSize: 15 },
  atencao: { fontSize: 13, color: Colors.amber, lineHeight: 18 },
  erro: { fontSize: 13, color: Colors.red, lineHeight: 18 },
});
