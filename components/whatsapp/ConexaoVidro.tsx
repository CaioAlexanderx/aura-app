// ============================================================
// ConexaoVidro — ligar o WhatsApp da loja na Aura (artboard "Conexao")
//
// Cinco momentos: Começar, Na janela, Terminando (Quase lá), Pronto e
// Se der errado. A lojista acha que está ligando o WhatsApp na Aura, e é
// isso que a tela diz: ela não vê Meta, token, registro nem modelo. Tudo
// que dá para tirar de atrito a Aura tira (pré-preenchimento, número de
// hoje como padrão, servidor arruma o resto sozinho).
//
// Só a tela nova (equipe Aura e sandbox, atrás de WHATSAPP_OFICIAL_LIBERADO).
// A mecânica da janela é a do useWaEmbeddedSignup; o progresso por item
// vem do servidor (useWaConexaoProgresso).
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, Linking, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { Colors } from "@/constants/colors";
import { WaStatus, waApi, WaConexaoItem, WaConexaoItemEstado } from "@/services/waApi";
import { companiesApi } from "@/services/companiesApi";
import { useWaEmbeddedSignup } from "./useWaEmbeddedSignup";
import { useWaConexaoProgresso } from "./useWaConexaoProgresso";
import { fmtPhoneBR } from "./waGuards";
import { PASSOS_BUSINESS, QUADROS, WaConexaoQuadro, WaConexaoPassoTela, linkChamarAura } from "./waConexaoErros";
import { tourTarget } from "@/utils/tourTarget";
import { BtnPrimario, ESCURO, Lnk, Meta, Superficie, Titulo, V, t } from "./waVidro";
import { WEB } from "./waVisual";

/** Junta o hífen a "mail": o texto não quebra em "e-" e "mail". */
const WJ = "\u2060";

// Os próximos passos do Pronto: "Ver as conversas" e, quando a aba existe, "Ligar as respostas da Aura" (E4).
// E5: "Baixar o cartaz da vitrine" quando o servidor diz que o cartaz está disponível (tem número). Esse não sai do Pronto:
// o pai abre o cartaz na janela de impressão, dentro do toque.
// E7: "Pôr o QR no cupom e no carnê" leva a Papéis da loja (os papéis nascem desligados; nada liga sozinho).
export type WaConexaoProximo = "conversas" | "respostas" | "cartaz" | "papeis";

const PROXIMOS: [WaConexaoProximo, string, string, string][] = [
  ["conversas", "Agora", "Ver as conversas", "As novas mensagens das clientes chegam aqui."],
  ["respostas", "1 toque", "Ligar as respostas da Aura", "Parcelas, Pix e comprovante quando a cliente pergunta."],
  ["cartaz", "1 toque", "Baixar o cartaz da vitrine", "Um QR para a cliente chamar a loja no WhatsApp."],
  ["papeis", "Você decide", "Pôr o QR no cupom e no carnê", "A cliente pede o comprovante e paga a parcela pelo WhatsApp."],
];

interface Props {
  companyId: string;
  status: WaStatus | null;
  /** Conectou/desconectou: o pai recarrega status e o resto. */
  onChanged: () => void;
  lojaNome?: string;
  /** A conexão está no meio do caminho (o pai dá a largura toda à tela). */
  onFluxo?: (emFluxo: boolean) => void;
  /** Os três próximos passos do Pronto. */
  onProximo?: (alvo: WaConexaoProximo) => void;
  /** A fila do dia existe nesta loja: o Pronto promete a fila de amanhã às 8h. */
  filaDoDia?: boolean;
  /** A aba "Respostas da Aura" existe nesta loja: o Pronto ganha o cartão que leva a ela. */
  respostasDaAura?: boolean;
  /** O cartaz da vitrine existe nesta loja (tem número): o Pronto ganha o cartão que baixa o cartaz. */
  cartazDaLoja?: boolean;
  /** Papéis da loja existe nesta loja: o Pronto ganha o cartão que leva a ele (E7). */
  papeisDaLoja?: boolean;
}

const sombraBtnWa = "0 0 0 1.5px rgba(220,255,240,.8), inset 0 1px 0 rgba(255,255,255,.45), 0 12px 28px rgba(5,80,60,.5)";

