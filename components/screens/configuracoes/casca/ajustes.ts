// ============================================================
// Configurações: registro dos 35 ajustes (PR A, 29/11/2026)
//
// A lista do quadro "Início · mapa dos ajustes e busca": cada ajuste tem o
// grupo onde mora, o bloco (seção) da tela, palavras parecidas para a busca,
// a chave de foco (?foco=<id>, o FocoNaSecao de hoje), quando aparece e o
// estado curto que a busca mostra ("Ligado", "30 dias"...).
//
// Regra do contrato (seção 6): sem acesso o ajuste some da busca, do índice,
// do menu e do início, sem cadeado. O estado só sai com dado já carregado.
// Dado puro: sem React, sem rede.
// ============================================================
import type { ChaveGrupo } from "./grupos";
import type { ContextoDeAcesso, EstadoDoAjuste } from "./contexto";
import { lerVendaSemEstoque } from "@/utils/vendaSemEstoque";
import { lerComandaEnabled } from "@/utils/comanda";
import { lerFreteEnabled } from "@/utils/frete";
import { lerCondicionalEnabled } from "@/utils/condicionalDoCaixa";
import { lerValeTrocaLigado, lerPrazoDoValeEmDias } from "@/utils/valeTroca";
import { lerValePresenteLigado, lerValidadeEmMeses } from "@/utils/valePresente";
import { mesesEmPalavras } from "@/utils/valePresentePapel";
import { lerImpressaoAutomaticaLigada } from "@/utils/impressaoAutomatica";
import { loteValidadeLigado } from "@/utils/loteValidade";

export type AjusteDef = {
  /** Chave de foco: vai em ?foco=<id> (minúsculas, sem acento). */
  id: string;
  nome: string;
  grupo: ChaveGrupo;
  /** Bloco da tela onde o ajuste mora (id da seção no índice do grupo). */
  secao: string;
  /** Palavras parecidas, sem acento, para a busca. */
  palavras: string;
  /** Marcador data-tour que JÁ existe dentro do componente (links antigos). Sem ele, o bloco ganha o marcador "configuracoes.<id>". */
  alvo?: string;
  /** Dica do foco (ancorada no bloco). */
  dica: string;
  /** Aparece para esta pessoa? */
  quando: (c: ContextoDeAcesso) => boolean;
  /** Estado curto; nulo = sem dado carregado, sem etiqueta. */
  estado?: (c: ContextoDeAcesso) => EstadoDoAjuste | null;
};

// ── Regras de aparição ────────────────────────────────────────────────
const daLoja = (c: ContextoDeAcesso) => !c.consolidado;
const sempre = () => true;

function liga(valor: boolean | null | undefined, c: ContextoDeAcesso): EstadoDoAjuste | null {
  if (!c.pdv || valor == null) return null;
  return valor ? { texto: "Ligado" } : { texto: "Desligado", desligado: true };
}

const DIAS: Record<number, string> = { 0: "Domingos", 1: "Segundas", 2: "Terças", 3: "Quartas", 4: "Quintas", 5: "Sextas", 6: "Sábados" };

export const PLANOS_ROTULO: Record<string, string> = {
  essencial: "Essencial", negocio: "Negócio", expansao: "Expansão", personalizado: "Personalizado",
};

export const textoDePessoas = (n: number) => (n === 1 ? "1 pessoa" : n + " pessoas");
export const textoDeConvites = (n: number) => (n === 1 ? "1 convite pendente" : n + " convites pendentes");
/** "2 pessoas · 1 convite pendente" com a lista lida. Sem ela, o número do plano junta convite e pessoa: "3 acessos". */
export function textoDaEquipe(c: ContextoDeAcesso): string | null {
  const e = c.equipeLida;
  if (e) return textoDePessoas(e.ativas) + (e.pendentes > 0 ? " · " + textoDeConvites(e.pendentes) : "");
  if (c.pessoas == null) return null;
  return c.pessoas === 1 ? "1 acesso" : c.pessoas + " acessos";
}

