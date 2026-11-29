// ============================================================
// FilaDoDia — a aba "Fila do dia" do WhatsApp (artboard FilaDoDia, contrato E2 seção 6)
//
// A Aura separa quem chamar hoje (parcelas, aniversários, quem sumiu) e deixa o texto pronto. A lojista toca,
// o WhatsApp dela abre na conversa e ela envia. Nada sai pela API: o envio e a resposta voltam sozinhos.
//
//   - "Enviar a próxima" percorre a fila na ordem; a linha da vez fica destacada; "Enviar esta" pula para uma linha.
//   - Depois do toque a vez avança na hora (item "tocada"), com "Já enviei" na linha até o eco do celular marcar.
//   - Computador: janela menor ao lado (envio.ts). Celular: wa.me. QR e "Copiar o texto" são alternativas.
//   - Estados: carregando, antes das 8h, fila vazia, tudo feito, erro (403/409/rede), sem número conectado.
// O retrato da fila mora em stores/waFila (a tela monta duas vezes e nada se perde).
// ============================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { QrCode } from "@/components/QrCode";
import { BtnPrimario, Lnk, Meta, Pilula, Superficie, V, t } from "@/components/whatsapp/waVidro";
import { ESCURO } from "@/components/whatsapp/waVisual";
import { ListaAbas } from "@/components/whatsapp/CabecalhoWa";
import { guardarEscolha, lerEscolha } from "@/components/whatsapp/waAbaGuardada";
import { Avatar, FOCO, useFocoVisivel, web } from "../conversasUi";
import type { FilaItem, FilaTipo } from "@/services/filaApi";
import { avisar, itemDe, lerFila, useWaFilaStore } from "@/stores/waFila";
import {
  carimbarToque, contagens, copiarTexto, doFiltro, ehCelular, jaEnviei, primeiroNome, proximaDaVez, tocarItem, urlCelular, type Filtro,
} from "./envio";
import { JanelaVidro } from "./JanelaVidro";
import { EditorTextos } from "./EditorTextos";

