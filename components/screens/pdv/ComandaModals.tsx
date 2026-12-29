// ============================================================
// AURA. — Comandas do Caixa: os dois modais (09/10/2026)
//
//   · AdicionarAComandaModal — o carrinho vai para a comanda N. O operador
//     digita o número (ou toca numa das abertas) e confirma. Nome opcional
//     (17/10, tc-01): "a 12 do João"; com a comanda já aberta o nome dela vem
//     preenchido, e trocar ali troca o nome. Em branco nunca apaga.
//   · FecharComandaModal — digita o número, vê o consumo listado e somado,
//     decide se entra a taxa de serviço de 10%, imprime a conferência e
//     manda cobrar no Caixa.
//     17/10/2026 (tc-04, mockup da Nina aprovado pelo Caio): o modal virou
//     "Cobrar comanda" com modos. "Cobrar tudo" é o de sempre e continua o
//     padrão; "Dividir a conta" escolhe quantas pessoas, o valor e a forma
//     de cada uma, e só libera o botão quando a soma bate com o total (taxa
//     incluída). Vira UMA venda com um pagamento por pessoa.
//     "Alguns itens" (só com o backend que cobra em partes, migration 392):
//     marca o que a pessoa consumiu (nas linhas com mais de uma unidade,
//     ajusta a quantidade); a taxa sai sobre o que está sendo cobrado; a
//     comanda continua aberta com o resto até não sobrar item.
//     16/12/2026 (Adegas e Bares fase 0, backend migration 511): tirar um
//     item e cancelar a comanda pedem o motivo (caixa de motivo logo abaixo,
//     com dois motivos prontos) e o servidor grava quem cancelou. O item
//     cancelado não some: fica riscado no fim da lista, com o motivo. Com a
//     loja em "só gerente cancela", o aviso do servidor vai para a tela.
//     16/12/2026 (Salão, fase 1, migration 512): a comanda com couvert mostra
//     a linha "Couvert artístico (4 × R$ 15,00)" e o total soma o couvert
//     (o 10% continua só sobre o consumo). Cobrando só alguns itens, o
//     couvert fica para a cobrança do resto. Aberto pela conta da mesa
//     ("Dividir"), o modal já vem no modo e com o 10% de lá.
//
// Nenhum dos dois faz conta: número, taxa e cupom vêm de utils/comanda.
// A venda em si é a de sempre — o modal só devolve a comanda para o Caixa
// carregar no carrinho (hooks/useComandaNoCaixa).
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Modal, View, Text, StyleSheet, Pressable, TextInput, Platform, ScrollView, ActivityIndicator } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { comandaApi, type ComandaResumo } from "@/services/comandaApi";
import { textoDoErro } from "@/components/screens/pdv/erroNoCaixa";
import { podeImprimirDireto, tentarImprimirDireto } from "@/lib/impressaoDesktop";
import {
  numeroDaComanda, taxaDeServico, htmlDoConsumo, TAXA_DE_SERVICO_PCT, type Comanda,
  valorDoCouvert, nomeDaLinhaDoCouvert, nomeEConta, selecaoEhAComandaToda, couvertPago,
  nomeDaComanda, rotuloDaComanda, MAX_NOME_DA_COMANDA, mesaENome, servicoVemMarcado, totalACobrar,
  minutosAberta, tempoDaComanda,
  PESSOAS_NA_DIVISAO, FORMAS_NA_DIVISAO, partesIguais, somaDasPartes, diferencaDaDivisao, divisaoConfere,
  valorDigitado, valorNoCampo, type OpcoesDaCobranca,
  cobraEmPartes, temPasso, totalDaSelecao, type SelecaoDeItens, type ItemDaComanda,
  motivoDoCancelamento, textoDoCancelado, MAX_MOTIVO_DO_CANCELAMENTO,
} from "@/utils/comanda";

