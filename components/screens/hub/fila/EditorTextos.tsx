// ============================================================
// EditorTextos — "Editar os textos da fila" (contrato E2, seções 2 e 6)
//
// Janela com os textos que a Aura deixa prontos (parcela, aniversário, faz tempo que não compra), cada um com
// os campos clicáveis ({Nome}, {Parcela}…) que a Aura preenche, a prévia e "Voltar ao texto da Aura".
// Mais duas escolhas do aniversário: quando entra na fila (no dia ou na semana) e o presente (sem, % ou R$).
// Salvar manda só o que mudou; o 422 do servidor volta com o `campo` e a frase vai embaixo do texto certo.
// O campo de texto é o mesmo editor do "Do seu jeito" (campos como pílulas no meio da frase, só no navegador).
// ============================================================
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, TextInput, ActivityIndicator } from "react-native";
import { BtnPrimario, Lnk, Meta, Pilula, V, t } from "@/components/whatsapp/waVidro";
import { EDITOR_INLINE, SANS, estiloBolha } from "@/components/whatsapp/waVisual";
import { EditorInline } from "@/components/whatsapp/EditorInline";
import { EXEMPLOS, inserirCampo, renderizar, segmentos } from "@/components/whatsapp/waMensagem";
import { codigoDoErro, filaApi, fraseDoErro, nomesDosCampos, type FilaTextos } from "@/services/filaApi";
import { reler } from "@/stores/waFila";
import { tratarSetas } from "../teclado";
import { JanelaVidro } from "./JanelaVidro";

const MAX = 700;
type ModoPresente = "sem" | "percent" | "fixed";

const numero = (s: string) => Number(String(s).replace(",", "."));

const dd = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Exemplos da prévia: o nome da própria loja e o vencimento do jeito que o servidor escreve (waFilaRegras). */
export function exemplosDaPrevia(chave: string, loja: string, agora: Date = new Date()): Record<string, string> {
  const v: Record<string, string> = { "Nome da loja": loja || "sua loja" };
  if (/^parcela_hoje/.test(chave)) v["Vencimento"] = dd(agora); // "vence hoje, 29/11"
  else if (/atraso/.test(chave)) v["Vencimento"] = "ontem";
  return v;
}

function Grupo({ rotulo, children, testID }: { rotulo: string; children: React.ReactNode; testID?: string }) {
  return (
    <View
      testID={testID} accessibilityLabel={rotulo}
      {...({ role: "radiogroup", onKeyDown: (e: any) => tratarSetas(e, { selector: '[role="radio"]', seleciona: true, circular: true, horizontal: true }) } as any)}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
    >
      {children}
    </View>
  );
}

