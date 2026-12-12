// ============================================================
// Configurações › Impressão e etiquetas › Neste computador (ap-24, 12/12/2026)
//
// Só no app da Aura para PC (lib/desktop.ts → ehDesktop). No navegador e no
// celular o bloco nem existe. Conversa com o processo principal pela ponte
// window.auraDesktop.impressao (desktop/src/preload.js, lib/impressaoDesktop.ts):
//
//   (a) as impressoras que o computador enxerga, com a situação e o uso de
//       cada uma (Cupom, Etiqueta, Folha A4, Gaveta), e "Procurar de novo";
//   (b) para cada papel (Cupom, Etiqueta, Folha A4), qual impressora, com a
//       sugestão automática marcada, e "Imprimir teste" com o resultado ali
//       mesmo, dizendo o que fazer quando não sai;
//   (c) o cupom: largura do papel, cópias e o ajuste da página;
//   (d) a gaveta de dinheiro: abrir nas vendas em dinheiro, em qual
//       impressora ela está ligada, o pino (em Avançado) e "Testar gaveta".
//
// Tudo salva na hora, com o "Salvo" de sempre (useSalvos). A tela manda só o
// que mudou; quem junta e valida é o processo principal (configuracao.js →
// mesclar), que devolve a configuração final, e é ela que a tela mostra.
// As regras puras (sugestão, usos, frases) ficam em lib/impressorasDoComputador.ts.
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { toast } from "@/components/Toast";
import { ehDesktop } from "@/lib/desktop";
import {
  ponteDaImpressao, type ConfiguracaoDaImpressao, type ImpressoraDoComputador, type PonteDaImpressao, type TipoDeImpressao,
} from "@/lib/impressaoDesktop";
import {
  TIPOS_DO_COMPUTADOR, mesclarNaTela, retornoDaGaveta, retornoDoTeste, sugestaoPara, textoDaSituacao, usosDaImpressora,
  type MudancaDaImpressao, type Retorno,
} from "@/lib/impressorasDoComputador";
import { C, WEB, tx } from "./cfgVisual";
import { EtiquetaDeAlcance, Etiqueta, IconeCfg } from "./cfgUi";
import type { PrimitivaDeIcone } from "./grupos";
import { useCascaSeHouver } from "./cascaContext";
import { BlocoSolido, Interruptor, LinhaAjuste, LinhaLivre, Salvo, useCelular, useSalvos } from "./pecas";

const ICONE_COMPUTADOR: PrimitivaDeIcone[] = [{ t: "rect", x: 3, y: 4, w: 18, h: 12, rx: 2 }, { t: "path", d: "M8 20h8M12 16v4" }];
const ICONE_RECARREGAR: PrimitivaDeIcone[] = [{ t: "path", d: "M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" }];
const ICONE_BAIXO: PrimitivaDeIcone[] = [{ t: "path", d: "M7 10l5 5 5-5" }];
const ICONE_CIMA: PrimitivaDeIcone[] = [{ t: "path", d: "M7 14l5-5 5 5" }];

/** Alvo mínimo dos botões e opções deste bloco (é tela de balcão: dedo e mouse). */
const ALVO = 44;

// ── Estado: lista, configuração, testes ─────────────────────────────
type EstadoDoTeste = { testando: boolean; retorno: Retorno | null };

