import type { Segmento } from "@/services/primeirosPassosApi";
import { tourSelector } from "@/utils/tourTarget";

// ============================================================
// Primeiros passos por frente — textos e destinos (05/10/2026)
//
// Textos aprovados no mockup docs/mockups/onboarding-por-frente.html
// (coluna 3). As CHAVES vêm do backend (routes/onboardingFirstSteps.js) e
// são estáveis; chave que o app não conhece é ignorada (não quebra).
//
// Cada passo diz:
//   path     — tela alvo (o tour só aparece quando o app chega nela)
//   mod      — chave de módulo da tela alvo (useVisibleModules). Passo cuja
//              tela o plano não libera SOME do cartão (premissa do
//              Essencial: nada de isca nem "faça upgrade"). Sem mod = shell
//              próprio (Studio), que tem gate no _layout.
//   targets  — seletores do alvo, em ordem de preferência (o primeiro
//              visível ganha; o título da tela é o último recurso)
//   tip      — texto do tooltip ancorado no alvo
// ============================================================

export type PassoConfig = {
  title: string;
  desc: string;
  path: string;
  mod?: string;
  targets: string[];
  tip: { title: string; body: string };
};

export type FrenteConfig = {
  /** "Sua Aura já abre como <nome>." — null = "Sua Aura já está pronta." */
  nome: string | null;
  /** Linha "Pronto:" — null = sem linha. */
  pronto: string | null;
  /** Módulos citados na linha "Pronto:"; se algum não estiver visível, a linha some. */
  prontoMods: string[];
  /** 19/12/2026 (mecanica): a linha "Pronto:" só com a Ordem de Serviço ligada. */
  prontoExigeOs?: boolean;
  passos: Record<string, PassoConfig>;
};

const t = tourSelector;

const VAREJO_PASSOS: Record<string, PassoConfig> = {
  produtos_cadastrados: {
    title: "Cadastre seus produtos",
    desc: "Um por um ou por planilha.",
    path: "/estoque",
    mod: "estoque",
    targets: [t("estoque.novo_produto")],
    // 17/11/2026 (A8): o "Importar" saiu da barra; a planilha está no
    // "Cadastrar vários", dentro do + Produto.
    tip: { title: "Seu primeiro produto", body: "Toque em + Produto. Se já tem tudo numa planilha, use o Cadastrar vários, logo no topo dele." },
  },
  primeira_venda: {
    title: "Faça a primeira venda",
    desc: "No Caixa, com PIX, cartão ou crediário.",
    path: "/pdv",
    mod: "pdv",
    targets: [t("pdv.busca")],
    tip: { title: "Sua primeira venda", body: "Busque o produto pelo nome ou pelo código de barras e toque nele pra pôr no carrinho." },
  },
  cliente_cadastrado: {
    title: "Cadastre um cliente",
    desc: "Pra vender fiado e cobrar no WhatsApp.",
    path: "/clientes",
    mod: "clientes",
    targets: [t("clientes.novo")],
    tip: { title: "Seu primeiro cliente", body: "Toque aqui e preencha nome e WhatsApp. O resto pode ficar pra depois." },
  },
};

// Passos da assistência que a oficina (mecanica) também usa.
const ASSISTENCIA_TERMO: PassoConfig = {
  title: "Escreva seu termo de garantia",
  desc: "Sai impresso junto com a OS.",
  // 29/11/2026: o termo mora em Configurações › Funções da loja.
  path: "/configuracoes/funcoes",
  mod: "configuracoes",
  targets: [t("config.termo_garantia")],
  tip: { title: "Seu termo de garantia", body: "Toque aqui e escreva as regras da sua garantia. Elas saem impressas junto com a OS." },
};
const ASSISTENCIA_PECAS: PassoConfig = {
  title: "Cadastre peças e serviços",
  desc: "Pra somar na OS e dar baixa no estoque.",
  path: "/estoque",
  mod: "estoque",
  targets: [t("estoque.novo_produto")],
  tip: { title: "Peças e serviços", body: "Toque em + Produto pra cadastrar uma peça ou um serviço. Na OS, eles somam no total e saem do estoque." },
};

