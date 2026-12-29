// ============================================================
// AURA. — Veículos e OS da oficina: contas puras (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Contrato mecanica-fase1-contrato.md; mockup index.html, telas 2 (a ordem
// de serviço) e 3 (a ficha do veículo). Sem tela aqui:
//   · placa, RENAVAM e chassi com as MESMAS regras do servidor
//     (Aura-backend services/veiculos.js), para o erro aparecer no campo;
//   · as etapas da oficina (grafo e rótulos de services/osVeiculo.js) e o
//     botão principal de cada etapa, com a trava da aprovação;
//   · o que entra no carrinho do Caixa (caixa.itens do servidor) e os avisos
//     de nota que a Sefaz vai recusar.
// ============================================================
import type { NotaFiscal } from "./notaDoItem";

// ─── tipos e combustíveis (rótulos da tela) ─────────────────

export const TIPOS_DE_VEICULO: { key: string; label: string }[] = [
  { key: "carro", label: "Carro" }, { key: "moto", label: "Moto" }, { key: "utilitario", label: "Utilitário" },
  { key: "caminhao", label: "Caminhão" }, { key: "outro", label: "Outro" },
];

export const COMBUSTIVEIS: { key: string; label: string }[] = [
  { key: "flex", label: "Flex" }, { key: "gasolina", label: "Gasolina" }, { key: "etanol", label: "Etanol" },
  { key: "diesel", label: "Diesel" }, { key: "gnv", label: "GNV" }, { key: "eletrico", label: "Elétrico" },
  { key: "hibrido", label: "Híbrido" }, { key: "outro", label: "Outro" },
];

export function rotuloDoCombustivel(c: string | null | undefined): string {
  return COMBUSTIVEIS.find((x) => x.key === c)?.label || "";
}

// ─── placa, RENAVAM, chassi (espelho do servidor) ───────────

export const ERROS_DO_VEICULO = {
  placa: "Confira a placa: use 3 letras e 4 números ou o modelo Mercosul (ABC1D23).",
  renavam: "Confira o RENAVAM: os números não fecham.",
  chassi: "O chassi tem 17 letras e números, sem I, O e Q.",
  ano: "O ano do modelo é o de fabricação ou o seguinte.",
  anoFora: "Confira o ano: use os 4 números (ex.: 2019).",
  km: "Confira o km: só números, sem pontos.",
  identificacao: "Informe a placa ou o modelo do veículo.",
};

const PLACA = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

/** "abc-1d23" -> "ABC1D23"; null se vazia ou fora dos dois padrões. */
export function normalizarPlaca(txt: unknown): string | null {
  const s = String(txt == null ? "" : txt).toUpperCase().replace(/[\s\-.]/g, "");
  return PLACA.test(s) ? s : null;
}

/** ABC1234 e ABC1C34 são a mesma placa (forma Mercosul). */
export function placaChave(placa: unknown): string {
  const s = String(placa == null ? "" : placa).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length < 5) return s;
  const c = s[4];
  return /[0-9]/.test(c) ? s.slice(0, 4) + "ABCDEFGHIJ"[Number(c)] + s.slice(5) : s;
}

/** RENAVAM com 9 ou 11 dígitos (9 ganha dois zeros); 11 dígitos ou null. */
export function validarRenavam(txt: unknown): string | null {
  let s = String(txt == null ? "" : txt).replace(/[\s.\-]/g, "");
  if (!/^\d+$/.test(s)) return null;
  if (s.length === 9) s = "00" + s;
  if (s.length !== 11) return null;
  const pesos = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3];
  const soma = s.slice(0, 10).split("").reverse().reduce((t, d, i) => t + Number(d) * pesos[i], 0);
  let dv = (soma * 10) % 11;
  if (dv === 10) dv = 0;
  return dv === Number(s[10]) ? s : null;
}

/** 17 letras e números, sem I, O e Q; maiúsculo ou null. */
export function validarChassi(txt: unknown): string | null {
  const s = String(txt == null ? "" : txt).toUpperCase().replace(/\s/g, "");
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(s) ? s : null;
}

const vazio = (v: unknown) => v == null || String(v).trim() === "";

function lerAno(v: string): number | null | "erro" {
  if (vazio(v)) return null;
  const n = Number(String(v).trim());
  return Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : "erro";
}