export function useImpressorasDoComputador(ponte: PonteDaImpressao | null) {
  const [lista, setLista] = useState<ImpressoraDoComputador[] | null>(null);
  const [procurando, setProcurando] = useState(false);
  const [config, setConfig] = useState<ConfiguracaoDaImpressao | null>(null);
  const [falhouAoLer, setFalhouAoLer] = useState(false);
  const [testes, setTestes] = useState<Record<string, EstadoDoTeste>>({});
  const { marcar, salvo } = useSalvos();
  const vivo = useRef(true);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const configRef = useRef<ConfiguracaoDaImpressao | null>(null);
  configRef.current = config;
  useEffect(() => () => { vivo.current = false; }, []);

  const procurar = useCallback(async () => {
    if (!ponte) return;
    setProcurando(true);
    try {
      const r: any = await ponte.listar();
      if (vivo.current && r && r.ok && Array.isArray(r.impressoras)) setLista(r.impressoras);
      else if (vivo.current && !lista) setLista([]);
    } catch {
      if (vivo.current && !lista) setLista([]);
    } finally {
      if (vivo.current) setProcurando(false);
    }
  }, [ponte, lista]);

  useEffect(() => {
    if (!ponte) return;
    (async () => {
      try {
        const r: any = await ponte.configuracao();
        if (!vivo.current) return;
        if (r && r.ok && r.configuracao) setConfig(r.configuracao);
        else setFalhouAoLer(true);
      } catch {
        if (vivo.current) setFalhouAoLer(true);
      }
    })();
    void procurar();
  // Uma vez, ao abrir o bloco.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ponte]);

  /** Mostra a mudança na hora e grava em fila (uma de cada vez, na ordem). Volta true quando gravou. */
  const salvar = useCallback((chave: string, mudanca: MudancaDaImpressao): Promise<boolean> => {
    const antes = configRef.current;
    if (!ponte || !antes) return Promise.resolve(false);
    setConfig(mesclarNaTela(antes, mudanca));
    const gravacao = fila.current.then(async () => {
      try {
        const r: any = await ponte.salvarConfiguracao(mudanca);
        if (r && r.ok && r.configuracao) {
          if (vivo.current) setConfig(r.configuracao);
          return true;
        }
      } catch { /* cai no aviso abaixo */ }
      if (vivo.current) setConfig(antes);
      toast.error("Não deu para salvar a impressora. Tente de novo.");
      return false;
    });
    fila.current = gravacao.catch(() => false);
    return marcar(chave, gravacao);
  }, [ponte, marcar]);

  const testar = useCallback(async (chave: string, acao: () => Promise<any>, ler: (r: any) => Retorno) => {
    setTestes((t) => ({ ...t, [chave]: { testando: true, retorno: null } }));
    let r: any = null;
    try { await fila.current; r = await acao(); } catch { r = null; }
    if (vivo.current) setTestes((t) => ({ ...t, [chave]: { testando: false, retorno: ler(r) } }));
  }, []);

  return { lista, procurando, procurar, config, falhouAoLer, salvar, salvo, testes, testar };
}

// ── Peças ────────────────────────────────────────────────────────────
type BotaoProps = { children: string; onPress: () => void; ocupado?: boolean; textoOcupado?: string; icone?: PrimitivaDeIcone[]; testID?: string; label?: string };

/** Pílula de ação com 44 px. Ocupada: não trava o foco (sem disabled); só ignora o toque e avisa (aria-busy). */
export function BotaoDoComputador({ children, onPress, ocupado, textoOcupado, icone, testID, label }: BotaoProps) {
  return (
    <Pressable
      testID={testID}
      onPress={() => { if (!ocupado) onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label || children}
      accessibilityState={{ busy: !!ocupado }}
      {...(WEB ? ({ "aria-busy": !!ocupado } as any) : {})}
      style={({ hovered }: any) => ({
        minHeight: ALVO, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.line2,
        backgroundColor: hovered && !ocupado ? C.sel : C.d2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
        alignSelf: "flex-start", opacity: ocupado ? 0.75 : 1,
      })}
    >
      {ocupado ? <ActivityIndicator size="small" color={C.acc} /> : icone ? <IconeCfg prim={icone} size={16} cor={C.ink} espessura={2} /> : null}
      <Text style={tx(14, C.ink, "600", { whiteSpace: "nowrap" })}>{ocupado && textoOcupado ? textoOcupado : children}</Text>
    </Pressable>
  );
}

/** O resultado do teste, ali do lado: verde quando saiu, vermelho com o que fazer quando não. */
function RetornoDoTeste({ estado, testID }: { estado?: EstadoDoTeste; testID: string }) {
  const r = estado && estado.retorno;
  return (
    <View testID={testID} {...(WEB ? ({ role: "status", "aria-live": "polite" } as any) : { accessibilityLiveRegion: "polite" })} style={{ flexShrink: 1, minWidth: 0, flexBasis: 240, flexGrow: 1 }}>
      {r ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: r.ok ? C.ok : C.erro }} />
          <Text testID={testID + "-texto"} style={tx(13.5, r.ok ? C.ink2 : C.erro, "600", { flexShrink: 1, lineHeight: 19 })}>{r.texto}</Text>
        </View>
      ) : null}
    </View>
  );
}

