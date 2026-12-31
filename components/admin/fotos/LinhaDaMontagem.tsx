// Uma peça sendo montada (30/12/2026). Enter anda de campo em campo e, no
// último, abre a próxima peça: dá para montar dezenas sem tirar a mão do teclado.
import { memo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Colors } from "@/constants/colors";
import { lerPreco, precoParaTexto } from "@/utils/mandaFoto";
import { lerTamanhos, type PecaEmMontagem } from "@/utils/mandaFotoEquipe";
import { useToque } from "./toque";

export type CampoDaPeca = "nome" | "cor" | "tamanhos" | "quantidade" | "naLista" | "preco";
export type AcoesDaLinha = {
  mudar: (chave: string, m: Partial<PecaEmMontagem>) => void;
  entrar: (chave: string) => void;
  enter: (chave: string, campo: CampoDaPeca) => void;
  registrar: (chave: string, campo: CampoDaPeca, r: TextInput | null) => void;
  duplicar: (chave: string) => void;
  tirar: (chave: string) => void;
  usarFotoAberta: (chave: string) => void;
};

const campoBase: any = { minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg4, color: Colors.ink, paddingHorizontal: 10, fontSize: 14 };

export function Marcar({ on, onPress, children, testID, desligado }: { on: boolean; onPress: () => void; children: string; testID: string; desligado?: boolean }) {
  const { toque } = useToque();
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: desligado }} aria-checked={on} testID={testID}
      style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: toque(36), opacity: desligado ? 0.45 : 1 }}>
      <View style={{ width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: on ? Colors.violet : Colors.ink3, backgroundColor: on ? Colors.violet : "transparent", alignItems: "center", justifyContent: "center" }}>
        {on ? <Text style={{ color: "#fff", fontSize: 12, fontWeight: "900", lineHeight: 14 }}>{"✓"}</Text> : null}
      </View>
      <Text style={{ fontSize: 12.5, color: Colors.ink }}>{children}</Text>
    </Pressable>
  );
}

