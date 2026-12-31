// ============================================================
// AURA. — A equipe monta as peças de um envio (30/12/2026)
//
// Fotos de um lado, peças do outro. Teclado: Enter passa de campo e abre a
// próxima peça; Ctrl+Enter abre peça nova; Ctrl+D duplica; Ctrl+S salva;
// PageUp e PageDown trocam a foto.
//
// Cada abertura das fotos fica registrada no servidor (a foto do caderno pode
// ter nome de cliente): esta tela só pede de novo quando precisa.
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View, useWindowDimensions, type TextInput } from "react-native";
import { Colors } from "@/constants/colors";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { WebPortal } from "@/components/WebPortal";
import { toast } from "@/components/Toast";
import { mandaFotoEquipeApi, type FotoDoLote, type LoteDaEquipe } from "@/services/mandaFotoApi";
import { pluralize } from "@/utils/plural";
import {
  copiaDaPeca, doServidor, emBranco, lerTamanhos, paraServidor, pecaNova, pendencias, resumoParaLiberar, rotuloDaFoto, tempoAteOPrazo, type PecaEmMontagem,
} from "@/utils/mandaFotoEquipe";
import { apagarCopia, guardarCopia, lerCopia } from "./copiaLocal";
import { LinhaDaMontagem, type AcoesDaLinha, type CampoDaPeca } from "./LinhaDaMontagem";
import { useToque } from "./toque";
import { VisorDaFoto } from "./VisorDaFoto";

const ORDEM: CampoDaPeca[] = ["nome", "cor", "tamanhos", "quantidade", "naLista", "preco"];
/** Os endereços das fotos valem 15 minutos. */
const FOTOS_VELHAS_MS = 13 * 60_000;
const ESPACO_ENTRE_BUSCAS_MS = 20_000;

