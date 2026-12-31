// Uma linha do caderno para conferir (30/12/2026): quem, quanto, vence, tirar,
// a dúvida da letra e, embaixo, a pergunta de quem é a pessoa.
import { Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import { estiloDoCampo, letraDoCampo } from "@/components/manda-foto/pecas";
import { estiloDaLuz, marca } from "@/components/painel-vidro/movimento";
import { Selo, Traco } from "@/components/painel-vidro/pecas";
import { C, WEB, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { deOutraLinha, type Parecido } from "@/services/cadernoApi";
import { faltaNaLinha, mascararValor, venceParaTexto, type LinhaNaTela } from "@/utils/caderno";
import { MesmaPessoa } from "../pecas";
import { diaPorExtenso, fimDoTelefone, lerVencimento, mascararDia } from "../regras";

export type CampoDaLinha = "nome" | "valor" | "vence";
const FECHAR = "M18 6L6 18 M6 6l12 12";
/** No mockup: 1.5, 1 e .8. */
const PESO: Record<CampoDaLinha, number> = { nome: 1.5, valor: 1, vence: 0.8 };
/** Largura do valor e do dia no celular, em px. null = as proporções do mockup. */
export type Medidas = { valor: number; vence: number } | null;
/**
 * No celular as proporções cortavam "12.345,67" e "15/11/26": valor e dia ficam
 * com o que o texto pede na DM Sans de 16 (medida no navegador: "20/02" tem 47 px
 * e "30/08/26", 74, mais 14 de borda e respiro) e o resto é do nome. Só cresce,
 * para a coluna não pular enquanto ela digita.
 */
export function medirColunas(antes: Medidas, linhas: Array<Pick<LinhaNaTela, "valor" | "vence">>): Medidas {
  const m = { valor: antes?.valor || 76, vence: antes?.vence || 64 };
  for (const l of linhas) {
    m.valor = Math.max(m.valor, 15 + Math.ceil(l.valor.length * 9.5));
    // Vazio mostra "dia/mês", que é quase tão largo quanto o dia com o ano.
    if (l.vence.length !== 5) m.vence = 92;
  }
  return m;
}
export const coluna = (c: CampoDaLinha, m: Medidas = null): any =>
  (m && c !== "nome" ? { width: m[c], flexShrink: 0 } : { flexGrow: PESO[c], flexShrink: 1, flexBasis: 0, minWidth: 0 });
/** O nome não cabe no campo do celular: vai inteiro embaixo da linha. */
export const nomeNaoCabe = (nome: string, m: Medidas, tela: number) =>
  // 130 = margens da tela e do cartão, espaços, o tirar e a borda do campo.
  !!m && nome.trim().length * 9.6 > tela - 130 - m.valor - m.vence;
/** O toque de tirar tem 44; no celular, parte dele entra na margem do cartão. */
export const SOBRA_DO_TIRAR = 8;

export function LinhaDoCaderno({ l, numero, hoje, larga, celular, medidas, cobrar, registrar, onMudar, onEscolher, onTirar, onProximo }: {
  l: LinhaNaTela; numero: number; hoje: string;
  /** Cabe a coluna do selo ao lado dos campos. */
  larga: boolean; celular: boolean; medidas: Medidas;
  /** Ela já tentou salvar: a linha diz o que falta. */
  cobrar: boolean;
  registrar: (campo: CampoDaLinha, r: TextInput | null) => void;
  onMudar: (m: Partial<Pick<LinhaNaTela, CampoDaLinha>>) => void;
  onEscolher: (p: Parecido | "outra" | "trocar") => void;
  onTirar: () => void;
  onProximo: (campo: CampoDaLinha) => void;
}) {
  const nomeInteiro = nomeNaoCabe(l.nome, medidas, useWindowDimensions().width);
  const falta = faltaNaLinha(l, hoje);
  const erro = cobrar && falta && falta.campo !== "pessoa" ? falta : null;
  const dia = lerVencimento(l.vence, hoje);
  // O dia só vai por extenso quando não é o óbvio: outro ano, ou já passou.
  const outroAno = !!dia && venceParaTexto(dia, hoje).length > 5;
  const campo = (c: CampoDaLinha, rotulo: string, extra: any) => (
    <View style={coluna(c, medidas)}>
      <TextInput ref={(r) => registrar(c, r)} value={l[c]} testID={"caderno-" + c + "-" + numero} accessibilityLabel={rotulo + ", linha " + numero} autoComplete="off" autoCorrect={false}
        placeholderTextColor={C.ink3} blurOnSubmit={false} onSubmitEditing={() => onProximo(c)} {...extra} {...(WEB ? ({ "aria-invalid": erro?.campo === c } as any) : null)}
        style={[estiloDoCampo, { width: "100%", paddingHorizontal: celular ? 6 : 10, fontSize: letraDoCampo(celular, 14), borderColor: erro?.campo === c ? C.erro : C.line2 }, WEB ? ({ textOverflow: "ellipsis" } as any) : null]} />
    </View>
  );
  const selo = l.confira ? <Selo tom="acao" testID={"caderno-confira-" + numero}>confira</Selo> : null;
  const daLinha = l.mesma_da_linha ? l.parecidos.filter(deOutraLinha).find((p) => p.linha_id === l.mesma_da_linha) : null;
  const decidido = l.cliente ? "É " + l.cliente.nome + ", " + fimDoTelefone(l.cliente.telefone)
    : daLinha ? "A mesma pessoa da linha " + daLinha.linha : l.outra_pessoa && l.parecidos.length ? "Entra como cadastro novo" : null;

  const mesma = (p: Parecido) => <MesmaPessoa nome={p.nome} detalhe={detalheDe(p)} testID={"caderno-mesma-pessoa-" + idDe(p)} onPress={() => onEscolher(p)} />;

  return (
    <View testID={"caderno-linha-" + numero} style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: celular ? 6 : 8 }}>
        {campo("nome", "Quem", { maxLength: 200, placeholder: "Nome", onChangeText: (nome: string) => onMudar({ nome }) })}
        {campo("valor", "Quanto, em reais", { inputMode: "decimal", placeholder: "0,00", onChangeText: (t: string) => onMudar({ valor: mascararValor(t) }) })}
        {campo("vence", "Vence", { inputMode: "numeric", placeholder: "dia/mês", onChangeText: (t: string) => onMudar({ vence: mascararDia(t) }) })}
        {larga ? <View style={{ width: 62, alignItems: "flex-start" }}>{selo}</View> : null}
        <Pressable onPress={onTirar} accessibilityRole="button" accessibilityLabel={"Tirar a linha " + numero + (l.nome ? ", " + l.nome : "")} testID={"caderno-tirar-" + numero}
          style={({ hovered }: any) => ({ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", flexShrink: 0, marginRight: medidas ? -SOBRA_DO_TIRAR : 0, backgroundColor: hovered ? C.sel : "transparent" })}>
          <Traco d={FECHAR} tam={17} cor={C.ink3} />
        </Pressable>
      </View>
      {nomeInteiro ? <Text testID={"caderno-nome-inteiro-" + numero} style={tx(12.5, C.ink2, "600", { lineHeight: 17 })}>{l.nome.trim()}</Text> : null}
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
            <View key={idDe(p)} style={{ gap: 8 }}>
              <Pressable onPress={() => onEscolher(p)} accessibilityRole="button" testID={"caderno-pessoa-" + idDe(p)}
                style={{ minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text style={tx(14, C.ink, "700", { flex: 1, minWidth: 0 })}>{p.nome}</Text>
                <Text style={tx(12.5, C.ink3)}>{detalheDe(p)}</Text>
              </Pressable>
              {l.parecidos.length > 1 ? mesma(p) : null}
            </View>
          ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {l.parecidos.length === 1 ? mesma(l.parecidos[0]) : null}
            <Pilula onPress={() => onEscolher("outra")} testID={"caderno-outra-" + numero}>É outra pessoa</Pilula>
          </View>
        </View>
      ) : decidido ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12 }}>
          <Text testID={"caderno-decidido-" + numero} style={tx(12.5, C.ink3, "400", { flexShrink: 1 })}>{decidido}</Text>
          <Pressable onPress={() => onEscolher("trocar")} accessibilityRole="button" accessibilityLabel={"Trocar a pessoa da linha " + numero} testID={"caderno-trocar-" + numero} style={{ minHeight: 44, minWidth: 44, justifyContent: "center" }}>
            <Text style={tx(13, C.acc, "600")}>Trocar</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const idDe = (p: Parecido) => p.customer_id || p.linha_id;
const detalheDe = (p: Parecido) => (deOutraLinha(p) ? "linha " + p.linha + " deste caderno" : fimDoTelefone(p.telefone));

function pergunta(l: LinhaNaTela): string {
  const [p] = l.parecidos;
  if (p?.linha_id) return p.nome + " aparece mais de uma vez no caderno. É a mesma pessoa?";
  return l.parecidos.length > 1 ? "Já existe no cadastro. Qual cadastro é o de " + l.nome.trim() + "?" : "Já existe " + (p?.nome || l.nome) + " no cadastro. É a mesma pessoa?";
}