export function EditorTextos({ companyId, onFechar, lojaNome = "" }: { companyId: string; onFechar: () => void; /** O nome da própria loja, para a prévia. */ lojaNome?: string }) {
  const [dados, setDados] = useState<FilaTextos | null>(null);
  const [falhou, setFalhou] = useState<string | null>(null);
  const [textos, setTextos] = useState<Record<string, string>>({});
  const [chave, setChave] = useState<string>("");
  const [sel, setSel] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
  const [quando, setQuando] = useState<"dia" | "semana">("dia");
  const [modo, setModo] = useState<ModoPresente>("sem");
  const [valor, setValor] = useState("");
  const [dias, setDias] = useState("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [geral, setGeral] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setFalhou(null);
    try {
      const d = await filaApi.textos(companyId);
      setDados(d);
      setTextos(Object.fromEntries((d.textos || []).map((x) => [x.chave, x.texto])));
      setQuando(d.aniversario_quando === "semana" ? "semana" : "dia");
      setModo(d.presente ? d.presente.tipo : "sem");
      setValor(d.presente ? String(d.presente.valor).replace(".", ",") : "");
      setDias(d.presente ? String(d.presente.validade_dias) : "");
      setChave((c) => c || d.textos?.[0]?.chave || "");
    } catch (e: any) {
      setFalhou(fraseDoErro(e, "Não consegui carregar os textos agora."));
    }
  }, [companyId]);
  useEffect(() => { void carregar(); }, [carregar]);

  const visiveis = useMemo(() => (dados?.textos || []).filter((x) => {
    if (x.chave === "parcela_hoje_pix") return dados?.tem_pix !== false;
    if (x.chave === "aniversario_com") return modo !== "sem";
    if (x.chave === "aniversario_sem") return modo === "sem";
    return true;
  }), [dados, modo]);
  // O texto escolhido some da lista (ex.: tirou o presente): vai para o primeiro que sobrou.
  useEffect(() => {
    if (visiveis.length && !visiveis.some((x) => x.chave === chave)) setChave(visiveis[0].chave);
  }, [visiveis, chave]);

  const atual = visiveis.find((x) => x.chave === chave) || null;
  const texto = atual ? textos[atual.chave] ?? "" : "";
  const campos = atual ? nomesDosCampos(atual.campos) : [];

  const mudar = (v: string) => {
    if (!atual) return;
    setTextos((m) => ({ ...m, [atual.chave]: v }));
    setErros((e) => { if (!e[atual.chave]) return e; const { [atual.chave]: _x, ...resto } = e; return resto; });
  };
  const inserir = (campo: string) => {
    const r = inserirCampo(texto, campo, sel.start, sel.end);
    mudar(r.texto);
    setSel({ start: r.cursor, end: r.cursor });
  };

  const salvar = async () => {
    if (!dados || salvando) return;
    setSalvando(true); setErros({}); setGeral(null);
    const mudados: Record<string, string | null> = {};
    for (const x of dados.textos) {
      const novo = (textos[x.chave] ?? "").trim();
      if (novo === (x.texto || "").trim()) continue;
      mudados[x.chave] = novo === x.padrao ? null : novo;
    }
    const body: any = {};
    if (Object.keys(mudados).length) body.textos = mudados;
    if (quando !== dados.aniversario_quando) body.aniversario_quando = quando;
    const antes = dados.presente;
    const igualPresente = modo === "sem" ? !antes : !!antes && antes.tipo === modo && antes.valor === numero(valor) && (!dias || antes.validade_dias === Number(dias));
    if (!igualPresente) {
      body.presente = modo === "sem" ? null : { tipo: modo, valor: numero(valor), ...(dias ? { validade_dias: Number(dias) } : {}) };
    }
    try {
      if (Object.keys(body).length) await filaApi.salvarTextos(companyId, body);
      void reler();
      onFechar();
    } catch (e: any) {
      const campo = e?.data?.campo as string | undefined;
      const frase = fraseDoErro(e, "Não consegui salvar agora. Tente de novo.");
      if (campo && codigoDoErro(e) !== "ERRO_INTERNO") {
        setErros({ [campo]: frase });
        if (dados.textos.some((x) => x.chave === campo)) setChave(campo);
      } else setGeral(frase);
    } finally {
      setSalvando(false);
    }
  };

  // Ao escolher o desconto em %, os campos já vêm com 10 e 7 (valores, editáveis); em R$, o valor fica vazio (a regra do campo avisa).
  const escolherModo = (m: ModoPresente) => {
    if (m === modo) return;
    setModo(m);
    const salvo = dados?.presente;
    if (salvo && salvo.tipo === m) { setValor(String(salvo.valor).replace(".", ",")); setDias(String(salvo.validade_dias)); }
    else if (m === "percent") { setValor("10"); setDias("7"); }
    else if (m === "fixed") { setValor(""); setDias("7"); }
  };

  const restaurar = () => {
    if (!atual) return;
    mudar(atual.padrao);
  };

  const partesPrevia = segmentos(texto).map((g) => ({ campo: g.campo, v: g.campo ? renderizar(`{${g.v}}`, { ...EXEMPLOS, ...exemplosDaPrevia(atual?.chave || "", lojaNome) }) : g.v }));
  const diferente = !!atual && texto.trim() !== (atual.padrao || "").trim();
  const longo = texto.length > MAX;

  return (
    <JanelaVidro titulo="Editar os textos da fila" onFechar={onFechar} testID="fila-editor" largura={760}>
      {!dados && !falhou && <View style={{ paddingVertical: 32, alignItems: "center" }}><ActivityIndicator color={V.acc} /></View>}
      {!!falhou && (
        <View style={{ gap: 12 }} testID="fila-editor-falhou">
          <Text accessibilityRole="alert" style={t(15, V.ink, "600", { lineHeight: 22 })}>{falhou}</Text>
          <View style={{ flexDirection: "row" }}><Pilula ligada onPress={() => { void carregar(); }} testID="fila-editor-tentar"><Text style={t(14, V.onTxt, "600")}>Tentar de novo</Text></Pilula></View>
        </View>
      )}
      {!!dados && (
        <>
          <View style={{ gap: 8 }}>
            <Meta>Qual texto</Meta>
            <Grupo rotulo="Texto da fila" testID="fila-editor-textos">
              {visiveis.map((x) => (
                <Pilula key={x.chave} role="radio" ligada={x.chave === chave} semTab={x.chave !== chave} onPress={() => setChave(x.chave)} testID={`fila-editor-texto-${x.chave}`}>
                  {x.titulo}
                </Pilula>
              ))}
            </Grupo>
          </View>

          {!!atual && (
            <View style={{ gap: 10 }} key={atual.chave}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text style={t(14, V.ink2)}>Os campos roxos a Aura preenche sozinha.</Text>
                {diferente && <Lnk onPress={restaurar} testID="fila-editor-restaurar">Voltar ao texto da Aura</Lnk>}
              </View>
              {EDITOR_INLINE ? (
                <EditorInline compacto valor={texto} cursor={sel.start} onChange={mudar} onSel={(a, b) => setSel({ start: a, end: b })} testID="fila-editor-campo" />
              ) : (
                <TextInput
                  value={texto} onChangeText={mudar} multiline accessibilityLabel="Texto da mensagem" testID="fila-editor-campo"
                  onSelectionChange={(e) => setSel({ start: e.nativeEvent.selection.start, end: e.nativeEvent.selection.end })}
                  style={{ minHeight: 110, borderRadius: 14, borderWidth: 1, borderColor: V.campoLine, backgroundColor: V.campoBg, padding: 12, fontSize: 14, lineHeight: 21, color: V.ink, fontFamily: SANS, textAlignVertical: "top" } as any}
                />
              )}
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <Text testID="fila-editor-contador" style={t(12.5, longo ? V.bad : V.ink3, "400", { lineHeight: 18 })}>{`${texto.length} de ${MAX} letras`}</Text>
              </View>
              {!!erros[atual.chave] && <Text accessibilityRole="alert" testID="fila-editor-erro" style={t(13, V.bad, "600", { lineHeight: 19 })}>{erros[atual.chave]}</Text>}
              <View style={{ gap: 6 }}>
                <Text style={t(14, V.ink2)}>Toque para colocar no texto:</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {campos.map((c) => (
                    <Pilula key={c} peq onPress={() => inserir(c)} testID={`fila-editor-campo-${c}`} label={`Colocar o campo ${c}`}>
                      <Text style={t(13, V.ink, "600")}>+ {c}</Text>
                    </Pilula>
                  ))}
                </View>
              </View>
              <View style={[estiloBolha(), { maxWidth: "100%", alignSelf: "flex-end" }]} testID="fila-editor-previa">
                <Text style={t(15, V.ink, "400", { lineHeight: 22 })}>
                  {partesPrevia.map((p, i) => <Text key={i} style={p.campo ? { fontWeight: "700" } : undefined}>{p.v}</Text>)}
                </Text>
                <Text style={t(12, V.ink3, "400", { marginTop: 4, textAlign: "right" })}>prévia</Text>
              </View>
            </View>
          )}

          <View style={{ gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: V.rule }}>
            <Meta style={{ marginTop: 10 }}>Aniversário · quando entra na fila</Meta>
            <Grupo rotulo="Quando o aniversário entra na fila" testID="fila-editor-quando">
              <Pilula role="radio" ligada={quando === "dia"} semTab={quando !== "dia"} onPress={() => setQuando("dia")} testID="fila-editor-quando-dia">No dia</Pilula>
              <Pilula role="radio" ligada={quando === "semana"} semTab={quando !== "semana"} onPress={() => setQuando("semana")} testID="fila-editor-quando-semana">Na semana</Pilula>
            </Grupo>
            {!!erros.aniversario_quando && <Text accessibilityRole="alert" style={t(13, V.bad, "600")}>{erros.aniversario_quando}</Text>}
          </View>

          <View style={{ gap: 8 }}>
            <Meta>Aniversário · presente</Meta>
            <Grupo rotulo="Presente de aniversário" testID="fila-editor-presente">
              <Pilula role="radio" ligada={modo === "sem"} semTab={modo !== "sem"} onPress={() => setModo("sem")} testID="fila-editor-presente-sem">Sem presente</Pilula>
              <Pilula role="radio" ligada={modo === "percent"} semTab={modo !== "percent"} onPress={() => escolherModo("percent")} testID="fila-editor-presente-percent">Desconto em %</Pilula>
              <Pilula role="radio" ligada={modo === "fixed"} semTab={modo !== "fixed"} onPress={() => escolherModo("fixed")} testID="fila-editor-presente-fixed">Valor em R$</Pilula>
            </Grupo>
            {modo !== "sem" && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                <View style={{ gap: 4, flexGrow: 1, minWidth: 150 }}>
                  <Meta style={{ fontSize: 11 }}>{modo === "percent" ? "Desconto (%)" : "Valor (R$)"}</Meta>
                  <TextInput
                    value={valor} onChangeText={setValor} keyboardType="decimal-pad" accessibilityLabel={modo === "percent" ? "Desconto em porcentagem" : "Valor em reais"}
                    placeholder={modo === "percent" ? "10" : "20"} placeholderTextColor={V.ink3} testID="fila-editor-presente-valor"
                    style={campo as any}
                  />
                </View>
                <View style={{ gap: 4, flexGrow: 1, minWidth: 150 }}>
                  <Meta style={{ fontSize: 11 }}>Vale por quantos dias</Meta>
                  <TextInput
                    value={dias} onChangeText={setDias} keyboardType="number-pad" accessibilityLabel="Validade do presente em dias"
                    placeholder="7" placeholderTextColor={V.ink3} testID="fila-editor-presente-dias" style={campo as any}
                  />
                </View>
              </View>
            )}
            {!!erros.presente && <Text accessibilityRole="alert" testID="fila-editor-erro-presente" style={t(13, V.bad, "600", { lineHeight: 19 })}>{erros.presente}</Text>}
          </View>

          {!!geral && <Text accessibilityRole="alert" testID="fila-editor-erro-geral" style={t(13, V.bad, "600", { lineHeight: 19 })}>{geral}</Text>}
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <BtnPrimario onPress={salvar} disabled={salvando || longo} carregando={salvando} testID="fila-editor-salvar" semSeta>Salvar</BtnPrimario>
            <Lnk onPress={onFechar} testID="fila-editor-cancelar">Cancelar</Lnk>
          </View>
        </>
      )}
    </JanelaVidro>
  );
}

const campo = { minHeight: 44, borderRadius: 999, borderWidth: 1, borderColor: V.campoLine, backgroundColor: V.campoBg, paddingHorizontal: 16, fontSize: 14, color: V.ink, fontFamily: SANS };
