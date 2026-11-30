// ============================================================
// Configurações: a loja que se está ajustando (topo do menu, PR A)
//
// Com 2 ou mais lojas: abre a lista; escolher uma troca de loja (switchCompany
// do store) e volta ao grupo em que a pessoa estava, pelo mesmo
// sessionStorage aura_post_switch_redirect que o reloadAfterSwitch lê. Com 1
// loja: só mostra a loja, sem seta. Visão consolidada: "Todas as lojas".
// ============================================================
import React, { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { C, WEB, estiloMeta, tx, superficie } from "./cfgVisual";
import { IconeCfg } from "./cfgUi";
import { ICONES_EXTRAS } from "./grupos";
import { useCasca } from "./cascaContext";
import { trocarDeLoja } from "./trocarDeLoja";

export function siglaDaLoja(nome: string): string {
  // Só letras e números: "[ENSAIO] Loja 03" é EL, não "[L".
  const partes = (String(nome || "").match(/[\p{L}\p{N}]+/gu) || []) as string[];
  if (partes.length === 0) return "A";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[1][0]).toUpperCase();
}

function Logo({ sigla, tamanho = 40, consolidado }: { sigla: string; tamanho?: number; consolidado?: boolean }) {
  const grad = consolidado ? "linear-gradient(150deg,#e9e3ff,#a78bfa)" : "linear-gradient(150deg,#fde68a,#f59e0b)";
  return (
    <View style={[{ width: tamanho, height: tamanho, borderRadius: tamanho >= 56 ? 18 : tamanho <= 36 ? 11 : 12, alignItems: "center", justifyContent: "center", backgroundColor: consolidado ? "#c4b5fd" : "#f59e0b" }, WEB ? ({ backgroundImage: grad } as any) : null]}>
      <Text style={tx(tamanho <= 36 ? 13 : 15, "#1b1338", "800")}>{sigla}</Text>
    </View>
  );
}

export function TrocaDeLoja({ celular }: { celular?: boolean }) {
  const { company, availableCompanies, consolidatedView, switchCompany } = useAuthStore() as any;
  const { nomeDaLoja, rotaAtual } = useCasca();
  const [aberto, setAberto] = useState(false);
  const lojas: any[] = availableCompanies || [];
  const varias = lojas.length > 1;
  const nome = consolidatedView ? "Todas as lojas" : nomeDaLoja;
  const sub = consolidatedView ? lojas.length + " lojas · trocar" : varias ? "Trocar de loja" : "Loja atual";
  const sigla = consolidatedView ? String(lojas.length || 1) : siglaDaLoja(nome);
  const tam = celular ? 36 : 40;

  function escolher(id: string) {
    setAberto(false);
    if (!consolidatedView && company?.id === id) return;
    trocarDeLoja(switchCompany, id, rotaAtual);
  }

  const corpo = (
    <>
      <Logo sigla={sigla} tamanho={tam} consolidado={!!consolidatedView} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={tx(celular ? 14.5 : 15, C.ink, "700", { lineHeight: 19 })}>{nome}</Text>
        <Text numberOfLines={1} style={tx(celular ? 12 : 12.5, C.ink3, "400", { lineHeight: 16 })}>{sub}</Text>
      </View>
      {varias ? <IconeCfg prim={ICONES_EXTRAS.baixo} size={16} cor={C.ink} espessura={2} /> : null}
    </>
  );
  const caixa: any = { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, width: "100%", minHeight: 56 };

  return (
    <View style={{ gap: 6 }}>
      {varias ? (
        <Pressable
          testID="cfg-troca-de-loja"
          accessibilityRole="button"
          accessibilityLabel={"Loja que você está ajustando: " + nome + ". Trocar de loja"}
          {...({ "aria-expanded": aberto } as any)}
          onPress={() => setAberto(!aberto)}
          style={caixa}
        >
          {corpo}
        </Pressable>
      ) : (
        <View testID="cfg-loja-atual" accessibilityLabel={"Loja que você está ajustando: " + nome} style={caixa}>{corpo}</View>
      )}
      {varias && aberto ? (
        <View testID="cfg-lista-de-lojas" style={[superficie("solid", 18), { padding: 6, gap: 2 }]}>
          <Text style={[estiloMeta(11), { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4 }]}>Suas lojas</Text>
          {lojas.map((l) => {
            const atual = !consolidatedView && l.id === company?.id;
            const n = nomeDaLojaDe(l) || "Empresa";
            return (
              <Pressable
                key={l.id}
                testID={"cfg-loja-" + l.id}
                accessibilityRole="button"
                accessibilityState={{ selected: atual }}
                onPress={() => escolher(l.id)}
                style={({ hovered }: any) => [{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 10, borderRadius: 12, backgroundColor: atual ? C.sel : hovered ? C.d2 : "transparent" }]}
              >
                <Logo sigla={siglaDaLoja(n)} tamanho={32} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={tx(14, C.ink, "650")}>{n}</Text>
                  <Text numberOfLines={1} style={tx(12, C.ink3)}>{l.is_primary ? "Empresa principal" : "Empresa secundária"}</Text>
                </View>
                {atual ? <Text style={tx(12, C.ok, "600")}>Atual</Text> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
