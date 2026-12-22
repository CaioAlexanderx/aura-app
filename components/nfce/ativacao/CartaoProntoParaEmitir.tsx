// ============================================================
// AURA. — Cartão "Pronto para emitir?" do cupom fiscal (F1-8)
// Mockup nfce-pronto-para-emitir.html, telas A e C. Loja que já emite vê o
// "Tudo certo"; a lista só reaparece se algo travar a nota.
// ============================================================
import { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { LinhaDeAjudaNfce, Botao, Pilula, Segmentos } from "./pecas";
import {
  destinoDoBotao, fmtDia, fmtDiaHora, fmtNumero, linhaDoItem, nomeDoEstado, soVer, subtituloDoCartao, viaEquipe,
  type PassoDoAssistente, type Prontidao,
} from "@/utils/nfceAtivacao";

export type Destino = PassoDoAssistente | "certificado" | "cnpj";

function Item({ p, chave, estreito, onIr }: { p: Prontidao; chave: Prontidao["itens"][number]["chave"]; estreito: boolean; onIr: (d: Destino) => void }) {
  const l = linhaDoItem(p, chave);
  const botao = l.botao && !soVer(p) ? (
    <Botao rotulo={l.botao.rotulo} tipo={l.botao.tipo} icone={l.estado === "travado" ? "lock" : undefined} disabled={l.estado === "travado"} onPress={() => onIr(l.botao!.vai)} testID={"nfce-item-" + chave + "-botao"} />
  ) : null;
  return (
    <View style={c.item} testID={"nfce-item-" + chave}>
      {l.estado === "ok" ? <View style={[c.bola, c.bolaOk]} accessibilityLabel="Pronto"><Icon name="check" size={14} color="#06281b" /></View>
        : l.estado === "travado" ? <View style={[c.bola, c.bolaLk]} accessibilityLabel="Espera os itens acima"><Icon name="lock" size={12} color={Colors.ink3} /></View>
        : <View style={[c.bola, c.bolaPe]} accessibilityLabel="Falta"><View style={c.ponto} /></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={c.itemT}>
          <Text style={[c.itemTT, l.estado === "travado" && { color: Colors.ink2 }]}>{l.titulo}</Text>
          {l.estado === "falta" ? <Pilula tom="ambar" texto="Falta" /> : l.estado === "com_a_equipe" ? <Pilula tom="roxo" texto="Com a equipe Aura" /> : null}
        </View>
        <Text style={c.itemD}>{l.detalhe}</Text>
        {estreito && botao ? <View style={{ alignSelf: "flex-start", marginTop: 6 }}>{botao}</View> : null}
      </View>
      {!estreito ? botao : null}
    </View>
  );
}

export function CartaoProntoParaEmitir({ p, estreito, onIr }: { p: Prontidao; estreito: boolean; onIr: (d: Destino) => void }) {
  const [detalhes, setDetalhes] = useState(false);
  const lista = <View style={c.lista}>{p.itens.map((i) => <Item key={i.chave} p={p} chave={i.chave} estreito={estreito} onIr={onIr} />)}</View>;

  if (p.situacao === "ativa") {
    const tudo = p.prontos === p.total;
    const estado = p.empresa.uf ? "a Sefaz de " + nomeDoEstado(p) : "a Sefaz do seu estado";
    return (
      <View style={[c.card, tudo && c.cardOk]} testID="nfce-cartao-ativo">
        <View style={c.topo}>
          <View style={c.cabeca}>
            <View style={[c.ico, tudo ? c.icoOk : c.icoAv]}><Icon name={tudo ? "check_circle" : "alert"} size={20} color={tudo ? Colors.green : Colors.amber} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={c.t} accessibilityRole="header">{tudo ? "Tudo certo — suas notas já saem" : "Suas notas estão ligadas, e um item pede atenção"}</Text>
              <Text style={c.s}>
                {p.ativada_em ? <>Emissão ligada em <Text style={c.b}>{fmtDiaHora(p.ativada_em)}</Text>. </> : null}
                {"Cada venda no Caixa pode sair com nota fiscal de verdade, direto para " + estado + "."}
              </Text>
            </View>
          </View>
          {tudo ? (
            <Botao tipo="leve" rotulo={detalhes ? "Esconder detalhes" : "Ver detalhes"} depois={detalhes ? "chevron_up" : "chevron_down"} onPress={() => setDetalhes(!detalhes)} testID="nfce-ver-detalhes" />
          ) : null}
        </View>
        <View style={c.fatos}>
          <Pilula tom={tudo ? "verde" : "ambar"} icone={tudo ? "check" : undefined} texto={p.prontos + " de " + p.total + " prontos"} />
          {p.numeracao ? <Pilula tom="neutro" texto={"Série " + p.numeracao.serie + " · próxima nº " + fmtNumero(p.numeracao.proximo_numero)} /> : null}
          {p.ambiente === "producao" ? <Pilula tom="neutro" texto="Notas valendo de verdade (produção)" /> : null}
          {p.certificado && !p.certificado.vencido ? <Pilula tom="neutro" texto={"Certificado até " + fmtDia(p.certificado.valido_ate)} /> : null}
        </View>
        {detalhes || !tudo ? lista : null}
        {p.csc && !soVer(p) ? (
          <View style={c.rodape}>
            <Text style={c.mudo}>Algo mudou na empresa (endereço, CSC, certificado)? Ajuste e teste de novo, sem perder a numeração.</Text>
            <Botao tipo="sec" icone="refresh" rotulo="Testar a conexão de novo" cheio={estreito} onPress={() => onIr(4)} testID="nfce-testar-de-novo" />
          </View>
        ) : null}
        <LinhaDeAjudaNfce prontidao={p} onde="Tudo certo" />
      </View>
    );
  }

  const comAEquipe = viaEquipe(p) && !!p.pedido && p.total - p.prontos <= 1;
  return (
    <View style={[c.card, c.cardVi]} testID="nfce-cartao-pronto">
      <View style={[c.topo, estreito && { flexDirection: "column", alignItems: "stretch" }]}>
        <View style={[c.cabeca, estreito && c.cabecaEmPe]}>
          <View style={c.ico}><Icon name="receipt" size={20} color={Colors.violet3} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={c.t} accessibilityRole="header">Pronto para emitir?</Text>
            <Text style={c.s}>{subtituloDoCartao(p)}</Text>
          </View>
        </View>
        {comAEquipe ? <Pilula tom="roxo" icone="check" texto="Pedido com a equipe Aura" testID="nfce-pedido-feito" />
          : soVer(p) ? null : <Botao rotulo={p.prontos <= 2 ? "Começar" : "Continuar de onde parei"} depois="arrow_right" onPress={() => onIr(destinoDoBotao(p))} testID="nfce-comecar" />}
      </View>
      <View style={c.prog}>
        <Segmentos prontos={p.prontos} total={p.total} />
        <Text style={c.progT}>{p.prontos + " de " + p.total + " prontos"}</Text>
      </View>
      {soVer(p) ? (
        <View style={c.trava} testID="nfce-so-dono">
          <Icon name="lock" size={16} color={Colors.ink2} />
          <Text style={[c.itemD, { flexShrink: 1 }]}>Só o dono da empresa pode ligar a nota fiscal. Peça para ele abrir esta tela.</Text>
        </View>
      ) : null}
      {lista}
      <LinhaDeAjudaNfce prontidao={p} onde="Pronto para emitir?" />
    </View>
  );
}

/** Tela D: conta criada com CPF. */
export function CupomPrecisaDeCnpj({ onInformar, onDepois }: { onInformar: () => void; onDepois: () => void }) {
  return (
    <View style={c.card} testID="nfce-sem-cnpj">
      <View style={[c.cabeca, c.cabecaEmPe]}>
        <View style={c.ico}><Icon name="user" size={20} color={Colors.violet3} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={c.t} accessibilityRole="header">A nota fiscal precisa de um CNPJ</Text>
          <Text style={[c.s, { marginTop: 8 }]}>A sua conta foi criada com CPF, e tudo bem: o Caixa, o estoque e o resto da Aura funcionam normalmente. Só a nota fiscal é diferente: ela é um documento de empresa, e a Sefaz só aceita quando quem vende tem CNPJ e inscrição estadual.</Text>
          <Text style={[c.s, { marginTop: 8 }]}>Quando tiver um CNPJ, é só adicionar em <Text style={c.b}>Configurações › Loja</Text> e voltar aqui. As suas vendas e os seus dados continuam todos com você.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
            <Botao rotulo="Ir para Configurações" depois="arrow_right" onPress={onInformar} testID="nfce-informar-cnpj" />
            <Botao tipo="sec" rotulo="Agora não" onPress={onDepois} testID="nfce-agora-nao" />
          </View>
          <View style={c.porque}>
            <Text style={c.itemD}>Ainda não tem CNPJ? Abrir um como MEI é gratuito no portal gov.br. Na dúvida sobre o melhor caminho para o seu negócio, um contador ajuda a escolher.</Text>
          </View>
        </View>
      </View>
      <LinhaDeAjudaNfce prontidao={null} onde="A nota fiscal precisa de um CNPJ" />
    </View>
  );
}

/** Enquanto a loja não liga: a emissão avulsa espera, e o Caixa vende igual. */
export function AvulsaTravada() {
  return (
    <View style={[c.card, { marginTop: 18 }]} testID="nfce-avulsa-travada">
      <Text style={c.t}>Emitir nota fiscal avulsa</Text>
      <Text style={c.s}>Para uma nota fiscal fora do Caixa.</Text>
      <View style={c.trava}>
        <Icon name="lock" size={16} color={Colors.ink2} />
        <Text style={[c.itemD, { flexShrink: 1 }]}>A emissão avulsa de nota fiscal libera quando o cartão acima estiver completo. Até lá, o Caixa vende normalmente, com recibo.</Text>
      </View>
    </View>
  );
}

export const c = StyleSheet.create({
  card: { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, padding: 18 },
  cardVi: { borderColor: Colors.violet + "66" },
  cardOk: { borderColor: Colors.green + "73" },
  topo: { flexDirection: "row", flexWrap: "wrap", gap: 14, justifyContent: "space-between", alignItems: "flex-start" },
  // Em coluna, a base de 280 vira ALTURA: abre um vão (ou corta o texto).
  cabecaEmPe: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  cabeca: { flexDirection: "row", gap: 14, alignItems: "flex-start", flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 },
  ico: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: Colors.violetD },
  icoOk: { backgroundColor: Colors.greenD },
  icoAv: { backgroundColor: Colors.amberD },
  t: { fontSize: 16, fontWeight: "700", color: Colors.ink, letterSpacing: -0.1 },
  s: { fontSize: 13, color: Colors.ink2, marginTop: 4, lineHeight: 19.5 },
  b: { fontWeight: "700", color: Colors.ink },
  prog: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18, marginBottom: 6 },
  progT: { fontSize: 13, fontWeight: "700", color: Colors.ink },
  lista: { marginTop: 10 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: Colors.border, minHeight: 56 },
  itemT: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  itemTT: { fontSize: 13.5, fontWeight: "700", color: Colors.ink },
  itemD: { fontSize: 12.5, color: Colors.ink2, marginTop: 2, lineHeight: 18 },
  bola: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", alignSelf: "flex-start", marginTop: 2 },
  bolaOk: { backgroundColor: "rgba(52,211,153,0.85)" },
  bolaPe: { borderWidth: 2, borderColor: Colors.amber },
  bolaLk: { backgroundColor: Colors.bg4 },
  ponto: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.amber },
  fatos: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  rodape: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: Colors.border },
  mudo: { fontSize: 12, color: Colors.ink3, lineHeight: 17, flexGrow: 1, flexShrink: 1, flexBasis: 220 },
  porque: { marginTop: 16, backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 12 },
  trava: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, borderRadius: 12, padding: 14, backgroundColor: Colors.bg4 },
});
