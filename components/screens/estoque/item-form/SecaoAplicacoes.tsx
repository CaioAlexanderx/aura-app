// ============================================================
// AURA. — Cadastro de item · SERVE EM N VEÍCULOS (Mecânica e Autopeças, fase 2, 18/12/2026)
//
// Mockup index.html, tela 5: a tabela Montadora · Modelo · Anos · Motor com
// um × em cada linha (sempre à vista: nada depende de hover, vale no
// toque), "Copiar de outra peça", "+ Adicionar veículo" e a chave "Serve em
// qualquer carro". Estado local no ItemFormModal; o Salvar manda o PUT
// depois do produto, como os fornecedores.
//
// Folha "Adicionar veículo": uma tela, sem passos (Montadora com busca e
// "Outra montadora", Modelo que autocompleta os do grupo, Ano de / Ano até,
// Motor em chips, Observação). Folha "Copiar de outra peça": busca as peças
// do Estoque e junta os veículos sem repetir.
// ============================================================
import { useMemo, useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Colors } from "@/constants/colors";
import { WebPortal } from "@/components/WebPortal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { toast } from "@/components/Toast";
import { useProducts } from "@/hooks/useProducts";
import { buildProductHaystack, matchesQuery, normalizeText } from "@/utils/productSearch";
import { aplicacoesApi, type Catalogo } from "@/services/aplicacoesApi";
import {
  chaveDoNome, copiarLinhas, fichaDaPecaDoServidor, normalizarMotor, textoDoCopiar, textoDosAnos, textoDosMotores,
  type AplicacaoDaFicha,
} from "@/utils/aplicacoes";
import { Campo, Chip, Entrada, MiniBtn, Secao } from "./ui";

export const RODAPE_DAS_APLICACOES = "Quem diz em que carro a peça serve é você. A Aura guarda e ajuda a achar; conferir a aplicação continua sendo do balcão.";
const MOTORES_COMUNS = ["1.0", "1.3", "1.4", "1.5", "1.6", "1.8", "2.0"];

export function tituloDasAplicacoes(n: number, qualquer: boolean): string {
  if (qualquer) return "Serve em qualquer carro";
  return n === 1 ? "Serve em 1 veículo" : `Serve em ${n} veículos`;
}

function Folha({ titulo, onFechar, children, rodape }: { titulo: string; onFechar: () => void; children: ReactNode; rodape: ReactNode }) {
  const tela = (
    <View style={{ position: (Platform.OS === "web" ? "fixed" : "absolute") as any, top: 0, left: 0, right: 0, bottom: 0, zIndex: 9000, justifyContent: "center", alignItems: "center" }}>
      <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.55)" }} onPress={onFechar} accessibilityLabel="Fechar" />
      <View style={{ width: "94%", maxWidth: 520, maxHeight: "90%", backgroundColor: Colors.bg3, borderRadius: 18, borderWidth: 1, borderColor: Colors.border2, overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.border }}>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: "700", color: Colors.ink }}>{titulo}</Text>
          <Pressable onPress={onFechar} hitSlop={10} accessibilityLabel="Fechar"><Text style={{ fontSize: 20, color: Colors.ink3 }}>×</Text></Pressable>
        </View>
        <ScrollView style={{ paddingHorizontal: 18 }} contentContainerStyle={{ paddingVertical: 12, gap: 4 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, padding: 14, borderTopWidth: 1, borderTopColor: Colors.border, flexWrap: "wrap" }}>{rodape}</View>
      </View>
    </View>
  );
  if (Platform.OS === "web") return <WebPortal active>{tela}</WebPortal>;
  return <Modal visible transparent animationType="fade" onRequestClose={onFechar}>{tela}</Modal>;
}

function Botao({ label, onPress, primario, disabled, testID }: { label: string; onPress: () => void; primario?: boolean; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: primario ? Colors.violet : "transparent", borderWidth: primario ? 0 : 1, borderColor: Colors.border2, opacity: disabled ? 0.5 : 1 }}
    >
      <Text style={{ fontSize: 13, fontWeight: "700", color: primario ? "#fff" : Colors.violet3 }}>{label}</Text>
    </Pressable>
  );
}