const FILTROS: readonly Filtro[] = ["tudo", "parcela", "aniversario", "faz_tempo", "avulso"];
const SECOES: { tipo: FilaTipo; titulo: string }[] = [
  { tipo: "parcela", titulo: "Parcelas do crediário" },
  { tipo: "aniversario", titulo: "Aniversários" },
  { tipo: "faz_tempo", titulo: "Faz tempo que não compra" },
  { tipo: "avulso", titulo: "Você pôs na fila" },
];
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** "segunda, 30/11" a partir de "2026-11-30" (sem fuso: o dia é o do servidor). */
export function rotuloDoDia(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  if (!m) return "";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${DIAS[d.getDay()]}, ${m[3]}/${m[2]}`;
}

function hora(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : null;
  if (!d || isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "parcela 2 de 4" a partir de "Parcela 2 de 4 · R$ 120,00". */
function fraseDaVez(i: FilaItem): string {
  if (i.tipo === "parcela") {
    const m = /^(Parcela [^·]+?)\s*(?:·|$)/.exec(i.detalhe || "");
    return m ? m[1].toLowerCase() : "parcela do crediário";
  }
  if (i.tipo === "aniversario") return "aniversário";
  if (i.tipo === "faz_tempo") return "faz tempo que não compra";
  return "conversa que você pôs na fila";
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ── peças ───────────────────────────────────────────────────
function Estado({ cor, children, testID }: { cor: string; children: React.ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: cor }} />
      <Text style={t(12.5, cor, "600", { lineHeight: 18 })}>{children}</Text>
    </View>
  );
}

function Selo({ texto }: { texto: string }) {
  const atraso = /^venceu/i.test(texto);
  return (
    <View style={{ height: 22, paddingHorizontal: 9, borderRadius: 999, justifyContent: "center", backgroundColor: atraso ? V.warnBg : V.on }}>
      <Text style={t(12, atraso ? V.warn : V.onTxt, "600", { lineHeight: 16 })}>{texto}</Text>
    </View>
  );
}

function Linha({ item, daVez, largo, onEnviar, onJaEnviei }: {
  item: FilaItem; daVez: boolean; largo: boolean; onEnviar: (i: FilaItem) => void; onJaEnviei: (i: FilaItem) => void;
}) {
  const acc = ESCURO ? "#c4b5fd" : V.acc;
  const resp = item.resposta?.texto;
  let lado: React.ReactNode = null;
  switch (item.estado) {
    case "pronta":
      lado = (
        <>
          <Estado cor={acc} testID={`fila-estado-${item.id}`}>{daVez ? "A próxima" : "Pronto para enviar"}</Estado>
          <Pilula onPress={() => onEnviar(item)} testID={`fila-enviar-${item.id}`} label={`Enviar a mensagem para ${item.nome}`}>Enviar esta</Pilula>
        </>
      );
      break;
    case "tocada":
      lado = (
        <>
          <Estado cor={acc} testID={`fila-estado-${item.id}`}>Aberta no WhatsApp</Estado>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <Pilula ligada onPress={() => onJaEnviei(item)} testID={`fila-ja-enviei-${item.id}`} label={`Já enviei para ${item.nome}`}>Já enviei</Pilula>
            <Lnk onPress={() => onEnviar(item)} testID={`fila-abrir-de-novo-${item.id}`} label={`Abrir de novo a conversa com ${item.nome}`}>Abrir de novo</Lnk>
          </View>
        </>
      );
      break;
    case "enviada":
      lado = <Estado cor={V.ok} testID={`fila-estado-${item.id}`}>{`Enviada${item.enviada_em ? ` às ${hora(item.enviada_em)}` : ""}`}</Estado>;
      break;
    case "respondeu":
      lado = (
        <>
          {!!item.enviada_em && <Estado cor={V.ok} testID={`fila-estado-${item.id}`}>{`Enviada às ${hora(item.enviada_em)}`}</Estado>}
          <Estado cor={ESCURO ? "#e9e3ff" : V.ink}>{resp ? `Respondeu: "${resp}"` : "Respondeu"}</Estado>
        </>
      );
      break;
    case "paga":
    case "comprou":
      lado = (
        <>
          <Estado cor={V.ok} testID={`fila-estado-${item.id}`}>{`${item.estado === "paga" ? "Paga" : "Comprou"}${item.resolvida_em ? ` às ${hora(item.resolvida_em)}` : ""}`}</Estado>
          <Text style={t(12.5, V.ink3)}>saiu da fila sozinha</Text>
        </>
      );
      break;
  }
  return (
    <View
      testID={`fila-linha-${item.id}`}
      accessibilityLabel={`${item.nome}, ${item.selo}`}
      style={[
        { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 22, borderTopWidth: 1, borderTopColor: ESCURO ? "rgba(255,255,255,.07)" : V.rule },
        daVez ? [{ backgroundColor: V.fill2 }, web({ boxShadow: "inset 3px 0 0 #a78bfa" })] : null,
      ]}
    >
      <Avatar nome={item.nome} size={44} />
      <View style={{ flex: 1, flexBasis: 200, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Text style={t(16, V.ink, "700", { lineHeight: 22 })}>{item.nome}</Text>
          {!!item.selo && <Selo texto={item.selo} />}
        </View>
        {!!item.detalhe && <Text style={t(13.5, V.ink2, "400", { lineHeight: 20 })}>{item.detalhe}</Text>}
        {!largo && !!item.texto && <Text numberOfLines={2} style={t(13.5, V.ink3, "400", { lineHeight: 20 })}>{item.texto}</Text>}
      </View>
      <View style={{ minWidth: largo ? 230 : 0, gap: 8, alignItems: largo ? "flex-end" : "flex-start", ...(largo ? {} : { width: "100%", paddingLeft: 58 }) }}>{lado}</View>
      {/* Computador: o texto usa a largura toda da linha (abaixo do nome), em duas linhas, como no quadro. */}
      {largo && !!item.texto && (
        <Text testID={`fila-texto-${item.id}`} numberOfLines={2} style={[t(13.5, V.ink3, "400", { lineHeight: 20 }), { flexBasis: "100%", marginLeft: 58, marginTop: -6, paddingRight: 8 }]}>{item.texto}</Text>
      )}
    </View>
  );
}

function CartaoComputador({ proxima, celular, aoQr, aoCopiar, copiado }: {
  proxima: FilaItem | null; celular: boolean; aoQr: () => void; aoCopiar: () => void; copiado: boolean;
}) {
  const nome = proxima ? primeiroNome(proxima.nome) : "";
  return (
    <Superficie variante="solid" raio={28} padding={{ h: 22, v: 20 }} gap={14} testID={celular ? "fila-cartao-celular" : "fila-cartao-computador"}>
      <Meta>{celular ? "No celular" : "No computador"}</Meta>
      <Text style={t(19, V.ink, "700", { letterSpacing: -0.2, lineHeight: 26 })}>
        {celular ? "Abre o WhatsApp da loja" : "Abre no WhatsApp Web"}<Text style={{ color: V.acc2 }}>.</Text>
      </Text>
      <Text style={t(14, V.ink2, "400", { lineHeight: 21 })}>
        {celular
          ? `"Enviar a próxima" abre o WhatsApp da loja na conversa ${nome ? `com ${nome}` : "de quem é a vez"}, com o texto pronto. Você envia e volta para a Aura.`
          : `Abre o WhatsApp Web numa janela ao lado, na conversa ${nome ? `com ${nome}` : "de quem é a vez"}, com o texto pronto. Você envia, fecha a janela e toca de novo. Se aparecer "Usar aqui", toque nele.`}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Pilula onPress={aoQr} disabled={!proxima} testID="fila-qr">Mandar pelo celular (QR)</Pilula>
        <Pilula onPress={aoCopiar} disabled={!proxima} testID="fila-copiar">{copiado ? "Texto copiado" : "Copiar o texto"}</Pilula>
      </View>
      {!celular && (
        <Text style={t(12.5, V.ink3, "400", { lineHeight: 19 })}>
          Na primeira vez, o WhatsApp Web pede para ler um QR com o celular da loja; depois, fica conectado. No celular, o botão abre o WhatsApp da loja direto.
        </Text>
      )}
    </Superficie>
  );
}

function ComoSeMonta() {
  const li = (children: React.ReactNode, k: string) => (
    <View key={k} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: "#a78bfa" }} />
      <Text style={[t(14, V.ink2, "400", { lineHeight: 22 }), { flex: 1 }]}>{children}</Text>
    </View>
  );
  const b = (s: string) => <Text style={{ fontWeight: "700", color: V.ink }}>{s}</Text>;
  return (
    <Superficie variante="dry" raio={24} padding={{ h: 20, v: 18 }} gap={10} testID="fila-como-se-monta">
      <Meta>Como a fila se monta</Meta>
      {li(<>{b("Parcelas:")} vencem hoje ou venceram há até 5 dias, sem pagamento.</>, "a")}
      {li(<>{b("Aniversários:")} no dia, ou na semana, como você escolher.</>, "b")}
      {li(<>{b("Faz tempo que não compra:")} passou do jeito de comprar dela; começa por quem comprava mais.</>, "c")}
      {li("Quem pediu para não receber não entra. Pagou, respondeu ou comprou: sai da fila sozinha.", "d")}
    </Superficie>
  );
}

/** O QR do WhatsApp da loja: aponta a câmera do celular e o texto chega pronto. */
export function JanelaQr({ nome, url, onFechar, onJaEnviei }: { nome: string; url: string; onFechar: () => void; onJaEnviei?: () => void }) {
  return (
    <JanelaVidro titulo="Mandar pelo celular" onFechar={onFechar} testID="fila-janela-qr" largura={460}>
      <Text style={t(15, V.ink2, "400", { lineHeight: 22 })}>
        {`Aponte a câmera do celular da loja para o QR: o WhatsApp abre na conversa${nome ? ` com ${nome}` : ""}, com o texto pronto. É só enviar.`}
      </Text>
      <View style={{ alignSelf: "center", padding: 14, borderRadius: 18, backgroundColor: "#ffffff" }} testID="fila-qr-imagem" accessibilityLabel="QR para abrir o WhatsApp da loja" accessibilityRole="image">
        <QrCode value={url} size={220} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        {onJaEnviei && <Pilula ligada onPress={() => { onJaEnviei(); onFechar(); }} testID="fila-qr-ja-enviei"><Text style={t(14, V.onTxt, "600")}>Já enviei</Text></Pilula>}
        <Pilula onPress={onFechar} testID="fila-qr-ok">Fechar</Pilula>
      </View>
    </JanelaVidro>
  );
}

// ── a tela ──────────────────────────────────────────────────
export function FilaDoDia({ companyId, largo, onConectar }: { companyId: string; largo: boolean; onConectar?: () => void }) {
  useFocoVisivel();
  const estado = useWaFilaStore((s) => s.estado);
  const fila = useWaFilaStore((s) => s.fila);
  const erro = useWaFilaStore((s) => s.erro);
  const aviso = useWaFilaStore((s) => s.aviso);
  const [filtroSel, setFiltro] = useState<Filtro>(() => lerEscolha<Filtro>("fila-filtro", FILTROS, "tudo"));
  const [qr, setQr] = useState<{ item: FilaItem; url: string } | null>(null);
  const [editor, setEditor] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const celular = useMemo(() => ehCelular(), []);
  // Trava do "Enviar a próxima": clique duplo (ou a tela montada duas vezes) não abre duas janelas.
  const ultimo = useRef(0);

  const itens = fila?.itens || [];
  const c = contagens(itens);
  const filtro: Filtro = filtroSel === "avulso" && c.avulso === 0 ? "tudo" : filtroSel;
  useEffect(() => { guardarEscolha("fila-filtro", filtro); }, [filtro]);

  if (estado === "nada" || estado === "carregando" || (estado === "ok" && !fila)) {
    return <View testID="fila-carregando" style={{ paddingVertical: 48, alignItems: "center" }}><ActivityIndicator color={V.acc} /></View>;
  }

  if (estado === "erro" || !fila) {
    const code = erro?.code;
    const texto = code === "WHATSAPP_INDISPONIVEL" ? (erro?.mensagem || "O WhatsApp ainda não está disponível para esta loja.")
      : code === "FILA_INDISPONIVEL" ? (erro?.mensagem || "A fila do dia não está disponível para esta conta.")
      : erro?.status === 409 ? "A fila do dia está sendo preparada. Tente de novo daqui a pouco."
      : (erro?.mensagem || "Não consegui carregar a fila agora.");
    const podeTentar = code !== "FILA_INDISPONIVEL" && code !== "WHATSAPP_INDISPONIVEL";
    return (
      <Superficie variante="glass" raio={30} padding={{ h: 24, v: 24 }} gap={14} testID="fila-erro">
        <Text accessibilityRole="alert" style={t(17, V.ink, "700", { lineHeight: 24 })}>{texto}</Text>
        {podeTentar && <Pilula ligada onPress={() => { void lerFila(companyId, true); }} testID="fila-tentar-de-novo"><Text style={t(14, V.onTxt, "600")}>Tentar de novo</Text></Pilula>}
      </Superficie>
    );
  }

  const visiveis = doFiltro(itens, filtro);
  const cv = contagens(visiveis);
  const proxima = proximaDaVez(visiveis);
  const semNumero = fila.conectado === false;
  const hojeVazio = itens.length === 0;
  const tudoFeito = !hojeVazio && cv.prontas === 0 && cv.abertas === 0 && visiveis.length > 0;
  const excedente = filtro === "tudo"
    ? (fila.excedente?.parcela || 0) + (fila.excedente?.aniversario || 0) + (fila.excedente?.faz_tempo || 0)
    : filtro === "avulso" ? 0 : (fila.excedente as any)?.[filtro] || 0;

  const enviar = (i: FilaItem) => { void tocarItem(companyId, i); };
  const enviarProxima = () => {
    const agora = Date.now();
    if (agora - ultimo.current < 700) return;
    const it = proximaDaVez(doFiltro(useWaFilaStore.getState().fila?.itens || [], filtro));
    if (!it) return;
    ultimo.current = agora;
    void tocarItem(companyId, it);
  };
  const marcar = (i: FilaItem) => { void jaEnviei(companyId, i.id); };
  const abrirQr = async () => {
    const it = proxima;
    if (!it) return;
    const r = await carimbarToque(companyId, it);
    const url = r ? urlCelular(r.telefone, r.texto) : null;
    if (url) setQr({ item: it, url });
  };
  const copiar = async () => {
    const it = proxima;
    if (!it) return;
    const ok = await copiarTexto(companyId, it);
    setCopiado(ok);
    if (ok) setTimeout(() => setCopiado(false), 3000);
  };
  const copiarDoAviso = async () => {
    const it = aviso?.itemId ? itemDe(aviso.itemId) : null;
    if (!it) return;
    const ok = await copiarTexto(companyId, it);
    if (ok) avisar(null);
  };

  const abas = [
    { key: "tudo", label: `Tudo · ${c.tudo}`, testID: "fila-filtro-tudo" },
    { key: "parcela", label: `Parcelas · ${c.parcela}`, testID: "fila-filtro-parcela" },
    { key: "aniversario", label: `Aniversários · ${c.aniversario}`, testID: "fila-filtro-aniversario" },
    { key: "faz_tempo", label: `Faz tempo que não compra · ${c.faz_tempo}`, testID: "fila-filtro-faz_tempo" },
    ...(c.avulso > 0 ? [{ key: "avulso", label: `Você pôs na fila · ${c.avulso}`, testID: "fila-filtro-avulso" }] : []),
  ];

  const vez = proxima;
  const bloco = tudoFeito ? (
    <View testID="fila-tudo-feito" style={blocoDaVez}>
      <View style={{ gap: 2, flex: 1, minWidth: 220 }}>
        <Text style={t(16, V.ink, "700", { lineHeight: 22 })}>Tudo feito por hoje.</Text>
        <Text style={t(13.5, V.ink2, "400", { lineHeight: 20 })}>{`${plural(cv.feitas, "mensagem feita", "mensagens feitas")}. A fila de amanhã chega às 8h.`}</Text>
      </View>
    </View>
  ) : !hojeVazio && visiveis.length > 0 ? (
    <View testID="fila-bloco-proxima" style={blocoDaVez}>
      <View style={{ gap: 2, flex: 1, minWidth: 220 }}>
        <Text style={t(16, V.ink, "700", { lineHeight: 22 })} testID="fila-resumo">{`${plural(cv.prontas, "pronta para enviar", "prontas para enviar")} · ${plural(cv.feitas, "feita", "feitas")}`}</Text>
        <Text style={t(13.5, V.ink2, "400", { lineHeight: 20 })} testID="fila-resumo-sub">
          {vez
            ? `A próxima é ${vez.nome}, ${fraseDaVez(vez)}. Depois de enviar, volte aqui: a seguinte já está pronta.`
            : `Falta confirmar ${plural(cv.abertas, "envio", "envios")}. Toque em "Já enviei" na linha, ou a Aura marca sozinha.`}
        </Text>
      </View>
      {vez && <BtnPrimario onPress={enviarProxima} testID="fila-enviar-proxima">Enviar a próxima</BtnPrimario>}
    </View>
  ) : null;

  const esquerda = (
    <Superficie variante="glass" raio={30} padding={0} gap={0} testID="fila-lista" style={{ flex: 1, minWidth: 0, paddingTop: 8, paddingBottom: 10 }}>
      {semNumero && (
        <View testID="fila-sem-numero" accessibilityRole="alert" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginHorizontal: 22, marginTop: 14, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 18, backgroundColor: V.warnBg }}>
          <Text style={[t(14, V.ink, "400", { lineHeight: 20 }), { flex: 1, minWidth: 220 }]}>Conecte o número para a Aura marcar sozinha o que você enviou.</Text>
          {!!onConectar && <Lnk onPress={onConectar} testID="fila-conectar-numero">Conectar o número</Lnk>}
        </View>
      )}
      {!!aviso && (
        <View testID="fila-aviso" accessibilityRole="alert" style={{ marginHorizontal: 22, marginTop: 14, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 18, gap: 6, backgroundColor: V.warnBg }}>
          <Text style={t(14, V.ink, "600", { lineHeight: 20 })}>{aviso.texto}</Text>
          {aviso.tipo === "bloqueio" && <View style={{ flexDirection: "row" }}><Pilula onPress={copiarDoAviso} testID="fila-aviso-copiar">Copiar o texto</Pilula></View>}
        </View>
      )}
      <View style={{ paddingTop: 14, paddingBottom: 10, paddingHorizontal: 22 }}>
        <View {...FOCO}>
          <ListaAbas abas={abas} ativa={filtro} onSelect={(k) => setFiltro(k as Filtro)} rotulo="Filtrar a fila" testIDLista="fila-filtros" />
        </View>
      </View>

      {!fila.montada && hojeVazio ? (
        <Vazio testID="fila-antes-das-8h" titulo="A fila de hoje chega às 8h." />
      ) : hojeVazio ? (
        <Vazio testID="fila-vazia" titulo="Ninguém para chamar hoje." sub="A Aura avisa aqui quando alguém tiver parcela, aniversário ou fizer tempo que não compra." />
      ) : (
        <>
          {!fila.montada && (
            <Text testID="fila-antes-das-8h" style={[t(13.5, V.ink2, "400", { lineHeight: 20 }), { marginHorizontal: 22, marginBottom: 8 }]}>A fila de hoje chega às 8h.</Text>
          )}
          {bloco}
          {visiveis.length === 0 && <Text testID="fila-lista-vazia" style={[t(14, V.ink2), { paddingHorizontal: 22, paddingVertical: 14 }]}>Nada nesta lista hoje.</Text>}
          {SECOES.map(({ tipo, titulo }) => {
            const doTipo = visiveis.filter((i) => i.tipo === tipo);
            if (!doTipo.length) return null;
            return (
              <View key={tipo} testID={`fila-secao-${tipo}`}>
                <Meta style={{ paddingTop: 16, paddingHorizontal: 22, paddingBottom: 6 }}>{titulo}</Meta>
                {doTipo.map((i) => (
                  <Linha key={i.id} item={i} daVez={!!vez && vez.id === i.id} largo={largo} onEnviar={enviar} onJaEnviei={marcar} />
                ))}
              </View>
            );
          })}
        </>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 6, paddingBottom: 4, paddingHorizontal: 22 }}>
        <Text testID="fila-rodape" style={[t(13.5, V.ink3, "400", { lineHeight: 20 }), { flex: 1, minWidth: 200 }]}>
          {excedente > 0 ? `E mais ${excedente} nesta lista · a fila de amanhã chega às 8h` : "A fila de amanhã chega às 8h"}
        </Text>
        <Lnk onPress={() => setEditor(true)} testID="fila-editar-textos">Editar os textos da fila</Lnk>
      </View>
    </Superficie>
  );

  const direita = (
    <View style={{ gap: 18, ...(largo ? { flexBasis: 420, flexGrow: 0, flexShrink: 0, width: 420 } : { width: "100%" }) }}>
      <CartaoComputador proxima={proxima} celular={celular} aoQr={abrirQr} aoCopiar={copiar} copiado={copiado} />
      <ComoSeMonta />
    </View>
  );

  return (
    <View testID="fila-do-dia" {...FOCO} style={{ flexDirection: largo ? "row" : "column", alignItems: largo ? "flex-start" : "stretch", gap: 24, zIndex: 1 }}>
      {esquerda}
      {direita}
      {qr && (
        <JanelaQr
          nome={primeiroNome(qr.item.nome)} url={qr.url} onFechar={() => setQr(null)}
          onJaEnviei={itemDe(qr.item.id)?.estado === "tocada" ? () => { void jaEnviei(companyId, qr.item.id); } : undefined}
        />
      )}
      {editor && <EditorTextos companyId={companyId} onFechar={() => setEditor(false)} />}
    </View>
  );
}

const blocoDaVez: any = {
  flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14,
  marginHorizontal: 22, marginTop: 4, marginBottom: 8, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1,
  backgroundColor: ESCURO ? "rgba(167,139,250,.12)" : "rgba(124,58,237,.1)", borderColor: ESCURO ? "rgba(196,181,253,.35)" : "rgba(109,40,217,.3)",
};

function Vazio({ titulo, sub, testID }: { titulo: string; sub?: string; testID: string }) {
  return (
    <View testID={testID} style={{ paddingVertical: 40, paddingHorizontal: 28, gap: 8, alignItems: "center" }}>
      <Text accessibilityRole="header" style={[t(20, V.ink, "700", { lineHeight: 28 }), { textAlign: "center" }]}>{titulo}</Text>
      {!!sub && <Text style={[t(15, V.ink2, "400", { lineHeight: 22 }), { textAlign: "center", maxWidth: 480 }]}>{sub}</Text>}
    </View>
  );
}
