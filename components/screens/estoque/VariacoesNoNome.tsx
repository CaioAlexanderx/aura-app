// ============================================================
// AURA. — Importar planilha · "Encontramos N produtos que parecem o
// mesmo modelo em cores/tamanhos diferentes" (15/12/2026)
//
// Bloco da conferência (ImportPlanilhaModal). Mockup aprovado antes do
// código (CLAUDE.md regra 4): artifact "Variações no nome — prévia da
// importação". O motor é utils/variacoesPeloNome; o estado, o
// hooks/useImportProdutos. Aqui só a tela:
//   - grupos começam DESMARCADOS; "Marcar todos" para planilha grande;
//   - cada grupo abre com o porquê, os avisos e a tabela das linhas, com
//     nome do modelo, cor e tamanho editáveis;
//   - "Juntar grupos marcados" refaz a prévia no servidor (sem gravar).
//     Enquanto houver marcação não juntada, o Importar espera.
// Sem hover-reveal: tudo por toque (CLAUDE.md regra 7).
// ============================================================
import { useState } from "react";
import { View, Text, Pressable, StyleSheet, TextInput, ActivityIndicator } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import type { VariacoesDaImportacao } from "@/hooks/useImportProdutos";
import { eixosDoGrupo, tituloDasVariacoes, type GrupoSugerido } from "@/utils/variacoesPeloNome";
import { plural } from "@/utils/importPrevia";

