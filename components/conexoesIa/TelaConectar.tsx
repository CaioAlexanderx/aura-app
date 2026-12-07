// ============================================================
// AURA. — /conectar: autorização da conexão com o ChatGPT (07/12/2026)
//
// O ChatGPT abre /oauth/authorize no backend, que grava um pedido pendente
// (10 min) e manda para APP_URL/conectar?pedido=<id>. Esta página é a mesma
// porta de entrada do login (AuthStage: palco, orbe e cartão de vidro), fora
// da casca logada, com os cenários do mockup aprovado
// (docs/mockups/chatgpt-conexao-aura.html):
//
//   A1  sem login: o login da Aura no mesmo palco, com a frase de contexto.
//       Mesma chamada do login (useAuthStore.login); depois volta aqui.
//   A2  dona: o que ele poderá ler, a escolha da loja (e "Todas as lojas"
//       quando pode_consolidado).
//   A3  vendedora: item sem permissão aparece "Fica de fora" com o porquê; a
//       loja vem fixa (loja_fixa).
//   A4  "Pronto! Pode voltar ao ChatGPT", e o redirect sai sozinho em
//       seguida, com o botão reserva.
//   A5  bloqueio "teste" (Ver planos) e "pausa" (Pagar a mensalidade,
//       Falar com a gente).
//   Cancelar: "Tudo bem, nada foi conectado" e o redirect do negar.
//   Pedido expirado ou inválido: pede para tentar de novo pelo ChatGPT.
//
// Quem pode conectar é o backend que decide (bloqueio vem no pedido e é
// conferido de novo no aprovar): nada de gate pelo plano do JWT aqui.
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, Platform, Linking, StyleSheet, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuthStore } from "@/stores/auth";
import { ApiError } from "@/services/api";
import { conexoesIaApi, type PedidoDeConexao } from "@/services/conexoesIaApi";
import { AuthStage, type OrbMood } from "@/components/auth/AuthStage";
import { Stage } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { waAura } from "@/constants/suporteAura";
import { ROTA_CHECKOUT } from "@/utils/muroDeAssinatura";
import { guardarDestino } from "@/utils/destinoDepoisDoLogin";
import { guardarPrimeiroNome } from "@/utils/primeiroNomeNoAparelho";
import { MSG_LOGIN_FALTA_DADO } from "@/utils/mensagensDoApp";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { defDoItem, escopoInicial, fraseDoFicaDeFora, iniciais, rotuloDoPapel, textoDoTodas } from "@/utils/conexoesIa";
import { IconeIa } from "./icones";

const isWeb = Platform.OS === "web";
/** Tempo do "Pronto!" na tela antes de reabrir o ChatGPT. */
export const ESPERA_DO_REDIRECT_MS = 1600;
/** Até o login, o pedido não é lido (a rota pede o JWT): o nome do v1 é o ChatGPT. */
const CLIENTE_PADRAO = "ChatGPT";

const hook = (k: string, v = "1") => (isWeb ? ({ dataSet: { [k]: v } } as any) : {});
/** Vários ganchos no mesmo elemento (um só dataSet). */
const hooks = (m: Record<string, string>) => (isWeb ? ({ dataSet: m } as any) : {});
const noOutline = isWeb ? ({ outlineWidth: 0, outlineStyle: "none" } as any) : {};
// Serifada e mono inline (ver app/(auth)/login.tsx: a regra de fonte do painel vence a classe do RNW).
const serif = { fontFamily: Fonts.heading };
const mono = { fontFamily: Fonts.mono };

const CSS_ID = "aura-conectar-css";
const CSS = `
[data-cx-seal="ok"] { background-image: linear-gradient(135deg, #1f5a43 0%, #3f9d7a 38%, #9be3c6 50%, #3f9d7a 62%, #1f5a43 100%); background-size: 200% 100%; animation: cx-shimmer 4s linear infinite; }
@keyframes cx-shimmer { to { background-position: -200% 0; } }
[data-cx-spin] { animation: cx-spin 800ms linear infinite; }
@keyframes cx-spin { to { transform: rotate(360deg); } }
[data-cx-cena] { animation: cx-in 700ms cubic-bezier(0.16, 1, 0.3, 1) both; }
@keyframes cx-in { from { opacity: 0; transform: translateY(18px) scale(0.985); } to { opacity: 1; transform: none; } }
[data-cx-ctx][data-cx-ctx] { background-image: linear-gradient(135deg, rgba(196,181,253,0.10), rgba(7,4,22,0.35)); }
[data-cx-ava][data-cx-ava] { background-image: radial-gradient(circle at 35% 30%, #e9e3ff, #a78bfa 45%, #4c1d95 100%); }
[data-cx-rd="on"] { background-image: linear-gradient(135deg, #8b5cf6, #7c3aed); }
[data-cx-store] { transition: border-color 200ms cubic-bezier(0.4, 0, 0.2, 1), background-color 200ms cubic-bezier(0.4, 0, 0.2, 1); }
[data-cx-store]:focus-visible, [data-cx-btn]:focus-visible { outline: 2px solid ${Stage.violet4}; outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  [data-cx-ghost][data-cx-ghost]:hover { background-color: rgba(230,226,244,0.09); }
  [data-cx-lnk][data-cx-lnk]:hover { color: ${Stage.violet4}; text-decoration: underline; text-underline-offset: 3px; }
}
.as-static [data-cx-seal], .as-static [data-cx-spin], .as-static [data-cx-cena] { animation: none !important; }
@media (prefers-reduced-motion: reduce) {
  [data-cx-seal], [data-cx-spin], [data-cx-cena] { animation: none !important; }
  [data-cx-store] { transition: none !important; }
}
`;

