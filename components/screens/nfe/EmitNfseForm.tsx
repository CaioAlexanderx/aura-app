// ============================================================
// AURA. — Emissão avulsa de NFS-e (aba "Emitir NFS-e" da tela Notas)
//
// 02/12/2026 (hotfix): o formulário chamava a rota antiga do provedor
// (/nfe/emit/nfse), que quebrava antes de chegar à Receita. Agora vai pelo
// emissor nacional (POST /companies/:id/nfse), o mesmo que emite as notas do
// Caixa e das vendas. Só aparece com a loja emitindo (AbaEmitirNfse).
//   - Código do serviço e ISS vazios = os da configuração da NFS-e da loja.
//   - Uma chave por nota: repetir o envio depois de uma queda não emite duas.
//   - Depois de emitir, o resultado fica na tela, com a folha A4 (PDF).
// ============================================================
import { useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator } from "react-native";
import { Colors } from "@/constants/colors";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { request } from "@/services/api";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { abrirPdfDaNfseAvulsa } from "@/components/nfse/nfseAcoes";
import { ns } from "./shared";
import { CampoCodigoTributacao } from "@/components/nfse/CampoCodigoTributacao";
import { carregarListaServicosNfse } from "@/hooks/useListaServicosNfse";
import { acharServico } from "@/utils/nfseServico";

type Resposta = {
  nfse_id: string;
  status: string;
  nfse_number?: string | null;
  rejection_reason?: string | null;
  aguardando_confirmacao?: boolean;
};

export type Resultado =
  | { tipo: "autorizada"; nfseId: string; numero: string | null }
  | { tipo: "aguardando"; nfseId: string }
  | { tipo: "recusada"; motivo: string };

const MSG_RECUSA_SEM_TEXTO = "A Receita não aceitou a nota. Confira os dados e tente de novo.";

