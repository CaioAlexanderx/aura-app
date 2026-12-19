// ============================================================
// AURA. — Estoque por veículo e por marca (Mecânica e Autopeças, fase 2, 18/12/2026)
//
// Mockup index.html, tela 4. Segmentado "Por veículo · Por marca da peça ·
// Tudo" acima da lista; os painéis só filtram a lista de sempre (tabela,
// grade ou linhas), que segue com busca, categoria, loja e ordem.
//   · Por veículo, no computador: Montadora | Modelo e ano | a lista. No
//     celular: os dois painéis viram blocos de chips empilhados.
//   · Por marca da peça: as marcas (products.brand) com a contagem e "Sem marca".
// Tudo é botão à vista: nada depende de hover (vale no toque).
// ============================================================
import type { ReactNode } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { textoDaFaixa, type Faixa, type IndiceDePecas, type ResumoDoVeiculo, type SelecaoDoVeiculo } from "@/utils/aplicacoes";

export type VistaDasPecas = "veiculo" | "marca" | "tudo";
const CHAVE_SALVA = "aura.estoque.vistaDasPecas";

export function lerVistaSalva(): VistaDasPecas | null {
  try {
    if (Platform.OS !== "web" || typeof localStorage === "undefined") return null;
    const v = localStorage.getItem(CHAVE_SALVA);
    return v === "veiculo" || v === "marca" || v === "tudo" ? v : null;
  } catch { return null; }
}
export function salvarVista(v: VistaDasPecas) {
  try { if (Platform.OS === "web" && typeof localStorage !== "undefined") localStorage.setItem(CHAVE_SALVA, v); } catch { /* sem armazenamento: só não lembra */ }
}

const OPCOES: { v: VistaDasPecas; label: string }[] = [
  { v: "veiculo", label: "Por veículo" }, { v: "marca", label: "Por marca da peça" }, { v: "tudo", label: "Tudo" },
];

