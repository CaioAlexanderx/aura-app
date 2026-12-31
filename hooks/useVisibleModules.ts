import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { permissionsQueryKey } from "@/utils/permissionsQueryKey";
import { estaEmConsulta } from "@/utils/estoqueConsulta";

var MODULE_PLAN_MAP: Record<string, string> = {
  painel: 'essencial', financeiro: 'essencial', nfe: 'essencial',
  contabilidade: 'essencial', suporte: 'essencial', pdv: 'essencial',
  estoque: 'essencial', configuracoes: 'essencial',
  // 30/12/2026 -- "Meu ano" (/meu-ano): o ano da loja MEI contra o limite, com
  // as vendas e as notas do mes. Chave PROPRIA (regra 3), Essencial, como o
  // Financeiro. O menu so mostra na loja MEI (soNaLojaMei, em
  // utils/meuAno). O backend (services/modules.js) ainda NAO conhece a chave.
  meu_ano: 'essencial',
  // 30/10/2026 -- Fornecedores ganha modulo proprio. O item /fornecedores do
  // NAV usava mod "estoque" emprestado (regra 3), e quem so consulta o estoque
  // herdaria uma tela com custo e escrita. Mesmo plano e mesma permissao do
  // estoque: ninguem ganha nem perde acesso. O backend (services/modules.js)
  // ainda NAO conhece a chave (mesmo caso de "os" e "cupons").
  fornecedores: 'essencial',
  // 11/11/2026 -- Conferencia de estoque (p-108): contar a prateleira,
  // ver as diferencas e ajustar (app/(tabs)/conferencia-estoque/*). Chave
  // PROPRIA (regra 3), nunca o "estoque". Essencial: o Essencial ve a funcao
  // inteira (decisao do Caio), e o Negocio/Expansao herdam pelo nivel. O
  // backend (services/modules.js) ainda NAO conhece a chave (mesmo caso de
  // "fornecedores"), entao ela fica fora do catalogo do ClientsAdmin por ora.
  conferencia_estoque: 'essencial',
  // 18/12/2026 -- Validades (perfumaria, fase 1): lotes vencidos e a vencer,
  // "Tirar do estoque" e o aviso no Caixa. Chave PROPRIA (regra 3), mesmo
  // plano do Estoque. O item do NAV so aparece com o controle de lote e
  // validade ligado (`loteToggle`, filtrado no _layout). O backend
  // (services/modules.js) ainda NAO conhece a chave (mesmo caso de
  // 'conferencia_estoque'); as rotas conferem a permissao de Estoque.
  validades: 'essencial',
  // 18/12/2026 -- Kits e presentes (Perfumaria, fase 2): chave PROPRIA (regra
  // 3), mesmo plano do Estoque. O menu so mostra com "Vender kits" ligado
  // (pdv_settings.kits; ausente = so a frente perfumaria).
  kits: 'essencial',
  // 28/12/2026 -- Historico do produto (/estoque/historico): o que entrou, saiu
  // e o que falta de um produto. Chave PROPRIA (regra 3), mesmo plano do
  // Estoque, sem item no menu: abre pela linha do Estoque, pelo cadastro, pela
  // venda e pelo Relatorio. O backend confere a permissao de Estoque.
  'estoque.historico_produto': 'essencial',
  // 30/12/2026 -- Avisar clientes (/estoque/avisar-clientes): as artes do que
  // esta acabando e do que voltou. Chave PROPRIA (regra 3), mesmo plano do
  // Estoque, sem item no menu: abre pela linha do Canal Digital e pelo aviso
  // do Painel.
  'estoque.artes': 'essencial',
  // 30/12/2026 -- O mes da loja (/mes-da-loja): a hora mais cheia, a novidade e
  // as mais vendidas do mes que fechou. Chave PROPRIA (regra 3), mesmo plano do
  // Painel, sem item no menu: abre pelo aviso do Painel, do dia 1 ao dia 7.
  'painel.mes_da_loja': 'essencial',
  // 31/12/2026 -- Venda de ensaio (/pdv/ensaio): uma venda de mentira, que nao
  // grava nada. Chave PROPRIA (regra 3), mesmo plano do Caixa, sem item no menu:
  // abre pelo Painel de estreia.
  'caixa.ensaio': 'essencial',
  // 30/12/2026 -- Guardar os vendidos (/estoque/vendidos-sem-cadastro): o que
  // saiu so pelo valor vira produto. Chave PROPRIA (regra 3), mesmo plano do
  // Estoque, sem item no menu.
  'estoque.vendidos_sem_cadastro': 'essencial',
  // 30/12/2026 -- Indicacao (/indicacao, 6.2): o convite e o andamento de cada
  // uma. Chave PROPRIA (regra 3), sem item no menu: abre por Plano e conta. So o
  // dono da conta ve (o backend confere) e so com INDICACAO_TELA_ENABLED la.
  indicacao: 'essencial',
  // 30/12/2026 -- avisar quando chegar (/estoque/quem-esperava).
  'estoque.avisar_chegada': 'essencial',
  // 13/10/2026 -- pagina "Black Friday" (/black-friday): funcoes da temporada
  // de fim de ano reunidas (o que vai faltar, assento de temporada, vale-troca
  // no cupom). Chave PROPRIA (regra 3), mesmo plano do Estoque
  // (essencial). A pagina so existe de 13/10/2026 a 02/02/2027
  // (constants/blackFriday.ts) e cada secao some sozinha se a loja nao tem a
  // funcao (permissao, visao consolidada). O backend (services/modules.js)
  // ainda NAO conhece a chave: PUT de override com "black_friday" volta 400,
  // entao ela fica fora do catalogo do ClientsAdmin por ora.
  black_friday: 'essencial',
  // 14/11/2026 -- secao "Black Friday na loja online" da pagina Black Friday
  // (p-120): monta os descontos e liga a faixa da loja online. Chave PROPRIA
  // (regra 3), nunca o black_friday nem o canal. Negocio, como o Canal
  // Digital (a loja online): no Essencial a secao some. O backend
  // (services/modules.js) ainda NAO conhece a chave, entao ela fica fora do
  // catalogo do ClientsAdmin por ora; a rota da campanha tem o proprio
  // requirePlan('negocio','expansao').
  'black_friday.loja_online': 'negocio',
  // 11/05/2026 -- Clientes basico movido pro Essencial (gate de plano
  // removido em private.js do backend). Limite 1000 registros; CRM
  // avancado (ranking, retencao, aniversariantes, crediario) continua
  // gateado por Negocio+ no proprio modulo Clientes via tabs.
  clientes: 'essencial',
  // 12/05/2026 -- PLAN-02: Equipe basica (CRUD de funcionarios/vendedores)
  // movida pro Essencial. Limite 3 ativos. Folha de pagamento de fato
  // (salario, holerite, comissao, ranking) continua Negocio+ via UpgradeCard
  // dentro do proprio modulo.
  folha: 'essencial',
  // 15/05/2026 -- vendas e crediario ganham modulos proprios, separados do pdv.
  // Antes herdavam visibilidade de pdv (quem via Caixa via Vendas automaticamente).
  // Agora cada um tem sua chave de permissao independente.
  vendas: 'essencial',
  // 17/11/2026 -- Pedido separado de venda (p-63e/f): aba "Pedidos" em
  // Vendas. Aba, nao item de menu (sem NAV, como 'financeiro.relatorios'),
  // com chave PROPRIA (regra 3). Essencial (pendencia 1 do mockup). O
  // backend conhece a chave (Aura-backend#1073). Atras da trava
  // PEDIDO_LIBERADO (utils/pedidoLiberado.ts).
  'vendas.pedidos': 'essencial',
  // 25/11/2026 -- Venda condicional (C4): aba "Condicionais" em Vendas, a
  // segunda. Aba, nao item de menu (o item "Vendas" segue com mod "vendas"),
  // com chave PROPRIA (regra 3). Essencial. Atras da trava
  // CONDICIONAL_LIBERADA (utils/condicionalLiberada.ts).
  'vendas.condicionais': 'essencial',
  // 14/09/2026 -- Ordem de Servico ganha modulo proprio. Antes o item /os do
  // NAV usava mod "pdv" emprestado. Mesmo plano minimo do pdv (essencial) pra
  // ninguem ganhar nem perder acesso; o opt-in continua sendo o toggle
  // pdv_settings.os_enabled (filtrado no _layout, nao aqui). O backend
  // (services/modules.js) ainda NAO conhece a chave: PUT de override com "os"
  // volta 400, entao ela fica fora do catalogo do ClientsAdmin por ora.
  os: 'essencial',
  // 14/09/2026 -- Cupons ganha modulo proprio, mesmo racional da OS acima:
  // o item /cupons do NAV usava mod "pdv" emprestado. Mesmo plano minimo do
  // pdv; backend (services/modules.js) ainda NAO conhece "cupons", entao a
  // chave fica fora do catalogo do ClientsAdmin por ora.
  cupons: 'essencial',
  crediario: 'negocio',
  // 10/10/2026 -- Configuracoes do Crediario (app/(tabs)/crediario/settings)
  // passam a abrir dentro do shell. Subtela do modulo, sem item de menu:
  // chave PROPRIA (regra 3), mesmo plano do crediario -- como otica.config.
  'crediario.config': 'negocio',
  // 30/12/2026 -- Aparecer nas respostas do ChatGPT e do Gemini
  // (/canal/nas-respostas): subtela do Canal Digital, sem item de menu; chave
  // PROPRIA (regra 3), mesmo plano do canal.
  'canal.nas_respostas': 'negocio',
  // 30/12/2026 -- "Anotar um fiado" (/crediario/anotar) e quem vence no dia
  // (/crediario/vencem). Sem item de menu; chave PROPRIA (regra 3) para cada
  // tela, mesmo plano do crediario. O backend (services/modules.js) ainda NAO
  // conhece as chaves; as rotas conferem o plano e a permissao de Vendas.
  'crediario.anotar': 'negocio',
  'crediario.vencem': 'negocio',
  // 30/12/2026 -- caderno de fiado por foto: mandar e conferir. Sem item no
  // menu; abrem por "Anotar fiado" e pelo aviso. O servidor ainda decide pela chave.
  'crediario.caderno': 'negocio',
  'crediario.conferir_caderno': 'negocio',
  agendamento: 'negocio',
  canal: 'negocio', whatsapp: 'negocio',
  // 30/12/2026 -- a loja online como link da bio: subtela do Canal Digital, sem
  // item de menu; chave PROPRIA (regra 3), mesmo plano do canal.
  'canal.link_da_bio': 'negocio',
  // 16/09/2026 -- Reativacao por WhatsApp (app/clientes/reativacao.tsx) ganha
  // chave PROPRIA (regra 3). A tela existia desde a Fase 7 mas era orfa: nao
  // havia item de menu nenhum apontando pra ela, e o unico jeito de chegar era
  // digitando a URL. Mesmo plano minimo do whatsapp/canal (negocio), porque
  // ela DISPARA mensagem de marketing pela mesma conta da Meta. Nunca herda o
  // mod de /clientes (que e essencial) -- seria vender disparo pra quem nao
  // tem o canal. O backend (services/modules.js) ainda NAO conhece a chave:
  // PUT de override com "clientes.reativacao" volta 400, entao ela fica fora
  // do catalogo do ClientsAdmin por ora (mesmo caso de "os" e "cupons").
  //
  // 14/10/2026 -- passa para 'essencial' (decisao do Caio, 13/10; card
  // t3-06): a regra do "toque de um clique" vale para os dois planos. A
  // lista de quem sumiu e o botao "Chamar" (wa.me, abre o WhatsApp da
  // propria loja com a mensagem pronta) sao os mesmos no Essencial e no
  // Negocio; o DISPARO pela API da Meta continua so para quem conecta o
  // numero (e a tela so o mostra no Negocio). 'whatsapp' (o canal da Meta)
  // segue 'negocio' e some no Essencial, sem botao desabilitado.
  'clientes.reativacao': 'essencial',
  // 31/12/2026 -- Cartao fidelidade (/clientes/cartao-fidelidade): a regra da
  // loja e quem completou. Chave PROPRIA (regra 3), mesmo plano de Clientes, sem
  // item no menu: abre por dentro de Clientes. So existe com settings.fidelidade.
  'clientes.fidelidade': 'essencial',
  agentes: 'expansao',
  // 30/08/2026 -- Hub Social (Aurinha): secao "Atendimento" dentro da aba
  // Agentes, com chave PROPRIA (regra da casa) para poder ser vendida como
  // add-on via module_overrides independente do resto da aba. O gate
  // comercial fino e hub_agent_settings.enabled no backend.
  hub_social: 'expansao',
  // 2026-05-21 (F2 do polish pre-Fase 7): vertical Food entra com gates
  // distintos por sub-modulo. Mesas/Pedidos/Cardapio/KDS sao basicos do
  // restaurante (Negocio). Delivery (rotas, motoboys, frete) e NFC-e
  // avancada (impressora termica, contingencia) ficam no Expansao.
  // Configuracoes (toggles, integracoes) acompanha o Essencial pra que
  // qualquer plano com food consiga ligar/desligar features no PdvSettings.
  'food.mesas':    'negocio',
  'food.pedidos':  'negocio',
  'food.cardapio': 'negocio',
  'food.kds':      'negocio',
  'food.delivery': 'expansao',
  'food.nfce':     'expansao',
  'food.config':   'essencial',
  // 2026-07-18 (F1 Aura Dojo): shell completo do dojo (grupo (dojo) em
  // /karate — Painel/Praticantes/Solicitacoes/Eventos/Anuidade/
  // Certificados/Configuracoes). Registro de FUNDACAO: o shell AINDA NAO
  // consome estas chaves (TODO F2: filtrar DOJO_NAV em
  // components/karate/DojoShell.tsx por useVisibleModules); o gate real
  // de plano/cobranca do dojo (R$140/mes) fica pra F3c. Todas 'essencial'
  // por ora — regra da casa: toda tela nova entra no mapa.
  'karate_dojo.praticantes':  'essencial',
  'karate_dojo.financeiro':   'essencial',
  'karate_dojo.eventos':      'essencial',
  'karate_dojo.certificados': 'essencial',
  'karate_dojo.config':       'essencial',
  // 15/09/2026 -- semi-vertical Otica sobre o shell Negocio. Sem shell
  // proprio: os itens entram no NAV do varejo e o opt-in e o toggle
  // pdv_settings.otica_enabled (filtrado no _layout, como a OS). Laboratorio
  // e Receitas eram Negocio ate 12/10/2026; a frente passou a valer em
  // qualquer plano (quem assinava o Essencial perdia as telas da propria
  // frente). Cada tela com chave PROPRIA (regra 3).
  'otica.laboratorio': 'essencial',
  'otica.receitas':    'essencial',
  'otica.config':      'essencial',
  // 22/09/2026 -- semi-vertical Matcon (materiais de construcao), mesmo
  // desenho da Otica acima: sem shell proprio, itens entram no NAV do
  // varejo e o opt-in e o toggle pdv_settings.matcon_enabled (filtrado
  // no _layout, como a OS e a Otica). Orcamentos/Entregas/Profissionais
  // eram Negocio ate 12/10/2026; a frente passou a valer em qualquer plano
  // (mesma decisao da Otica acima). Config e Essencial pra qualquer
  // plano conseguir abrir /matcon/config e ligar/desligar o modulo. Cada
  // tela com chave PROPRIA (regra 3 do CLAUDE.md) -- nenhuma herda de
  // outra. Ver docs/matcon-faseamento-po-ux.md secao 1 (contrato de zero
  // impacto). M0 so usa 'matcon.config' de fato (a linha do
  // PdvSettingsCard); as outras tres entram no mapa desde ja porque a
  // regra da casa e "toda tela nova entra no mapa" (mesmo padrao do
  // registro de FUNDACAO do Dojo) -- elas so passam a ser navegaveis
  // quando as telas nascerem em M1/M3.
  'matcon.orcamentos':   'essencial',
  'matcon.entregas':     'essencial',
  'matcon.profissionais':'essencial',
  // 22/09/2026 (M4): compras (sugestao + pedido de compra) com chave propria.
  'matcon.compras':      'essencial',
  'matcon.config':       'essencial',
  // 05/10/2026 -- Primeiros passos da frente (cartao no topo do Painel e do
  // Inicio do Studio, components/onboarding/PrimeirosPassosCard.tsx). Nao e
  // tela nem item de menu: e um bloco do Painel, mas com chave PROPRIA para
  // poder ser escondido por empresa (module_overrides) e por permissao sem
  // mexer no Painel. Essencial: todo plano ve os passos da propria frente
  // (passo cuja tela o plano nao libera some do cartao).
  'onboarding.primeiros_passos': 'essencial',
  // 14/10/2026 -- Check-in de entrada (app/checkin.tsx, cartao t1-12 parte 2):
  // 3 perguntas em chip depois da escolha de frente e antes do Painel. Tela
  // cheia sem item de menu (como 'crediario.config'): chave PROPRIA (regra 3)
  // para poder ser escondida por empresa (module_overrides) e por permissao.
  // Essencial: vale para todo cadastro novo; a tela filtra as opcoes que o
  // plano nao tem (somem, nunca desabilitam). O backend (services/modules.js)
  // ainda NAO conhece a chave: PUT de override volta 400, entao ela fica fora
  // do catalogo do ClientsAdmin por ora (mesmo caso de "os" e "cupons").
  'onboarding.checkin': 'essencial',
  // 18/10/2026 -- Oferta "vamos configurar juntos" (components/onboarding/
  // ConfigurarJuntosCard.tsx, card f2-04): cartao no Painel, logo abaixo dos
  // primeiros passos. Nao e tela nem item de menu: chave PROPRIA (regra 3)
  // para poder ser escondida por empresa e por permissao. Essencial: quem
  // acabou de se cadastrar. O backend (services/modules.js) ainda NAO conhece
  // a chave (mesmo caso de 'onboarding.checkin').
  'onboarding.configurar_juntos': 'essencial',
  // 19/10/2026 -- "Como voce quer trazer seus produtos?" (app/trazer-produtos.tsx,
  // card tq-34): Um por um, Quero ajuda e Planilha, para onde o check-in leva
  // quem tem de 51 a 300 produtos ou anota no caderno. Tela cheia sem item de
  // menu (como 'onboarding.checkin'): chave PROPRIA (regra 3). Essencial. O
  // backend (services/modules.js) ainda NAO conhece a chave (mesmo caso de
  // 'onboarding.checkin').
  'onboarding.trazer_produtos': 'essencial',
  // 30/12/2026 -- Entrada do ChatGPT (constants/entradaChatgpt.ts): "Sua conta
  // esta pronta" e "Cole a lista aqui", telas cheias sem item de menu, cada
  // uma com chave PROPRIA (regra 3). Essencial. O backend (services/modules.js)
  // ainda NAO conhece as chaves (mesmo caso de 'onboarding.checkin').
  'onboarding.entrada_chatgpt': 'essencial',
  'estoque.colar_lista': 'essencial',
  // 12/11/2026 -- Recebe na Aura, situacao da subconta (RA-06,
  // app/(tabs)/recebe/status.tsx). Tela sem item de menu, chave PROPRIA
  // (regra 3). O plano NAO libera nada: a tela so abre com a flag
  // RECEBE_NA_AURA_ENABLED ligada no backend e para dono/admin (o backend
  // responde 404/403 nos outros casos), ou para conta da equipe (is_staff
  // gravado no usuario) em modo previa. A chave existe para poder esconder
  // por empresa (module_overrides) e por permissao. O backend
  // (services/modules.js) ainda NAO conhece a chave.
  'recebe.status': 'essencial',
  // 13/11/2026 -- Financeiro > Relatorios (p-115a): quinta aba do Financeiro
  // (?tab=relatorios), primeiro o relatorio de Produtos. Aba, nao item de
  // menu (sem NAV, como 'crediario.config'), mas com chave PROPRIA (regra 3)
  // para poder esconder por empresa (module_overrides) e por permissao.
  // Essencial e Negocio iguais (decisao de 30/10 sobre lucro por produto):
  // nenhum gate de plano novo. Quem e "estoque so consulta" nao ve a aba
  // (o backend responde 403 ESTOQUE_SO_CONSULTA) -- filtrado na tela. O
  // backend (services/modules.js) ainda NAO conhece a chave (mesmo caso de
  // 'conferencia_estoque').
  'financeiro.relatorios': 'essencial',
  // 28/12/2026 -- a aba Calendario do Financeiro (?tab=calendario) e o cartao
  // dela no Painel. Aba, nao item de menu, com chave PROPRIA (regra 3).
  // Essencial, como o Financeiro; o crediario dentro dela segue o plano.
  'financeiro.calendario': 'essencial',
  // 16/11/2026 -- Personalizados (p-128): a frente Studio dentro do shell
  // Negocio. Mesmo desenho da Otica e do Matcon (sem shell proprio, opt-in
  // por toggle filtrado no _layout), com uma diferenca: plano NEGOCIO, o
  // mesmo requirePlan das rotas /companies/:id/studio/* do backend. No
  // Essencial os itens SOMEM, sem cadeado nem convite de upgrade. Cada tela
  // com chave PROPRIA (regra 3). O opt-in e pdv_settings.studio_enabled em
  // empresa sem vertical_active (utils/personalizados.ts). O backend
  // (services/modules.js, backend#1038) conhece as mesmas chaves.
  //   orcamentos, producao, insumos -> itens do menu (mockup p-131)
  //   galeria, pedido (detalhe do pedido), ficha (ficha tecnica do produto),
  //   loja (estilo dos personalizaveis na loja online) e config -> subtelas
  // 12/12/2026 -- Aparelhos (ap-35): Configuracoes > Aparelhos, os
  // computadores com o app da Aura para PC (lista, licenca offline e
  // bloqueio). Grupo da casca de Configuracoes, sem item no NAV (como
  // 'recebe.status'), com chave PROPRIA (regra 3). Mesmo plano do pdv: o
  // offline vale para todo plano que tem Caixa (D4; o backend recusa o
  // cadastro sem o modulo pdv). O backend (services/modules.js) ainda NAO
  // conhece a chave (mesmo caso de 'conferencia_estoque').
  aparelhos: 'essencial',
  // 16/12/2026 -- Para conferir (ap-34): pendencias das vendas feitas sem
  // internet no app para PC (estoque negativo, crediario, pagamento...) e o
  // "Conferido". Item proprio no NAV (Vendas), chave PROPRIA (regra 3). Mesmo
  // plano do pdv: o offline vale para todo plano que tem Caixa (D4). O backend
  // (services/modules.js) ainda NAO conhece a chave (mesmo caso de
  // 'aparelhos'); as rotas conferem a permissao (Aura-backend#1250).
  para_conferir: 'essencial',
  // 16/12/2026 -- Salao (Adegas e Bares, fase 1): mesas, a conta da mesa e
  // a rodada do garcom no celular, em cima da comanda do Caixa. Chaves
  // PROPRIAS (regra 3): 'salao' (item do NAV, so com comanda_enabled) e
  // 'salao.rodada' (subtela do garcom, sem item no NAV). Negocio: as rotas
  // novas do backend exigem o Negocio (no Essencial a comanda simples segue
  // no Caixa e o Salao some, sem cadeado). O backend (services/modules.js)
  // ainda NAO conhece as chaves (mesmo caso de 'para_conferir').
  salao: 'negocio',
  'salao.rodada': 'negocio',
  // 17/12/2026 -- Bar e cozinha (Adegas e Bares, fase 2): a tela de preparo
  // para TV/tablet (cartoes por setor, pronto, entregue, impressao por
  // setor). Chave PROPRIA (regra 3), item do NAV logo abaixo do Salao, so
  // com comanda_enabled. Negocio, como o Salao (o backend confere o plano
  // pelo mesmo assertSalao, lido do banco).
  bar_cozinha: 'negocio',
  // 16/12/2026 -- Noites (Adegas e Bares, fase 3): agenda de musica ao vivo,
  // couvert, cache e resultado da noite. Chave PROPRIA (regra 3), Negocio.
  noites: 'negocio',
  // 18/12/2026 -- Painel da perfumaria (Perfumaria, fase 6): chave PROPRIA
  // (regra 3). Negocio (decisao 5 do resumo: "painel no Negocio"); no
  // Essencial o item some. O menu so mostra na frente perfumaria ou com o
  // override true da equipe (utils/painelPerfumaria.painelNaFrente). O
  // backend (services/modules.js) conhece a chave: a rota
  // /companies/:id/perfumaria/painel le plano e override do banco.
  painel_perfumaria: 'negocio',
  // 19/12/2026 -- Veiculos (Mecanica e Autopecas, fase 1): lista e ficha do
  // veiculo do cliente. Chave PROPRIA (regra 3), Essencial. O menu so mostra
  // na frente 'mecanica' (company.segment, utils/frenteMecanica). O backend
  // (services/modules.js) conhece a chave.
  veiculos: 'essencial',
  // 18/12/2026 -- Recomendador da perfumaria (fase 5): "Parecido com" /
  // "Pode gostar" e "Combina com a compra" no Caixa. Chave PROPRIA (regra 3),
  // Negocio, igual a services/modules.js do backend. Nao e item de menu: a
  // caixa do Caixa pergunta ao servidor, que le plano, override e frente do
  // banco. A chave existe para o override por empresa e para a coerencia.
  recomendador_perfumaria: 'negocio',
  'personalizados.producao':   'negocio',
  'personalizados.orcamentos': 'negocio',
  'personalizados.insumos':    'negocio',
  'personalizados.galeria':    'negocio',
  'personalizados.pedido':     'negocio',
  'personalizados.ficha':      'negocio',
  'personalizados.loja':       'negocio',
  'personalizados.config':     'negocio',
};
var PLAN_LEVEL: Record<string, number> = { essencial: 0, negocio: 1, expansao: 2 };