/** O botão verde do WhatsApp (o único da tela que não é violeta). */
function BtnWa({ children, onPress, disabled, carregando, testID, tour }: {
  children: React.ReactNode; onPress?: () => void; disabled?: boolean; carregando?: boolean; testID?: string; tour?: string;
}) {
  return (
    <Pressable
      onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} testID={testID}
      {...(tour ? tourTarget(tour) : {})}
      style={[{
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 52, paddingHorizontal: 24,
        borderRadius: 999, backgroundColor: "#059669", opacity: disabled ? 0.5 : 1,
      } as any, WEB ? { backgroundImage: "linear-gradient(135deg,#34d399,#059669)", boxShadow: sombraBtnWa } as any : null]}
    >
      {carregando && <ActivityIndicator size="small" color="#fff" />}
      <Text style={t(16, "#fff", "700")}>{children}</Text>
      {!carregando && <Icon name="arrow_right" size={18} color="#fff" />}
    </Pressable>
  );
}

function BtnSec({ children, onPress, testID, disabled }: { children: React.ReactNode; onPress?: () => void; testID?: string; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress} disabled={disabled} accessibilityRole="button" testID={testID}
      style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, alignSelf: "flex-start", alignItems: "center", justifyContent: "center",
        borderWidth: 1, borderColor: V.line, backgroundColor: V.fill, opacity: disabled ? 0.5 : 1 }}
    >
      <Text style={t(14, V.ink, "600")}>{children}</Text>
    </Pressable>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", height: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: V.okBg }}>
      <Text style={t(12, V.ok, "700")}>{children}</Text>
    </View>
  );
}

function Ico({ nome, ok }: { nome: string; ok?: boolean }) {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: ok ? V.okBg : V.on }}>
      <Icon name={nome} size={19} color={ok ? V.ok : V.acc} />
    </View>
  );
}

function Linha({ icone, titulo, sub, ok }: { icone: string; titulo: string; sub?: string; ok?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 14, alignItems: sub ? "flex-start" : "center" }}>
      <Ico nome={icone} ok={ok} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={t(15, V.ink, "700")}>{titulo}</Text>
        {!!sub && <Text style={t(14, V.ink2)}>{sub}</Text>}
      </View>
    </View>
  );
}

/** Celular de verdade (tela estreita E toque/agente móvel): lá a janela do Facebook não abre. Janela estreita de computador não conta. */
export function ehCelular(largura: number): boolean {
  if (largura >= 700 || typeof navigator === "undefined") return false;
  const ua = String(navigator.userAgent || "");
  return (navigator.maxTouchPoints || 0) > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

/** "Antes de ligar, saiba": o que muda no WhatsApp da loja ao trazer o número para a Aura. */
export const ANTES_DE_LIGAR = [
  "O app do WhatsApp para Windows para com este número. Use o WhatsApp Web, ou atenda aqui na Aura.",
  "Listas de transmissão param de funcionar. Grupos continuam só no celular.",
  "Abra o WhatsApp do celular pelo menos a cada 14 dias, ou a ligação cai.",
];

const ROTULO_CAMPO: Record<string, string> = { foto: "foto", nome: "nome", endereco: "endereço", site: "site" };

/** "Foto, nome e endereço vieram do cadastro da Aura." só com o que o servidor diz que pôs. Nada posto: sem frase. */
export function fraseDoPerfil(item: WaConexaoItemEstado | undefined): string {
  if (!item || item.estado !== "ok" || !Array.isArray(item.campos)) return "";
  const nomes = ["foto", "nome", "endereco", "site"].filter((c) => item.campos!.includes(c)).map((c) => ROTULO_CAMPO[c]);
  if (nomes.length === 0) return "";
  const lista = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  const primeira = lista.charAt(0).toUpperCase() + lista.slice(1);
  return `${primeira} ${nomes.length === 1 ? "veio" : "vieram"} do cadastro da Aura.`;
}

/** Os três passos para passar do WhatsApp comum para o Business. */
function PassosBusiness({ testID }: { testID: string }) {
  return (
    <View style={{ gap: 10, maxWidth: 520 }} testID={testID} accessibilityRole="list">
      {PASSOS_BUSINESS.map((txt, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }} accessible accessibilityLabel={`Passo ${i + 1}. ${txt}`}>
          <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: V.chkLine }}>
            <Text style={t(12.5, V.ink2, "700")}>{String(i + 1)}</Text>
          </View>
          <Text style={[t(14.5, V.ink2), { flex: 1, minWidth: 0 }]}>{txt}</Text>
        </View>
      ))}
    </View>
  );
}

function abrirAura(passo: WaConexaoPassoTela, codigo: string, companyId: string) {
  try { (waApi as any).conexaoFunil?.(companyId, "chamou_a_aura")?.catch?.(() => {}); } catch { /* medição */ }
  Linking.openURL(linkChamarAura(passo, codigo)).catch(() => {});
}

