// ============================================================
// PapeisDaLoja — Configurações › Papéis da loja (artboard QRPapeis, contrato E5)
//
// Um QR em cada papel da loja: a cliente aponta a câmera, o WhatsApp abre com a mensagem pronta e ela envia.
// Dois interruptores (cupom e carnê) e o cartaz da vitrine, em A4 ou A5.
//
//   - O interruptor muda na hora (otimista); o servidor confirma. Se recusar, volta e a frase dele aparece.
//   - Com o papel ligado mas sem sair, a linha de baixo diz por quê (o `motivo` do servidor).
//   - Sem número, o cartaz não baixa: os botões ficam desligados e a frase diz o que fazer.
//   - Teclado: Tab chega no interruptor, Espaço e Enter ligam e desligam (role switch, aria-checked).
// O retrato mora em stores/waPapeis (a tela monta duas vezes e nada se perde).
// ============================================================
import React from "react";
import { View, Text, ActivityIndicator, Pressable } from "react-native";
import { toast } from "@/components/Toast";
import { QrCode } from "@/components/QrCode";
import { BtnPrimario, Meta, Pilula, Superficie, V, t } from "@/components/whatsapp/waVidro";
import { ESCURO } from "@/components/whatsapp/waVisual";
import { FOCO, useFocoVisivel } from "../conversasUi";
import { Interruptor } from "../respostas/RespostasDaAura";
import { CHAVES_PAPEL, type ChavePapel, type Papel } from "@/services/papeisApi";
import { lerPapeis, mudarPapel, useWaPapeis, useWaPapeisStore } from "@/stores/waPapeis";
import {
  dadosDoCartaz, fraseDoCartaz, imprimirCartaz, linkDoCartaz, tituloDoCartaz, type FormatoDoCartaz,
} from "@/utils/cartazWhatsapp";

const TEXTOS: Record<ChavePapel, { titulo: string; frase: string; detalhe: string }> = {
  cupom: {
    titulo: "QR no cupom da venda",
    frase: "Aponte a câmera e receba este comprovante no seu WhatsApp",
    detalhe: "Sai em todos os tamanhos do cupom.",
  },
  carne: {
    titulo: "QR no carnê do crediário",
    frase: "Pague pelo WhatsApp: aponte a câmera e receba o Pix desta parcela",
    detalhe: "Sai só nas parcelas em aberto.",
  },
};

export const SEM_NUMERO = "Conecte o número da loja.";

