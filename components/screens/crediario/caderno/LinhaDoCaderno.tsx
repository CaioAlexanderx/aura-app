// Uma linha do caderno para conferir (30/12/2026): quem, quanto, vence, tirar,
// a dúvida da letra e, embaixo, a pergunta de quem é a pessoa.
import { Pressable, Text, TextInput, View } from "react-native";
import { estiloDoCampo, letraDoCampo } from "@/components/manda-foto/pecas";
import { estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { Selo, Traco } from "@/components/painel-vidro/pecas";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { deOutraLinha, type Parecido } from "@/services/cadernoApi";
import { faltaNaLinha, mascararValor, venceParaTexto, type LinhaNaTela } from "@/utils/caderno";
import { diaPorExtenso, fimDoTelefone, lerVencimento, mascararDia } from "../regras";

export type CampoDaLinha = "nome" | "valor" | "vence";
const FECHAR = "M18 6L6 18 M6 6l12 12";
/** No mockup: 1.5, 1 e .8. */
const PESO: Record<CampoDaLinha, number> = { nome: 1.5, valor: 1, vence: 0.8 };
export const coluna = (c: CampoDaLinha) => ({ flexGrow: PESO[c], flexShrink: 1, flexBasis: 0, minWidth: 0 });

export function LinhaDoCaderno({ l, numero, hoje, larga, celular, cobrar, registrar, onMudar, onEscolher, onTirar, onProximo }: {
  l: LinhaNaTela; numero: number; hoje: string;
  /** Cabe a coluna do selo ao lado dos campos. */
  larga: boolean; celular: boolean;
  /** Ela já tentou salvar: a linha diz o que falta. */
  cobrar: boolean;
  registrar: (campo: CampoDaLinha, r: TextInput | null) => void;
  onMudar: (m: Partial<Pick<LinhaNaTela, CampoDaLinha>>) => void;
  onEscolher: (p: Parecido | "outra" | "trocar") => void;
  onTirar: () => void;
  onProximo: (campo: CampoDaLinha) => void;
}) {
  const falta = faltaNaLinha(l, hoje);
  const erro = cobrar && falta && falta.campo !== "pessoa" ? falta : null;
  const dia = lerVencimento(l.vence, hoje);
  // O dia só vai por extenso quando não é o óbvio: outro ano, ou já passou.
  const outroAno = !!dia && venceParaTexto(dia, hoje).length > 5;
  const campo = (c: CampoDaLinha, rotulo: string, extra: any) => (
    <View style={coluna(c)}>
      <TextInput ref={(r) => registrar(c, r)} value={l[c]} testID={"caderno-" + c + "-" + numero} accessibilityLabel={rotulo + ", linha " + numero} autoComplete="off" autoCorrect={false}
        placeholderTextColor={C.ink3} blurOnSubmit={false} onSubmitEditing={() => onProximo(c)} {...extra} {...(WEB ? ({ "aria-invalid": erro?.campo === c } as any) : null)}
        style={[estiloDoCampo, { width: "100%", paddingHorizontal: celular ? 8 : 10, fontSize: letraDoCampo(celular, 14), borderColor: erro?.campo === c ? C.erro : C.line2 }]} />
    </View>
  );
  const selo = l.confira ? <Selo tom="acao" testID={"caderno-confira-" + numero}>confira</Selo> : null;
  const daLinha = l.mesma_da_linha ? l.parecidos.filter(deOutraLinha).find((p) => p.linha_id === l.mesma_da_linha) : null;
  const decidido = l.cliente ? "É " + l.cliente.nome + ", " + fimDoTelefone(l.cliente.telefone)
    : daLinha ? "A mesma pessoa da linha " + daLinha.linha : l.outra_pessoa && l.parecidos.length ? "Entra como cadastro novo" : null;

  return (
    <View testID={"caderno-linha-" + numero} style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: celular ? 6 : 8 }}>
        {campo("nome", "Quem", { maxLength: 200, placeholder: "Nome", onChangeText: (nome: string) => onMudar({ nome }) })}
        {campo("valor", "Quanto, em reais", { inputMode: "decimal", placeholder: "0,00", onChangeText: (t: string) => onMudar({ valor: mascararValor(t) }) })}
        {campo("vence", "Vence", { inputMode: "numeric", placeholder: "dia/mês", onChangeText: (t: string) => onMudar({ vence: mascararDia(t) }) })}
        {larga ? <View style={{ width: 62, alignItems: "flex-start" }}>{selo}</View> : null}
        <Pressable onPress={onTirar} accessibilityRole="button" accessibilityLabel={"Tirar a linha " + numero + (l.nome ? ", " + l.nome : "")} testID={"caderno-tirar-" + numero}
          style={({ hovered }: any) => ({ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", flexShrink: 0, backgroundColor: hovered ? C.sel : "transparent" })}>
          <Traco d={FECHAR} tam={17} cor={C.ink3} />
        </Pressable>
      </View>
      {(!larga && selo) || outroAno || erro ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 }}>
          {larga ? null : selo}
          {erro ? <Text testID={"caderno-falta-" + numero} style={tx(13, C.erro, "600", { lineHeight: 18 })}>{erro.mensagem}</Text>
            : outroAno ? <Text testID={"caderno-dia-" + numero} style={tx(12.5, C.ink3)}>{"Vence " + diaPorExtenso(dia!)}</Text> : null}
        </View>
      ) : null}
      {l.escolher ? (
        <View testID={"caderno-quem-" + numero} {...marca("luz")} style={[estiloDaLuz, { position: "relative", padding: 12, gap: 8 }]}>
          <Text style={tx(14, C.ink, "700", { lineHeight: 19 })}>{pergunta(l)}</Text>
          {l.parecidos.map((p) => (
            <Pressable key={p.customer_id || p.linha_id} onPress={() => onEscolher(p)} accessibilityRole="button" testID={"caderno-pessoa-" + (p.customer_id || p.linha_id)}
              style={{ minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text numberOfLines={1} style={tx(14, C.ink, "700", { flex: 1, minWidth: 0 })}>{p.nome}</Text>
              <Text style={tx(12.5, C.ink3)}>{deOutraLinha(p) ? "linha " + p.linha + " deste caderno" : fimDoTelefone(p.telefone)}</Text>
            </Pressable>
          ))}
          <Pilula onPress={() => onEscolher("outra")} testID={"caderno-outra-" + numero}>É outra pessoa</Pilula>
        </View>
      ) : decidido ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12 }}>
          <Text testID={"caderno-decidido-" + numero} style={tx(12.5, C.ink3, "400", { flexShrink: 1 })}>{decidido}</Text>
          <Pressable onPress={() => onEscolher("trocar")} accessibilityRole="button" accessibilityLabel={"Trocar a pessoa da linha " + numero} testID={"caderno-trocar-" + numero} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={tx(13, C.acc, "600")}>Trocar</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function pergunta(l: LinhaNaTela): string {
  const [p] = l.parecidos;
  if (p?.linha_id) return p.nome + " aparece mais de uma vez no caderno. É a mesma pessoa?";
  return l.parecidos.length > 1 ? "Já existe no cadastro. Qual destas é " + l.nome.trim() + "?" : "Já existe " + (p?.nome || l.nome) + " no cadastro. É a mesma pessoa?";
}