/** Dados do cadastro que a Aura pré-preenche: só o que existe. */
function dadosDoCadastro(p: any): string[] {
  if (!p || typeof p !== "object") return [];
  const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const rua = [s(p.address_street), s(p.address_number)].filter(Boolean).join(", ");
  const cidade = s(p.address_city);
  const fone = s(p.phone);
  return [
    s(p.trade_name) || s(p.name),
    s(p.email),
    fone,
    s(p.website).replace(/^https?:\/\//i, ""),
    rua && cidade ? `${rua}, ${cidade}` : "",
  ].filter(Boolean);
}

const TEXTO_ITEM: Record<Exclude<WaConexaoItem, "modelos">, { feito: string; fazendo: string; sub: string; subOk?: string; subErro: string; erro: string }> = {
  numero: {
    fazendo: "Ligando o número", feito: "Número ligado", erro: "O número não terminou de conectar",
    sub: "O número da loja, como já é no celular", subErro: "Toque em Reconectar; leva um minuto.",
  },
  perfil: {
    fazendo: "Pondo foto, nome e endereço da loja no WhatsApp", feito: "Foto, nome e endereço da loja no WhatsApp",
    erro: "Não deu para pôr a foto e o endereço agora",
    sub: "Usamos o logo e o endereço do seu cadastro", subErro: "O resto já funciona. Se quiser, chame a Aura para conferir.",
  },
  eventos: {
    fazendo: "Deixando as conversas prontas para você", feito: "Conversas prontas", erro: "Não deu para deixar as conversas prontas agora",
    sub: "As novas mensagens das clientes chegam aqui", subErro: "Chame a Aura para conferir.",
  },
};

const SUB_INDISPONIVEL = "O WhatsApp não deixou mudar a foto e o endereço daqui. Dá para fazer no celular: WhatsApp Business › Configurações › Perfil comercial.";

function ItemFeito({ it, fone, coexistence, onChamar, primeiro }: { it: WaConexaoItemEstado; fone: string; coexistence: boolean; onChamar: (codigo: string) => void; primeiro?: boolean }) {
  const x = TEXTO_ITEM[it.item as Exclude<WaConexaoItem, "modelos">];
  if (!x) return null;
  const ok = it.estado === "ok";
  const erro = it.estado === "erro";
  const neutro = it.estado === "indisponivel";
  const rodando = it.estado === "rodando";
  const titulo = erro ? x.erro : ok || neutro ? x.feito : x.fazendo;
  let sub = erro ? x.subErro : neutro ? SUB_INDISPONIVEL : ok && x.subOk ? x.subOk : x.sub;
  if (it.item === "numero" && ok && fone !== "—") sub = coexistence ? `${fone}, que continua no celular` : fone;
  return (
    <View
      testID={`wa-conexao-item-${it.item}`}
      accessibilityLabel={`${titulo}. ${ok ? "Pronto" : neutro ? "Não dá para fazer daqui" : erro ? "Com problema" : "Em andamento"}`}
      style={{ flexDirection: "row", gap: 14, alignItems: "center", paddingVertical: 14, borderTopWidth: primeiro ? 0 : 1, borderTopColor: V.rule, opacity: it.estado === "pendente" ? 0.6 : 1 }}
    >
      <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: ok ? V.okBg : erro ? V.badBg : "transparent", borderWidth: ok || erro || neutro ? 0 : 2, borderColor: V.chkLine }}>
        {ok ? <Text style={t(13, V.ok, "800")}>✓</Text> : neutro ? <Text style={t(15, V.ink3, "700")} testID={`wa-conexao-item-${it.item}-neutro`}>–</Text> : erro ? <Text style={t(13, V.bad, "800")}>!</Text> : rodando ? <ActivityIndicator size="small" color={V.acc} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={t(15, V.ink, "700")}>{titulo}</Text>
        <Text style={t(13.5, V.ink2)}>{sub}</Text>
        {erro && it.item !== "numero" && (
          <Lnk onPress={() => onChamar(`${it.item}/${it.causa || "outro"}${it.codigo ? "/" + it.codigo : ""}`)} testID={`wa-conexao-item-${it.item}-chamar`}>Chamar a Aura</Lnk>
        )}
      </View>
    </View>
  );
}

