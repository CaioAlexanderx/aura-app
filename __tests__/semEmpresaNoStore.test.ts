// ============================================================
// QA 28/11/2026 (2x, conta com 21 empresas): a tela ficou em "Sem empresa ·
// Plano —", usuário "—", e só voltou com reload. (1) depois de trocar do
// consolidado para uma loja; (2) ao abrir /vendas depois de um tempo parado.
// Causa: /me sem resposta deixava o estado sem user/company e a única nova
// tentativa (um refreshMe aos 4 s) não se repetia. Aqui: o store nunca fica
// vazio quando a pessoa tem empresa.
// ============================================================
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
const mockMe = jest.fn();
const mockRenovar = jest.fn();
const mockSwitch = jest.fn();
jest.mock("@/services/api", () => ({
  authApi: { me: (...a: any[]) => mockMe(...a) },
  renovarToken: (...a: any[]) => mockRenovar(...a),
  encerrarSessaoNoServidor: jest.fn(),
  setTokenGetter: jest.fn(),
  setOnUnauthorized: jest.fn(),
}));
jest.mock("@/services/multicnpj", () => ({
  authMulticnpjApi: {
    companies: jest.fn(() => Promise.resolve({ companies: [] })),
    switchCompany: (...a: any[]) => mockSwitch(...a),
  },
  userCompaniesApi: {},
}));

import { useAuthStore, __zerarControleDoMe, ESPERAS_DO_ME_VAZIO_MS } from "@/stores/auth";

const erro = (status: number) => Object.assign(new Error("x"), { status });
const jwtDe = (id: string, t: string) => "h." + btoa(JSON.stringify({ id })) + "." + t;
const TK_ALL = jwtDe("u1", "all");
const TK_LOJA = jwtDe("u1", "loja");
const TK_NOVO = jwtDe("u1", "novo");
const USER = { id: "u1", name: "Ana", email: "ana@exemplo.com", email_verified: true };
const ME_LOJA = { user: USER, company: { id: "c7", name: "Loja 7", plan: "negocio" }, consolidated_view: false, company_count: 21 };
const ME_ALL = { user: USER, company: null, consolidated_view: true, company_count: 21 };
const vazio = (s: any) => !s.user || (!s.consolidatedView && !s.company);

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, "warn").mockImplementation(() => {});
  mockMe.mockReset(); mockRenovar.mockReset(); mockSwitch.mockReset();
  __zerarControleDoMe();
  window.localStorage.clear();
  useAuthStore.setState({
    token: null, refreshToken: null, isHydrated: false, company: null, user: null,
    consolidatedView: false, switching: false, availableCompanies: [],
  } as any);
});
afterEach(() => { __zerarControleDoMe(); jest.useRealTimers(); jest.restoreAllMocks(); });

test("troca a partir do consolidado: nada é trocado antes da resposta e a volta sem /me se refaz sozinha", async () => {
  useAuthStore.setState({ token: TK_ALL, user: USER, company: null, consolidatedView: true, isHydrated: true } as any);
  let responde!: (v: any) => void;
  mockSwitch.mockImplementation(() => new Promise((r) => { responde = r; }));

  const troca = useAuthStore.getState().switchCompany("c7");
  // no meio: "carregando", com o estado de antes intacto (nunca vazio)
  expect(useAuthStore.getState().switching).toBe(true);
  expect(useAuthStore.getState().token).toBe(TK_ALL);
  expect(useAuthStore.getState().consolidatedView).toBe(true);

  responde({ token: TK_LOJA, consolidated_view: false, current_company: { id: "c7", name: "Loja 7", plan: "negocio", trial_active: false } });
  await troca;
  expect(useAuthStore.getState().company).toMatchObject({ id: "c7" });
  expect(useAuthStore.getState().switching).toBe(false);

  // A página recarrega (hydrate) e o /me de quem tem 21 empresas estoura.
  window.localStorage.setItem("aura_token", TK_LOJA);
  useAuthStore.setState({ token: null, company: null, user: null, consolidatedView: false, isHydrated: false } as any);
  mockMe.mockRejectedValueOnce(erro(504)).mockRejectedValueOnce(erro(504)).mockRejectedValueOnce(erro(504));
  mockMe.mockResolvedValue(ME_LOJA);
  const h = useAuthStore.getState().hydrate();
  await jest.advanceTimersByTimeAsync(2000);
  await h;
  expect(vazio(useAuthStore.getState())).toBe(true); // abriu sem resposta (transitório)

  await jest.advanceTimersByTimeAsync(60_000); // as novas tentativas rodam sozinhas
  const s = useAuthStore.getState();
  expect(s.company).toMatchObject({ id: "c7" });
  expect(s.user).toMatchObject({ id: "u1" });
  expect(vazio(s)).toBe(false);
});

test("resposta inválida da troca não grava token novo e não mexe no estado", async () => {
  useAuthStore.setState({ token: TK_ALL, user: USER, company: null, consolidatedView: true } as any);
  window.localStorage.setItem("aura_token", TK_ALL);
  mockSwitch.mockResolvedValue({ token: TK_LOJA, consolidated_view: false, current_company: null });
  await expect(useAuthStore.getState().switchCompany("c7")).rejects.toThrow();
  expect(window.localStorage.getItem("aura_token")).toBe(TK_ALL);
  expect(useAuthStore.getState()).toMatchObject({ token: TK_ALL, consolidatedView: true, switching: false });
});

