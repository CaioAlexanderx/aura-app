// ============================================================
// AURA. — Calendário do Financeiro: as janelas (28/12/2026)
//
// Conta, nova conta, parcelas do dia e lista do dia. Servem a aba Calendário e
// o cartão do Painel: quem usa guarda qual janela está aberta (`janela`) e
// troca por `onTrocar`. No computador a janela nasce junto do dia, se houver na
// tela um elemento com data-cal-dia="AAAA-MM-DD"; no celular é folha de baixo.
//
// Baixa, nova data e edição: hooks/useAcoesDoCalendario (o mesmo PATCH do
// Financeiro). Parcela se recebe pelo "Receber pagamento" do cliente, que abate
// a mais antiga. "Mais opções" abre o modal de lançamento do Financeiro.
// ============================================================
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Fonts } from "@/constants/fonts";
import { toast } from "@/components/Toast";
import { WebPortal } from "@/components/WebPortal";
import { TransactionModal } from "@/components/screens/financeiro/TransactionModal";
import { ReceberPagamentoModal } from "@/components/screens/clientes/ReceberPagamentoModal";
import { invalidateFinanceiroQueries } from "@/hooks/useTransactions";
import { useFinanceCategories } from "@/hooks/useFinanceCategories";
import { useAcoesDoCalendario } from "@/hooks/useAcoesDoCalendario";
import { creditApi } from "@/services/creditApi";
import type { CalendarioFinanceiro, ContaDoCalendario, ParcelaDoCalendario } from "@/services/calendarioFinanceiroApi";
import { acharPorTexto, camposDaCategoria, categoriasDaEscolha, normalizarCategoria, rotuloDaCategoria } from "@/utils/categoriasFinanceiro";
import { camposDaSituacao } from "@/utils/lancamentoPago";
import { maskCurrency, unmaskNumber } from "@/utils/masks";
import type { PedidoDeMovimento } from "@/utils/quadroFinanceiro";
import {
  acharConta, contaPaga, dataLonga, ddmm, ddmmaaaa, diaEMes, dinheiro, hojeEmSaoPaulo, itensDoDia, nomeDaConta,
  parcelasDoDia, plural, seloDaConta, situacaoDaParcela, soma,
} from "./regras";
import { Botao, CampoData, CampoLista, CampoTexto, ChipDoDia, Escolha, Fechar, Icone, LinkTexto, Moldura, Rotulo, useDinheiro } from "./pecas";
import { SELOS, T } from "./tema";

export type JanelaDoCalendario =
  /** passo "confirma": o "Paguei" do Painel já abre na confirmação. */
  | { tipo: "conta"; conta: ContaDoCalendario; passo?: "confirma" }
  | { tipo: "nova"; data: string; lado?: "expense" | "income" }
  | { tipo: "parcelas"; data: string }
  | { tipo: "dia"; data: string };

type Lado = "expense" | "income";
type Repete = "" | "weekly" | "monthly" | "yearly";

/** O que já foi preenchido na Nova conta segue para o modal completo. */
export type InicioDoLancamento = { type: Lado; description: string; amount: number; due_date: string; category: string; recurrence_type: Repete };

export const REPETICOES: { valor: Repete; nome: string }[] = [
  { valor: "", nome: "Não" }, { valor: "weekly", nome: "Toda semana" }, { valor: "monthly", nome: "Todo mês" }, { valor: "yearly", nome: "Todo ano" },
];
const FORMAS = [
  { valor: "pix", nome: "Pix" }, { valor: "cash", nome: "Dinheiro" }, { valor: "debit", nome: "Débito" }, { valor: "credit", nome: "Crédito" }, { valor: "boleto", nome: "Boleto" },
];

function centavos(txt: string): number {
  const n = unmaskNumber(txt);
  return n ? parseInt(n, 10) / 100 : 0;
}
const mascara = (v: string) => (centavos(v) ? maskCurrency(v) : "");