export function SegmentadoDasPecas({ vista, onVista }: { vista: VistaDasPecas; onVista: (v: VistaDasPecas) => void }) {
  return (
    <View style={{ flexDirection: "row", alignSelf: "flex-start", backgroundColor: Colors.bg4, borderRadius: 10, padding: 3, gap: 2 }} accessibilityRole="tablist" testID="estoque-vista-pecas">
      {OPCOES.map((o) => {
        const ativo = o.v === vista;
        return (
          <Pressable
            key={o.v}
            onPress={() => onVista(o.v)}
            accessibilityRole="tab"
            accessibilityState={{ selected: ativo }}
            testID={"estoque-vista-" + o.v}
            style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: ativo ? Colors.bg3 : "transparent" }}
          >
            <Text style={{ fontSize: 12, fontWeight: ativo ? "700" : "500", color: ativo ? Colors.ink : Colors.ink3 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Item({ label, n, ativo, onPress, tom, testID }: { label: string; n?: number | null; ativo: boolean; onPress: () => void; tom?: "cinza" | "ambar"; testID?: string }) {
  const cor = tom === "ambar" ? Colors.amber : tom === "cinza" ? Colors.ink3 : Colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      testID={testID}
      style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: ativo ? Colors.violetD : "transparent", borderWidth: 1, borderColor: ativo ? Colors.border2 : "transparent" }}
    >
      <Text style={{ flex: 1, fontSize: 13, color: ativo ? Colors.violet3 : cor, fontWeight: ativo ? "700" : "500" }} numberOfLines={1}>{label}</Text>
      {n != null ? <Text style={{ fontSize: 12, color: tom === "ambar" ? Colors.amber : Colors.ink3, fontVariant: ["tabular-nums"] }}>{n}</Text> : null}
    </Pressable>
  );
}

function ChipDeFiltro({ label, ativo, onPress, testID }: { label: string; ativo: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      testID={testID}
      style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: ativo ? Colors.violet : Colors.border2, backgroundColor: ativo ? Colors.violet : "transparent" }}
    >
      <Text style={{ fontSize: 12, fontWeight: "600", color: ativo ? "#fff" : Colors.ink2 }}>{label}</Text>
    </Pressable>
  );
}

function Painel({ titulo, largo, children }: { titulo: string; largo: boolean; children: ReactNode }) {
  return (
    <View style={[{ backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 10 }, largo ? { width: 220, maxHeight: 560 } : { marginBottom: 10 }]}>
      <Text style={{ fontSize: 11, fontWeight: "700", color: Colors.ink3, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 6 }}>{titulo}</Text>
      {largo ? <ScrollView>{children}</ScrollView> : children}
    </View>
  );
}

const mesmaFaixa = (a: Faixa | null, b: Faixa) => !!a && a.de === b.de && a.ate === b.ate;

export function PaineisPorVeiculo({ indice, resumo, sel, onSel, largo, carregando }: {
  indice: IndiceDePecas; resumo: ResumoDoVeiculo; sel: SelecaoDoVeiculo; onSel: (s: SelecaoDoVeiculo) => void; largo: boolean; carregando?: boolean;
}) {
  const escolherMontadora = (id: string) => onSel(sel.montadora === id ? { montadora: null, modelo: null, faixa: null, motor: null } : { montadora: id, modelo: null, faixa: null, motor: null });
  // Acima do teto (índice por montadora): a lista vem do catálogo, e a
  // contagem só aparece depois que a montadora chega.
  const montadoras = indice.completo
    ? resumo.montadoras
    : indice.montadoras.filter((m) => indice.porMontadora.has(m.id)).map((m) => ({ id: m.id, nome: m.nome, n: resumo.montadoras.find((x) => x.id === m.id)?.n ?? null }));
  const lista = (
    <>
      {montadoras.map((m) => (
        largo
          ? <Item key={m.id} label={m.nome} n={m.n} ativo={sel.montadora === m.id} onPress={() => escolherMontadora(m.id)} testID={"veiculo-montadora-" + m.id} />
          : <ChipDeFiltro key={m.id} label={m.n != null ? `${m.nome} ${m.n}` : m.nome} ativo={sel.montadora === m.id} onPress={() => escolherMontadora(m.id)} testID={"veiculo-montadora-" + m.id} />
      ))}
      {indice.completo && resumo.qualquer > 0 ? (
        largo
          ? <Item label="Serve em qualquer carro" n={resumo.qualquer} tom="cinza" ativo={sel.montadora === "qualquer"} onPress={() => escolherMontadora("qualquer")} testID="veiculo-qualquer" />
          : <ChipDeFiltro label={`Serve em qualquer carro ${resumo.qualquer}`} ativo={sel.montadora === "qualquer"} onPress={() => escolherMontadora("qualquer")} testID="veiculo-qualquer" />
      ) : null}
      {indice.completo && resumo.semVeiculo > 0 ? (
        largo
          ? <Item label="Sem veículo ligado" n={resumo.semVeiculo} tom="ambar" ativo={sel.montadora === "sem"} onPress={() => escolherMontadora("sem")} testID="veiculo-sem" />
          : <ChipDeFiltro label={`Sem veículo ligado ${resumo.semVeiculo}`} ativo={sel.montadora === "sem"} onPress={() => escolherMontadora("sem")} testID="veiculo-sem" />
      ) : null}
      {carregando ? <Text style={{ fontSize: 12, color: Colors.ink3, padding: 6 }}>Carregando…</Text> : null}
    </>
  );
  const temModelo = !!sel.montadora && sel.montadora !== "qualquer" && sel.montadora !== "sem";
  return (
    <View style={largo ? { flexDirection: "row", gap: 10 } : undefined}>
      <Painel titulo="Montadora" largo={largo}>
        {largo ? lista : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{lista}</View>}
      </Painel>
      {temModelo ? (
        <Painel titulo="Modelo e ano" largo={largo}>
          <View style={largo ? undefined : { flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {resumo.modelos.map((mo) => {
              const ativo = sel.modelo === mo.chave;
              const escolher = () => onSel({ ...sel, modelo: ativo ? null : mo.chave, faixa: null, motor: null });
              return (
                <View key={mo.chave}>
                  {largo
                    ? <Item label={mo.nome} n={mo.n} ativo={ativo} onPress={escolher} testID={"veiculo-modelo-" + mo.chave} />
                    : <ChipDeFiltro label={`${mo.nome} ${mo.n}`} ativo={ativo} onPress={escolher} testID={"veiculo-modelo-" + mo.chave} />}
                  {ativo && largo ? <ChipsDoModelo resumo={resumo} sel={sel} onSel={onSel} /> : null}
                </View>
              );
            })}
            {resumo.modelos.length === 0 ? <Text style={{ fontSize: 12, color: Colors.ink3, padding: 6 }}>Nenhum modelo nas peças desta montadora.</Text> : null}
          </View>
          {!largo && sel.modelo ? <ChipsDoModelo resumo={resumo} sel={sel} onSel={onSel} /> : null}
        </Painel>
      ) : null}
    </View>
  );
}

function ChipsDoModelo({ resumo, sel, onSel }: { resumo: ResumoDoVeiculo; sel: SelecaoDoVeiculo; onSel: (s: SelecaoDoVeiculo) => void }) {
  return (
    <View style={{ gap: 6, paddingVertical: 6, paddingLeft: 6 }}>
      {resumo.faixas.length > 1 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {resumo.faixas.map((f) => (
            <ChipDeFiltro key={`${f.de}-${f.ate}`} label={textoDaFaixa(f.de, f.ate)} ativo={mesmaFaixa(sel.faixa, f)} onPress={() => onSel({ ...sel, faixa: mesmaFaixa(sel.faixa, f) ? null : f })} testID={`veiculo-faixa-${f.de}-${f.ate}`} />
          ))}
        </View>
      ) : null}
      {resumo.motores.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {resumo.motores.map((m) => (
            <ChipDeFiltro key={m} label={m} ativo={sel.motor === m} onPress={() => onSel({ ...sel, motor: sel.motor === m ? null : m })} testID={"veiculo-motor-" + m} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function PainelPorMarca({ marcas, marca, onMarca, largo }: {
  marcas: { chave: string; nome: string; n: number }[]; marca: string | null; onMarca: (m: string | null) => void; largo: boolean;
}) {
  const itens = marcas.map((m) => (
    largo
      ? <Item key={m.chave} label={m.nome} n={m.n} ativo={marca === m.chave} tom={m.nome === "Sem marca" ? "ambar" : undefined} onPress={() => onMarca(marca === m.chave ? null : m.chave)} testID={"marca-" + m.chave} />
      : <ChipDeFiltro key={m.chave} label={`${m.nome} ${m.n}`} ativo={marca === m.chave} onPress={() => onMarca(marca === m.chave ? null : m.chave)} testID={"marca-" + m.chave} />
  ));
  return (
    <Painel titulo="Marca da peça" largo={largo}>
      {largo ? itens : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{itens}</View>}
    </Painel>
  );
}
