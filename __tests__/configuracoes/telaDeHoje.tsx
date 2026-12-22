// ============================================================================
// AURA. — Adaptador da tela de Configurações DE HOJE (29/11/2026)
//
// O teste de paridade (paridade.test.tsx) só fala com este adaptador:
//   montar(perfil, ajuste?)  -> Tela
//   tela.existe(id)          -> a linha está na tela?
//   tela.mexer(id)           -> mexe na linha (o valor é o `para` da tabela)
//   tela.gravado(ajuste)     -> o que a API recebeu (chamadas, valor, corpo)
//
// Nos próximos PRs (casca, grupos, salvar sozinho) troca-se SÓ este arquivo:
// como montar a tela e como localizar cada linha. A tabela (ajustes.ts) e o
// teste ficam iguais. Hoje monta os componentes soltos: PdvSettingsCard
// (que traz CardFeeSection, CardPriceSection, CondicionalNasPoliticas,
// ValeTrocaPrazoCampo, ImpressaoNesteAparelho, FrenteDaLoja e
// WarrantyTermsEditor), useConfigProfile (por um harness) e SecaoEmails.
//
// A API é mockada no nível dos serviços (pdvSettingsApi.save, companiesApi.
// updateProfile, emailsApi.salvar, request do /segment): a fila real do
// useSalvarPdvSettings roda.
// ============================================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AJUSTES, type Ajuste, type PerfilId } from "./ajustes";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
// A gaveta usa Modal; no teste ela só precisa mostrar o conteúdo quando aberta.
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null) }));
jest.mock("expo-router", () => {
  const R = require("react");
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
    useFocusEffect: (cb: any) => R.useEffect(() => cb(), [cb]),
  };
});

let mockAuth: any = {};
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth);
  useAuthStore.getState = () => mockAuth;
  return { useAuthStore };
});
let mockVisiveis = new Set<string>();
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockVisiveis }));
let mockAcessoCondicional = true;
jest.mock("@/hooks/useAbaCondicionais", () => ({ useCondicionalAcesso: () => ({ visivel: mockAcessoCondicional }) }));

const mockPdvGet = jest.fn();
const mockPdvSave = jest.fn();
const mockGetProfile = jest.fn();
const mockUpdateProfile = jest.fn();
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({
  request: (...a: any[]) => mockRequest(...a),
  pdvSettingsApi: { get: (...a: any[]) => mockPdvGet(...a), save: (...a: any[]) => mockPdvSave(...a) },
  companiesApi: {
    products: jest.fn(() => Promise.resolve({ products: [] })),
    getProfile: (...a: any[]) => mockGetProfile(...a),
    updateProfile: (...a: any[]) => mockUpdateProfile(...a),
  },
}));
// O editor da garantia grava pelo authApi direto (PUT parcial, fora da fila).
jest.mock("@/services/authApi", () => ({
  pdvSettingsApi: { get: (...a: any[]) => mockPdvGet(...a), save: (...a: any[]) => mockPdvSave(...a) },
}));
jest.mock("@/services/warrantiesApi", () => ({
  warrantiesApi: { terms: jest.fn(() => Promise.resolve({ terms: "", default_terms: "Modelo padrão da Aura." })) },
}));
const mockEmailsSalvar = jest.fn();
const mockEmailsGet = jest.fn();
jest.mock("@/services/emailsApi", () => ({
  emailsApi: {
    get: (...a: any[]) => mockEmailsGet(...a),
    salvar: (...a: any[]) => mockEmailsSalvar(...a),
    ultimos: jest.fn(() => Promise.resolve({ dias: 30, webhook_ligado: false, emails: [] })),
    adicionarEndereco: jest.fn(), removerEndereco: jest.fn(), enviarAgora: jest.fn(),
  },
}));

import { TelaDosBlocos as PdvSettingsCard } from "@/__tests__/configuracoes/telaDosBlocos";
import { SecaoEmails } from "@/components/screens/configuracoes/EmailsSection";
import { useConfigProfile } from "@/components/screens/configuracoes/useConfigProfile";