export const FRENTES: Record<Segmento, FrenteConfig> = {
  otica: {
    nome: "ótica",
    pronto: "Laboratório e Receitas já estão no seu menu.",
    prontoMods: ["otica.laboratorio", "otica.receitas"],
    passos: {
      laboratorio_cadastrado: {
        title: "Cadastre um laboratório parceiro",
        desc: "Nome e prazo de entrega. Leva um minuto.",
        path: "/otica/config",
        mod: "otica.config",
        targets: [t("otica.lab_novo")],
        tip: { title: "Seu laboratório", body: "Toque aqui, coloque o nome e em quantos dias ele entrega. O prazo vira a previsão da OS." },
      },
      primeira_receita: {
        title: "Lance a primeira receita",
        desc: "Na ficha do cliente, com validade.",
        path: "/otica/receitas",
        mod: "otica.receitas",
        targets: [t("otica.nova_receita")],
        tip: { title: "Sua primeira receita", body: "Toque em Nova receita, escolha o cliente e preencha o grau. A validade sai sozinha." },
      },
      primeiro_pedido_de_lente: {
        title: "Abra um pedido de lente",
        desc: "Do balcão ao laboratório, com aviso de pronto.",
        path: "/otica/nova",
        mod: "otica.laboratorio",
        targets: [t("otica.nova_os_titulo")],
        tip: { title: "Seu primeiro pedido de lente", body: "Preencha de cima pra baixo: cliente, receita, armação e lente. Quando o óculos ficar pronto, o cliente recebe o aviso." },
      },
    },
  },
  matcon: {
    nome: "loja de material de construção",
    pronto: "Orçamentos, Entregas e Profissionais Parceiros já estão no seu menu.",
    prontoMods: ["matcon.orcamentos", "matcon.entregas", "matcon.profissionais"],
    passos: {
      produtos_cadastrados: {
        title: "Importe seus produtos",
        desc: "Planilha ou XML do fornecedor, com unidade (m², kg, saco).",
        path: "/estoque",
        mod: "estoque",
        // 17/11/2026 (A8): sem o "Importar" na barra, o passo aponta para o
        // + Produto (planilha no "Cadastrar vários"); a nota vai pelo
        // "Chegou mercadoria", ao lado.
        targets: [t("estoque.novo_produto")],
        tip: { title: "Seus produtos", body: "Toque em + Produto e use o Cadastrar vários para mandar a planilha. Se tem o XML da nota do fornecedor, use o Chegou mercadoria, ao lado. Você confere tudo antes de gravar." },
      },
      primeiro_orcamento: {
        title: "Faça o primeiro orçamento",
        desc: "Vira venda com um toque.",
        path: "/matcon/orcamentos",
        mod: "matcon.orcamentos",
        targets: [t("matcon.novo_orcamento")],
        tip: { title: "Seu primeiro orçamento", body: "Toque em Novo orçamento: você monta no Caixa e guarda como orçamento. Quando o cliente aprovar, vira venda." },
      },
      entrega_configurada: {
        title: "Defina como você entrega",
        desc: "Taxa, prazo e retirada no balcão.",
        path: "/matcon/config",
        mod: "matcon.config",
        targets: [t("matcon.entrega")],
        tip: { title: "Sua entrega", body: "Diga em quantos dias você entrega. Esse prazo aparece no orçamento e na venda." },
      },
    },
  },
  assistencia: {
    nome: "assistência técnica",
    pronto: "Ordem de Serviço já está no seu menu, em Vendas.",
    prontoMods: ["os"],
    passos: {
      primeira_os: {
        title: "Abra a primeira ordem de serviço",
        desc: "Aparelho, defeito e prazo.",
        path: "/os/nova",
        mod: "os",
        targets: [t("os.nova_titulo")],
        tip: { title: "Sua primeira OS", body: "Preencha cliente, aparelho e defeito. O orçamento pode ficar pra depois, na bancada." },
      },
      termo_de_garantia_preenchido: ASSISTENCIA_TERMO,
      pecas_ou_servicos_cadastrados: ASSISTENCIA_PECAS,
    },
  },
  studio: {
    nome: "ateliê de personalizados",
    pronto: "Você já está no Aura Studio: Catálogo, Produção e Orçamentos.",
    prontoMods: [],
    passos: {
      catalogo_montado: {
        title: "Monte seu catálogo",
        desc: "Camiseta, caneca e o que mais você personaliza.",
        path: "/studio/estoque",
        targets: [t("studio.catalogo_novo"), t("studio.fab"), t("studio.titulo")],
        tip: { title: "Seu catálogo", body: "Toque aqui pra cadastrar a primeira peça que você personaliza." },
      },
      primeiro_orcamento: {
        title: "Faça um orçamento com arte",
        desc: "O cliente vê a peça em 3D no WhatsApp.",
        path: "/studio/gestao/orcamentos",
        targets: [t("studio.novo_orcamento"), t("studio.fab"), t("studio.titulo")],
        tip: { title: "Seu primeiro orçamento", body: "Toque aqui, escolha a peça e coloque a arte. O cliente recebe o vídeo 3D no WhatsApp." },
      },
      primeiro_item_em_producao: {
        title: "Acompanhe a produção",
        desc: "Do \"aguardando arte\" ao \"pronto\".",
        path: "/studio/producao",
        targets: [t("studio.titulo")],
        tip: { title: "Sua produção", body: "Orçamento aprovado cai aqui. Mova o pedido de etapa até o \"pronto\"." },
      },
    },
  },
  varejo: {
    nome: "loja",
    pronto: null,
    prontoMods: [],
    passos: VAREJO_PASSOS,
  },
  // Adega e bar (29/10/2026, tq-50): mesmos passos do varejo por ora, sem
  // módulo, plano ou menu novo.
  adega: {
    nome: "adega e bar",
    pronto: null,
    prontoMods: [],
    passos: VAREJO_PASSOS,
  },
  // Perfumaria (17/12/2026, fase 0): mesmos passos do varejo, sem módulo,
  // plano ou menu novo. Liga só a ficha de perfumaria no cadastro de produto
  // (components/screens/estoque/item-form/perfis.ts).
  perfumaria: {
    nome: "perfumaria",
    pronto: null,
    prontoMods: [],
    passos: VAREJO_PASSOS,
  },
  // Joias e semijoias (18/12/2026, fase 0): mesmos passos do varejo, sem
  // módulo, plano ou menu novo. Liga só a ficha da peça no cadastro de
  // produto (components/screens/estoque/item-form/perfis.ts, PERFIL_JOIAS).
  joias: {
    nome: "loja de joias e semijoias",
    pronto: null,
    prontoMods: [],
    passos: VAREJO_PASSOS,
  },
  // Mecânica e Autopeças (19/12/2026, fase 1): oficina e loja de peças numa
  // frente só. Com a Ordem de Serviço ligada, os passos da assistência (o
  // servidor escolhe quais); sem ela, os do varejo. A linha "Pronto:" só
  // aparece com a OS ligada (prontoExigeOs).
  mecanica: {
    nome: "oficina e autopeças",
    pronto: "Veículos e Ordem de Serviço já estão no seu menu.",
    prontoMods: ["os", "veiculos"],
    prontoExigeOs: true,
    passos: {
      ...VAREJO_PASSOS,
      primeira_os: {
        title: "Abra a primeira ordem de serviço",
        desc: "Carro, km e o que o cliente contou.",
        path: "/os/nova",
        mod: "os",
        targets: [t("os.nova_titulo")],
        tip: { title: "Sua primeira OS", body: "Escolha o cliente e o carro, anote o km e o que ele contou. Os serviços podem ficar para depois do diagnóstico." },
      },
      termo_de_garantia_preenchido: ASSISTENCIA_TERMO,
      pecas_ou_servicos_cadastrados: ASSISTENCIA_PECAS,
    },
  },
  outro: {
    nome: null,
    pronto: null,
    prontoMods: [],
    passos: VAREJO_PASSOS,
  },
};

