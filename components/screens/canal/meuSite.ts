// ============================================================
// Canal digital · aba Meu Site — as regras puras do formulário
//
// Saíram da tela para serem testadas: o QA de 26/09 achou campo apagado
// que não apagava, desconto do Pix que mostrava 35 depois de o servidor
// gravar 30 e o teclado numérico abrindo para chave Pix de e-mail.
// ============================================================
import { maskPhone } from "@/utils/masks";

export type TipoDaChavePix = "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "RANDOM";

/**
 * Formas de pagar na entrega (tq-44, 29/10/2026). Com pelo menos uma
 * marcada, o pedido de pagar na entrega chega para a lojista aceitar (com
 * o tempo de preparo) e só então baixa o estoque e entra no Financeiro
 * como a receber. Sem nenhuma, fica como sempre foi.
 */
export type FormaNaEntrega = "cash" | "card" | "pix";
export const FORMAS_NA_ENTREGA: { valor: FormaNaEntrega; rotulo: string }[] = [
  { valor: "cash", rotulo: "Dinheiro, com troco" },
  { valor: "card", rotulo: "Cartão na máquina" },
  { valor: "pix", rotulo: "Pix na hora" },
];

/** A lista do servidor (ou qualquer coisa) como formas válidas, na ordem da tela. */
export function lerFormasNaEntrega(bruto: unknown): FormaNaEntrega[] {
  const lista = Array.isArray(bruto) ? bruto.map((x) => String(x)) : [];
  return FORMAS_NA_ENTREGA.map((f) => f.valor).filter((v) => lista.includes(v));
}

/** Marca ou desmarca uma forma, mantendo a ordem da tela. */
export function alternarFormaNaEntrega(atuais: FormaNaEntrega[], forma: FormaNaEntrega): FormaNaEntrega[] {
  const tem = atuais.includes(forma);
  return lerFormasNaEntrega(tem ? atuais.filter((f) => f !== forma) : [...atuais, forma]);
}

/** O que a lojista vê e edita na aba — texto como está no campo. */
export type FormDoMeuSite = {
  siteName: string;
  tagline: string;
  description: string;
  phone: string;
  whatsapp: string;
  instagram: string;
  tiktok: string;
  facebook: string;
  address: string;
  color: string;
  published: boolean;
  pixKey: string;
  pixKeyType: TipoDaChavePix;
  pixHolderName: string;
  pixHolderCity: string;
  payOnDelivery: boolean;
  payOnDeliveryMethods: FormaNaEntrega[];
  cardEnabled: boolean;
  parcelas: number | null;
  politica: string;
  pixPct: string;
  /** "Pedir confirmação de 18 anos". Sem valor: o servidor não oferece a chave a esta loja. */
  pedir18?: boolean;
  /** Foi a lojista quem escolheu (e não a frente da loja). */
  pedir18Escolhida?: boolean;
  /** A frente da loja já pede sozinha (Adega e bar). */
  pedir18DaFrente?: boolean;
};

/**
 * As chaves de TEXTO que o formulário manda. Todas vão SEMPRE no corpo do
 * PUT: o backend (PR paralelo) passa a tratar "chave presente com null"
 * como "apagar" e "chave ausente" como "não mexer". Se uma delas faltasse,
 * apagar o campo e salvar deixaria o texto antigo na loja.
 */
export const CHAVES_DE_TEXTO = [
  "site_name", "tagline", "description", "phone", "whatsapp",
  "instagram", "tiktok", "facebook", "address",
  "pix_key", "pix_holder_name", "pix_holder_city", "politica_troca",
] as const;

/** Teto do desconto no Pix — o mesmo do servidor (migration 309). */
export const PIX_PCT_MAX = 30;

/**
 * O desconto digitado, como número. Aceita vírgula ("7,5"), apara entre
 * 0 e 30 e arredonda em duas casas — a mesma trava do servidor, para a
 * tela não prometer um valor que não vai ser gravado.
 */
export function lerPct(texto: string | number | null | undefined): number {
  const n = Number(String(texto ?? "").trim().replace(",", "."));
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(PIX_PCT_MAX, Math.max(0, n)) * 100) / 100;
}

/** O desconto como a lojista lê: "7,5", "30", "0". */
export function formatarPct(valor: string | number | null | undefined): string {
  const n = lerPct(valor);
  return String(n).replace(".", ",");
}

/** O formulário a partir do GET. `nomeDaEmpresa` preenche o nome vazio. */
export function formDoMeuSite(config: any, nomeDaEmpresa?: string | null): FormDoMeuSite {
  const c = config || {};
  return {
    siteName: c.site_name || nomeDaEmpresa || "",
    tagline: c.tagline || "",
    description: c.description || "",
    phone: maskPhone(c.phone || ""),
    whatsapp: maskPhone(c.whatsapp || ""),
    instagram: c.instagram || "",
    tiktok: c.tiktok || "",
    facebook: c.facebook || "",
    address: c.address || "",
    color: c.primary_color || "#7c3aed",
    published: c.is_published ?? false,
    pixKey: c.pix_key || "",
    pixKeyType: (c.pix_key_type as TipoDaChavePix) || "CPF",
    pixHolderName: c.pix_holder_name || "",
    pixHolderCity: c.pix_holder_city || "",
    payOnDelivery: c.pay_on_delivery_enabled === true,
    payOnDeliveryMethods: lerFormasNaEntrega(c.pay_on_delivery_methods),
    cardEnabled: c.card_enabled !== false,
    parcelas: c.card_max_installments ?? null,
    politica: c.politica_troca || "",
    pixPct: formatarPct(c.pix_discount_pct ?? 0),
    pedir18: typeof c.require_age_confirmation === "boolean" ? c.require_age_confirmation : undefined,
    pedir18Escolhida: c.require_age_confirmation_chosen === true,
    pedir18DaFrente: c.require_age_confirmation_from_segment === true,
  };
}

