// ============================================================
// Configurações › Plano e conta › Conexões com IA (07/12/2026)
//
// O bloco B do mockup aprovado (docs/mockups/chatgpt-conexao-aura.html), entre
// "Minhas lojas" e "Seu acesso":
//   B1  vazio: o que é e como conectar (pelo ChatGPT, procurando "Aura").
//   B2  a conexão da pessoa e, para o dono, as "Da equipe" (o backend manda
//       `da_equipe`). Desconectar pede confirmação DENTRO do cartão, nada de
//       alert/confirm; depois do sim, o cartão vira a frase de feito.
//
// É da pessoa, não de uma loja ("Vale para você"): abre igual no consolidado.
// GET /api/v1/conexoes-ia e DELETE /api/v1/conexoes-ia/:id (services/conexoesIaApi).
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { conexoesIaApi, type ConexaoIa } from "@/services/conexoesIaApi";
import { ApiError } from "@/services/api";
import { IconeIa } from "@/components/conexoesIa/icones";
import { ehTodasAsLojas, etiquetaDoItemDeFora, papelAbaixoDoNome, primeiroNome, textoDaData, textoDoUltimoUso } from "@/utils/conexoesIa";
import { C, ESCURO, MONO, WEB, alvo, tx } from "./cfgVisual";
import { BlocoSolido, LinkSimples, Marcado } from "./pecas";
import { EtiquetaDeAlcance } from "./cfgUi";
import { useCascaSeHouver } from "./cascaContext";
import { useAuthStore } from "@/stores/auth";

// Pêssego e verde do mockup (escuro) e equivalentes legíveis no claro.
const AVISO = ESCURO
  ? { tinta: "#f6d9c2", forte: "#fff", linha: "rgba(240,191,154,.45)", borda: "rgba(240,191,154,.4)", fundo: "rgba(240,191,154,.10)", topo: "rgba(240,191,154,.28)" }
  : { tinta: "#9a3412", forte: "#7c2d12", linha: "rgba(194,65,12,.4)", borda: "rgba(194,65,12,.35)", fundo: "rgba(251,146,60,.10)", topo: "rgba(194,65,12,.22)" };
const OK = ESCURO ? { tinta: "#8fd3b4", fundo: "rgba(63,157,122,.14)" } : { tinta: "#047857", fundo: "rgba(5,150,105,.10)" };

type EstadoDoCartao = "normal" | "perguntando" | "desconectando" | "desconectado";

/** Compacto: celular, ou a coluna do conteúdo estreita demais para as 4 colunas. */
function useCompacto(): boolean {
  const c = useCascaSeHouver();
  if (!c) return false;
  if (c.modo === "celular") return true;
  const util = c.largura - 64 - 280 - (c.modo === "largo" ? 224 : 0);
  return util < 560;
}

function Pilula({ children, onPress, aviso, compacto, cheia, testID, pilulaRef, label }: {
  children: string; onPress: () => void; aviso?: boolean; compacto?: boolean; cheia?: boolean; testID?: string; pilulaRef?: React.Ref<any>; label?: string;
}) {
  return (
    <Pressable
      ref={pilulaRef}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ hovered }: any) => ({
        minHeight: compacto ? 44 : alvo(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1,
        borderColor: aviso ? AVISO.linha : C.line2,
        backgroundColor: hovered ? (aviso ? AVISO.fundo : C.sel) : C.d2,
        alignItems: "center", justifyContent: "center", flexDirection: "row",
        ...(cheia ? { flexGrow: 1, flexBasis: 0 } : null),
      })}
    >
      <Text style={tx(13, aviso ? AVISO.tinta : C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function Etiqueta({ texto, tipo }: { texto: string; tipo: "ok" | "fora" }) {
  const ok = tipo === "ok";
  return (
    <View style={[{ height: 26, paddingHorizontal: 10, borderRadius: 999, flexDirection: "row", alignItems: "center", gap: 6 }, ok ? { backgroundColor: OK.fundo } : { borderWidth: 1, borderColor: C.line2 }]}>
      {ok ? <IconeIa nome="eye" size={12} cor={OK.tinta} /> : null}
      <Text numberOfLines={1} style={tx(12.5, ok ? OK.tinta : C.ink3, "600")}>{texto}</Text>
    </View>
  );
}

function Campo({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <View style={{ minWidth: 0 }}>
      <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: C.ink3, marginBottom: 2, lineHeight: 15 }}>{rotulo}</Text>
      <Text style={tx(13.5, C.ink, "500", { lineHeight: 18 })}>{valor}</Text>
      {detalhe ? <Text style={tx(12, C.ink3, "400", { lineHeight: 16 })}>{detalhe}</Text> : null}
    </View>
  );
}