export const AJUSTES: AjusteDef[] = [
  // ── Sua loja ──
  { id: "logo-da-loja", nome: "Logo da loja", grupo: "loja", secao: "logo", palavras: "imagem marca", dica: "Troque ou tire a logo da loja aqui.", quando: daLoja },
  { id: "nome-da-loja", nome: "Nome da loja", grupo: "loja", secao: "logo", palavras: "empresa", dica: "O nome aparece no cupom, na vitrine e nos e-mails.", quando: daLoja },
  { id: "endereco", nome: "Endereço", grupo: "loja", secao: "contato", palavras: "rua cidade", dica: "O endereço sai no cupom e na vitrine.", quando: daLoja },
  { id: "email-da-loja", nome: "E-mail da loja", grupo: "loja", secao: "contato", palavras: "email contato nota", dica: "Usado nos avisos e nas notas fiscais.", quando: daLoja },
  { id: "telefone-da-loja", nome: "Telefone da loja", grupo: "loja", secao: "contato", palavras: "contato whatsapp vitrine", dica: "Aparece na vitrine e no canal digital.", quando: daLoja },
  { id: "cnpj-e-regime", nome: "CNPJ e regime", grupo: "loja", secao: "documento", palavras: "documento cpf receita", dica: "O CNPJ vem da Receita Federal e define o regime da loja.", quando: daLoja },
  { id: "frente-da-loja", nome: "Frente da loja", grupo: "loja", secao: "frente", palavras: "segmento ramo", dica: "Escolha a frente que a loja usa. Muda o que a Aura mostra.", quando: daLoja },
  { id: "marcos-da-loja", nome: "Marcos da loja", grupo: "loja", secao: "marcos", palavras: "primeira venda conquista cartao comemorar", dica: "Escolha se a Aura mostra os marcos da loja.", quando: (c) => !c.consolidado && c.podeTrocarFrente },

  // ── Caixa e vendas ──
  {
    id: "identificar-a-cliente", nome: "Identificar a cliente em toda venda", grupo: "caixa", secao: "venda", palavras: "cliente obrigatorio",
    dica: "Não deixa finalizar a venda sem escolher a cliente.", quando: daLoja,
    estado: (c) => liga(c.pdv ? c.pdv.require_customer === true : null, c),
  },
  {
    id: "identificar-a-vendedora", nome: "Identificar a vendedora em toda venda", grupo: "caixa", secao: "venda", palavras: "vendedor comissao",
    dica: "Não deixa finalizar a venda sem dizer quem vendeu.", quando: daLoja,
    estado: (c) => liga(c.pdv ? c.pdv.require_seller === true : null, c),
  },
  {
    id: "calculadora-de-troco", nome: "Calculadora de troco", grupo: "caixa", secao: "fechamento", palavras: "dinheiro",
    dica: "Na venda em dinheiro, abre a conta do troco.", quando: daLoja,
    estado: (c) => liga(c.pdv ? c.pdv.cash_tender_modal_enabled !== false : null, c),
  },
  {
    id: "vender-sem-estoque", nome: "Vender sem estoque", grupo: "caixa", secao: "fechamento", palavras: "estoque zerado negativo",
    dica: "Deixa vender produto com o estoque zerado. O estoque não fica negativo.", quando: daLoja,
    estado: (c) => liga(c.pdv ? lerVendaSemEstoque(c.pdv as any) : null, c),
  },
  {
    id: "vale-troca", nome: "Vale-troca no cupom", grupo: "caixa", secao: "fechamento", palavras: "troca prazo qr",
    dica: "Imprime no cupom um vale para a cliente trocar a compra.", quando: daLoja,
    estado: (c) => {
      if (!c.pdv) return null;
      return lerValeTrocaLigado(null, c.pdv as any)
        ? { texto: lerPrazoDoValeEmDias(c.pdv as any) + " dias" }
        : { texto: "Desligado", desligado: true };
    },
  },
  {
    id: "vale-presente", nome: "Vale-presente", grupo: "caixa", secao: "fechamento", palavras: "vale presente cartao validade gift",
    dica: "Vender e receber vale-presente no Caixa.", quando: daLoja,
    estado: (c) => {
      if (!c.pdv) return null;
      return lerValePresenteLigado(c.pdv as any)
        ? { texto: mesesEmPalavras(lerValidadeEmMeses(c.pdv as any)) }
        : { texto: "Desligado", desligado: true };
    },
  },
  {
    id: "caixa-por-turno", nome: "Abrir e fechar o caixa por turno", grupo: "caixa", secao: "turno", palavras: "turno abertura fechamento sangria modulo",
    dica: "Liga a abertura e o fechamento do caixa por turno.", quando: daLoja,
    estado: (c) => liga(c.pdv ? c.pdv.caixa_enabled === true : null, c),
  },
  {
    id: "taxa-da-maquininha", nome: "Taxa da maquininha", grupo: "caixa", secao: "cartao", palavras: "cartao credito debito pix adquirente",
    dica: "Quanto a maquininha retém no crédito e no débito.", quando: daLoja,
    estado: (c) => liga(c.pdv ? (c.pdv as any).card_fee_enabled === true : null, c),
  },
  {
    // Só com Materiais de construção ligado (Caio, 25/09/2026).
    id: "cobrar-mais-no-cartao", nome: "Cobrar mais no cartão", grupo: "caixa", secao: "cartao", palavras: "cartao acrescimo preco",
    dica: "O preço no cartão sai com acréscimo.",
    quando: (c) => !c.consolidado && !!c.pdv && c.pdv.matcon_enabled === true,
    estado: (c) => liga(c.pdv ? (c.pdv as any).card_price_enabled === true : null, c),
  },
  { id: "cupons-de-desconto", nome: "Cupons de desconto", grupo: "caixa", secao: "cupons", palavras: "desconto promocao", dica: "Crie e gerencie cupons para dar desconto no caixa.", quando: daLoja },

  // ── Funções da loja ──
  {
    id: "crediario", nome: "Crediário", grupo: "funcoes", secao: "funcoes", palavras: "fiado parcelas carne",
    dica: "Liga a venda no fiado, com pagamento depois.", quando: daLoja,
    estado: (c) => liga(c.pdv ? !!(c.pdv as any).crediario_enabled : null, c),
  },
  {
    // Só quem PODE usar a condicional (trava liberada + módulo). Sem cadeado.
    id: "venda-condicional", nome: "Venda condicional", grupo: "funcoes", secao: "funcoes", palavras: "levar para provar comprovante",
    dica: "A cliente leva as peças para experimentar e decide depois.",
    quando: (c) => !c.consolidado && c.condicional,
    estado: (c) => liga(c.pdv ? lerCondicionalEnabled(c.pdv as any) : null, c),
  },
  {
    id: "comandas", nome: "Comandas", grupo: "funcoes", secao: "funcoes", palavras: "mesa consumo",
    dica: "Lança o consumo no número da comanda e cobra tudo no fim.", quando: daLoja,
    estado: (c) => liga(c.pdv ? lerComandaEnabled(c.pdv as any) : null, c),
  },
  {
    id: "frete-e-entrega", nome: "Frete e entrega", grupo: "funcoes", secao: "funcoes", palavras: "entrega motoboy",
    dica: "Cobra a entrega na própria venda.", quando: daLoja,
    estado: (c) => liga(c.pdv ? lerFreteEnabled(c.pdv as any) : null, c),
  },
  {
    // 18/12/2026 (perfumaria, fase 1): qualquer frente liga; só a perfumaria vem ligada (`frente` é o nome, "Perfumaria").
    id: "lote-e-validade", nome: "Controlar lote e validade", grupo: "funcoes", secao: "funcoes", palavras: "lote validade vencido vencimento perfumaria farmacia",
    dica: "Lote e validade na entrada da mercadoria e o aviso de produto vencido no Caixa.", quando: daLoja,
    estado: (c) => liga(c.pdv ? loteValidadeLigado(c.pdv, c.frente === "Perfumaria" ? "perfumaria" : null) : null, c),
  },
  {
    // Hoje: a equipe Aura tem o interruptor; a loja só vê a OS ligada.
    id: "ordem-de-servico", nome: "Ordem de serviço", grupo: "funcoes", secao: "funcoes", palavras: "conserto garantia os",
    dica: "Registra a entrada de equipamentos para conserto.",
    quando: (c) => !c.consolidado && (c.staff || c.podeTrocarFrente || (!!c.pdv && c.pdv.os_enabled === true)),
    estado: (c) => liga(c.pdv ? c.pdv.os_enabled === true : null, c),
  },
  {
    id: "termos-da-garantia", nome: "Termos da garantia", grupo: "funcoes", secao: "funcoes", palavras: "ordem de servico",
    dica: "O texto de garantia que sai impresso na ordem de serviço.",
    quando: (c) => !c.consolidado && !!c.pdv && c.pdv.os_enabled === true,
  },

  // ── Impressão e etiquetas ──
  {
    // 12/12/2026 (ap-24): só no app para PC. As impressoras e a gaveta são deste computador, não da loja.
    id: "impressoras-deste-computador", nome: "Impressoras deste computador", grupo: "impressao", secao: "computador",
    palavras: "impressora termica cupom etiqueta a4 folha gaveta dinheiro teste bobina 80mm 58mm",
    dica: "Escolha a impressora de cada papel e teste aqui mesmo.",
    quando: (c) => !c.consolidado && c.desktop === true,
  },
  {
    id: "imprimir-o-cupom-ao-finalizar", nome: "Imprimir o cupom ao finalizar a venda", grupo: "impressao", secao: "cupom", palavras: "cupom impressora termica automatico",
    dica: "A loja liga; cada computador escolhe se imprime.", quando: daLoja,
    estado: (c) => liga(c.pdv ? lerImpressaoAutomaticaLigada(c.pdv) : null, c),
  },
  {
    // alvo próprio, já existente: "Desenho: ... · mudar" na aba Etiquetas do Estoque.
    id: "desenho-etiqueta", nome: "Desenho da etiqueta", grupo: "impressao", secao: "etiqueta", palavras: "etiqueta 33x21 30x25 classico editorial",
    alvo: "configuracoes.desenho-etiqueta",
    dica: "Toque em Clássico ou Editorial. Vale para as próximas impressões.", quando: daLoja,
    estado: (c) => {
      const d = c.pdv ? (c.pdv as any).label_design : null;
      return d === "classico" ? { texto: "Clássico" } : d === "editorial" ? { texto: "Editorial" } : null;
    },
  },
  {
    // A ajuda mora na linha "Imprimir aqui / Neste aparelho não", que só abre com o cupom automático ligado.
    id: "imprimir-sem-a-janela", nome: "Imprimir sem a janela de impressão", grupo: "impressao", secao: "cupom", palavras: "impressora kiosk",
    dica: "Veja como imprimir direto, sem a janela do navegador.",
    // No app para PC o cupom já sai direto (sem janela): a ajuda do navegador não serve lá.
    quando: (c) => !c.consolidado && c.desktop !== true && !!c.pdv && lerImpressaoAutomaticaLigada(c.pdv),
  },

  {
    // PR B: só quando o WhatsApp aparece para a loja e os papéis existem (ctx.qrNoCupom). Leva a WhatsApp › Papéis da loja.
    id: "qr-no-cupom", nome: "QR no cupom e no carnê", grupo: "impressao", secao: "cupom", palavras: "whatsapp papeis carne qr cupom",
    dica: "Liga o QR do WhatsApp no cupom e no carnê, em WhatsApp › Papéis da loja.",
    quando: (c) => !c.consolidado && c.qrNoCupom,
  },

  // ── Aparelhos (ap-35) ──
  {
    // Módulo próprio "aparelhos" (regra 3). Vale também no consolidado: a tela mostra uma seção por loja.
    id: "aparelhos", nome: "Computadores com o app para PC", grupo: "aparelhos", secao: "computadores",
    palavras: "aparelho computador pc desktop app instalado offline licenca bloquear caixa",
    dica: "Veja os computadores da loja e bloqueie o que sumiu.",
    quando: (c) => c.modulos.has("aparelhos"),
  },
  {
    // ap-33: o PIN de 4 números do operador do Caixa. Só no app para PC e numa loja (o PIN é de cada loja).
    id: "pin-do-caixa", nome: "PIN do Caixa", grupo: "aparelhos", secao: "pin-do-caixa",
    palavras: "pin senha operador vendedora caixa trocar entrar offline computador",
    dica: "Cada vendedora entra no Caixa do computador com um PIN de 4 números.",
    quando: (c) => c.modulos.has("aparelhos") && !c.consolidado && c.desktop === true,
  },

  // ── Equipe ──
  {
    id: "equipe", nome: "Pessoas da equipe e permissões", grupo: "equipe", secao: "equipe", palavras: "funcionario acesso permissao",
    dica: "Convide pessoas e escolha o que cada uma pode ver e fazer.",
    quando: (c) => !c.consolidado && c.equipe,
    estado: (c) => { const t = textoDaEquipe(c); return t ? { texto: t } : null; },
  },

  // ── E-mails e avisos ──
  {
    // O alvo "configuracoes.emails" é o da SecaoEmails (links dos e-mails já enviados).
    id: "emails", nome: "Para onde vão os e-mails", grupo: "avisos", secao: "destinos", palavras: "email aviso",
    alvo: "configuracoes.emails",
    dica: "Escolha para onde vão os avisos, o dia do relatório e o que você quer receber.",
    quando: (c) => (c.consolidado ? c.empresasDoDono > 0 : c.dono),
  },
  {
    id: "relatorio-da-semana", nome: "Relatório da semana", grupo: "avisos", secao: "relatorio", palavras: "email relatorio vendas",
    dica: "Escolha o dia, a hora e o que entra no relatório da semana.",
    quando: (c) => !c.consolidado && c.dono,
    estado: (c) => {
      if (!c.relatorio) return null;
      if (!c.relatorio.ligado) return { texto: "Desligado", desligado: true };
      const dia = c.relatorio.dia != null ? DIAS[c.relatorio.dia] : null;
      return { texto: dia && c.relatorio.hora != null ? dia + ", " + c.relatorio.hora + "h" : "Ligado" };
    },
  },
  {
    id: "aviso-da-manha", nome: "Aviso da manhã", grupo: "avisos", secao: "manha", palavras: "bom dia hora loja abre notificacao email parar",
    dica: "Mude a hora ou pare de receber o aviso da manhã.",
    quando: (c) => !c.consolidado && !!c.avisoDaManha,
  },
  {
    id: "avisos-no-celular", nome: "Avisos no celular", grupo: "avisos", secao: "celular", palavras: "notificacao push pedido",
    dica: "Liga as notificações de venda, crediário e pedido neste aparelho.",
    quando: (c) => c.avisoNoCelular,
  },

  // ── Plano e conta ──
  {
    id: "plano", nome: "Plano", grupo: "conta", secao: "plano", palavras: "assinatura pagamento", dica: "Seu plano atual e o caminho para trocar.", quando: sempre,
    estado: (c) => (PLANOS_ROTULO[c.plano] ? { texto: PLANOS_ROTULO[c.plano] } : null),
  },
  {
    id: "minhas-lojas", nome: "Minhas lojas", grupo: "conta", secao: "lojas", palavras: "empresas cnpj filial", dica: "Veja suas lojas, troque de loja ou adicione uma nova.", quando: sempre,
    estado: (c) => (c.lojas > 1 ? { texto: c.lojas + " lojas" } : null),
  },
  {
    id: "conexoes-com-ia", nome: "Conexões com IA", grupo: "conta", secao: "conexoes", palavras: "chatgpt inteligencia artificial conectar desconectar openai",
    dica: "Veja quem conectou o ChatGPT à loja e desconecte quando quiser.", quando: sempre,
  },
  { id: "indicacao", nome: "Indique e ganhe", grupo: "conta", secao: "indique", palavras: "indicacao codigo", alvo: "configuracoes.indicacao", dica: "Copie o código ou mande pelo WhatsApp para um lojista que você conhece.", quando: sempre },
  { id: "nome-e-email-de-acesso", nome: "Nome e e-mail de acesso", grupo: "conta", secao: "acesso", palavras: "login senha usuario", dica: "O nome e o e-mail com que você entra na Aura.", quando: sempre },
  { id: "tema", nome: "Tema escuro ou claro", grupo: "conta", secao: "aparelho", palavras: "aparencia cor", dica: "Escolha o tema escuro ou claro neste aparelho.", quando: sempre },
  { id: "aplicativo-e-versao", nome: "Aplicativo e versão", grupo: "conta", secao: "aparelho", palavras: "instalar app pwa atualizar", dica: "Instale a Aura como aplicativo e atualize a versão.", quando: sempre },
];

export function ajustePorId(id: string): AjusteDef | null {
  return AJUSTES.find((a) => a.id === id) || null;
}

/** Marcador data-tour do ajuste: o que já existe no componente, ou o que o bloco ganha. */
export function alvoDoAjuste(a: AjusteDef): string {
  return a.alvo || "configuracoes." + a.id;
}
