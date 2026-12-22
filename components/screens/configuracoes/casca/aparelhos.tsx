// ============================================================
// Configurações › Aparelhos (ap-35, 12/12/2026)
//
// O dono vê os computadores da loja que têm o app da Aura para PC e bloqueia
// o que sumiu. Desenho: mockup v2 aprovado ("Aparelhos e PIN", visual Vidro),
// com as respostas do Caio: sem limite de aparelhos no piloto e só o dono (ou
// um admin) bloqueia. A entrada por PIN é do app para PC (ap-33), não daqui.
//
// Cada computador: nome, plataforma, versão, quem cadastrou, último contato
// ("agora", "há 2 h", "há 3 dias") e a licença offline (válida até dd/mm,
// aviso nos 4 últimos dias, vencida). "Este computador" quando a tela abre no
// app para PC cadastrado. Bloqueados no fim, esmaecidos.
//
// ap-15 (16/12/2026): para o dono/admin, uma linha de saúde em cada
// computador, no mesmo Vidro: resumo (em dia / atenção / travado), quando
// sincronizou, quantas operações esperam na fila (e desde quando) e as
// pendências e recusas dos últimos 7 dias (Aura-backend, migration 508).
//
// Bloquear pede confirmação DENTRO do cartão (o mesmo jeito das Conexões com
// IA, nada de alert/confirm) e explica o efeito: para de sincronizar na hora e
// de vender quando a licença vencer, em até 7 dias. O botão fica sempre à
// vista (nada de mostrar só no hover, que não existe no toque).
//
// ap-54a (19/12/2026): loja que emite NFC-e vê a série de NFC-e de cada
// computador (um chip ao lado do nome) e, abaixo da lista, "Como registrar no
// livro RUDFTO": abre no próprio bloco (sem modal) o guia que o backend monta
// com os dados da loja, com o modelo do termo para copiar.
//
// ap-54b (22/12/2026): em loja que emite NFC-e, cada computador ganha a linha
// "Emissão sem internet", no mesmo Vidro da saúde: se o dono permitiu, a
// validade do certificado A1 da loja e, no próprio computador, o que o cofre
// do sistema guardou (só o estado; o certificado, a senha e o CSC nunca
// chegam à tela). Dono/admin liga ou desliga ali mesmo ("Permitir" /
// "Desligar"), com o erro dentro do cartão.
//
// Multi-CNPJ: numa loja, a lista dela; no consolidado, uma seção por loja (o
// aparelho é de uma empresa só). Antes do Aura-backend#1224 a rota volta 404 e
// a tela mostra o vazio (useAparelhos), sem erro vermelho.
// ============================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import {
  deviceIdDesteComputador, diaEMes, mensagemDoBloqueio, ordenarAparelhos, plataformaDoAparelho,
  podeBloquear, situacaoDaLicenca, situacaoDaSaude, tempoDesde, textoDaFila, textoDasPendencias,
  mensagemDaContingencia, situacaoDaContingencia, situacaoDoCertificado, situacaoDoCofreLocal,
} from "@/utils/aparelhos";
import { lojaComSerieNfce, useAparelhosDasLojas, useBloquearAparelho, useCofreFiscalLocal, useGuiaRudfto, usePermitirContingencia, type AparelhosDaLoja, type LojaDosAparelhos } from "@/hooks/useAparelhos";
import type { Aparelho } from "@/services/aparelhosApi";
import { impressaoDaChaveLocal } from "@/lib/offline/cofreFiscal";
import { AVISO_CFG as AVISO, C, ESCURO, MONO, WEB, alvo, tx } from "./cfgVisual";
import { BlocoSolido, LinkSimples, Marcado } from "./pecas";
import { IconeCfg } from "./cfgUi";
import { useCascaSeHouver } from "./cascaContext";
import type { PrimitivaDeIcone } from "./grupos";

/** Página do app para PC (provisória até o instalador ter endereço fixo). */
export const LINK_DO_APP_PARA_PC = "https://getaura.com.br/app-para-pc";