function lerKm(v: string): number | null | "erro" {
  if (vazio(v)) return null;
  const s = String(v).trim();
  if (!/^\d+$/.test(s)) return "erro";
  const n = Number(s);
  return n <= 9999999 ? n : "erro";
}

export type FormularioDoVeiculo = {
  tipo: string; placa: string; renavam: string; chassi: string;
  montadora_id: string | null; montadora_nome: string;
  modelo_id: string | null; modelo_nome: string;
  versao: string; ano_fabricacao: string; ano_modelo: string; motor: string;
  combustivel: string; km_atual: string; observacoes: string;
};

export const FORMULARIO_VAZIO: FormularioDoVeiculo = {
  tipo: "carro", placa: "", renavam: "", chassi: "",
  montadora_id: null, montadora_nome: "", modelo_id: null, modelo_nome: "",
  versao: "", ano_fabricacao: "", ano_modelo: "", motor: "", combustivel: "", km_atual: "", observacoes: "",
};

export type ErrosDoFormulario = Partial<Record<"placa" | "renavam" | "chassi" | "ano_fabricacao" | "ano_modelo" | "km_atual" | "geral", string>>;

/** Confere o formulário como o servidor confere. {} = pode salvar. */
export function errosDoFormulario(f: FormularioDoVeiculo): ErrosDoFormulario {
  const e: ErrosDoFormulario = {};
  if (!vazio(f.placa) && !normalizarPlaca(f.placa)) e.placa = ERROS_DO_VEICULO.placa;
  if (!vazio(f.renavam) && !validarRenavam(f.renavam)) e.renavam = ERROS_DO_VEICULO.renavam;
  if (!vazio(f.chassi) && !validarChassi(f.chassi)) e.chassi = ERROS_DO_VEICULO.chassi;
  const fab = lerAno(f.ano_fabricacao);
  const mod = lerAno(f.ano_modelo);
  if (fab === "erro") e.ano_fabricacao = ERROS_DO_VEICULO.anoFora;
  if (mod === "erro") e.ano_modelo = ERROS_DO_VEICULO.anoFora;
  if (typeof fab === "number" && typeof mod === "number" && mod !== fab && mod !== fab + 1) e.ano_modelo = ERROS_DO_VEICULO.ano;
  if (lerKm(f.km_atual) === "erro") e.km_atual = ERROS_DO_VEICULO.km;
  const temModelo = !!f.modelo_id || !vazio(f.modelo_nome);
  if (vazio(f.placa) && !temModelo) e.geral = ERROS_DO_VEICULO.identificacao;
  return e;
}

/** O corpo do POST/PATCH (só depois de errosDoFormulario vazio). */
export function corpoDoFormulario(f: FormularioDoVeiculo) {
  const txt = (v: string) => (vazio(v) ? null : String(v).trim());
  const ano = (v: string) => { const n = lerAno(v); return typeof n === "number" ? n : null; };
  const km = lerKm(f.km_atual);
  return {
    tipo: f.tipo || "carro",
    placa: vazio(f.placa) ? null : normalizarPlaca(f.placa),
    renavam: vazio(f.renavam) ? null : validarRenavam(f.renavam),
    chassi: vazio(f.chassi) ? null : validarChassi(f.chassi),
    ...(f.montadora_id ? { montadora_id: f.montadora_id } : { montadora_id: null, montadora_nome: txt(f.montadora_nome) }),
    ...(f.modelo_id ? { modelo_id: f.modelo_id } : { modelo_id: null, modelo_nome: txt(f.modelo_nome) }),
    versao: txt(f.versao),
    ano_fabricacao: ano(f.ano_fabricacao),
    ano_modelo: ano(f.ano_modelo),
    motor: txt(f.motor),
    combustivel: txt(f.combustivel),
    km_atual: typeof km === "number" ? km : null,
    observacoes: txt(f.observacoes),
  };
}

// ─── leitura na tela ────────────────────────────────────────

type VeiculoMin = { modelo?: string | null; versao?: string | null; ano_modelo?: number | null; ano_fabricacao?: number | null; placa?: string | null; montadora?: string | null };

