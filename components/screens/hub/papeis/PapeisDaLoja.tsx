// ============================================================
// PapeisDaLoja — Configurações › Papéis da loja (artboard QRPapeis, contrato E5)
//
// Um QR em cada papel da loja: a cliente aponta a câmera, o WhatsApp abre com a mensagem pronta e ela envia.
// Dois interruptores (cupom e carnê) e o cartaz da vitrine, em A4 ou A5.
//
//   - O interruptor muda na hora (otimista); o servidor confirma. Se recusar, volta e a frase dele aparece.
//   - Com o papel ligado mas sem sair, a linha de baixo diz por quê (o `motivo` do servidor).
//   - Sem número, o cartaz não baixa: os botões ficam desligados e a frase diz o que fazer.
//   - E7: os papéis nascem DESLIGADOS e o texto ao lado do QR é da loja: prévia do pedaço do papel, campo com contador,
//     "Restaurar o texto padrão". Salva ao sair do campo, no Enter ou em "Salvar"; Esc desfaz o rascunho. O rascunho mora
//     na store (a releitura e a dupla montagem não o perdem); o erro do servidor aparece naquele campo e o texto fica.
//     Servidor antigo (sem `texto`): sem editor, com a frase de sempre.
//   - Teclado: Tab chega no interruptor, Espaço e Enter ligam e desligam (role switch, aria-checked).
// O retrato mora em stores/waPapeis (a tela monta duas vezes e nada se perde).
// ============================================================
import React from "react";
import { View, Text, ActivityIndicator, Pressable, TextInput } from "react-native";
import { toast } from "@/components/Toast";
import { QrCode } from "@/components/QrCode";
import { BtnPrimario, Lnk, Meta, Pilula, Superficie, V, t } from "@/components/whatsapp/waVidro";
import { ESCURO, SANS } from "@/components/whatsapp/waVisual";
import { FOCO, useFocoVisivel } from "../conversasUi";
import { Interruptor } from "../respostas/RespostasDaAura";
import { CHAVES_PAPEL, LIMITE_TEXTO_PAPEL, type ChavePapel, type Papel } from "@/services/papeisApi";
import {
  desfazerTextoPapel, digitarTextoPapel, lerPapeis, mudarPapel, mudarTextoPapel, temTextoDoPapel, useWaPapeis, useWaPapeisStore,
} from "@/stores/waPapeis";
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
    detalhe: "Sai na bobina e no A4, só nas parcelas em aberto.",
  },
};

export const DESLIGADO = "Desligado: o papel sai como hoje.";
export const SEM_NUMERO = "Conecte o número da loja.";

/** O pedaço do papel: um QR de desenho (nada que se leia) e o texto que vai ao lado, como sai impresso. */
function PreviaDoPapel({ chave, texto }: { chave: ChavePapel; texto: string }) {
  const T = "#18172b";
  // 7x7 de desenho (três cantos e uns pontos): só lembra um QR, nada que se leia.
  const desenho = Array.from({ length: 49 }, (_, i) => {
    const l = Math.floor(i / 7), c = i % 7;
    const canto = (l < 3 || l > 3) && (c < 3 || c > 3) && !(l > 3 && c > 3);
    if (canto) return !(l % 4 === 1 && c % 4 === 1);
    return (l * 3 + c * 5 + l * c) % 3 !== 1;
  });
  return (
    <View
      testID={`papel-previa-${chave}`} accessible accessibilityRole="image" accessibilityLabel={`Prévia do papel: ${texto}`}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 12, backgroundColor: "#ffffff", borderWidth: 1, borderColor: "rgba(24,23,43,.12)" }}
    >
      <View style={{ width: 42, height: 42, flexShrink: 0, flexDirection: "row", flexWrap: "wrap", padding: 3, backgroundColor: "#ffffff", borderRadius: 3 }}>
        {desenho.map((on, i) => <View key={i} style={{ width: 5, height: 5, backgroundColor: on ? T : "transparent" }} />)}
      </View>
      <Text testID={`papel-previa-texto-${chave}`} style={t(12.5, T, "400", { flex: 1, minWidth: 0, lineHeight: 17 })}>{texto}</Text>
    </View>
  );
}

