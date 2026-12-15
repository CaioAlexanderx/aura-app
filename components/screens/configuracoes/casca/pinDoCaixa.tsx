// ============================================================
// Configurações › Aparelhos › PIN do Caixa (ap-33, 14/12/2026)
//
// No app para PC, quem vai vender toca no próprio nome e digita um PIN de 4
// números (mockup v2 aprovado, "Aparelhos e PIN"; decisão do Caio: 4 dígitos).
// Aqui cada vendedora define o seu; o dono (ou um admin) define e apaga o de
// qualquer uma, porque a maioria das vendedoras não tem login no painel.
//
// Só aparece no app para PC (ehDesktop) e numa loja (no consolidado, o PIN é
// de cada loja: o bloco pede para escolher). Definir precisa de internet; o
// PIN desce para o computador na próxima sincronização (a tela pede uma
// rodada do motor na hora).
//
// O PIN troca quem está vendendo no balcão. Não é senha da conta.
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { ehDesktop } from "@/lib/desktop";
import { pedirSincronizacao } from "@/lib/offline/motor";
import { diaEMesSP } from "@/lib/offline/licencaLocal";
import { pinApi, mensagemDoPin, type ListaDePins, type VendedoraDoPin } from "@/services/pinApi";
import { AVISO_CFG as AVISO, C, MONO, WEB, alvo, tx } from "./cfgVisual";
import { BlocoSolido } from "./pecas";

const SO_NUMEROS = (s: string) => String(s || "").replace(/\D/g, "").slice(0, 4);

function Botao({ children, onPress, forte, aviso, testID, desligado }: {
  children: string; onPress: () => void; forte?: boolean; aviso?: boolean; testID?: string; desligado?: boolean;
}) {
  return (
    <Pressable
      onPress={desligado ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desligado }}
      testID={testID}
      style={({ hovered }: any) => ({
        minHeight: alvo(36), paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center",
        opacity: desligado ? 0.55 : 1,
        ...(forte
          ? { backgroundColor: "#7c3aed", ...(WEB ? { backgroundImage: "linear-gradient(135deg,#8b5cf6,#7c3aed 45%,#6d28d9)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.4),0 8px 20px rgba(124,58,237,.3)" } : null) }
          : { borderWidth: 1, borderColor: aviso ? AVISO.linha : C.line2, backgroundColor: hovered ? (aviso ? AVISO.fundo : C.sel) : C.d2 }),
      })}
    >
      <Text style={tx(13, forte ? "#fff" : aviso ? AVISO.tinta : C.ink, "600", { whiteSpace: "nowrap" })}>{children}</Text>
    </Pressable>
  );
}

function CampoDoPin({ rotulo, valor, onChange, testID, autoFocus, onEnviar }: {
  rotulo: string; valor: string; onChange: (v: string) => void; testID: string; autoFocus?: boolean; onEnviar?: () => void;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: C.ink3, lineHeight: 15 }}>{rotulo}</Text>
      <TextInput
        testID={testID}
        accessibilityLabel={rotulo}
        value={valor}
        onChangeText={(t) => onChange(SO_NUMEROS(t))}
        onSubmitEditing={onEnviar}
        secureTextEntry
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={4}
        style={{
          width: 120, height: alvo(40), borderRadius: 12, borderWidth: 1, borderColor: C.fldb, backgroundColor: C.fld,
          paddingHorizontal: 12, fontFamily: MONO, fontSize: 20, letterSpacing: 8, color: C.ink,
        } as any}
      />
    </View>
  );
}