// Mapeamento: chave de permissao do toggle -> modulos do sidebar
// REGRA: toda nova tela/modulo deve ter entrada aqui E em MODULE_PLAN_MAP.
var PERM_TO_MODULES: Record<string, string[]> = {
  // 18/12/2026 -- o Painel da perfumaria (fase 6) acompanha quem ve o Painel.
  painel:        ['painel', 'painel_perfumaria', 'painel.mes_da_loja'],
  // 14/09/2026 -- "os" entra na permissao pdv: e exatamente quem via a OS
  // quando ela usava mod "pdv". Permissao granular propria fica pra quando o
  // produto pedir (e exige chave nova em MembersSection + backend).
  // 14/09/2026 -- "cupons" entra pelo mesmo motivo (usava mod "pdv").
  // 16/12/2026 -- "salao" e "salao.rodada" (Adegas e Bares, fase 1) vem com
  // a permissao do Caixa: quem lanca e cobra comanda no Caixa e quem atende
  // as mesas (garcom). A cobranca continua acontecendo no Caixa.
  // 17/12/2026 -- "bar_cozinha" (fase 2) tambem: quem prepara e quem leva
  // o pedido e a mesma equipe do Caixa e do salao.
  // 16/12/2026 -- "noites" (fase 3) acompanha quem usa o Caixa.
  // 18/12/2026 -- "recomendador_perfumaria" (fase 5) mora no Caixa.
  // 19/12/2026 -- "veiculos" (Mecanica, fase 1): quem abre a OS escolhe o carro.
  // 31/12/2026 -- "caixa.ensaio": quem tem o Caixa pode ensaiar uma venda.
  pdv:           ['pdv', 'os', 'cupons', 'salao', 'salao.rodada', 'bar_cozinha', 'noites', 'recomendador_perfumaria', 'veiculos', 'caixa.ensaio'],
  // 15/05/2026 -- chave "vendas" controla /vendas + /crediario (nao herda mais do pdv).
  // 10/10/2026 -- crediario.config acompanha o crediario (mesma pessoa).
  // 17/11/2026 -- a aba Pedidos (vendas.pedidos) acompanha quem ve Vendas.
  // 25/11/2026 -- a aba Condicionais (vendas.condicionais) tambem.
  // 31/12/2026 -- o cartao fidelidade acompanha Vendas (ve a regra e a lista) e
  // Configuracoes (muda a regra), como o backend confere.
  vendas:        ['vendas', 'crediario', 'crediario.config', 'crediario.anotar', 'crediario.vencem', 'crediario.caderno', 'crediario.conferir_caderno', 'vendas.pedidos', 'vendas.condicionais', 'para_conferir', 'clientes.fidelidade'],
  // 13/10/2026 -- a pagina Black Friday acompanha quem decide a compra
  // (estoque) e quem monta a loja (configuracoes: assento e vale-troca).
  // Nao existe permissao propria no backend; cada secao da pagina checa o
  // modulo da propria funcao, entao quem tem so uma das duas ve so o que e seu.
  // 11/11/2026 -- a conferencia de estoque (p-108) acompanha quem ve e
  // edita o estoque: funcionario conta; aplicar/desfazer/transferir e
  // conferido na propria tela e no backend (permissao de editar). Quem so
  // consulta (estoque_consulta) nao entra: o backend nega /estoque a esse
  // perfil (negarEmConsultaSemCustoNoResto) e a diferenca mostra custo.
  // 16/12/2026 -- Para conferir (ap-34): quem tem Estoque ve e marca como
  // conferido (decisao do mockup aprovado); Vendas e Financeiro so veem (o
  // backend devolve pode_conferir=false). Estoque so consulta nao entra: a
  // lista tem valores de venda.
  // 18/12/2026 -- Validades (perfumaria, fase 1) acompanha o Estoque.
  // 18/12/2026 -- Kits (Perfumaria, fase 2): quem cuida do Estoque monta os
  // kits. Estoque so consulta nao entra: a tela mostra custo e margem.
  // 28/12/2026 -- Historico do produto: tambem com o Estoque. Estoque so
  // consulta nao entra: a tela mostra precos, faturamento e clientes.
  estoque:       ['estoque', 'black_friday', 'fornecedores', 'conferencia_estoque', 'para_conferir', 'validades', 'kits', 'estoque.historico_produto', 'onboarding.entrada_chatgpt', 'estoque.colar_lista', 'estoque.vendidos_sem_cadastro', 'estoque.artes', 'estoque.avisar_chegada'],
  // 30/10/2026 -- Estoque so consulta: mesma tela, mesmo modulo, sem mod novo
  // porque e variacao da tela (utils/estoqueConsulta.ts). So o modulo estoque:
  // Black Friday e Fornecedores mostram valores e nao entram.
  // 18/12/2026 -- Validades tambem: a lista nao tem custo nem valor e o GET
  // aceita quem so consulta; "Tirar do estoque" some na tela (o backend nega).
  // 30/12/2026 -- Avisar clientes tambem: so ve o que acabou e o que voltou.
  estoque_consulta: ['estoque', 'validades', 'estoque.artes'],
  // 16/09/2026 -- o grupo "Clientes e WhatsApp" do menu passa a ser a casa das
  // quatro telas de relacionamento. "whatsapp" ja tinha plano em
  // MODULE_PLAN_MAP mas NAO tinha permissao aqui: na pratica, membro nao-dono
  // nunca via o WhatsApp, por mais que a empresa estivesse no Negocio. Entra
  // junto com "clientes.reativacao" na mesma chave, porque quem fala com o
  // cliente e quem dispara a reativacao e a mesma pessoa. Granularidade
  // propria (ex.: atendente que ve o WhatsApp mas nao dispara marketing) fica
  // pra quando o produto pedir -- exige chave nova em MembersSection + backend.
  // 14/11/2026 -- a secao da loja online na pagina Black Friday (p-120)
  // acompanha quem cuida do Canal Digital. A pagina em si exige estoque ou
  // configuracoes (black_friday); quem tem so uma das duas nao ve a secao.
  // 26/11/2026 -- hub_social (aba Conversas do WhatsApp) tambem vem de
  // clientes: quem atende o cliente nao precisa da permissao Agentes. O plano
  // segue mandando (MODULE_PLAN_MAP.hub_social + overrides) -- sem hub_social
  // na empresa, a permissao sozinha nao mostra as Conversas.
  // 19/12/2026 -- "veiculos" (Mecanica, fase 1): a garagem e do cliente.
  clientes:      ['clientes', 'whatsapp', 'clientes.reativacao', 'canal', 'canal.link_da_bio', 'canal.nas_respostas', 'black_friday.loja_online', 'hub_social', 'veiculos'],
  // 13/11/2026 -- a aba Relatorios do Financeiro (p-115a) acompanha quem ve
  // o Financeiro. Quem nao ve custo continua vendo a aba, sem as colunas e
  // os modelos de custo (a tela e o backend cortam).
  // 30/12/2026 -- "Meu ano" do MEI mostra o faturamento: vem com o Financeiro.
  financeiro:    ['financeiro', 'nfe', 'financeiro.relatorios', 'financeiro.calendario', 'para_conferir', 'meu_ano'],
  relatorios:    ['contabilidade', 'suporte'],
  folha:         ['folha', 'agendamento'],
  // 05/10/2026 -- primeiros passos entram na permissao de configuracoes: quem
  // monta a loja (dono/admin) ve o cartao; vendedora/caixa nao. Dono sempre
  // ve (o filtro de permissao so vale para membro).
  // 14/10/2026 -- o check-in de entrada acompanha quem monta a loja
  // (dono/admin), como os primeiros passos: vendedora/caixa nao e perguntada.
  // 18/10/2026 -- a oferta de configurar junto acompanha quem monta a loja
  // (dono/admin), como os primeiros passos e o check-in.
  // 19/10/2026 -- "Como voce quer trazer seus produtos?" (tq-34) e a
  // continuacao do check-in: acompanha quem monta a loja, como ele. A tela
  // ainda exige o modulo 'estoque' (os tres destinos sao do Estoque).
  // 12/11/2026 -- recebe.status (RA-06) acompanha quem configura a loja; o
  // backend ainda exige dono/admin.
  // 12/12/2026 -- aparelhos (ap-35) acompanha quem monta a loja (dono/admin).
  // Bloquear e so dono ou admin, conferido na tela e no backend (SOMENTE_DONO).
  configuracoes: ['configuracoes', 'onboarding.primeiros_passos', 'onboarding.checkin', 'onboarding.configurar_juntos', 'black_friday', 'onboarding.trazer_produtos', 'recebe.status', 'aparelhos', 'indicacao', 'clientes.fidelidade'],
  // 15/05/2026 -- agentes adicionado; sem isso nao-owners nunca veiam mesmo com plano Expansao.
  // 30/08/2026 -- hub_social entra na mesma permissao: quem atende (agentes)
  // ve o hub. Granularidade propria fica pra quando o produto pedir.
  agentes:       ['agentes', 'hub_social'],
  // 2026-05-21 (F2 do polish pre-Fase 7): nao existem permissions food
  // granulares no banco ainda — toda permission food cai numa chave umbrella
  // "food.access" que destrava os sub-modulos juntos. Quando o produto
  // pedir granularidade (ex: garcom so ve Mesas), basta adicionar chaves
  // novas aqui. Owners sempre veem (filtro de permission so se aplica a
  // membros).
  'food.access': ['food.mesas','food.pedidos','food.cardapio','food.kds','food.delivery','food.nfce','food.config'],
  // 2026-07-18 (F1 Aura Dojo): mesmo padrao do food.access — sem
  // permissions granulares de dojo no banco ainda, a umbrella
  // "karate_dojo.access" destrava as areas juntas. Quando precisar de
  // granularidade (ex.: instrutor so ve Praticantes), adicionar chaves
  // especificas aqui. O shell do dojo consome a partir da F2.
  'karate_dojo.access': ['karate_dojo.praticantes','karate_dojo.financeiro','karate_dojo.eventos','karate_dojo.certificados','karate_dojo.config'],
  // 15/09/2026 (Otica): mesma umbrella do food.access. Quando o produto pedir
  // granularidade (ex.: montador so ve o Laboratorio), separar as chaves.
  'otica.access': ['otica.laboratorio','otica.receitas','otica.config'],
  // 22/09/2026 (Matcon): mesma umbrella do otica.access/food.access. Quando
  // o produto pedir granularidade (ex.: entregador so ve Entregas), separar
  // as chaves aqui e em components/MembersSection.tsx.
  'matcon.access': ['matcon.orcamentos','matcon.entregas','matcon.profissionais','matcon.compras','matcon.config'],
  // 16/11/2026 (Personalizados, p-128): mesma umbrella. O backend grava e
  // devolve "personalizados.access" em company_members.permissions
  // (backend#1038). Granularidade (ex.: quem produz nao ve Orcamentos) fica
  // para quando o produto pedir: separar aqui e em MembersSection.
  'personalizados.access': ['personalizados.producao','personalizados.orcamentos','personalizados.insumos','personalizados.galeria','personalizados.pedido','personalizados.ficha','personalizados.loja','personalizados.config'],
};