// ── Perfis ──────────────────────────────────────────────────────────────────

export const LOJA_ID = "loja-teste-1";
const OUTRO_EMAIL = "outro@exemplo.com.br";
const EMAIL_DONO = "dona@exemplo.com.br";

type Perfil = {
  isStaff: boolean;
  memberRole: string;
  vertical: string | null;
  acessoCondicional: boolean;
  lojaOnline: boolean;
  pdv: Record<string, unknown>;
};
const PERFIS: Record<PerfilId, Perfil> = {
  dono:           { isStaff: false, memberRole: "owner",       vertical: null,   acessoCondicional: true,  lojaOnline: true,  pdv: {} },
  funcionario:    { isStaff: false, memberRole: "funcionario", vertical: null,   acessoCondicional: true,  lojaOnline: true,  pdv: {} },
  equipeAura:     { isStaff: true,  memberRole: "owner",       vertical: null,   acessoCondicional: true,  lojaOnline: true,  pdv: {} },
  food:           { isStaff: false, memberRole: "owner",       vertical: "food", acessoCondicional: true,  lojaOnline: true,  pdv: {} },
  otica:          { isStaff: false, memberRole: "owner",       vertical: null,   acessoCondicional: true,  lojaOnline: true,  pdv: { otica_enabled: true } },
  materiais:      { isStaff: false, memberRole: "owner",       vertical: null,   acessoCondicional: true,  lojaOnline: true,  pdv: { matcon_enabled: true } },
  semCondicional: { isStaff: false, memberRole: "owner",       vertical: null,   acessoCondicional: false, lojaOnline: true,  pdv: {} },
  semLojaOnline:  { isStaff: false, memberRole: "owner",       vertical: null,   acessoCondicional: true,  lojaOnline: false, pdv: {} },
};

// ── Utilidades ──────────────────────────────────────────────────────────────

type Inst = renderer.ReactTestInstance;

