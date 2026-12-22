// ============================================================
// AURA. — Cupom fiscal (NFC-e): passo a passo de cada estado (F1-8, 20/12/2026)
//
// UM arquivo só com o que muda por estado, para corrigir sem mexer na tela:
//   PASSOS_DO_CSC ....... credenciamento e CSC (passo 2 do assistente)
//   PASSOS_DA_IE_DO_MEI . como o MEI consegue a inscrição estadual (passo 1)
//   CONSULTA_DA_IE ...... consulta pública do estado, sem login
//
// Regras do texto:
//   - só o que foi lido em página oficial (fonte e data em cada bloco). O que
//     a pesquisa deixou como "não confirmado" não entra como fato;
//   - sem a consulta nacional (CCC): ela pede login gov.br;
//   - estado sem passo próprio usa o texto genérico, e diz "Fazenda do
//     estado" (em Rondônia, por exemplo, o órgão se chama Sefin);
//   - **trecho** sai em negrito.
//
// Pesquisa completa: reforma-2027/ie-mei-por-estado.md (leitura em 20/12/2026).
// ============================================================

export type Passo = { texto: string; link?: { rotulo: string; url: string } };

export const NOME_DO_ESTADO: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul",
  MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí",
  RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

const EM_O = new Set(["AC", "AP", "AM", "CE", "DF", "ES", "MA", "PA", "PR", "PI", "RJ", "RN", "RS", "TO"]);
const EM_A = new Set(["BA", "PB"]);

/** "em São Paulo", "no Rio de Janeiro", "na Bahia". */
export function noEstado(uf: string): string {
  const nome = NOME_DO_ESTADO[uf];
  if (!nome) return "no seu estado";
  return (EM_O.has(uf) ? "no " : EM_A.has(uf) ? "na " : "em ") + nome;
}

// ── Passo 2: credenciamento e CSC ──────────────────────────
/** Abas do passo a passo, na ordem do mockup. */
export const ESTADOS_COM_PASSO_DO_CSC = ["SP", "AP", "RJ", "MG"] as const;

const CSC_GENERICO: Passo[] = [
  { texto: "**Entre no portal da Secretaria da Fazenda do seu estado**, na área de NFC-e (Nota Fiscal de Consumidor Eletrônica)." },
  { texto: "Se for a primeira vez, **faça o credenciamento para emitir NFC-e**." },
  { texto: "Procure a opção de **gerar o CSC** (às vezes chamado de “token”) do ambiente de produção." },
  { texto: "**Copie o identificador (ID) e o código** e cole aqui ao lado." },
];