export type OpcaoDoGrupo = { chave: string; rotulo: string; detalhe?: string; marca?: string; alerta?: string };

/**
 * Radiogroup de pílulas: Tab entra na escolhida, as setas andam e escolhem
 * (como o radio do navegador), Espaço e Enter escolhem a focada.
 */
export function GrupoDeOpcoes({ rotulo, opcoes, atual, onEscolher, idBase }: { rotulo: string; opcoes: OpcaoDoGrupo[]; atual: string; onEscolher: (chave: string) => void; idBase: string }) {
  const temAtual = opcoes.some((o) => o.chave === atual);
  function aoTeclar(e: any) {
    const tecla = e && e.key;
    const adiante = tecla === "ArrowRight" || tecla === "ArrowDown";
    const atras = tecla === "ArrowLeft" || tecla === "ArrowUp";
    if (!adiante && !atras) return;
    if (e.preventDefault) e.preventDefault();
    const n = opcoes.length;
    if (!n) return;
    const i = Math.max(0, opcoes.findIndex((o) => o.chave === atual));
    const proxima = opcoes[(i + (adiante ? 1 : n - 1)) % n];
    onEscolher(proxima.chave);
    try {
      const el = typeof document !== "undefined" ? document.getElementById(idBase + "-" + opcoes.indexOf(proxima)) : null;
      if (el && (el as any).focus) (el as any).focus();
    } catch { /* sem foco */ }
  }
  return (
    <View
      accessibilityRole={"radiogroup" as any}
      accessibilityLabel={rotulo}
      {...(WEB ? ({ onKeyDown: aoTeclar } as any) : {})}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, minWidth: 0 }}
    >
      {opcoes.map((o, i) => {
        const ligada = o.chave === atual;
        const focavel = ligada || (!temAtual && i === 0);
        return (
          <Pressable
            key={o.chave}
            nativeID={idBase + "-" + i}
            testID={idBase + "-" + o.chave}
            accessibilityRole="radio"
            accessibilityLabel={[o.rotulo, o.detalhe, o.marca, o.alerta].filter(Boolean).join(", ")}
            accessibilityState={{ checked: ligada, selected: ligada }}
            {...(WEB ? ({ "aria-checked": ligada, tabIndex: focavel ? 0 : -1 } as any) : {})}
            onPress={() => { if (!ligada) onEscolher(o.chave); }}
            style={({ hovered }: any) => [{
              minHeight: ALVO, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, minWidth: 0, maxWidth: "100%",
              borderColor: ligada ? C.selb : C.line2, backgroundColor: ligada || hovered ? C.sel : C.d2,
              flexDirection: "row", alignItems: "center", gap: 10,
            } as any, ligada && WEB ? ({ boxShadow: "0 0 0 3px " + C.sel } as any) : null]}
          >
            <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: ligada ? C.acc2 : C.line2, alignItems: "center", justifyContent: "center" }}>
              {ligada ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.acc2 }} /> : null}
            </View>
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <Text numberOfLines={2} style={tx(14, C.ink, ligada ? "700" : "600")}>{o.rotulo}</Text>
              {o.detalhe ? <Text numberOfLines={1} style={tx(12.5, C.ink3)}>{o.detalhe}</Text> : null}
            </View>
            {o.marca ? <MarcaPequena texto={o.marca} /> : null}
            {o.alerta ? <MarcaPequena texto={o.alerta} alerta /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function MarcaPequena({ texto, alerta }: { texto: string; alerta?: boolean }) {
  return (
    <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 999, justifyContent: "center", backgroundColor: alerta ? "transparent" : C.chip, borderWidth: alerta ? 1 : 0, borderColor: C.erro }}>
      <Text numberOfLines={1} style={tx(11.5, alerta ? C.erro : C.chipt, "700", { whiteSpace: "nowrap" })}>{texto}</Text>
    </View>
  );
}

