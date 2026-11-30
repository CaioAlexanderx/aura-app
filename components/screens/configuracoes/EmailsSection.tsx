// ============================================================
// AURA. — Configurações › E-mails (tq-89 + parte de app do tq-90, 24/10/2026)
//
// Mock aprovado (Nina, 21/10): https://claude.ai/artifact/1btyhxvVoUqtqqevJSR4TU
// Backend: Aura-backend#896, /companies/:id/emails (services/emailsApi.ts).
//
// Regras da tela:
//   · só o dono vê (company.member_role === "owner") e a equipe Aura (isStaff),
//     como o backend (403 EMAILS_FORBIDDEN para o resto). Se o GET ainda assim
//     voltar 403, a seção some;
//   · vale a empresa ativa (multi-CNPJ): no consolidado quem mostra o aviso de
//     escolher a empresa é a própria tela de Configurações;
//   · é uma seção de Configurações, não tela nova: sem `mod` nem entrada em
//     MODULE_PLAN_MAP (a tela inteira usa o módulo "configuracoes");
//   · o que o plano não tem some, sem cadeado: blocos do relatório pelo
//     `blocos_do_plano` do GET e o cartão "Pedido novo na loja online" só
//     para quem tem a loja online publicada (módulo "canal" + vitrine no ar);
//   · interruptores e escolhas salvam na hora, otimistas: se a API falhar, o
//     valor volta ao que era e aparece um toast;
//   · "Entregue" só quando a API manda (`situacao`); a tela nunca deduz;
//   · tudo funciona no toque: nada aparece só no hover (CLAUDE.md, armadilha 7).
// ============================================================
import { useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { request } from "@/services/api";
import {
  emailsApi,
  type EstadoEmails, type MudancasEmails, type BlocoRelatorio, type EnderecoEmail,
  type UltimosEmails, type SituacaoEmail,
} from "@/services/emailsApi";
import { tourTarget } from "@/utils/tourTarget";
import { alvoDaSecao } from "@/utils/focoNaSecao";
import { C, alvo as alvoDeToque, tx } from "./casca/cfgVisual";
import { BlocoSolido, Interruptor, LinhaAjuste, PilulaEscolha, useCelular } from "./casca/pecas";
import { Etiqueta } from "./casca/cfgUi";
import { useCascaSeHouver } from "./casca/cascaContext";

// ── Funções puras (testadas sem montar a tela) ─────────────────

/** Mesma regra do backend (routes/companyEmails.js, ehDono). */
export function podeVerEmails(memberRole: string | null | undefined, isStaff: boolean): boolean {
  if (isStaff) return true;
  // Campo ausente = sessão antiga sem o papel: o backend decide (403 esconde).
  return (memberRole || "owner") === "owner";
}

export const ROTULO_BLOCO: Record<BlocoRelatorio, string> = {
  vendas: "Vendas e comparação da semana",
  mais_vendidos: "Mais vendidos e curva ABC",
  pagamentos_estoque: "Pagamentos, contas e estoque",
  crediario: "Crediário da semana",
  equipe_margem: "Equipe e margem",
  clientes: "Clientes e aniversariantes",
  loja_online: "Loja online e meta do mês",
};

const NOME_DIA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

// Escolhas curtas do mock. Sem sábado: o período do relatório fecha no
// sábado, e escolhido o sábado ele sairia com a semana em curso (backend#896).
export const DIAS_DO_RELATORIO = [1, 5, 0];
export const HORAS_DO_RELATORIO = [7, 8, 9, 18];

export function rotuloDia(dia: number): string {
  const n = NOME_DIA[dia] || NOME_DIA[1];
  return n.charAt(0).toUpperCase() + n.slice(1);
}

/** "toda segunda-feira, às 8h" / "todo domingo, às 18h". */
export function textoQuando(dia: number, hora: number): string {
  const d = Number.isInteger(dia) && dia >= 0 && dia <= 6 ? dia : 1;
  const h = Number.isInteger(hora) && hora >= 0 && hora <= 23 ? hora : 8;
  return (d === 0 || d === 6 ? "todo " : "toda ") + NOME_DIA[d] + ", às " + h + "h";
}

/** Opções da tela + o valor salvo, se ele veio de fora das opções curtas. */
export function opcoesComAtual(opcoes: number[], atual: number): number[] {
  return opcoes.includes(atual) || !Number.isInteger(atual) ? opcoes : opcoes.concat([atual]);
}

export const ROTULO_SITUACAO: Record<SituacaoEmail, string> = {
  enviado: "Enviado",
  entregue: "Entregue",
  devolvido: "Devolvido",
  falhou: "Falhou",
};

/**
 * Situação exibida: a da API, sem dedução. Valor que a tela não conhece vira
 * "Enviado" (nunca "Entregue").
 */
export function situacaoExibida(situacao: unknown): SituacaoEmail {
  return situacao === "entregue" || situacao === "devolvido" || situacao === "falhou" ? situacao : "enviado";
}

/** dd/mm e hh:mm no horário de Brasília (sem horário de verão desde 2019). */
export function dataEHora(iso: string | null | undefined): { data: string; hora: string } {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return { data: "—", hora: "" };
  const d = new Date(t - 3 * 3600000);
  const p = (n: number) => (n < 10 ? "0" : "") + n;
  return { data: p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1), hora: p(d.getUTCHours()) + ":" + p(d.getUTCMinutes()) };
}