function novaChave(): string {
  return "avulsa-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

/** "1.500,00" → 1500; "150,5" → 150.5; "150.50" → 150.5. Inválido → null. */
export function numeroOuNada(v: string): number | null {
  let t = String(v || "").trim();
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Resposta do servidor → o que a tela mostra. */
export function resultadoDe(r: Resposta): Resultado {
  if (r.status === "autorizada") return { tipo: "autorizada", nfseId: String(r.nfse_id), numero: r.nfse_number ? String(r.nfse_number) : null };
  if (r.aguardando_confirmacao || r.status === "pendente") return { tipo: "aguardando", nfseId: String(r.nfse_id) };
  return { tipo: "recusada", motivo: r.rejection_reason || MSG_RECUSA_SEM_TEXTO };
}

export function EmitNfseForm({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const { token } = useAuthStore() as any;
  const [recipientName, setRecipientName] = useState("");
  const [recipientDoc, setRecipientDoc] = useState("");
  const [description, setDescription] = useState("");
  const [serviceCode, setServiceCode] = useState("");
  // texto de busca no campo do código, sem opção escolhida (o código fica vazio)
  const [buscandoCodigo, setBuscandoCodigo] = useState(false);
  const [value, setValue] = useState("");
  const [issRate, setIssRate] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const chave = useRef<string | null>(null);

  function mostrar(r: Resultado) {
    setResultado(r);
    chave.current = null;
    qc.invalidateQueries({ queryKey: ["nfe-docs", companyId] });
    if (r.tipo === "recusada") return; // os dados ficam para corrigir
    setRecipientName(""); setRecipientDoc(""); setDescription(""); setServiceCode("");
    setValue(""); setIssRate(""); setRecipientEmail("");
  }

  const emitMut = useMutation({
    mutationFn: (body: any) => request<Resposta>("/companies/" + companyId + "/nfse", { method: "POST", body, timeout: 60000, retry: 0 }),
    onSuccess: (res) => mostrar(resultadoDe(res)),
    onError: (err: any) => {
      const d = err?.data;
      // 422 (recusada) e 502 (erro) trazem a nota: mostra o motivo dela.
      if (d && d.nfse_id && d.status) { mostrar(resultadoDe(d)); return; }
      // Sem resposta (queda, tempo): a mesma chave no próximo toque — não emite duas.
      toast.error(err?.message || "Não deu para emitir agora. Tente de novo.");
    },
  });

  async function handleEmit() {
    const doc = recipientDoc.replace(/\D/g, "");
    const valor = numeroOuNada(value);
    const codigo = serviceCode.replace(/\D/g, "");
    const iss = issRate.trim() ? numeroOuNada(issRate) : null;
    if (!description.trim()) { toast.error("Escreva a descrição do serviço"); return; }
    if (valor == null || valor <= 0) { toast.error("Informe o valor do serviço"); return; }
    if (doc && doc.length !== 11 && doc.length !== 14) { toast.error("O CPF tem 11 números e o CNPJ, 14"); return; }
    if (buscandoCodigo) { toast.error("Escolha o serviço na lista ou apague o texto para usar o da configuração."); return; }
    if (serviceCode.trim() && codigo.length !== 6) { toast.error("O código do serviço tem 6 números (ex.: 140601). Deixe vazio para usar o da configuração."); return; }
    // 22/12/2026: código fora da Lista de Serviços Nacional volta da Receita
    // (E0310, caso de 05/12). Sem a lista carregada, segue só a conferência
    // dos 6 números, como antes.
    if (codigo) {
      let lista = null;
      try { lista = await carregarListaServicosNfse(); } catch (_) { lista = null; }
      if (lista && !acharServico(lista, codigo)) { toast.error("Esse código não está na lista de serviços do governo. Escolha na lista ou deixe vazio para usar o da configuração."); return; }
    }
    if (issRate.trim() && (iss == null || iss < 0 || iss > 5)) { toast.error("O ISS vai de 0 a 5%. Deixe vazio para usar o da configuração."); return; }
    if (!chave.current) chave.current = novaChave();
    setResultado(null);
    emitMut.mutate({
      idempotency_key: chave.current,
      service_description: description.trim(),
      service_amount: valor,
      service_code: codigo || undefined,
      iss_rate: iss == null ? undefined : iss,
      recipient_name: recipientName.trim() || undefined,
      recipient_doc: doc || undefined,
      recipient_email: recipientEmail.trim() || undefined,
    });
  }

  const corDoResultado = resultado?.tipo === "recusada" ? Colors.red : resultado?.tipo === "autorizada" ? Colors.green : Colors.amber;
  const fundoDoResultado = resultado?.tipo === "recusada" ? Colors.redD : resultado?.tipo === "autorizada" ? Colors.greenD : Colors.amberD;

  return (
    <View style={ns.formCard}>
      <Text style={ns.formTitle}>Emitir NFS-e (Nota de Serviço)</Text>
      <Text style={ns.formHint}>Preencha os dados do serviço prestado. O tomador é opcional.</Text>
      <View style={ns.formRow}>
        <View style={{ flex: 1 }}><Text style={ns.fLabel}>Nome do tomador</Text><TextInput style={ns.fInput} value={recipientName} onChangeText={setRecipientName} placeholder="Razão social ou nome" placeholderTextColor={Colors.ink3} /></View>
        <View style={{ flex: 1 }}><Text style={ns.fLabel}>CNPJ/CPF do tomador</Text><TextInput style={ns.fInput} value={recipientDoc} onChangeText={setRecipientDoc} placeholder="00.000.000/0001-00" placeholderTextColor={Colors.ink3} keyboardType="number-pad" testID="nfse-avulsa-doc" /></View>
      </View>
      <View style={ns.formRow}><View style={{ flex: 1 }}>
        <CampoCodigoTributacao
          codigo={serviceCode}
          onCodigo={setServiceCode}
          label="Código do serviço"
          optional="vazio: o da configuração"
          testIDBase="nfse-avulsa"
          onBuscando={setBuscandoCodigo}
          foraDaListaBarra
        />
      </View></View>
      <View style={ns.formRow}><View style={{ flex: 2 }}><Text style={ns.fLabel}>Descrição do serviço *</Text><TextInput style={[ns.fInput, { minHeight: 60 }]} value={description} onChangeText={setDescription} placeholder="Descreva o serviço prestado..." placeholderTextColor={Colors.ink3} multiline testID="nfse-avulsa-descricao" /></View></View>
      <View style={ns.formRow}>
        <View style={{ flex: 1 }}><Text style={ns.fLabel}>Valor (R$) *</Text><TextInput style={ns.fInput} value={value} onChangeText={setValue} placeholder="0,00" placeholderTextColor={Colors.ink3} keyboardType="decimal-pad" testID="nfse-avulsa-valor" /></View>
        <View style={{ flex: 1 }}><Text style={ns.fLabel}>ISS (%)</Text><TextInput style={ns.fInput} value={issRate} onChangeText={setIssRate} placeholder="Vazio: o da configuração" placeholderTextColor={Colors.ink3} keyboardType="decimal-pad" testID="nfse-avulsa-iss" /></View>
      </View>
      <View style={ns.formRow}><View style={{ flex: 1 }}><Text style={ns.fLabel}>E-mail do tomador (envio automático)</Text><TextInput style={ns.fInput} value={recipientEmail} onChangeText={setRecipientEmail} placeholder="cliente@empresa.com" placeholderTextColor={Colors.ink3} autoCapitalize="none" keyboardType="email-address" /></View></View>
      <Pressable onPress={handleEmit} disabled={emitMut.isPending} style={[ns.emitBtn, emitMut.isPending && { opacity: 0.6 }]} accessibilityRole="button" testID="nfse-avulsa-emitir">{emitMut.isPending ? <ActivityIndicator color="#fff" size="small" /> : <Text style={ns.emitBtnText}>Emitir NFS-e</Text>}</Pressable>

      {resultado && (
        <View style={{ marginTop: 14, padding: 14, borderRadius: 12, borderWidth: 1, gap: 10, borderColor: corDoResultado, backgroundColor: fundoDoResultado }} testID={"nfse-avulsa-resultado-" + resultado.tipo}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: Colors.ink }}>
            {resultado.tipo === "autorizada"
              ? (resultado.numero ? "NFS-e nº " + resultado.numero + " autorizada" : "NFS-e autorizada")
              : resultado.tipo === "aguardando"
                ? "Enviada. Aguardando a confirmação da Receita"
                : "A nota não foi emitida"}
          </Text>
          <Text style={{ fontSize: 13, color: Colors.ink3, lineHeight: 19 }}>
            {resultado.tipo === "autorizada"
              ? "A folha A4 da nota (DANFSe) está pronta para imprimir ou mandar ao cliente."
              : resultado.tipo === "aguardando"
                ? "Não emita de novo. A nota fica autorizada assim que a Receita confirmar."
                : resultado.motivo}
          </Text>
          {resultado.tipo === "autorizada" && (
            <Pressable
              onPress={() => abrirPdfDaNfseAvulsa({ companyId, nfseId: resultado.nfseId, token })}
              style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 10, backgroundColor: Colors.violet }}
              accessibilityRole="button"
              testID="nfse-avulsa-pdf"
            >
              <Text style={{ color: "#fff", fontSize: 14, fontWeight: "700" }}>Abrir folha A4 (PDF)</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
