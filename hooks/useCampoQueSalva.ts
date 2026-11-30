import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/Toast";
import { registrarSalvamento } from "@/utils/salvamentosPendentes";

// ============================================================
// useCampoQueSalva: campo de texto ou número que salva sozinho
// (Configurações, 29/11/2026; decisão do Caio: sem botão Salvar).
//
// Grava ao sair do campo, no Enter, 1 s depois de parar de digitar e ao
// desmontar. Um save por vez por campo: o que a pessoa digitou por último
// vence, sem reordenar. Só grava se mudou. Nunca tira o foco e a resposta de
// um save nunca sobrescreve o que a pessoa continuou digitando.
//
// Estados (`fase`): parado, salvando, salvo (5 s, com Desfazer), voltou
// ("Voltou ao anterior"), erro (validação: só depois de sair do campo ou de 1 s
// parado; não grava), vazio (ao sair volta ao salvo e avisa por 5 s), tentando
// (rede ou 5xx: repete em 2, 5, 10, 30 s e depois a cada 30 s, e na hora que a
// rede volta) e recusado (4xx: a mensagem do servidor, sem repetir).
//
// Desfazer volta ao valor salvo de quando a pessoa entrou no campo (a sessão de
// edição) e grava de novo; se esse valor era vazio, grava vazio.
// ============================================================

export type Resultado = { ok: true } | { ok: false; tipo: "rede" | "servidor"; mensagem: string };

export type FaseDoCampo = "parado" | "salvando" | "salvo" | "voltou" | "erro" | "vazio" | "tentando" | "recusado";

export const TEXTO_TENTANDO = "Não deu para salvar. Tentando de novo…";
export const TEXTO_VAZIO = "Este campo não pode ficar vazio. Voltamos ao que estava salvo.";
export const TEXTO_VOLTOU = "Voltou ao anterior";
/** Tempo do "Salvo" e dos avisos de vazio e de volta. */
export const AVISO_VISIVEL_MS = 5000;
/** "Salvando…" só aparece se o save demorar mais que isso. */
export const SALVANDO_DEMORA_MS = 400;
/** Esperas entre as tentativas quando a rede falha; depois da última, repete a cada 30 s. */
export const ESPERAS_DA_REDE_MS = [2000, 5000, 10000, 30000];

export type OpcoesDoCampo = {
  /** O valor salvo, como a tela o conhece. Muda quando o save volta ou o perfil é relido. */
  valorSalvo: string;
  salvar: (valor: string) => Promise<Resultado>;
  /** Mensagem de erro, ou null se vale. Roda sobre o valor já normalizado. */
  validar?: (valor: string) => string | null;
  /** Como comparar e o que enviar (padrão: tirar espaços das pontas). */
  normalizar?: (valor: string) => string;
  /** Máscara aplicada ao que a pessoa digita (telefone). */
  mascara?: (texto: string) => string;
  /** Vazio não grava: ao sair, volta ao salvo e avisa. Padrão: true. */
  vazioNaoSalva?: boolean;
  atrasoMs?: number;
  /** A pessoa entrou no campo (nova sessão de edição). */
  aoEntrar?: () => void;
};

/** Normalizar também junta espaços repetidos? Não: só as pontas. */
const padrao = (v: string) => v.trim();

/** Erro de uma chamada da API vira o Resultado que o campo entende: 4xx recusa, o resto é rede. */
export function resultadoDoErro(err: any, mensagemPadrao: string): Resultado {
  const status = err && typeof err.status === "number" ? err.status : 0;
  if (status >= 400 && status < 500 && !(err && err.isNetworkError)) {
    const msg = (err && err.data && typeof err.data.error === "string" && err.data.error) || (err && typeof err.message === "string" && err.message) || mensagemPadrao;
    return { ok: false, tipo: "servidor", mensagem: msg };
  }
  return { ok: false, tipo: "rede", mensagem: mensagemPadrao };
}

export type CampoQueSalva = {
  valor: string;
  aoDigitar: (texto: string) => void;
  aoEntrar: () => void;
  aoSair: () => void;
  /** Enter em campo de uma linha. */
  aoEnviar: () => void;
  desfazer: () => void;
  /** Foco no botão Desfazer: enquanto ele (ou o campo) tem o foco, o "Salvo · Desfazer" fica na tela. */
  aoFocarDesfazer: () => void;
  aoDesfocarDesfazer: () => void;
  fase: FaseDoCampo;
  /** Erro de validação, aviso de vazio, tentando ou frase do servidor. */
  mensagem: string | null;
  /** "Salvando…" (só depois de 400 ms). */
  salvandoVisivel: boolean;
  /** "✓ Salvo  Desfazer" está na tela (também realça a borda). */
  salvoVisivel: boolean;
  voltouVisivel: boolean;
  /** Há alteração que ainda não está salva. */
  sujo: boolean;
};

