// ============================================================
// AURA. — Nota com cores e tamanhos: o rodapé (28/12/2026)
//
// O que acabou de mudar, com "Desfazer"; o que falta; e "Dar entrada".
// ============================================================
import { View, Text, Pressable } from "react-native";
import { TEXTOS_CHEGOU as T } from "../textosChegou";
import { TM } from "./textosModelos";
import { C, t } from "./visualModelos";
import { Botao, Traco } from "./pecas";
import { temLoteComErro } from "./vistaModelos";
import { produtosSemGradeLida } from "./agrupar";
import { esperaResposta } from "./resumir";
import type { AvisoDaMudanca } from "./useConferenciaPorModelo";
import { ultimoPasso, type AcaoDoModelo, type ConferenciaPorModelo } from "./tipos";
import { errosDeCodigoInterno } from "./codigosInternos";
import { TEXTOS_CODIGO, type ProdutoComCodigo } from "@/utils/codigoInterno";

/** O que trava o "Dar entrada" (null = nada). */
export function travaDosModelos(conf: ConferenciaPorModelo | null, comLote: boolean, daLoja: ProdutoComCodigo[] = []): string | null {
  if (!conf) return null;
  const r = conf.resumo;
  // Sem a grade da loja, um tamanho que já existe entraria como novo.
  if (produtosSemGradeLida(conf).length) return TM.buscandoGrade;
  // A linha que não diz qual chegou espera sem travar o resto.
  const respostas = r.faltamRespostas - conf.modelos.filter((x) => !x.foraDaEntrada && esperaResposta(x)).length;
  if (respostas > 0 || r.faltamPrecos > 0) return TM.faltam(respostas, r.faltamPrecos);
  const m = comLote ? conf.modelos.find(temLoteComErro) : null;
  if (m) return TM.loteErrado(m.nome);
  // 30/12/2026: código interno repetido na nota ou já usado na loja.
  const repetidos = errosDeCodigoInterno(conf, daLoja).length;
  return repetidos ? TEXTOS_CODIGO.trava(repetidos) : null;
}

export function RodapeDosModelos({ conf, estreito, comLote, daLoja, aviso, gravando, aoMudar, aoDarEntrada, aoVoltar }: {
  conf: ConferenciaPorModelo | null;
  /** Os produtos da loja, para o código interno repetido. */
  daLoja?: ProdutoComCodigo[];
  estreito: boolean;
  comLote: boolean;
  aviso: AvisoDaMudanca;
  gravando: boolean;
  aoMudar: (a: AcaoDoModelo) => void;
  aoDarEntrada: () => void;
  aoVoltar: () => void;
}) {
  const trava = travaDosModelos(conf, comLote, daLoja);
  const entram = conf ? conf.resumo.itensQueEntram : 0;
  const pode = !!conf && conf.resumo.podeDarEntrada && !trava && !gravando;
  const desfaz = !!conf && !!ultimoPasso(conf);
  const livre = gravando ? T.gravandoTitulo : !conf ? "" : conf.resumo.itensEsperando ? TM.esperandoCurto(conf.resumo.itensEsperando) : entram ? TM.tudoConferido : TM.nadaParaEntrar;
  return (
    <View style={{ backgroundColor: C.pe, borderTopWidth: 1, borderTopColor: C.line }}>
      {aviso && !gravando ? (
        <View
          {...({ role: "status" } as any)} testID="modelos-aviso"
          style={{ flexDirection: "row", alignItems: "center", gap: estreito ? 8 : 10, paddingVertical: estreito ? 8 : 10, paddingLeft: estreito ? 16 : 24, paddingRight: estreito ? 12 : 24, borderBottomWidth: 1, borderBottomColor: C.cel }}
        >
          {estreito ? null : (
            <View style={{ width: 24, height: 24, borderRadius: 8, backgroundColor: C.greenD, alignItems: "center", justifyContent: "center" }}>
              <Traco nome="check" tam={13} cor={C.greenT} grosso={2.6} />
            </View>
          )}
          <Text style={t(estreito ? 12.5 : 13, C.ink, "500", { flex: 1, minWidth: 0, lineHeight: estreito ? 17 : 18 })}>{aviso.texto}</Text>
          {desfaz ? (
            <Botao
              texto={TM.desfazer} ao={() => aoMudar({ tipo: "desfazer" })} altura={estreito ? 44 : 34} tipo="cheio" testID="modelos-desfazer"
              estilo={{ paddingHorizontal: 12, borderRadius: estreito ? 10 : 9 }} estiloTexto={{ color: C.violet3, fontWeight: "700", fontSize: estreito ? 13 : 12.5 }}
            />
          ) : null}
        </View>
      ) : null}
      <View style={estreito
        ? { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10, paddingHorizontal: 16, paddingBottom: 14 }
        : { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", paddingVertical: 14, paddingHorizontal: 24 }}
      >
        {trava && !gravando ? (
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: estreito ? 0 : 240, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }} testID="chegou-rodape-travado">
            {estreito ? null : <Traco nome="alert_circle" tam={16} cor={C.amberT} grosso={2.4} />}
            <Text style={t(13, C.amberT, "700", { flex: 1, minWidth: 0, lineHeight: 17 })} testID="chegou-rodape-info">{trava}</Text>
          </View>
        ) : (
          <Text style={t(12.5, C.ink2, "500", { flexGrow: 1, flexShrink: 1, flexBasis: estreito ? 0 : 240, minWidth: 0 })} testID="chegou-rodape-info">{livre}</Text>
        )}
        {estreito ? null : <Botao texto={T.voltar} ao={aoVoltar} travado={gravando} altura={44} tipo="suave" estilo={{ borderRadius: 11, paddingHorizontal: 16 }} testID="chegou-voltar" />}
        <Pressable
          // Não usa `disabled`: sair do campo do preço destrava no mesmo clique.
          onPress={() => { if (pode) aoDarEntrada(); }}
          accessibilityRole="button" accessibilityState={{ disabled: !pode }} testID="chegou-dar-entrada"
          style={{
            flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "#059669", opacity: pode ? 1 : 0.45,
            minHeight: estreito ? 48 : 44, paddingHorizontal: 20, borderRadius: estreito ? 12 : 11,
          }}
        >
          {estreito ? null : <Traco nome="check" tam={15} cor="#fff" grosso={2.6} />}
          <Text style={t(estreito ? 14.5 : 14, "#fff", "700")}>{estreito ? T.darEntradaCelular : T.darEntrada(entram)}</Text>
        </Pressable>
      </View>
    </View>
  );
}