export function mensagemDosEmails(err: any, acao: string): string {
  const status = err && err.status;
  const code = err && err.data && err.data.code;
  if (status === 503 || code === "MIGRATION_PENDING") return "Os ajustes de e-mail ficam disponíveis em breve.";
  if (status === 403 || code === "EMAILS_FORBIDDEN") return "Só o dono da conta mexe nos e-mails.";
  if (err && err.isNetworkError) return "Sem conexão com o servidor. Tente de novo.";
  if (err && err.message && status && status < 500) return err.message;
  return "Não consegui " + acao + ". Tente de novo.";
}

/** Endereços que podem ser marcados (principal e extras já confirmados). */
export function enderecosConfirmados(enderecos: EnderecoEmail[]): string[] {
  return enderecos.filter((e) => e.principal || e.confirmado).map((e) => e.email);
}

// Mudança otimista no estado guardado no cache, espelhando o que o PUT grava.
function aplicar(estado: EstadoEmails, m: MudancasEmails): EstadoEmails {
  const p: any = { ...estado.preferencias };
  for (const tipo of Object.keys(m) as (keyof MudancasEmails)[]) {
    const novo: any = { ...p[tipo], ...(m[tipo] as any) };
    if ((tipo === "relatorio" || tipo === "pedido_loja") && m[tipo] && "destinatarios" in (m[tipo] as any)) {
      const lista = (m[tipo] as any).destinatarios as string[] | null;
      novo.destinatarios_efetivos = lista === null ? enderecosConfirmados(estado.enderecos) : lista;
    }
    p[tipo] = novo;
  }
  return { ...estado, preferencias: p };
}

// ── Loja online ─────────────────────────────────────────────────

/**
 * A loja tem loja online? Plano com o módulo "canal" (Negócio ou override) e
 * vitrine publicada (GET /digital-channel: exists + is_published). Sem o
 * módulo, nem consulta (o backend responderia 403 no Essencial).
 */
function useTemLojaOnline(companyId: string): boolean {
  const visiveis = useVisibleModules();
  const temCanal = visiveis.has("canal");
  const q = useQuery<any>({
    // Mesma queryKey do useDigitalChannel: divide o cache com o Canal Digital.
    queryKey: ["digitalChannel", companyId],
    queryFn: () => request<any>("/companies/" + companyId + "/digital-channel"),
    enabled: temCanal && !!companyId,
    staleTime: 60_000,
    retry: false,
  });
  return temCanal && !!(q.data && q.data.exists !== false && q.data.is_published === true);
}

// ── Seção ───────────────────────────────────────────────────────

/** Usada em Configurações: decide quem vê e passa a empresa ativa. */
export function SecaoEmails() {
  const { company, isStaff, consolidatedView } = useAuthStore() as any;
  if (consolidatedView || !company?.id) return null;
  if (!podeVerEmails(company.member_role, !!isStaff)) return null;
  return <EmailsSection companyId={company.id} />;
}