export function MontagemDoLote({ dados, agora, fotosNaFila, onFechar }: {
  dados: LoteDaEquipe;
  agora: Date;
  /** Quantas fotos a fila diz que este envio tem agora: a loja pode mandar mais. */
  fotosNaFila: number | null;
  onFechar: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const lado = width >= 1100;
  const { lote, texto } = dados;
  const travada = lote.status !== "recebido" && lote.status !== "montando";
  const copia = useRef(travada ? null : lerCopia(lote.id)).current;
  const [fotos, setFotos] = useState<FotoDoLote[]>(dados.fotos);
  const [atual, setAtual] = useState(0);
  const [pecas, setPecas] = useState<PecaEmMontagem[]>(() => copia || (dados.pecas.length ? dados.pecas.map(doServidor) : travada ? [] : [pecaNova(dados.fotos[0]?.id || null)]));
  const [mexeu, setMexeu] = useState(!!copia);
  const [recuperou, setRecuperou] = useState(!!copia);
  const [ocupado, setOcupado] = useState<"salvando" | "liberando" | "cancelando" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<{ chave: string; campo: CampoDaPeca } | null>(null);
  const [confirma, setConfirma] = useState<"liberar" | "cancelar" | null>(null);

  // Os atalhos e as ações das linhas leem sempre o que está na tela.
  const vivo = useRef({ pecas, fotos, atual, mexeu, ocupado });
  vivo.current = { pecas, fotos, atual, mexeu, ocupado };
  const campos = useRef<Record<string, TextInput | null>>({});
  const naPeca = useRef<string | null>(null);
  const aFocar = useRef<string | null>(null);
  const versao = useRef(0);
  const buscadasEm = useRef(Date.now());

  const alterar = useCallback((f: (antes: PecaEmMontagem[]) => PecaEmMontagem[]) => {
    versao.current++;
    setPecas(f);
    setMexeu(true);
    setAviso(null);
    setErro(null);
  }, []);
  const focar = useCallback((chave: string, campo: CampoDaPeca) => {
    const no = campos.current[chave + campo];
    if (no) no.focus(); else aFocar.current = chave + campo;
  }, []);
  useEffect(() => { if (mexeu) guardarCopia(lote.id, pecas); }, [mexeu, pecas, lote.id]);
  useEffect(() => {
    if (!mexeu || typeof window === "undefined") return;
    const segura = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", segura);
    return () => window.removeEventListener("beforeunload", segura);
  }, [mexeu]);

  const buscarFotos = useCallback(async () => {
    if (Date.now() - buscadasEm.current < ESPACO_ENTRE_BUSCAS_MS) return;
    buscadasEm.current = Date.now();
    try { setFotos((await mandaFotoEquipeApi.lote(lote.id)).fotos); } catch { /* o visor diz o que fazer */ }
  }, [lote.id]);
  const verFoto = useCallback((i: number) => {
    const { fotos: f } = vivo.current;
    if (i < 0 || i >= f.length) return;
    setAtual(i);
    if (Date.now() - buscadasEm.current > FOTOS_VELHAS_MS) buscarFotos();
  }, [buscarFotos]);

  const fotoAberta = () => vivo.current.fotos[vivo.current.atual]?.id || null;
  const inserir = useCallback((nova: PecaEmMontagem, depoisDe: string | null) => {
    alterar((antes) => {
      const i = depoisDe ? antes.findIndex((p) => p.chave === depoisDe) : antes.length - 1;
      const saida = antes.slice();
      saida.splice(i + 1, 0, nova);
      return saida;
    });
    aFocar.current = nova.chave + "nome";
  }, [alterar]);

  const acoes = useMemo<AcoesDaLinha>(() => ({
    mudar: (chave, m) => alterar((antes) => antes.map((p) => (p.chave === chave ? { ...p, ...m, ...(m.cor !== undefined ? { corReconhecida: true } : {}) } : p))),
    entrar: (chave) => {
      if (naPeca.current === chave) return;
      naPeca.current = chave;
      const { pecas: ps, fotos: fs, atual: a } = vivo.current;
      const i = fs.findIndex((f) => f.id === ps.find((p) => p.chave === chave)?.fotoId);
      if (i >= 0 && i !== a) verFoto(i);
    },
    enter: (chave, campo) => {
      const { pecas: ps } = vivo.current;
      const i = ps.findIndex((p) => p.chave === chave);
      if (i < 0) return;
      const comTamanho = lerTamanhos(ps[i].tamanhos).tamanhos.length > 0;
      const proximo = ORDEM.slice(ORDEM.indexOf(campo) + 1).find((c) => !(c === "quantidade" && comTamanho));
      if (proximo) focar(chave, proximo);
      else if (ps[i + 1]) focar(ps[i + 1].chave, "nome");
      else if (!emBranco(ps[i])) inserir(pecaNova(fotoAberta()), chave);
    },
    registrar: (chave, campo, r) => {
      if (r) { campos.current[chave + campo] = r; if (aFocar.current === chave + campo) { aFocar.current = null; setTimeout(() => r.focus(), 0); } }
      else delete campos.current[chave + campo];
    },
    duplicar: (chave) => { const p = vivo.current.pecas.find((x) => x.chave === chave); if (p) inserir(copiaDaPeca(p), chave); },
    tirar: (chave) => alterar((antes) => { const resto = antes.filter((p) => p.chave !== chave); return resto.length ? resto : [pecaNova(fotoAberta())]; }),
    usarFotoAberta: (chave) => { const id = fotoAberta(); alterar((antes) => antes.map((p) => (p.chave === chave ? { ...p, fotoId: id, fotoDaPeca: false } : p))); },
  }), [alterar, focar, inserir, verFoto]);

  function achouErro(lista: ReturnType<typeof pendencias>): boolean {
    if (!lista.length) return false;
    setErro({ chave: lista[0].chave, campo: lista[0].campo });
    setAviso(lista[0].texto + (lista.length > 1 ? " E mais " + pluralize(lista.length - 1, "acerto") + "." : ""));
    focar(lista[0].chave, lista[0].campo);
    return true;
  }

  async function salvar(): Promise<boolean> {
    const { pecas: ps, ocupado: o } = vivo.current;
    if (o || travada || achouErro(pendencias(ps, false))) return false;
    const vao = ps.filter((p) => !emBranco(p));
    const minha = versao.current;
    setOcupado("salvando");
    setAviso(null);
    try {
      const r = await mandaFotoEquipeApi.gravarPecas(lote.id, vao.map(paraServidor));
      // O servidor devolve na mesma ordem: cada peça ganha o id dela, e o que
      // foi digitado enquanto salvava fica.
      const porChave = new Map(vao.map((p, i) => [p.chave, r.pecas[i]]));
      setPecas((antes) => antes.map((p) => { const s = porChave.get(p.chave); return s ? { ...p, id: s.id, corReconhecida: s.cor_reconhecida !== false } : p; }));
      if (versao.current === minha) { setMexeu(false); setRecuperou(false); apagarCopia(lote.id); }
      return versao.current === minha;
    } catch (e: any) {
      const i = e?.data?.peca;
      if (typeof i === "number" && vao[i]) setErro({ chave: vao[i].chave, campo: "nome" });
      setAviso(e?.isNetworkError ? "Sem internet. O rascunho está guardado neste computador: salve de novo daqui a pouco." : e?.message || "Não deu para salvar. Tente de novo.");
      return false;
    } finally { setOcupado(null); }
  }

  function pedirLiberar() {
    const { pecas: ps } = vivo.current;
    if (achouErro(pendencias(ps, true))) return;
    if (!ps.some((p) => !emBranco(p))) { setAviso("Monte pelo menos uma peça antes de liberar."); return; }
    setConfirma("liberar");
  }
  async function liberar() {
    setConfirma(null);
    if ((vivo.current.mexeu || lote.status === "recebido") && !(await salvar())) return;
    setOcupado("liberando");
    try {
      await mandaFotoEquipeApi.liberar(lote.id, vivo.current.fotos.length);
      apagarCopia(lote.id);
      toast.success("Peças liberadas para " + lote.loja.nome);
      onFechar();
    } catch (e: any) {
      if (e?.data?.code === "CHEGOU_FOTO_NOVA") { buscadasEm.current = 0; await buscarFotos(); }
      setAviso(e?.data?.code === "CHEGOU_FOTO_NOVA" ? "A loja mandou mais fotos. Elas já estão aqui: confira antes de liberar." : e?.message || "Não deu para liberar. Tente de novo.");
      setOcupado(null);
    }
  }
  async function cancelar() {
    setConfirma(null);
    setOcupado("cancelando");
    try { await mandaFotoEquipeApi.cancelar(lote.id); apagarCopia(lote.id); toast.success("Envio cancelado"); onFechar(); }
    catch (e: any) { setAviso(e?.message || "Não deu para cancelar. Tente de novo."); setOcupado(null); }
  }

  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const tecla = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const { atual: a } = vivo.current;
      if (ctrl && e.key.toLowerCase() === "s") { e.preventDefault(); salvarRef.current(); }
      else if (e.key === "PageDown") { e.preventDefault(); verFoto(a + 1); }
      else if (e.key === "PageUp") { e.preventDefault(); verFoto(a - 1); }
      else if (travada) return;
      else if (ctrl && e.key === "Enter") { e.preventDefault(); e.stopPropagation(); inserir(pecaNova(fotoAberta()), naPeca.current); }
      else if (ctrl && e.key.toLowerCase() === "d" && naPeca.current) { e.preventDefault(); acoes.duplicar(naPeca.current); }
    };
    // Na descida, antes do campo: Ctrl+Enter não pode contar também como Enter.
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [travada, verFoto, inserir, acoes]);

  const prontas = pecas.filter((p) => !emBranco(p)).length;
  const tempo = tempoAteOPrazo(lote.prazo, agora);
  const novas = fotosNaFila !== null && !travada ? fotosNaFila - fotos.length : 0;
  const aberta = fotos[atual]?.id || null;
  const barra = (
    <View testID="montagem-barra" style={{ gap: 8, paddingVertical: 12, backgroundColor: Colors.bg, borderTopWidth: 1, borderTopColor: Colors.border, ...({ position: "sticky", bottom: 0, zIndex: 5 } as any) }}>
      {aviso ? <Text testID="montagem-aviso" accessibilityLiveRegion="assertive" style={{ fontSize: 13, fontWeight: "700", color: Colors.red, lineHeight: 19 }}>{aviso}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <Text testID="montagem-situacao" style={{ flexGrow: 1, fontSize: 13, color: Colors.ink3 }}>
          {pluralize(prontas, "peça") + (ocupado === "salvando" ? " · salvando" : mexeu ? " · falta salvar" : prontas ? " · rascunho salvo" : "")}
        </Text>
        <Botao onPress={() => { salvar(); }} desligado={!!ocupado || !mexeu} testID="montagem-salvar">Salvar rascunho</Botao>
        <Botao cheio onPress={pedirLiberar} desligado={!!ocupado} testID="montagem-liberar">{ocupado === "liberando" ? "Liberando" : "Liberar para a loja"}</Botao>
      </View>
    </View>
  );

  return (
    <View testID="montagem" style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 6 }}>
        <Text style={{ fontSize: 18, fontWeight: "800", color: Colors.ink }}>{lote.loja.nome}</Text>
        {travada ? <Text testID="montagem-travada" style={{ fontSize: 13, fontWeight: "700", color: Colors.ink3 }}>{lote.status === "cancelado" ? "Envio cancelado" : "Já liberado para a loja"}</Text>
          : <Text style={{ fontSize: 13, fontWeight: "800", color: tempo.tom === "ruim" ? Colors.red : tempo.tom === "atenc" ? Colors.amber : Colors.ink3 }}>{tempo.texto}</Text>}
        <View style={{ flex: 1 }} />
        {travada ? null : <Botao onPress={() => setConfirma("cancelar")} desligado={!!ocupado} testID="montagem-cancelar">Cancelar envio</Botao>}
      </View>
      {recuperou ? (
        <Faixa testID="montagem-recuperou" texto="Este rascunho tem mudanças que ficaram só neste computador." acao="Voltar ao que está salvo"
          onPress={() => { apagarCopia(lote.id); versao.current++; setPecas(dados.pecas.length ? dados.pecas.map(doServidor) : [pecaNova(aberta)]); setMexeu(false); setRecuperou(false); }} />
      ) : null}
      {novas > 0 ? <Faixa testID="montagem-fotos-novas" texto={"A loja mandou mais " + pluralize(novas, "foto") + "."} acao="Mostrar" onPress={() => { buscadasEm.current = 0; buscarFotos(); }} /> : null}
      <View style={{ flexDirection: lado ? "row" : "column", gap: 18, alignItems: lado ? "flex-start" : "stretch" }}>
        <View style={lado ? ({ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 12, position: "sticky", top: 12 } as any) : { gap: 12 }}>
          <VisorDaFoto fotos={fotos} atual={atual} onAtual={verFoto} onVenceu={buscarFotos} altura={lado ? Math.max(320, Math.min(720, height - 260)) : 340} />
          {texto ? (
            <View testID="montagem-lista" style={{ borderRadius: 14, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3, padding: 14, gap: 8, maxHeight: lado ? Math.max(320, height - 260) : 340, ...({ overflowY: "auto" } as any) }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: Colors.ink3 }}>Lista que a loja colou</Text>
              <Text selectable style={{ fontSize: 14, lineHeight: 23, color: Colors.ink }}>{texto}</Text>
            </View>
          ) : null}
          {!fotos.length && !texto ? <Text style={{ fontSize: 13, color: Colors.ink3 }}>As fotos deste envio já foram apagadas.</Text> : null}
        </View>
        <View style={lado ? { flexGrow: 1.25, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 10 } : { gap: 10 }}>
          {travada ? null : <Text style={{ fontSize: 12, color: Colors.ink3, lineHeight: 18 }}>Enter passa de campo e abre a próxima peça. Ctrl+Enter: peça nova. Ctrl+D: duplicar. Ctrl+S: salvar. PageUp e PageDown: trocar a foto. O que não dá para ler fica em branco.</Text>}
          {pecas.map((p, i) => (
            <LinhaDaMontagem key={p.chave} peca={p} numero={i + 1} rotuloFoto={rotuloDaFoto(fotos, p.fotoId)} fotoAberta={!!aberta && p.fotoId === aberta} temFotos={fotos.length > 0}
              erro={erro?.chave === p.chave ? erro.campo : null} travada={travada} acoes={acoes} />
          ))}
          {travada ? null : <Botao onPress={() => inserir(pecaNova(aberta), null)} testID="montagem-nova">+ Peça</Botao>}
          {travada ? null : barra}
        </View>
      </View>
      {/* No body: dentro da casca, que rola e anima, a janela saía cortada. */}
      <WebPortal active={!!confirma}>
      <ConfirmDialog visible={confirma === "liberar"} title={"Liberar para " + lote.loja.nome + "?"} message={resumoParaLiberar(pecas)} confirmLabel="Liberar" destructive={false} onConfirm={() => { liberar(); }} onCancel={() => setConfirma(null)} />
      <ConfirmDialog visible={confirma === "cancelar"} title="Cancelar este envio?" message="Use só para foto mandada por engano. O envio sai da fila e a loja não recebe aviso." confirmLabel="Cancelar envio" cancelLabel="Voltar" onConfirm={() => { cancelar(); }} onCancel={() => setConfirma(null)} />
      </WebPortal>
    </View>
  );
}