// ─── folha "Adicionar veículo" ──────────────────────────────
export function FolhaAdicionarVeiculo({ companyId, onFechar, onAdicionar }: {
  companyId: string; onFechar: () => void; onAdicionar: (a: AplicacaoDaFicha) => void;
}) {
  const qc = useQueryClient();
  const { data: catalogo, isLoading } = useQuery({
    queryKey: ["aplicacoes-catalogo", companyId],
    queryFn: () => aplicacoesApi.catalogo(companyId),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const [buscaM, setBuscaM] = useState("");
  const [montadora, setMontadora] = useState<{ id: string; nome: string } | null>(null);
  const [outra, setOutra] = useState(false);
  const [criando, setCriando] = useState(false);
  const [modelo, setModelo] = useState("");
  const [anoDe, setAnoDe] = useState("");
  const [anoAte, setAnoAte] = useState("");
  const [motores, setMotores] = useState<string[]>([]);
  const [motorNovo, setMotorNovo] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const montadoras = useMemo(() => {
    const q = chaveDoNome(buscaM);
    const lista = (catalogo?.montadoras || []);
    return q ? lista.filter((m) => m.chave.includes(q) || (m.apelidos || []).some((a) => a.includes(q))) : lista;
  }, [catalogo, buscaM]);
  const modelosDaMontadora = useMemo(
    () => (montadora ? (catalogo?.modelos || []).filter((m) => m.montadora_id === montadora.id) : []),
    [catalogo, montadora],
  );
  const chaveModelo = chaveDoNome(modelo);
  const modeloExistente = modelosDaMontadora.find((m) => m.chave === chaveModelo) || null;
  const sugestoes = chaveModelo && !modeloExistente ? modelosDaMontadora.filter((m) => m.chave.includes(chaveModelo)).slice(0, 6) : [];

  async function criarOutra() {
    const nome = buscaM.trim();
    if (!nome) return;
    setCriando(true);
    try {
      const r = await aplicacoesApi.criarMontadora(companyId, nome);
      qc.setQueryData<Catalogo>(["aplicacoes-catalogo", companyId], (c) => (c && !c.montadoras.some((m) => m.id === r.montadora.id)
        ? { ...c, montadoras: [...c.montadoras, r.montadora].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) } : c));
      setMontadora({ id: r.montadora.id, nome: r.montadora.nome });
      setOutra(false);
    } catch (e: any) {
      setErro(e?.message || "Não deu para criar a montadora agora.");
    } finally {
      setCriando(false);
    }
  }

  function lerAno(v: string): number | null | "erro" {
    const t = v.trim();
    if (!t) return null;
    if (!/^\d{4}$/.test(t) || Number(t) < 1900 || Number(t) > 2100) return "erro";
    return Number(t);
  }
  function montar(): AplicacaoDaFicha | null {
    if (!montadora) { setErro("Escolha a montadora."); return null; }
    const de = lerAno(anoDe);
    const ate = lerAno(anoAte);
    if (de === "erro" || ate === "erro") { setErro("Ano com 4 dígitos, como 2015."); return null; }
    if (de != null && ate != null && de > ate) { setErro("O \"Ano de\" não pode ser depois do \"Ano até\"."); return null; }
    const nomeModelo = modelo.trim();
    return {
      montadora,
      modelo: nomeModelo ? (modeloExistente ? { id: modeloExistente.id, nome: modeloExistente.nome } : { nome: nomeModelo }) : null,
      ano_de: de, ano_ate: ate,
      motores: [...motores].sort(),
      observacao: obs.trim() || null,
    };
  }
  function adicionar(eOutro: boolean) {
    const a = montar();
    if (!a) return;
    onAdicionar(a);
    if (!eOutro) { onFechar(); return; }
    setModelo(""); setAnoDe(""); setAnoAte(""); setMotores([]); setObs(""); setErro(null);
  }
  function addMotor() {
    const m = normalizarMotor(motorNovo);
    if (!m) { setErro("Motor como 1.0, 1.6 ou 2.0."); return; }
    if (!motores.includes(m)) setMotores([...motores, m]);
    setMotorNovo(""); setErro(null);
  }

  return (
    <Folha
      titulo="Adicionar veículo"
      onFechar={onFechar}
      rodape={(
        <>
          <Botao label="Cancelar" onPress={onFechar} />
          <Botao label="Adicionar e outro" onPress={() => adicionar(true)} disabled={!montadora} testID="aplic-adicionar-e-outro" />
          <Botao label="Adicionar" primario onPress={() => adicionar(false)} disabled={!montadora} testID="aplic-adicionar" />
        </>
      )}
    >
      <Campo label="Montadora">
        {montadora ? (
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Chip label={montadora.nome} active onRemove={() => setMontadora(null)} removeLabel="Trocar a montadora" />
          </View>
        ) : (
          <>
            <Entrada value={buscaM} onChangeText={(t: string) => { setBuscaM(t); setErro(null); }} placeholder={outra ? "Nome da montadora" : "Buscar montadora"} testID="aplic-busca-montadora" />
            {isLoading ? <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 6 }}>Carregando…</Text> : null}
            {outra ? (
              <View style={{ flexDirection: "row", gap: 6, marginTop: 8 }}>
                <MiniBtn label={criando ? "Criando…" : "Usar esta montadora"} onPress={criarOutra} disabled={criando || !buscaM.trim()} />
                <MiniBtn label="Voltar à lista" onPress={() => setOutra(false)} />
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                {montadoras.slice(0, 40).map((m) => (
                  <Chip key={m.id} label={m.nome} onPress={() => { setMontadora({ id: m.id, nome: m.nome }); setBuscaM(""); }} />
                ))}
                <Chip label="Outra montadora" dashed onPress={() => setOutra(true)} />
              </View>
            )}
          </>
        )}
      </Campo>
      <Campo label="Modelo" optional="opcional">
        <Entrada value={modelo} onChangeText={setModelo} placeholder="Ex.: Gol" maxLength={60} editable={!!montadora} testID="aplic-modelo" />
        {sugestoes.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
            {sugestoes.map((m) => <Chip key={m.id} label={m.nome} onPress={() => setModelo(m.nome)} />)}
          </View>
        ) : null}
        {chaveModelo && !modeloExistente && montadora ? (
          <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 6 }}>{`Novo modelo: “${modelo.trim()}”`}</Text>
        ) : null}
      </Campo>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Campo label="Ano de" style={{ flex: 1 }}>
          <Entrada value={anoDe} onChangeText={setAnoDe} placeholder="2009" keyboardType="number-pad" maxLength={4} testID="aplic-ano-de" />
        </Campo>
        <Campo label="Ano até" style={{ flex: 1 }}>
          <Entrada value={anoAte} onChangeText={setAnoAte} placeholder="2016" keyboardType="number-pad" maxLength={4} testID="aplic-ano-ate" />
        </Campo>
      </View>
      <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: -4, marginBottom: 6 }}>Deixe vazio se não tem limite</Text>
      <Campo label="Motor" optional="opcional">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          {MOTORES_COMUNS.map((m) => (
            <Chip key={m} label={m} active={motores.includes(m)} onPress={() => setMotores(motores.includes(m) ? motores.filter((x) => x !== m) : [...motores, m])} />
          ))}
          {motores.filter((m) => !MOTORES_COMUNS.includes(m)).map((m) => (
            <Chip key={m} label={m} active onRemove={() => setMotores(motores.filter((x) => x !== m))} />
          ))}
          <Entrada value={motorNovo} onChangeText={setMotorNovo} onSubmitEditing={addMotor} placeholder="2.4" style={{ width: 70 }} maxLength={5} />
          <MiniBtn label="+ motor" onPress={addMotor} disabled={!motorNovo.trim()} />
        </View>
      </Campo>
      <Campo label="Observação (versão, “com ABS”)" optional="opcional">
        <Entrada value={obs} onChangeText={setObs} maxLength={120} />
      </Campo>
      {erro ? <Text style={{ fontSize: 12, color: Colors.red, marginTop: 4 }} testID="aplic-erro">{erro}</Text> : null}
    </Folha>
  );
}

