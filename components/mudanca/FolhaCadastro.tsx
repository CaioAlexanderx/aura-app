// Corrigir um produto ou um cliente antes de ele entrar na loja (30/12/2026).
// Vai ao servidor só o que a pessoa mudou.
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { maskBrDate, parseBrDate } from "@/components/inputs/DateInput";
import { BotaoCheio, D, LinkVioleta, Marca, PilulaComIcone, cartaoDeVidro } from "@/components/manda-foto/pecas";
import { C, superficie, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import type { ItemCadastro } from "@/services/mudancaApi";
import { CAMPOS, PALAVRA, TEXTOS_MUDANCA as T, comoVeio, numeroDigitado, telefoneBonito, valorDoCampo, type CampoDoCadastro } from "@/utils/mudanca";
import { Aviso, Campo } from "./pecas";

const TECLADO: Partial<Record<CampoDoCadastro["como"], any>> = {
  dinheiro: { keyboardType: "decimal-pad", inputMode: "decimal", selectTextOnFocus: true, placeholder: "0,00" },
  numero: { keyboardType: "decimal-pad", inputMode: "decimal", selectTextOnFocus: true },
  dia: { keyboardType: "number-pad", inputMode: "numeric", placeholder: "dd/mm/aaaa" },
  telefone: { keyboardType: "phone-pad", inputMode: "tel" },
};
const limpar = (c: CampoDoCadastro, v: string) =>
  c.como === "dinheiro" ? v.replace(/[^\d.,]/g, "").slice(0, 14) : c.como === "numero" ? v.replace(/[^\d.,-]/g, "").slice(0, 14)
    : c.como === "dia" ? maskBrDate(v) : c.como === "telefone" ? telefoneBonito(v) : v;

export function FolhaCadastro({ item, semCusto, onSalvar, onPular, onFechar }: {
  item: ItemCadastro; semCusto: boolean;
  /** Devolvem o que o servidor recusou, ou null quando deu certo. */
  onSalvar: (corpo: Record<string, unknown>) => Promise<string | null>;
  onPular: () => Promise<string | null>;
  onFechar: () => void;
}) {
  useCfgBase();
  const campos = CAMPOS[item.tipo].filter((c) => !(c.soComCusto && semCusto));
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(campos.map((c) => [c.chave, valorDoCampo(c, item.na_aura[c.chave])])));
  const [falta, setFalta] = useState<{ onde: string; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pulado = item.situacao === "pulado";
  const doArquivo = Object.entries(item.no_arquivo || {}).filter(([k, x]) => comoVeio(x) && !(semCusto && /custo|compra/i.test(k)));

  async function fazer(acao: () => Promise<string | null>) {
    if (ocupado) return;
    setFalta(null);
    setOcupado(true);
    const recusa = await acao();
    if (recusa) { setFalta({ onde: "geral", texto: recusa }); setOcupado(false); }
  }
  function salvar() {
    const corpo: Record<string, unknown> = {};
    for (const c of campos) {
      const texto = v[c.chave].trim();
      if (texto === valorDoCampo(c, item.na_aura[c.chave])) continue;
      const lido = !texto ? null : c.como === "dia" ? parseBrDate(texto) || undefined
        : c.como === "dinheiro" ? numeroDigitado(texto) : c.como === "numero" ? numeroDigitado(texto, 3, c.chave === "estoque") : texto;
      if (lido === undefined) { setFalta({ onde: c.chave, texto: "Confira o campo " + c.rotulo + "." }); return; }
      corpo[c.chave] = lido;
    }
    // Sem mudança nenhuma, só o pulado tem o que salvar: ele volta para a lista.
    if (!Object.keys(corpo).length && !pulado) { onFechar(); return; }
    fazer(() => onSalvar(corpo));
  }

  // Campos curtos vão aos pares, sem deixar um sozinho esticado.
  const linhas: CampoDoCadastro[][] = [];
  for (const c of campos) {
    const u = linhas[linhas.length - 1];
    if (c.meio && u && u.length === 1 && u[0].meio) u.push(c); else linhas.push([c]);
  }
  const nome = PALAVRA[item.tipo].um;
  return (
    <ResponsiveSheet visible onClose={onFechar} onBackdropPress={() => {}} maxWidth={560} dataSet={{ cfgRoot: "" }} sheetStyle={[superficie("solid", 24), { padding: 0 }] as any}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 18, gap: 14 }} testID="folha-cadastro">
        <Text accessibilityRole="header" style={tx(19, C.ink, "800", { letterSpacing: -0.38 })}>{"Corrigir este " + nome}</Text>
        {item.problemas.length ? <Aviso testID="cadastro-problemas" lista={item.problemas} /> : null}
        {doArquivo.length ? (
          <View testID="cadastro-no-arquivo" style={[cartaoDeVidro, { borderRadius: 18, padding: 12, gap: 6 }]}>
            <Marca tom="neutro">{T.noArquivo}</Marca>
            {doArquivo.map(([k, x]) => (
              <View key={k} style={{ flexDirection: "row", gap: 8 }}>
                <Text style={tx(13, C.ink3, "400", { flexShrink: 0, maxWidth: "45%" })}>{k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " ")}</Text>
                <Text style={tx(13, C.ink2, "600", { flex: 1, minWidth: 0, textAlign: "right" })}>{comoVeio(x)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {linhas.map((l) => (
          <View key={l[0].chave} style={{ flexDirection: "row", gap: 10 }}>
            {l.map((c) => (
              <View key={c.chave} style={{ flex: 1, minWidth: 0 }}>
                <Campo rotulo={c.rotulo} valor={v[c.chave]} testID={"cadastro-" + c.chave} maxLength={c.max} linhas={c.linhas} doBipe={c.chave === "codigo_de_barras"}
                  erro={falta?.onde === c.chave} escrever={(t: string) => { setFalta(null); setV((a) => ({ ...a, [c.chave]: limpar(c, t) })); }} {...(TECLADO[c.como] || {})} />
              </View>
            ))}
          </View>
        ))}
        {item.avisos.map((a, i) => <Text key={i} style={tx(13, C.ink3, "400", { lineHeight: 19 })}>{a}</Text>)}
        {falta ? <Aviso testID="cadastro-erro" texto={falta.texto} /> : null}
        <BotaoCheio estica d={D.certo} onPress={salvar} ocupado={ocupado} testID="cadastro-salvar">{pulado ? "Voltar para a lista" : "Salvar"}</BotaoCheio>
        {pulado ? null : <PilulaComIcone estica onPress={() => fazer(onPular)} desligado={ocupado} testID="cadastro-pular">{"Não trazer este " + nome}</PilulaComIcone>}
        <View style={{ alignItems: "center" }}><LinkVioleta onPress={onFechar} testID="cadastro-cancelar">Voltar sem mudar</LinkVioleta></View>
      </ScrollView>
    </ResponsiveSheet>
  );
}