function EditorDoTexto({ companyId, chave, papel }: { companyId: string; chave: ChavePapel; papel: Papel }) {
  const rascunho = useWaPapeisStore((s) => s.rascunhos[chave]);
  const erro = useWaPapeisStore((s) => s.avisosTexto[chave]);
  const salvando = useWaPapeisStore((s) => s.salvandoTexto[chave] === true);
  const salvo = typeof papel.texto === "string" ? papel.texto : "";
  const padrao = typeof papel.texto_padrao === "string" ? papel.texto_padrao : "";
  const valor = rascunho ?? salvo;
  const letras = Array.from(valor.trim()).length;
  const passou = letras > LIMITE_TEXTO_PAPEL;
  const sujo = rascunho !== undefined && rascunho.trim() !== salvo;
  const podeRestaurar = papel.personalizado === true || (rascunho !== undefined && rascunho.trim() !== padrao && padrao !== "");
  const ruim = passou || !!erro;
  const guardar = () => { if (sujo) void mudarTextoPapel(companyId, chave, valor); };
  const idErro = `papel-erro-${chave}`;
  return (
    <View testID={`papel-editor-${chave}`} style={{ gap: 8 }}>
      <PreviaDoPapel chave={chave} texto={valor.trim() || padrao || salvo} />
      <Meta style={{ fontSize: 11 }}>Texto ao lado do QR</Meta>
      <TextInput
        testID={`papel-texto-${chave}`} value={valor} accessibilityLabel={`Texto ao lado do QR no ${chave === "cupom" ? "cupom" : "carnê"}`}
        onChangeText={(v) => digitarTextoPapel(chave, v)} multiline numberOfLines={2} blurOnSubmit onBlur={guardar} onSubmitEditing={guardar} returnKeyType="done" autoCapitalize="sentences" autoCorrect={false}
        onKeyPress={(e: any) => {
          const k = e?.nativeEvent?.key;
          if (k === "Escape") { e.preventDefault?.(); desfazerTextoPapel(chave); }
          else if (k === "Enter") { e.preventDefault?.(); guardar(); } // sem quebra de linha: Enter salva
        }}
        {...({ "aria-invalid": ruim || undefined, "aria-describedby": erro ? idErro : undefined } as any)}
        placeholderTextColor={V.ink3} placeholder={padrao}
        style={{ minHeight: 64, textAlignVertical: "top", borderRadius: 14, borderWidth: 1, borderColor: ruim ? V.bad : V.campoLine, backgroundColor: V.campoBg, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, lineHeight: 20, color: V.ink, fontFamily: SANS } as any}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, paddingRight: 6 }}>
        <Text testID={`papel-contador-${chave}`} style={t(12.5, passou ? V.bad : V.ink3, passou ? "600" : "400", { lineHeight: 18 })}>{`${letras} de ${LIMITE_TEXTO_PAPEL} letras`}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          {podeRestaurar && <Lnk testID={`papel-restaurar-${chave}`} onPress={() => { void mudarTextoPapel(companyId, chave, null); }} style={{ minHeight: 44, justifyContent: "center" }}>Restaurar o texto padrão</Lnk>}
          {sujo && <Pilula ligada onPress={guardar} desabilitado={passou || salvando} testID={`papel-salvar-${chave}`}>{salvando ? "Salvando…" : "Salvar"}</Pilula>}
        </View>
      </View>
      {!!erro && <Text nativeID={idErro} testID={idErro} accessibilityRole="alert" style={t(13.5, V.bad, "600", { lineHeight: 20, paddingRight: 6 })}>{erro}</Text>}
    </View>
  );
}

function Papelzinho({ companyId, chave, papel, aviso, onAlternar, onAbrirRespostas, onAbrirConexao }: { companyId: string; chave: ChavePapel; papel: Papel; aviso?: string; onAlternar: () => void; onAbrirRespostas?: () => void; onAbrirConexao?: () => void }) {
  const x = TEXTOS[chave];
  const ligado = papel.ligado === true;
  const sai = ligado && papel.sai === true;
  const motivo = typeof papel.motivo === "string" ? papel.motivo.trim() : "";
  const comTexto = temTextoDoPapel(papel);
  return (
    <View
      testID={`papel-opcao-${chave}`}
      style={{ gap: 8, paddingVertical: 12, paddingLeft: 16, paddingRight: 10, borderRadius: 20, borderWidth: 1, borderColor: ligado ? (ESCURO ? "rgba(196,181,253,.4)" : "rgba(109,40,217,.45)") : V.dryLine, backgroundColor: ligado ? (ESCURO ? "rgba(167,139,250,.1)" : "rgba(124,58,237,.08)") : V.fill }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={t(15.5, V.ink, "700", { lineHeight: 22 })} testID={`papel-titulo-${chave}`}>{x.titulo}</Text>
          <Text style={t(13.5, V.ink2, "400", { lineHeight: 20 })} testID={`papel-frase-${chave}`}>{comTexto ? x.detalhe : `"${x.frase}". ${x.detalhe}`}</Text>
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
        <Text testID={`papel-estado-${chave}`} style={t(13.5, V.ink3, "400", { lineHeight: 20, paddingRight: 6 })}>{DESLIGADO}</Text>
      )}
      {!!aviso && <Text testID={`papel-aviso-${chave}`} accessibilityRole="alert" style={t(13.5, V.bad, "600", { lineHeight: 20, paddingRight: 6 })}>{aviso}</Text>}
      {comTexto && <EditorDoTexto companyId={companyId} chave={chave} papel={papel} />}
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
            key={k} companyId={companyId} chave={k} papel={dados[k]} aviso={aviso?.chave === k ? aviso.texto : undefined}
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