/** "Onix 1.0 LT" (modelo + versão); sem modelo, a montadora; sem nada, "Veículo". */
export function nomeDoVeiculo(v: VeiculoMin | null | undefined): string {
  if (!v) return "Veículo";
  const partes = [v.modelo, v.versao].filter((x) => !vazio(x)).map((x) => String(x).trim());
  if (partes.length) return partes.join(" ");
  return !vazio(v.montadora) ? String(v.montadora) : "Veículo";
}

/** "Onix 1.0 LT 2019" */
export function nomeComAno(v: VeiculoMin | null | undefined): string {
  const ano = v?.ano_modelo ?? v?.ano_fabricacao ?? null;
  return nomeDoVeiculo(v) + (ano ? " " + ano : "");
}

/** "Onix · XYZ9K88" (chip da garagem). */
export function chipDaGaragem(v: VeiculoMin): string {
  const nome = !vazio(v.modelo) ? String(v.modelo) : nomeDoVeiculo(v);
  return v.placa ? nome + " · " + v.placa : nome;
}

export function fmtKm(km: number | string | null | undefined): string {
  if (km == null || km === "") return "";
  const n = Number(km);
  return isFinite(n) ? n.toLocaleString("pt-BR") : "";
}

export function fmtReais(n: number | string | null | undefined): string {
  return "R$ " + Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "R$ 2.140" (resumo do histórico, sem centavos quando redondo). */
export function fmtReaisCurto(n: number | string | null | undefined): string {
  const v = Number(n || 0);
  return Math.abs(v - Math.round(v)) < 0.005
    ? "R$ " + Math.round(v).toLocaleString("pt-BR")
    : fmtReais(v);
}

/**
 * O dia local (AAAA-MM-DD). Data pura ("2026-06-10", coluna date) fica como
 * veio; data com hora é convertida para o fuso do aparelho. Cortar o ISO
 * em UTC punha a ordem das 22h no dia seguinte.
 */
export function diaLocal(iso: string | null | undefined): string {
  const s = String(iso || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (!s || isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

export function fmtData(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(diaLocal(iso));
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}

/** Filtro local da lista: placa (nas duas formas), modelo, montadora ou cliente. */
export function veiculoPassaNaBusca(
  v: { placa?: string | null; modelo?: string | null; versao?: string | null; montadora?: string | null; cliente?: string | null },
  termo: string,
): boolean {
  const t = String(termo || "").trim();
  if (!t) return true;
  const semAcento = (s: unknown) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const alnum = t.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (alnum.length >= 3 && v.placa && placaChave(v.placa).includes(placaChave(alnum))) return true;
  const texto = semAcento([v.modelo, v.versao, v.montadora, v.cliente].filter(Boolean).join(" "));
  return semAcento(t).split(/\s+/).filter(Boolean).every((p) => texto.includes(p));
}

// ─── etapas da oficina (espelho de services/osVeiculo.js) ───

export type EtapaVeiculo =
  | "recebido" | "em_diagnostico" | "aguardando_aprovacao" | "em_execucao"
  | "aguardando_pecas" | "finalizado" | "pronto_retirada";

export const ETAPAS: EtapaVeiculo[] = [
  "recebido", "em_diagnostico", "aguardando_aprovacao", "em_execucao", "aguardando_pecas", "finalizado", "pronto_retirada",
];

/** Rótulos das 7 etapas (os mesmos do servidor; a fase 3 reaproveita no link). */
export const ETAPA_LABEL: Record<EtapaVeiculo, string> = {
  recebido: "Veículo recebido",
  em_diagnostico: "Em diagnóstico",
  aguardando_aprovacao: "Aguardando aprovação",
  em_execucao: "Em execução",
  aguardando_pecas: "Aguardando peças",
  finalizado: "Finalizado",
  pronto_retirada: "Disponível para retirada",
};

/** O status que acompanha cada etapa (aura-backend services/osVeiculo.js). */
export const STATUS_DA_ETAPA: Record<EtapaVeiculo, "aberta" | "em_execucao" | "pronta"> = {
  recebido: "aberta",
  em_diagnostico: "aberta",
  aguardando_aprovacao: "aberta",
  em_execucao: "em_execucao",
  aguardando_pecas: "em_execucao",
  finalizado: "em_execucao",
  pronto_retirada: "pronta",
};

export type ChipDaListaDoCarro = EtapaVeiculo | "todas" | "entregue" | "cancelada";

/**
 * O filtro do servidor para cada chip da lista de OS do carro. A etapa pede
 * o status do grupo e a tela separa a etapa; o prazo e o limite são os
 * maiores que o servidor aceita (730 dias, 500), senão um carro antigo
 * parado em "Aguardando peças" some da lista. Entregues e canceladas
 * ficam no padrão do servidor (as mais recentes).
 */
export function filtroDaListaDoCarro(chip: ChipDaListaDoCarro): { status?: "aberta" | "em_execucao" | "pronta" | "entregue" | "cancelada"; days: number; limit: number } {
  if (chip === "entregue" || chip === "cancelada") return { status: chip, days: 180, limit: 100 };
  if (chip === "todas") return { status: undefined, days: 730, limit: 500 };
  return { status: STATUS_DA_ETAPA[chip], days: 730, limit: 500 };
}

export const ETAPA_TRANSICOES: Record<EtapaVeiculo, EtapaVeiculo[]> = {
  recebido: ["em_diagnostico", "aguardando_aprovacao", "em_execucao"],
  em_diagnostico: ["aguardando_aprovacao", "em_execucao"],
  aguardando_aprovacao: ["em_diagnostico", "em_execucao"],
  em_execucao: ["aguardando_pecas", "finalizado"],
  aguardando_pecas: ["em_execucao"],
  finalizado: ["em_execucao", "pronto_retirada"],
  pronto_retirada: ["em_execucao"],
};

/** A barra da tela 2: seis passos; "Aguardando peças" é o selo sobre Execução. */
export const PASSOS_DA_BARRA: { label: string; etapas: EtapaVeiculo[] }[] = [
  { label: "Recebido", etapas: ["recebido"] },
  { label: "Diagnóstico", etapas: ["em_diagnostico"] },
  { label: "Aprovação", etapas: ["aguardando_aprovacao"] },
  { label: "Execução", etapas: ["em_execucao", "aguardando_pecas"] },
  { label: "Finalizado", etapas: ["finalizado"] },
  { label: "Retirada", etapas: ["pronto_retirada"] },
];

export type EstadoDoPasso = "feito" | "agora" | "depois" | "pulado";

/**
 * `diagnosticoEm` (order.diagnostico_em): null = a ordem passou direto, e o
 * passo não fica verde (qa-me-09). undefined = o servidor não disse.
 */
export function estadoDosPassos(etapa: EtapaVeiculo | null | undefined, encerrada = false, diagnosticoEm?: string | null): EstadoDoPasso[] {
  const i = PASSOS_DA_BARRA.findIndex((p) => !!etapa && p.etapas.includes(etapa));
  return PASSOS_DA_BARRA.map((p, k) => {
    if (!encerrada && (i < 0 || k > i)) return "depois";
    if (!encerrada && k === i) return "agora";
    return diagnosticoEm === null && p.etapas.includes("em_diagnostico") ? "pulado" : "feito";
  });
}

/** Para o leitor de tela: "Etapa 2, Diagnóstico, pulada". */
export function rotuloDoPasso(i: number, nome: string, estado: EstadoDoPasso): string {
  const como = estado === "feito" ? ", concluída" : estado === "pulado" ? ", pulada" : estado === "agora" ? ", etapa atual" : "";
  return "Etapa " + (i + 1) + ", " + nome + como;
}

export const TEXTO_SEM_APROVACAO = "O cliente ainda não aprovou o orçamento. Marque a aprovação antes de começar o serviço.";

export type BotaoDaEtapa = { label: string; para: EtapaVeiculo; travado?: boolean; motivo?: string; secundario?: boolean };

const ROTULO_DO_BOTAO: Partial<Record<EtapaVeiculo, string>> = {
  em_diagnostico: "Começar diagnóstico",
  aguardando_aprovacao: "Pedir aprovação",
  aguardando_pecas: "Esperando peça",
  finalizado: "Serviço finalizado",
  pronto_retirada: "Liberar para retirada",
};

/** O texto do botão que leva de `de` para `para`. */
export function rotuloDoBotao(de: EtapaVeiculo, para: EtapaVeiculo): string {
  if (para === "em_execucao") {
    if (de === "aguardando_pecas") return "A peça chegou";
    if (de === "finalizado" || de === "pronto_retirada") return "Voltar para execução";
    return "Começar o serviço";
  }
  return ROTULO_DO_BOTAO[para] || ETAPA_LABEL[para];
}

// A ordem em que os caminhos aparecem: o principal primeiro (o que a oficina
// faz quase sempre), os desvios depois. Voltar para o diagnóstico depois do
// pedido de aprovação fica de fora da tela nesta fase (a rota aceita).
const PRINCIPAL: Record<EtapaVeiculo, EtapaVeiculo[]> = {
  recebido: ["em_diagnostico", "aguardando_aprovacao", "em_execucao"],
  em_diagnostico: ["aguardando_aprovacao", "em_execucao"],
  aguardando_aprovacao: ["em_execucao"],
  em_execucao: ["finalizado", "aguardando_pecas"],
  aguardando_pecas: ["em_execucao"],
  finalizado: ["pronto_retirada", "em_execucao"],
  pronto_retirada: ["em_execucao"],
};

/**
 * Os botões da etapa: [0] é o principal. Entrar em execução sem a aprovação
 * do cliente fica travado (o servidor também recusa: 409 ORCAMENTO_NAO_APROVADO).
 * Na retirada, o principal é cobrar no Caixa ou entregar (saidaDaOrdem): dos
 * caminhos da etapa só sobra voltar, como botão secundário.
 */
export function botoesDaEtapa(etapa: EtapaVeiculo | null | undefined, aprovado: boolean): BotaoDaEtapa[] {
  if (!etapa || !PRINCIPAL[etapa]) return [];
  return PRINCIPAL[etapa]
    .filter((para) => ETAPA_TRANSICOES[etapa].includes(para))
    .map((para) => {
      const b: BotaoDaEtapa = { label: rotuloDoBotao(etapa, para), para };
      if (para === "em_execucao" && !aprovado) { b.travado = true; b.motivo = TEXTO_SEM_APROVACAO; }
      if (etapa === "pronto_retirada") b.secundario = true;
      return b;
    });
}

export const TEXTOS_DA_RETIRADA = {
  cobrar: "Cobrar no Caixa",
  entregar: "Entregar ao cliente",
  jaCobrada: "Já cobrada no Caixa. Quando o carro sair, toque em Entregar ao cliente.",
  semValor: "Nada para cobrar nesta ordem. Quando o carro sair, toque em Entregar ao cliente.",
  entregue: "Carro entregue",
};

/**
 * O botão principal da ordem pronta para retirar (qa-me-02): cobrar no
 * Caixa; já cobrada (ou sem valor), entregar. Pago não é entregue: quem diz
 * que o carro saiu é a pessoa.
 */
export function saidaDaOrdem(
  os: { status?: string | null; etapa_veiculo?: string | null; sale_id?: string | null }, total: number,
): { fazer: "cobrar" | "entregar"; label: string; texto: string | null } | null {
  if (os.status !== "pronta" || os.etapa_veiculo !== "pronto_retirada") return null;
  const T = TEXTOS_DA_RETIRADA;
  if (os.sale_id) return { fazer: "entregar", label: T.entregar, texto: T.jaCobrada };
  if (!(total > 0)) return { fazer: "entregar", label: T.entregar, texto: T.semValor };
  return { fazer: "cobrar", label: T.cobrar, texto: null };
}

// ─── as linhas da ordem ─────────────────────────────────────

export type TipoDeLinha = "servico" | "peca" | "peca_do_cliente" | "feito_fora";

export const ROTULO_DA_LINHA: Record<TipoDeLinha, string> = {
  servico: "Mão de obra", peca: "Peça", peca_do_cliente: "Peça do cliente", feito_fora: "Feito fora",
};

type LinhaMin = { kind: string; quantity: number | string; unit_price: number | string; job_id?: string | null };

export function totalDaLinha(l: LinhaMin): number {
  if (l.kind === "peca_do_cliente") return 0;
  return Math.round((Number(l.quantity) || 0) * (Number(l.unit_price) || 0) * 100) / 100;
}

/** "Peças R$ … · mão de obra R$ …" e o valor do serviço. Peça do cliente não soma. */
export function contaDoServico(linhas: LinhaMin[]): { pecas: number; maoDeObra: number; fora: number; total: number } {
  let pecas = 0, maoDeObra = 0, fora = 0;
  for (const l of linhas) {
    const t = totalDaLinha(l);
    if (l.kind === "peca") pecas += t;
    else if (l.kind === "servico") maoDeObra += t;
    else if (l.kind === "feito_fora") fora += t;
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { pecas: r(pecas), maoDeObra: r(maoDeObra), fora: r(fora), total: r(pecas + maoDeObra + fora) };
}

export function totalDaOrdem(linhas: LinhaMin[]): number {
  return Math.round(linhas.reduce((s, l) => s + totalDaLinha(l), 0) * 100) / 100;
}

// ─── Caixa: o que entra no carrinho ─────────────────────────

/** Uma linha de `caixa.itens` (GET /service-orders/:id da OS de veículo). */
export type ItemDoCaixa = {
  item_id?: string | null;
  description: string;
  quantity: number | string;
  unit_price: number | string;
  product_id?: string | null;
  unit?: string | null;
  nota_fiscal?: NotaFiscal | null;
  nota?: NotaFiscal | null;
  sem_cadastro?: boolean;
};

export type LinhaParaOCarrinho = {
  description: string;
  product_id: string | null;
  quantity: number;
  unit_price: number;
  unit?: string;
  notaFiscal?: NotaFiscal;
  /** Só na mesma peça com um segundo preço: a linha dela no carrinho ("<id>~c2"). */
  chave?: string;
};

/**
 * caixa.itens -> linhas do carrinho, como o servidor mandou: a peça do
 * cliente já não vem (sem valor, sem estoque, fora de toda nota), a peça do
 * estoque leva o product_id (a venda baixa o estoque), a mão de obra e o
 * feito fora vão como item avulso com unit 'srv' e nota 'nfse' (saem da
 * NFC-e). Linha sem valor fica fora (não há o que cobrar).
 *
 * 29/12/2026 (qa-me-02): a linha do carrinho é a peça. A mesma peça em dois
 * serviços da ordem virava uma linha só, com a quantidade do último, e a
 * venda cobrava a menos. Mesmo preço soma; preço diferente ganha linha
 * própria (a chave "~cN" que o carrinho já entende, hooks/useCart).
 */
export function linhasDoCarrinho(itens: ItemDoCaixa[] | null | undefined): LinhaParaOCarrinho[] {
  const out: LinhaParaOCarrinho[] = [];
  for (const it of itens || []) {
    if (!it || (it as any).kind === "peca_do_cliente") continue;
    const preco = Number(it.unit_price) || 0;
    if (preco <= 0) continue;
    const linha: LinhaParaOCarrinho = {
      description: it.description,
      product_id: it.product_id || null,
      quantity: Number(it.quantity) || 1,
      unit_price: preco,
    };
    const servico = it.unit === "srv" || it.nota_fiscal === "nfse";
    if (servico) { linha.unit = "srv"; linha.notaFiscal = "nfse"; }
    else if (!it.product_id && it.unit) linha.unit = it.unit;
    const daMesmaPeca = linha.product_id ? out.filter((l) => l.product_id === linha.product_id) : [];
    const igual = daMesmaPeca.find((l) => l.unit_price === preco);
    if (igual) { igual.quantity += linha.quantity; continue; }
    if (daMesmaPeca.length) linha.chave = linha.product_id + "~c" + (daMesmaPeca.length + 1);
    out.push(linha);
  }
  return out;
}

export type AvisoDoCaixa = { code: string; texto: string; linhas?: number; pecas?: { product_id: string | null; nome: string }[] };
export type CaixaComAvisos = { itens?: ItemDoCaixa[] | null; avisos?: AvisoDoCaixa[] | null; nfce_vai_recusar?: boolean } | null | undefined;
export type AvisoDaPeca = { texto: string; produtoId: string | null };

export const BOTAO_COMPLETAR_CADASTRO = "Completar o cadastro";
export const TEXTO_NOTA_PENDENTE = "Tem peça com o cadastro incompleto. A nota fiscal desta venda fica pendente.";
export const textoPecaIncompleta = (nome: string) => nome + ": o cadastro está incompleto. A nota fiscal desta venda fica pendente.";
export const textoPecaSemCadastro = (nome: string) => nome + ": a peça não tem cadastro no estoque. A nota fiscal desta venda fica pendente.";

/**
 * As peças que deixam a nota fiscal pendente, uma por aviso, com o nome
 * (qa-me-07). O texto é daqui: o do servidor fala o nome técnico do código.
 * `produtoId` abre o cadastro; a peça digitada não tem o que abrir. Servidor
 * sem `pecas`: a digitada sai de `itens`; a cadastrada, num aviso geral.
 */
export function avisosDaOrdem(caixa: CaixaComAvisos): AvisoDaPeca[] {
  if (!caixa) return [];
  const out = new Map<string, AvisoDaPeca>();
  const por = (texto: string, produtoId: string | null = null) => out.set((produtoId || "") + texto, { texto, produtoId });
  for (const a of caixa.avisos || []) {
    const digitada = a.code === "PECA_DIGITADA_SEM_NCM";
    const pecas = a.pecas || (digitada ? (caixa.itens || []).filter((it) => it.sem_cadastro).map((it) => ({ product_id: null, nome: it.description })) : []);
    for (const p of pecas) por(p.product_id ? textoPecaIncompleta(p.nome) : textoPecaSemCadastro(p.nome), p.product_id);
    if (!pecas.length) por(TEXTO_NOTA_PENDENTE);
  }
  if (!out.size && caixa.nfce_vai_recusar) por(TEXTO_NOTA_PENDENTE);
  return Array.from(out.values());
}

export const TEXTO_PECA_DO_CLIENTE_FORA = "A peça trazida pelo cliente não entra na cobrança.";

// ─── orçamento pelo WhatsApp ────────────────────────────────

/**
 * O texto pronto do "Mandar orçamento" (qa-me-08). Vai no endereço do
 * wa.me, então sem placa. Nunca leva o custo nem o nome da oficina parceira.
 */
export function textoDoOrcamento({ cliente, loja, veiculo, jobs, items }: {
  cliente?: string | null; loja?: string | null; veiculo?: VeiculoMin | null;
  jobs: { id?: string; titulo: string }[];
  items: (LinhaMin & { description: string })[];
}): string {
  const linha = (l: LinhaMin & { description: string }) => {
    if (l.kind === "peca_do_cliente") return "- " + l.description + ": peça trazida por você";
    const q = Number(l.quantity) || 1;
    return "- " + (q !== 1 ? String(q).replace(".", ",") + " x " : "") + l.description + ": " + fmtReais(totalDaLinha(l));
  };
  const blocos = jobs.map((j) => ({ titulo: j.titulo, linhas: items.filter((it) => it.job_id && String(it.job_id) === String(j.id)) }));
  const soltas = items.filter((it) => !blocos.some((b) => b.linhas.includes(it)));
  if (soltas.length) blocos.push({ titulo: "Outros itens", linhas: soltas });
  const nome = String(cliente || "").trim().split(/\s+/)[0];
  const carro = nomeComAno(veiculo);
  return [
    "Olá" + (nome ? ", " + nome : "") + "!" + (loja ? " Aqui é da " + loja + "." : "") + " Este é o orçamento do seu " + (carro === "Veículo" ? "veículo" : carro) + ":",
    ...blocos.map((b) => ["*" + b.titulo + "*", ...b.linhas.map(linha)].join("\n")),
    "*Total: " + fmtReais(totalDaOrdem(items)) + "*",
    "Podemos fazer o serviço?",
  ].join("\n\n");
}

// ─── rascunho dos serviços (nova OS e edição antes da aprovação) ─────

export type LinhaRascunho = {
  _key: string;
  kind: TipoDeLinha;
  description: string;
  product_id?: string | null;
  quantity: number;
  unit_price: number;
  unit_cost?: number | null;
  terceiro?: string;
  /** Aviso em âmbar da linha (peça não marcada para o carro, peça sem cadastro). Nunca trava. */
  aviso?: string | null;
};
export type ServicoRascunho = { _key: string; titulo: string; mechanic_id: string | null; linhas: LinhaRascunho[] };

let seq = 0;
export const novaChave = (p = "k") => p + String(++seq);

export function novaLinha(kind: TipoDeLinha, extra: Partial<LinhaRascunho> = {}): LinhaRascunho {
  return { _key: novaChave("l"), kind, description: "", quantity: 1, unit_price: 0, ...extra };
}
export function novoServico(): ServicoRascunho {
  return { _key: novaChave("s"), titulo: "", mechanic_id: null, linhas: [] };
}

export const TEXTO_PECA_DIGITADA = "Peça sem cadastro no estoque. A nota fiscal desta venda fica pendente.";

export function textoPecaNaoMarcada(modelo: string | null | undefined, ano: number | null | undefined): string {
  const carro = [modelo, ano].filter((x) => x != null && String(x).trim() !== "").join(" ") || "este carro";
  return "Esta peça não está marcada para " + carro + ". Confira antes de aplicar.";
}

/** Confere o rascunho antes de gravar; null = pode gravar. */
export function erroDosServicos(servicos: ServicoRascunho[]): string | null {
  if (servicos.length > 50) return "Uma ordem tem no máximo 50 serviços.";
  let linhas = 0;
  for (const s of servicos) {
    if (!s.titulo.trim()) return "Todo serviço precisa de um nome (ex.: Troca de pastilhas).";
    for (const l of s.linhas) {
      linhas += 1;
      if (!l.description.trim()) return "Toda linha do serviço precisa de descrição.";
      if (!(Number(l.quantity) > 0)) return "Confira a quantidade: tem que ser maior que zero.";
    }
  }
  if (linhas > 300) return "Uma ordem tem no máximo 300 linhas.";
  return null;
}

/** O rascunho no formato do corpo (jobs com as linhas). */
export function servicosDoCorpo(servicos: ServicoRascunho[]) {
  return servicos.map((s) => ({
    titulo: s.titulo.trim(),
    mechanic_id: s.mechanic_id || null,
    itens: s.linhas.map((l) => ({
      kind: l.kind,
      description: l.description.trim(),
      product_id: l.kind === "peca" ? (l.product_id || null) : null,
      quantity: Number(l.quantity) || 1,
      unit_price: l.kind === "peca_do_cliente" ? 0 : Number(l.unit_price) || 0,
      ...(l.kind === "feito_fora" ? { terceiro: (l.terceiro || "").trim() || null, unit_cost: l.unit_cost != null && l.unit_cost > 0 ? l.unit_cost : null } : {}),
    })),
  }));
}

/** A resposta da OS (jobs + items) de volta para rascunho (edição). */
export function rascunhoDaOs(
  jobs: { id?: string; titulo: string; mechanic_id?: string | null }[] | null | undefined,
  items: { kind: string; description: string; product_id?: string | null; quantity: number | string; unit_price: number | string; unit_cost?: number | string | null; terceiro?: string | null; job_id?: string | null }[] | null | undefined,
): ServicoRascunho[] {
  const lista = (jobs || []).map((j) => ({
    _key: novaChave("s"), id: j.id, titulo: j.titulo || "", mechanic_id: j.mechanic_id || null, linhas: [] as LinhaRascunho[],
  }));
  const porId = new Map(lista.map((s) => [String(s.id), s]));
  let soltos: (typeof lista)[number] | null = null;
  for (const it of items || []) {
    const kind = (["servico", "peca", "peca_do_cliente", "feito_fora"].includes(it.kind) ? it.kind : "servico") as TipoDeLinha;
    const l: LinhaRascunho = {
      _key: novaChave("l"), kind, description: it.description || "", product_id: it.product_id || null,
      quantity: Number(it.quantity) || 1, unit_price: Number(it.unit_price) || 0,
      ...(kind === "feito_fora" ? { terceiro: it.terceiro || "", unit_cost: it.unit_cost != null ? Number(it.unit_cost) : null } : {}),
    };
    const dono = it.job_id ? porId.get(String(it.job_id)) : null;
    if (dono) dono.linhas.push(l);
    else {
      if (!soltos) { soltos = { _key: novaChave("s"), id: undefined, titulo: "Outros itens", mechanic_id: null, linhas: [] }; lista.push(soltos); }
      soltos.linhas.push(l);
    }
  }
  return lista.map(({ id: _id, ...s }) => s);
}
