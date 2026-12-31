// ============================================================
// AURA. — A folha do comprovante: para quem vai, pronto para enviar e o erro
// (plano 2027, 4B). Embaixo no celular, no meio da tela no computador.
// ============================================================
import { useState } from "react";
import { Linking, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { C, WEB, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { IconeNoTom, Traco } from "@/components/painel-vidro/pecas";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { LinkCentral } from "@/components/vendidos/pecas";
import { BotaoCheio } from "@/components/volta/VoltaCombinada";
import { encaminharLeitura } from "@/hooks/useGlobalBarcodeScanner";
import { useLeitorNoCampo } from "@/hooks/useLeitorNoCampo";
import { TELEFONE_MAX_CARACTERES, formatarTelefone } from "@/utils/telefone";
import { copyText } from "@/utils/clipboard";
import { TEXTOS_COMPROVANTE as T, enderecoDoWhatsapp, erroDoWhatsapp, mensagemDoComprovante, primeiroNomeDe } from "@/utils/comprovanteDaVenda";
import type { Pedido, Salvo } from "./MandarComprovante";

export const D = {
  conversa: "M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z",
  certo: "M20 6L9 17l-5-5",
  semRede: "M1 1l22 22 M16.72 11.06A10.94 10.94 0 0119 12.55 M5 12.55a10.94 10.94 0 015.17-2.39 M10.71 5.05A16 16 0 0122.58 9 M1.42 9a15.91 15.91 0 014.7-2.88 M8.53 16.11a6 6 0 016.95 0 M12 20h.01",
  denovo: "M23 4v6h-6 M20.49 15a9 9 0 11-2.12-9.36L23 10",
};

const CAMPO: any = {
  minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.fld, paddingHorizontal: 14,
  ...tx(16, C.ink, "600", { lineHeight: undefined }), ...(WEB ? { outlineStyle: "none" } : {}),
};

/** O campo que precisa de atenção acende em violeta: sem vermelho nem âmbar. */
const COM_LUZ: any = { borderColor: C.ring, ...(WEB ? { boxShadow: "0 0 0 3px rgba(124,58,237,.22), 0 0 18px rgba(124,58,237,.28)" } : {}) };

function Campo({ rotulo, valor, escrever, erro, testID, ...resto }: { rotulo: string; valor: string; escrever: (v: string) => void; erro?: string | null; testID: string } & Record<string, any>) {
  const [foco, setFoco] = useState(false);
  // Um bipe com o cursor aqui não vira texto no campo (com a folha aberta, o Caixa não começa outra venda).
  const ligar = useLeitorNoCampo({ escrever, onLeitura: encaminharLeitura });
  return (
    <View style={{ gap: 6 }}>
      <Text style={tx(13, C.ink2, "700", { lineHeight: 18 })}>{rotulo}</Text>
      <TextInput
        ref={ligar} testID={testID} value={valor} onChangeText={escrever} accessibilityLabel={rotulo} autoComplete="off"
        onFocus={() => setFoco(true)} onBlur={() => setFoco(false)} placeholderTextColor={C.ink3}
        style={[CAMPO, foco && { borderColor: C.ring }, !!erro && COM_LUZ]} {...resto}
      />
      {erro ? <Text testID={testID + "-erro"} accessibilityLiveRegion="polite" style={tx(13, C.ink, "600", { lineHeight: 18 })}>{erro}</Text> : null}
    </View>
  );
}

/** Dentro do toque, sempre: `window.open` depois de um `await` é bloqueado. */
function abrirWhatsapp(url: string) {
  if (Platform.OS === "web") { if (typeof window !== "undefined") window.open(url, "_blank", "noopener"); }
  else Linking.openURL(url).catch(() => {});
}

export function FolhaDoComprovante({ loja, temCliente, nome, whatsapp, onNome, onWhatsapp, pedido, onPedir, salvo, onSalvar, onFechar, onNovaVenda }: {
  loja: string;
  /** A venda já tem cliente: nada é salvo, e a cliente dela não muda. */
  temCliente: boolean;
  nome: string; whatsapp: string; onNome: (v: string) => void; onWhatsapp: (v: string) => void;
  pedido: Pedido; onPedir: () => void;
  salvo: Salvo; onSalvar: () => void;
  onFechar: () => void; onNovaVenda: () => void;
}) {
  useCfgBase();
  const [falta, setFalta] = useState<string | null>(null);
  /** `mandou`: já tocou em mandar. `abriu`: o WhatsApp abriu nesse toque. */
  const [mandou, setMandou] = useState(false);
  const [abriu, setAbriu] = useState(false);
  const primeiro = primeiroNomeDe(nome);
  const vaiSalvar = !temCliente && !!primeiro && !!whatsapp.trim() && !erroDoWhatsapp(whatsapp);

  const abrir = () => {
    if (!pedido.url) return;
    abrirWhatsapp(enderecoDoWhatsapp(whatsapp, mensagemDoComprovante({ nome, loja, url: pedido.url })));
    setAbriu(true);
  };
  const mandar = () => {
    const e = erroDoWhatsapp(whatsapp);
    setFalta(e);
    if (e) return;
    abrir();
    setMandou(true);
    onSalvar();
  };

  const erro = mandou && !!pedido.erro;
  const pronto = mandou && !!pedido.url;
  const linhaDaCliente = salvo?.estado === "salvo" && salvo.cliente
    ? (salvo.cliente.situacao === "ja_existia" && salvo.cliente.primeiro_nome && primeiroNomeDe(salvo.cliente.primeiro_nome) !== primeiro
      ? T.jaExistia(salvo.cliente.primeiro_nome) : T.salva(salvo.cliente.primeiro_nome || primeiro))
    : null;

  return (
    <ResponsiveSheet visible onClose={onFechar} maxWidth={480} dataSet={{ cfgRoot: "" }} sheetStyle={[superficie("solid", 24), { padding: 0 }] as any}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 20, gap: 14 }} testID="folha-comprovante">
        {pronto || erro ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }} {...({ role: "status" } as any)}>
              <IconeNoTom d={erro ? D.semRede : D.certo} tom={erro ? "acao" : "bom"} lado={44} raio={15} tam={21} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text accessibilityRole="header" testID="comprovante-estado" style={tx(19, C.ink, "800", { letterSpacing: -0.38, lineHeight: 24 })}>{erro ? T.erroTitulo : T.pronto}</Text>
                <Text style={tx(14, C.ink2, "400", { lineHeight: 20 })}>{erro ? pedido.erro : abriu ? T.confira : T.falta}</Text>
              </View>
            </View>
            {erro ? (
              <BotaoCheio d={D.denovo} onPress={onPedir} testID="comprovante-tentar">{T.tentar}</BotaoCheio>
            ) : (
              <>
                {linhaDaCliente ? <Text testID="comprovante-cliente" style={tx(13.5, C.ink2, "400", { lineHeight: 20 })}>{linhaDaCliente}</Text> : null}
                {salvo?.estado === "erro" ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12 } as any}>
                    <Text testID="comprovante-cliente-erro" style={tx(13.5, C.ink2, "400", { lineHeight: 20, flexShrink: 1 })}>{T.naoSalvou(primeiro)}</Text>
                    <LinkCentral onPress={onSalvar} testID="comprovante-cliente-tentar">{T.salvarDeNovo}</LinkCentral>
                  </View>
                ) : null}
                {abriu ? null : <BotaoCheio d={D.conversa} onPress={abrir} testID="comprovante-abrir">{T.abrir}</BotaoCheio>}
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                  {abriu ? <Pilula onPress={abrir} testID="comprovante-abrir-de-novo" estilo={{ flexGrow: 1, flexBasis: 140 }}>{T.abrirDeNovo}</Pilula> : null}
                  <Pilula onPress={() => { if (pedido.url) copyText(pedido.url, T.copiado); }} testID="comprovante-copiar" estilo={{ flexGrow: 1, flexBasis: 140 }}>{T.copiar}</Pilula>
                </View>
              </>
            )}
            <Pilula on onPress={() => { onFechar(); onNovaVenda(); }} testID="comprovante-nova-venda" estilo={{ minHeight: 48 }}>{T.novaVenda}</Pilula>
            <LinkCentral onPress={onFechar} testID="comprovante-fechar">{T.fechar}</LinkCentral>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={tx(19, C.ink, "800", { letterSpacing: -0.38 })}>{T.titulo}</Text>
            <Campo rotulo={T.campoNome} valor={nome} escrever={onNome} testID="comprovante-nome" maxLength={120} autoCapitalize="words" editable={!mandou} />
            <Campo rotulo={T.campoWhatsapp} valor={formatarTelefone(whatsapp)} escrever={(v: string) => { setFalta(null); onWhatsapp(formatarTelefone(v)); }} testID="comprovante-whatsapp"
              keyboardType="phone-pad" inputMode="tel" placeholder={T.exemploWhatsapp} maxLength={TELEFONE_MAX_CARACTERES} erro={falta} editable={!mandou} />
            {vaiSalvar ? <Text testID="comprovante-fica" style={tx(13.5, C.ink2, "400", { lineHeight: 20 })}>{T.ficaSalva(primeiro)}</Text> : null}
            <BotaoCheio d={D.conversa} onPress={mandar} ocupado={mandou} testID="comprovante-mandar">{mandou ? T.preparando : T.mandar}</BotaoCheio>
            <LinkCentral onPress={onFechar} testID="comprovante-agora-nao">{T.agoraNao}</LinkCentral>
          </>
        )}
      </ScrollView>
    </ResponsiveSheet>
  );
}