export const LinhaDaMontagem = memo(function LinhaDaMontagem({ peca, numero, rotuloFoto, fotoAberta, temFotos, erro, travada, acoes }: {
  peca: PecaEmMontagem; numero: number; rotuloFoto: string; fotoAberta: boolean; temFotos: boolean; erro: CampoDaPeca | null; travada: boolean; acoes: AcoesDaLinha;
}) {
  const [dentro, setDentro] = useState(false);
  const { tamanhos, erro: erroDoTamanho } = lerTamanhos(peca.tamanhos);
  const campo = (c: CampoDaPeca, rotulo: string, extra: any, largura: any) => (
    <View style={[{ gap: 4 }, largura]}>
      <Text style={{ fontSize: 11, fontWeight: "600", color: Colors.ink3 }}>{rotulo}</Text>
      <TextInput ref={(r) => acoes.registrar(peca.chave, c, r)} value={peca[c]} editable={!travada} placeholderTextColor={Colors.ink3}
        accessibilityLabel={rotulo + " da peça " + numero} testID={"montagem-" + c + "-" + numero}
        onFocus={() => { setDentro(true); acoes.entrar(peca.chave); }} onBlur={() => setDentro(false)}
        blurOnSubmit={false} onSubmitEditing={() => acoes.enter(peca.chave, c)} autoComplete="off" selectTextOnFocus={c !== "nome"}
        onChangeText={(t) => acoes.mudar(peca.chave, { [c]: t })}
        {...extra} style={[campoBase, extra?.style, erro === c && { borderColor: Colors.red }]} />
    </View>
  );
  const soNumero = (c: "quantidade" | "naLista") => ({ inputMode: "numeric", onChangeText: (t: string) => acoes.mudar(peca.chave, { [c]: t.replace(/\D/g, "").slice(0, 5) }) });
  return (
    <View testID={"montagem-peca-" + numero} style={{ borderRadius: 14, borderWidth: 1, borderColor: dentro ? Colors.violet : Colors.border, backgroundColor: Colors.bg3, padding: 12, gap: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 8 }}>
        <Text style={{ width: 26, fontSize: 13, fontWeight: "800", color: Colors.ink3, paddingBottom: 11 }}>{numero}</Text>
        {campo("nome", "Nome", { maxLength: 200, placeholder: "Vestido midi linho" }, { flexGrow: 3, flexShrink: 1, flexBasis: 200 })}
        {campo("cor", "Cor", { maxLength: 60 }, { flexGrow: 1, flexShrink: 1, flexBasis: 110 })}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 8, paddingLeft: 34 }}>
        {campo("tamanhos", "Tamanhos e quantidades", { placeholder: "P:2 M:2 G", autoCapitalize: "characters" }, { flexGrow: 3, flexShrink: 1, flexBasis: 170 })}
        {tamanhos.length ? null : campo("quantidade", "Quantidade", soNumero("quantidade"), { width: 84 })}
        {campo("naLista", "Total na lista", soNumero("naLista"), { width: 88 })}
        {campo("preco", "Preço", {
          inputMode: "numeric", placeholder: "R$",
          onChangeText: (t: string) => { const v = lerPreco(t, peca.preco); acoes.mudar(peca.chave, { preco: precoParaTexto(v), ...(v !== null ? { semPrecoNaFoto: false } : {}) }); },
        }, { width: 112 })}
      </View>
      {tamanhos.length || erroDoTamanho || !peca.corReconhecida ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingLeft: 34 }}>
          {tamanhos.map((t) => (
            <Text key={t.tamanho} style={{ fontSize: 12, fontWeight: "700", color: Colors.ink, backgroundColor: Colors.violetD, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>{t.tamanho + ": " + (t.quantidade === null ? "em branco" : t.quantidade)}</Text>
          ))}
          {erroDoTamanho ? <Text testID={"montagem-erro-tamanho-" + numero} style={{ fontSize: 12.5, fontWeight: "600", color: Colors.red }}>{erroDoTamanho}</Text> : null}
          {!peca.corReconhecida ? <Text style={{ fontSize: 12.5, color: Colors.ink3 }}>Cor fora da nossa lista: vai como está escrita.</Text> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16, rowGap: 0, paddingLeft: 34 }}>
        <Marcar on={peca.semPrecoNaFoto && !peca.preco} desligado={travada || !!peca.preco} onPress={() => acoes.mudar(peca.chave, { semPrecoNaFoto: !peca.semPrecoNaFoto })} testID={"montagem-sem-preco-" + numero}>Preço não estava na foto</Marcar>
        <Marcar on={peca.confira} desligado={travada} onPress={() => acoes.mudar(peca.chave, { confira: !peca.confira })} testID={"montagem-confira-" + numero}>Pedir para conferir</Marcar>
        {temFotos ? <Marcar on={peca.fotoDaPeca && !!peca.fotoId} desligado={travada || !peca.fotoId} onPress={() => acoes.mudar(peca.chave, { fotoDaPeca: !peca.fotoDaPeca })} testID={"montagem-foto-da-peca-" + numero}>{"Esta foto é da peça (" + rotuloFoto + ")"}</Marcar> : null}
        {temFotos && !fotoAberta && !travada ? <Acao onPress={() => acoes.usarFotoAberta(peca.chave)} testID={"montagem-usar-foto-" + numero}>Usar a foto aberta</Acao> : null}
        <View style={{ flex: 1 }} />
        {travada ? null : <Acao onPress={() => acoes.duplicar(peca.chave)} testID={"montagem-duplicar-" + numero}>Duplicar</Acao>}
        {travada ? null : <Acao onPress={() => acoes.tirar(peca.chave)} testID={"montagem-tirar-" + numero}>Tirar</Acao>}
      </View>
    </View>
  );
});

function Acao({ children, onPress, testID }: { children: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={testID} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 4 }}>
      <Text style={{ fontSize: 12.5, fontWeight: "700", color: Colors.violet3 }}>{children}</Text>
    </Pressable>
  );
}
