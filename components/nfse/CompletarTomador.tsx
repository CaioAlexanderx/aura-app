// ============================================================
// AURA. — "Completar o cliente" da NFS-e pendente
//
// CPF ou CNPJ (com dígito verificador) e o nome de quem contratou, mandados
// em POST /origem/:tipo/:id/completar — o backend grava o tomador nesta
// prestação e emite. Não mexe no cadastro do cliente.
//
// F2-1 entrega B (22/12/2026): a caixinha "Serviço entregue fora da loja"
// mora aqui também (mockup reforma-2027/f2-1-entrega-b-mockup). Ligada e
// sem endereço completo no cadastro, pede CEP, número e complemento — só
// para esta nota. Pendência só de endereço (o cliente já tem CPF/CNPJ e
// nome): pedeDocumento=false e os campos do documento somem. Botões com
// 44 px de altura (toque).
// ============================================================
import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { Colors } from "@/constants/colors";
import { toast } from "@/components/Toast";
import { nfseAutomaticaApi, type OrigemNfse, type SituacaoNfse } from "@/services/nfseAutomaticaApi";
import { docValido, estadoDoDoc, mascararDoc, mensagemDoDoc } from "@/utils/nfseAutomatica";
import { onlyDigits } from "@/lib/validators";
import type { ClienteDaNfse, TomadorNfse } from "@/services/nfseAutomaticaApi";
import {
  ENDERECO_DIGITADO_VAZIO, clienteComEndereco, enderecoParaNota, enderecoPronto, type EnderecoDigitado,
} from "@/utils/nfseEntregueFora";
import { CaixinhaEntregueFora, EnderecoDaNota, EnderecoDoCliente } from "./EntregueFora";

type Props = {
  companyId: string;
  tipo: OrigemNfse;
  id: string;
  docInicial?: string | null;
  nomeInicial?: string | null;
  onFeito: (s: SituacaoNfse) => void;
  onCancelar?: () => void;
  /** Pede CPF/CNPJ e nome (padrão). false = a pendência é só o endereço. */
  pedeDocumento?: boolean;
  /** A tentativa anterior foi "entregue fora da loja" (situação.entregue_fora). */
  entregueForaInicial?: boolean;
  /** Endereço já digitado no "Emitir NFS-e" (segue para cá). */
  enderecoInicial?: EnderecoDigitado | null;
  /** Resumo do cliente da venda/OS (situação.cliente). */
  cliente?: ClienteDaNfse | null;
  /** Celular (menos de 420 px): campos na linha toda. */
  estreito?: boolean;
  /** A loja emite no 1.02 (situação.leiaute_102). Só aí a caixinha "entregue fora" aparece. */
  leiaute102?: boolean;
};

