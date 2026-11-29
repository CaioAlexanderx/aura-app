// ============================================================
// Hub Social — container: lista de conversas + thread.
// Desktop (IS_WIDE): duas colunas. Mobile: lista ↔ thread (voltar).
// Polling de 15s na lista (MVP; websocket fica pra v2).
//
// Estados especiais, nesta ordem:
//   - visão consolidada multi-CNPJ (company null) → escolher loja
//   - schema_pending → migration não aplicada no ambiente (estado vazio)
//   - Aurinha desligada → o inbox abre igual (a equipe lê e responde);
//     "Ativar a Aurinha" fica como ação secundária, só para dono/admin
//     (o PUT /hub/settings recusa membro), e abre o card de ativação.
// ============================================================
import React, { useEffect, useRef, useState } from "react";
import { View, ScrollView, Pressable, Switch, ActivityIndicator, TextInput } from "react-native";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { IS_WIDE } from "@/constants/helpers";
import { useAuthStore } from "@/stores/auth";
import { aurinhaVisivel } from "@/utils/aurinhaLiberada";
import { EmptyState } from "@/components/EmptyState";
import { hubApi, type HubConversation, type HubStatus, type HubDonos } from "@/services/hubApi";
import { CHANNEL_META, CATEGORY_META, shortTime, nomeDoContato, conversaAbertaAte, quemAtende } from "./types";
import { ThreadView } from "./ThreadView";
import { tourTarget } from "@/utils/tourTarget";
import { PainelCliente } from "./PainelCliente";
import { K, Tx, Ico, Avatar, Pilula, Ponto, superficie, web, SANS, FOCO, useFocoVisivel } from "./conversasUi";
import { tratarSetas, focarPorTestID } from "./teclado";
import { temAtendentes, linhaDoDono } from "./atendentes";
import { useTelaNovaDoHub } from "@/stores/waRespostas";
import { BtnPrimario } from "@/components/whatsapp/waVidro";

/** "minhas" e "sem_ninguem" só existem com mais de uma pessoa atendendo (E6). */
type StatusFilter = "todas" | HubStatus | "minhas" | "sem_ninguem";

/**
 * Linha de filtros (radiogroup): uma linha que rola de lado, em qualquer largura. Havendo mais à direita,
 * um esmaecido na borda avisa que rola. O teclado (setas) vale igual.
 */
function LinhaFiltros({ testID, aria, children, quebra }: { testID?: string; aria: any; children: React.ReactNode; quebra?: boolean }) {
  const [larg, setLarg] = useState(0);
  const [cont, setCont] = useState(0);
  const [x, setX] = useState(0);
  const maisADireita = cont > larg + x + 4;
  // Tela nova no desktop: os filtros quebram linha (nada cortado); no celular a linha rola de lado.
  if (quebra) {
    return <View testID={testID} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }} {...aria}>{children}</View>;
  }
  return (
    <View style={{ position: "relative" }}>
      <ScrollView testID={testID} horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={16} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingRight: 28 }}
        onLayout={(e) => setLarg(e.nativeEvent.layout.width)} onContentSizeChange={(w) => setCont(w)} onScroll={(e) => setX(e.nativeEvent.contentOffset.x)} {...aria}>
        {children}
      </ScrollView>
      {maisADireita && (
        <View testID={testID ? `${testID}-mais` : "hub-filtros-mais"} pointerEvents="none"
          style={[{ position: "absolute", right: 0, top: 0, bottom: 0, width: 36 }, web({ backgroundImage: `linear-gradient(to right, transparent, ${Colors.bg})` })]} />
      )}
    </View>
  );
}

