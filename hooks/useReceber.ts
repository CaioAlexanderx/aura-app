// ============================================================
// useReceber (31/12/2026) — a forma de pagamento escolhida por alguém e o
// passo "Receber" do Caixa no computador.
//
// A regra de fundo: nenhuma venda registra sem uma forma que alguém escolheu.
// A forma que o carrinho traz sozinho (PIX) não conta. Quem barra é o próprio
// handleFinalize (`falta`), então vale para o botão, o F9, o Enter e qualquer
// caminho que termine nele.
//
//   - A escolha zera em venda concluída, venda nova, carrinho vazio, outra
//     loja, e quando a venda vira outra coisa (comanda, condicional…). Produto
//     a mais não apaga a escolha feita no carrinho: ela continua à vista. A
//     feita DENTRO do passo cai se o carrinho mudar, porque o valor mudou.
//   - Esc e bipe voltam à venda com a forma de antes de abrir.
//   - Número no passo espera o tempo do leitor: rajada é código, nunca forma.
//   - O Enter do leitor não abre nem confirma; tecla segurada não vale; depois
//     de abrir (ou de uma janela fechar por cima) há um respiro.
//   - Só no computador com teclado (`ligado`). No toque e no Caixa de uma mão
//     nada disto existe.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { focoEmBotao, focoEmCampo } from "@/utils/atalhosDoCaixa";
import { CONFIRMA_OCIOSO_MS, OCIOSO_MS, criarDetector, criarLeitorDeCampo } from "@/utils/leituraRapida";
import { DEPOIS_DA_TECLA_MS, DEPOIS_DE_ABRIR_MS, DEPOIS_DO_LANCAMENTO_MS, horaDaTecla } from "@/utils/receberNoCaixa";
import { algoAbertoNoCaixa } from "@/hooks/useCursorNaBusca";

export type FormaDoPasso = { key: string; label: string; icon: string };

export type PedidoDoReceber = {
  ligado: boolean;
  /** Muda quando a venda passa a ser outra (loja, comanda, condicional…). */
  venda: string;
  concluida: boolean;
  vazio: boolean;
  /** A venda está sendo registrada: nenhuma tecla responde. */
  emVoo: boolean;
  /** O carrinho resumido num texto. */
  carrinho: string;
  /** As formas que a loja mostra, na ordem do carrinho. */
  formas: FormaDoPasso[];
  forma: string;
  mudarForma: (k: string) => void;
  dividido: boolean;
  desfazerDivisao: () => void;
  /** Nada a cobrar (tudo no vale-presente ou no crédito): não há forma a escolher. */
  semCobranca: boolean;
  /** O Finalizar só explicaria por que não pode: o passo não abre. */
  impedido: boolean;
  /** Janela do Caixa aberta por cima. */
  janela: boolean;
  registrar: () => void;
  onBipe: (code: string) => void;
  /** O produto bipado na hora de receber entrou na venda. */
  avisarDoBipe: () => void;
  codigoCurto: (code: string, comEnter: boolean) => boolean;
};