function Papelzinho({ chave, papel, aviso, onAlternar, onAbrirRespostas, onAbrirConexao }: { chave: ChavePapel; papel: Papel; aviso?: string; onAlternar: () => void; onAbrirRespostas?: () => void; onAbrirConexao?: () => void }) {
  const x = TEXTOS[chave];
  const ligado = papel.ligado === true;
  const sai = ligado && papel.sai === true;
  const motivo = typeof papel.motivo === "string" ? papel.motivo.trim() : "";
  return (
    <View
      testID={`papel-opcao-${chave}`}
      style={{ gap: 8, paddingVertical: 12, paddingLeft: 16, paddingRight: 10, borderRadius: 20, borderWidth: 1, borderColor: ligado ? (ESCURO ? "rgba(196,181,253,.4)" : "rgba(109,40,217,.45)") : V.dryLine, backgroundColor: ligado ? (ESCURO ? "rgba(167,139,250,.1)" : "rgba(124,58,237,.08)") : V.fill }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={t(15.5, V.ink, "700", { lineHeight: 22 })} testID={`papel-titulo-${chave}`}>{x.titulo}</Text>
          <Text style={t(13.5, V.ink2, "400", { lineHeight: 20 })} testID={`papel-frase-${chave}`}>{`"${x.frase}". ${x.detalhe}`}</Text>
        </View>
        <Interruptor ligado={ligado} desabilitado={false} rotulo={x.titulo} testID={`papel-sw-${chave}`} onAlternar={onAlternar} />
      </View>
      {sai ? (
        <Text testID={`papel-estado-${chave}`} style={t(13.5, V.ok, "600", { lineHeight: 20, paddingRight: 6 })}>Está saindo no papel.</Text>
      ) : ligado ? (
        !!motivo && ((onAbrirRespostas && /^Sai quando a resposta/.test(motivo)) || (onAbrirConexao && /^Conecte o número/.test(motivo)) ? (
          <Pressable testID={`papel-motivo-${chave}`} accessibilityRole="link" onPress={/^Conecte o número/.test(motivo) ? onAbrirConexao : onAbrirRespostas} style={{ minHeight: 44, justifyContent: "center", paddingRight: 6 }}>
            <Text style={[t(13.5, V.warn, "600", { lineHeight: 20 }), { textDecorationLine: "underline" }]}>{motivo}</Text>
          </Pressable>
        ) : <Text testID={`papel-motivo-${chave}`} style={t(13.5, V.warn, "600", { lineHeight: 20, paddingRight: 6 })}>{motivo}</Text>)
      ) : (
        <Text testID={`papel-estado-${chave}`} style={t(13.5, V.ink3, "400", { lineHeight: 20, paddingRight: 6 })}>Desligado: o papel sai sem QR.</Text>
      )}
      {!!aviso && <Text testID={`papel-aviso-${chave}`} accessibilityRole="alert" style={t(13.5, V.bad, "600", { lineHeight: 20, paddingRight: 6 })}>{aviso}</Text>}
    </View>
  );
}

/** O cartaz em miniatura, como no quadro: nome da loja, o QR e a frase. */
function MiniaturaDoCartaz({ titulo, link, frase }: { titulo: string; link: string | null; frase: string }) {
  return (
    <View
      testID="cartaz-miniatura" accessible accessibilityRole="image" accessibilityLabel={`Prévia do cartaz: ${titulo}. ${frase}.`}
      style={{ alignSelf: "center", width: "100%", maxWidth: 260, alignItems: "center", gap: 10, padding: 18, borderRadius: 18, backgroundColor: "#ffffff", borderWidth: 1, borderColor: "rgba(24,23,43,.12)" }}
    >
      <Text style={t(17, "#18172b", "800", { textAlign: "center", lineHeight: 21, letterSpacing: -0.3 })} testID="cartaz-miniatura-titulo">{titulo}</Text>
      {link ? <QrCode value={link} size={140} /> : (
        <View style={{ width: 140, height: 140, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(24,23,43,.35)", alignItems: "center", justifyContent: "center" }}>
          <Text style={t(12, "#4b4863", "600", { textAlign: "center" })}>Sem número</Text>
        </View>
      )}
      <Text style={t(12.5, "#18172b", "400", { textAlign: "center", lineHeight: 17 })} testID="cartaz-miniatura-frase">{frase}</Text>
    </View>
  );
}

export function PapeisDaLoja({ companyId, largo, lojaNome, crediario, onAbrirRespostas, onAbrirConexao }: { companyId: string; largo: boolean; lojaNome?: string; crediario?: boolean; onAbrirRespostas?: () => void; onAbrirConexao?: () => void }) {
  useFocoVisivel();
  const { estado, dados, erro } = useWaPapeis(companyId, true);
  const aviso = useWaPapeisStore((s) => s.aviso);

  if (estado === "nada" || estado === "carregando") {
    return (
      <View testID="papeis-carregando" style={{ paddingVertical: 40, alignItems: "center" }}>
        <ActivityIndicator size="small" color={V.acc} />
      </View>
    );
  }

  if (estado === "erro" || !dados) {
    const texto = erro?.status === 403 ? (erro?.mensagem || "Os papéis da loja não estão disponíveis para esta conta.")
      : "Não deu para carregar os papéis da loja.";
    return (
      <Superficie variante="glass" raio={30} padding={{ h: 24, v: 24 }} gap={14} testID="papeis-erro">
        <Text accessibilityRole="alert" style={t(17, V.ink, "700", { lineHeight: 24 })}>{texto}</Text>
        {erro?.status !== 403 && (
          <Pilula ligada onPress={() => { void lerPapeis(companyId, true); }} testID="papeis-tentar-de-novo"><Text style={t(14, V.onTxt, "600")}>Tentar de novo</Text></Pilula>
        )}
      </Superficie>
    );
  }

  const cartaz = dados.cartaz || ({ disponivel: false } as any);
  const dadosCartaz = dadosDoCartaz(cartaz, lojaNome, crediario);
  const loja = dadosCartaz.loja;
  const link = linkDoCartaz(dadosCartaz);
  const pode = cartaz.disponivel === true && !!link;
  const motivoDoCartaz = (typeof cartaz.motivo === "string" && cartaz.motivo.trim()) || SEM_NUMERO;
  const baixar = (f: FormatoDoCartaz) => {
    if (!pode) return;
    // Dentro do clique: a janela abre antes de qualquer espera (sem bloqueio de pop-up).
    void imprimirCartaz(dadosCartaz, f).then((r) => {
      if (r === "blocked") toast.error("Pop-up bloqueado. Permita pop-ups para baixar o cartaz.");
      else if (r === "error") toast.error("Não deu para abrir o cartaz agora. Tente de novo.");
    });
  };

  return (
    <View testID="papeis-da-loja" {...FOCO} style={{ flexDirection: largo ? "row" : "column", alignItems: "stretch", gap: 24, zIndex: 1 }}>
      <Superficie variante="glass" raio={30} padding={22} gap={12} style={largo ? { flexBasis: 560, flexGrow: 0, flexShrink: 0, width: 560 } : { width: "100%" }}>
        <Meta>Papéis da loja</Meta>
        <Text style={t(14.5, V.ink2, "400", { lineHeight: 21 })}>
          Um QR em cada papel: a cliente aponta a câmera, o WhatsApp abre com a mensagem pronta e ela envia.
        </Text>
        {CHAVES_PAPEL.filter((k) => !!dados[k]).map((k) => (
          <Papelzinho
            key={k} chave={k} papel={dados[k]} aviso={aviso?.chave === k ? aviso.texto : undefined}
            onAlternar={() => { void mudarPapel(companyId, k, !(dados[k].ligado === true)); }} onAbrirRespostas={onAbrirRespostas} onAbrirConexao={onAbrirConexao}
          />
        ))}
      </Superficie>

      <Superficie variante="glass" raio={30} padding={22} gap={14} testID="cartaz-da-vitrine" style={largo ? { flex: 1, minWidth: 0 } : { width: "100%" }}>
        <Meta>Vitrine e balcão</Meta>
        <Text accessibilityRole="header" style={t(19, V.ink, "700", { lineHeight: 25 })}>Cartaz da vitrine</Text>
        <Text style={t(14.5, V.ink2, "400", { lineHeight: 21 })}>Cartaz para imprimir em A4 ou A5. O navegador deixa imprimir ou salvar em PDF.</Text>
        <MiniaturaDoCartaz titulo={tituloDoCartaz(loja)} link={pode ? link : null} frase={fraseDoCartaz(dadosCartaz.crediario)} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
          <BtnPrimario semSeta desabilitado={!pode} onPress={() => baixar("a4")} testID="cartaz-baixar-a4">Baixar o cartaz · A4</BtnPrimario>
          <Pilula onPress={() => baixar("a5")} desabilitado={!pode} testID="cartaz-baixar-a5"><Text style={t(14, V.ink, "600")}>Baixar o cartaz · A5</Text></Pilula>
        </View>
        {!pode && (onAbrirConexao && /^Conecte o número/.test(motivoDoCartaz) ? (
          <Pressable testID="cartaz-sem-numero" accessibilityRole="link" onPress={onAbrirConexao} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={[t(13.5, V.warn, "600", { lineHeight: 20 }), { textDecorationLine: "underline" }]}>{motivoDoCartaz}</Text>
          </Pressable>
        ) : <Text testID="cartaz-sem-numero" accessibilityRole="alert" style={t(13.5, V.warn, "600", { lineHeight: 20 })}>{motivoDoCartaz}</Text>)}
      </Superficie>
    </View>
  );
}