export function CompletarTomador({
  companyId, tipo, id, docInicial, nomeInicial, onFeito, onCancelar,
  pedeDocumento = true, entregueForaInicial = false, enderecoInicial = null, cliente = null, estreito = false,
  leiaute102 = false,
}: Props) {
  const [doc, setDoc] = useState(mascararDoc(docInicial || ""));
  const [nome, setNome] = useState(nomeInicial || "");
  const [enviando, setEnviando] = useState(false);
  // no 1.01 a caixinha não existe: nunca "entregue fora"
  const [fora, setFora] = useState(leiaute102 && !!entregueForaInicial);
  const [trocando, setTrocando] = useState(false);
  const [endereco, setEndereco] = useState<EnderecoDigitado>(enderecoInicial || ENDERECO_DIGITADO_VAZIO);
  const est = estadoDoDoc(doc);
  const msg = mensagemDoDoc(doc, { temProduto: false });
  const usaDoCliente = fora && clienteComEndereco(cliente) && !trocando;
  const pedeEndereco = fora && !usaDoCliente;
  const docOk = !pedeDocumento || (docValido(doc) && nome.trim().length >= 2);
  const enderecoOk = !pedeEndereco || enderecoPronto(endereco);
  // sem documento a pedir, algo do endereço tem de ir (o backend recusa corpo vazio)
  const temOQueMandar = pedeDocumento || pedeEndereco || usaDoCliente;
  const pode = docOk && enderecoOk && temOQueMandar && !enviando;

  function tomadorDoEnvio(): TomadorNfse {
    const t: TomadorNfse = pedeDocumento ? { doc: onlyDigits(doc), nome: nome.trim() } : {};
    if (pedeEndereco) t.endereco = enderecoParaNota(endereco);
    else if (usaDoCliente && !pedeDocumento && cliente && cliente.endereco) t.endereco = cliente.endereco;
    return t;
  }

  async function enviar() {
    if (!pode) return;
    setEnviando(true);
    try {
      // entregue_fora só vai quando a caixinha entra no jogo (ligada agora ou antes): sem ela, o pedido é o de antes
      const s = leiaute102 && (fora || entregueForaInicial)
        ? await nfseAutomaticaApi.completar(companyId, tipo, id, tomadorDoEnvio(), { entregueFora: fora })
        : await nfseAutomaticaApi.completar(companyId, tipo, id, tomadorDoEnvio());
      if (s && s.aviso) toast.info(s.aviso);
      onFeito(s);
    } catch (e: any) {
      toast.error((e && e.data && e.data.error) || (e && e.message) || "Não deu para completar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <View style={s.box} testID="nfse-completar">
      {pedeDocumento && (<>
      <Text style={s.lbl}>CPF ou CNPJ de quem contratou <Text style={{ color: Colors.red }}>*</Text></Text>
      <TextInput
        style={[s.in, est === "invalido" && { borderColor: Colors.red }, (est === "cpf" || est === "cnpj") && { borderColor: Colors.green }]}
        value={doc}
        onChangeText={(v) => setDoc(mascararDoc(v))}
        placeholder={onlyDigits(doc).length > 11 ? "00.000.000/0000-00" : "000.000.000-00"}
        placeholderTextColor={Colors.ink3}
        keyboardType="number-pad"
        maxLength={18}
        accessibilityLabel="CPF ou CNPJ de quem contratou"
        testID="nfse-completar-doc"
      />
      <Text style={[s.msg, msg.tom === "ok" && { color: Colors.green }, msg.tom === "erro" && { color: Colors.red }]}>{msg.texto}</Text>
      <Text style={s.lbl}>Nome de quem contratou <Text style={{ color: Colors.red }}>*</Text></Text>
      <TextInput
        style={s.in}
        value={nome}
        onChangeText={setNome}
        placeholder="Nome completo ou razão social"
        placeholderTextColor={Colors.ink3}
        accessibilityLabel="Nome de quem contratou"
        testID="nfse-completar-nome"
      />
      </>)}
      {leiaute102 && <View style={{ marginTop: pedeDocumento ? 6 : 0, gap: 8 }}>
        <CaixinhaEntregueFora value={fora} onChange={(v) => { setFora(v); if (!v) setTrocando(false); }} testID="nfse-completar-fora" />
        {usaDoCliente && <EnderecoDoCliente cliente={cliente} testID="nfse-completar-fora-cliente" />}
        {pedeEndereco && <EnderecoDaNota value={endereco} onChange={setEndereco} estreito={estreito} testID="nfse-completar-end" />}
      </View>}
      <View style={s.acoes}>
        {usaDoCliente && (
          <Pressable onPress={() => setTrocando(true)} style={s.btn} testID="nfse-completar-trocar">
            <Text style={s.btnTxt}>Trocar o endereço</Text>
          </Pressable>
        )}
        {onCancelar && !(estreito && pedeEndereco) && (
          <Pressable onPress={() => (trocando ? setTrocando(false) : onCancelar())} style={s.btn} testID="nfse-completar-cancelar">
            <Text style={s.btnTxt}>Voltar</Text>
          </Pressable>
        )}
        <Pressable
          onPress={enviar}
          disabled={!pode}
          style={[s.btn, s.btnPri, estreito && pedeEndereco && { flex: 1 }, !pode && { opacity: 0.5 }]}
          accessibilityState={{ disabled: !pode }}
          testID="nfse-completar-enviar"
        >
          {enviando ? <ActivityIndicator size="small" color="#fff" /> : <Text style={[s.btnTxt, { color: "#fff" }]}>Completar e emitir</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { width: "100%", gap: 6, padding: 10, borderRadius: 10, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border },
  lbl: { fontSize: 11, color: Colors.ink2, fontWeight: "700" },
  in: { minHeight: 44, borderWidth: 1, borderColor: Colors.border2, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: Colors.ink, backgroundColor: Colors.bg2 },
  msg: { fontSize: 11, color: Colors.ink3 },
  acoes: { flexDirection: "row", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", marginTop: 4 },
  btn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 9, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg4 },
  btnPri: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  btnTxt: { fontSize: 12, fontWeight: "700", color: Colors.ink },
});

export default CompletarTomador;