// Fallback TRANSITORIO de override: quando o modulo nao tem override proprio,
// um `false` explicito no modulo de origem ainda o esconde.
//
// 14/09/2026 -- "os" saiu de dentro do "pdv". Uma empresa com
// module_overrides.pdv === false (Caixa escondido pelo admin) tambem perdia a
// OS do menu; sem este fallback ela passaria a ve-la. So o `false` e herdado:
// `true` no pdv nao muda nada porque pdv e os tem o mesmo plano minimo.
// Remover quando o backend aceitar "os" em services/modules.js e as empresas
// com pdv:false tiverem os:false gravado.
// 14/09/2026 -- "cupons" segue o mesmo caminho: tambem saiu de dentro do pdv
// e some junto com o Caixa ate ter override proprio gravado no backend.
var OVERRIDE_HIDE_FALLBACK: Record<string, string> = {
  // 30/12/2026 -- link da bio: a tela e do Canal Digital.
  'canal.link_da_bio': 'canal',
  os: 'pdv',
  cupons: 'pdv',
  // 30/10/2026 -- mesmo racional: /fornecedores saiu de dentro do estoque.
  fornecedores: 'estoque',
  // 18/12/2026 -- validades (perfumaria, fase 1): a tela e do Estoque.
  validades: 'estoque',
  // 18/12/2026 -- kits (fase 2): o kit e produto do Estoque; sem Estoque, some junto.
  kits: 'estoque',
  // 28/12/2026 -- historico do produto: a tela e do Estoque.
  'estoque.historico_produto': 'estoque',
  // 30/12/2026 -- fiado: as telas sao do Crediario; sem ele, somem junto.
  'crediario.anotar': 'crediario',
  'crediario.vencem': 'crediario',
  'crediario.caderno': 'crediario',
  'crediario.conferir_caderno': 'crediario',
  // 30/12/2026 -- Avisar clientes: a tela e do Estoque.
  'estoque.artes': 'estoque',
  // 30/12/2026 -- entrada do ChatGPT: a lista vira produto no Estoque.
  'onboarding.entrada_chatgpt': 'estoque',
  'estoque.colar_lista': 'estoque',
  // 30/12/2026 -- guardar os vendidos: a tela e do Estoque.
  'estoque.vendidos_sem_cadastro': 'estoque',
  // 30/12/2026 -- avisar quando chegar: a tela e do Estoque.
  'estoque.avisar_chegada': 'estoque',
  // 18/12/2026 -- painel_perfumaria (fase 6): sem o Painel, some junto.
  painel_perfumaria: 'painel',
  // 31/12/2026 -- cartao fidelidade: a tela e de Clientes.
  'clientes.fidelidade': 'clientes',
  // 30/12/2026 -- o mes da loja: sem o Painel, some junto.
  'painel.mes_da_loja': 'painel',
  // 31/12/2026 -- venda de ensaio: sem o Caixa, some junto.
  'caixa.ensaio': 'pdv',
  // 18/12/2026 -- recomendador_perfumaria (fase 5): mora no Caixa; sem Caixa, some junto.
  recomendador_perfumaria: 'pdv',
  // 12/12/2026 -- aparelhos (ap-35): sem Caixa nao ha venda offline (o backend
  // recusa o cadastro sem o modulo pdv), entao pdv:false tambem esconde.
  aparelhos: 'pdv',
  // 16/12/2026 -- para_conferir (ap-34): mesma razao (venda offline e do Caixa).
  para_conferir: 'pdv',
  // 16/12/2026 -- Salao (fase 1): a conta da mesa e cobrada no Caixa; sem
  // Caixa, o Salao some junto.
  salao: 'pdv',
  'salao.rodada': 'pdv',
  // 17/12/2026 -- Bar e cozinha (fase 2): os cartoes nascem da comanda do
  // Caixa; sem Caixa, some junto.
  bar_cozinha: 'pdv',
  // 16/12/2026 -- noites (fase 3): a noite e da comanda do Caixa.
  noites: 'pdv',
  // 30/12/2026 -- Aparecer nas respostas: a tela e do Canal Digital.
  'canal.nas_respostas': 'canal',
};