const ICONE_PC: PrimitivaDeIcone[] = [
  { t: "rect", x: 2, y: 4, w: 20, h: 13, rx: 2 },
  { t: "path", d: "M8 21h8M12 17v4" },
];
const ICONE_CELULAR: PrimitivaDeIcone[] = [
  { t: "rect", x: 7, y: 2, w: 10, h: 20, rx: 2 },
  { t: "path", d: "M11 18h2" },
];

const COR_DA_LICENCA = { ok: C.ok, aviso: C.warn, vencida: C.erro, sem: C.ink3 } as const;
const COR_DA_SAUDE = { ok: C.ok, aviso: C.warn, alerta: C.erro, sem: C.ink3 } as const;
const COR_DO_COFRE = COR_DA_SAUDE;

type EstadoDoCartao = "normal" | "perguntando" | "bloqueando";

/** Compacto: celular, ou a coluna do conteúdo estreita demais para os 4 campos lado a lado. */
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

function Chip({ texto, contorno, testID }: { texto: string; contorno?: boolean; testID?: string }) {
  return (
    <View testID={testID} style={[{ height: 26, paddingHorizontal: 10, borderRadius: 999, justifyContent: "center" }, contorno ? { borderWidth: 1, borderColor: C.line2 } : { backgroundColor: C.chip }]}>
      <Text numberOfLines={1} style={tx(12.5, contorno ? C.ink3 : C.chipt, "600")}>{texto}</Text>
    </View>
  );
}

function Campo({ rotulo, valor, cor, ponto, testID }: { rotulo: string; valor: string; cor?: string; ponto?: boolean; testID?: string }) {
  return (
    <View style={{ minWidth: 0 }}>
      <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: C.ink3, marginBottom: 2, lineHeight: 15 }}>{rotulo}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 }}>
        {ponto ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: cor || C.ink3 }} /> : null}
        <Text testID={testID} style={tx(13.5, cor || C.ink, "500", { lineHeight: 18 })}>{valor}</Text>
      </View>
    </View>
  );
}

/** ap-54b: "Emissão sem internet" do computador (Vidro, como a linha de saúde). */
function LinhaDoCofre({ aparelho, loja, compacto, este }: { aparelho: Aparelho; loja: LojaDosAparelhos; compacto: boolean; este: boolean }) {
  const id = aparelho.device_id;
  const cofre = aparelho.cofre_fiscal!;
  const permitir = usePermitirContingencia();
  const [erro, setErro] = useState<string | null>(null);
  const local = useCofreFiscalLocal(este);
  const pode = podeBloquear(loja.papel);
  const situacao = situacaoDaContingencia(cofre);
  const cert = situacaoDoCertificado(aparelho.nfce_certificado);
  const noPc = este ? situacaoDoCofreLocal(local) : null;
  const mudando = permitir.isPending;

  async function mudar(valor: boolean) {
    setErro(null);
    try {
      // No próprio computador, a permissão vai amarrada à chave do cofre dele
      // (lida do processo principal): o servidor recusa se a cadastrada for outra.
      const chaveImpressao = valor && este ? await impressaoDaChaveLocal() : null;
      await permitir.mutateAsync({ companyId: loja.id, deviceId: id, permitir: valor, chaveImpressao });
    } catch (e) {
      setErro(mensagemDaContingencia(e));
    }
  }

  return (
    <View testID={"aparelho-cofre-" + id} style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line, gap: 8 }}>
      <View
        style={[
          { flexDirection: "row", flexWrap: "wrap", rowGap: 10, columnGap: 18 } as any,
          WEB ? ({ display: "grid", gridTemplateColumns: compacto ? "repeat(2,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))", gap: "10px 18px" } as any) : null,
        ]}
      >
        <Campo rotulo="Emissão sem internet" valor={situacao.texto} cor={COR_DO_COFRE[situacao.tipo]} ponto testID={"aparelho-cofre-situacao-" + id} />
        <Campo rotulo="Certificado A1" valor={cert.texto} cor={COR_DO_COFRE[cert.tipo]} ponto testID={"aparelho-cofre-certificado-" + id} />
        {noPc ? <Campo rotulo="Neste computador" valor={noPc.texto} cor={COR_DO_COFRE[noPc.tipo]} ponto testID={"aparelho-cofre-local-" + id} /> : null}
        {pode && !cofre.permitido && !este ? (
          // Segurança (revisão 22/12): permitir só no próprio computador, para o
          // servidor amarrar a permissão à chave do cofre dele. Desligar vale de
          // qualquer lugar.
          <View style={{ justifyContent: "center" }}>
            <Text testID={"aparelho-cofre-so-no-pc-" + id} style={tx(12.5, C.ink3, "500", { lineHeight: 18 })}>
              Para permitir, abra esta tela no próprio computador.
            </Text>
          </View>
        ) : pode ? (
          <View style={{ justifyContent: "center", alignItems: compacto ? "stretch" : "flex-start" }}>
            <Pilula
              compacto={compacto}
              aviso={cofre.permitido}
              onPress={() => { if (!mudando) void mudar(!cofre.permitido); }}
              testID={"aparelho-cofre-mudar-" + id}
              label={(cofre.permitido ? "Desligar a emissão sem internet no " : "Permitir a emissão sem internet no ") + (aparelho.nome || "computador")}
            >
              {mudando ? (cofre.permitido ? "Desligando…" : "Permitindo…") : cofre.permitido ? "Desligar" : "Permitir"}
            </Pilula>
          </View>
        ) : null}
      </View>
      {erro ? <Text role="alert" testID={"aparelho-cofre-erro-" + id} style={tx(12.5, AVISO.forte, "600", { lineHeight: 18 })}>{erro}</Text> : null}
    </View>
  );
}