const PASSOS_DO_CSC: Record<string, { passos: Passo[]; nota?: string }> = {
  // Fonte: Sefaz-SP, NFC-e > Serviços e Perguntas Frequentes; Portaria SRE
  // 40/2024 (credenciamento obrigatório, por estabelecimento). Lido em 20/12/2026.
  // https://portal.fazenda.sp.gov.br/servicos/nfce/Paginas/Servicos.aspx
  SP: {
    passos: [
      {
        texto: "**Entre no portal da NFC-e da Secretaria da Fazenda de São Paulo.**",
        link: { rotulo: "Abrir o portal da NFC-e de SP", url: "https://www.nfce.fazenda.sp.gov.br/NFCeSiteContribuinte/?c=s" },
      },
      { texto: "**Acesse com o certificado digital da empresa**, o mesmo A1 que você já enviou para a Aura." },
      { texto: "Se for a primeira vez, faça o **“Credenciamento na NFC-e (com validade jurídica)”**. Ele é obrigatório, um para cada loja. Depois, em **“Gerenciar Código de Segurança (com validade jurídica)”**, gere o **CSC de produção**." },
      { texto: "**Copie o identificador (ID) e o código** que aparecem na tela e cole aqui ao lado." },
    ],
  },
  // Fonte: mockup aprovado em 08/11/2026 (fontes de terceiros; conferir com um
  // contador do estado). Sem leitura de página oficial em 20/12/2026.
  AP: {
    passos: [
      {
        texto: "**Entre no SATE, o sistema da Secretaria da Fazenda do Amapá (Sefaz-AP).**",
        link: { rotulo: "Abrir o SATE da Sefaz-AP", url: "https://www.sefaz.ap.gov.br/sate" },
      },
      { texto: "**Acesse com o usuário e a senha da empresa no SATE.** Se não tiver, o seu contador costuma ter." },
      { texto: "Se ainda não tiver, **peça o credenciamento para emitir NFC-e**. Quando ele for aprovado, use a opção **“Gerar CSC”**." },
      { texto: "**Copie o identificador (ID) e o código** e cole aqui ao lado." },
    ],
  },
  // Fonte: Manual da NFC-e da Sefaz-RJ, versão de 16/07/2025, p. 24, 26 e 27
  // (credenciamento automático para quem está habilitado no ICMS). O login da
  // tela do CSC NÃO foi confirmado, por isso o passo 2 não o afirma. Lido em
  // 20/12/2026.
  // https://portal.fazenda.rj.gov.br/dfe/wp-content/uploads/sites/17/2023/01/DF-e_NFC-e.pdf
  RJ: {
    passos: [
      {
        texto: "**Entre na página de CSC da Secretaria de Fazenda do Rio de Janeiro.**",
        link: { rotulo: "Abrir o Gerenciamento de CSC do RJ", url: "https://www4.fazenda.rj.gov.br/sefaz-dfe-csc/paginas/identificacao.jsf" },
      },
      { texto: "**Entre com o acesso que a página pedir.** Tenha à mão o certificado digital da empresa, o mesmo A1 que você já enviou para a Aura." },
      { texto: "Na opção **“Geração e Manutenção de CSC”**, gere o código do **ambiente de produção**. O credenciamento é automático para quem tem a inscrição estadual habilitada: falta só o CSC." },
      { texto: "**Copie o identificador (ID) e o código** e cole aqui ao lado." },
    ],
    nota: "Se a página da Sefaz-RJ mostrar um aviso de bloqueio de endereço de internet, tente de outra conexão, como a internet do celular.",
  },
  // Fonte: serviço de credenciamento da SEF-MG (29/11/2024) e mockup aprovado.
  // As páginas oficiais divergem sobre o caminho do MEI (SIARE ou Fale
  // Conosco): mantido o passo do mockup, com a linha de ajuda. Lido em 20/12/2026.
  // https://www.mg.gov.br/servico/credenciar-junto-sef-como-emissor-de-documentos-fiscais-eletronicos-nf-e-nfc-e-bp-e-ct-e-e-ct-e-os
  MG: {
    passos: [
      {
        texto: "**Entre no SIARE, o sistema da Secretaria de Fazenda de Minas Gerais (SEF-MG).**",
        link: { rotulo: "Abrir o SIARE", url: "https://www2.fazenda.mg.gov.br/sol/" },
      },
      { texto: "Em **“Usuário”**, escolha **“Inscrição Estadual”** e entre com a inscrição estadual, o **CPF do responsável máster** e a senha." },
      { texto: "No menu ao lado, abra **Documentos Eletrônicos › Credenciar Emissor**, escolha a inscrição estadual e clique em **“Emitir”** na linha da NFC-e. Preencha o responsável e o tipo de certificado (A1) e confirme." },
      { texto: "A tela final mostra o **CSC e o identificador (ID)**. Copie os dois e cole aqui ao lado. Já era credenciado? Eles aparecem em **Documentos Eletrônicos › Atualizar Emissor**." },
      { texto: "**Espere 2 horas** e volte ao SIARE em **Documentos Eletrônicos › Liberação de acesso ao ambiente de produção**. É esse passo que deixa a Sefaz-MG aceitar as suas notas fiscais de verdade." },
    ],
  },
};

