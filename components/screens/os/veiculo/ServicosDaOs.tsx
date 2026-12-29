// ============================================================
// AURA. — Os serviços da ordem do carro (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Contrato mecanica-fase1-contrato.md, "Nova OS": "+ Serviço" (nome e o
// mecânico em chips) e, dentro de cada serviço, "+ Mão de obra", "+ Peça",
// "+ Peça do cliente" e "+ Feito fora".
//
//   · Peça do estoque: o preço é o do cadastro da loja (a Aura não sugere
//     preço); o product_id é rastreabilidade, quem baixa o estoque é a venda.
//   · Peça do cliente: sem valor, sem estoque, fora de toda nota.
//   · Feito fora: "Feito por (oficina parceira)" e "Quanto a oficina pagou
//     (opcional)" (o custo só é gravado nesta fase).
//
// "Peças para este carro" (fase 2): com o veículo tendo montadora, "+ Peça"
// abre com "Marcadas para este carro" no topo (o índice da fase 2, lido uma
// vez por loja) e a busca de sempre embaixo. Peça escolhida que não está
// marcada para o carro ganha o aviso em âmbar e NUNCA trava. Sem o índice
// (erro, frente sem a fase 2), a seção some e fica só a busca.
//
// Toque: o × da linha e do serviço ficam sempre visíveis (sem hover).
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useIndiceDePecas } from "@/hooks/useIndiceDePecas";
import { chaveDoNome, serveNoCarro } from "@/utils/aplicacoes";
import {
  contaDoServico, fmtReais, novaLinha, novoServico, ROTULO_DA_LINHA, TEXTO_PECA_DIGITADA, textoPecaNaoMarcada,
  type LinhaRascunho, type ServicoRascunho, type TipoDeLinha,
} from "@/utils/veiculos";

export type ProdutoDaBusca = { id: string; name: string; price: number; code?: string | null; stock?: number | null; unit?: string | null };
export type CarroDaOs = {
  montadora_id?: string | null; montadora?: string | null; modelo?: string | null; ano_modelo?: number | null; motor?: string | null;
} | null;

type Props = {
  servicos: ServicoRascunho[];
  onChange: (s: ServicoRascunho[]) => void;
  mecanicos: { id: string; name: string }[];
  produtos: ProdutoDaBusca[];
  carro: CarroDaOs;
};

function parseNumero(s: string): number {
  const n = parseFloat(String(s).replace(/\./g, "").replace(",", "."));
  return isFinite(n) && n >= 0 ? n : 0;
}

/** "79,90" (até 4 casas quando o preço do cadastro tem mais). */
export const fmtPreco = (n: number | null | undefined) =>
  n ? Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false }) : "";

const fmtQtd = (n: number) => String(n).replace(".", ",");

// A quantidade aceita fração ("0,5" litro, "1,5" m). O texto digitado fica
// aqui; o número vai para a linha a cada tecla (o total acompanha) e o
// texto só é normalizado ao sair do campo. Reparsear o texto a cada tecla
// comia a vírgula: "0,5" virava 5.
function CampoQuantidade({ valor, onChange, testID }: { valor: number; onChange: (n: number) => void; testID: string }) {
  const [texto, setTexto] = useState(fmtQtd(valor));
  const [focado, setFocado] = useState(false);
  useEffect(() => { if (!focado && parseNumero(texto) !== valor) setTexto(fmtQtd(valor)); }, [valor, focado]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <TextInput
      style={st.input}
      value={texto}
      keyboardType="decimal-pad"
      onFocus={() => setFocado(true)}
      onChangeText={(v) => { setTexto(v); onChange(parseNumero(v)); }}
      onBlur={() => { setFocado(false); setTexto(fmtQtd(parseNumero(texto))); }}
      testID={testID}
    />
  );
}