// ── Nova conta ──────────────────────────────────────────────
export function JanelaNova({ data, lado, compacto, salvando, onSalvar, onMaisOpcoes, onFechar }: {
  data: string; lado?: Lado; compacto: boolean; salvando: boolean;
  onSalvar: (corpo: Record<string, any>) => void; onMaisOpcoes: (i: InicioDoLancamento) => void; onFechar: () => void;
}) {
  const [tipo, setTipo] = useState<Lado>(lado || "expense");
  const [desc, setDesc] = useState("");
  const [valor, setValor] = useState("");
  const [repete, setRepete] = useState<Repete>("");
  const [escolhida, setEscolhida] = useState("");
  const { lista } = useFinanceCategories();
  const opcoes = useMemo(() => categoriasDaEscolha(lista, tipo), [lista, tipo]);
  const categoria = acharPorTexto(opcoes, escolhida) || opcoes[0] || null;

  function salvar() {
    if (salvando) return;
    const v = centavos(valor);
    if (!(v > 0)) { toast.error("Informe um valor válido"); return; }
    onSalvar({
      type: tipo, amount: v, description: desc.trim() || (tipo === "expense" ? "Conta a pagar" : "Conta a receber"),
      ...camposDaCategoria(categoria, null, "Outros"), due_date: data, recurrence_type: repete || undefined,
      ...camposDaSituacao({ situacao: "aberto", valor: v }),
    });
  }

  const alturaTipo = compacto ? 46 : 38;
  return (
    <>
      <View style={[s.topo, compacto && { alignItems: "center" }]}>
        {compacto ? <View style={s.quadradoMais}><Icone nome="mais" tam={16} cor="#fff" traco={2.6} /></View> : null}
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={compacto ? s.tituloCompacto : s.kicker}>Nova conta</Text>
          <Text style={compacto ? s.sub : s.titulo15}>{dataLonga(data)}</Text>
        </View>
        <Fechar onPress={onFechar} compacto={compacto} />
      </View>
      <View role="group" aria-label="Tipo da conta" style={{ flexDirection: "row", gap: 6 }}>
        <Escolha nome="A pagar" ligado={tipo === "expense"} onPress={() => setTipo("expense")} altura={alturaTipo} cor={T.ambarT} fundo={T.ambarD} cheio />
        <Escolha nome="A receber" ligado={tipo === "income"} onPress={() => setTipo("income")} altura={alturaTipo} cor={T.verdeT} fundo={T.verdeD} cheio />
      </View>
      <View style={s.campo}>
        <Rotulo>Descrição</Rotulo>
        <CampoTexto rotulo="Descrição" valor={desc} onMudar={setDesc} exemplo="Ex.: aluguel, fornecedor" onEnter={salvar} compacto={compacto} foco />
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={[s.campo, s.metade]}>
          <Rotulo>Valor (R$)</Rotulo>
          <CampoTexto rotulo="Valor (R$)" valor={valor} onMudar={(v) => setValor(mascara(v))} exemplo="0,00" onEnter={salvar} dinheiro compacto={compacto} />
        </View>
        <View style={[s.campo, s.metade]}>
          <Rotulo>Categoria</Rotulo>
          <CampoLista rotulo="Categoria" valor={categoria ? categoria.name : ""} compacto={compacto} onMudar={setEscolhida}
            opcoes={opcoes.map((o) => ({ valor: o.name, nome: rotuloDaCategoria(o.name) }))} />
        </View>
      </View>
      <View style={s.campo}>
        <Rotulo>Repete?</Rotulo>
        <View role="group" aria-label="Repete?" style={s.varios}>
          {REPETICOES.map((r) => <Escolha key={r.nome} nome={r.nome} ligado={repete === r.valor} onPress={() => setRepete(r.valor)} altura={compacto ? 44 : 30} grupo="Repete" />)}
        </View>
      </View>
      <View style={compacto ? { gap: 4 } : s.linhaEntre}>
        {compacto ? <Botao nome="Salvar" tipo="forte" compacto onPress={salvar} desligado={salvando} testID="cal-salvar" /> : null}
        <View style={compacto ? { alignItems: "center", minHeight: 44, justifyContent: "center" } : null}>
          <LinkTexto nome="Mais opções" testID="cal-mais-opcoes" onPress={() => onMaisOpcoes({ type: tipo, description: desc.trim(), amount: centavos(valor), due_date: data, category: categoria ? categoria.name : "", recurrence_type: repete })} />
        </View>
        {compacto ? null : <Botao nome="Salvar" tipo="forte" onPress={salvar} desligado={salvando} testID="cal-salvar" />}
      </View>
    </>
  );
}

// ── Conta ───────────────────────────────────────────────────
type Passo = "ver" | "confirma" | "data";
type CampoEmEdicao = "descricao" | "valor" | "categoria" | null;

