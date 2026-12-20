// ============================================================
// AURA. — Cupom fiscal (NFC-e): o que a tela mostra de cada item (F1-8)
//
// O servidor diz o que está pronto e o motivo do que falta (contrato no
// backend, docs/CONTRACT_NFCE_ATIVACAO.md). Aqui só mora a tradução: motivo
// → frase, passo do assistente e botão. Nenhum código interno vai para a tela.
//
// Mockup aprovado: docs/mockups/nfce-pronto-para-emitir.html.
// ============================================================
import { NOME_DO_ESTADO } from "@/constants/nfceEstados";
import { maskCnpj } from "@/utils/masks";

export type ChaveDoItem = "cnpj" | "certificado" | "ie" | "endereco" | "csc" | "numeracao" | "teste";
export type ItemDaProntidao = { chave: ChaveDoItem; pronto: boolean; bloqueado: boolean; motivo: string | null };

export type DadosDaEmpresa = {
  ie: string | null; cep: string | null; rua: string | null; numero: string | null;
  complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null; ibge: string | null;
};

export type GrupoDoRegime = "mei" | "simples_nacional" | "normal";
export type RegimeDiverge = { cadastro: GrupoDoRegime; receita: GrupoDoRegime };

const NOME_DO_REGIME: Record<GrupoDoRegime, string> = { mei: "MEI", simples_nacional: "Simples Nacional", normal: "Lucro Presumido ou Real" };

/** Aviso do passo 1: com o regime diferente, a Sefaz recusa a nota. */
export function textoDoRegime(r: RegimeDiverge): string {
  return "Na Receita, a sua empresa está como " + NOME_DO_REGIME[r.receita] + ". Na Aura, como " + NOME_DO_REGIME[r.cadastro]
    + ". Com essa diferença, a Sefaz recusa a nota. Fale com a gente antes de ligar, que a gente corrige para você.";
}

export type ModoDaNumeracao = "nova" | "continua" | "serie_propria";

export type Prontidao = {
  empresa: { id: string; nome: string; cnpj: string | null; uf: string | null; estado: string | null; mei: boolean };
  situacao: "sem_cnpj" | "em_preparo" | "com_a_equipe" | "ativa";
  caminho: "propria" | "equipe" | null;
  /** Por que é a equipe que liga: o estado, o regime ou uma loja que já foi desligada. */
  caminho_motivo?: "estado" | "regime" | "reativacao" | null;
  /** Só o dono da empresa (ou a equipe Aura) mexe; os outros só veem. */
  pode_configurar?: boolean;
  itens: ItemDaProntidao[];
  prontos: number;
  total: number;
  dados: DadosDaEmpresa;
  certificado: { valido_ate: string | null; dias: number | null; vencido: boolean } | null;
  csc: { id: string; final: string } | null;
  producao_liberada: boolean;
  numeracao: { modo: ModoDaNumeracao | null; serie: number; proximo_numero: number } | null;
  teste: { em: string; ok: boolean; valido: boolean; motivo: string | null; detalhe: string | null } | null;
  pede_teste_novo: boolean;
  ambiente: "producao" | "homologacao" | null;
  emissao_automatica: boolean;
  ativada_em: string | null;
  pedido: { em: string; status: string } | null;
};

export type ResultadoDoTeste = {
  ok: boolean;
  motivo: "certificado_outra_empresa" | "certificado_vencido" | "certificado" | "sefaz" | null;
  detalhe: string | null;
  cnpj_do_certificado?: string | null;
  latencia_ms?: number | null;
  em: string;
};

export type PassoDoAssistente = 1 | 2 | 3 | 4 | 5;

const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

// ── formatos ───────────────────────────────────────────────
export function fmtCnpjDaLoja(v: string | null | undefined): string {
  const d = digitos(v);
  return d.length === 14 ? maskCnpj(d) : d;
}

/** "14/03/2027". Data pura ("2027-03-14") não passa por fuso. */
export function fmtDia(v: string | null | undefined): string {
  if (!v) return "";
  const pura = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (pura) return pura[3] + "/" + pura[2] + "/" + pura[1];
  const d = new Date(v);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR");
}