test("ocioso: 401 + refresh sem rede mantém a empresa e o usuário", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: USER, company: ME_LOJA.company, isHydrated: true } as any);
  mockMe.mockRejectedValueOnce(erro(401));
  mockRenovar.mockResolvedValueOnce({ status: "network_error" });
  await useAuthStore.getState().refreshMe({ forcar: true });
  expect(useAuthStore.getState().company).toMatchObject({ id: "c7" });
  expect(useAuthStore.getState().user).toMatchObject({ id: "u1" });
});

test("ocioso, tela já vazia: 401 + refresh sem rede tenta de novo até voltar", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: null, company: null, isHydrated: true } as any);
  mockMe.mockRejectedValueOnce(erro(401));
  mockRenovar.mockResolvedValueOnce({ status: "network_error" });
  await useAuthStore.getState().refreshMe({ forcar: true });
  expect(vazio(useAuthStore.getState())).toBe(true);

  mockMe.mockImplementation((tk: string) => (tk === TK_LOJA ? Promise.reject(erro(401)) : Promise.resolve(ME_LOJA)));
  mockRenovar.mockResolvedValue({ status: "ok", token: TK_NOVO });
  await jest.advanceTimersByTimeAsync(5000);
  const s = useAuthStore.getState();
  expect(s.company).toMatchObject({ id: "c7" });
  expect(vazio(s)).toBe(false);
});

test("200 sem empresa (acesso revogado) é a verdade: limpa a tela e não fica tentando", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: USER, company: ME_LOJA.company, isHydrated: true } as any);
  mockMe.mockResolvedValue({ user: USER, company: null, consolidated_view: false, company_count: 0 });
  await useAuthStore.getState().refreshMe({ forcar: true });
  expect(useAuthStore.getState().company).toBeNull();
  await jest.advanceTimersByTimeAsync(120_000);
  expect(mockMe).toHaveBeenCalledTimes(1);
});

test("200 com outra empresa troca a da tela", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: USER, company: ME_LOJA.company, isHydrated: true } as any);
  mockMe.mockResolvedValue({ ...ME_LOJA, company: { id: "c9", name: "Loja 9", plan: "negocio" } });
  await useAuthStore.getState().refreshMe({ forcar: true });
  expect(useAuthStore.getState().company).toMatchObject({ id: "c9" });
});

test("401 com refresh inválido desloga e não agenda retry", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: USER, company: ME_LOJA.company, isHydrated: true } as any);
  mockMe.mockRejectedValue(erro(401));
  mockRenovar.mockResolvedValue({ status: "invalid" });
  await useAuthStore.getState().refreshMe({ forcar: true });
  expect(useAuthStore.getState().token).toBeNull();
  await jest.advanceTimersByTimeAsync(120_000);
  expect(mockMe).toHaveBeenCalledTimes(1);
});

test("404 do /me desloga e não agenda retry", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: USER, company: ME_LOJA.company, isHydrated: true } as any);
  mockMe.mockRejectedValue(erro(404));
  await useAuthStore.getState().refreshMe({ forcar: true });
  expect(useAuthStore.getState().token).toBeNull();
  await jest.advanceTimersByTimeAsync(120_000);
  expect(mockMe).toHaveBeenCalledTimes(1);
});

test("limite: no máximo 8 novas tentativas com a tela vazia", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: null, company: null, isHydrated: true } as any);
  mockMe.mockRejectedValue(erro(504));
  await useAuthStore.getState().refreshMe({ forcar: true });
  await jest.advanceTimersByTimeAsync(600_000);
  expect(mockMe.mock.calls.length).toBe(1 + ESPERAS_DO_ME_VAZIO_MS.length);
});

test("logout cancela a nova tentativa pendente", async () => {
  useAuthStore.setState({ token: TK_LOJA, refreshToken: "r", user: null, company: null, isHydrated: true } as any);
  mockMe.mockRejectedValue(erro(504));
  await useAuthStore.getState().refreshMe({ forcar: true });
  await useAuthStore.getState().logout({ manterVendaGuardada: true });
  await jest.advanceTimersByTimeAsync(120_000);
  expect(mockMe).toHaveBeenCalledTimes(1);
});

test("corrida: /me do token antigo que volta depois da troca é descartado", async () => {
  useAuthStore.setState({ token: TK_ALL, user: USER, company: null, consolidatedView: true, isHydrated: true } as any);
  let velho!: (v: any) => void;
  mockMe.mockImplementation(() => new Promise((r) => { velho = r; }));
  const p = useAuthStore.getState().refreshMe({ forcar: true });
  // a troca de empresa termina enquanto o /me do consolidado ainda voa
  useAuthStore.setState({ token: TK_LOJA, company: ME_LOJA.company, consolidatedView: false } as any);
  velho(ME_ALL);
  await p;
  expect(useAuthStore.getState().company).toMatchObject({ id: "c7" });
  expect(useAuthStore.getState().consolidatedView).toBe(false);
});

test("descarte de /me de token antigo com a tela vazia agenda nova tentativa", async () => {
  useAuthStore.setState({ token: TK_ALL, user: null, company: null, consolidatedView: false, isHydrated: true } as any);
  let velho!: (v: any) => void;
  mockMe.mockImplementationOnce(() => new Promise((r) => { velho = r; }));
  mockMe.mockResolvedValue(ME_LOJA);
  const p = useAuthStore.getState().refreshMe({ forcar: true });
  useAuthStore.setState({ token: TK_LOJA } as any); // trocou de token e o estado segue vazio
  velho(ME_ALL);
  await p;
  expect(vazio(useAuthStore.getState())).toBe(true);
  await jest.advanceTimersByTimeAsync(5000);
  expect(useAuthStore.getState().company).toMatchObject({ id: "c7" });
});