const MARCA_18 = 'O cliente marca "Tenho 18 anos ou mais." antes de fazer o pedido.';

/** A linha de apoio de "Pedir confirmação de 18 anos". */
export function ajudaDos18(ligada: boolean, escolhida: boolean, daFrente: boolean): string {
  if (ligada) return daFrente && !escolhida ? `Já vem ligada porque a sua loja é Adega e bar. ${MARCA_18}` : MARCA_18;
  return daFrente
    ? "Desligada. Vender bebida alcoólica para menores de 18 anos é proibido, e a conferência fica com a loja."
    : `Para loja que vende bebida alcoólica ou tabaco. ${MARCA_18}`;
}

/**
 * O corpo do PUT. Campo vazio vai como `null` (= apagar) e TODAS as
 * chaves de texto estão presentes, sempre — ver CHAVES_DE_TEXTO.
 */
export function corpoDoMeuSite(f: FormDoMeuSite, politicaPadrao = "") {
  const t = (v: string) => (v || "").trim() || null;
  const politica = (f.politica || "").trim();
  return {
    site_name: t(f.siteName),
    tagline: t(f.tagline),
    description: t(f.description),
    phone: t(f.phone),
    whatsapp: t(f.whatsapp),
    instagram: t(f.instagram),
    tiktok: t(f.tiktok),
    facebook: t(f.facebook),
    address: t(f.address),
    primary_color: f.color,
    is_published: f.published,
    pix_key: t(f.pixKey),
    pix_key_type: (f.pixKey || "").trim() ? f.pixKeyType : null,
    pix_holder_name: t(f.pixHolderName),
    pix_holder_city: t(f.pixHolderCity),
    pay_on_delivery_enabled: f.payOnDelivery,
    // Lista vazia: o servidor grava NULL e a loja fica no pagar na entrega
    // de sempre, sem aceite.
    pay_on_delivery_methods: lerFormasNaEntrega(f.payOnDeliveryMethods),
    card_enabled: f.cardEnabled,
    card_max_installments: f.parcelas,
    // Campo em branco volta ao padrao — e assim que ela desfaz uma edicao
    // sem ter que recopiar o texto de lugar nenhum. Texto igual ao padrao
    // tambem salva vazio: melhora do padrao continua chegando em quem
    // nunca escreveu nada proprio.
    politica_troca: politica && politica !== (politicaPadrao || "").trim() ? politica : null,
    pix_discount_pct: lerPct(f.pixPct),
  };
}

/**
 * A chave dos 18 anos só vai no corpo quando a lojista mexeu nela: mandar
 * sempre transformaria a regra da frente em escolha dela.
 */
export function escolhaDos18(atual: FormDoMeuSite, salvo: FormDoMeuSite): { require_age_confirmation?: boolean } {
  return atual.pedir18 === salvo.pedir18 ? {} : { require_age_confirmation: atual.pedir18 };
}

/** A tela tem alteração que ainda não foi para o servidor? */
export function meuSiteAlterado(atual: FormDoMeuSite, salvo: FormDoMeuSite, politicaPadrao = ""): boolean {
  return atual.pedir18 !== salvo.pedir18
    || JSON.stringify(corpoDoMeuSite(atual, politicaPadrao)) !== JSON.stringify(corpoDoMeuSite(salvo, politicaPadrao));
}

/**
 * O teclado do campo "Chave". Antes era numérico para todo tipo: quem
 * tinha chave de e-mail não achava o @ no celular.
 *
 * QA da rodada 2 (28/09/2026): o #981 (só o `tipo` decidia o teclado)
 * continuava abrindo numérico para uma chave de e-mail já salva. A causa
 * mais provável é o `pix_key_type` gravado não bater com o enum do
 * seletor (maiúsculo/minúsculo, ou chave criada por outro caminho que
 * não este formulário) — o valor do CAMPO em si, quando parece um
 * e-mail, é mais confiável que o tipo guardado. `chave` é opcional só
 * para não quebrar quem já chamava sem o segundo argumento.
 */
export function tecladoDaChavePix(tipo: TipoDaChavePix, chave?: string): {
  inputMode: "numeric" | "email" | "text";
  keyboardType: "number-pad" | "email-address" | "default";
  autoCapitalize: "none";
} {
  const pareceEmail = !!chave && chave.includes("@");
  const tipoEfetivo = pareceEmail ? "EMAIL" : tipo;
  if (tipoEfetivo === "EMAIL") return { inputMode: "email", keyboardType: "email-address", autoCapitalize: "none" };
  if (tipoEfetivo === "RANDOM") return { inputMode: "text", keyboardType: "default", autoCapitalize: "none" };
  return { inputMode: "numeric", keyboardType: "number-pad", autoCapitalize: "none" };
}

/**
 * A dica embaixo de "Site publicado". Com o interruptor diferente do que
 * está salvo, avisa: sem isso ela desligava, trocava de aba e achava que
 * a loja tinha saído do ar.
 */
export function dicaDoPublicado(ligado: boolean, salvo: boolean): string {
  const base = ligado ? "Visível para clientes" : "Site oculto";
  return ligado === salvo ? base : `${base} · alteração não salva`;
}