function TituloDaParte({ children, texto }: { children: string; texto?: string }) {
  return (
    <View style={{ gap: 2, minWidth: 0 }}>
      <Text accessibilityRole="header" {...({ "aria-level": 3 } as any)} style={tx(15.5, C.ink, "700")}>{children}</Text>
      {texto ? <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19, maxWidth: 620 })}>{texto}</Text> : null}
    </View>
  );
}

// ── (a) As impressoras encontradas ───────────────────────────────────
function ListaDeImpressoras({ lista, config, procurando, procurar }: { lista: ImpressoraDoComputador[] | null; config: ConfiguracaoDaImpressao; procurando: boolean; procurar: () => void }) {
  const cel = useCelular();
  return (
    <LinhaLivre ajuste="impressoras-deste-computador" testID="computador-lista">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <TituloDaParte texto={lista && lista.length ? "O que o computador enxerga agora e para que cada uma está sendo usada." : undefined}>Impressoras encontradas</TituloDaParte>
        <BotaoDoComputador testID="computador-procurar" icone={ICONE_RECARREGAR} ocupado={procurando} textoOcupado="Procurando..." onPress={procurar}>Procurar de novo</BotaoDoComputador>
      </View>
      {lista === null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
          <ActivityIndicator size="small" color={C.acc} />
          <Text style={tx(13.5, C.ink3)}>Procurando as impressoras deste computador...</Text>
        </View>
      ) : lista.length === 0 ? (
        <Text testID="computador-lista-vazia" style={tx(13.5, C.ink2, "400", { marginTop: 12, lineHeight: 19, maxWidth: 620 })}>
          Nenhuma impressora apareceu neste computador. Ligue a impressora, confira o cabo USB e toque em Procurar de novo. Se ela é nova, instale antes o programa (driver) que veio com ela.
        </Text>
      ) : (
        <View style={{ marginTop: 12, gap: 8 }}>
          {lista.map((imp) => {
            const sit = textoDaSituacao(imp);
            const usos = usosDaImpressora(imp.nome, config);
            const cor = sit.tom === "ok" ? C.ok : sit.tom === "erro" ? C.erro : C.ink3;
            const notas = [sit.texto, imp.padrao ? "padrão do computador" : null, imp.ehVirtual ? "salva em arquivo, não imprime papel" : null].filter(Boolean).join(" · ");
            return (
              <View
                key={imp.nome}
                testID={"computador-impressora-" + imp.nome}
                style={{ flexDirection: cel ? "column" : "row", alignItems: cel ? "flex-start" : "center", gap: cel ? 8 : 14, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.d2, minWidth: 0 }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: cel ? undefined : 1, minWidth: 0 }}>
                  <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cor }} />
                  <View style={{ flexShrink: 1, minWidth: 0 }}>
                    <Text numberOfLines={2} style={tx(14.5, C.ink, "700")}>{imp.nomeExibicao || imp.nome}</Text>
                    <Text style={tx(12.5, sit.tom === "erro" ? C.erro : C.ink3, sit.tom === "erro" ? "600" : "400")}>{notas}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {usos.length ? usos.map((u) => <Etiqueta key={u} texto={u} />) : <Etiqueta texto="Sem uso" desligado />}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </LinhaLivre>
  );
}

// ── (b) Uma impressora para cada papel ───────────────────────────────
const NENHUMA = "__nenhuma";

function opcoesDeImpressora(lista: ImpressoraDoComputador[], escolhida: string | null, sugerida: string | null, nenhuma: OpcaoDoGrupo): OpcaoDoGrupo[] {
  const opcoes: OpcaoDoGrupo[] = lista.map((i) => ({
    chave: i.nome,
    rotulo: i.nomeExibicao || i.nome,
    marca: i.nome === sugerida ? "Sugerida" : undefined,
    alerta: i.status === "offline" ? "Desligada" : undefined,
  }));
  // A escolhida sumiu do computador (desligada da tomada, outro USB): continua na lista, avisando.
  if (escolhida && !lista.some((i) => i.nome === escolhida)) opcoes.push({ chave: escolhida, rotulo: escolhida, alerta: "Não encontrada" });
  opcoes.push(nenhuma);
  return opcoes;
}

function PapelDoComputador({ tipo, nome, texto, est, nomeDaLoja, ponte }: {
  tipo: TipoDeImpressao; nome: string; texto: string; nomeDaLoja: string; ponte: PonteDaImpressao;
  est: ReturnType<typeof useImpressorasDoComputador>;
}) {
  const config = est.config!;
  const lista = est.lista || [];
  const escolhida = config.impressoras[tipo];
  const sugerida = sugestaoPara(tipo, lista);
  const opcoes = opcoesDeImpressora(lista, escolhida, sugerida, {
    chave: NENHUMA, rotulo: "Nenhuma", detalhe: "abre a janela de impressão, como no navegador",
  });
  return (
    <LinhaLivre testID={"computador-papel-" + tipo}>
      <TituloDaParte texto={texto}>{nome}</TituloDaParte>
      <View style={{ marginTop: 12 }}>
        <GrupoDeOpcoes
          rotulo={"Impressora para " + nome}
          idBase={"computador-" + tipo}
          opcoes={opcoes}
          atual={escolhida || NENHUMA}
          onEscolher={(c) => { void est.salvar("imp-" + tipo, { impressoras: { [tipo]: c === NENHUMA ? null : c } as any }); }}
        />
      </View>
      <Salvo visivel={est.salvo("imp-" + tipo)} testID={"computador-salvo-" + tipo} />
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
        <BotaoDoComputador
          testID={"computador-teste-" + tipo}
          label={"Imprimir teste de " + nome}
          ocupado={!!(est.testes[tipo] && est.testes[tipo].testando)}
          textoOcupado="Imprimindo..."
          onPress={() => { void est.testar(tipo, () => ponte.imprimirTeste({ tipo, nomeDaLoja }), (r) => retornoDoTeste(tipo, r)); }}
        >Imprimir teste</BotaoDoComputador>
        <RetornoDoTeste estado={est.testes[tipo]} testID={"computador-retorno-" + tipo} />
      </View>
    </LinhaLivre>
  );
}

// ── (c) O cupom: papel, cópias e ajuste ──────────────────────────────
function AjustesDoCupom({ est }: { est: ReturnType<typeof useImpressorasDoComputador> }) {
  const c = est.config!.cupom;
  const copias = c.copias;
  const mudarCopias = (n: number) => { if (n >= 1 && n <= 5 && n !== copias) void est.salvar("copias", { cupom: { copias: n } }); };
  return (
    <>
      <LinhaAjuste
        titulo="Largura do papel do cupom"
        texto="Está escrito na caixa da bobina. A mais comum é a de 80 mm."
        salvo={<Salvo visivel={est.salvo("papel")} />}
        extra={
          <GrupoDeOpcoes
            rotulo="Largura do papel do cupom"
            idBase="computador-papel"
            opcoes={[{ chave: "80", rotulo: "80 mm" }, { chave: "58", rotulo: "58 mm" }]}
            atual={String(c.papel)}
            onEscolher={(k) => { void est.salvar("papel", { cupom: { papel: k === "58" ? 58 : 80 } }); }}
          />
        }
      />
      <LinhaAjuste
        titulo="Cópias de cada cupom"
        texto="Uma para o cliente. Duas se a loja guarda uma via."
        salvo={<Salvo visivel={est.salvo("copias")} />}
        direita={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <BotaoDeConta sinal="-" label="Menos uma cópia" testID="computador-copias-menos" onPress={() => mudarCopias(copias - 1)} />
            <Text testID="computador-copias" {...(WEB ? ({ "aria-live": "polite" } as any) : {})} style={tx(15, C.ink, "700", { minWidth: 70, textAlign: "center" })}>{copias === 1 ? "1 cópia" : copias + " cópias"}</Text>
            <BotaoDeConta sinal="+" label="Mais uma cópia" testID="computador-copias-mais" onPress={() => mudarCopias(copias + 1)} />
          </View>
        }
      />
      <LinhaAjuste
        titulo="Se o cupom sair cortado ou com sobra"
        texto="Troque para o tamanho da impressora: aí quem decide o tamanho da folha é o programa dela."
        salvo={<Salvo visivel={est.salvo("ajuste")} />}
        extra={
          <GrupoDeOpcoes
            rotulo="Tamanho da página do cupom"
            idBase="computador-ajuste"
            opcoes={[{ chave: "conteudo", rotulo: "Do tamanho do cupom", marca: "Normal" }, { chave: "impressora", rotulo: "Do tamanho da impressora" }]}
            atual={c.ajuste}
            onEscolher={(k) => { void est.salvar("ajuste", { cupom: { ajuste: k === "impressora" ? "impressora" : "conteudo" } }); }}
          />
        }
      />
    </>
  );
}

function BotaoDeConta({ sinal, label, onPress, testID }: { sinal: string; label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ hovered }: any) => ({ width: ALVO, height: ALVO, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2, alignItems: "center", justifyContent: "center" })}
    >
      <Text style={tx(20, C.ink, "600", { lineHeight: 22 })}>{sinal === "-" ? "−" : "+"}</Text>
    </Pressable>
  );
}