function LinhaDaVendedora({ v, companyId, aoMudar }: { v: VendedoraDoPin; companyId: string; aoMudar: () => void }) {
  const [editando, setEditando] = useState(false);
  const [pin, setPin] = useState("");
  const [repete, setRepete] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [perguntaApagar, setPerguntaApagar] = useState(false);

  const fechar = () => { setEditando(false); setPin(""); setRepete(""); setErro(null); };

  async function salvar() {
    if (salvando) return;
    if (pin.length !== 4) { setErro("O PIN tem de ter 4 números."); return; }
    if (repete !== pin) { setErro("Os dois PINs não são iguais."); return; }
    setSalvando(true); setErro(null);
    try {
      await pinApi.definir(companyId, v.employee_id, pin);
      fechar();
      pedirSincronizacao();
      aoMudar();
    } catch (e) {
      setErro(mensagemDoPin(e));
    } finally {
      setSalvando(false);
    }
  }

  async function apagar() {
    if (salvando) return;
    setSalvando(true); setErro(null);
    try {
      await pinApi.apagar(companyId, v.employee_id);
      setPerguntaApagar(false);
      pedirSincronizacao();
      aoMudar();
    } catch (e) {
      setErro(mensagemDoPin(e));
    } finally {
      setSalvando(false);
    }
  }

  const id = v.employee_id;
  return (
    <View testID={"pin-vendedora-" + id} style={{ paddingVertical: 12, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: C.line, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", minWidth: 0 }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Text style={tx(15, C.ink, "700")}>{v.nome}</Text>
            {v.eu ? <View style={{ height: 22, paddingHorizontal: 9, borderRadius: 999, justifyContent: "center", backgroundColor: C.chip }}><Text style={tx(12, C.chipt, "600")}>Você</Text></View> : null}
          </View>
          <Text testID={"pin-situacao-" + id} style={tx(13, v.tem_pin ? C.ok : C.ink3, "500")}>
            {v.tem_pin ? "PIN definido" + (v.pin_definido_em ? " em " + diaEMesSP(v.pin_definido_em) : "") : "Sem PIN"}
          </Text>
        </View>
        {v.pode_mexer && !editando && !perguntaApagar ? (
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Botao onPress={() => { setEditando(true); setErro(null); }} testID={"pin-definir-" + id}>{v.tem_pin ? "Trocar PIN" : "Definir PIN"}</Botao>
            {v.tem_pin ? <Botao aviso onPress={() => { setPerguntaApagar(true); setErro(null); }} testID={"pin-apagar-" + id}>Apagar</Botao> : null}
          </View>
        ) : null}
      </View>

      {editando ? (
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
          <CampoDoPin rotulo="PIN de 4 números" valor={pin} onChange={setPin} testID={"pin-campo-" + id} autoFocus />
          <CampoDoPin rotulo="Repita o PIN" valor={repete} onChange={setRepete} testID={"pin-repete-" + id} onEnviar={() => void salvar()} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Botao onPress={fechar} testID={"pin-cancelar-" + id}>Cancelar</Botao>
            <Botao forte desligado={salvando} onPress={() => void salvar()} testID={"pin-salvar-" + id}>{salvando ? "Salvando…" : "Salvar PIN"}</Botao>
          </View>
        </View>
      ) : null}

      {perguntaApagar ? (
        <View role="group" aria-label="Confirmar" style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", padding: 12, borderRadius: 14, borderWidth: 1, borderColor: AVISO.borda, backgroundColor: AVISO.fundo }}>
          <Text style={tx(13.5, AVISO.tinta, "400", { flexGrow: 1, flexShrink: 1, flexBasis: 220, lineHeight: 20 })}>
            <Text style={{ color: AVISO.forte, fontWeight: "600" }}>{"Apagar o PIN de " + v.nome + "?"}</Text>
            {" Ela não entra mais no Caixa do computador por PIN até definir outro."}
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Botao onPress={() => setPerguntaApagar(false)} testID={"pin-manter-" + id}>Manter</Botao>
            <Botao aviso desligado={salvando} onPress={() => void apagar()} testID={"pin-sim-apagar-" + id}>{salvando ? "Apagando…" : "Sim, apagar"}</Botao>
          </View>
        </View>
      ) : null}

      {erro ? <Text role="alert" testID={"pin-erro-" + id} style={tx(13, C.erro, "600")}>{erro}</Text> : null}
    </View>
  );
}

export function BlocoPinDoCaixa() {
  const company = useAuthStore((s: any) => s.company);
  const consolidado = !!useAuthStore((s: any) => s.consolidatedView);
  const companyId: string | null = company?.id ? String(company.id) : null;
  const [lista, setLista] = useState<ListaDePins | null>(null);
  const [falhou, setFalhou] = useState(false);
  const vivo = useRef(true);

  const carregar = useCallback(async () => {
    if (!companyId || consolidado || !ehDesktop()) return;
    try {
      const r = await pinApi.listar(companyId);
      if (vivo.current) { setLista(r); setFalhou(false); }
    } catch {
      if (vivo.current) setFalhou(true);
    }
  }, [companyId, consolidado]);

  useEffect(() => {
    vivo.current = true;
    void carregar();
    return () => { vivo.current = false; };
  }, [carregar]);

  // Só no app para PC: no navegador e no celular a tela fica como era.
  if (!ehDesktop()) return null;

  let miolo: React.ReactNode;
  if (consolidado || !companyId) {
    miolo = <Text style={tx(14, C.ink2, "400", { lineHeight: 21 })}>O PIN é de cada loja. Escolha uma loja no topo para definir os PINs dela.</Text>;
  } else if (falhou) {
    miolo = <Text testID="pin-falhou" style={tx(14, C.ink2)}>Não deu para carregar as vendedoras agora. Confira a internet.</Text>;
  } else if (!lista) {
    miolo = <Text style={tx(14, C.ink3)}>Carregando…</Text>;
  } else if (!lista.pronto) {
    miolo = <Text testID="pin-nao-pronto" style={tx(14, C.ink2)}>O PIN do Caixa ainda não está pronto no servidor.</Text>;
  } else if (lista.vendedoras.length === 0) {
    miolo = <Text testID="pin-vazio" style={tx(14, C.ink2, "400", { lineHeight: 21 })}>Nenhuma vendedora cadastrada. Cadastre a equipe em Pessoas para cada uma ter o seu PIN.</Text>;
  } else {
    const ordem = [...lista.vendedoras].sort((a, b) => Number(b.eu) - Number(a.eu) || a.nome.localeCompare(b.nome, "pt-BR"));
    miolo = (
      <View>
        {ordem.map((v) => <LinhaDaVendedora key={v.employee_id} v={v} companyId={companyId} aoMudar={() => void carregar()} />)}
        {!lista.pode_gerir ? <Text style={tx(13, C.ink3, "400", { paddingTop: 10, lineHeight: 19 })}>Você define só o seu PIN. O dono da loja define o das outras vendedoras.</Text> : null}
      </View>
    );
  }

  return (
    <BlocoSolido
      id="pin-do-caixa"
      titulo="PIN do Caixa"
      sub="Neste computador, quem vai vender toca no nome e digita um PIN de 4 números, mesmo sem internet. Não é a senha da conta."
    >
      <View testID="pin-do-caixa" style={{ paddingHorizontal: 20, paddingBottom: 16, paddingTop: 4 }}>{miolo}</View>
    </BlocoSolido>
  );
}
