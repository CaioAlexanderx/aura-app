// ============================================================
// AURA. — "Cupom fiscal nas suas empresas" (F1-8, tela E do mockup)
// Cada CNPJ tem o seu certificado, a sua inscrição e o seu CSC: aqui só se
// vê a situação e se entra na empresa. Nada é gravado daqui.
// ============================================================
import { View, Text, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { fmtCnpjDaLoja, resumoDaEmpresa } from "@/utils/nfceAtivacao";
import { useNfceAtivacaoDoGrupo } from "@/hooks/useNfceAtivacao";
import { useViewport } from "@/hooks/useViewport";
import { Botao, LinhaDeAjudaNfce, Pilula, Segmentos } from "./pecas";
import { c } from "./CartaoProntoParaEmitir";

export function lojasDoGrupo(lista: any[] | null | undefined): { id: string; nome: string; cnpj: string }[] {
  return (lista || []).filter((l) => l && l.id).map((l) => ({ id: String(l.id), nome: nomeDaLojaDe(l) || "Empresa", cnpj: String(l.cnpj || "") }));
}

/** Troca a empresa ativa e volta direto para a aba do cupom fiscal. */
function entrarNaEmpresa(id: string, switchCompany: ((id: string) => Promise<any>) | undefined) {
  if (typeof window !== "undefined") {
    try { window.sessionStorage.setItem("aura_post_switch_redirect", "/nfe?tab=nfce"); } catch { /* segue */ }
  }
  if (typeof switchCompany === "function") switchCompany(id).catch(() => {});
}

export function CupomNasEmpresas({ atual, onAbrirAtual }: { atual?: string | null; onAbrirAtual?: () => void }) {
  const { availableCompanies, switchCompany } = useAuthStore() as any;
  const estreito = useViewport().width < 720;
  const lojas = lojasDoGrupo(availableCompanies);
  const { data, isFetching, isError } = useNfceAtivacaoDoGrupo(lojas, lojas.length > 1);
  if (lojas.length < 2 || (isError && !data)) return null;

  const linhas = lojas.map((l) => {
    const p = data?.find((d) => d.id === l.id)?.prontidao || null;
    return { ...l, p, r: p ? resumoDaEmpresa(p) : null };
  });
  const conta = (g: string) => linhas.filter((l) => l.r?.grupo === g).length;
  const emitindo = conta("emitindo");
  const preparo = conta("preparo");
  const equipe = conta("equipe");

  return (
    <View style={c.card} testID="nfce-empresas">
      <Text style={c.t} accessibilityRole="header">Nota fiscal nas suas empresas</Text>
      <Text style={c.s}>Cada empresa prepara a sua nota fiscal separadamente, porque cada CNPJ tem certificado, inscrição estadual e CSC próprios. Ao abrir uma, ela vira a empresa ativa.</Text>
      {data ? (
        <View style={c.fatos}>
          {emitindo ? <Pilula tom="verde" texto={emitindo + " emitindo"} /> : null}
          {preparo ? <Pilula tom="ambar" texto={preparo + " em preparação"} /> : null}
          {equipe ? <Pilula tom="roxo" texto={equipe + " com a equipe Aura"} /> : null}
        </View>
      ) : null}
      <View style={c.lista}>
        {linhas.map((l) => (
          <View key={l.id} style={[e.linha, estreito && { flexDirection: "column", alignItems: "stretch" }]} testID={"nfce-empresa-" + l.id}>
            <View style={!estreito && { flex: 1.4, minWidth: 0 }}>
              <Text style={c.itemTT} numberOfLines={1}>{l.nome}</Text>
              <Text style={e.mudo}>{[fmtCnpjDaLoja(l.cnpj), l.p?.empresa.uf].filter(Boolean).join(" · ")}</Text>
            </View>
            {l.p ? (
              <View style={[{ gap: 4 }, !estreito && { width: 130 }]}>
                <View style={{ flexDirection: "row" }}><Segmentos prontos={l.p.prontos} total={l.p.total} /></View>
                <Text style={e.mudo}>{l.p.prontos + " de " + l.p.total}</Text>
              </View>
            ) : null}
            <View style={!estreito && { flex: 1.2, minWidth: 0 }}>
              {l.r ? <Pilula tom={l.r.tom} texto={l.r.texto} icone={l.r.tom === "verde" ? "check" : undefined} />
                : <Text style={e.mudo}>{isFetching && !data ? "Carregando…" : "Não conseguimos abrir agora"}</Text>}
            </View>
            <View style={!estreito && { width: 124, alignItems: "flex-end" }}>
              <Botao
                tipo={l.r && l.r.grupo === "preparo" ? "pri" : "sec"} rotulo={l.r ? l.r.botao : "Abrir"} cheio={estreito} testID={"nfce-empresa-abrir-" + l.id}
                onPress={() => (l.id === atual && onAbrirAtual ? onAbrirAtual() : entrarNaEmpresa(l.id, switchCompany))}
              />
            </View>
          </View>
        ))}
      </View>
      <LinhaDeAjudaNfce prontidao={null} onde="Nota fiscal nas suas empresas" />
    </View>
  );
}

const e = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: Colors.border },
  mudo: { fontSize: 12, color: Colors.ink3 },
});