/** "08/11/2026 às 14:31" */
export function fmtDiaHora(v: string | null | undefined): string {
  const d = v ? new Date(v) : null;
  if (!d || isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR") + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export const fmtNumero = (n: number) => Number(n).toLocaleString("pt-BR");

/** Só números na tela de edição; na leitura, com os pontos do estado. */
export function fmtIe(ie: string | null | undefined, uf: string | null | undefined): string {
  const d = digitos(ie);
  if (!d) return "";
  if (uf === "SP" && d.length === 12) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{3})/, "$1.$2.$3.$4");
  if (uf === "MG" && d.length === 13) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{4})/, "$1.$2.$3/$4");
  if (uf === "RJ" && d.length === 8) return d.replace(/(\d{2})(\d{3})(\d{3})/, "$1.$2.$3");
  if (uf === "AP" && d.length === 9) return d.replace(/(\d{2})(\d{3})(\d{3})(\d)/, "$1.$2.$3-$4");
  return d;
}

export function fmtCep(v: string | null | undefined): string {
  const d = digitos(v).slice(0, 8);
  return d.length > 5 ? d.slice(0, 5) + "-" + d.slice(5) : d;
}

export function nomeDoEstado(p: Pick<Prontidao, "empresa">): string {
  return p.empresa.estado || NOME_DO_ESTADO[p.empresa.uf || ""] || "seu estado";
}

/** "a Sefaz de São Paulo" ou, sem o estado, "a Sefaz do seu estado". */
export function sefazDe(p: Pick<Prontidao, "empresa">): string {
  return p.empresa.uf ? "Sefaz de " + nomeDoEstado(p) : "Sefaz do seu estado";
}

// ── itens do cartão ────────────────────────────────────────
export const PASSO_DO_ITEM: Partial<Record<ChaveDoItem, PassoDoAssistente>> = { ie: 1, endereco: 1, csc: 2, numeracao: 3, teste: 4 };

export function itemDe(p: Prontidao, chave: ChaveDoItem): ItemDaProntidao {
  return p.itens.find((i) => i.chave === chave) || { chave, pronto: false, bloqueado: false, motivo: null };
}

export const viaEquipe = (p: Prontidao) => p.caminho === "equipe";

export const soVer = (p: Prontidao) => p.pode_configurar === false;

/** "a equipe Aura liga a emissão para …": o estado ou, por outro motivo, a empresa. */
export function paraQuem(p: Prontidao): string {
  return p.caminho_motivo && p.caminho_motivo !== "estado" ? "a sua empresa" : nomeDoEstado(p);
}

export type LinhaDoItem = {
  chave: ChaveDoItem;
  estado: "ok" | "falta" | "travado" | "com_a_equipe";
  titulo: string;
  detalhe: string;
  botao: { rotulo: string; vai: PassoDoAssistente | "certificado" | "cnpj"; tipo: "pri" | "sec" | "leve" } | null;
};

function certificadoLinha(p: Prontidao, i: ItemDaProntidao): Pick<LinhaDoItem, "detalhe" | "botao"> {
  const vai = "certificado" as const;
  if (i.pronto) {
    if (!p.certificado) return { detalhe: "Cuidado pela equipe Aura.", botao: null };
    return {
      detalhe: "Vigente até " + fmtDia(p.certificado.valido_ate) + ". A gente avisa 30 dias antes de vencer.",
      botao: { rotulo: "Ver", vai, tipo: "leve" },
    };
  }
  if (i.motivo === "vencido") return { detalhe: "Venceu em " + fmtDia(p.certificado?.valido_ate) + ". Envie o certificado novo para as notas saírem.", botao: { rotulo: "Enviar o novo", vai, tipo: "sec" } };
  if (i.motivo === "outra_empresa") return { detalhe: "O certificado enviado é de outro CNPJ. Envie o desta empresa ou o da matriz.", botao: { rotulo: "Trocar certificado", vai, tipo: "sec" } };
  return { detalhe: "É o arquivo que assina as suas notas. O seu contador costuma ter.", botao: { rotulo: "Enviar", vai, tipo: "sec" } };
}