/** "Aurinha responde por você": o estado para todos; o interruptor só para dono ou admin (o servidor recusa membro). */
function AurinhaResponde({ ligada, podeConfigurar, ocupado, onLigar, onDesligar }: {
  ligada: boolean; podeConfigurar: boolean; ocupado: boolean; onLigar: () => void; onDesligar: () => void;
}) {
  return (
    <View testID="hub-aurinha-estado" accessibilityLabel={`Aurinha responde por você: ${ligada ? "ligada" : "desligada"}`}
      style={[superficie.seca(999), { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingLeft: 16, paddingRight: 10 }]}>
      <Tx numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: "600", lineHeight: 18 }}>Aurinha responde</Tx>
      <Tx testID="hub-aurinha-situacao" style={{ fontSize: 12, fontWeight: "700", lineHeight: 16, color: ligada ? K.ok : K.ink3 }}>{ligada ? "Ligada" : "Desligada"}</Tx>
      {podeConfigurar && (
        <Pressable testID={ligada ? "hub-desativar-aurinha" : "hub-ativar-aurinha"} disabled={ocupado} onPress={ligada ? onDesligar : onLigar}
          accessibilityRole="switch" accessibilityLabel="Aurinha responde por você" accessibilityState={{ checked: ligada }}
          {...({ onKeyDown: (e: any) => { if (e?.key === " ") { e.preventDefault?.(); (ligada ? onDesligar : onLigar)(); } } } as any)}
          style={[{ width: 44, height: 26, borderRadius: 13, justifyContent: "center", paddingHorizontal: 3, backgroundColor: ligada ? "#7c3aed" : K.trilho, opacity: ocupado ? 0.6 : 1 }, web({ cursor: "pointer" })]}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#fff", alignSelf: ligada ? "flex-end" : "flex-start" }} />
        </Pressable>
      )}
    </View>
  );
}