export function ConexaoVidro({ companyId, status, onChanged, lojaNome, onFluxo, onProximo, filaDoDia, respostasDaAura, cartazDaLoja, papeisDaLoja }: Props) {
  // Todas as lojas ligam o número que já usam (coexistência): não há "usar um número novo".
  const sig = useWaEmbeddedSignup(companyId, status, onChanged, "coexistence", { funil: true });
  const { mode, fase, causa, codigo, conectou, busy, btnDisabled, startSignup, disconnect, recomecar, erroDaLoja } = sig;
  const prog = useWaConexaoProgresso(companyId, fase === "terminando" && conectou);
  const [confirmOff, setConfirmOff] = useState(false);
  const [perfil, setPerfil] = useState<any>(null);
  const [largura, setLargura] = useState(0);
  const { width: larguraRN } = useWindowDimensions();
  // No navegador a largura real vem da janela (o hook só faz repintar quando ela muda).
  const janela = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : larguraRN;
  const [emailEstado, setEmailEstado] = useState<"" | "enviando" | "ok" | "erro">("");
  const abriuRef = useRef(false);
  const [passosAbertos, setPassosAbertos] = useState(false);

  const celular = mode !== "conectado" && (mode === "nativo" || ehCelular(janela));
  const coexistence = true;
  const fone = fmtPhoneBR(status?.phone_display);
  const nomeLoja = lojaNome || "da loja";

  // Cadastro: pré-preenchimento mostrado no Começar e painel do Pronto.
  useEffect(() => {
    if (!companyId) return;
    let vivo = true;
    Promise.resolve(companiesApi.getProfile(companyId)).then((p) => { if (vivo) setPerfil(p); }).catch(() => {});
    return () => { vivo = false; };
  }, [companyId]);

  // Funil: abriu (uma vez, só se ainda não está ligado).
  useEffect(() => {
    if (abriuRef.current || mode === "conectado" || !companyId) return;
    abriuRef.current = true;
    try { (waApi as any).conexaoFunil?.(companyId, "abriu")?.catch?.(() => {}); } catch { /* medição */ }
  }, [mode, companyId]);

  const itemNumero = prog.itens.find((i) => i.item === "numero");
  const numeroFalhou = fase === "terminando" && prog.terminou && itemNumero?.estado === "erro";
  const pronto = fase === "terminando" && prog.terminou && !numeroFalhou;

  let etapa: "comecar" | "janela" | "terminando" | "pronto" | "erro" | "conectado" | "celular" | "indisponivel";
  if (causa || numeroFalhou) etapa = "erro";
  else if (fase === "janela") etapa = "janela";
  else if (pronto) etapa = "pronto";
  else if (fase === "terminando") etapa = "terminando";
  else if (mode === "conectado") etapa = "conectado";
  else if (mode === "indisponivel") etapa = "indisponivel";
  else if (celular) etapa = "celular";
  else etapa = "comecar";

  const passoTela: WaConexaoPassoTela = etapa === "janela" ? "janela" : etapa === "terminando" || etapa === "pronto" || numeroFalhou ? "terminando" : "comecar";

  useEffect(() => {
    onFluxo?.(mode !== "conectado" || fase !== "inicio" || !!causa);
  }, [mode, fase, causa, onFluxo]);

  const chamar = useCallback((cod: string) => abrirAura(passoTela, cod, companyId), [passoTela, companyId]);

  const doDisconnect = useCallback(async () => {
    try { await disconnect(); setConfirmOff(false); recomecar(); } catch { /* o motivo fica no diálogo */ }
  }, [disconnect, recomecar]);

  const mandarLink = useCallback(async () => {
    setEmailEstado("enviando");
    try {
      await waApi.conexaoLinkPorEmail(companyId);
      setEmailEstado("ok");
    } catch {
      setEmailEstado("erro");
    }
  }, [companyId]);

  const proximo = useCallback((alvo: WaConexaoProximo) => {
    // O cartaz abre a janela de impressão e o Pronto fica onde está; o pai abre a janela no mesmo toque (sem espera antes).
    if (alvo === "cartaz") { onProximo?.(alvo); return; }
    recomecar();
    onProximo?.(alvo);
  }, [recomecar, onProximo]);

  const largo = largura >= 760;
  const duasColunas: any = largo ? { flexDirection: "row", gap: 40, alignItems: "flex-start" } : { gap: 24 };
  const esquerda: any = largo ? { flex: 1, minWidth: 0, gap: 22 } : { gap: 20 };
  const direita: any = largo ? { width: 480, maxWidth: "52%" } : {};
  const tituloTam = largo ? 52 : 34;

  // ── Se der errado: um quadro por causa ─────────────────────
  const quadroErro = (): WaConexaoQuadro => {
    if (numeroFalhou && !causa) {
      return { causa: "outro", titulo: "A conexão do número não terminou", texto: "Toque em Reconectar; leva um minuto. Nada se perde.", saida: "reconectar", rotulo: "Reconectar", tambemChamar: true };
    }
    return QUADROS[causa || "outro"];
  };

  const acaoDoQuadro = (q: WaConexaoQuadro) => {
    if (q.saida === "chamar") return chamar(codigo || q.causa);
    recomecar();
    if (q.saida === "reconectar" || q.saida === "tentar_de_novo" || q.saida === "continuar") setTimeout(() => startSignup(), 0);
  };

  const corpo = () => {
    if (etapa === "conectado") {
      return (
        <View style={{ gap: 4 }} testID="wa-varejo-conectado">
          <Meta>Conexão</Meta>
          <Text style={t(22, V.ink, "800", { letterSpacing: -0.4, lineHeight: 28 })} testID="wa-varejo-conexao-titulo">WhatsApp ligado</Text>
          <Text style={t(14, V.ink2)}>{`${fone}${status?.coexistence === true ? " · também no celular" : ""}`}</Text>
          {status?.registered === false && (
            <View testID="wa-varejo-nao-registrado" style={{ marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: V.warnBg }}>
              <Text style={t(13, V.warn, "600")}>A conexão do número não terminou. Toque em Reconectar; leva um minuto.</Text>
              <View style={{ marginTop: 8 }}>
                <BtnSec onPress={startSignup} disabled={!!btnDisabled} testID="wa-varejo-reconectar-registro">Reconectar</BtnSec>
              </View>
            </View>
          )}
          <View style={{ marginTop: 10 }}>
            <Lnk onPress={() => setConfirmOff(true)} testID="wa-varejo-desconectar">Trocar o número</Lnk>
          </View>
        </View>
      );
    }

    if (etapa === "indisponivel") {
      return (
        <View style={{ gap: 12 }} testID="wa-varejo-conexao-indisponivel">
          <Titulo tamanho={30}>Ligar o WhatsApp</Titulo>
          <Text style={t(15, V.ink2)}>A conexão do WhatsApp ainda não está liberada nesta conta. Fale com a Aura.</Text>
          <BtnSec onPress={() => chamar("indisponivel")} testID="wa-varejo-chamar-indisponivel">Chamar a Aura</BtnSec>
        </View>
      );
    }

    if (etapa === "celular") {
      return (
        <View style={{ gap: 18 }} testID="wa-conexao-celular">
          <Titulo tamanho={34}>No computador, em 3 minutos</Titulo>
          <Text style={t(16, V.ink2)}>A janela do Facebook não abre no celular. No computador leva uns 3 minutos, e o celular só confirma um aviso no meio do caminho.</Text>
          <Superficie padding={20} gap={12} raio={24}>
            <Linha icone="mail" titulo={`Link para o seu e-${WJ}mail`} sub="Abra no computador e siga de lá." />
            <BtnPrimario onPress={mandarLink} desabilitado={emailEstado === "enviando" || emailEstado === "ok"} carregando={emailEstado === "enviando"} semSeta testID="wa-conexao-link-email">
              {emailEstado === "ok" ? "Link enviado" : `Mandar o link para o meu e-${WJ}mail`}
            </BtnPrimario>
            {emailEstado === "ok" && <Text style={t(13.5, V.ok, "600")} testID="wa-conexao-link-ok">{`Mandamos o link para o seu e-${WJ}mail. Abra no computador e siga de lá.`}</Text>}
            {emailEstado === "erro" && <Text style={t(13.5, V.bad, "600")} testID="wa-conexao-link-erro">Não deu para mandar agora. Tente de novo.</Text>}
          </Superficie>
        </View>
      );
    }

    if (etapa === "janela") {
      const passos = [
        { n: 1, t: "Entre com um Facebook", d: "Se preferir, use o seu pessoal. É só um login: nada é publicado e nada muda no seu perfil." },
        { n: 2, t: "Confira os dados da loja e toque em Avançar", d: "Já vão preenchidos pela Aura. Só mude se algo estiver errado." },
        { n: 3, t: "Confirme no celular", d: "O WhatsApp da loja mostra um aviso. Toque em Confirmar e volte para cá." },
      ];
      return (
        <View style={{ gap: 18 }} testID="wa-conexao-janela">
          <Titulo tamanho={tituloTam - 6}>Siga na janela que abriu</Titulo>
          <Text style={t(16, V.ink2)}>O WhatsApp pede um login do Facebook para seguir. São três toques, e esta tela acompanha com você.</Text>
          <View style={{ maxWidth: 560, width: "100%", alignSelf: "flex-start" }} testID="wa-conexao-janela-passos">
          <Superficie padding={{ h: 24, v: 8 }} gap={0} raio={28}>
            {passos.map((p, i) => {
              // Os três passos têm o mesmo estilo neutro: não sabemos em qual deles a pessoa está.
              return (
                <View key={p.n} style={{ flexDirection: "row", gap: 14, alignItems: "flex-start", paddingVertical: 14, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: V.rule }}>
                  <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: V.chkLine }}>
                    <Text style={t(13, V.ink2, "700")}>{String(p.n)}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={t(15, V.ink, "700")}>{p.t}</Text>
                    <Text style={t(13.5, V.ink2)}>{p.d}</Text>
                  </View>
                </View>
              );
            })}
          </Superficie>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18 }}>
            <Lnk onPress={startSignup} testID="wa-conexao-abrir-de-novo">A janela sumiu? Abrir de novo</Lnk>
            <Lnk onPress={() => chamar("travou/janela")} testID="wa-conexao-travou">Travou em algum passo?</Lnk>
          </View>
        </View>
      );
    }

    if (etapa === "terminando" || etapa === "pronto") {
      if (etapa === "terminando") {
        return (
          <View style={largo ? duasColunas : { gap: 20 }} testID="wa-conexao-terminando">
            <View style={esquerda}>
              <Titulo tamanho={tituloTam}>Quase lá</Titulo>
              <Text style={t(largo ? 18 : 16, V.ink2)}>A Aura está arrumando tudo. Pode sair desta tela: avisamos no sino quando terminar.</Text>
            </View>
            <View style={direita}>
              <Superficie padding={{ h: 28, v: 10 }} gap={0} raio={28}>
                {prog.itens.map((it, i) => <ItemFeito key={it.item} it={it} primeiro={i === 0} fone={fone} coexistence={coexistence} onChamar={chamar} />)}
              </Superficie>
            </View>
          </View>
        );
      }
      const algumErro = prog.itens.some((i) => i.estado === "erro");
      const itemPerfil = prog.itens.find((i) => i.item === "perfil");
      const perfilOk = itemPerfil?.estado === "ok";
      const frase = fraseDoPerfil(itemPerfil);
      const endereco = perfil ? [[perfil.address_street, perfil.address_number].filter(Boolean).join(", "), perfil.address_city].filter(Boolean).join(", ") : "";
      const nome = (perfil && (perfil.trade_name || perfil.name)) || lojaNome || "";
      return (
        <View style={{ gap: 22 }} testID="wa-conexao-pronto">
          <View style={largo ? duasColunas : { gap: 20 }}>
            <View style={esquerda}>
              <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: V.okBg }}>
                <Text style={t(30, V.ok, "800", { lineHeight: 36 })}>✓</Text>
              </View>
              <Titulo tamanho={largo ? 52 : 32}>{`O WhatsApp ${lojaNome ? "da " + lojaNome : "da loja"} está na Aura`}</Titulo>
              <Text style={t(17, V.ink2)} testID="wa-conexao-pronto-texto">{filaDoDia ? "Responder as clientes já funciona agora. A fila do dia chega amanhã às 8h, com quem chamar e o texto pronto." : "Responder as clientes já funciona agora."}</Text>
              {algumErro && (
                <View style={{ padding: 12, borderRadius: 14, backgroundColor: V.warnBg }} testID="wa-conexao-pronto-atencao">
                  <Text style={t(13.5, V.warn, "600")}>{`${prog.itens.filter((i) => i.estado === "erro").length === 1 ? "Um item não terminou" : "Alguns itens não terminaram"}. O resto já funciona.`}</Text>
                  <Lnk onPress={() => chamar(prog.itens.filter((i) => i.estado === "erro").map((i) => `${i.item}/${i.causa || "outro"}${i.codigo ? "/" + i.codigo : ""}`).join(","))} testID="wa-conexao-pronto-chamar">Chamar a Aura</Lnk>
                </View>
              )}
            </View>
            {perfilOk && !!nome && !!frase && (
              <View style={direita}>
                <Superficie padding={{ h: 24, v: 22 }} gap={12} raio={28}>
                  <Meta>Como a cliente vê a loja</Meta>
                  <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                    <View style={{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "#7c3aed" }}>
                      <Text style={t(20, "#fff", "800")}>{`${String(nome).trim().charAt(0).toUpperCase()}.`}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={t(17, V.ink, "700")}>{nome}</Text>
                      {!!endereco && <Text style={t(13, V.ink2)}>{endereco}</Text>}
                    </View>
                  </View>
                  <Text style={t(13.5, V.ink2)} testID="wa-conexao-pronto-frase">{`${frase} Para mudar, mude no cadastro da loja.`}</Text>
                </Superficie>
              </View>
            )}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
            {PROXIMOS.filter(([alvo]) => (alvo !== "respostas" || respostasDaAura === true) && (alvo !== "cartaz" || cartazDaLoja === true) && (alvo !== "papeis" || papeisDaLoja === true)).map(([alvo, meta, titulo, desc], _i, lista) => (
              <Pressable
                key={alvo} onPress={() => proximo(alvo)} accessibilityRole="button" testID={`wa-conexao-proximo-${alvo}`}
                style={{ flexGrow: 1, flexBasis: largo ? 280 : "100%", maxWidth: lista.length === 1 ? 460 : undefined, minWidth: 0, minHeight: 44, gap: 8, padding: 20, borderRadius: 22, borderWidth: 1, borderColor: V.dryLine, backgroundColor: V.fill }}
              >
                <Meta>{meta}</Meta>
                <Text style={t(19, V.ink, "700")}>{titulo}</Text>
                <Text style={t(14, V.ink2)}>{desc}</Text>
              </Pressable>
            ))}
          </View>
          <Superficie padding={{ h: 24, v: 18 }} gap={12} raio={28}>
            <Linha icone="message_circle" ok titulo="O celular continua valendo." sub="Quer chamar uma cliente que não escreve há mais de um dia? Mande pelo WhatsApp do celular, como sempre, sem gastar nada: a conversa aparece aqui sozinha." />
          </Superficie>
        </View>
      );
    }

    if (etapa === "erro") {
      const q = quadroErro();
      return (
        <View style={{ gap: 18, maxWidth: 640 }} testID="wa-conexao-erro">
          <Titulo tamanho={largo ? 44 : 30}>Se algo der errado</Titulo>
          <Superficie padding={{ h: 24, v: 22 }} gap={10} raio={22} variante="dry" testID={`wa-conexao-erro-${q.causa}`}>
            <Text style={t(18, V.ink, "700")} accessibilityRole="header">{q.titulo}</Text>
            <Text style={t(15, V.ink2)}>{q.texto}</Text>
            {q.passos && <PassosBusiness testID="wa-conexao-erro-passos" />}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "center", marginTop: 4 }}>
              {q.saida === "chamar"
                ? <BtnPrimario onPress={() => acaoDoQuadro(q)} semSeta testID="wa-conexao-erro-acao">{q.rotulo}</BtnPrimario>
                : q.saida === "reconectar"
                  ? <BtnWa onPress={() => acaoDoQuadro(q)} testID="wa-conexao-erro-acao">{q.rotulo}</BtnWa>
                  : <BtnPrimario onPress={() => acaoDoQuadro(q)} semSeta testID="wa-conexao-erro-acao">{q.rotulo}</BtnPrimario>}
              {q.tambemChamar && <BtnSec onPress={() => chamar(codigo || q.causa)} testID="wa-conexao-erro-chamar">Chamar a Aura</BtnSec>}
            </View>
          </Superficie>
          <Text style={t(13.5, V.ink3)}>"Chamar a Aura" abre a conversa com o suporte e já manda o passo em que parou e o motivo. Você não precisa explicar nada.</Text>
          <Lnk onPress={recomecar} testID="wa-conexao-erro-voltar">Voltar ao começo</Lnk>
        </View>
      );
    }

    // ── 1 · Começar ──────────────────────────────────────────
    const dados = dadosDoCadastro(perfil);
    return (
      <View style={duasColunas} testID="wa-varejo-conexao-disponivel">
        <View style={esquerda}>
          <Titulo tamanho={tituloTam}>Traga o WhatsApp da loja para a Aura</Titulo>
          <Text style={t(largo ? 18 : 16, V.ink2)}>
            {mode === "reconectar"
              ? "A conexão do número caiu. Toque em Reconectar, com o mesmo número; nada se perde."
              : coexistence
                ? "O mesmo número de hoje, agora dentro do sistema. Ele continua funcionando no celular, como sempre."
                : "Um número novo, só para a loja, dentro do sistema. Ele não precisa estar em nenhum celular."}
          </Text>
          {coexistence && mode !== "reconectar" && (
            <View style={{ gap: 2 }} testID="wa-conexao-business">
              <Text style={t(largo ? 15 : 14, V.ink2)}>Ele precisa estar no app WhatsApp Business (o do ícone com um B). Se a loja usa o WhatsApp comum, dá para passar para o Business no mesmo celular e no mesmo número, trazendo as conversas.</Text>
              <Lnk
                style={{ marginLeft: -4 }}
                onPress={() => setPassosAbertos((a) => !a)} testID="wa-conexao-business-link"
                label={`Como passar para o WhatsApp Business. ${passosAbertos ? "Aberto" : "Fechado"}`}
              >Como passar para o WhatsApp Business</Lnk>
              {passosAbertos && <PassosBusiness testID="wa-conexao-business-passos" />}
            </View>
          )}
          <View style={{ gap: 18 }} testID="wa-conexao-vantagens">
            <Linha icone="message_circle" titulo="Responda as clientes daqui" sub="Com a compra, o crediário e o aniversário de cada uma do lado." />
            <Linha icone="clock" titulo="A fila do dia pronta" sub="Parcelas, aniversários e quem sumiu, com o texto pronto para enviar." />
            <Linha icone="store" titulo="A loja inteira na conversa" sub="Produto com fotos e tamanhos, orçamento, Pix e link da loja em um toque." />
          </View>
        </View>
        <View style={direita}>
          <Superficie padding={{ h: 32, v: 30 }} gap={18} raio={28}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <Meta>Leva uns 3 minutos</Meta>
              <Chip>Sem custo para ligar</Chip>
            </View>
            <Text style={t(24, V.ink, "800", { letterSpacing: -0.5, lineHeight: 30 })}>Tenha à mão</Text>
            <Linha icone="message_circle" ok titulo="O celular com o WhatsApp da loja" />
            <Linha icone="lock" ok titulo="Um Facebook para entrar" sub="Pode ser o seu pessoal. É só um login para chegar ao WhatsApp: nada é publicado e nada muda no seu perfil." />
            <View
              testID="wa-conexao-antes-de-ligar" accessibilityRole="summary"
              style={{ gap: 4, padding: 14, borderRadius: 16, backgroundColor: V.warnBg, borderWidth: 1, borderColor: ESCURO ? "rgba(252,211,77,.3)" : "rgba(217,119,6,.35)" }}
            >
              <Text style={t(14, V.ink, "700")}>Antes de ligar, saiba</Text>
              {ANTES_DE_LIGAR.map((txt, i) => <Text key={i} style={t(13.5, V.ink2)}>{`· ${txt}`}</Text>)}
            </View>
            {dados.length > 0 && (
              <View style={{ gap: 6, padding: 14, borderRadius: 18, backgroundColor: V.on, borderWidth: 1, borderColor: V.lineOn }} testID="wa-conexao-preenche">
                <Text style={t(14, V.ink, "700")}>A Aura já preenche para você</Text>
                <Text style={t(13.5, V.ink2)}>{dados.join(" · ")}</Text>
              </View>
            )}
            <BtnWa onPress={startSignup} disabled={!!btnDisabled} carregando={busy} testID="wa-varejo-conectar" tour="wa.conectar">
              {busy ? "Conectando…" : btnDisabled ? "Carregando…" : mode === "reconectar" ? "Reconectar o WhatsApp" : "Ligar o WhatsApp"}
            </BtnWa>
            {!!erroDaLoja && (
              <View testID="wa-conexao-erro-da-loja" accessibilityRole="alert" style={{ padding: 12, borderRadius: 14, backgroundColor: V.warnBg }}>
                <Text style={t(13.5, V.warn, "600")}>{erroDaLoja}</Text>
              </View>
            )}
          </Superficie>
        </View>
      </View>
    );
  };

  return (
    <View
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      style={{ minWidth: 0, maxWidth: "100%", gap: 14 }}
      testID="wa-varejo-conexao" {...tourTarget("wa.conexao")}
    >
      {corpo()}
      <ResponsiveSheet
        visible={confirmOff}
        onClose={() => (busy ? null : setConfirmOff(false))}
        maxWidth={440}
        sheetStyle={{ backgroundColor: Colors.bg3, padding: 20 }}
      >
        <View style={{ gap: 10 }} testID="wa-varejo-confirmar-desconectar">
          <Text style={{ fontSize: 15, fontWeight: "800", color: Colors.ink }}>Trocar o número?</Text>
          <Text style={{ fontSize: 12.5, color: Colors.ink2, lineHeight: 18 }} testID="wa-varejo-trocar-aviso">A loja fica sem WhatsApp até ligar o novo.</Text>
          <Text style={{ fontSize: 12.5, color: Colors.ink2, lineHeight: 18 }}>
            As conversas novas deixam de chegar aqui, e o que ainda não saiu não será enviado. O número continua sendo da loja e pode ser ligado de novo depois.
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
            <Pressable onPress={() => setConfirmOff(false)} disabled={busy} accessibilityRole="button" style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border, borderRadius: 10 }}>
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: Colors.ink3 }}>Cancelar</Text>
            </Pressable>
            <Pressable onPress={doDisconnect} disabled={busy} accessibilityRole="button" style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", backgroundColor: Colors.red, borderRadius: 10, opacity: busy ? 0.5 : 1 }}>
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: "#fff" }}>{busy ? "Desligando…" : "Trocar o número"}</Text>
            </Pressable>
          </View>
        </View>
      </ResponsiveSheet>
    </View>
  );
}