/**
 * 29/11/2026 -- liberacao do WhatsApp POR LOJA, decidida pelo servidor (contrato E1,
 * company.whatsapp_loja no /auth/me). Ausente (backend antigo, consolidado, erro) = o app
 * segue so pelo plano, como antes. Presente, o SERVIDOR decide: override `true` nao reabre
 * o que ele fechou; override `false` fecha o que ele abriu.
 *   fase 'plano'      Negocio, add-on pago, dojo, conta da equipe: liberado.
 *   fase 'teste'      teste de qualquer plano, com prazo: liberado, o hub inteiro.
 *   fase 'bonus'      Essencial nos 15 dias: liberado (bonus_ate).
 *   fase 'fechado' / 'encerrado'   nao abre.
 * Fase desconhecida: vale o `liberado`. Com `liberado`, em qualquer fase, o modulo
 * hub_social (as Conversas) acompanha o whatsapp.
 */
export type WhatsappLoja = {
  liberado?: boolean | null; fase?: string | null; teste_ate?: string | null; bonus_ate?: string | null;
  coexistencia?: boolean | null; pago_liberado?: boolean | null;
} | null | undefined;

export function computeVisibleModules(
  plan: string | undefined | null,
  overrides: Record<string, boolean> | undefined | null,
  permData: any,
  whatsappLoja?: WhatsappLoja
): Set<string> {
  var ovs: Record<string, boolean> = overrides || {};
  var level = PLAN_LEVEL[plan || 'essencial'] ?? 0;
  var visible = new Set<string>();

  // Step 1: plan-based visibility
  for (var mod of Object.keys(MODULE_PLAN_MAP)) {
    var minPlan = MODULE_PLAN_MAP[mod];
    var minLevel = PLAN_LEVEL[minPlan] ?? 0;
    var ov = ovs[mod];
    if (ov === undefined && OVERRIDE_HIDE_FALLBACK[mod] && ovs[OVERRIDE_HIDE_FALLBACK[mod]] === false) continue;
    if (ov === false) continue;
    if (ov === true || level >= minLevel) visible.add(mod);
  }

  // Step 1b: WhatsApp por loja. Com whatsapp_loja presente o servidor decide (override `true`
  // nao reabre o que ele fechou); `false` fecha. As Conversas (hub_social) acompanham.
  if (whatsappLoja && typeof whatsappLoja.liberado === 'boolean') {
    if (whatsappLoja.liberado) {
      if (ovs.whatsapp !== false) visible.add('whatsapp');
      if (ovs.hub_social !== false) visible.add('hub_social');
    } else {
      visible.delete('whatsapp');
    }
  }

  // Step 2: member permission filtering (non-owner only)
  if (permData && !permData.is_owner && permData.permissions) {
    var allowed = new Set<string>();

    // FIX: painel is NO LONGER hardcoded -- controlled by permissions.painel
    // If painel permission is not explicitly set, default to true for backward compat
    var painelPerm = permData.permissions.painel;
    // 18/12/2026 -- o que acompanha o Painel (painel_perfumaria) vem junto;
    // "estoque so consulta" nao ve o painel da perfumaria (o backend nega:
    // ele mostra faturamento e valores).
    if (painelPerm === undefined || painelPerm === true) {
      PERM_TO_MODULES['painel'].forEach(function(m) {
        if (m === 'painel_perfumaria' && estaEmConsulta(permData)) return;
        allowed.add(m);
      });
    }

    for (var permKey of Object.keys(PERM_TO_MODULES)) {
      if (permKey === 'painel') continue; // already handled above
      // Com estoque e estoque_consulta ligados, vale o mais restritivo.
      if (permKey === 'estoque' && estaEmConsulta(permData)) continue;
      if (permData.permissions[permKey]) {
        var modules = PERM_TO_MODULES[permKey];
        modules.forEach(function(m) {
          // 18/12/2026 -- "estoque so consulta" nao usa o recomendador (o
          // backend nega: "Saiu junto em N vendas" e volume de venda).
          if (m === 'recomendador_perfumaria' && estaEmConsulta(permData)) return;
          allowed.add(m);
        });
      }
    }

    // Intersection: modulo precisa passar no plano E na permissao
    for (var m of visible) {
      if (!allowed.has(m)) visible.delete(m);
    }
  }

  return visible;
}