// Fonte: Receita Estadual do RS, "Inscrição Estadual MEI" (itens de 10/09/2024
// a 17/11/2026) e "Geração e manutenção do CSC" (sem data). Lido em 20/12/2026.
// https://atendimento.receita.rs.gov.br/inscricao-estadual-mei
const CSC_RS_MEI: Passo[] = [
  {
    texto: "**Entre no Portal MEI da Receita Estadual do Rio Grande do Sul**, com o seu login gov.br.",
    link: { rotulo: "Abrir o Portal MEI do RS", url: "https://mei.sefaz.rs.gov.br/portal" },
  },
  { texto: "Abra o cartão **“CSC (Código de Segurança NF-e) para MEI”** e gere o código de produção." },
  { texto: "**Copie o identificador (ID) e o código** e cole aqui ao lado." },
];
const CSC_RS: Passo[] = [
  {
    texto: "**Entre na página de CSC da Receita Estadual do Rio Grande do Sul** com o certificado digital da empresa.",
    link: { rotulo: "Abrir a página de CSC do RS", url: "https://www.sefaz.rs.gov.br/NFCE/NFC-TOK-MAN.aspx" },
  },
  { texto: "Gere o **CSC de produção**." },
  { texto: "**Copie o identificador (ID) e o código** e cole aqui ao lado." },
];

export function passosDoCsc(uf: string | null, mei: boolean): { passos: Passo[]; nota?: string } {
  if (uf === "RS") return { passos: mei ? CSC_RS_MEI : CSC_RS };
  return (uf && PASSOS_DO_CSC[uf]) || { passos: CSC_GENERICO };
}

// ── Passo 1: a inscrição estadual ──────────────────────────
const PASSOS_DA_IE_DO_MEI: Record<string, Passo[]> = {
  // Fonte: Sefaz-SP, "Abertura de Empresas e Inscrição Estadual" (sem data).
  // Sem taxa; prazo não informado. Lido em 20/12/2026.
  // https://portal.fazenda.sp.gov.br/servicos/cadesp/Paginas/Abertura-de-Empresas.aspx
  SP: [
    {
      texto: "**Entre no Portal do Empreendedor (gov.br) e peça a inscrição estadual.** Em São Paulo o MEI pede por lá, sem taxa.",
      link: { rotulo: "Abrir o Portal do Empreendedor", url: "https://www.gov.br/empresas-e-negocios/pt-br/empreendedor" },
    },
    { texto: "Se a Fazenda pedir algum documento, **responda pelo SIPET**, o sistema de pedidos dela. Sem resposta no prazo, o pedido é negado." },
    { texto: "Quando o número sair, **confira na consulta pública** e volte aqui." },
  ],
  // Fonte: Sefaz-RJ, "Microempreendedor Individual (MEI)" (25/02/2025). Custo e
  // prazo real não confirmados. Lido em 20/12/2026.
  // https://portal.fazenda.rj.gov.br/cadastro/inicio/regin-pedido-de-inscricao-e-alteracao/microempreendedor-individual-mei/
  RJ: [
    {
      texto: "**Entre no portal da Jucerja**, a Junta Comercial, e abra **Serviços › REGIN › Serviços REGIN › “Pedido de Legalização de Inscrição”**. O acesso é com o usuário do REGIN; se não tiver, crie na hora.",
      link: { rotulo: "Abrir o portal da Jucerja", url: "https://www.jucerja.rj.gov.br" },
    },
    { texto: "Escolha o seu município e, no órgão de registro, **“Junta Comercial do Estado do Rio de Janeiro”**." },
    { texto: "Na pergunta sobre o documento já estar registrado, marque **“Não”**: é isso que leva o pedido para a Fazenda. Depois, escolha o evento **“Legalização/ Atualização de Inscr. Receita Estadual”** e informe o CNPJ." },
    { texto: "**Acompanhe a resposta no próprio REGIN.** Com a inscrição aprovada, o credenciamento é automático e falta só o CSC." },
  ],
  // Fonte: Receita Estadual do RS (17/11/2026). Lido em 20/12/2026.
  // https://atendimento.receita.rs.gov.br/o-microempreendedor-individual-mei-deve-ter-inscricao-estadual
  RS: [
    { texto: "No Rio Grande do Sul, a inscrição do MEI que vende produtos **sai sozinha no dia seguinte ao CNPJ**. Não precisa pedir." },
    { texto: "**Confira o número na consulta pública**, com o seu CNPJ, e informe aqui. O MEI que só presta serviço não recebe inscrição estadual: para ele, a nota certa é a NFS-e." },
  ],
};