export function VariacoesNoNome({ v }: { v: VariacoesDaImportacao }) {
  const [abertos, setAbertos] = useState<string[]>([]);
  const marcados = new Set(v.marcados);
  const linhasMarcadas = v.grupos.filter((g) => marcados.has(g.id)).reduce((a, g) => a + g.linhas.length, 0);
  const desfazer = marcados.size === 0 && v.juntados > 0;

  let situacao = "Nenhum grupo marcado";
  if (marcados.size > 0) {
    situacao = `${plural(marcados.size, "grupo marcado", "grupos marcados")}: ${plural(linhasMarcadas, "linha vira", "linhas viram")} ${plural(marcados.size, "produto", "produtos")}`;
  }
  const abrir = (id: string) => setAbertos((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  return (
    <View style={s.card} testID="import-variacoes">
      <View style={s.head}>
        <View style={{ flex: 1, minWidth: 240 }}>
          <Text style={s.title}>{tituloDasVariacoes(v.grupos)}</Text>
          <Text style={s.text}>
            Cada um está numa linha, com a cor e o tamanho no nome. Se forem o mesmo modelo, entram como um produto só, com as variações. Marque os que quer juntar. Nada é juntado sem você marcar.
          </Text>
        </View>
        {marcados.size < v.grupos.length && (
          <Pressable onPress={v.marcarTodos} style={s.linkBtn} testID="variacoes-marcar-todos">
            <Text style={s.linkTxt}>Marcar todos</Text>
          </Pressable>
        )}
      </View>

      {v.grupos.map((g) => (
        <Grupo
          key={g.id}
          g={g}
          v={v}
          marcado={marcados.has(g.id)}
          aberto={abertos.includes(g.id)}
          onAbrir={() => abrir(g.id)}
        />
      ))}

      <View style={s.foot}>
        <Text style={s.footTxt} testID="variacoes-situacao">
          {v.pendentes ? situacao : v.juntados > 0 ? `Prévia em dia: ${plural(v.juntados, "grupo juntado", "grupos juntados")}` : situacao}
        </Text>
        <Pressable
          style={[s.btn, (!v.pendentes || v.juntando) && { opacity: 0.45 }]}
          onPress={v.pendentes && !v.juntando ? v.juntar : undefined}
          disabled={!v.pendentes || v.juntando}
          testID="variacoes-juntar"
        >
          {v.juntando ? <ActivityIndicator size="small" color="#fff" /> : (
            <>
              <Icon name="layers" size={14} color="#fff" />
              <Text style={s.btnTxt}>{desfazer ? "Desfazer junção" : "Juntar grupos marcados"}</Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function Grupo({ g, v, marcado, aberto, onAbrir }: {
  g: GrupoSugerido; v: VariacoesDaImportacao; marcado: boolean; aberto: boolean; onAbrir: () => void;
}) {
  const ed = v.edicoes[g.id] || {};
  const modelo = ed.modelo ?? g.modelo;
  return (
    <View style={s.grp} testID={`variacoes-grupo-${g.id}`}>
      <View style={s.grpTop}>
        <Pressable
          onPress={() => v.alternar(g.id)}
          style={[s.chk, marcado && s.chkOn]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: marcado }}
          accessibilityLabel={`Juntar ${modelo}`}
          testID={`variacoes-marcar-${g.id}`}
        >
          {marcado ? <Icon name="check" size={12} color="#fff" /> : null}
        </Pressable>
        <Pressable style={{ flex: 1, minWidth: 0 }} onPress={onAbrir} testID={`variacoes-abrir-${g.id}`}>
          <Text style={s.grpNome} numberOfLines={2}>{modelo}</Text>
          <Text style={s.grpSub}>{plural(g.linhas.length, "linha vira", "linhas viram")} 1 produto · {eixosDoGrupo(g)}</Text>
        </Pressable>
        <View style={[s.badge, g.confianca === "alta" ? s.badgeAlta : s.badgeMedia]}>
          <Text style={[s.badgeTxt, { color: g.confianca === "alta" ? Colors.green : Colors.amber }]}>
            {g.confianca === "alta" ? "Confiança alta" : "Confira"}
          </Text>
        </View>
        <Pressable onPress={onAbrir} style={s.seta} accessibilityLabel={aberto ? "Fechar detalhes" : "Ver detalhes"}>
          <Icon name={aberto ? "chevron_up" : "chevron_down"} size={14} color={Colors.ink3} />
        </Pressable>
      </View>

      {aberto && (
        <View style={s.grpBody} testID={`variacoes-detalhe-${g.id}`}>
          {g.motivos.length > 0 && <Text style={s.text}>Por que achamos: {g.motivos.join(" · ")}</Text>}
          {g.avisos.map((a, i) => <Text key={i} style={[s.text, { color: Colors.amber, marginTop: 4 }]}>{a}</Text>)}
          <Text style={s.label}>Nome do produto</Text>
          <TextInput
            value={modelo}
            onChangeText={(t) => v.editarModelo(g.id, t)}
            style={s.input}
            testID={`variacoes-modelo-${g.id}`}
          />
          <View style={s.tabHead}>
            <Text style={[s.th, { flex: 2 }]}>Como está na planilha</Text>
            <Text style={[s.th, { flex: 1 }]}>Cor</Text>
            <Text style={[s.th, { width: 80 }]}>Tamanho</Text>
          </View>
          {g.linhas.map((l) => {
            const el = (ed.linhas && ed.linhas[l.index]) || {};
            return (
              <View key={l.index} style={s.tr}>
                <Text style={[s.orig, { flex: 2 }]} numberOfLines={2}>{l.nome}</Text>
                <View style={{ flex: 1 }}>
                  <TextInput
                    value={el.cor ?? l.cor ?? ""}
                    placeholder="—"
                    placeholderTextColor={Colors.ink3}
                    onChangeText={(t) => v.editarLinha(g.id, l.index, "cor", t)}
                    style={s.inputSm}
                    accessibilityLabel="Cor"
                  />
                  {l.codigoCor ? <Text style={s.cod}>código {l.codigoCor}</Text> : null}
                </View>
                <TextInput
                  value={el.tamanho ?? l.tamanho ?? ""}
                  onChangeText={(t) => v.editarLinha(g.id, l.index, "tamanho", t)}
                  style={[s.inputSm, { width: 80 }]}
                  accessibilityLabel="Tamanho"
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 12, padding: 14, backgroundColor: Colors.bg3, borderWidth: 1.5, borderColor: "rgba(124,58,237,0.45)" },
  head: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "flex-start" },
  title: { fontSize: 14.5, fontWeight: "700", color: Colors.ink, marginBottom: 4 },
  text: { fontSize: 12.5, color: Colors.ink2, lineHeight: 18 },
  linkBtn: { paddingVertical: 6, paddingHorizontal: 4 },
  linkTxt: { fontSize: 12.5, fontWeight: "700", color: Colors.violet3 },
  grp: { marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.violetD },
  grpTop: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10 },
  chk: {
    width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: Colors.violet3,
    alignItems: "center", justifyContent: "center",
  },
  chkOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  grpNome: { fontSize: 13.5, fontWeight: "700", color: Colors.ink },
  grpSub: { fontSize: 12, color: Colors.ink3, marginTop: 1 },
  badge: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9 },
  badgeAlta: { backgroundColor: Colors.greenD },
  badgeMedia: { backgroundColor: Colors.amberD },
  badgeTxt: { fontSize: 11.5, fontWeight: "700" },
  seta: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  grpBody: { paddingHorizontal: 12, paddingBottom: 12 },
  label: { fontSize: 12, color: Colors.ink3, marginTop: 10, marginBottom: 4 },
  input: {
    fontSize: 14, color: Colors.ink, paddingVertical: 8, paddingHorizontal: 10,
    borderRadius: 8, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3,
  },
  tabHead: { flexDirection: "row", gap: 8, marginTop: 12, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: Colors.border2 },
  th: { fontSize: 12, fontWeight: "600", color: Colors.ink3 },
  tr: { flexDirection: "row", gap: 8, alignItems: "center", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "rgba(124,58,237,0.1)" },
  orig: { fontSize: 12, color: Colors.ink2 },
  inputSm: {
    fontSize: 13, color: Colors.ink, paddingVertical: 5, paddingHorizontal: 8,
    borderRadius: 7, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3,
  },
  cod: { fontSize: 11, color: Colors.ink3, marginTop: 2 },
  foot: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 },
  footTxt: { flex: 1, minWidth: 160, fontSize: 12.5, color: Colors.ink2 },
  btn: {
    backgroundColor: Colors.violet, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10,
    flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40,
  },
  btnTxt: { color: "#fff", fontSize: 13, fontWeight: "700" },
});
