// ============================================================
// Decants: novo decant (Perfumaria, fase 3, 18/12/2026)
//
// Frasco de origem (produto e apresentação), ml, preço e a embalagem
// (frasco vazio: insumo, sai do estoque a cada decant). O preço é sempre
// digitado pela lojista: a Aura não sugere preço. O servidor cria o produto
// do decant com UN, sem código de barras e o NCM/CEST/origem do frasco.
// ============================================================
import React, { useState } from "react";
import { Text, View } from "react-native";
import { lerMl, lerPreco } from "@/utils/decants";
import { mensagemDoErro } from "@/utils/kits";
import { C, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Botao, Entrada, Rotulo } from "@/components/screens/kits/pecas";
import { BuscaDoFrasco, type Escolha } from "./BuscaDoFrasco";

export function FormularioDoDecant({ companyId, gravando, aoGravar, aoVoltar }: {
  companyId: string; gravando: boolean;
  aoGravar: (corpo: { origem_product_id: string; origem_variant_id: string | null; ml: number; preco: number; embalagem_product_id: string | null; embalagem_variant_id: string | null }) => Promise<unknown>;
  aoVoltar: () => void;
}) {
  const [origem, setOrigem] = useState<Escolha | null>(null);
  const [embalagem, setEmbalagem] = useState<Escolha | null>(null);
  const [mlTexto, setMlTexto] = useState("");
  const [precoTexto, setPrecoTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  async function gravar() {
    setErro(null);
    const ml = lerMl(mlTexto);
    const preco = lerPreco(precoTexto);
    if (!origem) { setErro("Escolha o frasco de origem."); return; }
    if (ml == null) { setErro("Informe os ml do decant."); return; }
    if (preco == null) { setErro("Digite o preço do decant."); return; }
    try {
      await aoGravar({
        origem_product_id: origem.product_id, origem_variant_id: origem.variant_id, ml, preco,
        embalagem_product_id: embalagem ? embalagem.product_id : null, embalagem_variant_id: embalagem ? embalagem.variant_id : null,
      });
      aoVoltar();
    } catch (e) {
      setErro(mensagemDoErro(e, "Não deu para salvar o decant agora."));
    }
  }

  return (
    <View testID="decants-novo" style={[superficie("solid", 20), { padding: 18, gap: 14, marginTop: 18 }]}>
      <Text accessibilityRole="header" style={tx(18, C.ink, "700")}>Novo decant</Text>
      <View style={{ gap: 6 }}>
        <Rotulo>Frasco de origem</Rotulo>
        {origem ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text testID="decants-novo-origem" style={tx(15, C.ink, "700", { flex: 1 })}>{origem.nome}</Text>
            <Botao pequeno onPress={() => setOrigem(null)} testID="decants-novo-trocar-origem">Trocar</Botao>
          </View>
        ) : (
          <BuscaDoFrasco companyId={companyId} prefixo="decants-novo-busca" placeholder="Buscar o perfume que vai ser fracionado" aoEscolher={setOrigem} />
        )}
      </View>
      <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
        <View style={{ gap: 6, minWidth: 140, flex: 1 }}>
          <Rotulo>ml do decant</Rotulo>
          <Entrada testID="decants-novo-ml" label="ml do decant" placeholder="10" teclado="decimal-pad" value={mlTexto} onChangeText={setMlTexto} />
        </View>
        <View style={{ gap: 6, minWidth: 140, flex: 1 }}>
          <Rotulo>Preço</Rotulo>
          <Entrada testID="decants-novo-preco" label="Preço do decant" placeholder="R$ 0,00" teclado="decimal-pad" value={precoTexto} onChangeText={setPrecoTexto} />
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Rotulo>Embalagem (opcional)</Rotulo>
        {embalagem ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text testID="decants-novo-embalagem" style={tx(15, C.ink, "600", { flex: 1 })}>{embalagem.nome}</Text>
            <Botao pequeno onPress={() => setEmbalagem(null)} testID="decants-novo-tirar-embalagem">Tirar</Botao>
          </View>
        ) : (
          <BuscaDoFrasco companyId={companyId} prefixo="decants-novo-embalagem-busca" placeholder="Buscar o frasco vazio (sai do estoque a cada decant)" aoEscolher={setEmbalagem} />
        )}
      </View>
      {erro ? <Text testID="decants-novo-erro" style={tx(13, C.erro, "600")}>{erro}</Text> : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Botao primario desligado={gravando} onPress={() => { void gravar(); }} testID="decants-novo-salvar">Salvar decant</Botao>
        <Botao onPress={aoVoltar} testID="decants-novo-cancelar">Cancelar</Botao>
      </View>
    </View>
  );
}