export function Botao({ children, onPress, desligado, cheio, testID }: { children: string; onPress: () => void; desligado?: boolean; cheio?: boolean; testID: string }) {
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" testID={testID}
      style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: cheio ? Colors.violet : Colors.border2, backgroundColor: cheio ? Colors.violet : Colors.bg3, opacity: desligado ? 0.5 : 1 }}>
      <Text style={{ fontSize: 13.5, fontWeight: "700", color: cheio ? "#fff" : Colors.violet3 }}>{children}</Text>
    </Pressable>
  );
}

export function Faixa({ texto, acao, onPress, testID, violeta }: { texto: string; acao: string; onPress: () => void; testID: string; violeta?: boolean }) {
  const { toque } = useToque();
  return (
    <View testID={testID} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 1, borderColor: violeta ? Colors.violet2 : Colors.amber, backgroundColor: violeta ? Colors.violetD : Colors.amberD, paddingHorizontal: 14, paddingVertical: 6 }}>
      <Text style={{ flexGrow: 1, flexShrink: 1, fontSize: 13, color: Colors.ink, lineHeight: 19 }}>{texto}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" style={{ minHeight: toque(40), justifyContent: "center" }}><Text style={{ fontSize: 13, fontWeight: "700", color: Colors.violet3 }}>{acao}</Text></Pressable>
    </View>
  );
}