const semAcento = (s: unknown) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ServicosDaOs({ servicos, onChange, mecanicos, produtos, carro }: Props) {
  const [buscandoEm, setBuscandoEm] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const { ligado, indice } = useIndiceDePecas({ query: "" });

  // O carro no idioma do índice da fase 2 (montadora pelo id ou pelo nome).
  const carroDoIndice = useMemo(() => {
    if (!carro || !ligado) return null;
    const mid = carro.montadora_id || (carro.montadora ? indice.montadoras.find((m) => m.chave === chaveDoNome(carro.montadora))?.id : null) || null;
    if (!mid) return null;
    return { montadora_id: mid, modelo_chave: carro.modelo ? chaveDoNome(carro.modelo) : null, ano: carro.ano_modelo ?? null, motor: carro.motor ?? null };
  }, [carro, ligado, indice]);

  function resultadoNoCarro(productId: string) {
    if (!carroDoIndice) return null;
    const p = indice.pecas.get(productId);
    return serveNoCarro(p ? p.aplicacoes : [], carroDoIndice);
  }

  const marcadas = useMemo(() => {
    if (!carroDoIndice) return [];
    const q = semAcento(busca.trim());
    return produtos
      .filter((p) => resultadoNoCarro(p.id) === "serve")
      .filter((p) => !q || semAcento(p.name).includes(q) || semAcento(p.code).includes(q))
      .slice(0, 8);
  }, [produtos, carroDoIndice, busca]); // eslint-disable-line react-hooks/exhaustive-deps

  const daBusca = useMemo(() => {
    const q = semAcento(busca.trim());
    if (q.length < 2) return [];
    const jaNoTopo = new Set(marcadas.map((p) => p.id));
    return produtos.filter((p) => !jaNoTopo.has(p.id) && (semAcento(p.name).includes(q) || semAcento(p.code).includes(q))).slice(0, 6);
  }, [produtos, busca, marcadas]);

  function mudarServico(key: string, patch: Partial<ServicoRascunho>) {
    onChange(servicos.map((s) => (s._key === key ? { ...s, ...patch } : s)));
  }
  function mudarLinha(sKey: string, lKey: string, patch: Partial<LinhaRascunho>) {
    onChange(servicos.map((s) => (s._key !== sKey ? s : { ...s, linhas: s.linhas.map((l) => (l._key === lKey ? { ...l, ...patch } : l)) })));
  }
  function addLinha(sKey: string, kind: TipoDeLinha) {
    if (kind === "peca") { setBuscandoEm(sKey); setBusca(""); return; }
    onChange(servicos.map((s) => (s._key !== sKey ? s : { ...s, linhas: [...s.linhas, novaLinha(kind)] })));
  }
  function tirarLinha(sKey: string, lKey: string) {
    onChange(servicos.map((s) => (s._key !== sKey ? s : { ...s, linhas: s.linhas.filter((l) => l._key !== lKey) })));
  }
  function escolherPeca(sKey: string, p: ProdutoDaBusca) {
    const r = resultadoNoCarro(p.id);
    const aviso = r === "nao_marcada" ? textoPecaNaoMarcada(carro?.modelo, carro?.ano_modelo) : null;
    onChange(servicos.map((s) => (s._key !== sKey ? s : {
      ...s, linhas: [...s.linhas, novaLinha("peca", { description: p.name, product_id: p.id, unit_price: Number(p.price) || 0, aviso })],
    })));
    setBuscandoEm(null); setBusca("");
  }
  function pecaSemCadastro(sKey: string) {
    const nome = busca.trim();
    if (!nome) return;
    onChange(servicos.map((s) => (s._key !== sKey ? s : {
      ...s, linhas: [...s.linhas, novaLinha("peca", { description: nome, product_id: null, aviso: TEXTO_PECA_DIGITADA })],
    })));
    setBuscandoEm(null); setBusca("");
  }

  return (
    <View style={{ gap: 12 }} testID="servicos-da-os">
      {servicos.map((s, i) => {
        const conta = contaDoServico(s.linhas);
        return (
          <View key={s._key} style={st.job} testID={"servico-" + i}>
            <View style={st.row}>
              <TextInput
                style={[st.input, { flex: 1, fontWeight: "700" }]}
                value={s.titulo}
                onChangeText={(v) => mudarServico(s._key, { titulo: v })}
                placeholder="Serviço (ex.: Pastilhas e discos dianteiros)"
                placeholderTextColor={Colors.ink3}
                testID={"servico-titulo-" + i}
              />
              <Pressable onPress={() => onChange(servicos.filter((x) => x._key !== s._key))} style={st.x} hitSlop={8} testID={"servico-tirar-" + i}>
                <Icon name="x" size={14} color={Colors.ink3} />
              </Pressable>
            </View>
            {mecanicos.length > 0 && (
              <View style={{ marginTop: 8 }}>
                <Text style={st.lbl}>Mecânico</Text>
                <View style={st.chips}>
                  {mecanicos.map((m) => (
                    <Pressable key={m.id} onPress={() => mudarServico(s._key, { mechanic_id: s.mechanic_id === m.id ? null : m.id })} style={[st.chip, s.mechanic_id === m.id && st.chipOn]} testID={`servico-${i}-mecanico-${m.id}`}>
                      <Text style={[st.chipT, s.mechanic_id === m.id && st.chipTOn]}>{m.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {s.linhas.map((l, k) => (
              <View key={l._key} style={st.linha} testID={`servico-${i}-linha-${k}`}>
                <View style={st.row}>
                  <Text style={[st.badge, l.kind === "peca_do_cliente" && st.badgeCliente, l.kind === "feito_fora" && st.badgeFora]}>{ROTULO_DA_LINHA[l.kind]}</Text>
                  <View style={{ flex: 1 }} />
                  <Pressable onPress={() => tirarLinha(s._key, l._key)} style={st.x} hitSlop={8} testID={`servico-${i}-linha-${k}-tirar`}>
                    <Icon name="x" size={13} color={Colors.ink3} />
                  </Pressable>
                </View>
                <TextInput
                  style={st.input}
                  value={l.description}
                  onChangeText={(v) => mudarLinha(s._key, l._key, { description: v })}
                  placeholder={l.kind === "servico" ? "Mão de obra (ex.: Troca das pastilhas)" : l.kind === "feito_fora" ? "O que foi feito fora (ex.: Alinhamento)" : "Peça"}
                  placeholderTextColor={Colors.ink3}
                  editable={!(l.kind === "peca" && l.product_id)}
                  testID={`servico-${i}-linha-${k}-desc`}
                />
                <View style={[st.row, { marginTop: 8 }]}>
                  <View style={{ width: 80 }}>
                    <Text style={st.lbl}>Qtd</Text>
                    <CampoQuantidade valor={l.quantity} onChange={(q) => mudarLinha(s._key, l._key, { quantity: q })} testID={`servico-${i}-linha-${k}-qtd`} />
                  </View>
                  {l.kind !== "peca_do_cliente" ? (
                    <View style={{ flex: 1 }}>
                      <Text style={st.lbl}>{l.kind === "servico" ? "Valor da mão de obra" : l.kind === "feito_fora" ? "Valor cobrado do cliente" : "Valor unitário"}</Text>
                      <TextInput style={st.input} defaultValue={fmtPreco(l.unit_price)} keyboardType="numeric" placeholder="0,00"
                        placeholderTextColor={Colors.ink3} onChangeText={(v) => mudarLinha(s._key, l._key, { unit_price: parseNumero(v) })} testID={`servico-${i}-linha-${k}-preco`} />
                    </View>
                  ) : (
                    <Text style={[st.hint, { flex: 1, alignSelf: "flex-end", paddingBottom: 10 }]}>trazida pelo cliente · sem valor e fora da nota</Text>
                  )}
                </View>
                {l.kind === "feito_fora" && (
                  <View style={[st.row, { marginTop: 8 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={st.lbl}>Feito por (oficina parceira)</Text>
                      <TextInput style={st.input} value={l.terceiro || ""} onChangeText={(v) => mudarLinha(s._key, l._key, { terceiro: v })} testID={`servico-${i}-linha-${k}-terceiro`} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={st.lbl}>Quanto a oficina pagou (opcional)</Text>
                      <TextInput style={st.input} defaultValue={fmtPreco(l.unit_cost)} keyboardType="numeric" placeholder="0,00" placeholderTextColor={Colors.ink3}
                        onChangeText={(v) => mudarLinha(s._key, l._key, { unit_cost: parseNumero(v) || null })} testID={`servico-${i}-linha-${k}-custo`} />
                    </View>
                  </View>
                )}
                {!!l.aviso && (
                  <View style={st.aviso} testID={`servico-${i}-linha-${k}-aviso`}>
                    <Icon name="alert" size={12} color={Colors.amber} />
                    <Text style={st.avisoT}>{l.aviso}</Text>
                  </View>
                )}
              </View>
            ))}

            {buscandoEm === s._key && (
              <View style={st.busca} testID={"servico-busca-peca-" + i}>
                <TextInput style={st.input} value={busca} onChangeText={setBusca} placeholder="Buscar peça no estoque" placeholderTextColor={Colors.ink3} autoFocus testID={"servico-busca-" + i} />
                {marcadas.length > 0 && (
                  <>
                    <Text style={[st.lbl, { marginTop: 8 }]}>Marcadas para este carro</Text>
                    {marcadas.map((p) => (
                      <Pressable key={p.id} onPress={() => escolherPeca(s._key, p)} style={st.match} testID={"peca-marcada-" + p.id}>
                        <Text style={st.matchN}>{p.name}</Text>
                        <Text style={st.matchM}>{fmtReais(p.price)}{p.stock != null ? " · " + p.stock + " em estoque" : ""}</Text>
                      </Pressable>
                    ))}
                  </>
                )}
                {daBusca.map((p) => (
                  <Pressable key={p.id} onPress={() => escolherPeca(s._key, p)} style={st.match} testID={"peca-busca-" + p.id}>
                    <Text style={st.matchN}>{p.name}</Text>
                    <Text style={st.matchM}>{fmtReais(p.price)}{p.stock != null ? " · " + p.stock + " em estoque" : ""}</Text>
                  </Pressable>
                ))}
                <View style={[st.chips, { marginTop: 8 }]}>
                  {busca.trim().length >= 2 && (
                    <Pressable onPress={() => pecaSemCadastro(s._key)} style={st.chip} testID={"peca-sem-cadastro-" + i}>
                      <Text style={st.chipT}>Peça sem cadastro: “{busca.trim()}”</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={() => { setBuscandoEm(null); setBusca(""); }} style={st.chip}>
                    <Text style={st.chipT}>Fechar</Text>
                  </Pressable>
                </View>
              </View>
            )}

            <View style={[st.chips, { marginTop: 10 }]}>
              {(["servico", "peca", "peca_do_cliente", "feito_fora"] as TipoDeLinha[]).map((k) => (
                <Pressable key={k} onPress={() => addLinha(s._key, k)} style={st.add} testID={`servico-${i}-add-${k}`}>
                  <Text style={st.addT}>+ {ROTULO_DA_LINHA[k]}</Text>
                </Pressable>
              ))}
            </View>
            {s.linhas.length > 0 && (
              <View style={[st.row, st.total]}>
                <Text style={st.hint}>
                  {[conta.pecas > 0 ? "Peças " + fmtReais(conta.pecas) : null, conta.maoDeObra > 0 ? "mão de obra " + fmtReais(conta.maoDeObra) : null, conta.fora > 0 ? "feito fora " + fmtReais(conta.fora) : null].filter(Boolean).join(" · ") || "Sem valor"}
                </Text>
                <Text style={st.totalV}>{fmtReais(conta.total)}</Text>
              </View>
            )}
          </View>
        );
      })}
      <Pressable onPress={() => onChange([...servicos, novoServico()])} style={st.addServico} testID="os-add-servico-veiculo">
        <Text style={st.addServicoT}>+ Serviço</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  job: { borderRadius: 14, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg3, padding: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  lbl: { fontSize: 11.5, fontWeight: "600", color: Colors.ink2, marginBottom: 6 },
  input: { backgroundColor: Colors.bg2, borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: Colors.ink },
  x: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg2 },
  chipOn: { backgroundColor: Colors.violet, borderColor: Colors.violet },
  chipT: { fontSize: 12.5, color: Colors.ink2, fontWeight: "600" },
  chipTOn: { color: "#fff" },
  linha: { marginTop: 10, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10 },
  badge: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", color: Colors.violet3, borderWidth: 1, borderColor: Colors.violet3, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden" },
  badgeCliente: { color: Colors.ink2, borderColor: Colors.border2 },
  badgeFora: { color: Colors.amber, borderColor: Colors.amber },
  hint: { fontSize: 12, color: Colors.ink3, lineHeight: 16 },
  aviso: { flexDirection: "row", gap: 6, alignItems: "flex-start", marginTop: 8, backgroundColor: Colors.amber + "18", borderRadius: 8, borderWidth: 1, borderColor: Colors.amber + "55", padding: 8 },
  avisoT: { fontSize: 12, color: Colors.amber, flex: 1, lineHeight: 16, fontWeight: "600" },
  busca: { marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: Colors.border2, padding: 10, backgroundColor: Colors.bg2 },
  match: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: Colors.border, flexDirection: "row", gap: 10, alignItems: "center" },
  matchN: { flex: 1, fontSize: 13, color: Colors.ink, fontWeight: "600" },
  matchM: { fontSize: 11.5, color: Colors.ink3 },
  add: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderStyle: "dashed", borderColor: Colors.violet3 },
  addT: { fontSize: 12.5, color: Colors.violet3, fontWeight: "700" },
  total: { justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  totalV: { fontSize: 15, fontWeight: "800", color: Colors.ink },
  addServico: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 8 },
  addServicoT: { fontSize: 14, color: Colors.violet3, fontWeight: "700" },
});
