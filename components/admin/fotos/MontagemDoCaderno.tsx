// ============================================================
// AURA. — A equipe digita o caderno de fiado (30/12/2026)
//
// Foto de um lado; quem, quanto e quando vence do outro. Enter passa de campo
// e abre a próxima linha; Ctrl+S salva; PageUp e PageDown trocam a foto.
//
// Tem nome e dívida de cliente: ao contrário das peças, NADA fica guardado
// neste computador. O rascunho vai sozinho para o servidor. E cada abertura
// das fotos fica registrada: esta tela só pede de novo quando precisa.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Colors } from "@/constants/colors";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { WebPortal } from "@/components/WebPortal";
import { toast } from "@/components/Toast";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { diaPorExtenso, lerVencimento, mascararDia } from "@/components/screens/crediario/regras";
import { cadernoEquipeApi } from "@/services/cadernoApi";
import { mandaFotoEquipeApi, type FotoDoLote, type LoteDaEquipe } from "@/services/mandaFotoApi";
import { diaErrado, fiadoDoServidor, fiadoEmBranco, fiadoNovo, fiadoParaServidor, mascararValor, resumoDoCaderno, type FiadoEmMontagem } from "@/utils/caderno";
import { tempoAteOPrazo } from "@/utils/mandaFotoEquipe";
import { pluralize } from "@/utils/plural";
import { Botao, Faixa } from "./MontagemDoLote";
import { Marcar } from "./LinhaDaMontagem";
import { useToque } from "./toque";
import { VisorDaFoto } from "./VisorDaFoto";

type Campo = "nome" | "valor" | "vence";
const ORDEM: Campo[] = ["nome", "valor", "vence"];
const LINHAS_POR_ENVIO = 200;
const SALVA_SOZINHO_MS = 2500;
/** Os endereços das fotos valem 15 minutos. */
const FOTOS_VELHAS_MS = 13 * 60_000;
const ESPACO_ENTRE_BUSCAS_MS = 20_000;