function ConversationRow({ conv, selected, tabbable, onPress, onAbrirTeclado, aurinhaLigada, comAtendentes, donoOculto }: {
  conv: HubConversation; selected: boolean; tabbable: boolean; onPress: () => void; onAbrirTeclado: () => void; aurinhaLigada: boolean;
  /** Mais de uma pessoa atendendo (E6): a linha diz de quem é a conversa. */
  comAtendentes?: boolean;
  /** O servidor informou menos de duas pessoas: nenhuma marca de dono, mesmo que a conversa tenha um dono antigo. */
  donoOculto?: boolean;
}) {
  const ch = CHANNEL_META[conv.channel];
  const meuId = (useAuthStore() as any)?.user?.id as string | undefined;
  // Com atendentes a linha do dono ("com você", "com Júlia", "sem ninguém · 12 min") toma o lugar do "Com <nome>" de antes.
  const comDono = !!comAtendentes && conv.channel === "whatsapp";
  const dono = comDono ? linhaDoDono(conv, meuId, aurinhaLigada) : null;
  const comando = comDono || donoOculto ? (conv.status === "ia" ? quemAtende(conv, meuId, aurinhaLigada, true) : null) : quemAtende(conv, meuId, aurinhaLigada, true);
  const cat = conv.category ? CATEGORY_META[conv.category] : null;
  const name = nomeDoContato(conv);
  const fechada = conv.channel === "whatsapp" && !conversaAbertaAte(conv.last_inbound_at);
  const tag = { flexDirection: "row", alignItems: "center", gap: 6, height: 24, paddingHorizontal: 10, borderRadius: 999, backgroundColor: K.tag } as const;
  const tagTx = { fontSize: 12, fontWeight: "600", lineHeight: 16, color: K.ink2 } as const;
  return (
    <Pressable testID={`hub-conv-${conv.id}`} onPress={onPress} accessibilityState={{ selected }}
      {...({ role: "option", "aria-selected": selected, tabIndex: tabbable ? 0 : -1, onKeyDown: (e: any) => { if (e?.key === "Enter" || e?.key === " ") { e.preventDefault?.(); onAbrirTeclado(); } } } as any)}
      style={[{ flexDirection: "row", gap: 12, alignItems: "center", padding: 12, borderRadius: 18, borderWidth: 1, borderColor: selected ? K.convSelBorda : "transparent", backgroundColor: selected ? K.convSel : "transparent" },
        web({ cursor: "pointer" })]}>
      <View>
        <Avatar nome={name} chave={conv.external_id} size={42} />
        <View style={{ position: "absolute", right: -3, bottom: -3, width: 18, height: 18, borderRadius: 6, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: K.bg, backgroundColor: ch.color }}>
          <Tx style={{ fontSize: 8, fontWeight: "800", color: "#fff", lineHeight: 10 }}>{ch.short}</Tx>
        </View>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Tx numberOfLines={1} style={{ fontWeight: "700", flexShrink: 1, lineHeight: 22 }}>{name}</Tx>
          <Tx style={{ fontSize: 12, color: K.ink3, lineHeight: 22 }}>{shortTime(conv.last_message_at)}</Tx>
        </View>
        <Tx numberOfLines={1} style={{ fontSize: 13, color: K.ink2, lineHeight: 18 }}>{conv.last_message_preview || "—"}</Tx>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
          {conv.para_responder === true && (
            <View testID={`hub-conv-para-responder-${conv.id}`} style={tag}><Ponto cor={K.warn} /><Tx style={[tagTx, { color: K.ink }]}>Para responder</Tx></View>
          )}
          {comando && <View style={tag}><Ponto cor={comando.cor} /><Tx style={tagTx}>{comando.rotulo}</Tx></View>}
          {dono && (
            <View testID={`hub-conv-dono-${conv.id}`} accessibilityLabel={dono.rotulo}
              style={[tag, { backgroundColor: dono.tom === "outro" ? K.tagOutro : dono.tom === "espera" ? K.tagEspera : K.tag }]}>
              <Tx style={[tagTx, { color: dono.tom === "outro" ? K.tagOutroTx : dono.tom === "espera" ? K.warn : K.ink2 }]}>{dono.rotulo}</Tx>
            </View>
          )}
          {cat && <View style={tag}><Ponto cor={cat.color} /><Tx style={tagTx}>{cat.label}</Tx></View>}
          {(conv.labels || []).map((l) => (
            <View key={l.id} style={tag}><Ponto cor={l.color} /><Tx style={tagTx}>{l.name}</Tx></View>
          ))}
          {conv.pending_approvals > 0 && (
            <View style={[tag, { backgroundColor: K.tagOn }]}><Tx style={[tagTx, { color: K.pillOnInk }]}>{`${conv.pending_approvals} para revisar`}</Tx></View>
          )}
          {fechada && <View style={tag}><Tx style={[tagTx, { color: K.ink3 }]}>Conversa fechada</Tx></View>}
        </View>
      </View>
    </Pressable>
  );
}
export function HubView({ onConversaAberta, numeroConectado, statusCarregando, aoConectarNumero, precisaReconectar }: {
  /** A conexão do número caiu: o campo de escrever da conversa fica desabilitado, com o aviso. */
  precisaReconectar?: boolean;
  /** Avisa a tela quando há conversa aberta (no celular o cabeçalho da tela some). */
  onConversaAberta?: (aberta: boolean) => void;
  /** false = o número do WhatsApp da loja ainda não está conectado (undefined = não se sabe: texto de sempre). */
  numeroConectado?: boolean;
  /** O status do número ainda carrega: sem conversa na lista, mostra o estado neutro (nada de "Nenhuma conversa ainda" piscando antes do convite). */
  statusCarregando?: boolean;
  /** "Conectar WhatsApp": leva a Configurações → Conexão (a tela decide; os guias trocam por aqui). */
  aoConectarNumero?: () => void;
} = {}) {
  const { company, user, consolidatedView } = useAuthStore() as any;
  // Aurinha fora da primeira versão (28/11/2026): lojista comum não vê nada dela.
  const comAurinha = aurinhaVisivel(user, company, consolidatedView === true);
  const papel: string = (company as any)?.member_role || "owner";
  const podeConfigurar = papel === "owner" || papel === "admin";
  const companyId = company?.id as string | undefined;
  const qc = useQueryClient();
  const telaNova = useTelaNovaDoHub(companyId);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todas");
  // Quantas pessoas da loja atendem (o servidor manda em toda lista). Guarda o último valor visto: a lista some
  // por um instante ao trocar de filtro e a tela não pode piscar entre "com atendentes" e "como hoje".
  const [atendentesN, setAtendentesN] = useState<number | undefined>(undefined);
  const [donosVistos, setDonosVistos] = useState<HubDonos | undefined>(undefined);
  const comAtendentes = telaNova && temAtendentes(atendentesN);
  // Informado e menor que 2: sem "Com você" nos filtros e sem marca de dono. Campo ausente (backend antigo) = como hoje.
  const donoOculto = telaNova && typeof atendentesN === "number" && !temAtendentes(atendentesN);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [conviteAberto, setConviteAberto] = useState(false);
  const [etiquetaFiltro, setEtiquetaFiltro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  useFocoVisivel();
  useEffect(() => { onConversaAberta?.(!!selectedId); }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data: settings } = useQuery({
    queryKey: ["hub-settings", companyId],
    queryFn: () => hubApi.settings(companyId!),
    enabled: !!companyId,
    staleTime: 30000,
  });

  const enabled = comAurinha && !!settings?.enabled;

  const { data, isLoading } = useQuery({
    queryKey: ["hub-conversations", companyId, statusFilter, etiquetaFiltro],
    queryFn: () => hubApi.conversations(companyId!,
      statusFilter === "todas" && !etiquetaFiltro
        ? undefined
        : {
          ...(statusFilter === "todas" ? {} : statusFilter === "minhas" || statusFilter === "sem_ninguem" ? { dono: statusFilter } : { status: statusFilter }),
          ...(etiquetaFiltro ? { label: etiquetaFiltro } : {}),
        }),
    // Aurinha desligada não esconde o inbox: a equipe atende sozinha.
    enabled: !!companyId && !settings?.schema_pending,
    refetchInterval: 15000,
  });

  useEffect(() => {
    if (!data) return;
    setAtendentesN(typeof data.atendentes === "number" ? data.atendentes : undefined);
    if (data.donos && typeof data.donos === "object") setDonosVistos(data.donos);
  }, [data]);
  // Perdeu os atendentes (alguém saiu da loja, servidor antigo): o filtro de dono não existe mais.
  useEffect(() => {
    if (!comAtendentes && (statusFilter === "minhas" || statusFilter === "sem_ninguem")) setStatusFilter("todas");
    if (donoOculto && statusFilter === "humano") setStatusFilter("todas");
  }, [comAtendentes, donoOculto, statusFilter]);

  const { data: etiquetas } = useQuery({
    queryKey: ["hub-etiquetas", companyId],
    queryFn: () => hubApi.etiquetas(companyId!),
    enabled: !!companyId && !settings?.schema_pending,
    staleTime: 30000,
  });

  const mSettings = useMutation({
    mutationFn: (patch: { enabled?: boolean; approval_mode?: boolean }) => hubApi.saveSettings(companyId!, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["hub-settings", companyId] }),
  });

  // Visão consolidada multi-CNPJ: atendimento é por loja.
  if (!companyId) {
    return (
      <EmptyState icon="users" iconColor={Colors.violet3}
        title="Escolha uma loja"
        subtitle="O atendimento do hub social é por loja. Saia da visão consolidada e selecione a empresa para ver as conversas." />
    );
  }

  if (settings?.schema_pending) {
    return (
      <EmptyState icon="alert" iconColor={Colors.amber}
        title="Hub quase pronto"
        subtitle="O servidor ainda está sendo atualizado para o hub social. Tente novamente em alguns minutos." />
    );
  }

  // Convite para ligar a Aurinha (secundário, nunca no lugar do inbox).
  const convite = comAurinha && settings && !enabled && podeConfigurar && conviteAberto ? (
      <View testID="hub-convite-aurinha" style={[superficie.seca(24), { gap: 12, padding: 18 }]}>
        <Tx style={{ fontSize: 18, fontWeight: "800", lineHeight: 24 }}>Conheça a Aurinha 💜</Tx>
        <Tx style={{ fontSize: 14, color: K.ink2, lineHeight: 21 }}>
          A Aurinha responde as mensagens do Instagram da sua loja com seus produtos, preços e estoque reais —
          24 horas por dia. Reclamações, trocas e pedidos de desconto ela passa para você, com o contexto pronto.
        </Tx>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <Tx style={{ fontSize: 14, fontWeight: "600", flex: 1 }}>Ver a resposta da Aurinha antes de sair (recomendado no começo)</Tx>
          <Switch value={settings.approval_mode}
            onValueChange={(v) => mSettings.mutate({ approval_mode: v })}
            trackColor={{ true: "#7c3aed", false: K.trilho }} />
        </View>
        <Tx style={{ fontSize: 13, color: K.ink3, lineHeight: 18 }}>
          Com isso ligado, a Aurinha só sugere — cada resposta espera o seu toque antes de ir para o cliente.
        </Tx>
        <Pilula on disabled={mSettings.isPending} onPress={() => mSettings.mutate({ enabled: true })} style={{ alignSelf: "flex-start" }}>
          {mSettings.isPending ? "Ativando…" : "Ativar a Aurinha"}
        </Pilula>
      </View>
  ) : null;

  const todas = data?.conversations || [];
  // Busca na lista já carregada: nome, telefone ou prévia da última mensagem.
  const termo = busca.trim().toLowerCase();
  const conversations = termo
    ? todas.filter((c) => `${nomeDoContato(c)} ${c.external_id} ${c.last_message_preview || ""}`.toLowerCase().includes(termo))
    : todas;
  const needsHuman = (data?.counts || [])
    .filter((c) => c.status === "precisa_humano")
    .reduce((acc, c) => acc + c.n, 0);

  const contagem = (rotulo: string, n: number | undefined) => (typeof n === "number" ? `${rotulo} · ${n}` : rotulo);
  // Com atendentes: Todas · Precisa de você · Minhas · Sem ninguém · Resolvidas ("Minhas" no lugar de "Com você").
  const FILTERS: { key: StatusFilter; label: string }[] = comAtendentes ? [
    { key: "todas", label: contagem("Todas", donosVistos?.todas) },
    { key: "precisa_humano", label: needsHuman > 0 ? `Precisa de você · ${needsHuman}` : "Precisa de você" },
    ...(enabled ? [{ key: "ia" as StatusFilter, label: "Com a Aurinha" }] : []),
    { key: "minhas", label: contagem("Minhas", donosVistos?.minhas) },
    { key: "sem_ninguem", label: contagem("Sem ninguém", donosVistos?.sem_ninguem) },
    { key: "resolvida", label: "Resolvidas" },
  ] : [
    { key: "todas", label: "Todas" },
    { key: "precisa_humano", label: needsHuman > 0 ? `Precisa de você · ${needsHuman}` : "Precisa de você" },
    ...(enabled ? [{ key: "ia" as StatusFilter, label: "Com a Aurinha" }] : []),
    ...(donoOculto ? [] : [{ key: "humano" as StatusFilter, label: "Com você" }]),
    { key: "resolvida", label: "Resolvidas" },
  ];

  // Enter ou espaço na conversa: abre e leva o foco para a conversa aberta.
  const abrirPorTeclado = (id: string) => {
    setSelectedId(id);
    setTimeout(() => focarPorTestID("hub-thread-regiao"), 200);
  };

  const list = (
    <View {...tourTarget("wa.lista")} {...FOCO} style={IS_WIDE ? { flexGrow: 1, flexShrink: 1, flexBasis: 300, maxWidth: 340, minWidth: 0, gap: 12 } : { flex: 1, gap: 12 }}>
      <View style={[superficie.seca(999), { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 16 }]}>
        <Ico nome="busca" size={18} cor={K.ink3} />
        <TextInput testID="hub-busca" accessibilityLabel="Buscar conversa" value={busca} onChangeText={setBusca}
          placeholder="Buscar nome, telefone ou produto" placeholderTextColor={K.ink3} autoCapitalize="none"
          style={[{ flex: 1, minWidth: 0, fontSize: 14, color: K.ink, fontFamily: SANS }, web({ outlineStyle: "none" })]} />
      </View>
      {comAurinha && settings && (
        <AurinhaResponde ligada={enabled} podeConfigurar={podeConfigurar} ocupado={mSettings.isPending}
          onLigar={() => setConviteAberto((v) => !v)} onDesligar={() => mSettings.mutate({ enabled: false })} />
      )}
      {/* Estados numa linha só; se faltar largura, a linha rola de lado. */}
      <LinhaFiltros quebra={IS_WIDE && telaNova}
        aria={{ role: "radiogroup", "aria-label": "Estado das conversas", onKeyDown: (e: any) => tratarSetas(e, { selector: '[role="radio"]', seleciona: true, circular: true, horizontal: true }) }}>
        {FILTERS.map((f) => (
          <Pilula key={f.key} pequena role="radio" semTab={statusFilter !== f.key} on={statusFilter === f.key} onPress={() => setStatusFilter(f.key)}
            style={f.key === "precisa_humano" && needsHuman > 0 && statusFilter !== f.key ? { borderColor: "rgba(252,211,77,.55)" } : undefined}>
            {f.label}
          </Pilula>
        ))}
      </LinhaFiltros>
      {(etiquetas?.labels || []).length > 0 && (
        <LinhaFiltros testID="hub-filtro-etiquetas" quebra={IS_WIDE && telaNova}
          aria={{ role: "radiogroup", "aria-label": "Etiquetas", onKeyDown: (e: any) => tratarSetas(e, { selector: '[role="radio"]', seleciona: true, circular: true, horizontal: true }) }}>
          {(etiquetas?.labels || []).map((l, i) => {
            const on = etiquetaFiltro === l.id;
            return (
              <Pilula key={l.id} testID={`hub-filtro-etiqueta-${l.id}`} pequena role="radio" semTab={etiquetaFiltro ? !on : i !== 0} on={on} onPress={() => setEtiquetaFiltro(on ? null : l.id)}>
                <Ponto cor={l.color} />
                <Tx style={{ fontSize: 13, fontWeight: "600", lineHeight: 18, color: on ? K.pillOnInk : K.ink }}>{l.name}</Tx>
              </Pilula>
            );
          })}
        </LinhaFiltros>
      )}
      {convite}
      {isLoading && <View style={{ alignItems: "center", paddingVertical: 30 }}><ActivityIndicator color={K.acc} /></View>}
      {!isLoading && todas.length === 0 && numeroConectado === false && (
        <View testID="hub-sem-numero" style={[superficie.seca(24), { padding: 20, gap: 12 }]}>
          <Tx style={{ fontSize: 18, fontWeight: "800", lineHeight: 24 }}>Conecte o número da loja para começar</Tx>
          <Tx style={{ fontSize: 14, color: K.ink2, lineHeight: 20 }}>Quando o número estiver conectado, as conversas das clientes aparecem aqui.</Tx>
          <BtnPrimario testID="hub-conectar-whatsapp" onPress={aoConectarNumero}>Conectar WhatsApp</BtnPrimario>
        </View>
      )}
      {!isLoading && todas.length === 0 && numeroConectado !== false && statusCarregando && (
        <View testID="hub-status-carregando" style={{ alignItems: "center", paddingVertical: 30 }}><ActivityIndicator color={K.acc} /></View>
      )}
      {!isLoading && todas.length === 0 && numeroConectado !== false && !statusCarregando && (
        <EmptyState icon="star" iconColor={Colors.violet3}
          title="Nenhuma conversa ainda"
          subtitle={enabled ? "Quando alguém mandar mensagem no Instagram da loja, a conversa aparece aqui — e a Aurinha já começa a atender." : ""} />
      )}
      {!isLoading && todas.length > 0 && conversations.length === 0 && (
        <Tx style={{ fontSize: 14, color: K.ink2, paddingHorizontal: 6 }}>Nenhuma conversa encontrada para essa busca.</Tx>
      )}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 4 }}>
        <View testID="hub-lista" accessibilityLabel="Conversas" style={{ gap: 4, paddingHorizontal: 3 }}
          {...({ role: "listbox", onKeyDown: (e: any) => tratarSetas(e, { selector: '[role="option"]' }) } as any)}>
          {conversations.map((c, i) => (
            <ConversationRow key={c.id} conv={c} selected={c.id === selectedId}
              tabbable={c.id === selectedId || (!conversations.some((x) => x.id === selectedId) && i === 0)}
              onPress={() => setSelectedId(c.id)} onAbrirTeclado={() => abrirPorTeclado(c.id)} aurinhaLigada={enabled} comAtendentes={comAtendentes} donoOculto={donoOculto} />
          ))}
        </View>
      </ScrollView>
    </View>
  );

  const selecionada = todas.find((c) => c.id === selectedId);

  if (IS_WIDE) {
    return (
      <View testID="hub-conversas" style={{ flexDirection: "row", gap: 20, alignItems: "stretch", minHeight: 640, flex: 1 }}>
        {list}
        <View style={{ flexGrow: 999, flexShrink: 1, flexBasis: 560, minWidth: 0, minHeight: 560 }}>
          {selectedId
            ? <ThreadView key={selectedId} companyId={companyId} convId={selectedId} aurinhaLigada={enabled} podeConfigurar={podeConfigurar} precisaReconectar={precisaReconectar} comAtendentes={comAtendentes} donoOculto={donoOculto} />
            : (
              <View style={[superficie.vidro(30), { flex: 1, minHeight: 560, justifyContent: "center" }]}>
                {telaNova && todas.length === 0
                  ? <Tx testID="hub-painel-vazio" style={{ fontSize: 15, color: K.ink2, textAlign: "center", paddingHorizontal: 24, lineHeight: 22 }}>As conversas das clientes aparecem aqui.</Tx>
                  : <EmptyState icon="users" iconColor={Colors.violet3} title="Selecione uma conversa" subtitle="Escolha uma conversa na lista para abrir." />}
              </View>
            )}
        </View>
        {selectedId && (!selecionada || selecionada.channel === "whatsapp") && (
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, maxWidth: 300, minWidth: 0, alignSelf: "flex-start" }}>
            <PainelCliente key={selectedId} companyId={companyId} convId={selectedId} />
          </View>
        )}
      </View>
    );
  }

  // Mobile: lista OU thread
  return selectedId
    ? <ThreadView key={selectedId} companyId={companyId} convId={selectedId} onBack={() => setSelectedId(null)} aurinhaLigada={enabled} podeConfigurar={podeConfigurar} precisaReconectar={precisaReconectar} comAtendentes={comAtendentes} donoOculto={donoOculto} />
    : list;
}