function fmt(v: number): string {
  return "R$ " + (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtQtd(n: number): string {
  return String(Math.round((Number(n) || 0) * 1000) / 1000).replace(".", ",");
}

/** Chave do react-query das comandas abertas. */
export function chaveDasComandas(companyId: string) {
  return ["comandas-abertas", companyId] as const;
}

function useAbertas(companyId: string, visible: boolean) {
  return useQuery({
    queryKey: chaveDasComandas(companyId),
    queryFn: () => comandaApi.listOpen(companyId),
    enabled: visible && !!companyId,
    staleTime: 0,
  });
}

function focar(ref: React.RefObject<TextInput | null>) {
  return setTimeout(function () {
    try { (ref.current as any)?.focus?.(); } catch {}
  }, 60);
}

function Abertas(props: { lista: ComandaResumo[]; onPick: (n: number) => void; ativa: number | null; aCobrar?: boolean }) {
  if (props.lista.length === 0) return null;
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={s.label}>Comandas abertas</Text>
      <View style={s.chips}>
        {props.lista.map(function (c) {
          const on = props.ativa === c.number;
          return (
            <Pressable
              key={c.id}
              testID={"comanda-aberta-" + c.number}
              onPress={function () { props.onPick(c.number); }}
              style={[s.chip, on && s.chipOn]}
            >
              <Text style={[s.chipNum, on && { color: "#fff" }]}>{c.number}</Text>
              {!!mesaENome(c) && (
                <Text style={[s.chipNome, on && { color: "rgba(255,255,255,0.9)" }]} numberOfLines={1}>{mesaENome(c)}</Text>
              )}
              <Text style={[s.chipVal, on && { color: "rgba(255,255,255,0.85)" }]}>{fmt(props.aCobrar ? totalACobrar(c) : c.subtotal)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ── Adicionar à comanda ──────────────────────────────────────

type AdicionarProps = {
  visible: boolean;
  companyId: string;
  /** Quantas linhas e quanto vale o que está no carrinho. */
  itemCount: number;
  total: number;
  saving: boolean;
  onClose: () => void;
  /** `name` só vem quando o operador escreveu (ou manteve) um nome. */
  onConfirm: (number: number, name?: string) => void;
  /** "Lançar mais" do painel das abertas (17/10, tc-02): o número já vem
   *  preenchido (e o nome dela, pela lista das abertas). */
  numeroInicial?: number | null;
};

export function AdicionarAComandaModal(props: AdicionarProps) {
  const { visible, companyId, itemCount, total, saving, onClose, onConfirm, numeroInicial } = props;
  const [texto, setTexto] = useState("");
  const [nome, setNome] = useState("");
  // O operador mexeu no nome? Então o nome da comanda escolhida não passa
  // por cima do que ele escreveu.
  const nomeTocado = useRef(false);
  const inputRef = useRef<TextInput>(null);
  const abertas = useAbertas(companyId, visible);
  const lista = abertas.data?.comandas || [];

  useEffect(function () {
    if (!visible) return;
    setTexto(numeroInicial ? String(numeroInicial) : ""); setNome(""); nomeTocado.current = false;
    const t = focar(inputRef);
    return function () { clearTimeout(t); };
  }, [visible]);

  const numero = numeroDaComanda(texto);
  const jaAberta = numero != null ? lista.find(function (c) { return c.number === numero; }) : undefined;
  const pronto = numero != null && !saving;
  const nomeLimpo = nomeDaComanda(nome);

  // Comanda já aberta com nome: o nome dela vem no campo.
  useEffect(function () {
    if (nomeTocado.current) return;
    setNome(jaAberta?.name || "");
  }, [jaAberta?.id, jaAberta?.name]);

  function confirmar() {
    if (numero == null || saving) return;
    if (nomeLimpo) onConfirm(numero, nomeLimpo);
    else onConfirm(numero);
  }

  function dicaDoNumero(n: number): string {
    if (!jaAberta) return "A comanda " + rotuloDaComanda(n, nomeLimpo) + " será aberta com estes itens.";
    const atual = nomeDaComanda(jaAberta.name);
    let dica = "A comanda " + rotuloDaComanda(n, atual) + " já tem " + fmt(jaAberta.subtotal) + ". Estes itens somam a ela.";
    if (nomeLimpo && nomeLimpo !== atual) dica += " O nome passa a ser " + nomeLimpo + ".";
    return dica;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.modal} testID="modal-adicionar-comanda">
          <View style={s.header}>
            <View style={s.headerIcon}><Icon name="clipboard" size={18} color={Colors.violet3} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>Adicionar à comanda</Text>
              <Text style={s.sub}>
                {itemCount} {itemCount === 1 ? "item" : "itens"} · {fmt(total)}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}><Icon name="x" size={18} color={Colors.ink3} /></Pressable>
          </View>

          <ScrollView style={s.body} contentContainerStyle={s.bodyContent} keyboardShouldPersistTaps="handled">
            <Text style={s.label}>Número da comanda</Text>
            <TextInput
              ref={inputRef}
              testID="comanda-numero"
              value={texto}
              onChangeText={function (v) { setTexto(v.replace(/\D/g, "").slice(0, 4)); }}
              onSubmitEditing={confirmar}
              keyboardType={Platform.OS === "web" ? "default" : "number-pad"}
              inputMode="numeric"
              placeholder="Ex.: 12"
              placeholderTextColor={Colors.ink3}
              style={s.input}
            />
            <View style={s.labelRow}>
              <Text style={[s.label, { marginBottom: 0 }]}>Nome</Text>
              <Text style={s.labelOpt}>opcional</Text>
            </View>
            <TextInput
              testID="comanda-nome"
              value={nome}
              onChangeText={function (v) { nomeTocado.current = true; setNome(v.slice(0, MAX_NOME_DA_COMANDA)); }}
              onSubmitEditing={confirmar}
              maxLength={MAX_NOME_DA_COMANDA}
              autoCapitalize="words"
              placeholder="Ex.: João, Mesa do fundo"
              placeholderTextColor={Colors.ink3}
              style={s.inputNome}
            />
            {numero != null && (
              <Text style={s.hint} testID="comanda-dica">{dicaDoNumero(numero)}</Text>
            )}
            <Abertas lista={lista} ativa={numero} onPick={function (n) { setTexto(String(n)); }} />
          </ScrollView>

          <View style={s.actions}>
            <Pressable onPress={onClose} style={s.btnSec}><Text style={s.btnSecTxt}>Cancelar</Text></Pressable>
            <Pressable
              testID="comanda-lancar"
              onPress={confirmar}
              disabled={!pronto}
              style={[s.btnPri, !pronto && s.btnPriOff]}
            >
              {saving
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={[s.btnPriTxt, !pronto && s.btnPriTxtOff]}>
                    {numero != null ? "Lançar na comanda " + numero : "Lançar na comanda"}
                  </Text>}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Motivo do cancelamento (16/12/2026) ──────────────────────

/** Motivos prontos: um toque preenche o campo (dá para editar depois). */
export const MOTIVOS_PRONTOS = ["Lançado por engano", "Cliente desistiu"];

type CaixaDoMotivoProps = {
  testID: string;
  titulo: string;
  /** Texto do botão que confirma ("Cancelar item", "Cancelar comanda"). */
  acao: string;
  motivo: string;
  onMotivo: (v: string) => void;
  onConfirmar: () => void;
  onVoltar: () => void;
  ocupado: boolean;
  /** Conta da mesa (qa-ad-05): o texto de voltar e o botão que cancela sem ser
   *  cheio, com 44 px de toque. Ausentes = a caixa do Caixa, como sempre. */
  voltar?: string;
  tom?: { texto: string; fundo: string; linha: string };
};

/** Pede o motivo antes de cancelar. Sem motivo o botão não libera. */
export function CaixaDoMotivo(props: CaixaDoMotivoProps) {
  const { testID, titulo, acao, motivo, onMotivo, onConfirmar, onVoltar, ocupado, tom } = props;
  const pronto = !!motivoDoCancelamento(motivo) && !ocupado;
  return (
    <View style={s.motivoBox} testID={testID}>
      <Text style={s.motivoTitulo}>{titulo}</Text>
      <View style={s.chips}>
        {MOTIVOS_PRONTOS.map(function (m) {
          const on = motivoDoCancelamento(motivo) === m;
          return (
            <Pressable
              key={m}
              testID={testID + "-pronto-" + MOTIVOS_PRONTOS.indexOf(m)}
              onPress={function () { onMotivo(m); }}
              style={[s.motivoChip, on && s.chipOn]}
              accessibilityRole="button"
            >
              <Text style={[s.motivoChipTxt, on && { color: "#fff" }]}>{m}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        testID={testID + "-texto"}
        value={motivo}
        onChangeText={function (v) { onMotivo(v.slice(0, MAX_MOTIVO_DO_CANCELAMENTO)); }}
        onSubmitEditing={function () { if (pronto) onConfirmar(); }}
        maxLength={MAX_MOTIVO_DO_CANCELAMENTO}
        placeholder="Ou escreva o motivo"
        placeholderTextColor={Colors.ink3}
        style={s.inputNome}
      />
      <View style={s.secundarias}>
        <Pressable testID={testID + "-voltar"} onPress={onVoltar} style={[s.ghost, tom && s.motivoToque]}>
          <Text style={[s.ghostTxt, tom && { fontSize: 13.5 }]}>{props.voltar || "Não cancelar"}</Text>
        </Pressable>
        <Pressable
          testID={testID + "-confirmar"}
          onPress={function () { if (pronto) onConfirmar(); }}
          disabled={!pronto}
          style={[s.ghost, s.motivoConfirmar, tom && [s.motivoToque, { backgroundColor: tom.fundo, borderColor: tom.linha }], !pronto && { opacity: 0.5 }]}
          accessibilityState={{ disabled: !pronto }}
        >
          <Text style={[s.ghostTxt, { color: tom ? tom.texto : "#fff" }, tom && { fontSize: 13.5 }]}>{acao}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Abre o cupom de conferência para imprimir (bobina 80 mm). Também usado
 *  pelo "Imprimir conta" da conta da mesa (Salão, 16/12/2026). */
export function imprimirOConsumo(html: string) {
  // ap-24c: no app para PC, o consumo (bobina 80 mm) vai direto para a
  // impressora de cupom; sem ela escolhida, a janela de sempre.
  if (Platform.OS === "web" && typeof window !== "undefined" && podeImprimirDireto()) {
    void tentarImprimirDireto({ tipo: "cupom", html: html }).then(function (desfecho) {
      if (desfecho !== "navegador") return;
      const win = window.open("", "_blank");
      if (!win) { toast.error("Não deu para abrir a janela de impressão."); return; }
      win.document.write(html);
      win.document.close();
    });
    return;
  }
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const win = window.open("", "_blank");
    if (!win) {
      toast.error("O navegador bloqueou a janela de impressão. Permita janelas novas para este site.");
      return;
    }
    win.document.write(html);
    win.document.close();
    return;
  }
  toast.info("A impressão do consumo funciona no navegador do computador.");
}

// ── Fechar comanda ───────────────────────────────────────────

type FecharProps = {
  visible: boolean;
  companyId: string;
  /** Nome da loja no topo do cupom de conferência. */
  loja: string;
  onClose: () => void;
  /** Leva o consumo para o carrinho do Caixa. `taxaPct` é 0 ou 10.
   *  "Cobrar tudo" chama só com os dois; "Dividir a conta" manda as partes. */
  onCobrar: (comanda: Comanda, taxaPct: number, opcoes?: OpcoesDaCobranca) => void;
  /** Avisa o Caixa que a lista de abertas mudou (item tirado, cancelada). */
  onMudou?: () => void;
  /** "Cobrar" do painel das abertas (17/10, tc-02): abre já buscando esta
   *  comanda, direto na conferência. */
  numeroInicial?: number | null;
  /** Salão (16/12/2026): o 10% e o modo com que o modal abre. Ausentes =
   *  "Cobrar tudo", e o 10% marcado só na comanda de mesa. */
  taxaInicial?: boolean;
  modoInicial?: ModoDeCobrar;
};

/** Os modos do modal de cobrar (mockup tc-04). */
export type ModoDeCobrar = "tudo" | "dividir" | "itens";

const PESSOAS_PADRAO = 3;

export function FecharComandaModal(props: FecharProps) {
  const { visible, companyId, loja, onClose, onCobrar, onMudou, numeroInicial, taxaInicial, modoInicial } = props;
  const [texto, setTexto] = useState("");
  const [comanda, setComanda] = useState<Comanda | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [comTaxa, setComTaxa] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [confirmaCancelar, setConfirmaCancelar] = useState(false);
  // 16/12: o item que está pedindo motivo para sair, e o motivo digitado
  // (o mesmo campo serve para o item e para a comanda inteira).
  const [cancelandoItem, setCancelandoItem] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  // tc-04: modo e a divisão (uma linha por pessoa: valor digitado e forma).
  const [modo, setModo] = useState<ModoDeCobrar>("tudo");
  const [pessoas, setPessoas] = useState(PESSOAS_PADRAO);
  const [valores, setValores] = useState<string[]>([]);
  const [formas, setFormas] = useState<string[]>([]);
  // "Alguns itens": id do item → quantidade marcada.
  const [sel, setSel] = useState<SelecaoDeItens>({});
  const inputRef = useRef<TextInput>(null);
  const abertas = useAbertas(companyId, visible);
  const lista = abertas.data?.comandas || [];
  // Só a última busca vale: o operador pode digitar outro número antes de a
  // primeira voltar.
  const buscaRef = useRef(0);

  useEffect(function () {
    if (!visible) return;
    setTexto(""); setComanda(null); setErro(null); setComTaxa(taxaInicial === true); setConfirmaCancelar(false);
    setCancelandoItem(null); setMotivo("");
    setModo("tudo"); setPessoas(PESSOAS_PADRAO); setSel({});
    if (numeroInicial) {
      setTexto(String(numeroInicial));
      buscar(numeroInicial, modoInicial);
      return;
    }
    const t = focar(inputRef);
    return function () { clearTimeout(t); };
  }, [visible]);

  function buscar(n: number | null, modoAoAbrir?: ModoDeCobrar) {
    if (n == null) { setErro("Digite o número da comanda."); return; }
    const vez = ++buscaRef.current;
    setBuscando(true); setErro(null); setComanda(null); setConfirmaCancelar(false); setModo("tudo"); setSel({});
    setCancelandoItem(null); setMotivo("");
    comandaApi.get(companyId, n)
      .then(function (r) {
        if (vez !== buscaRef.current) return;
        setComanda(r.comanda);
        // Mesa: os 10% já vêm marcados, como na conta da mesa (qa-ad-02).
        // Aberto por ela, vale o que estava lá. Balcão: como sempre.
        if (n !== numeroInicial || taxaInicial === undefined) {
          setComTaxa(function (antes) { return servicoVemMarcado(r.comanda) || (antes && !servicoVemMarcado(comanda)); });
        }
        if (modoAoAbrir && modoAoAbrir !== "itens") setModo(modoAoAbrir);
      })
      .catch(function (e: any) {
        if (vez !== buscaRef.current) return;
        const code = e?.data?.code;
        setErro(code === "COMANDA_NOT_FOUND" || e?.status === 404
          ? "Não há comanda " + n + " aberta."
          : textoDoErro(e, "Não deu para buscar a comanda. Tente de novo."));
      })
      .finally(function () { if (vez === buscaRef.current) setBuscando(false); });
  }

  /** O "x" do item: abre a caixa do motivo logo abaixo dele. */
  function tirar(itemId: string) {
    if (!comanda || ocupado) return;
    setCancelandoItem(itemId); setConfirmaCancelar(false); setMotivo("");
  }

  function confirmarTirar() {
    const m = motivoDoCancelamento(motivo);
    if (!comanda || ocupado || !cancelandoItem || !m) return;
    setOcupado(true);
    comandaApi.removeItem(companyId, comanda.number, cancelandoItem, m)
      .then(function (r) {
        setComanda(r.comanda); setCancelandoItem(null); setMotivo("");
        abertas.refetch(); onMudou?.();
      })
      .catch(function (e: any) { toast.error(textoDoErro(e, "Não deu para cancelar o item.")); })
      .finally(function () { setOcupado(false); });
  }

  /** "Cancelar comanda": abre a caixa do motivo; quem cancela é ela. */
  function cancelarComanda() {
    if (!comanda || ocupado) return;
    if (!confirmaCancelar) { setConfirmaCancelar(true); setCancelandoItem(null); setMotivo(""); return; }
    const m = motivoDoCancelamento(motivo);
    if (!m) return;
    setOcupado(true);
    const n = comanda.number;
    comandaApi.cancel(companyId, n, m)
      .then(function () {
        toast.success("Comanda " + n + " cancelada");
        setComanda(null); setTexto(""); setConfirmaCancelar(false); setMotivo("");
        abertas.refetch(); onMudou?.();
      })
      .catch(function (e: any) { toast.error(textoDoErro(e, "Não deu para cancelar a comanda.")); })
      .finally(function () { setOcupado(false); });
  }

  function desistirDeCancelar() {
    setCancelandoItem(null); setConfirmaCancelar(false); setMotivo("");
  }

  const taxaPct = comTaxa ? TAXA_DE_SERVICO_PCT : 0;
  // O que está sendo cobrado: a comanda toda, ou só os itens marcados. A
  // taxa de serviço sai sobre isso.
  const emPartes = cobraEmPartes(comanda);
  const porItens = modo === "itens" && emPartes;
  const base = comanda ? (porItens ? totalDaSelecao(comanda, sel) : comanda.subtotal) : 0;
  const taxa = comanda ? taxaDeServico(base, taxaPct) : 0;
  // Salão: o couvert vai com a comanda inteira e fica fora da base do 10%.
  // "Alguns itens" com tudo marcado É a comanda inteira (o carrinho leva o
  // couvert, useComandaNoCaixa.cobrar): o total do botão tem de bater.
  // Couvert já pago vale 0 (valorDoCouvert).
  const soUmaParte = porItens && !!comanda && !selecaoEhAComandaToda(comanda, sel);
  const couvert = comanda && !soUmaParte ? valorDoCouvert(comanda.couvert) : 0;
  const totalFinal = comanda ? Math.round((base + taxa + couvert) * 100) / 100 : 0;
  // Cobrando só uma parte, o couvert ainda não pago também fica na comanda.
  const couvertQueFica = comanda && soUmaParte ? valorDoCouvert(comanda.couvert) : 0;
  const ficaNaComanda = comanda ? Math.round((comanda.subtotal - base + couvertQueFica) * 100) / 100 : 0;
  const temConsumo = !!comanda && comanda.items.length > 0;

  // Dividir: as partes iguais se refazem quando muda o número de pessoas ou
  // o total (taxa marcada, item tirado). O que o operador digitou numa parte
  // vale até lá. A forma de cada pessoa fica.
  useEffect(function () {
    if (modo !== "dividir") return;
    setValores(partesIguais(totalFinal, pessoas).map(valorNoCampo));
    setFormas(function (antes) {
      return Array.from({ length: pessoas }, function (_, i) { return antes[i] || "pix"; });
    });
  }, [modo, pessoas, totalFinal]);

  const valoresDasPartes = valores.map(function (t) { return valorDigitado(t) ?? 0; });
  const divisaoOk = modo === "dividir" && divisaoConfere(valoresDasPartes, totalFinal);
  const podeCobrar = temConsumo && (modo !== "dividir" || divisaoOk) && (!porItens || base > 0);

  function marcar(it: ItemDaComanda) {
    setSel(function (antes) {
      const n = { ...antes };
      n[it.id] = (antes[it.id] || 0) > 0 ? 0 : Number(it.quantity) || 0;
      return n;
    });
  }
  function passo(it: ItemDaComanda, d: number) {
    setSel(function (antes) {
      const n = { ...antes };
      n[it.id] = Math.max(0, Math.min(Number(it.quantity) || 0, (antes[it.id] || 0) + d));
      return n;
    });
  }

  function cobrar() {
    if (!comanda || !podeCobrar) return;
    if (porItens) {
      onCobrar(comanda, taxaPct, { itens: sel });
      return;
    }
    if (modo === "dividir") {
      onCobrar(comanda, taxaPct, {
        partes: valoresDasPartes.map(function (v, i) { return { method: formas[i] || "pix", value: v }; }),
      });
      return;
    }
    onCobrar(comanda, taxaPct);
  }

  const minutos = comanda ? minutosAberta(comanda.opened_at, Date.now()) : null;

  function imprimir() {
    if (!comanda) return;
    imprimirOConsumo(htmlDoConsumo({ comanda: comanda, loja: loja, taxaPct: taxaPct }));
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.modal} testID="modal-fechar-comanda">
          <View style={s.header}>
            <View style={s.headerIcon}><Icon name="clipboard" size={18} color={Colors.violet3} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.title} testID="fechar-comanda-titulo">
                {comanda ? "Cobrar comanda " + rotuloDaComanda(comanda.number, comanda.name) : "Cobrar comanda"}
              </Text>
              <Text style={s.sub}>
                {comanda
                  ? comanda.items.length + (comanda.items.length === 1 ? " item" : " itens") + (minutos != null ? " · aberta " + tempoDaComanda(minutos) : "")
                  : "Digite o número para ver o consumo"}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}><Icon name="x" size={18} color={Colors.ink3} /></Pressable>
          </View>

          <ScrollView style={s.body} contentContainerStyle={s.bodyContent} keyboardShouldPersistTaps="handled">
            <Text style={s.label}>Número da comanda</Text>
            <View style={s.buscaRow}>
              <TextInput
                ref={inputRef}
                testID="fechar-comanda-numero"
                value={texto}
                onChangeText={function (v) { setTexto(v.replace(/\D/g, "").slice(0, 4)); }}
                onSubmitEditing={function () { buscar(numeroDaComanda(texto)); }}
                keyboardType={Platform.OS === "web" ? "default" : "number-pad"}
                inputMode="numeric"
                placeholder="Ex.: 12"
                placeholderTextColor={Colors.ink3}
                style={[s.input, { flex: 1, minWidth: 0 }]}
              />
              <Pressable
                testID="fechar-comanda-buscar"
                onPress={function () { buscar(numeroDaComanda(texto)); }}
                style={s.buscaBtn}
              >
                {buscando ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.btnPriTxt}>Buscar</Text>}
              </Pressable>
            </View>
            {erro && <Text style={s.erro} testID="fechar-comanda-erro">{erro}</Text>}

            {!comanda && (
              <Abertas
                lista={lista}
                ativa={null}
                aCobrar
                onPick={function (n) { setTexto(String(n)); buscar(n); }}
              />
            )}
            {!comanda && !buscando && !abertas.isLoading && lista.length === 0 && !erro && (
              <Text style={s.hint}>Nenhuma comanda aberta agora.</Text>
            )}

            {comanda && (
              <View style={{ marginTop: 14 }} testID="fechar-comanda-consumo">
                <Text style={s.label}>Consumo da comanda {rotuloDaComanda(comanda.number, comanda.name)}</Text>
                {temConsumo && (
                  <View style={s.seg} testID="fechar-comanda-modos">
                    {(emPartes
                      ? ([["tudo", "Cobrar tudo"], ["dividir", "Dividir a conta"], ["itens", "Alguns itens"]] as const)
                      : ([["tudo", "Cobrar tudo"], ["dividir", "Dividir a conta"]] as const)
                    ).map(function ([k, rot]) {
                      const on = modo === k;
                      return (
                        <Pressable
                          key={k}
                          testID={"fechar-comanda-modo-" + k}
                          onPress={function () { setModo(k); setConfirmaCancelar(false); setCancelandoItem(null); }}
                          style={[s.segBtn, on && s.segOn]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                        >
                          <Text style={[s.segTxt, on && { color: "#fff" }]}>{rot}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                {comanda.items.length === 0 && <Text style={s.hint}>Esta comanda está sem itens.</Text>}
                {!!comanda.parcial && (
                  <Text style={s.hint} testID="fechar-comanda-ja-pago">
                    Parte já cobrada: {fmt(comanda.paid_subtotal || 0)}. Aqui está só o que falta.
                  </Text>
                )}
                {porItens && comanda.items.map(function (it) {
                  const q = Math.min(Number(sel[it.id]) || 0, Number(it.quantity) || 0);
                  const on = q > 0;
                  return (
                    <View key={it.id} style={s.linha} testID={"itens-linha-" + it.id}>
                      <Pressable
                        testID={"itens-marcar-" + it.id}
                        onPress={function () { marcar(it); }}
                        style={s.itemMarcar}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={(on ? "Desmarcar " : "Marcar ") + it.name}
                      >
                        <View style={[s.checkItem, on && s.checkOn]}>
                          {on && <Icon name="check" size={13} color="#fff" />}
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.linhaNome} numberOfLines={2}>{it.name}</Text>
                          <Text style={s.linhaSub}>{fmtQtd(it.quantity)} × {fmt(it.unit_price)}</Text>
                        </View>
                      </Pressable>
                      {temPasso(it.quantity) ? (
                        <View style={s.passo}>
                          <Pressable testID={"itens-menos-" + it.id} onPress={function () { passo(it, -1); }} style={s.passoBtn} accessibilityLabel={"Menos " + it.name}>
                            <Text style={s.passoTxt}>−</Text>
                          </Pressable>
                          <Text style={s.passoQtd} testID={"itens-qtd-" + it.id}>{q}</Text>
                          <Pressable testID={"itens-mais-" + it.id} onPress={function () { passo(it, 1); }} style={s.passoBtn} accessibilityLabel={"Mais " + it.name}>
                            <Text style={s.passoTxt}>+</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Text style={s.linhaVal}>{fmt(it.total)}</Text>
                      )}
                    </View>
                  );
                })}
                {modo === "tudo" && comanda.items.map(function (it) {
                  return (
                    <View key={it.id}>
                      <View style={s.linha}>
                        <Text style={s.linhaQtd}>{fmtQtd(it.quantity)}x</Text>
                        <Text style={s.linhaNome} numberOfLines={2}>{it.name}</Text>
                        <Text style={s.linhaVal}>{fmt(it.total)}</Text>
                        <Pressable
                          testID={"fechar-comanda-tirar-" + it.id}
                          onPress={function () { tirar(it.id); }}
                          disabled={ocupado}
                          hitSlop={8}
                          style={s.linhaX}
                          accessibilityLabel={"Cancelar " + it.name + " da comanda"}
                        >
                          <Icon name="x" size={13} color={Colors.ink3} />
                        </Pressable>
                      </View>
                      {cancelandoItem === it.id && (
                        <CaixaDoMotivo
                          testID="motivo-item"
                          titulo={"Por que cancelar " + fmtQtd(it.quantity) + "x " + it.name + "?"}
                          acao="Cancelar item"
                          motivo={motivo}
                          onMotivo={setMotivo}
                          onConfirmar={confirmarTirar}
                          onVoltar={desistirDeCancelar}
                          ocupado={ocupado}
                        />
                      )}
                    </View>
                  );
                })}
                {modo === "tudo" && (comanda.cancelled_items || []).map(function (it) {
                  return (
                    <View key={it.id} style={s.linha} testID={"cancelado-" + it.id}>
                      <Text style={[s.linhaQtd, s.riscado]}>{fmtQtd(it.quantity)}x</Text>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[s.linhaNome, s.riscado]} numberOfLines={2}>{it.name}</Text>
                        <Text style={s.linhaSub} testID={"cancelado-motivo-" + it.id}>{textoDoCancelado(it)}</Text>
                      </View>
                      <Text style={[s.linhaVal, s.riscado]}>{fmt(it.total)}</Text>
                    </View>
                  );
                })}

                <View style={s.resumo}>
                  <View style={s.resumoRow}>
                    <Text style={s.resumoLbl}>{porItens ? "Cobrando agora" : "Consumo"}</Text>
                    <Text style={s.resumoVal} testID="fechar-comanda-base">{fmt(base)}</Text>
                  </View>
                  <Pressable
                    testID="fechar-comanda-taxa"
                    onPress={function () { setComTaxa(!comTaxa); }}
                    style={s.resumoRow}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: comTaxa }}
                  >
                    <View style={s.taxaLbl}>
                      <View style={[s.check, comTaxa && s.checkOn]}>
                        {comTaxa && <Icon name="check" size={11} color="#fff" />}
                      </View>
                      <Text style={s.resumoLbl}>Taxa de serviço ({TAXA_DE_SERVICO_PCT}%)</Text>
                    </View>
                    <Text style={s.resumoVal}>{comTaxa ? fmt(taxa) : "—"}</Text>
                  </Pressable>
                  {couvert > 0 && comanda.couvert && (
                    <View style={s.resumoRow} testID="fechar-comanda-couvert">
                      <Text style={s.resumoLbl}>{nomeEConta(nomeDaLinhaDoCouvert(comanda.couvert))[0]}<Text style={s.junto}>{nomeEConta(nomeDaLinhaDoCouvert(comanda.couvert))[1]}</Text></Text>
                      <Text style={s.resumoVal}>{fmt(couvert)}</Text>
                    </View>
                  )}
                  {couvertPago(comanda.couvert) && (
                    <View style={s.resumoRow} testID="fechar-comanda-couvert-pago">
                      <Text style={[s.resumoLbl, { color: Colors.ink3 }]}>Couvert pago</Text>
                    </View>
                  )}
                  <View style={[s.resumoRow, s.totalRow]}>
                    <Text style={s.totalLbl}>Total</Text>
                    <Text style={s.totalVal} testID="fechar-comanda-total">{fmt(totalFinal)}</Text>
                  </View>
                  {porItens && (
                    <View style={s.resumoRow}>
                      <Text style={s.resumoLbl}>{couvertQueFica > 0 ? "Fica na comanda, com o couvert" : "Fica na comanda"}</Text>
                      <Text style={s.resumoVal} testID="fechar-comanda-fica">{fmt(ficaNaComanda)}</Text>
                    </View>
                  )}
                </View>
                {porItens && (
                  <Text style={s.nota}>
                    Vira uma venda com nota própria. A comanda continua aberta com o que sobrou e só fecha quando não restar item.
                  </Text>
                )}

                {modo === "dividir" && (
                  <Divisao
                    total={totalFinal}
                    pessoas={pessoas}
                    onPessoas={setPessoas}
                    valores={valores}
                    onValor={function (i, v) {
                      setValores(function (antes) { const n = antes.slice(); n[i] = v; return n; });
                    }}
                    formas={formas}
                    onForma={function (i, k) {
                      setFormas(function (antes) { const n = antes.slice(); n[i] = k; return n; });
                    }}
                  />
                )}

                <View style={s.secundarias}>
                  <Pressable testID="fechar-comanda-imprimir" onPress={imprimir} disabled={!temConsumo} style={[s.ghost, !temConsumo && { opacity: 0.5 }]}>
                    <Icon name="file_text" size={13} color={Colors.ink} />
                    <Text style={s.ghostTxt}>Imprimir consumo</Text>
                  </Pressable>
                  {modo === "tudo" && !confirmaCancelar && (
                    <Pressable testID="fechar-comanda-cancelar" onPress={cancelarComanda} disabled={ocupado} style={s.ghost}>
                      <Text style={[s.ghostTxt, { color: Colors.red }]}>Cancelar comanda</Text>
                    </Pressable>
                  )}
                </View>
                {modo === "tudo" && confirmaCancelar && (
                  <CaixaDoMotivo
                    testID="motivo-comanda"
                    titulo={"Por que cancelar a comanda " + rotuloDaComanda(comanda.number, comanda.name) + "?"}
                    acao="Cancelar comanda"
                    motivo={motivo}
                    onMotivo={setMotivo}
                    onConfirmar={cancelarComanda}
                    onVoltar={desistirDeCancelar}
                    ocupado={ocupado}
                  />
                )}
              </View>
            )}
          </ScrollView>

          <View style={s.actions}>
            <Pressable onPress={onClose} style={s.btnSec}><Text style={s.btnSecTxt}>Voltar</Text></Pressable>
            <Pressable
              testID="fechar-comanda-cobrar"
              onPress={cobrar}
              disabled={!podeCobrar}
              style={[s.btnPri, !podeCobrar && s.btnPriOff]}
            >
              <Text style={[s.btnPriTxt, !podeCobrar && s.btnPriTxtOff]}>
                {!temConsumo ? "Cobrar no Caixa" : (porItens && base <= 0 ? "Marque os itens" : "Cobrar " + fmt(totalFinal))}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Dividir a conta (tc-04) ──────────────────────────────────

type DivisaoProps = {
  total: number;
  pessoas: number;
  onPessoas: (n: number) => void;
  valores: string[];
  onValor: (i: number, texto: string) => void;
  formas: string[];
  onForma: (i: number, forma: string) => void;
};

function Divisao(props: DivisaoProps) {
  const { total, pessoas, onPessoas, valores, onValor, formas, onForma } = props;
  const numeros = valores.map(function (t) { return valorDigitado(t) ?? 0; });
  const soma = somaDasPartes(numeros);
  const dif = diferencaDaDivisao(numeros, total);
  const confere = divisaoConfere(numeros, total);
  let aviso = "Confere com a comanda";
  if (!confere) {
    if (dif > 0) aviso = "Faltam " + fmt(dif);
    else if (dif < 0) aviso = "Sobram " + fmt(-dif);
    else aviso = "Cada pessoa precisa de um valor";
  }
  return (
    <View style={{ marginTop: 12 }} testID="fechar-comanda-divisao">
      <Text style={s.label}>Quantas pessoas</Text>
      <View style={s.chips}>
        {PESSOAS_NA_DIVISAO.map(function (n) {
          const on = n === pessoas;
          return (
            <Pressable
              key={n}
              testID={"dividir-pessoas-" + n}
              onPress={function () { onPessoas(n); }}
              style={[s.chipPessoas, on && s.chipOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.chipNum, on && { color: "#fff" }]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 6 }}>
        {valores.map(function (v, i) {
          return (
            <View key={i} style={s.pessoa} testID={"dividir-pessoa-" + i}>
              <View style={s.pessoaTopo}>
                <Text style={s.pessoaNome}>Pessoa {i + 1}</Text>
                <TextInput
                  testID={"dividir-valor-" + i}
                  value={v}
                  onChangeText={function (t) { onValor(i, t.replace(/[^\d,.]/g, "").slice(0, 12)); }}
                  keyboardType={Platform.OS === "web" ? "default" : "decimal-pad"}
                  inputMode="decimal"
                  accessibilityLabel={"Valor da pessoa " + (i + 1)}
                  style={s.pessoaValor}
                />
              </View>
              <View style={s.formas}>
                {FORMAS_NA_DIVISAO.map(function (f) {
                  const on = (formas[i] || "pix") === f.key;
                  return (
                    <Pressable
                      key={f.key}
                      testID={"dividir-forma-" + i + "-" + f.key}
                      onPress={function () { onForma(i, f.key); }}
                      style={[s.forma, on && s.formaOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[s.formaTxt, on && { color: Colors.violet3 }]}>{f.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>

      <View style={s.somaBox}>
        <View style={s.resumoRow}>
          <Text style={s.resumoLbl}>Soma das partes</Text>
          <Text style={s.resumoVal} testID="dividir-soma">{fmt(soma)}</Text>
        </View>
        <View style={s.resumoRow}>
          <Text style={[s.resumoLbl, { color: confere ? Colors.green : Colors.amber, fontWeight: "600" }]} testID="dividir-confere">
            {aviso}
          </Text>
          {confere && <Icon name="check" size={14} color={Colors.green} />}
        </View>
      </View>
      <Text style={s.nota}>
        Uma venda só, com um pagamento por pessoa. A nota fiscal sai uma vez, com as formas de pagamento de cada um. Os centavos que sobram vão para a primeira pessoa.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", alignItems: "center", justifyContent: "center", padding: 16 },
  // Mesma estrutura do CashChangeModal: cabeçalho e ações fixos, miolo rola
  // (botão de confirmar nunca some em monitor baixo).
  modal: {
    width: "100%", maxWidth: 480, maxHeight: "92vh" as any,
    backgroundColor: Colors.bg2, borderRadius: 20, borderWidth: 1, borderColor: Colors.border2,
    display: "flex" as any, flexDirection: "column" as any, overflow: "hidden" as any,
  },
  header: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  headerIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: Colors.violetD, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 15, fontWeight: "600", color: Colors.ink },
  sub: { fontSize: 11.5, color: Colors.ink3, marginTop: 2 },
  body: { flexShrink: 1, flexGrow: 0 },
  bodyContent: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 14 },
  label: { fontSize: 11, color: Colors.ink3, marginBottom: 6, fontWeight: "600" },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 12, marginBottom: 6 },
  labelOpt: { fontSize: 10.5, color: Colors.ink3 },
  input: {
    paddingVertical: 12, paddingHorizontal: 16, backgroundColor: Colors.bg, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.border2, color: Colors.ink, fontSize: 22, fontWeight: "600",
  },
  inputNome: {
    paddingVertical: 11, paddingHorizontal: 14, backgroundColor: Colors.bg, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.border2, color: Colors.ink, fontSize: 15, fontWeight: "500",
  },
  hint: { fontSize: 12, color: Colors.ink2, marginTop: 8 },
  erro: { fontSize: 12, color: Colors.red, marginTop: 8, fontWeight: "600" },
  buscaRow: { flexDirection: "row", gap: 8, alignItems: "stretch" },
  buscaBtn: { minWidth: 92, flexShrink: 0, borderRadius: 12, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minWidth: 76, maxWidth: 150, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, alignItems: "center",
    backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border,
  },
  chipOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipNum: { fontSize: 15, fontWeight: "700", color: Colors.ink },
  chipNome: { fontSize: 11, fontWeight: "600", color: Colors.ink2, marginTop: 1 },
  chipVal: { fontSize: 10.5, color: Colors.ink3, marginTop: 1 },
  linha: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  linhaQtd: { fontSize: 12.5, color: Colors.ink2, fontWeight: "700", minWidth: 34 },
  linhaNome: { flex: 1, fontSize: 13, color: Colors.ink },
  linhaVal: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  // tc-04 "Alguns itens": a linha inteira marca (alvo grande); o − / + fica
  // separado, sem disparar a marcação.
  linhaSub: { fontSize: 11, color: Colors.ink3, marginTop: 1 },
  itemMarcar: { flex: 1, minWidth: 0, minHeight: 42, flexDirection: "row", alignItems: "center", gap: 10 },
  checkItem: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  passo: { flexDirection: "row", alignItems: "center", gap: 6 },
  passoBtn: { width: 36, height: 36, borderRadius: 9, borderWidth: 1, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  passoTxt: { fontSize: 16, fontWeight: "700", color: Colors.violet3 },
  passoQtd: { minWidth: 18, textAlign: "center", fontSize: 14, fontWeight: "700", color: Colors.ink },
  linhaX: { width: 24, height: 24, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: Colors.bg4 },
  // 16/12: item cancelado (fica na lista, riscado) e a caixa do motivo.
  riscado: { textDecorationLine: "line-through", color: Colors.ink3 },
  motivoBox: {
    marginTop: 8, marginBottom: 4, padding: 12, gap: 10, borderRadius: 12,
    backgroundColor: Colors.redD, borderWidth: 1, borderColor: Colors.border2,
  },
  motivoTitulo: { fontSize: 13, color: Colors.ink, fontWeight: "700" },
  motivoChip: {
    paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999,
    backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border,
  },
  motivoChipTxt: { fontSize: 12, color: Colors.ink, fontWeight: "600" },
  motivoToque: { height: 44, borderRadius: 14, flexBasis: 120 },
  motivoConfirmar: { backgroundColor: Colors.red, borderColor: Colors.red },
  resumo: { marginTop: 10, gap: 2 },
  resumoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 7 },
  resumoLbl: { fontSize: 13, color: Colors.ink2 },
  resumoVal: { fontSize: 13, color: Colors.ink, fontWeight: "600" },
  taxaLbl: { flexDirection: "row", alignItems: "center", gap: 8 },
  check: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: Colors.border2, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  totalRow: { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 4, paddingTop: 10 },
  totalLbl: { fontSize: 14, color: Colors.ink, fontWeight: "700" },
  totalVal: { fontSize: 20, color: Colors.ink, fontWeight: "700" },
  secundarias: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  ghost: {
    flexGrow: 1, flexBasis: 150, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center",
    height: 36, borderRadius: 9, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border,
  },
  ghostTxt: { fontSize: 12, color: Colors.ink, fontWeight: "600" },
  actions: {
    flexDirection: "row", gap: 10, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16,
    borderTopWidth: 1, borderTopColor: Colors.border, backgroundColor: Colors.bg2,
  },
  btnSec: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border2, alignItems: "center" },
  btnSecTxt: { fontSize: 13, fontWeight: "500", color: Colors.ink },
  btnPri: { flex: 1.4, paddingVertical: 12, borderRadius: 10, backgroundColor: Colors.violet, alignItems: "center", justifyContent: "center" },
  btnPriOff: { backgroundColor: Colors.violetD },
  btnPriTxt: { fontSize: 13, fontWeight: "600", color: "#fff" },
  btnPriTxtOff: { color: Colors.ink3 },
  junto: { whiteSpace: "nowrap" } as any,
  // tc-04: modos e divisão. Alvos de toque >= 42 px, nada de hover.
  seg: { flexDirection: "row", borderWidth: 1, borderColor: Colors.border2, borderRadius: 12, overflow: "hidden" as any, marginBottom: 6 },
  segBtn: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  segOn: { backgroundColor: Colors.violet },
  segTxt: { fontSize: 12, fontWeight: "600", color: Colors.ink3, textAlign: "center" },
  chipPessoas: {
    minWidth: 44, minHeight: 42, paddingHorizontal: 12, borderRadius: 10, alignItems: "center", justifyContent: "center",
    backgroundColor: Colors.bg4, borderWidth: 1, borderColor: Colors.border,
  },
  pessoa: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 6 },
  pessoaTopo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  pessoaNome: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  pessoaValor: {
    width: 120, minHeight: 40, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, borderColor: Colors.border2,
    backgroundColor: Colors.bg, color: Colors.ink, fontSize: 15, fontWeight: "700", textAlign: "right",
  },
  formas: { flexDirection: "row", gap: 6 },
  forma: { flex: 1, minHeight: 36, borderRadius: 9, borderWidth: 1, borderColor: Colors.border, alignItems: "center", justifyContent: "center" },
  formaOn: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  formaTxt: { fontSize: 12, fontWeight: "600", color: Colors.ink3 },
  somaBox: {
    marginTop: 10, borderWidth: 1, borderColor: Colors.border2, borderRadius: 12, backgroundColor: Colors.bg3,
    paddingHorizontal: 12, paddingVertical: 4,
  },
  nota: { fontSize: 11.5, color: Colors.ink3, marginTop: 8, lineHeight: 17 },
});