const IE_GENERICO: Passo[] = [
  { texto: "**Peça a inscrição estadual na Fazenda do seu estado ou com o seu contador.**" },
  { texto: "Quando o número sair, é só voltar aqui e informar. O que você já preencheu fica guardado." },
];

/** Como conseguir a inscrição. O passo próprio do estado foi lido só para o MEI. */
export function passosDaIe(uf: string | null, mei: boolean): Passo[] {
  return (mei && uf && PASSOS_DA_IE_DO_MEI[uf]) || IE_GENERICO;
}

// Consulta pública de cada estado, por CNPJ e sem login. MG ficou de fora: a
// tela que existe já pede a inscrição.
//   SP: Cadesp, "Consulta Pública do Cadastro".
//   RS: consulta de contribuinte da Sefaz-RS.
//   RJ: CISC, link publicado na área de Cadastro da Sefaz-RJ.
//   RO: "SINTEGRA"/"Consulta Pública REDESIM" na página inicial da Sefin.
// Lido em 20/12/2026.
const CONSULTA_DA_IE: Record<string, { rotulo: string; url: string }> = {
  SP: { rotulo: "Conferir no Cadesp (Consulta Pública do Cadastro)", url: "https://www.cadesp.fazenda.sp.gov.br" },
  RS: { rotulo: "Conferir na consulta de contribuinte do RS", url: "https://www.sefaz.rs.gov.br/consultas/contribuinte" },
  RJ: { rotulo: "Conferir na consulta da Sefaz-RJ (CISC)", url: "https://sucief-sincad-web.fazenda.rj.gov.br/sincad-web/index.jsf" },
  RO: { rotulo: "Conferir na consulta pública da Sefin", url: "http://portalcontribuinte.sefin.ro.gov.br/Publico/parametropublica.jsp" },
};

export function consultaDaIe(uf: string | null): { rotulo: string; url: string } | null {
  return (uf && CONSULTA_DA_IE[uf]) || null;
}

/** Como a inscrição aparece no comprovante, para o campo vazio. */
export const EXEMPLO_DA_IE: Record<string, string> = {
  SP: "000.000.000.000", MG: "000.000.000/0000", RJ: "00.000.000", AP: "00.000.000-0",
};

// ── Passo 4: estado que a equipe Aura liga ─────────────────
/**
 * RO, só MEI: o regulamento aponta a Nota Fiscal Avulsa e o aplicativo Nota
 * Fiscal Fácil (Decreto 31.961, de 25/08/2026, lido em 20/12/2026). Texto
 * fechado pela coordenação em 20/12/2026.
 */
export function textoDaAtivacao(uf: string | null, estado: string, mei: boolean): string {
  if (uf === "RO" && mei) {
    return "Em Rondônia, o governo oferece ao MEI o aplicativo Nota Fiscal Fácil. Se quiser emitir pela Aura, peça a ativação e a gente confere com a Fazenda do estado.";
  }
  return "Para " + estado + ", quem liga a emissão é a equipe Aura. Você já deixou tudo preenchido; com o seu pedido, a gente prepara a ligação com a Fazenda do estado e fala com você para combinar a primeira nota fiscal.";
}

/** A equipe liga por causa da empresa (regime ou reativação), não do estado. */
export const TEXTO_DA_ATIVACAO_DA_EMPRESA = "Para a sua empresa, quem liga a emissão é a equipe Aura. Com o seu pedido, a gente confere tudo e fala com você para combinar os próximos passos.";

/** O passo a passo em texto corrido, para mandar ao contador. */
export function passosEmTexto(titulo: string, passos: Passo[]): string {
  const limpo = (t: string) => t.replace(/\*\*/g, "").replace(/ e cole aqui ao lado\.$/, " e mande para a loja colar na Aura.");
  return [titulo, ...passos.map((p, i) => (i + 1) + ". " + limpo(p.texto) + (p.link ? " " + p.link.url : ""))].join("\n");
}