export function JanelaConta({ conta, passoInicial, hoje, compacto, somenteLeitura, salvando, onMover, onEditar, onMaisOpcoes, onFechar }: {
  conta: ContaDoCalendario; passoInicial?: "confirma"; hoje: string; compacto: boolean; somenteLeitura: boolean; salvando: boolean;
  onMover: (p: Omit<PedidoDeMovimento, "id">) => void; onEditar: (corpo: Record<string, any>) => void; onMaisOpcoes: () => void; onFechar: () => void;
}) {
  const din = useDinheiro();
  const [passo, setPasso] = useState<Passo>(passoInicial || "ver");
  const [nome, setNome] = useState(conta.description);
  const [valor, setValor] = useState(dinheiro(conta.amount));
  const [editando, setEditando] = useState<CampoEmEdicao>(null);
  const [forma, setForma] = useState("pix");
  const [pagoEm, setPagoEm] = useState(hoje);
  const [valorPago, setValorPago] = useState(passoInicial ? dinheiro(conta.amount) : "");
  const [novaData, setNovaData] = useState(conta.due_date);
  const { lista } = useFinanceCategories();
  useEffect(() => { setNome(conta.description); setValor(dinheiro(conta.amount)); }, [conta.description, conta.amount]);

  const pagar = conta.type === "expense";
  const paga = contaPaga(conta);
  const podeMudar = !somenteLeitura && conta.editavel;
  const kicker = pagar ? "Conta a pagar" : "Conta a receber";
  const selo = seloDaConta(conta, hoje);
  const textoDoSelo = paga && conta.paid_at === hoje ? selo.texto + " hoje" : selo.texto;
  const corDoSelo = SELOS[selo.tom];
  const repete = REPETICOES.find((r) => r.valor && r.valor === conta.recurrence_type);

  function salvarNome() {
    const n = nome.trim();
    if (!n) { setNome(conta.description); return; }
    if (n !== conta.description) onEditar({ description: n });
  }
  function salvarValor() {
    const v = centavos(valor);
    if (!(v > 0)) { setValor(dinheiro(conta.amount)); return; }
    if (Math.round(v * 100) !== Math.round(conta.amount * 100)) onEditar({ amount: v });
  }
  function irConfirmar() { setValorPago(centavos(valor) > 0 ? valor : dinheiro(conta.amount)); setPagoEm(hoje); setPasso("confirma"); }
  function confirmar() {
    const v = centavos(valorPago);
    if (!(v > 0)) { toast.error("Informe um valor válido"); return; }
    onMover({ mov: "baixa", data: pagoEm || hoje, forma, valorPago: v });
  }

  const topo = (
    <View style={s.topo}>
      <View style={{ flex: 1, minWidth: 0, gap: compacto ? 4 : 3 }}>
        <Text style={s.kicker}>{kicker}{compacto ? " · " + dataLonga(conta.due_date) : ""}</Text>
        {compacto ? (
          <>
            <Text style={{ fontSize: 20, fontWeight: "700", color: Colors.ink }}>{nomeDaConta(conta)}</Text>
            <Text style={[s.serif, { fontSize: 44, lineHeight: 48 }]}>{din.reais(conta.amount)}</Text>
          </>
        ) : <Text style={s.sub}>{dataLonga(conta.due_date)}</Text>}
        {conta.company_name && somenteLeitura ? <Text style={s.sub}>{conta.company_name}</Text> : null}
      </View>
      <Fechar onPress={onFechar} compacto={compacto} />
    </View>
  );

  if (passo === "confirma") {
    return (
      <>
        {topo}
        <Text style={[s.serif, { fontSize: 28, lineHeight: 30 }]}>{pagar ? "Pago?" : "Recebido?"}</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={[s.campo, s.metade]}>
            <Rotulo>{pagar ? "Data do pagamento" : "Data do recebimento"}</Rotulo>
            <CampoData rotulo={pagar ? "Data do pagamento" : "Data do recebimento"} valor={pagoEm} onMudar={setPagoEm} compacto={compacto} max={hoje} />
          </View>
          <View style={[s.campo, s.metade]}>
            <Rotulo>{pagar ? "Valor pago" : "Valor recebido"}</Rotulo>
            <CampoTexto rotulo={pagar ? "Valor pago" : "Valor recebido"} valor={valorPago} onMudar={(v) => setValorPago(mascara(v))} dinheiro compacto={compacto} onEnter={confirmar} />
          </View>
        </View>
        <View style={s.campo}>
          <Rotulo>Forma de pagamento</Rotulo>
          <View role="group" aria-label="Forma de pagamento" style={s.varios}>
            {FORMAS.map((f) => <Escolha key={f.valor} nome={f.nome} ligado={forma === f.valor} onPress={() => setForma(f.valor)} altura={compacto ? 44 : 30} />)}
          </View>
        </View>
        <View style={s.fim}>
          <Botao nome="Cancelar" tipo="vazio" onPress={() => setPasso("ver")} compacto={compacto} />
          <Botao nome="Confirmar" tipo="forte" onPress={confirmar} compacto={compacto} desligado={salvando} testID="cal-confirmar" />
        </View>
      </>
    );
  }

  if (passo === "data") {
    return (
      <>
        {topo}
        <Text style={[s.serif, { fontSize: 26, lineHeight: 28 }]}>Nova data de vencimento</Text>
        <View style={s.campo}>
          <Rotulo>Vence em</Rotulo>
          <CampoData rotulo="Vence em" valor={novaData} onMudar={setNovaData} compacto={compacto} />
        </View>
        {compacto ? null : <Text style={s.dica}>No computador, também dá para arrastar a conta até outro dia.</Text>}
        <View style={s.fim}>
          <Botao nome="Cancelar" tipo="vazio" onPress={() => { setNovaData(conta.due_date); setPasso("ver"); }} compacto={compacto} />
          <Botao nome="Salvar data" tipo="forte" compacto={compacto} desligado={salvando || !novaData} testID="cal-salvar-data"
            onPress={() => (novaData === conta.due_date ? setPasso("ver") : onMover({ mov: "nova_data", data: novaData }))} />
        </View>
      </>
    );
  }

  const selos = (
    <View style={s.varios}>
      <Text style={[s.selo, compacto && s.seloGrande, { backgroundColor: corDoSelo.fundo, color: corDoSelo.cor, fontWeight: "700" }]}>{textoDoSelo}</Text>
      {conta.category ? <Text style={[s.selo, compacto && s.seloGrande, { backgroundColor: T.campo, color: T.tinta2 }]}>{rotuloDaCategoria(conta.category)}</Text> : null}
      {conta.recurrence_type ? <Text style={[s.selo, compacto && s.seloGrande, { backgroundColor: T.violetaD, color: Colors.violet3 }]}>Recorrente</Text> : null}
    </View>
  );
  const acoes = !podeMudar ? null : paga
    ? <Botao nome="Desfazer" compacto={compacto} onPress={() => onMover({ mov: "desfazer" })} desligado={salvando} testID="cal-desfazer" />
    : (
      <View style={{ flexDirection: "row", gap: compacto ? 8 : 6 }}>
        <Botao nome={pagar ? "Paguei" : "Recebi"} tipo="verde" flex={1.4} compacto={compacto} onPress={irConfirmar} testID="cal-paguei" />
        <Botao nome="Nova data" flex={1} compacto={compacto} onPress={() => { setNovaData(conta.due_date); setPasso("data"); }} testID="cal-nova-data" />
      </View>
    );
  // Nasceu de um pedido guardado no Caixa: o servidor recusa mudança por aqui.
  const travada = !somenteLeitura && !conta.editavel ? <Text style={s.dica}>Esta conta é de um pedido e muda pelo próprio pedido.</Text> : null;

  if (!compacto) {
    return (
      <>
        {topo}
        <View style={{ gap: 2, marginHorizontal: -7 }}>
          {podeMudar
            ? <TextInput value={nome} onChangeText={setNome} onBlur={salvarNome} onSubmitEditing={salvarNome} accessibilityLabel="Descrição" testID="cal-nome" style={[s.edita, { height: 34, fontSize: 17, fontWeight: "700" }]} />
            : <Text style={{ paddingHorizontal: 7, paddingVertical: 5, fontSize: 17, fontWeight: "700", color: Colors.ink }}>{nomeDaConta(conta)}</Text>}
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 2, paddingLeft: 7 }}>
            {podeMudar && !din.ocultos ? (
              <>
                <Text style={[s.serif, { fontSize: 22, color: T.tinta2 }]}>R$</Text>
                <TextInput value={valor} onChangeText={(v) => setValor(maskCurrency(v))} onBlur={salvarValor} onSubmitEditing={salvarValor} keyboardType="number-pad"
                  accessibilityLabel="Valor" testID="cal-valor" style={[s.edita, s.serif, { width: 190, height: 44, fontSize: 36 }]} />
              </>
            ) : <Text style={[s.serif, { fontSize: 36, lineHeight: 44 }]}>{din.reais(conta.amount)}</Text>}
          </View>
        </View>
        {selos}
        {acoes}
        {travada}
        {podeMudar ? (
          <View style={s.linhaEntre}>
            <Text style={[s.dica, { flex: 1 }]}>Clique no nome ou no valor para alterar.</Text>
            <LinkTexto nome="Mais opções" onPress={onMaisOpcoes} testID="cal-mais-opcoes" />
          </View>
        ) : null}
      </>
    );
  }

  const opcoes = categoriasDaEscolha(lista, conta.type, null, conta.category);
  const categoriaAtual = acharPorTexto(opcoes, conta.category);
  const campos: { chave: string; rotulo: string; valor: string; abrir?: () => void; editor?: JSX.Element | null }[] = [
    { chave: "descricao", rotulo: "Descrição", valor: nomeDaConta(conta), abrir: () => setEditando("descricao"),
      editor: editando === "descricao" ? <TextInput value={nome} autoFocus onChangeText={setNome} onBlur={() => { salvarNome(); setEditando(null); }} onSubmitEditing={() => { salvarNome(); setEditando(null); }} accessibilityLabel="Descrição" testID="cal-nome" style={s.editaLinha} /> : null },
    { chave: "valor", rotulo: "Valor", valor: din.reais(conta.amount), abrir: din.ocultos ? undefined : () => setEditando("valor"),
      editor: editando === "valor" ? <TextInput value={valor} autoFocus onChangeText={(v) => setValor(maskCurrency(v))} onBlur={() => { salvarValor(); setEditando(null); }} onSubmitEditing={() => { salvarValor(); setEditando(null); }} keyboardType="number-pad" accessibilityLabel="Valor" testID="cal-valor" style={s.editaLinha} /> : null },
    { chave: "vencimento", rotulo: "Vencimento", valor: ddmmaaaa(conta.due_date), abrir: () => { setNovaData(conta.due_date); setPasso("data"); } },
    { chave: "categoria", rotulo: "Categoria", valor: rotuloDaCategoria(conta.category || "Outros"), abrir: () => setEditando("categoria"),
      editor: editando === "categoria" ? (
        <CampoLista rotulo="Categoria" valor={categoriaAtual ? categoriaAtual.name : ""} compacto
          opcoes={(categoriaAtual ? [] : [{ valor: "", nome: rotuloDaCategoria(conta.category || "Outros") }]).concat(opcoes.map((o) => ({ valor: o.name, nome: rotuloDaCategoria(o.name) })))}
          onMudar={(v) => {
            setEditando(null);
            const nova = acharPorTexto(opcoes, v);
            if (nova && normalizarCategoria(nova.name) !== normalizarCategoria(conta.category)) onEditar(camposDaCategoria(nova, null, nova.name));
          }} />
      ) : null },
    // O servidor não muda a repetição de uma conta que já existe: só informa.
    { chave: "repete", rotulo: "Repete?", valor: repete ? repete.nome : "Não" },
  ];
  return (
    <>
      {topo}
      {selos}
      {acoes}
      {travada}
      <View style={s.lista}>
        {campos.map((c, i) => {
          const abre = podeMudar ? c.abrir : undefined;
          const corpo = (
            <>
              <Text style={{ width: 96, fontSize: 13, color: T.tinta3 }}>{c.rotulo}</Text>
              {c.editor ? <View style={{ flex: 1, minWidth: 0 }}>{c.editor}</View> : <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: "600", color: Colors.ink }}>{c.valor}</Text>}
              {abre && !c.editor ? <Icone nome="seta" tam={16} cor={T.tinta3} /> : null}
            </>
          );
          const estilo = [s.linhaDaLista, i > 0 && { borderTopWidth: 1, borderTopColor: T.linha }];
          return abre && !c.editor
            ? <Pressable key={c.chave} onPress={abre} accessibilityRole="button" accessibilityLabel={"Alterar " + c.rotulo.replace("?", "").toLowerCase() + ": " + c.valor} testID={"cal-linha-" + c.chave} style={estilo}>{corpo}</Pressable>
            : <View key={c.chave} style={estilo}>{corpo}</View>;
        })}
      </View>
      {podeMudar ? <Text style={[s.dica, { fontSize: 12, textAlign: "center" }]}>Toque em uma linha para alterar. Salva sozinho.</Text> : null}
    </>
  );
}