function CartaoDoAparelho({ aparelho, loja, compacto, esteId }: {
  aparelho: Aparelho; loja: LojaDosAparelhos; compacto: boolean; esteId: string | null;
}) {
  const [estado, setEstado] = useState<EstadoDoCartao>("normal");
  const [erro, setErro] = useState<string | null>(null);
  const manterRef = useRef<any>(null);
  const bloquearRef = useRef<any>(null);
  const voltouDaPergunta = useRef(false);
  const bloquear = useBloquearAparelho();

  const id = aparelho.device_id;
  const nome = aparelho.nome || "Computador";
  const plat = plataformaDoAparelho(aparelho.plataforma);
  const este = !!esteId && esteId === id;
  const bloqueado = !!aparelho.bloqueado;
  const licenca = situacaoDaLicenca(aparelho.licenca_expira_em);
  const pode = !bloqueado && podeBloquear(loja.papel);
  // ap-15: saúde só vem para dono/admin; bloqueado não precisa.
  const saude = !bloqueado && aparelho.saude ? aparelho.saude : null;
  const saudeResumo = saude ? situacaoDaSaude(saude) : null;

  // Foco como nas Conexões com IA: abriu a pergunta, vai para "Manter"; fechou, volta ao "Bloquear".
  useEffect(() => {
    if (estado === "perguntando") { try { manterRef.current?.focus?.(); } catch { /* sem foco */ } }
    if (estado === "normal" && voltouDaPergunta.current) { voltouDaPergunta.current = false; try { bloquearRef.current?.focus?.(); } catch { /* sem foco */ } }
  }, [estado]);

  async function confirmar() {
    setEstado("bloqueando"); setErro(null);
    try {
      await bloquear.mutateAsync({ companyId: loja.id, deviceId: id });
      setEstado("normal");
    } catch (e) {
      setEstado("perguntando");
      setErro(mensagemDoBloqueio(e));
    }
  }

  const perguntando = estado === "perguntando" || estado === "bloqueando";
  const base: any = {
    borderRadius: 18, borderWidth: 1, borderColor: perguntando ? AVISO.borda : C.db, minWidth: 0,
    backgroundColor: ESCURO ? "rgba(255,255,255,.05)" : "rgba(255,255,255,.55)",
    ...(WEB ? { backgroundImage: `linear-gradient(160deg,${C.d1},${C.d2})` } : null),
    ...(bloqueado ? { opacity: 0.55 } : null),
  };

  const botao = pode ? (
    <Pilula
      pilulaRef={bloquearRef}
      compacto={compacto}
      onPress={() => setEstado("perguntando")}
      testID={"aparelho-bloquear-" + id}
      label={"Bloquear o " + nome}
    >Bloquear</Pilula>
  ) : null;

  const icone = (tam: number) => (
    <View style={{ width: tam, height: tam, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.chip }}>
      <IconeCfg prim={plat.tipo === "celular" ? ICONE_CELULAR : ICONE_PC} size={tam === 44 ? 22 : 20} cor={C.acc} />
    </View>
  );

  return (
    <View style={base} testID={"aparelho-" + id} {...({ "data-estado": bloqueado ? "bloqueado" : perguntando ? "perguntando" : "normal" } as any)}>
      <View style={{ flexDirection: compacto ? "column" : "row", gap: compacto ? 0 : 14, paddingVertical: compacto ? 12 : 14, paddingHorizontal: compacto ? 12 : 16, minWidth: 0 }}>
        {!compacto ? icone(44) : null}
        <View style={{ flex: compacto ? undefined : 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minWidth: 0 }}>
            {compacto ? icone(40) : null}
            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", minHeight: 36, minWidth: 0 }}>
              <Text style={tx(16, C.ink, "700", { letterSpacing: -0.2 })}>{nome}</Text>
              <Text style={tx(13, C.ink3, "400")}>{plat.nome}</Text>
              {este ? <Chip texto="Este computador" testID={"aparelho-este-" + id} /> : null}
              {aparelho.nfce_serie != null ? <Chip texto={"NFC-e série " + aparelho.nfce_serie} contorno testID={"aparelho-serie-" + id} /> : null}
              {bloqueado ? <Chip texto="Bloqueado" contorno testID={"aparelho-bloqueado-" + id} /> : null}
            </View>
            {!compacto && botao ? <View style={perguntando ? ({ opacity: 0, pointerEvents: "none" } as any) : null} aria-hidden={perguntando}>{botao}</View> : null}
          </View>
          {compacto && botao && !perguntando ? <View style={{ marginTop: 10, flexDirection: "row" }}>{React.cloneElement(botao, { cheia: true })}</View> : null}
          <View
            style={[
              { marginTop: compacto ? 8 : 2, flexDirection: "row", flexWrap: "wrap", rowGap: 10, columnGap: 18 } as any,
              WEB ? ({ display: "grid", gridTemplateColumns: compacto ? "repeat(2,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))", gap: "10px 18px" } as any) : null,
            ]}
          >
            <Campo rotulo="Último contato" valor={tempoDesde(aparelho.visto_em)} testID={"aparelho-contato-" + id} />
            {bloqueado
              ? <Campo rotulo="Situação" valor={"Bloqueado em " + diaEMes(aparelho.bloqueado_em)} testID={"aparelho-licenca-" + id} />
              : <Campo rotulo="Licença" valor={licenca.texto} cor={COR_DA_LICENCA[licenca.tipo]} ponto testID={"aparelho-licenca-" + id} />}
            <Campo rotulo="Versão" valor={aparelho.app_version || "—"} />
            <Campo rotulo="Cadastrado por" valor={aparelho.cadastrado_por || "—"} />
          </View>
          {saude ? (
            <View
              testID={"aparelho-saude-" + id}
              style={[
                { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line, flexDirection: "row", flexWrap: "wrap", rowGap: 10, columnGap: 18 } as any,
                WEB ? ({ display: "grid", gridTemplateColumns: compacto ? "repeat(2,minmax(0,1fr))" : "repeat(4,minmax(0,1fr))", gap: "10px 18px" } as any) : null,
              ]}
            >
              <Campo rotulo="Saúde" valor={saudeResumo!.texto} cor={COR_DA_SAUDE[saudeResumo!.tipo]} ponto testID={"aparelho-saude-resumo-" + id} />
              <Campo rotulo="Sincronizou" valor={tempoDesde(saude.ultima_sincronizacao_em)} testID={"aparelho-sincronizou-" + id} />
              <Campo rotulo="Na fila" valor={textoDaFila(saude)} testID={"aparelho-fila-" + id} />
              <Campo rotulo="Últimos 7 dias" valor={textoDasPendencias(saude)} testID={"aparelho-pendencias-" + id} />
            </View>
          ) : null}
          {!bloqueado && aparelho.nfce_serie != null && aparelho.cofre_fiscal ? (
            <LinhaDoCofre aparelho={aparelho} loja={loja} compacto={compacto} este={este} />
          ) : null}
        </View>
      </View>

      {perguntando ? (
        <View
          role="group"
          aria-label="Confirmar"
          testID={"aparelho-pergunta-" + id}
          style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap", paddingTop: 12, paddingBottom: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: AVISO.topo, backgroundColor: AVISO.fundo, borderBottomLeftRadius: 17, borderBottomRightRadius: 17 }}
        >
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 6 }}>
            <Text style={tx(13.5, AVISO.tinta, "400", { lineHeight: 20 })}>
              <Text style={{ color: AVISO.forte, fontWeight: "600" }}>{"Bloquear o " + nome + "?"}</Text>
              {" Ele para de sincronizar na hora e para de vender quando a licença vencer, em até 7 dias."}
              {este ? " É o computador que você está usando agora." : ""}
              {" Para usar de novo, é preciso cadastrar o computador outra vez."}
            </Text>
            {erro ? <Text role="alert" testID={"aparelho-erro-" + id} style={tx(12.5, AVISO.forte, "600")}>{erro}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", ...(compacto ? { width: "100%" } : null) }}>
            <Pilula pilulaRef={manterRef} compacto={compacto} cheia={compacto} onPress={() => { voltouDaPergunta.current = true; setErro(null); setEstado("normal"); }} testID={"aparelho-manter-" + id}>Manter</Pilula>
            <Pilula aviso compacto={compacto} cheia={compacto} onPress={() => { if (estado !== "bloqueando") void confirmar(); }} testID={"aparelho-sim-" + id}>
              {estado === "bloqueando" ? "Bloqueando…" : "Sim, bloquear"}
            </Pilula>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function TituloDaLoja({ nome, qtd, compacto }: { nome: string; qtd: number | null; compacto: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, flexWrap: "wrap", paddingTop: 14, paddingBottom: 8, paddingHorizontal: compacto ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line }}>
      <Text accessibilityRole="header" {...({ "aria-level": 3 } as any)} style={{ fontFamily: MONO, fontWeight: "500", fontSize: 11, letterSpacing: 1.54, textTransform: "uppercase", color: C.ink3, lineHeight: 16 }}>{nome}</Text>
      {qtd != null ? <Text style={tx(13, C.ink3, "400", { lineHeight: 18 })}>{qtd === 0 ? "nenhum computador" : qtd === 1 ? "1 computador" : qtd + " computadores"}</Text> : null}
    </View>
  );
}

function Vazio({ compacto }: { compacto: boolean }) {
  return (
    <View testID="aparelhos-vazio" style={{ flexDirection: compacto ? "column" : "row", gap: compacto ? 12 : 16, alignItems: "flex-start", paddingTop: 18, paddingBottom: 22, paddingHorizontal: compacto ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.chip }}>
        <IconeCfg prim={ICONE_PC} size={22} cor={C.acc} />
      </View>
      <View style={{ flex: compacto ? undefined : 1, minWidth: 0, gap: 8, maxWidth: 620 }}>
        <Text style={tx(15, C.ink, "700")}>Ainda não há computadores com o app instalado.</Text>
        <Text style={tx(14.5, C.ink2, "400", { lineHeight: 22 })}>
          {"Instale o "}<Text style={{ color: C.ink, fontWeight: "600" }}>app da Aura para PC</Text>{" no computador do caixa e entre com a sua conta. Ele vende mesmo sem internet e aparece aqui, com a licença e o último contato."}
        </Text>
        <LinkSimples href={LINK_DO_APP_PARA_PC} externo testID="aparelhos-baixar">Baixar o app para PC</LinkSimples>
      </View>
    </View>
  );
}

function Falhou({ onTentar, pad, testID }: { onTentar: () => void; pad: number; testID: string }) {
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 14, flexWrap: "wrap", paddingVertical: 16, paddingHorizontal: pad, borderTopWidth: 1, borderTopColor: C.line }}>
      <Text style={tx(13.5, C.ink2, "400", { flex: 1, minWidth: 180, lineHeight: 19 })}>Não deu para carregar os computadores agora.</Text>
      <LinkSimples onPress={onTentar} testID={testID + "-tentar"}>Tentar de novo</LinkSimples>
    </View>
  );
}