function useMinhasPermissoes() {
  var { company, token, consolidatedView } = useAuthStore();

  return useQuery({
    // Chave por empresa/modo: trocar de empresa busca de novo em vez de
    // reaproveitar o cache da anterior (ver utils/permissionsQueryKey.ts).
    queryKey: permissionsQueryKey(company?.id, consolidatedView),
    queryFn: function() { return request<any>('/auth/my-permissions'); },
    enabled: !!token,
    staleTime: 5 * 60000,
    retry: 1,
  });
}

/** Os módulos de uma loja do seletor (GET /auth/companies). */
function modulosDaLojaDoSeletor(loja: any, permData: any): Set<string> {
  // O seletor ainda não manda module_overrides (as liberações avulsas da
  // loja); se passar a mandar, entram na conta.
  return computeVisibleModules(loja.plan, loja.module_overrides, permData, loja.whatsapp_loja);
}

/**
 * Módulos visíveis para a pessoa. Numa loja: o plano, as liberações e a
 * permissão dela. 28/12/2026 (pv-01): em "Todas as lojas" não há empresa
 * atual (`company` null), e a conta caía no Essencial: o Crediário e o resto
 * do Negócio sumiam do menu. Ali vale o que ALGUMA das lojas libera. A
 * permissão continua valendo: no consolidado o /auth/my-permissions só libera
 * o que a pessoa pode em TODAS as lojas. Enquanto a lista de lojas não chega
 * (ou se falhar), segue o Essencial, que nunca mostra de mais.
 */
