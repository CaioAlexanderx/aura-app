// ============================================================
// AURA. — Cadastro de item · ACORDES (Perfumaria, fase 4, 18/12/2026)
//
// Mockup perfumaria.html, tela 1 (aprovado), painel "Acordes": Família,
// Saída, Coração, Fundo, Fixação, Projeção, Ocasião e Classificação, com a
// frase "Preenchido uma vez na linha. Vale para todos os tamanhos e
// versões." Só o perfil perfumaria monta este card (ItemFormModal), e só
// para produto, fora da visão "Todas as lojas".
//
// Controlado: o estado mora no ItemFormModal, que grava no Salvar (PUT
// /olfativo/produtos/:pid, depois do produto, como os fornecedores).
// ============================================================
import { Text } from "react-native";
import { Colors } from "@/constants/colors";
import { Secao } from "./ui";
import { EscolhaUnica, EscolhaVarias, NotasDaCamada, RotuloOlfativo } from "@/components/olfativo/CamposOlfativos";
import {
  CLASSIFICACOES, FAMILIAS, FIXACOES, FRASE_DA_FICHA, MAX_NOTAS_POR_CAMADA, OCASIOES, PROJECOES,
  alternarNaLista, alternarNota, fichaVazia, naOrdem,
  type Classificacao, type Familia, type FichaOlfativa, type Fixacao, type Ocasiao, type Projecao,
} from "@/utils/olfativo";

type Props = {
  ficha: FichaOlfativa;
  onFicha: (f: FichaOlfativa) => void;
  carregando?: boolean;
  /** Quem só consulta o estoque vê e não mexe. */
  soLeitura?: boolean;
};

export function SecaoAcordes({ ficha, onFicha, carregando, soLeitura }: Props) {
  const muda = (parte: Partial<FichaOlfativa>) => { if (!soLeitura) onFicha({ ...ficha, ...parte }); };
  const camada = (chave: "notas_saida" | "notas_coracao" | "notas_fundo") => (nota: string) =>
    muda({ [chave]: alternarNota(ficha[chave], nota, MAX_NOTAS_POR_CAMADA) } as Partial<FichaOlfativa>);

  return (
    <Secao
      icon="sparkles"
      titulo="Acordes"
      selo={fichaVazia(ficha) ? { tom: "", texto: "opcional" } : { tom: "ok", texto: "preenchido" }}
    >
      {carregando ? <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 6 }}>Carregando os acordes…</Text> : null}

      <RotuloOlfativo>Família</RotuloOlfativo>
      <EscolhaUnica opcoes={FAMILIAS} valor={ficha.familia} onChange={(v) => muda({ familia: v as Familia | null })} testID="acordes-familia" />

      <RotuloOlfativo>Saída</RotuloOlfativo>
      <NotasDaCamada notas={ficha.notas_saida} onAlternar={camada("notas_saida")} max={MAX_NOTAS_POR_CAMADA} testID="acordes-saida" />

      <RotuloOlfativo>Coração</RotuloOlfativo>
      <NotasDaCamada notas={ficha.notas_coracao} onAlternar={camada("notas_coracao")} max={MAX_NOTAS_POR_CAMADA} testID="acordes-coracao" />

      <RotuloOlfativo>Fundo</RotuloOlfativo>
      <NotasDaCamada notas={ficha.notas_fundo} onAlternar={camada("notas_fundo")} max={MAX_NOTAS_POR_CAMADA} testID="acordes-fundo" />

      <RotuloOlfativo>Fixação</RotuloOlfativo>
      <EscolhaUnica opcoes={FIXACOES} valor={ficha.fixacao} onChange={(v) => muda({ fixacao: v as Fixacao | null })} testID="acordes-fixacao" />

      <RotuloOlfativo>Projeção</RotuloOlfativo>
      <EscolhaUnica opcoes={PROJECOES} valor={ficha.projecao} onChange={(v) => muda({ projecao: v as Projecao | null })} testID="acordes-projecao" />

      <RotuloOlfativo>Ocasião</RotuloOlfativo>
      <EscolhaVarias
        opcoes={OCASIOES}
        valores={ficha.ocasioes}
        onAlternar={(id) => muda({ ocasioes: naOrdem(OCASIOES, alternarNaLista(ficha.ocasioes, id as Ocasiao)) })}
        testID="acordes-ocasiao"
      />

      <RotuloOlfativo>Classificação</RotuloOlfativo>
      <EscolhaUnica opcoes={CLASSIFICACOES} valor={ficha.classificacao} onChange={(v) => muda({ classificacao: v as Classificacao | null })} testID="acordes-classificacao" />

      <Text style={{ color: Colors.ink3, fontSize: 12, marginTop: 12 }}>{FRASE_DA_FICHA}</Text>
    </Secao>
  );
}

export default SecaoAcordes;