export function MontagemDoCaderno({ dados, agora, fotosNaFila, onFechar }: { dados: LoteDaEquipe; agora: Date; fotosNaFila: number | null; onFechar: () => void }) {
  const { width, height } = useWindowDimensions();
  const lado = width >= 1100;
  const { celular, toque } = useToque();
  const { lote } = dados;
  const hoje = hojeEmSaoPaulo();
  const travada = lote.status !== "recebido" && lote.status !== "montando";
  const [fotos, setFotos] = useState<FotoDoLote[]>(dados.fotos);
  const [atual, setAtual] = useState(0);
  const [linhas, setLinhas] = useState<FiadoEmMontagem[]>(() => (dados.fiados?.length ? dados.fiados.map((f) => fiadoDoServidor(f, hoje)) : travada ? [] : [fiadoNovo()]));
  const [mexeu, setMexeu] = useState(false);
  const [ocupado, setOcupado] = useState<"salvando" | "liberando" | "cancelando" | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirma, setConfirma] = useState<"liberar" | "cancelar" | null>(null);
  const vivo = useRef({ linhas, fotos, atual, mexeu, ocupado });
  vivo.current = { linhas, fotos, atual, mexeu, ocupado };
  const campos = useRef<Record<string, TextInput | null>>({});
  const aFocar = useRef<string | null>(null);
  const versao = useRef(0);
  const buscadasEm = useRef(Date.now());

  const alterar = (f: (antes: FiadoEmMontagem[]) => FiadoEmMontagem[]) => {
    versao.current++;
    setLinhas(f);
    setMexeu(true);
    setAviso(null);
    setErro(null);
  };
  const buscarFotos = useCallback(async () => {
    if (Date.now() - buscadasEm.current < ESPACO_ENTRE_BUSCAS_MS) return;
    buscadasEm.current = Date.now();
    try { setFotos((await mandaFotoEquipeApi.lote(lote.id)).fotos); } catch { /* o visor diz o que fazer */ }
  }, [lote.id]);
  const verFoto = (i: number) => {
    if (i < 0 || i >= vivo.current.fotos.length) return;
    setAtual(i);
    if (Date.now() - buscadasEm.current > FOTOS_VELHAS_MS) void buscarFotos();
  };

  function enter(f: FiadoEmMontagem, campo: Campo) {
    const depois = ORDEM[ORDEM.indexOf(campo) + 1];
    const i = linhas.findIndex((x) => x.chave === f.chave);
    if (depois) campos.current[f.chave + depois]?.focus();
    else if (linhas[i + 1]) campos.current[linhas[i + 1].chave + "nome"]?.focus();
    else if (!fiadoEmBranco(f) && linhas.length < LINHAS_POR_ENVIO) nova();
  }
  function nova() {
    const n = fiadoNovo();
    aFocar.current = n.chave + "nome";
    alterar((antes) => [...antes, n]);
  }
  const registrar = (chave: string) => (r: TextInput | null) => {
    campos.current[chave] = r;
    if (r && aFocar.current === chave) { aFocar.current = null; setTimeout(() => r.focus(), 0); }
  };

  /** `sozinho`: o salvamento automático não reclama de linha pela metade. */
  async function salvar(sozinho = false): Promise<boolean> {
    const { linhas: ls, ocupado: o } = vivo.current;
    if (o || travada) return false;
    const i = ls.findIndex((f) => diaErrado(f, hoje));
    if (i >= 0) {
      if (!sozinho) { setErro(ls[i].chave); setAviso("Linha " + (i + 1) + ": confira o dia do vencimento."); campos.current[ls[i].chave + "vence"]?.focus(); }
      return false;
    }
    const vao = ls.filter((f) => !fiadoEmBranco(f));
    const minha = versao.current;
    setOcupado("salvando");
    try {
      const r = await cadernoEquipeApi.gravar(lote.id, vao.map((f) => fiadoParaServidor(f, hoje)));
      const ids = new Map(vao.map((f, n) => [f.chave, r.fiados[n]?.id]));
      setLinhas((antes) => antes.map((f) => (ids.get(f.chave) ? { ...f, id: ids.get(f.chave) } : f)));
      if (versao.current === minha) setMexeu(false);
      return versao.current === minha;
    } catch (e: any) {
      const n = e?.data?.linha;
      if (typeof n === "number" && vao[n]) setErro(vao[n].chave);
      setAviso(e?.isNetworkError ? "Sem internet. O que você digitou ainda não foi salvo: não feche esta tela." : e?.message || "Não deu para salvar. Tente de novo.");
      return false;
    } finally { setOcupado(null); }
  }
  const salvarRef = useRef(salvar);
  salvarRef.current = salvar;
  useEffect(() => {
    if (!mexeu || travada) return;
    const t = setTimeout(() => { void salvarRef.current(true); }, SALVA_SOZINHO_MS);
    return () => clearTimeout(t);
  }, [linhas, mexeu, travada]);
  useEffect(() => {
    if (!mexeu || typeof window === "undefined" || !window.addEventListener) return;
    const segura = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", segura);
    return () => window.removeEventListener("beforeunload", segura);
  }, [mexeu]);
  const verRef = useRef(verFoto);
  verRef.current = verFoto;
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void salvarRef.current(); }
      else if (e.key === "PageDown") { e.preventDefault(); verRef.current(vivo.current.atual + 1); }
      else if (e.key === "PageUp") { e.preventDefault(); verRef.current(vivo.current.atual - 1); }
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, []);

  async function pedirLiberar() {
    if (vivo.current.linhas.every(fiadoEmBranco)) { setAviso("Digite pelo menos uma linha antes de liberar."); return; }
    if ((vivo.current.mexeu || lote.status === "recebido") && !(await salvar())) return;
    setConfirma("liberar");
  }
  async function liberar() {
    setConfirma(null);
    setOcupado("liberando");
    try {
      await mandaFotoEquipeApi.liberar(lote.id, vivo.current.fotos.length);
      toast.success("Caderno liberado para " + lote.loja.nome);
      onFechar();
    } catch (e: any) {
      const chegou = e?.data?.code === "CHEGOU_FOTO_NOVA";
      if (chegou) { buscadasEm.current = 0; await buscarFotos(); }
      setAviso(chegou ? "A loja mandou mais fotos. Elas já estão aqui: confira antes de liberar." : e?.message || "Não deu para liberar. Tente de novo.");
      setOcupado(null);
    }
  }
  async function cancelar() {
    setConfirma(null);
    setOcupado("cancelando");
    try { await mandaFotoEquipeApi.cancelar(lote.id); toast.success("Envio cancelado"); onFechar(); }
    catch (e: any) { setAviso(e?.message || "Não deu para cancelar. Tente de novo."); setOcupado(null); }
  }

  const tempo = tempoAteOPrazo(lote.prazo, agora);
  const novas = fotosNaFila !== null && !travada ? fotosNaFila - fotos.length : 0;
  const digitadas = linhas.filter((f) => !fiadoEmBranco(f)).length;
  const entrada = (f: FiadoEmMontagem, i: number, c: Campo, rotulo: string, largura: any, extra: any) => (
    <View style={[{ gap: 4 }, largura]}>
      <Text style={{ fontSize: 11, fontWeight: "600", color: Colors.ink3 }}>{rotulo}</Text>
      <TextInput ref={registrar(f.chave + c)} value={f[c]} editable={!travada} accessibilityLabel={rotulo + " da linha " + (i + 1)} testID={"caderno-equipe-" + c + "-" + (i + 1)}
        placeholderTextColor={Colors.ink3} autoComplete="off" autoCorrect={false} blurOnSubmit={false} onSubmitEditing={() => enter(f, c)} {...extra}
        style={{ minHeight: toque(40), borderRadius: 10, borderWidth: 1, borderColor: erro === f.chave ? Colors.red : Colors.border2, backgroundColor: Colors.bg4, color: Colors.ink, paddingHorizontal: 10, fontSize: celular ? 16 : 14, ...({ textOverflow: "ellipsis" } as any) }} />
    </View>
  );
  const mudar = (chave: string, m: Partial<FiadoEmMontagem>) => alterar((antes) => antes.map((f) => (f.chave === chave ? { ...f, ...m } : f)));

  return (
    <View testID="montagem-caderno" style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14, rowGap: 6 }}>
        <Text style={{ fontSize: 18, fontWeight: "800", color: Colors.ink }}>{lote.loja.nome}</Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: Colors.violet3 }}>Caderno de fiado</Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: !travada && tempo.tom === "ruim" ? Colors.red : Colors.ink3 }}>
          {travada ? (lote.status === "cancelado" ? "Envio cancelado" : "Já liberado para a loja") : tempo.texto}
        </Text>
        <View style={{ flex: 1 }} />
        {travada ? null : <Botao onPress={() => setConfirma("cancelar")} desligado={!!ocupado} testID="caderno-equipe-cancelar">Cancelar envio</Botao>}
      </View>
      {novas > 0 ? <Faixa violeta testID="caderno-equipe-novas" texto={"A loja mandou mais " + pluralize(novas, "foto") + "."} acao="Mostrar" onPress={() => { buscadasEm.current = 0; void buscarFotos(); }} /> : null}
      <View style={{ flexDirection: lado ? "row" : "column", gap: 18, alignItems: lado ? "flex-start" : "stretch" }}>
        <View style={lado ? ({ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, position: "sticky", top: 12 } as any) : null}>
          {fotos.length ? <VisorDaFoto fotos={fotos} atual={atual} onAtual={verFoto} onVenceu={buscarFotos} altura={lado ? Math.max(320, Math.min(720, height - 260)) : 340} />
            : <Text style={{ fontSize: 13, color: Colors.ink3 }}>As fotos deste envio já foram apagadas.</Text>}
        </View>
        <View style={lado ? { flexGrow: 1.25, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 10 } : { gap: 10 }}>
          {travada ? null : <Text style={{ fontSize: 12, color: Colors.ink3, lineHeight: 18 }}>Escreva como está no caderno. O que não dá para ler fica em branco, e a dúvida vai marcada. Enter passa de campo e abre a próxima linha. Ctrl+S: salvar. PageUp e PageDown: trocar a foto.</Text>}
          {linhas.map((f, i) => {
            const dia = lerVencimento(f.vence, hoje);
            return (
              <View key={f.chave} testID={"caderno-equipe-linha-" + (i + 1)} style={{ borderRadius: 14, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg3, padding: 12, gap: 6 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 8 }}>
                  <Text style={{ width: 26, fontSize: 13, fontWeight: "800", color: Colors.ink3, paddingBottom: 11 }}>{i + 1}</Text>
                  {entrada(f, i, "nome", "Quem", { flexGrow: 3, flexShrink: 1, flexBasis: 180 }, { maxLength: 200, onChangeText: (nome: string) => mudar(f.chave, { nome }) })}
                  {entrada(f, i, "valor", "Quanto", { width: 110 }, { inputMode: "decimal", placeholder: "0,00", onChangeText: (t: string) => mudar(f.chave, { valor: mascararValor(t) }) })}
                  {entrada(f, i, "vence", "Vence", { width: 104 }, { inputMode: "numeric", placeholder: "dia/mês", onChangeText: (t: string) => mudar(f.chave, { vence: mascararDia(t) }) })}
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, paddingLeft: 34 }}>
                  <Marcar on={f.confira} desligado={travada} onPress={() => mudar(f.chave, { confira: !f.confira })} testID={"caderno-equipe-confira-" + (i + 1)}>A letra deixou dúvida</Marcar>
                  {dia ? <Text style={{ fontSize: 12, color: Colors.ink3 }}>{diaPorExtenso(dia)}</Text> : null}
                  <View style={{ flex: 1 }} />
                  {travada ? null : (
                    <Pressable onPress={() => alterar((antes) => { const resto = antes.filter((x) => x.chave !== f.chave); return resto.length ? resto : [fiadoNovo()]; })} accessibilityRole="button" accessibilityLabel={"Tirar a linha " + (i + 1)} testID={"caderno-equipe-tirar-" + (i + 1)} style={{ minHeight: toque(36), minWidth: toque(0), alignItems: "flex-end", justifyContent: "center", paddingHorizontal: 4 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: "700", color: Colors.violet3 }}>Tirar</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
          {travada || linhas.length >= LINHAS_POR_ENVIO ? null : <Botao onPress={nova} testID="caderno-equipe-nova">+ Linha</Botao>}
          {travada ? null : (
            <View style={{ gap: 8, paddingVertical: 12, backgroundColor: Colors.bg, borderTopWidth: 1, borderTopColor: Colors.border, ...({ position: "sticky", bottom: 0, zIndex: 5 } as any) }}>
              {aviso ? <Text testID="caderno-equipe-aviso" accessibilityLiveRegion="assertive" style={{ fontSize: 13, fontWeight: "700", color: Colors.red, lineHeight: 19 }}>{aviso}</Text> : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                <Text testID="caderno-equipe-situacao" style={{ flexGrow: 1, fontSize: 13, color: Colors.ink3 }}>
                  {pluralize(digitadas, "linha") + (ocupado === "salvando" ? " · salvando" : mexeu ? " · falta salvar" : digitadas ? " · rascunho salvo" : "")}
                </Text>
                <Botao onPress={() => { void salvar(); }} desligado={!!ocupado || !mexeu} testID="caderno-equipe-salvar">Salvar rascunho</Botao>
                <Botao cheio onPress={() => { void pedirLiberar(); }} desligado={!!ocupado} testID="caderno-equipe-liberar">{ocupado === "liberando" ? "Liberando" : "Liberar para a loja"}</Botao>
              </View>
            </View>
          )}
        </View>
      </View>
      {/* No body: dentro da casca, que rola e anima, a janela saía cortada. */}
      <WebPortal active={!!confirma}>
        <ConfirmDialog visible={confirma === "liberar"} title={"Liberar para " + lote.loja.nome + "?"} message={resumoDoCaderno(linhas, hoje)} confirmLabel="Liberar" destructive={false} onConfirm={() => { void liberar(); }} onCancel={() => setConfirma(null)} />
        <ConfirmDialog visible={confirma === "cancelar"} title="Cancelar este envio?" message="Use só para foto mandada por engano. O envio sai da fila e a loja não recebe aviso." confirmLabel="Cancelar envio" cancelLabel="Voltar" onConfirm={() => { void cancelar(); }} onCancel={() => setConfirma(null)} />
      </WebPortal>
    </View>
  );
}