export function useVisibleModules(): Set<string> {
  var { company, consolidatedView, availableCompanies } = useAuthStore();
  var { data: permData } = useMinhasPermissoes();
  var lojasDoGrupo = consolidatedView === true && !company ? availableCompanies : null;

  return useMemo(function() {
    if (lojasDoGrupo && lojasDoGrupo.length) {
      var deAlguma = new Set<string>();
      lojasDoGrupo.forEach(function(l: any) {
        modulosDaLojaDoSeletor(l, permData).forEach(function(m) { deAlguma.add(m); });
      });
      return deAlguma;
    }
    return computeVisibleModules(company?.plan, (company as any)?.module_overrides, permData, (company as any)?.whatsapp_loja);
  }, [lojasDoGrupo, company?.plan, (company as any)?.module_overrides, permData, (company as any)?.whatsapp_loja]);
}

/**
 * 28/12/2026 (Painel): os módulos de CADA loja do seletor, para o que pergunta
 * "Em qual loja?" em "Todas as lojas": useVisibleModules diz o que ALGUMA
 * loja tem; aqui se sabe QUAL. O seletor traz o plano, não as liberações
 * avulsas da loja.
 */
export function useModulosPorLoja(): { id: string; modulos: Set<string> }[] {
  var { availableCompanies } = useAuthStore();
  var { data: permData } = useMinhasPermissoes();
  return useMemo(function() {
    return (availableCompanies || []).map(function(l: any) { return { id: String(l.id), modulos: modulosDaLojaDoSeletor(l, permData) }; });
  }, [availableCompanies, permData]);
}

/**
 * 08/11/2026 (QA De/Por): o conjunto de useVisibleModules já pode ser lido
 * para DECIDIR (deixar ficar na tela ou mandar embora)? Só depois de a sessão
 * hidratar (/auth/me) e de /auth/my-permissions responder (ou falhar). Antes
 * disso o conjunto é um palpite: sem empresa, ou só pelo plano, sem a
 * permissão do membro. Sem sessão devolve false: quem leva ao login é o
 * AuthGuard (app/_layout), não a tela.
 * 28/12/2026 (pv-01): em "Todas as lojas" espera também a lista de lojas que
 * está a caminho. Se ela falhar, decide sem ela (nada fica esperando).
 */
export function useVisibleModulesProntos(): boolean {
  var { isHydrated, token, company, consolidatedView, availableCompanies, companiesLoading } = useAuthStore();
  var { isPending } = useMinhasPermissoes();
  var lojasACaminho = consolidatedView === true && !company && !!companiesLoading && !(availableCompanies || []).length;
  return !!isHydrated && !!token && !isPending && !lojasACaminho;
}

export { MODULE_PLAN_MAP, PLAN_LEVEL, PERM_TO_MODULES };