function injetarCss() {
  if (!isWeb || typeof document === "undefined") return;
  try {
    if (document.getElementById(CSS_ID)) return;
    const st = document.createElement("style");
    st.id = CSS_ID; st.textContent = CSS;
    document.head.appendChild(st);
  } catch { /* sem animação */ }
}

export type Cena = "carregando" | "entrar" | "consentir" | "pronto" | "cancelado" | "teste" | "pausa" | "expirado" | "erro";

/** Sai da Aura para o ChatGPT (ou o WhatsApp). Objeto para os testes trocarem. */
export const navegacao = {
  abrir(url: string): void {
    if (isWeb && typeof window !== "undefined") { window.location.assign(url); return; }
    Linking.openURL(url).catch(() => { /* sem como abrir */ });
  },
  /** WhatsApp da Aura em outra aba: o pedido continua aberto nesta. */
  abrirEmOutraAba(url: string): void {
    if (isWeb && typeof window !== "undefined") { window.open(url, "_blank", "noopener,noreferrer"); return; }
    Linking.openURL(url).catch(() => { /* sem como abrir */ });
  },
};
const abrirFora = (url: string) => navegacao.abrir(url);

function parametro(v: unknown): string {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === "string" ? x.trim() : "";
}

/** Pedido vencido ou que não existe: o backend responde 404 ou 410. */
function ehPedidoVencido(err: unknown): boolean {
  // Contrato: expirado = 410 { expirado: true }; inexistente = 404.
  return err instanceof ApiError && (err.status === 404 || err.status === 410 || !!(err.data && err.data.expirado));
}

// ── Peças do cartão ──────────────────────────────────────────────────
function Topo({ etiqueta }: { etiqueta: string }) {
  return (
    <View style={s.top}>
      <Text style={s.brand}>Aura<Text style={s.brandDot}>.</Text></Text>
      <Text style={[s.tag, mono]}>{etiqueta.toUpperCase()}</Text>
    </View>
  );
}

/** Título serifado com a parte em itálico violeta: partes [antes, em, depois]. */
function Diz({ antes, em, depois, testID }: { antes: string; em: string; depois?: string; testID?: string }) {
  const { width } = useWindowDimensions();
  return (
    <Text style={[s.say, width <= 480 && s.sayNarrow, serif]} role="heading" aria-level={1} testID={testID}>
      <Text style={serif}>{antes}</Text>
      <Text style={[s.em, serif]}>{em}</Text>
      {depois ? <Text style={serif}>{depois}</Text> : null}
    </Text>
  );
}

function Selo({ tipo, icone }: { tipo: "ok" | "soft" | "plain"; icone: string }) {
  const cor = tipo === "ok" ? "#06281c" : tipo === "soft" ? Stage.peach : Stage.violet4;
  return (
    <View style={[s.seal, tipo === "ok" ? s.sealOk : tipo === "soft" ? s.sealSoft : s.sealPlain]} {...(tipo === "ok" ? hook("cxSeal", "ok") : {})} aria-hidden>
      <IconeIa nome={icone} size={30} cor={cor} espessura={tipo === "ok" ? 2.6 : 1.8} />
    </View>
  );
}

function Botao({ children, onPress, fantasma, ocupado, testID, label }: { children: string; onPress: () => void; fantasma?: boolean; ocupado?: boolean; testID?: string; label?: string }) {
  const { width } = useWindowDimensions();
  return (
    <Pressable
      onPress={onPress}
      disabled={!!ocupado}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={[fantasma ? s.btnGhost : s.btn, ocupado && { opacity: 0.7 }]}
      {...hooks(fantasma ? { cxGhost: "1", cxBtn: "1" } : { asBtn: "1", cxBtn: "1" })}
    >
      {ocupado ? <ActivityIndicator color="#fff" /> : (
        <Text style={[fantasma ? s.btnGhostText : s.btnText, !fantasma && width <= 480 && { fontSize: 14 }]}>{children}</Text>
      )}
    </Pressable>
  );
}

function LinhaDeErro({ texto }: { texto: string }) {
  return (
    <View style={s.errLine} role="alert" testID="conectar-erro">
      <IconeIa nome="warn" size={14} cor={Stage.peachInk} />
      <Text style={s.errText}>{texto}</Text>
    </View>
  );
}

function Pe({ children }: { children: React.ReactNode }) {
  return <Text style={s.foot}>{children}</Text>;
}