export function EmailsSection({ companyId }: { companyId: string }) {
  const s = useCelular() ? S_CELULAR : S_LARGO;
  const qc = useQueryClient();
  const chave = ["emails", companyId];
  const q = useQuery<EstadoEmails>({
    queryKey: chave,
    queryFn: () => emailsApi.get(companyId),
    staleTime: 30_000,
    retry: false,
  });
  const ultimosQ = useQuery<UltimosEmails>({
    queryKey: ["emails-ultimos", companyId],
    queryFn: () => emailsApi.ultimos(companyId),
    enabled: !!q.data,
    staleTime: 60_000,
    retry: false,
  });
  const temLojaOnline = useTemLojaOnline(companyId);

  const emVoo = useRef(0);
  const [adicionando, setAdicionando] = useState(false);
  const [novoEmail, setNovoEmail] = useState("");
  const [enviandoEndereco, setEnviandoEndereco] = useState(false);
  const [avisoEndereco, setAvisoEndereco] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [confirmarRemocao, setConfirmarRemocao] = useState<string | null>(null);
  const [enviandoAgora, setEnviandoAgora] = useState(false);
  const [agora, setAgora] = useState<{ restantes: number | null; limite: string | null; para: string | null }>({ restantes: null, limite: null, para: null });
  const [verTodos, setVerTodos] = useState(false);

  const erroStatus = q.error ? (q.error as any).status : null;
  // Funcionário que passou pelo gate do app (papel ausente na sessão): some.
  if (erroStatus === 403) return null;

  async function salvar(mudancas: MudancasEmails) {
    const antes = qc.getQueryData<EstadoEmails>(chave);
    if (!antes) return;
    qc.setQueryData<EstadoEmails>(chave, aplicar(antes, mudancas));
    emVoo.current += 1;
    try {
      const novo = await emailsApi.salvar(companyId, mudancas);
      emVoo.current -= 1;
      // Com outra mudança no ar, quem grava o estado final é a última resposta.
      if (emVoo.current === 0 && novo && novo.preferencias) qc.setQueryData(chave, novo);
    } catch (e: any) {
      emVoo.current -= 1;
      // Volta só o tipo que falhou ao que era antes.
      const atual = qc.getQueryData<EstadoEmails>(chave);
      if (atual) {
        const p: any = { ...atual.preferencias };
        for (const tipo of Object.keys(mudancas)) p[tipo] = (antes.preferencias as any)[tipo];
        qc.setQueryData<EstadoEmails>(chave, { ...atual, preferencias: p });
      }
      toast.error(mensagemDosEmails(e, "salvar a mudança"));
      if (emVoo.current === 0) qc.invalidateQueries({ queryKey: chave });
    }
  }

  async function adicionarEndereco() {
    const email = novoEmail.trim();
    if (!email || enviandoEndereco) return;
    setEnviandoEndereco(true); setAvisoEndereco(null);
    try {
      const r = await emailsApi.adicionarEndereco(companyId, email);
      if (r && r.estado) qc.setQueryData(chave, r.estado);
      const quem = (r && r.endereco && r.endereco.email) || email;
      const texto = r && r.confirmacao === "ja_confirmado"
        ? quem + " já está confirmado."
        : r && r.confirmacao === "duplicate"
          ? "O link para " + quem + " saiu há pouco. Confira a caixa de entrada e o spam."
          : "Enviamos um link para " + quem + ". Só passa a receber depois de confirmar.";
      setAvisoEndereco({ tom: "ok", texto });
      setNovoEmail("");
      setAdicionando(false);
    } catch (e: any) {
      setAvisoEndereco({ tom: "erro", texto: mensagemDosEmails(e, "adicionar o e-mail") });
    } finally {
      setEnviandoEndereco(false);
    }
  }

  async function reenviarLink(email: string) {
    setAvisoEndereco(null);
    try {
      const r = await emailsApi.adicionarEndereco(companyId, email);
      if (r && r.estado) qc.setQueryData(chave, r.estado);
      setAvisoEndereco({
        tom: "ok",
        texto: r && r.confirmacao === "duplicate"
          ? "O link para " + email + " saiu há pouco. Confira a caixa de entrada e o spam."
          : r && r.confirmacao === "ja_confirmado"
            ? email + " já está confirmado."
            : "Mandamos o link de novo para " + email + ".",
      });
    } catch (e: any) {
      setAvisoEndereco({ tom: "erro", texto: mensagemDosEmails(e, "reenviar o link") });
    }
  }

  async function removerEndereco(id: string) {
    setRemovendo(id); setAvisoEndereco(null);
    try {
      const r = await emailsApi.removerEndereco(companyId, id);
      if (r && r.estado) qc.setQueryData(chave, r.estado);
      else qc.invalidateQueries({ queryKey: chave });
      setConfirmarRemocao(null);
    } catch (e: any) {
      toast.error(mensagemDosEmails(e, "remover o e-mail"));
    } finally {
      setRemovendo(null);
    }
  }

  async function enviarAgora() {
    if (enviandoAgora) return;
    setEnviandoAgora(true);
    try {
      const r = await emailsApi.enviarAgora(companyId);
      toast.success("Pronto. Mandamos o relatório da última semana para " + r.para + ".");
      setAgora({ restantes: typeof r.restantes === "number" ? r.restantes : null, limite: null, para: r.para });
      qc.invalidateQueries({ queryKey: ["emails-ultimos", companyId] });
    } catch (e: any) {
      if (e && (e.status === 429 || (e.data && e.data.code === "LIMITE_DIARIO"))) {
        setAgora({ restantes: 0, limite: mensagemDosEmails(e, "enviar o relatório"), para: null });
      } else {
        toast.error(mensagemDosEmails(e, "enviar o relatório"));
      }
    } finally {
      setEnviandoAgora(false);
    }
  }

  const d = q.data;
  let corpo: React.ReactNode;

  if (q.isLoading) {
    corpo = (
      <BlocoSolido id="destinos" titulo="Para onde vão os avisos">
        <View style={s.carregando}>
          <ActivityIndicator testID="emails-carregando" color={C.acc} />
          <Text style={tx(13, C.ink3)}>Carregando seus e-mails...</Text>
        </View>
      </BlocoSolido>
    );
  } else if (erroStatus === 503 || (q.error && (q.error as any).data?.code === "MIGRATION_PENDING")) {
    corpo = (
      <BlocoSolido id="destinos" titulo="Para onde vão os avisos">
        <Text testID="emails-em-breve" style={[tx(13.5, C.ink2), s.corpoSolto]}>Os ajustes de e-mail ficam disponíveis em breve.</Text>
      </BlocoSolido>
    );
  } else if (q.isError || !d) {
    corpo = (
      <BlocoSolido id="destinos" titulo="Para onde vão os avisos">
        <View testID="emails-erro" style={[s.erroBox, s.corpoSolto]}>
          <Text style={tx(13.5, C.ink2)}>Não consegui carregar seus e-mails.</Text>
          <BotaoPilula testID="emails-tentar-de-novo" onPress={() => q.refetch()}>Tentar de novo</BotaoPilula>
        </View>
      </BlocoSolido>
    );
  } else {
    const rel = d.preferencias.relatorio;
    const pedido = d.preferencias.pedido_loja;
    const principal = d.enderecos.find((e) => e.principal) || null;
    const extras = d.enderecos.filter((e) => !e.principal);
    const confirmados = enderecosConfirmados(d.enderecos);
    const faltamConfirmar = extras.some((e) => !e.confirmado);
    const marcados = new Set(rel.destinatarios_efetivos || []);
    const blocosVisiveis = (d.blocos || []).filter((b) => (d.blocos_do_plano || []).includes(b));
    const blocosLigados = new Set(rel.blocos || []);
    const limiteExtras = d.limites?.enderecos_extras ?? 5;
    const limiteAgora = d.limites?.relatorio_agora_por_dia ?? 3;
    const agoraEsgotado = agora.restantes === 0;
    const msgLimite = agora.limite || (agoraEsgotado ? "Dá para pedir até " + limiteAgora + " relatórios por dia. Tente amanhã." : null);

    function alternarDestinatario(email: string) {
      const atual = rel.destinatarios_efetivos || [];
      const marcado = atual.includes(email);
      if (marcado && atual.length <= 1) {
        toast.info("Deixe pelo menos um e-mail marcado. Para não receber, desligue o relatório.");
        return;
      }
      const lista = marcado ? atual.filter((x) => x !== email) : confirmados.filter((x) => x === email || atual.includes(x));
      // Todos marcados = null: quem confirmar depois também passa a receber.
      const todos = confirmados.every((x) => lista.includes(x));
      salvar({ relatorio: { destinatarios: todos ? null : lista } });
    }

    function alternarBloco(b: BlocoRelatorio) {
      const ligado = blocosLigados.has(b);
      if (ligado && blocosVisiveis.filter((x) => blocosLigados.has(x)).length <= 1) {
        toast.info("Deixe pelo menos um bloco. Para não receber, desligue o relatório.");
        return;
      }
      // Guarda também os blocos que o plano não mostra (voltam se o plano mudar).
      const todos = (d!.blocos || []) as BlocoRelatorio[];
      const novos = todos.filter((x) => (x === b ? !ligado : blocosLigados.has(x)));
      salvar({ relatorio: { blocos: novos } });
    }

    const emails = ultimosQ.data?.emails || [];
    const algumDevolvido = emails.some((e) => situacaoExibida(e.situacao) === "devolvido");
    const listaVisivel = verTodos ? emails : emails.slice(0, 8);

    corpo = (
      <>
        {/* ── Para onde vão os avisos ── */}
        <BlocoSolido
          id="destinos"
          titulo="Para onde vão os avisos"
          sub="O relatório da semana chega nos e-mails que você marcar. Cobrança e segurança da conta vão sempre para o principal."
        >
          {principal ? (
            <View testID="emails-endereco-principal" style={s.endereco}>
              <Text numberOfLines={1} style={tx(15, C.ink, "700", { flex: 1, minWidth: 0 })}>{principal.email}</Text>
              <Etiqueta texto="principal" />
            </View>
          ) : null}
          {extras.map((e) => (
            <View key={e.id || e.email} testID={"emails-endereco-" + e.email} style={[s.endereco, { flexDirection: "column", alignItems: "stretch", gap: 8 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <View style={{ flex: 1, minWidth: 180 }}>
                  <Text numberOfLines={1} style={tx(15, C.ink, "700")}>{e.email}</Text>
                  {!e.confirmado ? (
                    <Text testID={"emails-falta-confirmar-" + e.email} style={tx(13, C.warn, "400", { marginTop: 2 })}>Falta confirmar: mandamos um link para este e-mail.</Text>
                  ) : null}
                </View>
                {/* Ações sempre à vista (sem hover-reveal: funciona no toque). */}
                {confirmarRemocao === e.id ? (
                  <View style={s.acoes}>
                    <Text style={tx(13, C.ink2)}>Remover este e-mail?</Text>
                    <BotaoPilula testID={"emails-remover-sim-" + e.email} onPress={() => e.id && removerEndereco(e.id)} disabled={removendo === e.id} perigo>{removendo === e.id ? "Removendo..." : "Remover"}</BotaoPilula>
                    <BotaoPilula onPress={() => setConfirmarRemocao(null)}>Manter</BotaoPilula>
                  </View>
                ) : (
                  <View style={s.acoes}>
                    {!e.confirmado ? (
                      <BotaoPilula testID={"emails-reenviar-" + e.email} onPress={() => reenviarLink(e.email)}>Mandar o link de novo</BotaoPilula>
                    ) : null}
                    <BotaoLink testID={"emails-remover-" + e.email} onPress={() => setConfirmarRemocao(e.id)} label={"Remover " + e.email}>Remover</BotaoLink>
                  </View>
                )}
              </View>
            </View>
          ))}

          <View style={s.endereco}>
            {adicionando ? (
              <View style={{ flex: 1, gap: 10 }}>
                <TextInput
                  testID="emails-novo-input"
                  accessibilityLabel="Novo e-mail"
                  value={novoEmail}
                  onChangeText={setNovoEmail}
                  placeholder="financeiro@sualoja.com.br"
                  placeholderTextColor={C.ink3}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onSubmitEditing={adicionarEndereco}
                  style={s.input}
                />
                <View style={s.acoes}>
                  <BotaoPilula testID="emails-novo-enviar" onPress={adicionarEndereco} disabled={enviandoEndereco || !novoEmail.trim()} primario>{enviandoEndereco ? "Enviando..." : "Enviar link de confirmação"}</BotaoPilula>
                  <BotaoPilula onPress={() => { setAdicionando(false); setNovoEmail(""); }}>Cancelar</BotaoPilula>
                </View>
              </View>
            ) : extras.length < limiteExtras ? (
              <BotaoLink testID="emails-adicionar" onPress={() => { setAdicionando(true); setAvisoEndereco(null); }}>+ Adicionar outro e-mail</BotaoLink>
            ) : (
              <Text style={tx(13, C.ink3)}>Dá para cadastrar até {limiteExtras} e-mails além do principal.</Text>
            )}
          </View>
          {avisoEndereco ? (
            <Text testID="emails-aviso-endereco" style={[tx(13, avisoEndereco.tom === "erro" ? C.erro : C.ink2, "400", { lineHeight: 18 }), s.corpoSolto]}>
              {avisoEndereco.texto}
            </Text>
          ) : null}
          <Text style={[tx(12.5, C.ink3, "400", { lineHeight: 17 }), s.corpoSolto, { borderTopWidth: 1, borderTopColor: C.line }]}>
            Os e-mails da Aura saem de {d.remetente || "contato@getaura.com.br"}. Se você responder, quem lê é o Caio.
          </Text>
        </BlocoSolido>

        {/* ── Relatório da semana ── */}
        <BlocoSolido id="relatorio">
          <LinhaAjuste
            ajuste="relatorio-da-semana"
            semBorda
            titulo="Relatório da semana"
            texto={"Um resumo da sua loja, " + textoQuando(rel.dia, rel.hora) + ". Chega para quem está em teste ou com assinatura ativa."}
            direita={<Interruptor testID="emails-relatorio" label="Relatório da semana" value={rel.ligado} onValueChange={(v) => salvar({ relatorio: { ligado: v } })} />}
          />
          {rel.ligado ? (
            <View testID="emails-relatorio-corpo" style={s.relCorpo}>
              <Escolhas rotulo="Dia" papel="radiogroup">
                {opcoesComAtual(DIAS_DO_RELATORIO, rel.dia).map((dia) => (
                  <PilulaEscolha key={dia} testID={"emails-dia-" + dia} ligada={rel.dia === dia} onPress={() => { if (rel.dia !== dia) salvar({ relatorio: { dia } }); }}>{rotuloDia(dia)}</PilulaEscolha>
                ))}
              </Escolhas>
              <Escolhas rotulo="Horário" papel="radiogroup">
                {opcoesComAtual(HORAS_DO_RELATORIO, rel.hora).map((hora) => (
                  <PilulaEscolha key={hora} testID={"emails-hora-" + hora} ligada={rel.hora === hora} onPress={() => { if (rel.hora !== hora) salvar({ relatorio: { hora } }); }}>{hora + "h"}</PilulaEscolha>
                ))}
              </Escolhas>
              <Escolhas rotulo="Quem recebe" papel="group">
                {confirmados.map((email) => (
                  <PilulaEscolha key={email} papel="checkbox" testID={"emails-destinatario-" + email} ligada={marcados.has(email)} onPress={() => alternarDestinatario(email)}>{email}</PilulaEscolha>
                ))}
              </Escolhas>
              {faltamConfirmar ? <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>Os e-mails que faltam confirmar aparecem aqui depois da confirmação.</Text> : null}
              {blocosVisiveis.length > 0 ? (
                <Escolhas rotulo="O que aparece" papel="group">
                  {blocosVisiveis.map((b) => (
                    <PilulaEscolha key={b} papel="button" testID={"emails-bloco-" + b} ligada={blocosLigados.has(b)} onPress={() => alternarBloco(b)}>{ROTULO_BLOCO[b] || b}</PilulaEscolha>
                  ))}
                </Escolhas>
              ) : null}
              <View style={{ gap: 4, alignItems: "flex-start" }}>
                <BotaoLink testID="emails-enviar-agora" onPress={enviarAgora} disabled={enviandoAgora || agoraEsgotado}>{enviandoAgora ? "Enviando..." : "Mandar o da última semana agora"}</BotaoLink>
                {msgLimite ? (
                  <Text testID="emails-agora-limite" style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>{msgLimite}</Text>
                ) : agora.para && typeof agora.restantes === "number" ? (
                  <Text testID="emails-agora-restantes" style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>
                    {"Mandamos para " + agora.para + ". Dá para pedir mais " + agora.restantes + " hoje."}
                  </Text>
                ) : (
                  <Text style={tx(12.5, C.ink3, "400", { lineHeight: 17 })}>Chega no e-mail principal, com a última semana fechada. Até {limiteAgora} por dia.</Text>
                )}
              </View>
            </View>
          ) : null}
        </BlocoSolido>

        {/* ── Outros e-mails da loja ── */}
        <BlocoSolido id="outros" titulo="Outros e-mails da loja">
          {/* Fechamento do mês (03/11/2026, Aura-backend#952): ligado por padrão (decisão do PO).
              Só aparece com o backend que devolve a preferência: antes do deploy, a linha nem existe. */}
          {d.preferencias.fechamento_mes ? (
            <LinhaAjuste
              titulo="Fechamento do mês"
              texto="No dia 1º: os modelos que mais venderam, as numerações que mais saíram e a planilha do mês anexa (abre no Excel)."
              direita={<Interruptor testID="emails-fechamento" label="Fechamento do mês" value={d.preferencias.fechamento_mes.ligado} onValueChange={(v) => salvar({ fechamento_mes: { ligado: v } })} />}
            />
          ) : null}

          {/* Pedido novo na loja online (só quem tem loja online) */}
          {temLojaOnline ? (
            <View testID="emails-pedido-loja">
              <LinhaAjuste
                titulo="Pedido novo na loja online"
                texto="Aviso quando uma cliente faz um pedido."
                extra={pedido.ligado ? (
                  <View style={{ flexBasis: "100%", gap: 6 }}>
                    <Text style={tx(13, C.ink3)}>
                      {"Quem recebe: " + (pedido.pedido_destino === "enderecos" ? "vai para os e-mails confirmados acima." : "vai para todas as pessoas da equipe.")}
                    </Text>
                    <View style={s.chips} {...({ accessibilityRole: "radiogroup", accessibilityLabel: "Quem recebe o pedido novo" } as any)}>
                      <PilulaEscolha testID="emails-pedido-equipe" ligada={pedido.pedido_destino !== "enderecos"} onPress={() => { if (pedido.pedido_destino === "enderecos") salvar({ pedido_loja: { pedido_destino: "equipe" } }); }}>Todos da equipe</PilulaEscolha>
                      <PilulaEscolha testID="emails-pedido-enderecos" ligada={pedido.pedido_destino === "enderecos"} onPress={() => { if (pedido.pedido_destino !== "enderecos") salvar({ pedido_loja: { pedido_destino: "enderecos" } }); }}>Só os e-mails acima</PilulaEscolha>
                    </View>
                  </View>
                ) : undefined}
                direita={<Interruptor testID="emails-pedido" label="Pedido novo" value={pedido.ligado} onValueChange={(v) => salvar({ pedido_loja: { ligado: v } })} />}
              />
            </View>
          ) : null}

          {/* Ajuda, acompanhamento e novidades: três campos, três linhas. */}
          <LinhaAjuste
            titulo="Ajuda para começar"
            texto="Quando a primeira venda demora e quando o teste está terminando."
            direita={<Interruptor testID="emails-ajuda" label="Ajuda para começar" value={d.preferencias.ajuda.ligado} onValueChange={(v) => salvar({ ajuda: { ligado: v } })} />}
          />
          <LinhaAjuste
            titulo="Faz uns dias que você não aparece"
            texto="Um e-mail do Caio para saber se está tudo bem."
            direita={<Interruptor testID="emails-acompanhamento" label="Acompanhamento" value={d.preferencias.acompanhamento.ligado} onValueChange={(v) => salvar({ acompanhamento: { ligado: v } })} />}
          />
          <LinhaAjuste
            titulo="Novidades da Aura"
            texto="Quando lançamos uma função nova que pode te ajudar."
            direita={<Interruptor testID="emails-novidades" label="Novidades da Aura" value={d.preferencias.novidades.ligado} onValueChange={(v) => salvar({ novidades: { ligado: v } })} />}
          />

          {/* Cobrança e conta: sempre chegam. */}
          <View style={s.subtitulo}>
            <Text accessibilityRole="header" {...({ "aria-level": 3 } as any)} style={tx(15.5, C.ink, "700")}>Cobrança e conta</Text>
            <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>Estes sempre chegam, porque tratam da sua assinatura e da sua segurança.</Text>
          </View>
          <LinhaAjuste titulo="Lembrete de fatura" texto="2 dias antes e no dia do vencimento, com o Pix pronto." direita={<Etiqueta texto="Sempre enviamos" desligado />} />
          <LinhaAjuste titulo="Pagamento recebido" texto="O recibo, na hora." direita={<Etiqueta texto="Sempre enviamos" desligado />} />
          <LinhaAjuste titulo="Atraso e cartão que não passou" texto="Quando algo não deu certo com o pagamento." direita={<Etiqueta texto="Sempre enviamos" desligado />} />
          <LinhaAjuste titulo="Segurança da conta" texto="Confirmação de e-mail e redefinição de senha." direita={<Etiqueta texto="Sempre enviamos" desligado />} />

          {/* ── Últimos e-mails enviados ── */}
          <View style={s.subtitulo}>
            <Text accessibilityRole="header" {...({ "aria-level": 3 } as any)} style={tx(15.5, C.ink, "700")}>Últimos e-mails enviados</Text>
          </View>
          <View style={s.corpoSolto}>
            {ultimosQ.isLoading ? (
              <ActivityIndicator color={C.acc} style={{ alignSelf: "flex-start" }} />
            ) : ultimosQ.isError ? (
              <View style={s.erroBox}>
                <Text style={tx(13.5, C.ink2)}>Não consegui carregar a lista.</Text>
                <BotaoPilula onPress={() => ultimosQ.refetch()}>Tentar de novo</BotaoPilula>
              </View>
            ) : emails.length === 0 ? (
              <Text testID="emails-ultimos-vazio" style={tx(13.5, C.ink2)}>Nenhum e-mail da Aura nos últimos {ultimosQ.data?.dias ?? 30} dias.</Text>
            ) : (
              <View testID="emails-ultimos">
                {listaVisivel.map((e, i) => {
                  const sit = situacaoExibida(e.situacao);
                  const quando = dataEHora(e.data);
                  return (
                    <View key={e.id || i} style={[s.item, i === listaVisivel.length - 1 && { borderBottomWidth: 0 }]}>
                      <View style={{ width: 52 }}>
                        <Text style={tx(12.5, C.ink2, "600")}>{quando.data}</Text>
                        {quando.hora ? <Text style={tx(11.5, C.ink3)}>{quando.hora}</Text> : null}
                      </View>
                      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                        <Text numberOfLines={2} style={tx(13.5, C.ink)}>{e.assunto || "E-mail da Aura"}</Text>
                        {e.destinatario ? <Text numberOfLines={1} style={tx(11.5, C.ink3)}>{e.destinatario}</Text> : null}
                      </View>
                      <View testID={"emails-situacao-" + (e.id || i)}>
                        <Etiqueta texto={ROTULO_SITUACAO[sit]} desligado={sit === "enviado"} />
                      </View>
                    </View>
                  );
                })}
                {emails.length > 8 ? (
                  <BotaoLink onPress={() => setVerTodos(!verTodos)}>{verTodos ? "Ver menos" : "Ver todos (" + emails.length + ")"}</BotaoLink>
                ) : null}
              </View>
            )}
            <Text testID="emails-ultimos-nota" style={tx(12.5, C.ink3, "400", { lineHeight: 17, marginTop: 10 })}>
              {"Aparece só o que a Aura enviou para você nos últimos " + (ultimosQ.data?.dias ?? 30) + " dias."
                + (ultimosQ.data?.webhook_ligado ? " \"Entregue\" e \"Devolvido\" vêm do aviso do serviço de envio." : "")
                + (algumDevolvido ? " Se um e-mail voltou, confira se o endereço está certo." : "")}
            </Text>
          </View>
        </BlocoSolido>
      </>
    );
  }

  return (
    <View testID="emails-secao" {...tourTarget(alvoDaSecao("emails"))} style={{ gap: 20 }}>
      {corpo}
    </View>
  );
}

// ── Peças locais: pílula, link e grupo de escolhas no desenho novo ──────
function BotaoPilula({ testID, onPress, disabled, primario, perigo, children }: { testID?: string; onPress: () => void; disabled?: boolean; primario?: boolean; perigo?: boolean; children?: React.ReactNode }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ hovered }: any) => ({
        minHeight: alvoDeToque(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1,
        borderColor: primario ? C.acc2 : perigo ? C.erro : C.line2, backgroundColor: primario ? C.acc2 : hovered ? C.sel : C.d2,
      })}
    >
      <Text style={tx(13, primario ? "#ffffff" : perigo ? C.erro : C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function BotaoLink({ testID, onPress, disabled, label, children }: { testID?: string; onPress: () => void; disabled?: boolean; label?: string; children?: React.ReactNode }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={{ minHeight: alvoDeToque(36), justifyContent: "center", paddingHorizontal: 2, opacity: disabled ? 0.5 : 1, alignSelf: "flex-start" }}
    >
      <Text style={tx(14, C.acc, "600")}>{children}</Text>
    </Pressable>
  );
}

/** .opts: o nome do grupo à esquerda e as pílulas ao lado (no celular, em cima). */
function Escolhas({ rotulo, papel, children }: { rotulo: string; papel: "radiogroup" | "group"; children?: React.ReactNode }) {
  const cel = (useCascaSeHouver() || { modo: "largo" }).modo === "celular";
  return (
    <View style={{ flexDirection: cel ? "column" : "row", alignItems: cel ? "flex-start" : "center", gap: cel ? 8 : 12, flexWrap: "wrap" }}>
      <Text style={tx(13.5, C.ink, "700", { width: cel ? undefined : 108 })}>{rotulo}</Text>
      <View style={S_LARGO.chips} {...({ accessibilityRole: papel, accessibilityLabel: rotulo } as any)}>{children}</View>
    </View>
  );
}

const criarEstilos = (pad: number) => StyleSheet.create({
  carregando: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: pad, paddingVertical: 18, borderTopWidth: 1, borderTopColor: C.line },
  corpoSolto: { paddingHorizontal: pad, paddingVertical: 14 },
  erroBox: { gap: 8, alignItems: "flex-start" },
  endereco: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: pad, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line, minWidth: 0 },
  acoes: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  input: { minHeight: alvoDeToque(48), paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: C.fldb, backgroundColor: C.fld, color: C.ink, fontSize: 15 },
  relCorpo: { gap: 14, paddingHorizontal: pad, paddingTop: 14, paddingBottom: 22, borderTopWidth: 1, borderTopColor: C.line },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, flexShrink: 1, minWidth: 0 },
  subtitulo: { gap: 2, paddingHorizontal: pad, paddingTop: 18, paddingBottom: 10, borderTopWidth: 1, borderTopColor: C.line },
  item: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.line },
});
const S_LARGO = criarEstilos(24);
const S_CELULAR = criarEstilos(16);