const enderecoCurto = (d: DadosDaEmpresa) =>
  [[d.rua, d.numero].filter(Boolean).join(", "), [d.cidade, d.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ");

export function linhaDoItem(p: Prontidao, chave: ChaveDoItem): LinhaDoItem {
  const i = itemDe(p, chave);
  const ok = i.pronto;
  const passo = PASSO_DO_ITEM[chave];
  const base = { chave, estado: (ok ? "ok" : i.bloqueado ? "travado" : "falta") as LinhaDoItem["estado"] };
  const abrir = (rotulo: string, tipo: "pri" | "sec" | "leve" = "sec") => ({ rotulo, vai: passo as PassoDoAssistente, tipo });
  const alterar = abrir("Alterar", "leve");

  if (chave === "cnpj") {
    return {
      ...base, titulo: "CNPJ",
      detalhe: ok ? fmtCnpjDaLoja(p.empresa.cnpj) + " · " + p.empresa.nome : "O cupom fiscal é um documento de empresa e precisa de um CNPJ.",
      botao: ok ? null : { rotulo: "Informar", vai: "cnpj", tipo: "sec" },
    };
  }
  if (chave === "certificado") return { ...base, titulo: "Certificado digital A1", ...certificadoLinha(p, i) };

  if (chave === "ie") {
    const detalhe = ok
      ? fmtIe(p.dados.ie, p.empresa.uf) + (p.situacao === "ativa" ? "" : " · confirmada por você")
      : i.motivo === "rejeitada" ? "A Sefaz não aceitou a inscrição na última nota. Confira com o seu contador e corrija aqui."
      : i.motivo === "falta_ie" || i.motivo === "ie_invalida" ? "Não achamos a sua inscrição estadual. Sem ela, a Sefaz não aceita o cupom. A gente mostra como conseguir."
      : "Já trouxemos da consulta do seu CNPJ. Falta só você conferir.";
    return { ...base, titulo: "Inscrição estadual", detalhe, botao: ok ? alterar : abrir(i.motivo === "falta_ie" ? "Informar" : "Conferir") };
  }
  if (chave === "endereco") {
    const curto = enderecoCurto(p.dados);
    return {
      ...base, titulo: "Endereço e município",
      detalhe: ok ? curto + (p.dados.ibge ? " · código do município " + p.dados.ibge : "")
        : i.motivo === "falta_endereco" || !curto ? "Falta o endereço da loja. Com o CEP, a gente preenche o resto."
        : curto + ". Falta conferir.",
      botao: ok ? alterar : abrir("Conferir"),
    };
  }
  if (chave === "csc") {
    const detalhe = ok
      ? (p.csc ? "Identificador " + p.csc.id + " · código terminado em ••••" + p.csc.final : "Cuidado pela equipe Aura.")
      : i.motivo === "rejeitado" ? "A Sefaz não aceitou o código na última nota. Copie e cole de novo, direto do portal dela."
      : i.motivo === "credenciar" ? "A Sefaz ainda não liberou a sua empresa para emitir. Faça o credenciamento no portal dela e emita a nota de novo."
      : i.motivo === "liberar_producao" ? "O código já está guardado. Falta liberar o ambiente de produção no SIARE."
      : "Um código que só a Sefaz do seu estado entrega. A gente mostra o caminho.";
    return { ...base, titulo: "CSC (código da Sefaz)", detalhe, botao: ok ? (p.csc ? alterar : null) : abrir(i.motivo === "falta" ? "Informar" : "Conferir") };
  }
  if (chave === "numeracao") {
    return {
      ...base, titulo: "Numeração das notas",
      detalhe: ok
        ? (p.numeracao ? "Série " + p.numeracao.serie + " · a próxima nota sai com o número " + fmtNumero(p.numeracao.proximo_numero) : "Cuidada pela equipe Aura.")
        : "Conte se você já emitia nota em outro sistema, para não repetir número.",
      botao: ok ? (p.numeracao && p.situacao !== "ativa" ? alterar : null) : abrir("Escolher"),
    };
  }

  // teste de conexão ou, no estado que a equipe liga, o pedido
  if (viaEquipe(p)) {
    const pedido = p.pedido && !ok;
    return {
      ...base, estado: pedido ? "com_a_equipe" : base.estado, titulo: "Ativação pela equipe Aura",
      detalhe: ok ? "Emissão ligada pela equipe Aura."
        : pedido ? "Pedido feito em " + fmtDiaHora(p.pedido!.em) + ". A equipe Aura liga a emissão para " + paraQuem(p) + " e fala com você pelo WhatsApp."
        : i.bloqueado ? "Libera quando os itens acima estiverem prontos."
        : "Um pedido rápido: a equipe Aura liga a emissão para " + paraQuem(p) + " e combina tudo com você.",
      botao: ok ? null : pedido ? abrir("Ver pedido", "leve") : abrir("Pedir ativação", i.bloqueado ? "sec" : "pri"),
    };
  }
  return {
    ...base, titulo: "Teste de conexão com a Sefaz",
    detalhe: ok ? (p.teste ? "A Sefaz respondeu em " + fmtDiaHora(p.teste.em) + "." : "A sua loja já emite.")
      : i.bloqueado ? "Libera quando os itens acima estiverem prontos."
      : i.motivo === "testar_de_novo" && p.situacao === "ativa" ? "Algo mudou na configuração. Faça um teste novo para conferir. As suas notas continuam ligadas."
      : i.motivo === "testar_de_novo" ? "O último teste não vale mais. É rápido: teste de novo e ligue."
      : "Uma pergunta rápida à Sefaz, sem emitir nota nenhuma.",
    botao: ok ? null : abrir("Testar agora", i.bloqueado ? "sec" : "pri"),
  };
}

// ── cabeçalho do cartão ────────────────────────────────────
export function subtituloDoCartao(p: Prontidao): string {
  const falta = p.total - p.prontos;
  const estado = paraQuem(p);
  if (viaEquipe(p) && falta <= 1) {
    return p.pedido
      ? "Tudo preenchido. Agora é com a gente: a equipe Aura liga a emissão para " + estado + " e fala com você."
      : "Tudo preenchido. Falta só pedir à equipe Aura para ligar a emissão para " + estado + ".";
  }
  if (falta === 1) return itemDe(p, "teste").pronto ? "Falta só um passo para o cupom fiscal sair direto do Caixa." : "Falta só o teste com a Sefaz para o cupom fiscal sair direto do Caixa.";
  if (falta === 0) return "Tudo conferido. Falta só ligar as suas notas.";
  return "Faltam " + falta + " passos para o cupom fiscal sair direto do Caixa. Dá para fazer sozinho, em uns 10 minutos, e o progresso fica salvo.";
}

/** Para onde leva o botão principal: o primeiro item que falta. */
export function destinoDoBotao(p: Prontidao): PassoDoAssistente | "certificado" | "cnpj" {
  const falta = p.itens.find((i) => !i.pronto);
  if (!falta) return 4;
  if (falta.chave === "cnpj" || falta.chave === "certificado") return falta.chave;
  return PASSO_DO_ITEM[falta.chave] || 1;
}

// ── consolidado ────────────────────────────────────────────
export const NOME_CURTO: Record<ChaveDoItem, string> = {
  cnpj: "CNPJ", certificado: "certificado", ie: "inscrição estadual", endereco: "endereço", csc: "CSC", numeracao: "numeração", teste: "teste",
};

export type ResumoDaEmpresa = { grupo: "emitindo" | "preparo" | "equipe"; tom: "verde" | "ambar" | "roxo"; texto: string; botao: string };

export function resumoDaEmpresa(p: Prontidao): ResumoDaEmpresa {
  const faltam = p.itens.filter((i) => !i.pronto);
  if (p.situacao === "ativa") {
    if (faltam.length) return { grupo: "emitindo", tom: "ambar", texto: "Emitindo · confira " + lista(faltam.map((i) => NOME_CURTO[i.chave])), botao: "Conferir" };
    return { grupo: "emitindo", tom: "verde", texto: p.ativada_em ? "Emitindo desde " + fmtDia(p.ativada_em) : "Emitindo", botao: "Ver" };
  }
  if (p.situacao === "com_a_equipe") return { grupo: "equipe", tom: "roxo", texto: "Ativação com a equipe Aura", botao: "Ver pedido" };
  if (p.situacao === "sem_cnpj") return { grupo: "preparo", tom: "ambar", texto: "Precisa de um CNPJ", botao: "Ver" };
  const nomes = faltam.map((i) => (i.chave === "teste" && viaEquipe(p) ? "ativação" : NOME_CURTO[i.chave]));
  return {
    grupo: "preparo", tom: "ambar",
    texto: nomes.length > 3 ? "Faltam " + nomes.length + " passos" : (nomes.length === 1 ? "Falta " : "Faltam ") + lista(nomes),
    botao: p.prontos <= 2 ? "Começar" : "Continuar",
  };
}

function lista(v: string[]): string {
  return v.length <= 1 ? v.join("") : v.slice(0, -1).join(", ") + " e " + v[v.length - 1];
}

// ── passo 3 ────────────────────────────────────────────────
export function previaDaNumeracao(f: { jaEmitia: "sim" | "nao" | null; ambos: boolean; serie: string; ultimo: string; serieAura: string }): { serie: string; proximo: string } | null {
  if (!f.jaEmitia) return null;
  if (f.jaEmitia === "nao") return { serie: "2", proximo: "1" };
  if (f.ambos) return { serie: digitos(f.serieAura) || "2", proximo: "1" };
  const n = digitos(f.ultimo);
  return { serie: digitos(f.serie) || "1", proximo: n ? fmtNumero(Number(n) + 1) : "—" };
}

// ── passo 4: o que pode ter dado errado ────────────────────
export type Causa = { chave: string; icone: string; titulo: string; texto: string; botao: string; vai: PassoDoAssistente | "certificado" };

export function causasDoTeste(p: Prontidao, r: Pick<ResultadoDoTeste, "motivo" | "cnpj_do_certificado">): { causas: Causa[]; provavel: string | null } {
  const doCert = r.cnpj_do_certificado ? " pertence ao CNPJ " + fmtCnpjDaLoja(r.cnpj_do_certificado) : " é de outro CNPJ";
  const cert: Causa = r.motivo === "certificado_vencido"
    ? { chave: "certificado", icone: "shield", titulo: "O certificado venceu", texto: "O certificado digital vale por um ano. Envie o novo e teste de novo.", botao: "Trocar certificado", vai: "certificado" }
    : r.motivo === "certificado"
    ? { chave: "certificado", icone: "shield", titulo: "Não conseguimos abrir o certificado", texto: "Envie de novo o arquivo do certificado A1, com a senha dele.", botao: "Trocar certificado", vai: "certificado" }
    : {
        chave: "certificado", icone: "shield", titulo: "O certificado é de outra empresa",
        texto: "O certificado enviado" + (r.motivo === "certificado_outra_empresa" ? doCert : " precisa ser desta empresa ou da matriz") + ", e esta empresa é a " + fmtCnpjDaLoja(p.empresa.cnpj) + ". Acontece muito quando a mesma pessoa tem duas empresas.",
        botao: "Trocar certificado", vai: "certificado",
      };
  const causas: Causa[] = [
    cert,
    { chave: "csc", icone: "lock", titulo: "O CSC foi digitado com algum erro", texto: "Uma letra trocada já basta. Copie e cole de novo, direto do portal da Sefaz.", botao: "Corrigir o CSC", vai: 2 },
    { chave: "ie", icone: "building", titulo: "A inscrição estadual está inativa ou é de outro estado", texto: "Se a inscrição foi suspensa ou ainda não foi liberada, a Sefaz recusa. Confira com o seu contador ou no portal da Sefaz.", botao: "Revisar os dados", vai: 1 },
  ];
  if (p.empresa.uf === "MG") {
    causas.push({ chave: "mg", icone: "lock", titulo: "Falta liberar o ambiente de produção no SIARE", texto: "Em Minas Gerais, depois do credenciamento é preciso esperar 2 horas e pedir a liberação em Documentos Eletrônicos › Liberação de acesso ao ambiente de produção.", botao: "Ver como liberar", vai: 2 });
  }
  return { causas, provavel: r.motivo && r.motivo !== "sefaz" ? "certificado" : null };
}

/** Ponto da aba "Emitir NFC-e". */
export function pontoDaAbaNfce(p: Prontidao | null | undefined): "ok" | "aviso" | undefined {
  if (!p || p.situacao === "sem_cnpj") return undefined;
  return p.situacao === "ativa" && p.prontos === p.total ? "ok" : "aviso";
}

/** Mensagem pronta do WhatsApp: empresa e onde a pessoa parou. Nunca o CSC. */
export function mensagemDeAjuda(p: Prontidao | null, onde: string): string {
  const quem = p ? " Empresa: " + p.empresa.nome + (p.empresa.cnpj ? " (CNPJ " + fmtCnpjDaLoja(p.empresa.cnpj) + ")" : "") + "." : "";
  return "Oi! Preciso de ajuda para preparar o cupom fiscal (NFC-e) na Aura." + quem + " Parei em: " + onde + ".";
}

/** Backend sem a rota (404) ou sem a tabela (503): a tela fica como era. */
export function rotaAindaNaoExiste(e: any): boolean {
  return !!e && (e.status === 404 || (e.data && e.data.code) === "ATIVACAO_INDISPONIVEL" || e.code === "ATIVACAO_INDISPONIVEL");
}