// ── A1: entrar ───────────────────────────────────────────────────────
function CenaEntrar({ pedidoId, onOrb }: { pedidoId: string; onOrb: (m: OrbMood) => void }) {
  const { login, isLoading } = useAuthStore();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [senhaErrada, setSenhaErrada] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const senhaRef = useRef<TextInput | null>(null);

  async function entrar() {
    if (!email || !senha) { onOrb("hmm"); setErro(MSG_LOGIN_FALTA_DADO); return; }
    setSenhaErrada(false); setErro(null);
    try {
      await login(email.trim().toLowerCase(), senha);
      guardarPrimeiroNome(useAuthStore.getState().user?.name);
      onOrb("happy");
    } catch (err) {
      onOrb("hmm");
      if (err instanceof ApiError && err.status === 401) { setSenhaErrada(true); return; }
      setErro(err instanceof ApiError ? err.message : "Não foi possível entrar. Tente novamente.");
    }
  }

  function esqueci() {
    // Depois de redefinir a senha e entrar, o login volta para este pedido.
    if (pedidoId) guardarDestino("/conectar?pedido=" + encodeURIComponent(pedidoId));
    router.push("/(auth)/forgot-password" as any);
  }

  return (
    <View testID="conectar-entrar">
      <Topo etiqueta="Entrar" />
      <Diz antes="Bom te ver " em="por aqui" depois="." />
      <View style={s.ctx} {...hook("cxCtx")}>
        <IconeIa nome="chat" size={18} cor={Stage.violet4} />
        <Text style={s.ctxText}>Para conectar o <Text style={s.ctxB}>{CLIENTE_PADRAO}</Text>, entre na sua conta Aura.</Text>
      </View>

      {senhaErrada ? (
        <View style={s.errLine} role="alert" testID="conectar-senha-errada">
          <IconeIa nome="warn" size={14} cor={Stage.peachInk} />
          <Text style={s.errText}>
            <Text>Essa senha não bateu. Quer tentar de novo ou </Text>
            <Text style={s.errLink} onPress={esqueci} role="link">redefinir</Text>
            <Text>?</Text>
          </Text>
        </View>
      ) : null}
      {erro ? <LinhaDeErro texto={erro} /> : null}

      <View style={s.field}>
        <Text style={s.label}>E-mail</Text>
        <View style={s.inp} {...hook("asInp")}>
          <IconeIa nome="mail" size={16} cor={Stage.ink3} />
          <TextInput
            style={[s.input, noOutline]}
            value={email}
            onChangeText={(v) => { setEmail(v); setSenhaErrada(false); setErro(null); }}
            placeholder="seu@email.com" placeholderTextColor="rgba(184,172,223,0.55)"
            autoCapitalize="none" keyboardType="email-address" autoComplete="email"
            accessibilityLabel="E-mail" returnKeyType="next"
            onSubmitEditing={() => senhaRef.current?.focus()}
            testID="conectar-email"
          />
        </View>
      </View>
      <View style={s.field}>
        <Text style={s.label}>Senha</Text>
        <View style={[s.inp, senhaErrada && s.inpErr]} {...hook("asInp")}>
          <IconeIa nome="senha" size={16} cor={Stage.ink3} />
          <TextInput
            ref={senhaRef}
            style={[s.input, noOutline]}
            value={senha}
            onChangeText={(v) => { setSenha(v); setSenhaErrada(false); setErro(null); }}
            placeholder="••••••••" placeholderTextColor="rgba(184,172,223,0.55)"
            secureTextEntry={!verSenha} autoComplete="current-password"
            accessibilityLabel="Senha" onSubmitEditing={entrar}
            testID="conectar-senha"
          />
          <Pressable onPress={() => setVerSenha(!verSenha)} style={s.ghost} accessibilityLabel={verSenha ? "Ocultar senha" : "Mostrar senha"} {...hook("asGhost")}>
            <Text style={s.ghostText}>{verSenha ? "Ocultar" : "Ver"}</Text>
          </Pressable>
        </View>
      </View>
      <View style={s.forgotRow}>
        <Pressable onPress={esqueci} accessibilityRole="link" style={s.lnkBox} testID="conectar-esqueci">
          <Text style={s.lnk} {...hook("cxLnk")}>Esqueci minha senha</Text>
        </Pressable>
      </View>
      <View style={s.actions}>
        <Botao onPress={entrar} ocupado={isLoading} testID="conectar-entrar-e-continuar">Entrar e continuar</Botao>
      </View>
      <Pe>Sua senha fica só com a Aura. O {CLIENTE_PADRAO} nunca vê.</Pe>
    </View>
  );
}

// ── A2/A3: consentimento ─────────────────────────────────────────────
type PropsConsentir = {
  pedido: PedidoDeConexao;
  escopo: string | null;
  onEscopo: (id: string) => void;
  onPermitir: () => void;
  onCancelar: () => void;
  onTrocarConta: () => void;
  enviando: "permitir" | "cancelar" | null;
  erro: string | null;
};