export function useCampoQueSalva(opcoes: OpcoesDoCampo): CampoQueSalva {
  const [valor, setValorEstado] = useState(opcoes.valorSalvo);
  const [fase, setFase] = useState<FaseDoCampo>("parado");
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [demorou, setDemorou] = useState(false);

  const op = useRef(opcoes);
  op.current = opcoes;

  const vivo = useRef(true);
  const valorRef = useRef(opcoes.valorSalvo);
  const baseRef = useRef(opcoes.valorSalvo);       // o último valor confirmado (ou lido do perfil)
  const propRef = useRef(opcoes.valorSalvo);       // o último valorSalvo recebido
  const propMudouRef = useRef(false);              // a prop mudou enquanto o campo estava ocupado
  const focadoRef = useRef(false);
  const desfazerFocadoRef = useRef(false);
  const sessaoRef = useRef<string | null>(null);   // o valor salvo de quando a pessoa entrou no campo
  const loopRef = useRef<Promise<void> | null>(null);
  const querRodarRef = useRef(false);
  const permiteVazioRef = useRef(false);
  const erroDeValidacaoRef = useRef(false);
  const tentandoRef = useRef(false);
  const tentativaRef = useRef(0);
  const faseRef = useRef<FaseDoCampo>("parado");
  const tPausa = useRef<any>(null);
  const tRede = useRef<any>(null);
  const tAviso = useRef<any>(null);
  const tDemora = useRef<any>(null);
  const avisouRedeNaDesmontagem = useRef(false);
  /** Que aviso mostrar quando o save volta bem: "salvo", ou "voltou" quando foi o Desfazer que gravou. */
  const faseDoUltimoSave = useRef<FaseDoCampo>("salvo");

  const norm = (v: string) => (op.current.normalizar || padrao)(v);
  const vazioNaoSalva = () => op.current.vazioNaoSalva !== false;
  const sujoAgora = () => norm(valorRef.current) !== norm(baseRef.current);

  const mudarFase = useCallback((f: FaseDoCampo, msg: string | null = null) => {
    faseRef.current = f;
    if (!vivo.current) return;
    setFase(f);
    setMensagem(msg);
  }, []);

  const setValor = useCallback((v: string) => {
    valorRef.current = v;
    if (vivo.current) setValorEstado(v);
  }, []);

  const limparAviso = () => { if (tAviso.current) { clearTimeout(tAviso.current); tAviso.current = null; } };
  const limparPausa = () => { if (tPausa.current) { clearTimeout(tPausa.current); tPausa.current = null; } };
  const limparRede = () => { if (tRede.current) { clearTimeout(tRede.current); tRede.current = null; } };
  const limparDemora = () => { if (tDemora.current) { clearTimeout(tDemora.current); tDemora.current = null; } };

  /** Um aviso que some sozinho em 5 s (Salvo, Voltou, vazio). */
  const avisarPor5s = useCallback((f: FaseDoCampo, msg: string | null) => {
    limparAviso();
    mudarFase(f, msg);
    // "Salvo · Desfazer" só começa a contar os 5 s quando o foco sai do campo e do Desfazer:
    // quem chega de Tab não pode perder o botão (nem o foco) no caminho.
    if (f === "salvo" && (focadoRef.current || desfazerFocadoRef.current)) return;
    tAviso.current = setTimeout(() => {
      tAviso.current = null;
      if (f === "salvo" || f === "voltou") sessaoRef.current = null;
      if (faseRef.current === f) mudarFase("parado");
    }, AVISO_VISIVEL_MS);
  }, [mudarFase]);
  const segurarSalvo = useCallback(() => { if (faseRef.current === "salvo") limparAviso(); }, []);
  const soltarSalvo = useCallback(() => {
    if (faseRef.current === "salvo" && !focadoRef.current && !desfazerFocadoRef.current) avisarPor5s("salvo", null);
  }, [avisarPor5s]);
  const aoFocarDesfazer = useCallback(() => { desfazerFocadoRef.current = true; segurarSalvo(); }, [segurarSalvo]);
  const aoDesfocarDesfazer = useCallback(() => { desfazerFocadoRef.current = false; soltarSalvo(); }, [soltarSalvo]);

  // O valor salvo mudou por fora (save que voltou, perfil relido): só entra no campo se ele está quieto.
  const adotarProp = useCallback(() => {
    propMudouRef.current = false;
    baseRef.current = propRef.current;
    setValor(propRef.current);
  }, [setValor]);

  useEffect(() => {
    propRef.current = opcoes.valorSalvo;
    if (focadoRef.current || loopRef.current || sujoAgora() || tentandoRef.current) {
      propMudouRef.current = true;
      return;
    }
    adotarProp();
  }, [opcoes.valorSalvo]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Roda o save de tudo que estiver pendente, um de cada vez. Resolve quando o campo termina. */
  const executar = useCallback((): Promise<void> => {
    if (loopRef.current) { querRodarRef.current = true; return loopRef.current; }
    const p = (async () => {
      let ultimo: Resultado | null = null;
      let enviou = false;
      try {
        do {
          querRodarRef.current = false;
          const v = norm(valorRef.current);
          if (v === norm(baseRef.current)) break;
          if (v === "" && vazioNaoSalva() && !permiteVazioRef.current) break;
          const erro = v === "" ? null : (op.current.validar ? op.current.validar(v) : null);
          if (erro) break;

          enviou = true;
          limparRede();
          setDemorou(false);
          limparDemora();
          tDemora.current = setTimeout(() => { tDemora.current = null; if (vivo.current && faseRef.current === "salvando") setDemorou(true); }, SALVANDO_DEMORA_MS);
          if (!tentandoRef.current) mudarFase("salvando");
          let res: Resultado;
          try { res = await op.current.salvar(v); } catch (e: any) { res = resultadoDoErro(e, TEXTO_TENTANDO); }
          limparDemora();
          if (vivo.current) setDemorou(false);
          ultimo = res;
          if (res.ok) {
            baseRef.current = v;
            tentandoRef.current = false;
            tentativaRef.current = 0;
          } else {
            break;
          }
        } while (querRodarRef.current);
      } finally {
        loopRef.current = null;
      }

      if (!enviou) {
        // Digitou de volta o que estava salvo enquanto tentava de novo: nada mais a gravar.
        if (tentandoRef.current && !sujoAgora()) { tentandoRef.current = false; limparRede(); mudarFase("parado"); }
        return;
      }
      const res = ultimo as Resultado | null;
      if (!res) return;
      if (res.ok) {
        permiteVazioRef.current = false;
        if (!vivo.current) return;
        if (!sujoAgora()) {
          // Vale a frase do Desfazer quando foi ele que gravou; senão, "Salvo".
          // Desfeito: a sessão de edição recomeça do valor que voltou.
          if (faseDoUltimoSave.current === "voltou") sessaoRef.current = focadoRef.current ? baseRef.current : null;
          avisarPor5s(faseDoUltimoSave.current, null);
          faseDoUltimoSave.current = "salvo";
          if (!focadoRef.current && propMudouRef.current) adotarProp();
        } else {
          mudarFase("parado");
        }
        return;
      }
      if (res.tipo === "servidor") {
        tentandoRef.current = false;
        faseDoUltimoSave.current = "salvo";
        if (!vivo.current) { try { toast.error(res.mensagem); } catch { /* ok */ } return; }
        mudarFase("recusado", res.mensagem);
        return;
      }
      // Rede ou 5xx: mantém o texto e repete.
      tentandoRef.current = true;
      faseDoUltimoSave.current = "salvo";
      if (!vivo.current) {
        if (!avisouRedeNaDesmontagem.current) {
          avisouRedeNaDesmontagem.current = true;
          try { toast.error("Não deu para salvar uma alteração em Configurações. Confira a conexão e tente de novo."); } catch { /* ok */ }
        }
        return;
      }
      mudarFase("tentando", TEXTO_TENTANDO);
      limparRede();
      const espera = ESPERAS_DA_REDE_MS[Math.min(tentativaRef.current, ESPERAS_DA_REDE_MS.length - 1)];
      tentativaRef.current += 1;
      tRede.current = setTimeout(() => { tRede.current = null; void executar(); }, espera);
    })();
    loopRef.current = p;
    return p;
  }, [mudarFase, avisarPor5s, adotarProp]); // eslint-disable-line react-hooks/exhaustive-deps

  /** A pessoa saiu do campo, deu Enter ou parou de digitar: valida e grava. */
  const tentarGravar = useCallback((origem: "pausa" | "sair") => {
    limparPausa();
    const v = norm(valorRef.current);
    if (v === norm(baseRef.current)) {
      erroDeValidacaoRef.current = false;
      if (tentandoRef.current) { tentandoRef.current = false; limparRede(); mudarFase("parado"); }
      else if (faseRef.current === "erro") mudarFase("parado");
      return;
    }
    if (v === "" && vazioNaoSalva() && !permiteVazioRef.current) {
      if (origem === "sair") {
        // Volta ao que estava salvo e avisa; se o salvo já era vazio, nada.
        const salvo = baseRef.current;
        setValor(salvo);
        erroDeValidacaoRef.current = false;
        if (norm(salvo) !== "") avisarPor5s("vazio", TEXTO_VAZIO);
        else mudarFase("parado");
      }
      return;
    }
    const erro = v === "" ? null : (op.current.validar ? op.current.validar(v) : null);
    if (erro) {
      erroDeValidacaoRef.current = true;
      mudarFase("erro", erro);
      return;
    }
    erroDeValidacaoRef.current = false;
    if (tentandoRef.current) { limparRede(); tentativaRef.current = 0; }
    void executar();
  }, [executar, mudarFase, setValor, avisarPor5s]); // eslint-disable-line react-hooks/exhaustive-deps

  const garantirSessao = () => { if (sessaoRef.current === null) sessaoRef.current = baseRef.current; };

  const aoEntrar = useCallback(() => {
    focadoRef.current = true;
    segurarSalvo();
    garantirSessao();
    if (op.current.aoEntrar) op.current.aoEntrar();
  }, [segurarSalvo]);

  const aoDigitar = useCallback((texto: string) => {
    const t = op.current.mascara ? op.current.mascara(texto) : texto;
    garantirSessao();
    permiteVazioRef.current = false;
    setValor(t);
    // Digitar tira o que era aviso de um save anterior; "tentando" fica até gravar.
    if (faseRef.current === "salvo" || faseRef.current === "voltou" || faseRef.current === "vazio" || faseRef.current === "recusado") {
      limparAviso();
      mudarFase("parado");
    } else if (faseRef.current === "erro") {
      const v = norm(t);
      const erro = v === "" ? null : (op.current.validar ? op.current.validar(v) : null);
      if (!erro) { erroDeValidacaoRef.current = false; mudarFase("parado"); }
    }
    limparPausa();
    tPausa.current = setTimeout(() => { tPausa.current = null; tentarGravar("pausa"); }, op.current.atrasoMs ?? 1000);
  }, [tentarGravar, setValor, mudarFase]); // eslint-disable-line react-hooks/exhaustive-deps

  const aoSair = useCallback(() => {
    focadoRef.current = false;
    tentarGravar("sair");
    soltarSalvo();
    // Nada pendente: o que o servidor devolveu (telefone normalizado) entra no campo.
    if (!loopRef.current && !sujoAgora() && propMudouRef.current) adotarProp();
  }, [tentarGravar, adotarProp, soltarSalvo]);

  const aoEnviar = useCallback(() => { tentarGravar("sair"); }, [tentarGravar]);

  const desfazer = useCallback(() => {
    const alvo = sessaoRef.current;
    if (alvo === null) return;
    limparPausa();
    limparAviso();
    setValor(alvo);
    permiteVazioRef.current = true;
    sessaoRef.current = null;
    erroDeValidacaoRef.current = false;
    faseDoUltimoSave.current = "voltou";
    if (norm(alvo) === norm(baseRef.current)) { avisarPor5s("voltou", null); faseDoUltimoSave.current = "salvo"; return; }
    avisarPor5s("voltou", null);
    void executar();
  }, [executar, avisarPor5s, setValor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rede que volta: tenta na hora.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const aoVoltar = () => {
      if (!tentandoRef.current) return;
      limparRede();
      tentativaRef.current = 0;
      void executar();
    };
    window.addEventListener("online", aoVoltar);
    return () => { try { window.removeEventListener("online", aoVoltar); } catch { /* ok */ } };
  }, [executar]);

  // Registro para a troca de loja e para fechar a aba.
  useEffect(() => registrarSalvamento({
    pendente: () => !!loopRef.current || tentandoRef.current || (sujoAgora() && !erroDeValidacaoRef.current && !(norm(valorRef.current) === "" && vazioNaoSalva() && !permiteVazioRef.current)),
    flush: () => {
      limparPausa();
      limparRede();
      if (tentandoRef.current) tentativaRef.current = 0;
      const v = norm(valorRef.current);
      const gravavel = v !== norm(baseRef.current) && !(v === "" && vazioNaoSalva() && !permiteVazioRef.current) && !(v !== "" && op.current.validar && op.current.validar(v));
      if (gravavel) return executar();
      return loopRef.current || Promise.resolve();
    },
  }), [executar]); // eslint-disable-line react-hooks/exhaustive-deps

  // Desmontar com pendência grava; o resultado já não mexe no estado.
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      limparPausa(); limparRede(); limparAviso(); limparDemora();
      const v = norm(valorRef.current);
      const gravavel = v !== norm(baseRef.current) && !(v === "" && vazioNaoSalva() && !permiteVazioRef.current) && !(v !== "" && op.current.validar && op.current.validar(v));
      if (gravavel) void executar();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    valor,
    aoDigitar, aoEntrar, aoSair, aoEnviar, desfazer, aoFocarDesfazer, aoDesfocarDesfazer,
    fase,
    mensagem,
    salvandoVisivel: fase === "salvando" && demorou,
    salvoVisivel: fase === "salvo",
    voltouVisivel: fase === "voltou",
    sujo: norm(valor) !== norm(baseRef.current),
  };
}