/** ap-54a: guia do termo no RUDFTO, aberto dentro do bloco (o mesmo Vidro dos cartões). */
function GuiaRudfto({ loja, compacto }: { loja: LojaDosAparelhos; compacto: boolean }) {
  const [aberto, setAberto] = useState(false);
  const g = useGuiaRudfto(loja.id, aberto);
  const guia = g.data;
  const caixa: any = {
    marginTop: 4, borderRadius: 18, borderWidth: 1, borderColor: C.db, padding: compacto ? 12 : 16, gap: 10,
    backgroundColor: ESCURO ? "rgba(255,255,255,.05)" : "rgba(255,255,255,.55)",
    ...(WEB ? { backgroundImage: `linear-gradient(160deg,${C.d1},${C.d2})` } : null),
  };
  return (
    <View testID={"aparelhos-rudfto-" + loja.id}>
      <LinkSimples onPress={() => setAberto((v) => !v)} testID={"aparelhos-rudfto-abrir-" + loja.id} label="Como registrar no livro RUDFTO">
        {aberto ? "Fechar o guia do livro RUDFTO" : "Como registrar no livro RUDFTO"}
      </LinkSimples>
      {aberto ? (
        <View style={caixa} testID={"aparelhos-rudfto-guia-" + loja.id}>
          {g.isError ? (
            <Text style={tx(13.5, C.ink2, "400", { lineHeight: 20 })}>Não deu para carregar o guia agora. Tente de novo em instantes.</Text>
          ) : !guia ? (
            <Text style={tx(13.5, C.ink3, "400")}>Carregando o guia…</Text>
          ) : (
            <>
              <Text accessibilityRole="header" style={tx(15, C.ink, "700")}>{guia.titulo}</Text>
              {(guia.introducao || []).map((p, i) => <Text key={"i" + i} style={tx(14, C.ink2, "400", { lineHeight: 21 })}>{p}</Text>)}
              {(guia.passos || []).map((p, i) => (
                <View key={"p" + i} style={{ flexDirection: "row", gap: 8 }}>
                  <Text style={tx(14, C.acc, "700", { lineHeight: 21 })}>{i + 1 + "."}</Text>
                  <Text style={tx(14, C.ink2, "400", { lineHeight: 21, flex: 1 })}>{p}</Text>
                </View>
              ))}
              <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: C.ink3, marginTop: 4 }}>Modelo do termo</Text>
              <Text
                selectable
                testID={"aparelhos-rudfto-termo-" + loja.id}
                style={[tx(13, C.ink, "400", { lineHeight: 20 }), { fontFamily: MONO, borderRadius: 12, borderWidth: 1, borderColor: C.line2, padding: 12, backgroundColor: C.d2 } as any, WEB ? ({ whiteSpace: "pre-wrap" } as any) : null]}
              >{guia.termo}</Text>
              {(guia.avisos || []).map((a, i) => (
                <Text key={"a" + i} testID={"aparelhos-rudfto-aviso-" + i} style={tx(13, guia.confirmado_para_uf ? C.ink3 : AVISO.forte, guia.confirmado_para_uf ? "400" : "600", { lineHeight: 19 })}>{a}</Text>
              ))}
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

function ListaDaLoja({ d, compacto, esteId }: { d: AparelhosDaLoja; compacto: boolean; esteId: string | null }) {
  const lista = ordenarAparelhos(d.aparelhos);
  return (
    <View style={{ gap: 10, paddingHorizontal: compacto ? 10 : 16, paddingBottom: compacto ? 12 : 16 }} testID={"aparelhos-lista-" + d.loja.id}>
      {lista.map((a) => <CartaoDoAparelho key={a.device_id} aparelho={a} loja={d.loja} compacto={compacto} esteId={esteId} />)}
      {lojaComSerieNfce(d.aparelhos) ? <GuiaRudfto loja={d.loja} compacto={compacto} /> : null}
    </View>
  );
}

/** As lojas da tela: a atual, ou todas no consolidado (a lista que o app já tem). */
export function lojasDaTela(consolidado: boolean, company: any, disponiveis: any[]): LojaDosAparelhos[] {
  if (consolidado) {
    return (disponiveis || [])
      .filter((c: any) => c && c.id)
      .map((c: any) => ({ id: String(c.id), nome: nomeDaLojaDe(c) || "Loja", papel: c.role || null }));
  }
  if (!company || !company.id) return [];
  return [{ id: String(company.id), nome: nomeDaLojaDe(company) || "Sua loja", papel: company.member_role || null }];
}

export function BlocoAparelhos() {
  const compacto = useCompacto();
  const token = useAuthStore((s: any) => s.token);
  const company = useAuthStore((s: any) => s.company);
  const disponiveis = useAuthStore((s: any) => s.availableCompanies);
  const consolidado = !!useAuthStore((s: any) => s.consolidatedView);
  const lojas = useMemo(() => lojasDaTela(consolidado, company, disponiveis), [consolidado, company, disponiveis]);
  const dados = useAparelhosDasLojas(lojas, !!token);
  const esteId = useMemo(() => deviceIdDesteComputador(), []);
  const pad = compacto ? 16 : 24;

  const carregando = dados.length === 0 ? !!token && lojas.length > 0 : dados.every((d) => d.estado === "carregando");
  const total = dados.reduce((n, d) => n + d.aparelhos.length, 0);
  const algumErro = dados.some((d) => d.estado === "erro");
  const algumBloqueavel = dados.some((d) => podeBloquear(d.loja.papel));

  let miolo: React.ReactNode;
  if (!consolidado) {
    const d = dados[0];
    if (!d || (d.estado === "ok" && d.aparelhos.length === 0)) miolo = <Vazio compacto={compacto} />;
    else if (d.estado === "erro") miolo = <Falhou onTentar={d.tentarDeNovo} pad={pad} testID="aparelhos-falhou" />;
    else miolo = <View style={{ paddingTop: 4, borderTopWidth: 1, borderTopColor: C.line }}><View style={{ height: 8 }} /><ListaDaLoja d={d} compacto={compacto} esteId={esteId} /></View>;
  } else if (!algumErro && total === 0 && dados.every((d) => d.estado === "ok")) {
    miolo = <Vazio compacto={compacto} />;
  } else {
    // Consolidado: uma seção por loja, cada uma com a própria lista (e o próprio erro).
    miolo = (
      <>
        {dados.map((d) => (
          <View key={d.loja.id} testID={"aparelhos-loja-" + d.loja.id}>
            <TituloDaLoja nome={d.loja.nome} qtd={d.estado === "ok" ? d.aparelhos.length : null} compacto={compacto} />
            {d.estado === "erro"
              ? <Falhou onTentar={d.tentarDeNovo} pad={pad} testID={"aparelhos-falhou-" + d.loja.id} />
              : d.aparelhos.length > 0 ? <ListaDaLoja d={d} compacto={compacto} esteId={esteId} /> : null}
          </View>
        ))}
      </>
    );
  }

  return (
    <BlocoSolido
      id="computadores"
      titulo="Computadores com o app"
      sub="Cada computador que vende pela Aura, mesmo sem internet. Bloqueie o que sumiu ou saiu da loja."
      carregando={carregando}
    >
      <Marcado ajuste="aparelhos">
        {miolo}
        {total > 0 && !algumBloqueavel ? (
          <Text testID="aparelhos-so-dono" style={tx(13, C.ink3, "400", { lineHeight: 20, paddingTop: 12, paddingBottom: 16, paddingHorizontal: pad, borderTopWidth: 1, borderTopColor: C.line })}>
            Só o dono da loja (ou um admin) bloqueia um computador.
          </Text>
        ) : null}
      </Marcado>
    </BlocoSolido>
  );
}