function CenaConsentir({ pedido, escopo, onEscopo, onPermitir, onCancelar, onTrocarConta, enviando, erro }: PropsConsentir) {
  const { user, company, consolidatedView, availableCompanies } = useAuthStore() as any;
  const { width } = useWindowDimensions();
  const narrow = width <= 480;
  const cliente = pedido.cliente || CLIENTE_PADRAO;

  // Dona: no consolidado, se é dona de alguma das lojas; senão, o papel na loja atual.
  const dono = consolidatedView
    ? (availableCompanies || []).some((c: any) => (c.role || "owner") === "owner")
    : ((company && company.member_role) || "owner") === "owner";
  const nomeDaLoja = (pedido.loja_fixa && pedido.loja_fixa.nome) || nomeDaLojaDe(company) || "";
  const papel = dono
    ? "Dona" + (user?.email ? " · " + user.email : "")
    : rotuloDoPapel(company?.member_role) + (nomeDaLoja ? " · " + nomeDaLoja : "");

  const itens = pedido.itens || [];
  const liberados = itens.filter((i) => i.liberado);
  const fora = itens.filter((i) => !i.liberado);
  const porque = fraseDoFicaDeFora(itens);
  const clientesLiberado = liberados.some((i) => defDoItem(i.chave).nome === "Clientes");
  const lojas = pedido.lojas || [];

  return (
    <View testID="conectar-consentir">
      <Topo etiqueta={"Conectar o " + cliente} />
      {dono ? (
        <>
          <Diz antes={"O " + cliente + " quer "} em="ler" depois=" os dados da sua loja" testID="conectar-titulo" />
          <Text style={s.sub}>Com isso você pergunta sobre a loja numa conversa e ele responde com os seus números.</Text>
        </>
      ) : (
        <>
          <Diz antes={"O " + cliente + " quer "} em="ler" depois=" os dados da loja" testID="conectar-titulo" />
          <Text style={s.sub}>Ele vê o mesmo que você vê na Aura, nada além disso.</Text>
        </>
      )}

      <View style={s.me} testID="conectar-quem">
        <View style={s.ava} {...hook("cxAva")}><Text style={s.avaText}>{iniciais(user?.name)}</Text></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.meNome} numberOfLines={1}>{user?.name || ""}</Text>
          <Text style={s.mePapel} numberOfLines={1}>{papel}</Text>
        </View>
        <Pressable onPress={onTrocarConta} accessibilityRole="button" style={s.lnkBox} testID="conectar-trocar-conta">
          <Text style={s.lnk} {...hook("cxLnk")}>Trocar de conta</Text>
        </Pressable>
      </View>

      <View style={s.ro}>
        <IconeIa nome="eye" size={18} cor={Stage.okText} />
        <Text style={s.roText}><Text style={s.roB}>Só leitura:</Text> o {cliente} não altera nada na Aura.</Text>
      </View>

      <Text style={s.cap} nativeID="conectar-cap">O que ele poderá ler</Text>
      <View style={s.perm} role="list" aria-labelledby="conectar-cap" testID="conectar-itens">
        {[...liberados, ...fora].map((it, i) => {
          const d = defDoItem(it.chave);
          const off = !it.liberado;
          return (
            <View key={it.chave + i} style={[s.permLi, i > 0 && s.permLiBorda]} role="listitem" testID={"conectar-item-" + it.chave} {...({ "data-liberado": off ? "nao" : "sim" } as any)}>
              <View style={[s.pi, off && s.piOff]}>
                <IconeIa nome={off ? "lock" : d.icone} size={15} cor={off ? "rgba(184,172,223,0.5)" : Stage.violet4} />
              </View>
              <View style={s.pt}>
                <Text style={[s.pn, off && s.pnOff]}>{d.nome}</Text>
                {!off && d.descricao ? <Text style={[s.pd, narrow && { width: "100%" }]}>{d.descricao}</Text> : null}
              </View>
              {off ? (
                <View style={s.tagOff} testID={"conectar-fica-de-fora-" + it.chave}><Text style={s.tagOffText}>Fica de fora</Text></View>
              ) : null}
            </View>
          );
        })}
        {porque ? (
          <View style={[s.permLi, s.permLiBorda, s.why]} testID="conectar-porque">
            <View style={{ marginTop: 1 }}><IconeIa nome="warn" size={15} cor={Stage.peach} /></View>
            <Text style={s.whyText}>{porque}</Text>
          </View>
        ) : null}
      </View>
      {clientesLiberado ? (
        <View style={s.hint}>
          <View style={{ marginTop: 2 }}><IconeIa nome="lock" size={14} cor={Stage.violet4} /></View>
          <Text style={s.hintText}>{dono ? "CPF e telefone dos seus clientes chegam mascarados." : "CPF e telefone dos clientes chegam mascarados."}</Text>
        </View>
      ) : null}

      <View style={s.stores}>
        <Text style={[s.cap, { marginBottom: 6 }]} nativeID="conectar-lojas">De qual loja</Text>
        {pedido.loja_fixa ? (
          <View style={[s.store, s.storeFixa]} testID="conectar-loja-fixa">
            <View style={s.pi}><IconeIa nome="loja" size={15} cor={Stage.violet4} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.s1}>{pedido.loja_fixa.nome}</Text>
              <Text style={s.s2}>A loja em que você trabalha</Text>
            </View>
          </View>
        ) : (
          <View accessibilityRole="radiogroup" aria-labelledby="conectar-lojas" style={{ gap: 6 }}>
            {lojas.map((l) => (
              <OpcaoDeLoja key={l.id} id={l.id} nome={l.nome} marcada={escopo === l.id} onPress={() => onEscopo(l.id)} />
            ))}
            {pedido.pode_consolidado ? (
              <OpcaoDeLoja id="todas" nome="Todas as lojas" sub={textoDoTodas(lojas.length)} marcada={escopo === "todas"} onPress={() => onEscopo("todas")} />
            ) : null}
          </View>
        )}
      </View>

      {erro ? <LinhaDeErro texto={erro} /> : null}
      <View style={s.actions}>
        <Botao onPress={onPermitir} ocupado={enviando === "permitir"} testID="conectar-permitir">Permitir</Botao>
        <Botao onPress={onCancelar} fantasma ocupado={enviando === "cancelar"} testID="conectar-cancelar">Cancelar</Botao>
      </View>
      <Pe>Você pode desconectar quando quiser em <Text style={s.footB}>Configurações › Plano e conta › Conexões com IA</Text>.</Pe>
    </View>
  );
}

