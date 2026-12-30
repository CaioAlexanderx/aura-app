// O marco da loja no Painel, logo abaixo do cabeçalho e antes dos avisos da conta (30/12/2026).
import type { ReactElement } from "react";
import { View } from "react-native";
import { TEXTOS_MARCOS as T, convidaParaLoja, fraseDosDezProdutos, frasePrimeiraVenda, fraseTerceiroDia } from "./regras";
import { reais } from "@/components/calendario-financeiro/regras";
import { CartaoDoMarco, ICONES_DO_MARCO, PilulaDoMarco } from "./CartaoDoMarco";
import { FolhaDoMarco } from "./FolhaDoMarco";
import { BotoesDosDezProdutos } from "./MarcoNoEstoque";
import { useMarcos } from "./useMarcos";

const TODOS = ["primeira_venda", "terceiro_dia", "dez_produtos", "centesima_venda", "um_ano_de_loja"] as const;

type Props = {
  ligado: boolean;
  celular: boolean;
  loja: string;
  hoje: string;
  vendeuHoje: boolean;
  agora: Date;
  /** O olho dos valores: esconde o que está escrito. */
  escreveValor: (texto: string) => string;
  visiveis: Set<string>;
  semMexerNoEstoque: boolean;
  onAbrir: (rota: string) => void;
};

/** A folha da arte fica fora do cartão: ele pode sair da tela com ela aberta. */
export function MarcoNoPainel(p: Props) {
  return <><Cartao {...p} /><FolhaDoMarco /></>;
}

function Cartao({ ligado, celular, loja, hoje, vendeuHoje, agora, escreveValor, visiveis, semMexerNoEstoque, onAbrir }: Props) {
  const marco = useMarcos({ ligado, quais: TODOS, muda: hoje + (vendeuHoje ? "|vendeu" : "") });
  if (!marco) return null;
  const { m, guardar } = marco;
  const botaoGuardar = guardar ? <PilulaDoMarco d={ICONES_DO_MARCO.guardar} onPress={() => { void guardar(loja); }} testID="marco-guardar">{T.guardar}</PilulaDoMarco> : null;
  const comum = { celular, testID: "painel-marco" };
  const comEspaco = (cartao: ReactElement) => <View style={{ marginBottom: celular ? 4 : 20 }}>{cartao}</View>;
  if (m.mostrar === "primeira_venda") {
    return comEspaco(<CartaoDoMarco {...comum} texto={frasePrimeiraVenda(m.dados, loja, agora, escreveValor(reais(m.dados.valor)))}>{botaoGuardar}</CartaoDoMarco>);
  }
  if (m.mostrar === "terceiro_dia") {
    return comEspaco(<CartaoDoMarco {...comum} titulo={T.terceiroDia} texto={fraseTerceiroDia(m.dados)} rodape={m.dados.resumo_semanal ? T.resumo : null}>{botaoGuardar}</CartaoDoMarco>);
  }
  if (m.mostrar === "centesima_venda" || m.mostrar === "um_ano_de_loja") {
    return comEspaco(<CartaoDoMarco {...comum} titulo={m.mostrar === "centesima_venda" ? T.centesimaVenda : T.umAnoDeLoja} texto={T.arteDeAgradecer}>{botaoGuardar}</CartaoDoMarco>);
  }
  if (m.mostrar !== "dez_produtos") return null;
  const convida = convidaParaLoja(m.dados, visiveis.has("canal"));
  const etiquetas = visiveis.has("estoque") && !semMexerNoEstoque;
  return comEspaco(
    <CartaoDoMarco {...comum} titulo={T.dezProdutos} texto={fraseDosDezProdutos(convida, etiquetas)}>
      {BotoesDosDezProdutos({ loja: convida, etiquetas, onAbrir })}
    </CartaoDoMarco>,
  );
}