export function useReceber(p: PedidoDoReceber) {
  const [escolha, setEscolha] = useState<string | null>(null);
  const [abertoCru, setAberto] = useState(false);
  // Enter sem forma: o recado e o número da vez (o brilho acende de novo).
  const [chamada, setChamada] = useState(0);
  // "Dividir pagamento" nasce com a forma que ninguém escolheu.
  const [divisaoCrua, setDivisaoCrua] = useState(false);
  // Número e Enter quase juntos: confirma quando a escolha já estiver na tela.
  const [aConfirmar, setAConfirmar] = useState<string | null>(null);

  const escolhida = p.ligado && !p.dividido && escolha !== null && escolha === p.forma ? escolha : null;
  const cabe = p.ligado && !p.concluida && !p.vazio && !p.dividido && !p.semCobranca && !p.impedido;
  const aberto = abertoCru && cabe;

  const antes = useRef<{ escolha: string | null; forma: string }>({ escolha: null, forma: p.forma });
  const quando = useRef(0); // abriu, ou uma janela fechou por cima
  const ultimoLancamento = useRef(0);
  const ultimaTecla = useRef(0);
  const bipou = useRef(false);
  const vivo = useRef({ ...p, aberto, escolhida, cabe });
  // No render, e não depois: a tecla que fechou uma janela não pode confirmar o passo.
  if (vivo.current.janela !== p.janela || vivo.current.aberto !== aberto) quando.current = Date.now();
  vivo.current = { ...p, aberto, escolhida, cabe };

  function zerar() {
    setEscolha(null); setAberto(false); setChamada(0); setAConfirmar(null); setDivisaoCrua(false);
    bipou.current = false;
  }
  useEffect(() => { zerar(); }, [p.ligado, p.venda, p.concluida]);
  useEffect(() => { if (p.vazio) zerar(); }, [p.vazio]);
  // O passo deixou de caber (dividiu, o vale cobriu tudo): não reabre sozinho.
  useEffect(() => { if (abertoCru && !cabe) setAberto(false); }, [abertoCru, cabe]);
  const carrinhoAntes = useRef(p.carrinho);
  useEffect(() => {
    if (carrinhoAntes.current === p.carrinho) return;
    carrinhoAntes.current = p.carrinho;
    ultimoLancamento.current = Date.now();
    if (aberto) { setEscolha(null); setAConfirmar(null); setChamada(0); }
    if (bipou.current) { bipou.current = false; p.avisarDoBipe(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.carrinho]);

  // A janela que o bipe abriu (tamanho, reserva) fechou sem lançar: nada a avisar.
  useEffect(() => {
    if (p.janela) return;
    const t = setTimeout(() => { bipou.current = false; }, 600);
    return () => clearTimeout(t);
  }, [p.janela]);

  function escolher(k: string) {
    if (p.ligado && p.emVoo) return;
    if (p.ligado) { setEscolha(k); setChamada(0); }
    p.mudarForma(k);
  }
  function abrir() {
    if (aberto) { setChamada((n) => n + 1); return; }
    if (p.dividido) { p.desfazerDivisao(); setDivisaoCrua(false); }
    antes.current = { escolha: escolhida, forma: p.forma };
    bipou.current = false;
    setChamada(0); setAConfirmar(null); setAberto(true);
  }
  function voltar() {
    setAberto(false); setChamada(0); setAConfirmar(null);
    setEscolha(antes.current.escolha);
    if (antes.current.forma !== p.forma) p.mudarForma(antes.current.forma);
  }
  function confirmar(hora: number = Date.now()) {
    const v = vivo.current;
    if (!v.aberto || v.emVoo || v.janela) return;
    if (hora - quando.current < DEPOIS_DE_ABRIR_MS) return;
    if (!v.escolhida) { setChamada((n) => n + 1); return; }
    quando.current = Date.now(); // o segundo Enter de dois rápidos não conta
    v.registrar();
  }
  const fn = useRef({ escolher, confirmar });
  fn.current = { escolher, confirmar };

  useEffect(() => {
    if (aConfirmar === null || aConfirmar !== escolhida) return;
    setAConfirmar(null);
    fn.current.confirmar();
  }, [aConfirmar, escolhida]);

  // A hora da última letra ou número, de quem quer que seja.
  useEffect(() => {
    if (Platform.OS !== "web" || !p.ligado || typeof window === "undefined") return;
    const anotar = (e: KeyboardEvent) => { if ((e.key || "").length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) ultimaTecla.current = horaDaTecla(e); };
    window.addEventListener("keydown", anotar, true);
    return () => window.removeEventListener("keydown", anotar, true);
  }, [p.ligado]);

  // ── As teclas do passo ──────────────────────────────────────────────────
  useEffect(() => {
    if (Platform.OS !== "web" || !aberto || typeof window === "undefined") return;
    let digitado = "";
    let timer: any = null;
    const det = criarDetector();
    const leitor = criarLeitorDeCampo({
      valor: () => "",
      escrever: () => undefined,
      onLeitura: (code) => { limpar(); vivo.current.onBipe(code); },
      aceitaCurta: (code, comEnter) => vivo.current.codigoCurto(code, comEnter),
    });
    function limpar() { digitado = ""; det.reset(); if (timer) { clearTimeout(timer); timer = null; } }
    function formaDigitada(): string | null {
      const i = /^[1-9]$/.test(digitado) ? Number(digitado) - 1 : -1;
      return vivo.current.formas[i]?.key ?? null;
    }
    function assentar() {
      const k = formaDigitada();
      limpar();
      if (k && vivo.current.aberto && !vivo.current.emVoo && !vivo.current.janela) fn.current.escolher(k);
    }
    function aoTecla(e: KeyboardEvent) {
      const v = vivo.current;
      // Janela, seletor ou campo em uso: as teclas são de lá.
      if (v.janela || algoAbertoNoCaixa() || focoEmCampo(e.target)) { limpar(); leitor.cancelar(); return; }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Enter") {
        const jaTratada = e.defaultPrevented; // a guarda do leitor pode ter chegado antes
        const colada = det.colada(e.timeStamp);
        const pedaco = digitado;
        const k = formaDigitada();
        leitor.tecla(e); // fim de uma leitura? aí ela já foi para a venda
        const foiLeitura = !vivo.current.aberto || digitado !== pedaco;
        limpar();
        if (jaTratada || e.defaultPrevented || foiLeitura) return;
        // Colado numa letra ou no fim de uma rajada que não é código: é do leitor.
        if (colada || pedaco.length > 1) { e.preventDefault(); e.stopPropagation(); return; }
        // Num botão (Cliente, uma forma ainda não marcada), o Enter aperta o botão.
        const alvo = e.target as any;
        const formaDoAlvo = alvo?.getAttribute?.("data-testid")?.replace("receber-forma-", "");
        if (focoEmBotao(alvo) && formaDoAlvo !== v.escolhida) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || v.emVoo) return;
        const hora = horaDaTecla(e);
        if (k && k !== v.escolhida) {
          if (hora - quando.current < DEPOIS_DE_ABRIR_MS) { fn.current.escolher(k); return; }
          setAConfirmar(k);
          fn.current.escolher(k);
          return;
        }
        fn.current.confirmar(hora);
        return;
      }
      leitor.tecla(e);
      if ((e.key || "").length !== 1) return;
      if (e.repeat) { limpar(); return; }
      if (det.tecla(e.key, e.timeStamp)) digitado = "";
      digitado += e.key;
      if (timer) clearTimeout(timer);
      timer = setTimeout(assentar, OCIOSO_MS + CONFIRMA_OCIOSO_MS);
    }
    window.addEventListener("keydown", aoTecla, true);
    return () => { window.removeEventListener("keydown", aoTecla, true); limpar(); leitor.cancelar(); };
  }, [aberto]);

  return {
    ligado: p.ligado,
    aberto,
    cabe: cabe && !p.emVoo,
    impedido: p.impedido,
    escolhida,
    formas: p.formas,
    chamada,
    escolher,
    voltar,
    confirmar: () => confirmar(),
    abrir,
    zerar,
    /** O Finalizar tem de perguntar a forma antes? */
    falta: () => p.ligado && !p.semCobranca && (p.dividido ? divisaoCrua : !escolhida),
    /** Enter com a busca vazia. */
    abrirComEnter(e: KeyboardEvent) {
      if (!cabe || p.emVoo || p.janela || e.repeat) return;
      const hora = horaDaTecla(e);
      if (hora - ultimoLancamento.current < DEPOIS_DO_LANCAMENTO_MS) return;
      if (hora - ultimaTecla.current < DEPOIS_DA_TECLA_MS) return;
      abrir();
    },
    /** Um código chegou. No passo, volta à venda e lembra de avisar quando entrar. */
    aoBipar() {
      ultimoLancamento.current = Date.now();
      bipou.current = false;
      if (!aberto || p.emVoo) return;
      voltar();
      bipou.current = true;
    },
    /** O código foi lido até o fim. O aviso só fica esperando se abriu uma
     *  janela (tamanho, reserva): por ela o produto ainda pode entrar. */
    bipeLido() { setTimeout(() => { if (!vivo.current.janela) bipou.current = false; }, 300); },
    // Dividido: a primeira parte herda a forma do carrinho. Só vale como
    // escolhida se alguém a escolheu antes ou mexeu nas partes.
    aoDividir() { setDivisaoCrua(!p.dividido && !escolhida); },
    aoMexerNaDivisao() { setDivisaoCrua(false); },
  };
}

export type Receber = ReturnType<typeof useReceber>;
export default useReceber;