function OpcaoDeLoja({ id, nome, sub, marcada, onPress }: { id: string; nome: string; sub?: string; marcada: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: marcada, selected: marcada }}
      {...(isWeb ? ({ "aria-checked": marcada } as any) : {})}
      testID={"conectar-loja-" + id}
      style={[s.store, marcada && s.storeOn]}
      {...hook("cxStore")}
    >
      <View style={[s.rd, marcada && s.rdOn]} {...hook("cxRd", marcada ? "on" : "off")}>
        {marcada ? <View style={s.rdDot} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.s1}>{nome}</Text>
        {sub ? <Text style={s.s2}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

// ── A4, cancelado, A5, expirado: cartões de resultado ────────────────
function CenaResultado({ children, testID }: { children: React.ReactNode; testID: string }) {
  return <View testID={testID} style={{ alignItems: "stretch" }}>{children}</View>;
}

// ── A página ─────────────────────────────────────────────────────────
export default function TelaConectar() {
  const params = useLocalSearchParams<{ pedido?: string | string[] }>();
  const pedidoId = parametro(params.pedido);
  const { token, isHydrated, logout, company } = useAuthStore() as any;

  const [cena, setCena] = useState<Cena>("carregando");
  const [pedido, setPedido] = useState<PedidoDeConexao | null>(null);
  const [escopo, setEscopo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<"permitir" | "cancelar" | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [redirect, setRedirect] = useState<string | null>(null);
  const [lojaOk, setLojaOk] = useState<{ prefixo: string; nome: string } | null>(null);
  const [orbSignal, setOrbSignal] = useState<{ mood: OrbMood; n: number } | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  injetarCss();
  const orb = useCallback((mood: OrbMood) => setOrbSignal((p) => ({ mood, n: (p?.n || 0) + 1 })), []);

  useEffect(() => {
    if (isWeb && typeof document !== "undefined") { try { document.title = "Conexão com o ChatGPT · Aura"; } catch { /* ok */ } }
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, []);

  // Lê o pedido assim que há sessão (e de novo depois do login no A1).
  useEffect(() => {
    if (!isHydrated) return;
    if (!pedidoId) { setCena("expirado"); return; }
    if (!token) { setPedido(null); setCena("entrar"); return; }
    let vivo = true;
    setCena("carregando"); setErro(null);
    conexoesIaApi.pedido(pedidoId).then((p) => {
      if (!vivo) return;
      setPedido(p);
      if (!p || p.expirado) { setCena("expirado"); return; }
      if (p.bloqueio && p.bloqueio.tipo === "teste") { setCena("teste"); return; }
      if (p.bloqueio && p.bloqueio.tipo === "pausa") { setCena("pausa"); return; }
      setEscopo(p.loja_fixa ? p.loja_fixa.id : escopoInicial(p.lojas || [], company?.id));
      setCena("consentir");
    }).catch((err) => {
      if (!vivo) return;
      if (ehPedidoVencido(err)) { setCena("expirado"); return; }
      // Sessão que não renovou: o request já saiu da conta; entra de novo aqui mesmo.
      if (err instanceof ApiError && err.status === 401) { setCena("entrar"); return; }
      setErro(err instanceof ApiError ? err.message : "Confira a internet e tente de novo.");
      setCena("erro");
    });
    return () => { vivo = false; };
  }, [isHydrated, token, pedidoId, tentativa]); // eslint-disable-line react-hooks/exhaustive-deps

  function reabrirDepois(url: string) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => abrirFora(url), ESPERA_DO_REDIRECT_MS);
  }

  async function permitir() {
    if (!pedido || enviando) return;
    const escolhido = pedido.loja_fixa ? pedido.loja_fixa.id : escopo;
    if (!escolhido) { setErro("Escolha de qual loja o " + (pedido.cliente || CLIENTE_PADRAO) + " vai ler."); return; }
    setEnviando("permitir"); setErro(null);
    try {
      const r = await conexoesIaApi.aprovar(pedidoId, escolhido);
      const loja = escolhido === "todas"
        ? { prefixo: "de ", nome: "todas as suas lojas" }
        : { prefixo: "da ", nome: (pedido.loja_fixa && pedido.loja_fixa.nome) || ((pedido.lojas || []).find((l) => l.id === escolhido) || { nome: "" }).nome };
      setLojaOk(loja);
      setRedirect(r && r.redirect ? r.redirect : null);
      setCena("pronto");
      orb("happy");
      if (r && r.redirect) reabrirDepois(r.redirect);
    } catch (err) {
      orb("hmm");
      if (ehPedidoVencido(err)) { setCena("expirado"); return; }
      setErro(err instanceof ApiError ? err.message : "Não deu para conectar agora. Tente de novo.");
    } finally {
      setEnviando(null);
    }
  }

  async function negar(depois: "cancelado" | "voltar") {
    if (enviando) return;
    setEnviando("cancelar"); setErro(null);
    let url: string | null = null;
    try {
      const r = await conexoesIaApi.negar(pedidoId);
      url = r && r.redirect ? r.redirect : null;
    } catch { /* nada foi conectado do mesmo jeito */ }
    setEnviando(null);
    setRedirect(url);
    if (depois === "voltar") { if (url) abrirFora(url); return; }
    setCena("cancelado");
    if (url) reabrirDepois(url);
  }

  async function trocarDeConta() {
    try { await logout(); } catch { /* já saiu */ }
    setPedido(null); setErro(null); setCena("entrar");
  }

  const cliente = (pedido && pedido.cliente) || CLIENTE_PADRAO;
  const largo = cena === "consentir";
  let conteudo: React.ReactNode = null;

  if (cena === "carregando") {
    conteudo = (
      <CenaResultado testID="conectar-carregando">
        <Topo etiqueta={"Conectar o " + cliente} />
        <View style={[s.backRow, { marginTop: 18, marginBottom: 8 }]} role="status">
          <View style={s.spin} {...hook("cxSpin")} />
          <Text style={s.backText}>Abrindo o pedido de conexão…</Text>
        </View>
      </CenaResultado>
    );
  } else if (cena === "entrar") {
    conteudo = <CenaEntrar pedidoId={pedidoId} onOrb={orb} />;
  } else if (cena === "consentir" && pedido) {
    conteudo = (
      <CenaConsentir
        pedido={pedido} escopo={escopo} onEscopo={setEscopo}
        onPermitir={permitir} onCancelar={() => negar("cancelado")} onTrocarConta={trocarDeConta}
        enviando={enviando} erro={erro}
      />
    );
  } else if (cena === "pronto") {
    conteudo = (
      <CenaResultado testID="conectar-pronto">
        <Topo etiqueta="Conectado" />
        <Selo tipo="ok" icone="ok" />
        <Diz antes="Pronto! Pode voltar ao " em={cliente} />
        <Text style={s.sub} testID="conectar-pronto-sub">
          Ele já consegue ler os dados {lojaOk ? lojaOk.prefixo : "da "}<Text style={s.subB}>{lojaOk ? lojaOk.nome : "sua loja"}</Text>.
        </Text>
        {redirect ? (
          <View style={s.backRow} role="status">
            <View style={s.spin} {...hook("cxSpin")} />
            <Text style={s.backText}>Reabrindo o {cliente} para você…</Text>
          </View>
        ) : null}
        {redirect ? (
          <View style={s.actions}><Botao fantasma onPress={() => abrirFora(redirect)} testID="conectar-voltar-agora">{"Voltar ao " + cliente + " agora"}</Botao></View>
        ) : null}
        <Pe>Se ele não abrir sozinho, toque no botão acima. Depois pode fechar esta aba.</Pe>
      </CenaResultado>
    );
  } else if (cena === "cancelado") {
    conteudo = (
      <CenaResultado testID="conectar-cancelado">
        <Topo etiqueta="Nada conectado" />
        <Selo tipo="plain" icone="x" />
        <Diz antes="Tudo bem, " em="nada" depois=" foi conectado" />
        <Text style={s.sub}>O {cliente} continua sem acesso à sua loja. Se mudar de ideia, é só tocar em Conectar por lá de novo.</Text>
        {redirect ? <View style={s.actions}><Botao fantasma onPress={() => abrirFora(redirect)} testID="conectar-voltar">{"Voltar ao " + cliente}</Botao></View> : null}
      </CenaResultado>
    );
  } else if (cena === "teste") {
    conteudo = (
      <CenaResultado testID="conectar-bloqueio-teste">
        <Topo etiqueta={"Conectar o " + cliente} />
        <Selo tipo="plain" icone="star" />
        <Diz antes={"A conexão com o " + cliente + " faz parte dos "} em="planos pagos" />
        <Text style={s.sub}>Você está no teste grátis. Ela vem no Essencial e no Negócio, sem custo a mais. Depois de escolher o seu plano, volte ao {cliente} e toque em Conectar de novo.</Text>
        <View style={s.actions}>
          <Botao onPress={() => router.push("/(tabs)/planos" as any)} testID="conectar-ver-planos">Ver planos</Botao>
          <Botao fantasma onPress={() => negar("voltar")} ocupado={enviando === "cancelar"} testID="conectar-voltar">{"Voltar ao " + cliente}</Botao>
        </View>
        <Pe>Nada foi conectado.</Pe>
      </CenaResultado>
    );
  } else if (cena === "pausa") {
    conteudo = (
      <CenaResultado testID="conectar-bloqueio-pausa">
        <Topo etiqueta={"Conectar o " + cliente} />
        <Selo tipo="soft" icone="pause" />
        <Diz antes="Sua conta está em " em="pausa" depois=" por enquanto" />
        <Text style={s.sub}>Ficou uma mensalidade em aberto. Acontece. Seus dados continuam guardados, e assim que ela for paga dá para conectar o {cliente}.</Text>
        <View style={s.actions}>
          <Botao onPress={() => router.push(ROTA_CHECKOUT as any)} testID="conectar-pagar">Pagar a mensalidade</Botao>
          <Botao fantasma onPress={() => navegacao.abrirEmOutraAba(waAura())} testID="conectar-falar">Falar com a gente</Botao>
        </View>
        <Pe>Nada foi conectado. Depois de pagar, volte ao {cliente} e toque em Conectar de novo.</Pe>
      </CenaResultado>
    );
  } else if (cena === "expirado") {
    conteudo = (
      <CenaResultado testID="conectar-expirado">
        <Topo etiqueta={"Conectar o " + cliente} />
        <Selo tipo="plain" icone="chat" />
        <Diz antes="Esse pedido de conexão " em="expirou" />
        <Text style={s.sub}>Por segurança, ele vale só por alguns minutos. Volte ao {cliente} e toque em Conectar de novo, que a gente continua daqui.</Text>
        <Pe>Nada foi conectado.</Pe>
      </CenaResultado>
    );
  } else {
    conteudo = (
      <CenaResultado testID="conectar-falhou">
        <Topo etiqueta={"Conectar o " + cliente} />
        <Selo tipo="soft" icone="warn" />
        <Diz antes="Não deu para " em="abrir" depois=" o pedido agora" />
        <Text style={s.sub}>{erro || "Confira a internet e tente de novo."}</Text>
        <View style={s.actions}><Botao onPress={() => setTentativa((n) => n + 1)} testID="conectar-tentar-de-novo">Tentar de novo</Botao></View>
        <Pe>Nada foi conectado.</Pe>
      </CenaResultado>
    );
  }

  const centralizado = cena !== "entrar" && cena !== "consentir";
  return (
    <AuthStage cardTone="stage" orbSignal={orbSignal} largo={largo} testID="conectar-palco">
      <View key={cena} {...hook("cxCena")} style={centralizado ? s.centro : null}>{conteudo}</View>
    </AuthStage>
  );
}

const sans = Fonts.body;
const s = StyleSheet.create({
  centro: { alignItems: "stretch" },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10 },
  brand: { fontFamily: sans, fontWeight: "800", fontSize: 17, letterSpacing: -0.3, color: Stage.ink2 },
  brandDot: { color: Stage.violet3 },
  tag: { fontSize: 10, color: Stage.ink3, letterSpacing: 0.6 },
  say: { fontSize: 32, lineHeight: 34, letterSpacing: -0.4, color: Stage.ink, textAlign: "center", marginBottom: 8, fontWeight: "400", ...(isWeb ? ({ textWrap: "balance" } as any) : {}) },
  sayNarrow: { fontSize: 27, lineHeight: 29 },
  em: { fontStyle: "italic", color: Stage.violet4 },
  sub: { fontFamily: sans, fontSize: 13.5, lineHeight: 20, color: Stage.ink2, textAlign: "center", marginBottom: 16, ...(isWeb ? ({ textWrap: "pretty" } as any) : {}) },
  subB: { color: Stage.ink, fontWeight: "600" },

  ctx: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, marginBottom: 16, backgroundColor: "rgba(124,58,237,0.08)", borderWidth: 1, borderColor: "rgba(230,226,244,0.12)", ...(isWeb ? ({ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.10)" } as any) : {}) },
  ctxText: { flex: 1, fontFamily: sans, fontSize: 13, lineHeight: 18, color: Stage.ink2 },
  ctxB: { color: Stage.ink, fontWeight: "600" },

  errLine: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: Stage.peachD, borderWidth: 1, borderColor: Stage.peachLine, marginBottom: 12 },
  errText: { fontFamily: sans, fontSize: 12.5, lineHeight: 18, color: Stage.peachInk, flex: 1 },
  errLink: { color: Stage.peachInk, textDecorationLine: "underline", fontWeight: "600" },

  field: { marginBottom: 12, gap: 6 },
  label: { fontFamily: sans, fontSize: 11, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: Stage.ink3 },
  inp: { flexDirection: "row", alignItems: "center", gap: 8, height: 48, paddingLeft: 12, paddingRight: 6, borderRadius: 12, backgroundColor: "rgba(7,4,22,0.42)", borderWidth: 1, borderColor: "rgba(230,226,244,0.11)", ...(isWeb ? ({ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.05)" } as any) : {}) },
  inpErr: { borderColor: "rgba(240,191,154,0.75)" },
  input: { flex: 1, minWidth: 0, height: "100%", fontFamily: sans, fontSize: 15, color: Stage.ink, backgroundColor: "transparent", borderWidth: 0 },
  ghost: { minHeight: 36, minWidth: 36, paddingHorizontal: 8, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  ghostText: { fontFamily: sans, fontSize: 12, fontWeight: "600", color: Stage.violet3 },
  forgotRow: { flexDirection: "row", justifyContent: "flex-end", marginTop: -6, marginBottom: 10 },
  lnkBox: { minHeight: 36, paddingVertical: 6, justifyContent: "center" },
  lnk: { fontFamily: sans, fontSize: 12.5, fontWeight: "600", color: Stage.violet3 },

  actions: { gap: 10, marginTop: 4 },
  btn: { minHeight: 50, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: Stage.violet },
  btnText: { fontFamily: sans, color: "#fff", fontSize: 15, fontWeight: "700", lineHeight: 18 },
  btnGhost: { minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, backgroundColor: "rgba(230,226,244,0.05)", borderWidth: 1, borderColor: "rgba(230,226,244,0.10)", ...(isWeb ? ({ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.06)", cursor: "pointer" } as any) : {}) },
  btnGhostText: { fontFamily: sans, color: Stage.ink2, fontSize: 14, fontWeight: "600", lineHeight: 17 },
  foot: { fontFamily: sans, marginTop: 14, textAlign: "center", fontSize: 11.5, lineHeight: 17, color: Stage.ink3, ...(isWeb ? ({ textWrap: "pretty" } as any) : {}) },
  footB: { color: Stage.ink2, fontWeight: "600" },

  me: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, marginBottom: 14, backgroundColor: "rgba(7,4,22,0.35)", borderWidth: 1, borderColor: "rgba(230,226,244,0.10)" },
  ava: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#a78bfa", ...(isWeb ? ({ boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.45)" } as any) : {}) },
  avaText: { fontFamily: sans, fontWeight: "800", fontSize: 12, color: "#1b1040" },
  meNome: { fontFamily: sans, fontWeight: "600", fontSize: 13.5, color: Stage.ink },
  mePapel: { fontFamily: sans, fontSize: 12, color: Stage.ink3 },

  ro: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 14, marginBottom: 14, backgroundColor: "rgba(63,157,122,0.10)", borderWidth: 1, borderColor: Stage.okMetal },
  roText: { flex: 1, fontFamily: sans, fontSize: 13.5, lineHeight: 19, color: Stage.okText },
  roB: { fontWeight: "700", color: "#c9f0de" },

  cap: { fontFamily: sans, fontSize: 11, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: Stage.ink3, marginBottom: 6 },
  perm: { marginBottom: 12, paddingVertical: 2, paddingHorizontal: 12, borderRadius: 14, backgroundColor: "rgba(7,4,22,0.35)", borderWidth: 1, borderColor: "rgba(230,226,244,0.10)" },
  permLi: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, minWidth: 0 },
  permLiBorda: { borderTopWidth: 1, borderTopColor: "rgba(230,226,244,0.07)" },
  pi: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(167,139,250,0.14)" },
  piOff: { backgroundColor: "rgba(230,226,244,0.05)" },
  pt: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 } as any,
  pn: { fontFamily: sans, fontWeight: "600", fontSize: 13.5, lineHeight: 18, color: Stage.ink },
  pnOff: { color: "rgba(184,172,223,0.6)", fontWeight: "500", textDecorationLine: "line-through", ...(isWeb ? ({ textDecorationColor: "rgba(184,172,223,0.35)" } as any) : {}) },
  pd: { fontFamily: sans, fontSize: 12.5, lineHeight: 17, color: Stage.ink3 },
  tagOff: { height: 26, paddingHorizontal: 10, borderRadius: 999, justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  tagOffText: { fontFamily: sans, fontSize: 12.5, fontWeight: "600", color: Stage.ink3, ...(isWeb ? ({ whiteSpace: "nowrap" } as any) : {}) },
  why: { alignItems: "flex-start", paddingTop: 10, paddingBottom: 11 },
  whyText: { flex: 1, fontFamily: sans, fontSize: 12.5, lineHeight: 18, color: Stage.peachInk },
  hint: { flexDirection: "row", alignItems: "flex-start", gap: 7, marginBottom: 14 },
  hintText: { flex: 1, fontFamily: sans, fontSize: 12.5, lineHeight: 18, color: Stage.ink2 },

  stores: { marginBottom: 14, minWidth: 0 },
  store: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "rgba(7,4,22,0.40)", borderWidth: 1, borderColor: "rgba(230,226,244,0.11)", ...(isWeb ? ({ cursor: "pointer" } as any) : {}) },
  storeOn: { borderColor: "rgba(196,181,253,0.6)", backgroundColor: "rgba(124,58,237,0.18)" },
  storeFixa: { ...(isWeb ? ({ cursor: "default" } as any) : {}) },
  rd: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: "rgba(230,226,244,0.35)", alignItems: "center", justifyContent: "center" },
  rdOn: { borderColor: Stage.violet4, backgroundColor: Stage.violet },
  rdDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#fff" },
  s1: { fontFamily: sans, fontWeight: "600", fontSize: 14, lineHeight: 19, color: Stage.ink },
  s2: { fontFamily: sans, fontSize: 12, lineHeight: 16, color: Stage.ink3 },

  seal: { width: 64, height: 64, borderRadius: 32, alignSelf: "center", marginTop: 2, marginBottom: 14, alignItems: "center", justifyContent: "center" },
  sealOk: { backgroundColor: Stage.okMetal, ...(isWeb ? ({ boxShadow: "0 10px 26px rgba(63,157,122,0.35), inset 0 1px 0 rgba(255,255,255,0.4)" } as any) : {}) },
  sealSoft: { backgroundColor: "rgba(240,191,154,0.12)", ...(isWeb ? ({ boxShadow: "inset 0 0 0 1.5px rgba(240,191,154,0.5)" } as any) : { borderWidth: 1.5, borderColor: "rgba(240,191,154,0.5)" }) },
  sealPlain: { backgroundColor: "rgba(167,139,250,0.14)", ...(isWeb ? ({ boxShadow: "inset 0 0 0 1.5px rgba(196,181,253,0.4)" } as any) : { borderWidth: 1.5, borderColor: "rgba(196,181,253,0.4)" }) },
  backRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, marginBottom: 14 },
  backText: { fontFamily: sans, fontSize: 12.5, color: Stage.ink3 },
  spin: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: "rgba(167,139,250,0.3)", borderTopColor: Stage.violet4 },
});