async function flush(vezes = 6) {
  for (let i = 0; i < vezes; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}
function plano(no: any): string {
  if (no == null || no === false) return "";
  if (typeof no === "string") return no;
  if (typeof no === "number") return String(no);
  if (Array.isArray(no)) return no.map(plano).join("");
  return plano(no.children);
}
function porId(tree: renderer.ReactTestRenderer, id: string): Inst | null {
  const r = tree.root.findAllByProps({ testID: id }, { deep: false });
  return r.length ? r[0] : null;
}
function getPath(obj: any, caminho: string): unknown {
  return caminho.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj: any, caminho: string, valor: unknown) {
  const ks = caminho.split(".");
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] = o[ks[i]] || {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = valor;
}
function aninhar(caminho: string, valor: unknown): any {
  const out: any = {};
  setPath(out, caminho, valor);
  return out;
}
/** Linha (ancestral mais baixo) do texto exato `rotulo` que contém um controle. */
function controleDaLinha(tree: renderer.ReactTestRenderer, rotulo: string, prop: "onValueChange" | "onChangeText"): Inst | null {
  const textos = tree.root.findAll((n) => typeof n.type !== "string" && typeof n.props.children === "string" && n.props.children === rotulo);
  if (!textos.length) return null;
  let p: Inst | null = textos[0].parent;
  while (p) {
    const achados = p.findAll((n) => typeof (n.props as any)[prop] === "function");
    if (achados.length) return achados[0];
    p = p.parent;
  }
  return null;
}

// ── Estado de e-mails ───────────────────────────────────────────────────────

const BLOCOS = ["vendas", "mais_vendidos", "pagamentos_estoque", "crediario", "equipe_margem", "clientes", "loja_online"];
function estadoEmails(ajuste?: Ajuste) {
  const estado: any = {
    remetente: "contato@getaura.com.br",
    plano: "negocio",
    sempre_enviamos: ["cobranca", "seguranca"],
    blocos: BLOCOS,
    blocos_do_plano: BLOCOS,
    enderecos: [
      { id: null, email: EMAIL_DONO, principal: true, confirmado: true, confirmado_em: null, confirmacao_enviada_em: null },
      { id: "end-2", email: OUTRO_EMAIL, principal: false, confirmado: true, confirmado_em: null, confirmacao_enviada_em: null },
    ],
    preferencias: {
      relatorio: { ligado: true, explicito: false, dia: 1, hora: 8, versao: "completa", blocos: BLOCOS, destinatarios: null, destinatarios_efetivos: [EMAIL_DONO, OUTRO_EMAIL] },
      fechamento_mes: { ligado: true, explicito: false },
      ajuda: { ligado: true, explicito: false },
      acompanhamento: { ligado: true, explicito: false },
      novidades: { ligado: true, explicito: false },
      pedido_loja: { ligado: true, explicito: false, pedido_destino: "equipe", destinatarios: null, destinatarios_efetivos: [EMAIL_DONO], pedido_destino_escolhido: false },
    },
    limites: { enderecos_extras: 5, relatorio_agora_por_dia: 3 },
  };
  if (ajuste && ajuste.via === "emails" && ajuste.campo !== "relatorio.destinatarios") {
    setPath(estado.preferencias, ajuste.campo, ajuste.de);
  }
  return estado;
}

// ── A tela montada ──────────────────────────────────────────────────────────

export type Gravacao = { chamadas: number; valor: unknown; corpo: any };

export type Tela = {
  perfil: PerfilId;
  /** O que o GET de pdv_settings devolveu na abertura. */
  semente: Record<string, any>;
  existe(id: string): boolean;
  mexer(id: string): Promise<void>;
  gravado(a: Ajuste): Gravacao;
  /** Todos os corpos de PUT em pdv_settings, na ordem. */
  puts(): any[];
  texto(): string;
  temTexto(trecho: string): boolean;
  desmontar(): Promise<void>;
};

type Contexto = { tree: renderer.ReactTestRenderer; a: Ajuste; h: { perfil: any }; perfilId: PerfilId };
type Loc = { existe(c: Contexto): boolean; mexer(c: Contexto): Promise<void> };

const tocar = (n: Inst) => act(async () => { n.props.onPress(); });
const ligar = (n: Inst, v: any) => act(async () => { n.props.onValueChange(v); });
const digitar = (n: Inst, t: string) => act(async () => { n.props.onChangeText(t); });
const sair = (n: Inst) => act(async () => { n.props.onBlur(); });
function acha(c: Contexto, id: string): Inst {
  const n = porId(c.tree, id);
  if (!n) throw new Error("testID não encontrado: " + id);
  return n;
}

const interruptorId = (id: string): Loc => ({
  existe: (c) => !!porId(c.tree, id),
  mexer: async (c) => { await ligar(acha(c, id), c.a.para); await flush(); },
});
const interruptorRotulo = (rotulo: string): Loc => ({
  existe: (c) => !!controleDaLinha(c.tree, rotulo, "onValueChange"),
  mexer: async (c) => { await ligar(controleDaLinha(c.tree, rotulo, "onValueChange")!, c.a.para); await flush(); },
});
const opcaoId = (id: (c: Contexto) => string): Loc => ({
  existe: (c) => !!porId(c.tree, id(c)),
  mexer: async (c) => { await tocar(acha(c, id(c))); await flush(); },
});
/** Campo de número: digita, sai do campo (blur), grava. */
const numeroId = (id: string, texto: (v: any) => string): Loc => ({
  existe: (c) => !!porId(c.tree, id),
  mexer: async (c) => {
    await digitar(acha(c, id), texto(c.a.para));
    await sair(acha(c, id)); // reachado depois do render: pega o onBlur novo
    await flush();
  },
});
const virgula = (v: any) => String(v).replace(".", ",");
// PR C (salvar sozinho): cada campo do perfil vai sozinho no PUT (salvarCampo), com o mesmo campo e o mesmo valor da tabela.
const perfilCampo = (): Loc => ({
  existe: (c) => !!c.h.perfil,
  mexer: async (c) => {
    await act(async () => { await c.h.perfil.salvarCampo(c.a.campo, c.a.para); });
    await flush();
  },
});
const emailsAlternar = (id: string): Loc => ({
  existe: (c) => !!porId(c.tree, id),
  mexer: async (c) => { await ligar(acha(c, id), c.a.para); await flush(); },
});

const LOCALIZADORES: Record<string, Loc> = {
  // Sua loja
  "loja.logo": {
    existe: (c) => !!c.h.perfil,
    mexer: async (c) => { await act(async () => { await c.h.perfil.saveLogoUrl(c.a.para); }); await flush(); },
  },
  "loja.nome": perfilCampo(),
  "loja.endereco": perfilCampo(),
  "loja.email": perfilCampo(),
  "loja.telefone": perfilCampo(),
  "loja.frente": {
    existe: (c) => !!porId(c.tree, "pdv-settings-frente-trocar"),
    mexer: async (c) => {
      await tocar(acha(c, "pdv-settings-frente-trocar"));
      await tocar(acha(c, "pdv-settings-frente-opcao-" + c.a.para));
      await tocar(acha(c, "pdv-settings-frente-salvar"));
      await tocar(acha(c, "pdv-settings-frente-confirmar"));
      await flush();
    },
  },

  // Caixa e vendas
  "caixa.exigir_cliente": interruptorRotulo("Identificar a cliente"),
  "caixa.exigir_vendedor": interruptorRotulo("Identificar a vendedora"),
  "caixa.modulo_caixa": interruptorRotulo("Abrir e fechar o caixa por turno"),
  "caixa.troco": interruptorRotulo("Calculadora de troco"),
  "caixa.vender_sem_estoque": interruptorId("toggle-vender-sem-estoque"),
  "caixa.vale_troca": interruptorId("toggle-vale-troca"),
  "caixa.vale_troca_prazo": opcaoId((c) => "vale-troca-prazo-atalho-" + c.a.para),
  "caixa.vale_troca_prazo_livre": numeroId("vale-troca-prazo-livre", (v) => String(v)),
  "caixa.vale_presente": interruptorId("toggle-vale-presente"),
  "caixa.vale_presente_validade": opcaoId((c) => "vale-presente-validade-" + c.a.para),
  "caixa.vale_presente_validade_livre": numeroId("vale-presente-validade-livre", (v) => String(v)),
  "caixa.food_nfce": interruptorRotulo("Emitir NFC-e ao fechar mesa"),
  "caixa.food_comanda_print": interruptorRotulo("Imprimir comanda automaticamente"),
  "caixa.food_taxa_servico": {
    existe: (c) => !!controleDaLinha(c.tree, "Taxa de serviço padrão", "onChangeText"),
    mexer: async (c) => {
      await digitar(controleDaLinha(c.tree, "Taxa de serviço padrão", "onChangeText")!, String(c.a.para));
      await sair(controleDaLinha(c.tree, "Taxa de serviço padrão", "onChangeText")!);
      await flush();
    },
  },
  "caixa.taxa_maquininha": interruptorRotulo("Taxa da maquininha"),
  "caixa.taxa_credito": numeroId("card-fee-credit", virgula),
  "caixa.taxa_debito": numeroId("card-fee-debit", virgula),
  "caixa.taxa_pix": numeroId("card-fee-pix", virgula),
  "caixa.cobro_cartao": interruptorId("pdv-settings-card-price"),
  "caixa.cobro_cartao_pct": numeroId("pdv-settings-card-price-pct", virgula),

  // Funções
  "funcoes.crediario": interruptorRotulo("Crediário"),
  "funcoes.condicional": interruptorId("toggle-condicional"),
  "funcoes.condicional_termos": {
    existe: (c) => !!porId(c.tree, "politica-condicional-editar"),
    mexer: async (c) => {
      await tocar(acha(c, "politica-condicional-editar"));
      await digitar(acha(c, "politica-condicional-campo"), String(c.a.para));
      await tocar(acha(c, "politica-condicional-salvar"));
      await flush();
    },
  },
  "funcoes.frete": interruptorId("toggle-frete"),
  "funcoes.comanda": interruptorId("toggle-comandas"),
  "funcoes.os": interruptorId("pdv-settings-os"),
  "funcoes.garantia": {
    existe: (c) => !!porId(c.tree, "warranty-terms-open"),
    mexer: async (c) => {
      await tocar(acha(c, "warranty-terms-open"));
      await flush();
      await digitar(acha(c, "warranty-terms-input"), String(c.a.para));
      await tocar(acha(c, "warranty-terms-save"));
      await flush();
    },
  },
  "funcoes.otica": interruptorId("pdv-settings-otica"),
  "funcoes.matcon": interruptorId("pdv-settings-matcon"),

  // Impressão
  "impressao.cupom_automatico": interruptorId("toggle-imprimir-cupom-auto"),
  "impressao.neste_aparelho": opcaoId((c) => "impressao-aparelho-" + c.a.para),
  "impressao.desenho_editorial": opcaoId((c) => "desenho-etiqueta-" + c.a.para),
  "impressao.desenho_classico": opcaoId((c) => "desenho-etiqueta-" + c.a.para),

  // E-mails e avisos
  "avisos.relatorio_ligado": emailsAlternar("emails-relatorio"),
  "avisos.relatorio_dia": opcaoId((c) => "emails-dia-" + c.a.para),
  "avisos.relatorio_hora": opcaoId((c) => "emails-hora-" + c.a.para),
  // Desmarca o 2º e-mail: sobra só o da dona.
  "avisos.relatorio_destinatarios": opcaoId(() => "emails-destinatario-" + OUTRO_EMAIL),
  // Desmarca o bloco que a tabela tira ("equipe_margem").
  "avisos.relatorio_blocos": opcaoId(() => "emails-bloco-equipe_margem"),
  "avisos.fechamento_mes": emailsAlternar("emails-fechamento"),
  "avisos.ajuda": emailsAlternar("emails-ajuda"),
  "avisos.acompanhamento": emailsAlternar("emails-acompanhamento"),
  "avisos.novidades": emailsAlternar("emails-novidades"),
  "avisos.pedido_ligado": emailsAlternar("emails-pedido"),
  "avisos.pedido_destino": opcaoId((c) => "emails-pedido-" + c.a.para),
};

// ── Montagem ────────────────────────────────────────────────────────────────

export async function montar(perfilId: PerfilId, ajuste?: Ajuste, sementeExtra: Record<string, any> = {}): Promise<Tela> {
  const perfil = PERFIS[perfilId];
  [mockPdvGet, mockPdvSave, mockGetProfile, mockUpdateProfile, mockRequest, mockEmailsGet, mockEmailsSalvar].forEach((m) => m.mockReset());
  localStorage.clear();

  const semente: Record<string, any> = { ...perfil.pdv, ...((ajuste && ajuste.pre) || {}), ...sementeExtra };
  if (ajuste && ajuste.via === "pdv") semente[ajuste.campo] = ajuste.de;

  mockAuth = {
    token: "t", isStaff: perfil.isStaff, isDemo: false, isHydrated: true, consolidatedView: false,
    user: { id: "u1", email: EMAIL_DONO, name: "Dona Exemplo" },
    company: { id: LOJA_ID, name: "Loja Exemplo", trade_name: "Loja Exemplo", plan: "negocio", segment: "varejo", member_role: perfil.memberRole, vertical_active: perfil.vertical },
    companyLogo: null, setCompanyLogo: jest.fn(), updateCompany: jest.fn(),
    loadCompanies: jest.fn(() => Promise.resolve()), refreshMe: jest.fn(() => Promise.resolve()),
  };
  mockVisiveis = new Set(perfil.lojaOnline ? ["configuracoes", "canal"] : ["configuracoes"]);
  mockAcessoCondicional = perfil.acessoCondicional;

  // "Servidor" de pdv_settings: o PUT devolve o corpo (o backend faz merge).
  mockPdvGet.mockResolvedValue({ settings: semente });
  mockPdvSave.mockImplementation(async (_id: string, corpo: any) => ({ settings: corpo }));
  // Perfil da loja: o GET traz os valores de "de" das linhas de perfil.
  const base: any = { id: LOJA_ID, name: "Loja Exemplo", trade_name: "Loja Exemplo", email: EMAIL_DONO, phone: "(11) 99999-0000", address: "Rua Exemplo, 100", cnpj: "" };
  if (ajuste && ajuste.via === "perfil" && ajuste.de !== "") base[ajuste.campo] = ajuste.de;
  mockGetProfile.mockResolvedValue(base);
  mockUpdateProfile.mockImplementation(async (_id: string, corpo: any) => ({ ...base, ...corpo, updated: true }));
  mockEmailsGet.mockImplementation(async () => estadoEmails(ajuste));
  mockEmailsSalvar.mockImplementation(async () => estadoEmails(ajuste));
  mockRequest.mockImplementation(async (path: string, opts?: any) => {
    if (/\/digital-channel$/.test(path)) return { exists: true, is_published: true };
    if (/\/segment$/.test(path)) return { segment: opts && opts.body && opts.body.segment, vertical_active: null };
    return {};
  });

  const h: { perfil: any } = { perfil: null };
  function ColheOPerfil() { h.perfil = useConfigProfile(); return null; }

  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(
      <QueryClientProvider client={qc}>
        <ColheOPerfil />
        <PdvSettingsCard />
        <SecaoEmails />
      </QueryClientProvider>,
    );
  });
  await flush();

  const c = (id: string): Contexto => {
    const a = AJUSTES.find((x) => x.id === id);
    if (!a) throw new Error("ajuste fora da tabela: " + id);
    return { tree, a, h, perfilId };
  };

  return {
    perfil: perfilId,
    semente,
    existe: (id) => LOCALIZADORES[id].existe(c(id)),
    mexer: (id) => LOCALIZADORES[id].mexer(c(id)),
    gravado(a) {
      if (a.via === "pdv") {
        const calls = mockPdvSave.mock.calls;
        const corpo = calls.length ? calls[calls.length - 1][1] : undefined;
        return { chamadas: calls.length, valor: corpo ? corpo[a.campo] : undefined, corpo };
      }
      if (a.via === "perfil") {
        const calls = mockUpdateProfile.mock.calls;
        const corpo = calls.length ? calls[calls.length - 1][1] : undefined;
        return { chamadas: calls.length, valor: corpo ? corpo[a.campo] : undefined, corpo };
      }
      if (a.via === "emails") {
        const calls = mockEmailsSalvar.mock.calls;
        const corpo = calls.length ? calls[calls.length - 1][1] : undefined;
        return { chamadas: calls.length, valor: corpo ? getPath(corpo, a.campo) : undefined, corpo };
      }
      if (a.via === "segmento") {
        const calls = mockRequest.mock.calls.filter((x) => /\/segment$/.test(x[0]) && x[1] && x[1].method === "PATCH");
        const corpo = calls.length ? calls[calls.length - 1][1].body : undefined;
        return { chamadas: calls.length, valor: corpo ? corpo[a.campo] : undefined, corpo };
      }
      const v = localStorage.getItem(a.campo);
      return { chamadas: v === null ? 0 : 1, valor: v, corpo: v };
    },
    puts: () => mockPdvSave.mock.calls.map((x) => x[1]),
    texto: () => plano(tree.toJSON()),
    temTexto: (t) => plano(tree.toJSON()).indexOf(t) >= 0,
    desmontar: async () => { await act(async () => { tree.unmount(); }); },
  };
}

/** Para o teste das duas mudanças seguidas: PUTs que ficam no ar até soltar. */
export function segurarOsPuts() {
  const noAr: Array<() => void> = [];
  mockPdvSave.mockImplementation((_id: string, corpo: any) => new Promise((resolve) => {
    noAr.push(() => resolve({ settings: corpo }));
  }));
  return {
    get noAr() { return noAr.length; },
    async soltarTodos() {
      for (let i = 0; i < 20 && noAr.length; i++) {
        const p = noAr.shift()!;
        await act(async () => { p(); });
        await flush(3);
      }
    },
  };
}

/** Corpo esperado no PUT de e-mails: o campo pontuado aninhado. */
export const corpoDeEmails = (campo: string, valor: unknown) => aninhar(campo, valor);
