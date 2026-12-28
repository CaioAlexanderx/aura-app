// ============================================================
// AURA. — Cadastro de item (aberto) · seção "Preço" / "Preço e duração"
//
// Preço, custo e a margem ao vivo. Serviço ganha os chips de duração
// aqui mesmo (e não tem estoque nenhum depois desta seção).
//
// 22/09/2026 — PERFIL MATCON (docs/mockups/matcon-cadastro-produto.html,
// pontos ③ e ④). O card vira "Como você vende": a unidade sai do Estoque e
// vem ANTES do preço ("Vendo por") — o preço é por m², e escolher a
// unidade depois do preço é o que fazia o lojista digitar o preço da caixa
// no campo do metro. No alto, "Como chega do fornecedor" (28/12/2026: a
// mesma frase da nota, conversao/CompraEVenda), sempre à vista e
// em QUALQUER unidade (un e pç também: caixa com 100 parafusos — decisão
// do Caio). Sem o perfil, a seção é a de hoje.
//
// 22/09/2026 — PREÇO NO CARTÃO (docs/mockups/preco-no-cartao.html, tela 2).
// Só com `cartao` (a opção da loja ligada): "Preço" vira dois — "Preço no
// dinheiro e PIX" e "Preço no cartão". O do cartão chega preenchido pelo %
// da loja (tracejado violeta, grava null); digitou nele, vira "ajustado à
// mão" (âmbar) com "Voltar aos X%" sempre à vista. A margem mostra as
// duas, a do cartão já sem a taxa da maquininha. Sem `cartao`, nada muda.
// ============================================================
import { useEffect, useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { maskCurrency } from "@/utils/masks";
import { MATCON_UNITS, ehMilheiro, qtdComUnidade, nomeDaUnidade, parseQtyInput } from "@/utils/matconUnits";
import { UNITS } from "../types";
import { Campo, Chip, Entrada, Secao, s } from "./ui";
import { PERFIL_PADRAO, type PerfilDoCadastro } from "./perfis";
import { CompraEVenda } from "../conversao/CompraEVenda";
import {
  ehEmbalagem, ehFeminina, embalagemDoNome, embalagemProvavel, medidaProvavel, palavraDaSigla, qtdPorExtenso, siglaDaCompra, sugerir, unidadeFechada, type Conversao,
} from "../conversao/conversao";
import { quantidadeNoCampo } from "../chegou/modelos/vistaModelos";
import { C as Cores } from "../chegou/modelos/visualModelos";
import {
  calcMargem, calcMargemNoCartao, valorDaMascara, mascaraDeValor, fmtBRL, duracaoParaMinutos, minutosParaRotulo,
  statusPreco, DURATION_PRESET_MIN, DURATION_OTHER, type ItemType,
} from "./types";
import { fmtPct, percentualReal, precoNoCartaoAutomatico } from "@/utils/precoNoCartao";

type Props = {
  type: ItemType;
  narrow: boolean;
  preco: string; onPreco: (v: string) => void;
  custo: string; onCusto: (v: string) => void;
  duracao: string; onDuracao: (v: string) => void;
  onSubmit: () => void;
  // 22/09/2026 (perfil de cadastro) — tudo opcional; só o perfil com
  // `vendoPorNoPreco` lê o que vem abaixo.
  perfil?: PerfilDoCadastro;
  unidade?: string; onUnidade?: (v: string) => void;
  // Unidades da config do Matcon (matcon_units), na ordem dela.
  unidadesDaLoja?: readonly string[];
  purchaseUnit?: string | null;
  purchaseFactor?: string;
  // 28/12/2026 ("compro por rolo, vendo por metro"): a frase da compra é a
  // mesma da nota (conversao/CompraEVenda). `chegaram` só no produto novo:
  // preenche o estoque e o custo já na medida de venda.
  onCompra?: (m: MudancaDaCompra) => void;
  /** A unidade de venda mudou num produto que já existe: estoque e preço a conferir. */
  avisoDeUnidade?: string | null;
  chegaram?: { quantidade: number | null; valor: number | null } | null;
  nome?: string;
  /** Muda quando é outro cadastro (zera o que está sendo digitado na frase). */
  chave?: string | number;
  // 22/09/2026 (preço no cartão). null/undefined = opção da loja
  // desligada, e a seção é a de hoje, byte a byte.
  cartao?: PrecoNoCartaoDoForm | null;
  // 03/11/2026 — custo oculto (utils/estoqueConsulta.ts, podeVerCusto):
  // funcionário sem retaguarda não vê nem digita custo, e a margem some.
  semCusto?: boolean;
};

export type MudancaDaCompra = {
  purchaseUnit?: string | null;
  purchaseFactor?: string;
  unidade?: string;
  quantidade?: number | null;
  valor?: number | null;
};

export type PrecoNoCartaoDoForm = {
  /** % da loja (card_price_pct). */
  pct: number;
  /** Valor digitado (máscara) — só vale quando `manual`. */
  valor: string;
  manual: boolean;
  /** Digitar no campo do cartão = ajustar à mão. */
  onValor: (v: string) => void;
  /** "Voltar aos X%" — volta ao automático (grava null). */
  onVoltar: () => void;
  /** Taxa da maquininha no crédito, quando ligada (margem do cartão). */
  taxaPct?: number | null;
};

/** Valor do campo do cartão: o digitado (à mão) ou o que o % dá. */
export function valorDoCartaoNoForm(preco: string, c: PrecoNoCartaoDoForm): number {
  return c.manual ? valorDaMascara(c.valor) : precoNoCartaoAutomatico(valorDaMascara(preco), c.pct);
}

/**
 * A linha "Vendo por": `un` + as unidades que a loja marcou na config; o
 * resto (as de hoje e as de material que a loja não marcou) em "+ outras".
 * Uma unidade gravada que não está em lista nenhuma (produto antigo) entra
 * na linha principal, pra nunca sumir da tela.
 */
export function unidadesDoVendoPor(
  unidadesDaLoja: readonly string[] | null | undefined,
  atual?: string | null
): { principais: string[]; outras: string[] } {
  const principais: string[] = ["un"];
  (unidadesDaLoja || []).forEach((u) => { if (principais.indexOf(u) < 0) principais.push(u); });
  const outras: string[] = [];
  [...UNITS, ...MATCON_UNITS].forEach((u) => {
    if (principais.indexOf(u) < 0 && outras.indexOf(u) < 0) outras.push(u);
  });
  if (atual && principais.indexOf(atual) < 0 && outras.indexOf(atual) < 0) principais.push(atual);
  return { principais, outras };
}

/** "A caixa sai a R$ 72,38 de custo e R$ 127,37 na venda." ("" sem valores).
 *  Com o preço no cartão: "... e R$ 88,16 na venda (R$ 97,86 no cartão)." */
export function precoDaEmbalagem(purchaseUnit: string | null | undefined, custo: number, venda: number, vendaNoCartao?: number): string {
  const nome = palavraDaSigla(purchaseUnit || "cx");
  const partes: string[] = [];
  if (custo > 0) partes.push(fmtBRL(custo) + " de custo");
  if (venda > 0) partes.push(fmtBRL(venda) + " na venda" + (vendaNoCartao != null && vendaNoCartao > 0 ? " (" + fmtBRL(vendaNoCartao) + " no cartão)" : ""));
  if (!partes.length) return "";
  return (ehFeminina(nome) ? "A " : "O ") + nome + " sai a " + partes.join(" e ") + ".";
}

function CaixaDeMargem({ preco, custo, isProduto, porUnidade, cartao }: { preco: number; custo: number; isProduto: boolean; porUnidade?: string; cartao?: { preco: number; taxaPct?: number | null } | null }) {
  const m = calcMargem(preco, custo);
  // Preço no cartão: as duas margens na mesma linha; a do cartão já sem a
  // taxa da maquininha quando ela está ligada.
  const mc = cartao && m.estado === "ok" ? calcMargemNoCartao(cartao.preco, custo, cartao.taxaPct || 0) : null;
  if (cartao && m.estado === "ok" && mc) {
    const temTaxa = (cartao.taxaPct || 0) > 0;
    return (
      <View style={st.margem} testID="preco-margem-dupla">
        <Icon name="check" size={14} color={Colors.green} />
        <Text style={st.margemTxt}>
          Margem <Text style={st.margemForte}>{m.pct + "%"}</Text> no dinheiro ·{" "}
          <Text style={st.margemForte}>{mc.pct + "%"}</Text> no cartão
          {temTaxa ? ", já tirada a taxa da maquininha (" + fmtPct(cartao.taxaPct as number) + "%)" : ""} · lucro{" "}
          <Text style={st.margemForte}>{fmtBRL(m.lucro)}</Text> /{" "}
          <Text style={st.margemForte}>{fmtBRL(mc.lucro)}</Text> por {isProduto ? (porUnidade ? nomeDaUnidade(porUnidade) : "un.") : "atendimento"}
        </Text>
      </View>
    );
  }
  if (m.estado === "off") {
    return (
      <View style={[st.margem, st.margemOff]}>
        <Icon name="info" size={14} color={Colors.ink3} />
        <Text style={st.margemTxtOff}>
          {m.motivo === "sem-preco"
            ? "Preencha o preço para ver a margem."
            : "Com o custo, mostramos a margem."}
        </Text>
      </View>
    );
  }
  if (m.estado === "neg") {
    return (
      <View style={[st.margem, st.margemNeg]}>
        <Icon name="alert" size={14} color={Colors.red} />
        <Text style={st.margemTxt}>
          Custo acima do preço: <Text style={{ color: Colors.red, fontWeight: "700" }}>
            {"prejuízo de " + fmtBRL(-m.lucro)}
          </Text>
        </Text>
      </View>
    );
  }
  return (
    <View style={st.margem}>
      <Icon name="check" size={14} color={Colors.green} />
      <Text style={st.margemTxt}>
        Margem <Text style={st.margemForte}>{m.pct + "%"}</Text> · lucro{" "}
        <Text style={st.margemForte}>{fmtBRL(m.lucro)}</Text> por {isProduto ? (porUnidade ? nomeDaUnidade(porUnidade) : "un.") : "atendimento"}
      </Text>
    </View>
  );
}

export function SecaoPreco(props: Props) {
  const perfil = props.perfil || PERFIL_PADRAO;
  if (props.type === "product" && perfil.vendoPorNoPreco) return <ComoVoceVende {...props} />;
  return <PrecoDeHoje {...props} />;
}

// Campo "Preço no cartão" (tela 2 do mockup). Automático: tracejado
// violeta, valor calculado pelo %. Ajustado à mão: âmbar, selo com o % real
// e "Voltar aos X%" sempre visível (sem hover).
function CampoDoCartao({ preco, c, sufixo, onSubmit }: { preco: string; c: PrecoNoCartaoDoForm; sufixo?: string; onSubmit: () => void }) {
  const dinheiro = valorDaMascara(preco);
  const valor = valorDoCartaoNoForm(preco, c);
  const real = percentualReal(dinheiro, valor);
  const selo = c.manual
    ? "ajustado à mão" + (real != null ? " · " + (real >= 0 ? "+" : "") + fmtPct(real) + "%" : "")
    : "automático · +" + fmtPct(c.pct) + "%";
  return (
    <View style={[s.campo, { flex: 1 }]}>
      <View style={s.rotuloRow}>
        <Text style={s.rotulo}>Preço no cartão</Text>
        <Text testID="preco-cartao-selo" style={[st.selo, c.manual ? st.seloMao : st.seloAuto]} numberOfLines={1}>{selo}</Text>
      </View>
      <View style={st.prefixo}>
        <Text style={st.prefixoTxt}>R$</Text>
        <Entrada
          testID="preco-cartao-input"
          accessibilityLabel="Preço no cartão"
          value={c.manual ? c.valor : mascaraDeValor(valor)}
          onChangeText={(v: string) => c.onValor(maskCurrency(v))}
          onSubmitEditing={onSubmit}
          placeholder="0,00"
          keyboardType="number-pad"
          style={[{ paddingLeft: 34 }, sufixo ? { paddingRight: 92 } : null, c.manual ? st.inputMao : st.inputAuto]}
        />
        {sufixo ? <Text style={st.sufixoTxt} numberOfLines={1}>{"por " + nomeDaUnidade(sufixo)}</Text> : null}
      </View>
    </View>
  );
}

function DicaDoCartao({ preco, c }: { preco: string; c: PrecoNoCartaoDoForm }) {
  const dinheiro = valorDaMascara(preco);
  const valor = valorDoCartaoNoForm(preco, c);
  return (
    <>
      {/* 23/09/2026 (QA em produção) — altura mínima de duas linhas pra
          "Voltar aos X%" não colapsar a caixa e derrubar o scroll do modal
          quando o texto muda de "ajustado à mão" pra "automático". */}
      <Text style={[s.hint, { marginTop: -6, marginBottom: 10, minHeight: 30 }]} testID="preco-cartao-dica">
        {c.manual ? (
          <>
            {"Não segue mais os " + fmtPct(c.pct) + "% da loja. "}
            <Text testID="preco-cartao-voltar" onPress={c.onVoltar} style={s.link} accessibilityRole="button">
              {"\u21BA Voltar aos " + fmtPct(c.pct) + "% (" + fmtBRL(precoNoCartaoAutomatico(dinheiro, c.pct)) + ")"}
            </Text>
          </>
        ) : (
          "Segue os " + fmtPct(c.pct) + "% da loja. Este produto é diferente? Digite o valor do cartão aqui."
        )}
      </Text>
      {c.manual && valor > 0 && dinheiro > 0 && valor < dinheiro ? (
        <View style={st.avisoBarato} testID="preco-cartao-mais-barato">
          <Icon name="alert" size={13} color={Colors.amber} />
          <Text style={st.avisoBaratoTxt}>No cartão está mais barato que no dinheiro. É isso mesmo? A Aura salva assim se você quiser.</Text>
        </View>
      ) : null}
    </>
  );
}

function PrecoDeHoje({ type, narrow, preco, onPreco, custo, onCusto, duracao, onDuracao, onSubmit, cartao, semCusto }: Props) {
  const isProduto = type === "product";
  const [mostrarOutra, setMostrarOutra] = useState(false);

  // A duração vira NÚMERO (migration 323). O chip acende pelos minutos,
  // não pelo texto: quem digita "1 hora" no campo livre vê o chip "1h"
  // acender, porque é a mesma coisa. Texto que não vira número mantém
  // todos apagados e ganha uma dica — nada é gravado torto.
  const minutos = duracaoParaMinutos(duracao);
  const ehPreset = minutos != null && DURATION_PRESET_MIN.indexOf(minutos) >= 0;
  const outraAtiva = mostrarOutra || (!!duracao.trim() && !ehPreset);
  const naoEntendi = !!duracao.trim() && minutos == null;

  const campoCusto = semCusto ? null : (
    <Campo label="Custo" optional="opcional" style={{ flex: 1 }}>
      <View style={st.prefixo}>
        <Text style={st.prefixoTxt}>R$</Text>
        <Entrada
          value={custo}
          onChangeText={(v: string) => onCusto(maskCurrency(v))}
          onSubmitEditing={onSubmit}
          placeholder="0,00"
          keyboardType="number-pad"
          style={{ paddingLeft: 34 }}
        />
      </View>
    </Campo>
  );

  return (
    <Secao icon="dollar" titulo={isProduto ? "Preço" : "Preço e duração"} selo={statusPreco(valorDaMascara(preco))}>
      <View style={[s.linha2, narrow && { flexDirection: "column", gap: 0 }]}>
        <Campo label={cartao ? "Preço no dinheiro e PIX" : "Preço de venda"} required style={{ flex: 1 }}>
          <View style={st.prefixo}>
            <Text style={st.prefixoTxt}>R$</Text>
            <Entrada
              value={preco}
              onChangeText={(v: string) => onPreco(maskCurrency(v))}
              onSubmitEditing={onSubmit}
              placeholder="0,00"
              keyboardType="number-pad"
              style={{ paddingLeft: 34 }}
            />
          </View>
        </Campo>
        {cartao ? <CampoDoCartao preco={preco} c={cartao} onSubmit={onSubmit} /> : campoCusto}
      </View>

      {/* Preço no cartão ligado: a dica do cartão e o custo numa linha própria. */}
      {cartao ? <DicaDoCartao preco={preco} c={cartao} /> : null}
      {cartao && campoCusto ? (
        <View style={[s.linha2, narrow && { flexDirection: "column", gap: 0 }]}>
          {campoCusto}
          {narrow ? null : <View style={{ flex: 1 }} />}
        </View>
      ) : null}

      {semCusto ? null : (
        <CaixaDeMargem
          preco={valorDaMascara(preco)} custo={valorDaMascara(custo)} isProduto={isProduto}
          cartao={cartao ? { preco: valorDoCartaoNoForm(preco, cartao), taxaPct: cartao.taxaPct } : null}
        />
      )}

      {!isProduto && (
        <Campo label="Duração estimada" optional="opcional" style={{ marginTop: 10, marginBottom: 0 }}>
          <View style={s.chips}>
            {DURATION_PRESET_MIN.map((m) => (
              <Chip
                key={m}
                label={minutosParaRotulo(m)}
                active={minutos === m}
                onPress={() => {
                  setMostrarOutra(false);
                  onDuracao(minutos === m ? "" : minutosParaRotulo(m));
                }}
              />
            ))}
            <Chip
              label={DURATION_OTHER}
              active={outraAtiva}
              onPress={() => { setMostrarOutra(true); if (ehPreset) onDuracao(""); }}
            />
          </View>
          {outraAtiva && (
            <Entrada
              value={mostrarOutra || !ehPreset ? duracao : ""}
              onChangeText={onDuracao}
              onSubmitEditing={onSubmit}
              placeholder="Ex.: 20 min, 3h, 1h30"
              style={{ marginTop: 8 }}
            />
          )}
          <Text style={s.hint}>
            {naoEntendi ? (
              <Text style={{ color: Colors.amber, fontWeight: "700" }}>
                {"Não vira minutos, então fica fora da agenda. Vai para a descrição do serviço como \"Duração: " + duracao.trim() + "\"."}
              </Text>
            ) : (
              "Ajuda na agenda e aparece na página do serviço. Serviços não têm estoque."
            )}
          </Text>
        </Campo>
      )}
    </Secao>
  );
}

// ── perfil Matcon: "Como você vende" ─────────────────────────
function ComoVoceVende(p: Props) {
  const unidade = p.unidade || "un";
  const [mostrarOutras, setMostrarOutras] = useState(false);
  const [respondeu, setRespondeu] = useState(false);
  useEffect(() => { setRespondeu(false); }, [p.chave]);
  const { principais, outras } = unidadesDoVendoPor(p.unidadesDaLoja, unidade);
  // Unidade escolhida em "outras" mantém a fileira aberta.
  const outrasAbertas = mostrarOutras || outras.indexOf(unidade) >= 0;

  // Há embalagem escolhida = compra de um jeito e vende de outro. Sem ela
  // (ou com "vendo a embalagem fechada"), o Salvar grava a conversão vazia.
  const fatorTxt = p.purchaseFactor || "";
  const emEmbalagem = !!p.purchaseUnit || !!fatorTxt.trim();
  const compra = p.purchaseUnit ? palavraDaSigla(p.purchaseUnit) : emEmbalagem ? "caixa" : palavraDaSigla(unidade);
  const fator = fatorTxt.trim() ? parseQtyInput(fatorTxt) : null;
  // O nome já diz ("Mangueira 50 m"): a Aura pergunta, uma vez.
  const sugestao = emEmbalagem && !fator && !respondeu ? sugerir({ descricao: p.nome || "", compra, quantidade: 1 }) : null;
  const conv: Conversao = !emEmbalagem ? { modo: "fechada", fator: null, medida: unidade }
    : sugestao ? { modo: "pergunta", fator: null, medida: unidade }
      : { modo: "convertida", fator, medida: unidade };

  function mudarConversao(c: Conversao) {
    // Abrir a frase com a embalagem escrita no nome ("rolo 50 m"): a Aura já
    // pergunta com ela, em vez de abrir vazio.
    const doNome = !emEmbalagem && c.modo === "convertida" && !ehEmbalagem(compra) ? embalagemDoNome(p.nome || "") : null;
    if (doNome) {
      const s = sugerir({ descricao: p.nome || "", compra: doNome, quantidade: 1 });
      setRespondeu(false);
      p.onCompra?.({ purchaseUnit: siglaDaCompra(doNome), purchaseFactor: "", unidade: unidade !== "un" ? unidade : s ? s.medida : medidaProvavel(doNome) });
      return;
    }
    setRespondeu(true);
    if (c.modo === "fechada") {
      p.onCompra?.({ purchaseUnit: null, purchaseFactor: "", unidade: unidadeFechada(compra) });
      return;
    }
    p.onCompra?.({
      // "Compro de um jeito e vendo de outro": quem vende por metro compra em rolo.
      purchaseUnit: emEmbalagem ? p.purchaseUnit || "cx" : siglaDaCompra(ehEmbalagem(compra) ? compra : embalagemProvavel(unidade)),
      purchaseFactor: c.fator === fator ? fatorTxt : quantidadeNoCampo(c.fator),
      // Abrir a frase não troca a unidade em que a loja já disse que vende.
      unidade: emEmbalagem ? c.medida : unidade,
    });
  }

  function mudarCompra(palavra: string) {
    setRespondeu(false);
    if (!ehEmbalagem(palavra)) { p.onCompra?.({ purchaseUnit: null, purchaseFactor: "", unidade: unidadeFechada(palavra) }); return; }
    p.onCompra?.({
      purchaseUnit: siglaDaCompra(palavra),
      ...(!emEmbalagem && unidade === "un" ? { unidade: medidaProvavel(palavra) } : {}),
    });
  }
  const precoNum = valorDaMascara(p.preco);
  const custoNum = valorDaMascara(p.custo);

  function chipDeUnidade(u: string) {
    // Chip mostra o nome por extenso ("saco"); o valor gravado e o rótulo
    // de acessibilidade continuam a sigla ("sc") — 23/09/2026, QA em produção.
    return <Chip key={u} label={nomeDaUnidade(u)} accessibilityLabel={u} active={unidade === u} onPress={() => p.onUnidade?.(u)} />;
  }

  function campoDeValor(label: string, valor: string, onValor: (v: string) => void, obrigatorio: boolean) {
    return (
      <Campo label={label} required={obrigatorio} optional={obrigatorio ? undefined : "opcional"} style={{ flex: 1 }}>
        <View style={st.prefixo}>
          <Text style={st.prefixoTxt}>R$</Text>
          <Entrada
            accessibilityLabel={label}
            value={valor}
            onChangeText={(v: string) => onValor(maskCurrency(v))}
            onSubmitEditing={p.onSubmit}
            placeholder="0,00"
            keyboardType="number-pad"
            style={{ paddingLeft: 34, paddingRight: 92 }}
          />
          <Text style={st.sufixoTxt} numberOfLines={1}>{"por " + nomeDaUnidade(unidade)}</Text>
        </View>
      </Campo>
    );
  }

  const precoDaCaixa = fator
    ? precoDaEmbalagem(p.purchaseUnit || "cx", custoNum * fator, precoNum * fator, p.cartao ? valorDoCartaoNoForm(p.preco, p.cartao) * fator : undefined)
    : "";

  return (
    <Secao icon="dollar" titulo="Como você vende" selo={statusPreco(precoNum)}>
      <Campo label="Como chega do fornecedor">
        <CompraEVenda
          chave={p.chave || 0} testID="compra" noCadastro descricao={p.nome || ""}
          compra={compra} aoCompra={mudarCompra}
          quantidade={p.chegaram ? p.chegaram.quantidade : null} aoQuantidade={p.chegaram ? (quantidade) => p.onCompra?.({ quantidade }) : undefined}
          valor={p.chegaram ? p.chegaram.valor : null} aoValor={p.chegaram && !p.semCusto ? (valor) => p.onCompra?.({ valor }) : undefined}
          conv={conv} aoConv={mudarConversao} sugestao={sugestao}
        />
        {p.avisoDeUnidade ? (
          <Text accessibilityRole="alert" testID="aviso-mesmos-numeros" style={{ marginTop: 8, fontSize: 12.5, lineHeight: 18, fontWeight: "600", color: Cores.amberT }}>{p.avisoDeUnidade}</Text>
        ) : null}
        {fator ? (
          <Text style={s.hint}>
            {(precoDaCaixa ? precoDaCaixa + " " : "") +
              "Com isso, a próxima nota do fornecedor já entra convertida (" + qtdPorExtenso(10, compra) + " → " +
              qtdComUnidade(Math.round(10 * fator * 1000) / 1000, unidade) + ")."}
          </Text>
        ) : null}
      </Campo>

      <Campo label="Vendo por">
        <View style={s.chips}>
          {principais.map(chipDeUnidade)}
          {outras.length > 0 ? (
            <Chip label="+ outras" dashed onPress={() => setMostrarOutras(!outrasAbertas)} />
          ) : null}
        </View>
        {outrasAbertas && outras.length > 0 ? (
          <View style={{ marginTop: 8 }}>
            <Text style={[s.hint, { marginTop: 0, marginBottom: 5 }]}>outras</Text>
            <View style={s.chips}>{outras.map(chipDeUnidade)}</View>
          </View>
        ) : null}
        {ehMilheiro(unidade) ? (
          <Text style={s.hint} testID="ficha-milheiro-dica">
            1 milheiro = 1.000 peças. No Caixa, o vendedor digita quantas peças o cliente leva.
          </Text>
        ) : null}
        {/* 23/09/2026 (QA final Matcon): apontava para "Matcon › Configurações",
            que não existe no menu. O caminho real é o link do cartão
            Materiais de construção, em Configurações › Funções da loja. */}
        <Text style={s.hint}>
          A linha de cima são as unidades que sua loja usa. Para mudar: Configurações › Funções da loja › Materiais de construção › Unidades, entrega e parceiros. m² e m³ aceitam quantidade quebrada no Caixa (como 12,5); saco e barra, só inteira.
        </Text>
      </Campo>

      {p.cartao ? (
        <>
          <View style={[s.linha2, p.narrow && { flexDirection: "column", gap: 0 }]}>
            {campoDeValor("Preço no dinheiro e PIX", p.preco, p.onPreco, true)}
            <CampoDoCartao preco={p.preco} c={p.cartao} sufixo={unidade} onSubmit={p.onSubmit} />
          </View>
          <DicaDoCartao preco={p.preco} c={p.cartao} />
          {p.semCusto ? null : (
            <View style={[s.linha2, p.narrow && { flexDirection: "column", gap: 0 }]}>
              {campoDeValor("Custo", p.custo, p.onCusto, false)}
              {p.narrow ? null : <View style={{ flex: 1 }} />}
            </View>
          )}
        </>
      ) : (
        <View style={[s.linha2, p.narrow && { flexDirection: "column", gap: 0 }]}>
          {campoDeValor("Preço de venda", p.preco, p.onPreco, true)}
          {p.semCusto ? null : campoDeValor("Custo", p.custo, p.onCusto, false)}
        </View>
      )}

      {p.semCusto ? null : (
        <CaixaDeMargem
          preco={precoNum} custo={custoNum} isProduto porUnidade={unidade}
          cartao={p.cartao ? { preco: valorDoCartaoNoForm(p.preco, p.cartao), taxaPct: p.cartao.taxaPct } : null}
        />
      )}
    </Secao>
  );
}

const st = {
  prefixo: { position: "relative" as any, justifyContent: "center" as const },
  prefixoTxt: {
    position: "absolute" as any, left: 12, zIndex: 2,
    fontSize: 12.5, color: Colors.ink3, fontWeight: "700" as const,
  },
  sufixoTxt: {
    // 23/09/2026: nomes por extenso ("milheiro", "tonelada") são mais
    // largos que a sigla — a caixa cresceu (era maxWidth 60) pra caber.
    position: "absolute" as any, right: 10, zIndex: 2, maxWidth: 88,
    fontSize: 11, color: Colors.ink3,
  },
  margem: {
    flexDirection: "row" as const, alignItems: "center" as const, gap: 10,
    backgroundColor: Colors.greenD, borderWidth: 1, borderColor: "rgba(52,211,153,0.3)",
    borderRadius: 9, paddingHorizontal: 11, paddingVertical: 8, marginTop: -2,
  },
  margemOff: { backgroundColor: Colors.bg3, borderColor: Colors.border },
  margemNeg: { backgroundColor: Colors.redD, borderColor: "rgba(248,113,113,0.35)" },
  margemTxt: { fontSize: 12, color: Colors.ink2, flex: 1, lineHeight: 17 },
  margemTxtOff: { fontSize: 12, color: Colors.ink3, flex: 1, lineHeight: 17 },
  margemForte: { color: Colors.green, fontWeight: "700" as const },
  // Preço no cartão (22/09/2026): selo e borda do campo — violeta
  // tracejado no automático, âmbar no ajustado à mão.
  selo: {
    fontSize: 10, fontWeight: "800" as const, borderRadius: 999, borderWidth: 1,
    paddingHorizontal: 8, paddingVertical: 1, overflow: "hidden" as const, flexShrink: 1,
  },
  seloAuto: { color: Colors.violet3, borderColor: Colors.border2, backgroundColor: Colors.violetD },
  seloMao: { color: Colors.amber, borderColor: "rgba(251,191,36,0.4)", backgroundColor: Colors.amberD },
  inputAuto: { borderStyle: "dashed" as any, borderColor: Colors.violet, color: Colors.violet3 },
  inputMao: { borderColor: Colors.amber },
  avisoBarato: {
    flexDirection: "row" as const, alignItems: "flex-start" as const, gap: 8,
    backgroundColor: Colors.amberD, borderWidth: 1, borderColor: "rgba(251,191,36,0.35)",
    borderRadius: 9, paddingHorizontal: 11, paddingVertical: 8, marginTop: -4, marginBottom: 12,
  },
  avisoBaratoTxt: { fontSize: 12, color: Colors.ink2, flex: 1, lineHeight: 17 },
};

export default SecaoPreco;