// ─── folha "Copiar de outra peça" ───────────────────────────
function FolhaCopiar({ companyId, productId, onFechar, onCopiar }: {
  companyId: string; productId: string | null; onFechar: () => void; onCopiar: (linhas: AplicacaoDaFicha[]) => void;
}) {
  const { products } = useProducts();
  const [busca, setBusca] = useState("");
  const [escolhida, setEscolhida] = useState<{ id: string; name: string } | null>(null);
  const achadas = useMemo(() => {
    const q = normalizeText(busca);
    if (!q) return [];
    return (products as any[])
      .filter((p) => String(p.id) !== String(productId) && p.unit !== "srv" && matchesQuery(buildProductHaystack(p), q))
      .slice(0, 8);
  }, [products, busca, productId]);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["aplicacoes-peca", companyId, escolhida?.id],
    queryFn: () => aplicacoesApi.ficha(companyId, escolhida!.id),
    enabled: !!escolhida,
    staleTime: 30_000,
    retry: 1,
  });
  const linhas = escolhida && data ? fichaDaPecaDoServidor(data).aplicacoes : [];
  const n = linhas.length;
  return (
    <Folha
      titulo="Copiar de outra peça"
      onFechar={onFechar}
      rodape={(
        <>
          <Botao label="Cancelar" onPress={onFechar} />
          <Botao
            label={n === 1 ? "Copiar 1 veículo" : `Copiar ${n} veículos`}
            primario
            disabled={n === 0}
            onPress={() => { onCopiar(linhas); onFechar(); }}
            testID="aplic-copiar-confirmar"
          />
        </>
      )}
    >
      {escolhida ? (
        <>
          <Chip label={escolhida.name} active onRemove={() => setEscolhida(null)} removeLabel="Escolher outra peça" />
          {isLoading ? <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 8 }}>Carregando…</Text> : null}
          {!isLoading && isError ? <Text style={{ fontSize: 12, color: Colors.red, marginTop: 8 }} testID="aplic-copiar-erro">Não deu para abrir os veículos desta peça agora.</Text> : null}
          {!isLoading && !isError && n === 0 ? <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 8 }}>Esta peça ainda não tem veículo ligado.</Text> : null}
          {linhas.map((a, i) => (
            <Text key={i} style={{ fontSize: 13, color: Colors.ink2, marginTop: 6 }}>
              {[a.montadora.nome, a.modelo?.nome, textoDosAnos(a), a.motores.length ? textoDosMotores(a.motores) : null].filter(Boolean).join(" · ")}
            </Text>
          ))}
        </>
      ) : (
        <>
          <Entrada value={busca} onChangeText={setBusca} placeholder="Buscar a peça pelo nome ou código" autoFocus testID="aplic-copiar-busca" />
          {achadas.map((p) => (
            <Pressable key={p.id} onPress={() => setEscolhida({ id: String(p.id), name: p.name })} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border }} accessibilityRole="button">
              <Text style={{ fontSize: 14, color: Colors.ink }}>{p.name}</Text>
              {p.brand || p.sku ? <Text style={{ fontSize: 12, color: Colors.ink3 }}>{[p.brand, p.sku ? "cód. " + p.sku : null].filter(Boolean).join(" · ")}</Text> : null}
            </Pressable>
          ))}
        </>
      )}
    </Folha>
  );
}