function CartaoDaConexao({ conexao, compacto, onDesconectada }: { conexao: ConexaoIa; compacto: boolean; onDesconectada?: (id: string) => void }) {
  const [estado, setEstado] = useState<EstadoDoCartao>("normal");
  const [erro, setErro] = useState<string | null>(null);
  const manterRef = useRef<any>(null);
  const desconectarRef = useRef<any>(null);
  const voltouDaPergunta = useRef(false);
  const cliente = conexao.cliente || "ChatGPT";
  const daEquipe = !conexao.eu;
  const nome = primeiroNome(conexao.quem.nome);
  const dados = conexao.escopo.id == null || ehTodasAsLojas(conexao.escopo.nome) ? "das lojas" : "da loja";
  const fora = conexao.itens_fora || [];

  // Foco como no mockup: abriu a pergunta, vai para "Manter conectado"; fechou, volta ao "Desconectar".
  useEffect(() => {
    if (estado === "perguntando") { try { manterRef.current?.focus?.(); } catch { /* sem foco */ } }
    if (estado === "normal" && voltouDaPergunta.current) { voltouDaPergunta.current = false; try { desconectarRef.current?.focus?.(); } catch { /* sem foco */ } }
  }, [estado]);

  async function confirmar() {
    setEstado("desconectando"); setErro(null);
    try {
      await conexoesIaApi.desconectar(conexao.id);
      setEstado("desconectado");
      onDesconectada?.(conexao.id);
    } catch (err) {
      setEstado("perguntando");
      setErro(err instanceof ApiError && err.message ? err.message : "Não deu para desconectar agora. Tente de novo.");
    }
  }

  const perguntando = estado === "perguntando" || estado === "desconectando";
  const borda = perguntando ? AVISO.borda : C.db;
  const base: any = {
    borderRadius: 18, borderWidth: 1, borderColor: borda, minWidth: 0,
    backgroundColor: ESCURO ? "rgba(255,255,255,.05)" : "rgba(255,255,255,.55)",
    ...(WEB ? { backgroundImage: `linear-gradient(160deg,${C.d1},${C.d2})` } : null),
  };

  if (estado === "desconectado") {
    return (
      <View style={base} testID={"conexao-" + conexao.id} {...({ "data-estado": "desconectado" } as any)}>
        <View role="status" style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 16 }} testID={"conexao-feita-" + conexao.id}>
          <IconeIa nome="okc" size={18} cor={OK.tinta} />
          <Text style={tx(13.5, OK.tinta, "400", { flex: 1, lineHeight: 20 })}>
            {daEquipe
              ? cliente + " de " + nome + " desconectado."
              : cliente + " desconectado. Ele não lê mais os dados " + dados + "."}
          </Text>
        </View>
      </View>
    );
  }

  const botao = (
    <Pilula
      pilulaRef={desconectarRef}
      compacto={compacto}
      onPress={() => setEstado("perguntando")}
      testID={"conexao-desconectar-" + conexao.id}
      label={daEquipe ? "Desconectar o " + cliente + " de " + nome : "Desconectar o " + cliente}
    >Desconectar</Pilula>
  );

  return (
    <View style={base} testID={"conexao-" + conexao.id} {...({ "data-estado": perguntando ? "perguntando" : "normal" } as any)}>
      <View style={{ flexDirection: compacto ? "column" : "row", gap: compacto ? 0 : 14, paddingVertical: compacto ? 12 : 14, paddingHorizontal: compacto ? 12 : 16, minWidth: 0 }}>
        {!compacto ? (
          <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.chip }}>
            <IconeIa nome="chat" size={22} cor={C.acc} />
          </View>
        ) : null}
        <View style={{ flex: compacto ? undefined : 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minWidth: 0 }}>
            {compacto ? (
              <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.chip }}>
                <IconeIa nome="chat" size={22} cor={C.acc} />
              </View>
            ) : null}
            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", minHeight: 36, minWidth: 0 }}>
              <Text style={tx(16, C.ink, "700", { letterSpacing: -0.2 })}>{cliente}</Text>
              <Etiqueta texto="Só leitura" tipo="ok" />
              {fora.map((k) => <Etiqueta key={k} texto={etiquetaDoItemDeFora(k)} tipo="fora" />)}
            </View>
            {!compacto ? <View style={perguntando ? ({ opacity: 0, pointerEvents: "none" } as any) : null} aria-hidden={perguntando}>{botao}</View> : null}
          </View>
          {/* No celular o botão vem logo abaixo do nome, como no mockup. */}
          {compacto && !perguntando ? <View style={{ marginTop: 10, flexDirection: "row" }}>{React.cloneElement(botao, { cheia: true })}</View> : null}
          <View
            style={[
              { marginTop: compacto ? 8 : 2, flexDirection: "row", flexWrap: "wrap", rowGap: 10, columnGap: 18 } as any,
              WEB ? ({ display: "grid", gridTemplateColumns: compacto ? "repeat(2,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))", gap: "10px 18px" } as any) : null,
            ]}
          >
            <Campo rotulo="Quem conectou" valor={conexao.quem.nome || "—"} detalhe={conexao.eu ? "você" : papelAbaixoDoNome(conexao.quem.papel) || undefined} />
            <Campo rotulo="Loja" valor={conexao.escopo.nome || "—"} />
            <Campo rotulo="Conectado em" valor={textoDaData(conexao.criada_em)} />
            <Campo rotulo="Último uso" valor={textoDoUltimoUso(conexao.ultimo_uso_em)} />
          </View>
        </View>
      </View>

      {perguntando ? (
        <View
          role="group"
          aria-label="Confirmar"
          testID={"conexao-pergunta-" + conexao.id}
          style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap", paddingTop: 12, paddingBottom: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: AVISO.topo, backgroundColor: AVISO.fundo, borderBottomLeftRadius: 17, borderBottomRightRadius: 17 }}
        >
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 6 }}>
            <Text style={tx(13.5, AVISO.tinta, "400", { lineHeight: 20 })}>
              <Text style={{ color: AVISO.forte, fontWeight: "600" }}>
                {daEquipe ? "Desconectar o " + cliente + " de " + nome + "?" : "Desconectar o " + cliente + "?"}
              </Text>
              {daEquipe
                ? " Ele para de ler os dados " + dados + " na hora. " + nome + " pode conectar de novo quando quiser."
                : " Ele para de ler os dados " + dados + " na hora. Para voltar, é só conectar de novo por lá."}
            </Text>
            {erro ? <Text role="alert" testID={"conexao-erro-" + conexao.id} style={tx(12.5, AVISO.forte, "600")}>{erro}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", ...(compacto ? { width: "100%" } : null) }}>
            <Pilula pilulaRef={manterRef} compacto={compacto} cheia={compacto} onPress={() => { voltouDaPergunta.current = true; setErro(null); setEstado("normal"); }} testID={"conexao-manter-" + conexao.id}>Manter conectado</Pilula>
            <Pilula aviso compacto={compacto} cheia={compacto} onPress={() => { if (estado !== "desconectando") void confirmar(); }} testID={"conexao-sim-" + conexao.id}>
              {estado === "desconectando" ? "Desconectando…" : "Sim, desconectar"}
            </Pilula>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function TituloDoGrupo({ meta, texto, compacto }: { meta: string; texto?: string; compacto: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, flexWrap: "wrap", paddingTop: 14, paddingBottom: 8, paddingHorizontal: compacto ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line }}>
      <Text style={{ fontFamily: MONO, fontWeight: "500", fontSize: 11, letterSpacing: 1.54, textTransform: "uppercase", color: C.ink3, lineHeight: 16 }}>{meta}</Text>
      {texto ? <Text style={tx(13, C.ink3, "400", { lineHeight: 18 })}>{texto}</Text> : null}
    </View>
  );
}