// ── (d) A gaveta de dinheiro ─────────────────────────────────────────
function Gaveta({ est, ponte }: { est: ReturnType<typeof useImpressorasDoComputador>; ponte: PonteDaImpressao }) {
  const config = est.config!;
  const g = config.gaveta;
  const ligada = g.ligada && g.abrirNaVendaEmDinheiro;
  const [avancado, setAvancado] = useState(false);
  const lista = est.lista || [];
  const doCupom = config.impressoras.cupom;
  // "A mesma do cupom" primeiro: é como quase toda gaveta está ligada.
  // Impressora "de arquivo" (PDF, XPS) não tem cabo de gaveta: fica fora.
  const outras = opcoesDeImpressora(lista.filter((i) => !i.ehVirtual), g.impressora, null, {
    chave: NENHUMA, rotulo: "A mesma do cupom", detalhe: doCupom || "escolha a impressora do cupom acima", marca: "Comum",
  });
  const opcoes = [outras[outras.length - 1]].concat(outras.slice(0, -1));
  return (
    <>
      <LinhaAjuste
        testID="computador-gaveta"
        titulo="Abrir a gaveta nas vendas em dinheiro"
        texto="A gaveta ligada no cabo da impressora abre sozinha quando a venda tem dinheiro. Vale só para este computador."
        salvo={<Salvo visivel={est.salvo("gaveta")} />}
        direita={
          <Interruptor
            value={ligada}
            label="Abrir a gaveta nas vendas em dinheiro"
            testID="toggle-gaveta-do-computador"
            onValueChange={(v) => { void est.salvar("gaveta", { gaveta: { ligada: v, abrirNaVendaEmDinheiro: v } }); }}
          />
        }
      />
      {ligada ? (
        <LinhaLivre testID="computador-gaveta-detalhes">
          {g.rede ? (
            <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{"A gaveta está ligada pela rede, na impressora " + g.rede.host + "."}</Text>
          ) : (
            <>
              <TituloDaParte texto="O cabo da gaveta vai numa impressora (quase sempre a do cupom).">Ligada na impressora</TituloDaParte>
              <View style={{ marginTop: 12 }}>
                <GrupoDeOpcoes
                  rotulo="Impressora da gaveta"
                  idBase="computador-gaveta-imp"
                  opcoes={opcoes}
                  atual={g.impressora || NENHUMA}
                  onEscolher={(c) => { void est.salvar("gaveta-imp", { gaveta: { impressora: c === NENHUMA ? null : c } }); }}
                />
              </View>
              <Salvo visivel={est.salvo("gaveta-imp")} />
            </>
          )}
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
            <BotaoDoComputador
              testID="computador-teste-gaveta"
              ocupado={!!(est.testes.gaveta && est.testes.gaveta.testando)}
              textoOcupado="Abrindo..."
              onPress={() => { void est.testar("gaveta", () => ponte.abrirGaveta(), retornoDaGaveta); }}
            >Testar gaveta</BotaoDoComputador>
            <RetornoDoTeste estado={est.testes.gaveta} testID="computador-retorno-gaveta" />
          </View>
          <Pressable
            testID="computador-gaveta-avancado"
            onPress={() => setAvancado((a) => !a)}
            accessibilityRole="button"
            accessibilityState={{ expanded: avancado }}
            {...(WEB ? ({ "aria-expanded": avancado, "aria-controls": "computador-gaveta-pino" } as any) : {})}
            style={{ minHeight: ALVO, flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginTop: 8, paddingHorizontal: 2 }}
          >
            <Text style={tx(14, C.acc, "600")}>Avançado</Text>
            <IconeCfg prim={avancado ? ICONE_CIMA : ICONE_BAIXO} size={14} cor={C.acc} espessura={2.2} />
          </Pressable>
          {avancado ? (
            <View nativeID="computador-gaveta-pino" testID="computador-gaveta-pino" style={{ gap: 10, marginTop: 4 }}>
              <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19, maxWidth: 620 })}>Pino da gaveta. Troque só se a gaveta não abrir no teste.</Text>
              <GrupoDeOpcoes
                rotulo="Pino da gaveta"
                idBase="computador-pino"
                opcoes={[{ chave: "0", rotulo: "Pino 2", marca: "Comum" }, { chave: "1", rotulo: "Pino 5" }]}
                atual={String(g.pino)}
                onEscolher={(k) => { void est.salvar("pino", { gaveta: { pino: k === "1" ? 1 : 0 } }); }}
              />
              <Salvo visivel={est.salvo("pino")} />
            </View>
          ) : null}
        </LinhaLivre>
      ) : null}
    </>
  );
}