// ── Parcelas do dia ─────────────────────────────────────────
export function JanelaParcelas({ data, dados, hoje, compacto, somenteLeitura, abrindo, onReceber, onFicha, onVerTodas, onFechar }: {
  data: string; dados: CalendarioFinanceiro | undefined; hoje: string; compacto: boolean; somenteLeitura: boolean; abrindo: string | null;
  onReceber: (p: ParcelaDoCalendario) => void; onFicha: ((p: ParcelaDoCalendario) => void) | null; onVerTodas: (() => void) | null; onFechar: () => void;
}) {
  const din = useDinheiro();
  const ps = parcelasDoDia(dados, data);
  const abertas = ps.filter((p) => p.situacao !== "paga");
  const total = abertas.length ? soma(abertas.map((p) => p.restante)) : soma(ps.map((p) => p.valor));
  const titulo = abertas.length ? plural(abertas.length, "parcela em aberto", "parcelas em aberto") : ps.length ? "Tudo recebido" : "Nenhuma parcela neste dia";
  return (
    <>
      <View style={s.topo}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={s.kicker}>Crediário · {compacto ? dataLonga(data) : diaEMes(data)}</Text>
          <Text style={{ fontSize: compacto ? 17 : 16, fontWeight: "700", color: Colors.ink }}>{titulo}</Text>
          {ps.length ? <Text style={[s.serif, compacto ? { fontSize: 44, lineHeight: 48 } : { fontSize: 32, lineHeight: 34 }]}>{din.reais(total)}</Text> : null}
        </View>
        <Fechar onPress={onFechar} compacto={compacto} />
      </View>
      <View>
        {ps.map((p) => {
          const st = situacaoDaParcela(p, hoje);
          const paga = p.situacao === "paga";
          const corSitu = st.tom === "neutro" ? T.tinta3 : SELOS[st.tom].cor;
          const ficha = onFicha && !somenteLeitura ? () => onFicha(p) : undefined;
          const quem = (
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: compacto ? 14 : 13, fontWeight: "600", color: Colors.ink }}>{p.customer_name}</Text>
              <Text style={{ fontSize: compacto ? 12 : 11.5, color: T.tinta3 }}>
                {"Parcela " + p.numero + " de " + p.de + (p.company_name ? " · " + p.company_name : "") + " · "}
                <Text style={{ fontWeight: "700", color: corSitu }}>{st.texto}</Text>
              </Text>
            </View>
          );
          return (
            <View key={p.id} style={[s.linhaParcela, compacto && { minHeight: 62, gap: 10 }]} testID={"cal-parcela-" + p.id}>
              {compacto && ficha
                ? <Pressable onPress={ficha} accessibilityRole="button" accessibilityLabel={"Abrir a ficha de " + p.customer_name} style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center", flexDirection: "row", alignItems: "center" }}>{quem}</Pressable>
                : quem}
              <Text style={{ fontFamily: Fonts.mono, fontSize: compacto ? 14 : 13, fontWeight: "500", color: Colors.ink }}>{din.curto(paga ? p.valor : p.restante)}</Text>
              {paga && compacto ? (
                <View style={{ width: 92, height: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  <Icone nome="ok" tam={14} cor={T.verdeT} traco={2.4} />
                  <Text style={{ fontSize: 12.5, fontWeight: "700", color: T.verdeT }}>Recebida</Text>
                </View>
              ) : null}
              {!paga && !somenteLeitura ? (
                <View style={{ flexDirection: "row", gap: 5 }}>
                  {ficha && !compacto ? (
                    <Pressable onPress={ficha} accessibilityRole="button" accessibilityLabel={"Abrir a ficha de " + p.customer_name} style={s.botaoSeta}><Icone nome="seta" tam={14} cor={T.tinta2} /></Pressable>
                  ) : null}
                  <Pressable onPress={() => onReceber(p)} disabled={!!abrindo} accessibilityRole="button" accessibilityLabel={"Receber de " + p.customer_name} testID={"cal-receber-" + p.id}
                    style={[s.receber, compacto && { width: 92, height: 44, borderRadius: 12 }, !!abrindo && { opacity: 0.55 }]}>
                    <Text style={{ fontSize: compacto ? 13 : 12, fontWeight: "700", color: T.verdeT }}>{abrindo === p.id ? "Abrindo..." : "Receber"}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      {onVerTodas && ps.length ? (compacto
        ? <Botao nome={"Ver " + (ps.length === 1 ? "a parcela" : "as " + ps.length + " parcelas") + " de " + ddmm(data) + " no Crediário"} tipo="vazio" compacto onPress={onVerTodas} />
        : <LinkTexto nome={"Ver as parcelas de " + ddmm(data) + " no Crediário ›"} onPress={onVerTodas} />) : null}
    </>
  );
}

// ── Lista do dia ────────────────────────────────────────────
export function JanelaDia({ data, dados, compacto, somenteLeitura, onTrocar, onFechar }: {
  data: string; dados: CalendarioFinanceiro | undefined; compacto: boolean; somenteLeitura: boolean; onTrocar: (j: JanelaDoCalendario) => void; onFechar: () => void;
}) {
  const itens = itensDoDia(dados, data);
  return (
    <>
      <View style={[s.topo, { alignItems: "center" }]}>
        <Text style={[s.titulo15, { flex: 1 }]}>{dataLonga(data)}</Text>
        <Fechar onPress={onFechar} compacto={compacto} />
      </View>
      <View style={{ gap: 5 }}>
        {itens.map((i) => <ChipDoDia key={i.chave} item={i} grande onPress={() => onTrocar(i.tipo === "conta" ? { tipo: "conta", conta: i.conta } : { tipo: "parcelas", data })} />)}
        {itens.length ? null : <Text style={s.sub}>Nada vence neste dia.</Text>}
      </View>
      {somenteLeitura ? null : (
        <Pressable onPress={() => onTrocar({ tipo: "nova", data })} accessibilityRole="button" testID="cal-nova-neste-dia" style={[s.tracejado, compacto && { height: 48 }]}>
          <Text style={{ color: Colors.violet3, fontSize: 12.5, fontWeight: "700" }}>Nova conta neste dia</Text>
        </Pressable>
      )}
    </>
  );
}

// ── Quem abre e fecha ───────────────────────────────────────
type Completo = { inicio: InicioDoLancamento } | { conta: ContaDoCalendario };

/** A conta no formato do "Editar lançamento" (vendedor null: o modal não apaga o vínculo). */
function paraOModal(c: ContaDoCalendario): any {
  return {
    id: c.id, date: c.due_date, desc: c.description, type: c.type, category: c.category || "Outros", amount: c.amount, status: c.status, source: "manual",
    due_date: c.due_date, paid_at: c.paid_at || undefined, payment_method: c.payment_method, employee_id: null, employee_name: null, idempotency_key: null,
  };
}

const LARGURAS = { conta: 316, nova: 316, parcelas: 372, dia: 300 } as const;

export function JanelasDoCalendario({ janela, dados, companyId, somenteLeitura, onTrocar, onMudou }: {
  janela: JanelaDoCalendario | null;
  dados: CalendarioFinanceiro | undefined;
  companyId: string | null;
  somenteLeitura: boolean;
  onTrocar: (j: JanelaDoCalendario | null) => void;
  onMudou: () => void;
}): JSX.Element | null {
  const router = useRouter();
  const noStudio = String(usePathname() || "").startsWith("/studio");
  const qc = useQueryClient();
  const acoes = useAcoesDoCalendario(companyId, onMudou);
  const [completo, setCompleto] = useState<Completo | null>(null);
  const [recebendo, setRecebendo] = useState<{ parcela: ParcelaDoCalendario; saldo: number } | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const hoje = dados?.hoje || hojeEmSaoPaulo();
  const fechar = useCallback(() => onTrocar(null), [onTrocar]);

  async function receber(p: ParcelaDoCalendario) {
    if (!companyId || abrindo) return;
    setAbrindo(p.id);
    try {
      // O recebimento é do cliente, não da parcela: o modal precisa do saldo dele.
      const r = await creditApi.getCustomerHistory(companyId, p.customer_id);
      setRecebendo({ parcela: p, saldo: Number(r?.balance) || 0 });
    } catch (e: any) {
      toast.error(e?.message || "Não deu para abrir o recebimento. Confira a conexão e tente de novo.");
    } finally { setAbrindo(null); }
  }
  function aoReceber() {
    const cliente = recebendo?.parcela.customer_id;
    toast.success("Recebido!");
    ["credit-customer", "credit-profile"].forEach((k) => qc.invalidateQueries({ queryKey: [k, companyId, cliente] }));
    ["credit-balances", "credit-dashboard", "credit-aging", "credit-installments", "financial-receivables"].forEach((k) => qc.invalidateQueries({ queryKey: [k, companyId] }));
    invalidateFinanceiroQueries(qc, companyId);
    onMudou();
  }
  function irPara(rota: string) { fechar(); router.push(rota as any); }

  const coberta = !!completo || !!recebendo;
  if (!janela && !coberta) return null;

  const conta = janela?.tipo === "conta" ? acharConta(dados, janela.conta.id) || janela.conta : null;
  const ancora = !janela ? null : conta ? conta.due_date : janela.tipo === "conta" ? null : janela.data;
  const rotulo = !janela ? "" : conta ? (conta.type === "expense" ? "Conta a pagar" : "Conta a receber")
    : janela.tipo === "nova" ? "Nova conta" : janela.tipo === "parcelas" ? "Parcelas do crediário" : "Contas do dia";
  const visivel = !!janela && !coberta && !(janela.tipo === "nova" && somenteLeitura);

  return (
    <>
      {janela ? (
        <Moldura visivel={visivel} ancora={ancora} largura={LARGURAS[janela.tipo]} rotulo={rotulo} onFechar={fechar}>
          {(compacto) => (
            conta ? (
              <JanelaConta key={conta.id + (janela.tipo === "conta" && janela.passo || "")} conta={conta} passoInicial={janela.tipo === "conta" ? janela.passo : undefined} hoje={hoje} compacto={compacto} somenteLeitura={somenteLeitura} salvando={acoes.salvando} onFechar={fechar}
                onEditar={(corpo) => { acoes.editar(conta, corpo); }}
                onMover={(p) => { acoes.mover(conta, p).then((ok) => { if (ok) fechar(); }); }}
                onMaisOpcoes={() => setCompleto({ conta })} />
            ) : janela.tipo === "nova" ? (
              <JanelaNova key={janela.data} data={janela.data} lado={janela.lado} compacto={compacto} salvando={acoes.salvando} onFechar={fechar}
                onSalvar={(corpo) => { acoes.criar(corpo, "Conta lançada para " + ddmm(janela.data) + ".").then((ok) => { if (ok) fechar(); }); }}
                onMaisOpcoes={(inicio) => setCompleto({ inicio })} />
            ) : janela.tipo === "parcelas" ? (
              <JanelaParcelas data={janela.data} dados={dados} hoje={hoje} compacto={compacto} somenteLeitura={somenteLeitura} abrindo={abrindo} onFechar={fechar} onReceber={receber}
                onFicha={noStudio ? null : (p) => irPara("/crediario?cliente=" + encodeURIComponent(p.customer_id) + "&parcela=" + encodeURIComponent(p.id))}
                onVerTodas={noStudio ? null : () => irPara("/crediario?vencimento=" + janela.data)} />
            ) : janela.tipo === "dia" ? (
              <JanelaDia data={janela.data} dados={dados} compacto={compacto} somenteLeitura={somenteLeitura} onTrocar={onTrocar} onFechar={fechar} />
            ) : null
          )}
        </Moldura>
      ) : null}
      {recebendo && companyId ? (
        <ReceberPagamentoModal visible companyId={companyId} customerId={recebendo.parcela.customer_id} customerName={recebendo.parcela.customer_name}
          balance={recebendo.saldo} valorInicial={recebendo.parcela.restante} onSuccess={aoReceber} onClose={() => setRecebendo(null)} />
      ) : null}
      <WebPortal active={!!completo}>
        {completo ? (
          <TransactionModal visible
            editTransaction={"conta" in completo ? paraOModal(completo.conta) : null}
            valoresIniciais={"inicio" in completo ? completo.inicio : null}
            onSave={(corpo: any) => { acoes.criar(corpo, "Conta lançada para " + ddmm(corpo.due_date || hoje) + "."); }}
            onSaleCreated={() => { invalidateFinanceiroQueries(qc, companyId); onMudou(); }}
            onClose={() => { setCompleto(null); invalidateFinanceiroQueries(qc, companyId); onMudou(); fechar(); }} />
        ) : null}
      </WebPortal>
    </>
  );
}

const s = StyleSheet.create({
  topo: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  kicker: { fontSize: 10, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: T.tinta3 },
  titulo15: { fontSize: 15, fontWeight: "700", color: Colors.ink },
  tituloCompacto: { fontSize: 16, fontWeight: "700", color: Colors.ink },
  sub: { fontSize: 12.5, color: T.tinta2 },
  dica: { fontSize: 11.5, lineHeight: 17, color: T.tinta3 },
  serif: { fontFamily: Fonts.heading, fontWeight: "400", color: Colors.ink, letterSpacing: -0.3 },
  campo: { gap: 5 },
  metade: { flex: 1, minWidth: 0 },
  varios: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  linhaEntre: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  fim: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  selo: { paddingVertical: 3, paddingHorizontal: 9, borderRadius: 99, overflow: "hidden", fontSize: 11.5, fontWeight: "600" },
  seloGrande: { paddingVertical: 4, paddingHorizontal: 10, fontSize: 12 },
  edita: { width: "100%", paddingHorizontal: 6, borderRadius: 8, borderWidth: 1, borderColor: "transparent", color: Colors.ink },
  editaLinha: { height: 44, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: Colors.violet, color: Colors.ink, fontSize: 16, fontWeight: "600" },
  lista: { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: T.linha, borderRadius: 14, paddingHorizontal: 14 },
  linhaDaLista: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50 },
  linhaParcela: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingVertical: 6, borderTopWidth: 1, borderTopColor: T.casa },
  botaoSeta: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: T.linha, backgroundColor: T.campo, alignItems: "center", justifyContent: "center" },
  receber: { height: 32, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1.5, borderColor: T.verde, backgroundColor: T.verdeD, alignItems: "center", justifyContent: "center" },
  tracejado: { height: 38, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: T.linhaForte, alignItems: "center", justifyContent: "center" },
  quadradoMais: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
});