/** Frente de uma empresa sem segment (NULL) usa os passos do varejo. */
export function frenteDe(segment: Segmento | null | undefined): FrenteConfig {
  return (segment && FRENTES[segment]) || FRENTES.varejo;
}

/** "Sua Aura já abre como ótica." / "Sua Aura já está pronta." */
export function tituloDaFrente(segment: Segmento | null | undefined): string {
  const f = frenteDe(segment);
  return f.nome ? "Sua Aura já abre como " + f.nome + "." : "Sua Aura já está pronta.";
}

// Nome da frente para leitura (Configurações e Gestão Aura).
export const SEGMENT_LABEL: Record<Segmento, string> = {
  varejo: "Loja em geral",
  matcon: "Material de construção",
  otica: "Ótica",
  assistencia: "Assistência técnica",
  studio: "Personalizados (Aura Studio)",
  adega: "Adega e bar",
  perfumaria: "Perfumaria",
  joias: "Joias e semijoias",
  mecanica: "Mecânica e Autopeças",
  outro: "Outro",
};

/** 409 STUDIO_PLAN_REQUIRED (Gestão Aura e Configurações). */
export const STUDIO_PLAN_MSG = "Studio exige plano Negócio ou superior";

export const SEGMENTOS: Segmento[] = ["varejo", "matcon", "otica", "assistencia", "studio", "perfumaria", "joias", "mecanica", "adega", "outro"];

/** Planos que podem ter a frente Personalizados (Studio); espelha o
 *  STUDIO_PLANS do backend (services/segment.js). No Essencial ela some. */
export const PLANOS_COM_STUDIO = ["negocio", "expansao", "personalizado"];