// ─── o card ─────────────────────────────────────────────────
type Props = {
  companyId: string;
  productId: string | null;
  qualquerCarro: boolean;
  aplicacoes: AplicacaoDaFicha[];
  onMudar: (m: { qualquer_carro?: boolean; aplicacoes?: AplicacaoDaFicha[] }) => void;
  soLeitura?: boolean;
  estado?: "pronto" | "carregando" | "erro";
  onTentarDeNovo?: () => void;
};

export function SecaoAplicacoes(p: Props) {
  const [folha, setFolha] = useState<"adicionar" | "copiar" | null>(null);
  const [confirmarQualquer, setConfirmarQualquer] = useState(false);
  const n = p.aplicacoes.length;
  const pode = !p.soLeitura && (p.estado || "pronto") === "pronto";

  function mudarQualquer(v: boolean) {
    if (!pode) return;
    if (v && n > 0) { setConfirmarQualquer(true); return; }
    p.onMudar({ qualquer_carro: v });
  }

  return (
    <Secao
      icon="truck"
      titulo={tituloDasAplicacoes(n, p.qualquerCarro)}
      selo={p.qualquerCarro || n > 0 ? { tom: "ok", texto: "preenchido" } : { tom: "rec", texto: "nenhum veículo" }}
    >
      {p.estado === "carregando" ? (
        <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 6 }}>Carregando os veículos…</Text>
      ) : p.estado === "erro" ? (
        <View style={{ marginTop: 6, gap: 8 }}>
          <Text style={{ fontSize: 12, color: Colors.ink3 }}>Não deu para abrir os veículos agora. O resto da peça salva normalmente.</Text>
          {p.onTentarDeNovo ? <MiniBtn label="Tentar de novo" onPress={p.onTentarDeNovo} /> : null}
        </View>
      ) : (
        <>
          {!p.qualquerCarro && n > 0 ? (
            <View style={{ marginTop: 6, borderWidth: 1, borderColor: Colors.border, borderRadius: 10, overflow: "hidden" }} testID="aplic-tabela">
              <View style={{ flexDirection: "row", paddingHorizontal: 10, paddingVertical: 6, backgroundColor: Colors.bg4 }}>
                {["Montadora", "Modelo", "Anos", "Motor"].map((h) => (
                  <Text key={h} style={{ flex: 1, fontSize: 11, fontWeight: "700", color: Colors.ink3 }}>{h}</Text>
                ))}
                <View style={{ width: 28 }} />
              </View>
              {p.aplicacoes.map((a, i) => (
                <View key={(a.id || "n") + i} style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.border }}>
                  <Text style={{ flex: 1, fontSize: 13, color: Colors.ink }} numberOfLines={1}>{a.montadora.nome}</Text>
                  <Text style={{ flex: 1, fontSize: 13, color: Colors.ink }} numberOfLines={1}>{a.modelo ? a.modelo.nome : "todos"}</Text>
                  <Text style={{ flex: 1, fontSize: 13, color: Colors.ink2 }} numberOfLines={1}>{textoDosAnos(a)}</Text>
                  <Text style={{ flex: 1, fontSize: 13, color: Colors.ink2 }} numberOfLines={1}>{textoDosMotores(a.motores)}</Text>
                  {pode ? (
                    <Pressable
                      onPress={() => p.onMudar({ aplicacoes: p.aplicacoes.filter((_, j) => j !== i) })}
                      hitSlop={8}
                      style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}
                      accessibilityLabel={"Tirar " + [a.montadora.nome, a.modelo?.nome].filter(Boolean).join(" ")}
                      testID={"aplic-tirar-" + i}
                    >
                      <Text style={{ fontSize: 16, color: Colors.ink3 }}>×</Text>
                    </Pressable>
                  ) : <View style={{ width: 28 }} />}
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 10 }}>
            {pode && !p.qualquerCarro ? <MiniBtn label="+ Adicionar veículo" onPress={() => setFolha("adicionar")} /> : null}
            {pode && !p.qualquerCarro ? <MiniBtn label="Copiar de outra peça" onPress={() => setFolha("copiar")} /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginLeft: "auto" }}>
              <Text style={{ fontSize: 13, color: Colors.ink2 }}>Serve em qualquer carro</Text>
              <Switch value={p.qualquerCarro} onValueChange={mudarQualquer} disabled={!pode} testID="aplic-qualquer" />
            </View>
          </View>
          <Text style={{ fontSize: 12, color: Colors.ink3, marginTop: 10 }}>{RODAPE_DAS_APLICACOES}</Text>
        </>
      )}
      {folha === "adicionar" ? (
        <FolhaAdicionarVeiculo
          companyId={p.companyId}
          onFechar={() => setFolha(null)}
          onAdicionar={(a) => {
            const r = copiarLinhas(p.aplicacoes, [a]);
            if (r.copiadas === 0) toast.info("Esse veículo já está na lista.");
            else p.onMudar({ aplicacoes: r.lista });
          }}
        />
      ) : null}
      {folha === "copiar" ? (
        <FolhaCopiar
          companyId={p.companyId}
          productId={p.productId}
          onFechar={() => setFolha(null)}
          onCopiar={(linhas) => {
            const r = copiarLinhas(p.aplicacoes, linhas);
            p.onMudar({ aplicacoes: r.lista });
            toast.success(textoDoCopiar(r.copiadas, r.jaTinha));
          }}
        />
      ) : null}
      <ConfirmDialog
        visible={confirmarQualquer}
        title="Serve em qualquer carro"
        message={`Marcar “serve em qualquer carro” tira ${n === 1 ? "o veículo" : `os ${n} veículos`} da lista. Continuar?`}
        confirmLabel="Continuar"
        destructive={false}
        onCancel={() => setConfirmarQualquer(false)}
        onConfirm={() => { setConfirmarQualquer(false); p.onMudar({ qualquer_carro: true, aplicacoes: [] }); }}
      />
    </Secao>
  );
}