function Vazio({ compacto }: { compacto: boolean }) {
  return (
    <View testID="conexoes-vazio" style={{ flexDirection: compacto ? "column" : "row", gap: compacto ? 12 : 16, alignItems: "flex-start", paddingTop: 18, paddingBottom: 22, paddingHorizontal: compacto ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.chip }}>
        <IconeIa nome="chat" size={22} cor={C.acc} />
      </View>
      <View style={{ flex: compacto ? undefined : 1, minWidth: 0, gap: 8, maxWidth: 620 }}>
        <Text style={tx(14.5, C.ink2, "400", { lineHeight: 22 })}>
          {"Conecte o "}<Text style={{ color: C.ink, fontWeight: "600" }}>ChatGPT</Text>{" e pergunte sobre vendas, estoque, clientes e contas da loja, numa conversa. Ele responde com os seus números e não mexe em nada."}
        </Text>
        <Text style={tx(14.5, C.ink2, "400", { lineHeight: 22 })}>
          <Text style={{ color: C.ink, fontWeight: "600" }}>Para conectar:</Text>{" abra o ChatGPT, procure por \"Aura\" nos apps e toque em Conectar. A conexão aparece aqui."}
        </Text>
      </View>
    </View>
  );
}

export function BlocoConexoesIa() {
  const compacto = useCompacto();
  const [lista, setLista] = useState<ConexaoIa[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  // Espera o token (na abertura a sessão ainda pode estar sendo lida) e
  // relê quando troca a loja ou a conta.
  const token = useAuthStore((s) => s.token);
  const lojaId = useAuthStore((s) => s.company?.id ?? null);

  useEffect(() => {
    if (!token) return;
    let vivo = true;
    setFalhou(false);
    conexoesIaApi.listar()
      .then((l) => { if (vivo) setLista(l); })
      .catch(() => { if (vivo) { setLista(null); setFalhou(true); } });
    return () => { vivo = false; };
  }, [tentativa, token, lojaId]);

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), []);
  const minhas = (lista || []).filter((c) => c.eu);
  const daEquipe = (lista || []).filter((c) => !c.eu);
  const pad = compacto ? 16 : 24;

  let miolo: React.ReactNode;
  if (falhou) {
    miolo = (
      <View testID="conexoes-falhou" style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap", paddingVertical: 16, paddingHorizontal: pad, borderTopWidth: 1, borderTopColor: C.line }}>
        <Text style={tx(13.5, C.ink2, "400", { flex: 1, minWidth: 180, lineHeight: 19 })}>Não deu para carregar as conexões agora.</Text>
        <LinkSimples onPress={tentarDeNovo} testID="conexoes-tentar-de-novo">Tentar de novo</LinkSimples>
      </View>
    );
  } else {
    miolo = (
      <>
        {minhas.length === 0 ? <Vazio compacto={compacto} /> : (
          <>
            <TituloDoGrupo meta={minhas.length > 1 ? "Suas conexões" : "Sua conexão"} compacto={compacto} />
            <View style={{ gap: 10, paddingHorizontal: compacto ? 10 : 16, paddingBottom: compacto ? 12 : 16 }} testID="conexoes-minhas">
              {minhas.map((c) => <CartaoDaConexao key={c.id} conexao={c} compacto={compacto} />)}
            </View>
          </>
        )}
        {daEquipe.length > 0 ? (
          <>
            <TituloDoGrupo meta="Da equipe" texto="Como dona, você vê e pode desconectar as conexões de todo mundo." compacto={compacto} />
            <View style={{ gap: 10, paddingHorizontal: compacto ? 10 : 16, paddingBottom: compacto ? 12 : 16 }} testID="conexoes-da-equipe">
              {daEquipe.map((c) => <CartaoDaConexao key={c.id} conexao={c} compacto={compacto} />)}
            </View>
          </>
        ) : null}
        {minhas.length > 0 ? (
          <Text style={tx(13, C.ink3, "400", { lineHeight: 20, paddingTop: 12, paddingBottom: compacto ? 16 : 18, paddingHorizontal: pad, borderTopWidth: 1, borderTopColor: C.line })} testID="conexoes-como">
            <Text style={{ color: C.ink2, fontWeight: "600" }}>Para conectar outra conversa:</Text>{" no ChatGPT, procure por \"Aura\" nos apps e toque em Conectar."}
          </Text>
        ) : null}
      </>
    );
  }

  return (
    <BlocoSolido
      id="conexoes"
      titulo="Conexões com IA"
      sub="Converse com uma IA sobre a sua loja. Ela só lê, nunca altera nada na Aura."
      direita={<EtiquetaDeAlcance>Vale para você</EtiquetaDeAlcance>}
      carregando={lista === null && !falhou}
    >
      <Marcado ajuste="conexoes-com-ia">{miolo}</Marcado>
    </BlocoSolido>
  );
}