// ── O bloco ──────────────────────────────────────────────────────────
/** "Neste computador". Só existe no app da Aura para PC. */
export function BlocoNesteComputador() {
  if (!ehDesktop()) return null;
  return <NesteComputador ponte={ponteDaImpressao()} />;
}

function NesteComputador({ ponte }: { ponte: PonteDaImpressao | null }) {
  const casca = useCascaSeHouver();
  const nomeDaLoja = casca && casca.nomeDaLoja ? casca.nomeDaLoja : "";
  const est = useImpressorasDoComputador(ponte);
  const alcance = <EtiquetaDeAlcance icone={ICONE_COMPUTADOR} testID="computador-alcance">Vale para este computador</EtiquetaDeAlcance>;
  const sub = "As impressoras deste computador e a gaveta de dinheiro. Com a impressora escolhida, o papel sai direto, sem a janela de impressão.";

  if (!ponte) {
    return (
      <BlocoSolido id="computador" titulo="Neste computador" sub={sub} direitaNoFim={alcance}>
        <LinhaLivre testID="computador-app-velho">
          <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>Atualize o app da Aura para PC para escolher as impressoras aqui. Até lá, a impressão abre a janela de sempre.</Text>
        </LinhaLivre>
      </BlocoSolido>
    );
  }
  if (est.falhouAoLer && !est.config) {
    return (
      <BlocoSolido id="computador" titulo="Neste computador" sub={sub} direitaNoFim={alcance}>
        <LinhaLivre testID="computador-erro">
          <Text style={tx(13.5, C.erro, "600", { lineHeight: 19 })}>Não deu para ler as impressoras deste computador. Feche e abra o app da Aura e tente de novo.</Text>
        </LinhaLivre>
      </BlocoSolido>
    );
  }
  return (
    <BlocoSolido id="computador" titulo="Neste computador" sub={sub} direitaNoFim={alcance} carregando={!est.config}>
      {est.config ? (
        <>
          <ListaDeImpressoras lista={est.lista} config={est.config} procurando={est.procurando} procurar={() => { void est.procurar(); }} />
          {TIPOS_DO_COMPUTADOR.map((t) => (
            <React.Fragment key={t.tipo}>
              <PapelDoComputador tipo={t.tipo} nome={t.nome} texto={t.texto} est={est} nomeDaLoja={nomeDaLoja} ponte={ponte} />
              {t.tipo === "cupom" ? <AjustesDoCupom est={est} /> : null}
            </React.Fragment>
          ))}
          <Gaveta est={est} ponte={ponte} />
        </>
      ) : null}
    </BlocoSolido>
  );
}
