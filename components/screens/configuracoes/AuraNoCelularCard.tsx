// ============================================================
// AURA. — Configurações › Aplicativo (era "Aura no celular" até 12/10/2026:
// o app instalado funciona igual no computador, então o nome é só isso)
//
// Criado: 22/09/2026 (PWA Fase 1)
//
// A porta permanente para instalar a Aura como app. O card do Painel
// (fila de avisos) some depois de "Agora não" e só existe em tela de
// celular; este fica sempre aqui, para quem dispensou, para quem quer um
// segundo aparelho e para quem abriu no computador e precisa do endereço.
//
// Quatro estados, decididos por useInstalarApp():
//   instalado    → "Instalada neste celular" + aviso de pedido novo (no
//                  iPhone ele SÓ funciona com a Aura instalada, então é
//                  aqui que ele ganha destaque) + endereço p/ outro aparelho
//   podeInstalar → botão Instalar (convite nativo do Chrome)
//   ehIphone     → botão "Ver como instalar" (guia)
//   senão        → computador sem convite: só o endereço para abrir no celular
//
// O aviso de pedido reaproveita services/webPush.ts, o mesmo fluxo do
// sino (NotificationPrefs). Nada novo de push aqui.
// Mockup: docs/mockups/pwa-instalar-app.html, tela C.
//
// 22/09/2026 — ganhou a linha "Versão do app" (o botão Atualizar), FORA dos
// quatro estados acima: ela vale instalada ou não. No app instalado não
// existe barra de endereço, logo não existe F5 — sem este botão o lojista
// não tem como sair de um bundle velho. Tirei daqui o "Atualizações chegam
// sozinhas": elas chegam, mas só na próxima vez que o app abre de verdade,
// e prometer o que o botão existe para resolver é mentir na cara do usuário.
// ============================================================
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { useInstalarApp } from "@/hooks/useInstalarApp";
import { GuiaInstalarIphone } from "@/components/GuiaInstalarIphone";
import { Card, sh } from "@/components/screens/configuracoes/shared";
import { detalheDaAtualizacao, rotuloDaAtualizacao, useAtualizarApp } from "@/hooks/useAtualizarApp";
import { useAvisoDeCongelamento } from "@/hooks/useAvisoDeCongelamento";
import { ativarAviso, desativarAviso, estadoDoAviso, type EstadoDoAviso } from "@/services/webPush";
import { C, tx, alvo as alvoDeToque } from "./casca/cfgVisual";
import { Interruptor, LinhaAjuste } from "./casca/pecas";
import { Etiqueta } from "./casca/cfgUi";

// 29/11/2026 (Configurações em grupos, PR A): `semAviso` tira "Avisos no celular"
// do cartão: a linha vai para E-mails e avisos (LinhaDoAviso). Sem a prop, o
// cartão é o de hoje.
// `visual="novo"` (PR C, 29/11/2026): o mesmo cartão, nenhum estado perdido, nas linhas do bloco "Este aparelho"
// do quadro "Plano e conta": Aplicativo, Instalar em outro aparelho e Versão do app.
export function AuraNoCelularCard({ semAviso = false, visual }: { semAviso?: boolean; visual?: "novo" } = {}) {
  const { company } = useAuthStore();
  const { instalado, podeInstalar, ehIphone, instalar, enderecoDoPainel } = useInstalarApp();
  const [guiaAberto, setGuiaAberto] = useState(false);
  const [instalando, setInstalando] = useState(false);

  if (Platform.OS !== "web") return null;

  async function aoInstalar() {
    setInstalando(true);
    try {
      const r = await instalar();
      if (r === "aceito") toast.success("Aura instalada! Procure o ícone na tela inicial.");
      else if (r === "indisponivel") toast.error("O navegador não ofereceu a instalação agora. Tente de novo mais tarde.");
    } finally {
      setInstalando(false);
    }
  }

  if (visual === "novo") {
    return (
      <>
        {instalado ? (
          <>
            <LinhaAjuste ajuste="aplicativo-e-versao" titulo="Aplicativo" texto="Instalada neste aparelho. Você está usando a Aura pelo app." direita={<Etiqueta texto="Instalada" />} />
            <LinhaAjuste titulo="Instalar em outro aparelho" texto={"Abra " + enderecoDoPainel + " no outro aparelho, celular ou computador, e toque em Instalar."} />
          </>
        ) : podeInstalar || ehIphone ? (
          <>
            <LinhaAjuste
              ajuste="aplicativo-e-versao"
              titulo={ehIphone ? "Instalar a Aura no iPhone" : "Instalar a Aura neste aparelho"}
              texto={ehIphone
                ? "Ícone na tela inicial, tela cheia e avisos no celular, que no iPhone só funcionam assim."
                : "Abre em tela cheia, como app, e avisa quando entra pedido."}
              direita={(
                <Pressable
                  testID="app-instalar"
                  onPress={ehIphone ? () => setGuiaAberto(true) : aoInstalar}
                  disabled={instalando}
                  accessibilityRole="button"
                  style={({ hovered }: any) => ({ minHeight: alvoDeToque(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2, alignItems: "center", justifyContent: "center", opacity: instalando ? 0.6 : 1 })}
                >
                  <Text style={tx(13, C.ink, "600", { whiteSpace: "nowrap" })}>{ehIphone ? "Ver como instalar" : instalando ? "Abrindo..." : "Instalar"}</Text>
                </Pressable>
              )}
            />
            <GuiaInstalarIphone visible={guiaAberto} onClose={() => setGuiaAberto(false)} />
          </>
        ) : (
          <LinhaAjuste
            ajuste="aplicativo-e-versao"
            titulo="Instale a Aura como aplicativo"
            texto={"Abra " + enderecoDoPainel + " no Chrome ou no Edge, no celular ou no computador, e toque em Instalar. Ícone na tela inicial, tela cheia e avisos no celular."}
          />
        )}
        <LinhaDeAtualizacaoNova />
      </>
    );
  }

  const conteudo = instalado ? (
    <>
      <View style={s.linha}>
        <View style={[s.icone, s.iconeOk]}>
          <Icon name="check" size={20} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.titulo}>Instalada neste aparelho</Text>
          <Text style={s.descricao}>Você está usando a Aura pelo app.</Text>
        </View>
      </View>
      <View style={sh.fieldDivider} />
      {!semAviso && (
        <>
          <LinhaDoAviso companyId={company?.id} />
          <View style={sh.fieldDivider} />
        </>
      )}
      <View style={s.rowInfo}>
        <View style={{ flex: 1 }}>
          <Text style={s.rowTitulo}>Instalar em outro aparelho</Text>
          <Text style={s.rowDetalhe}>Abra {enderecoDoPainel} no outro aparelho, celular ou computador, e toque em Instalar.</Text>
        </View>
      </View>
    </>
  ) : podeInstalar || ehIphone ? (
    <>
      <View style={s.linha}>
        <View style={s.icone}>
          <Icon name="download" size={20} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.titulo}>{ehIphone ? "Instalar a Aura no iPhone" : "Instalar a Aura neste aparelho"}</Text>
          <Text style={s.descricao}>
            {ehIphone
              ? "Ícone na tela inicial, tela cheia e avisos no celular, que no iPhone só funcionam assim."
              : "Abre em tela cheia, como app, e avisa quando entra pedido."}
          </Text>
        </View>
      </View>
      <Pressable
        onPress={ehIphone ? () => setGuiaAberto(true) : aoInstalar}
        style={s.btn}
        disabled={instalando}
        accessibilityRole="button"
      >
        <Text style={s.btnTexto}>{ehIphone ? "Ver como instalar" : instalando ? "Abrindo..." : "Instalar"}</Text>
      </Pressable>
      <GuiaInstalarIphone visible={guiaAberto} onClose={() => setGuiaAberto(false)} />
    </>
  ) : (
    <View style={s.linha}>
      <View style={s.icone}>
        <Icon name="download" size={20} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.titulo}>Instale a Aura como aplicativo</Text>
        <Text style={s.descricao}>
          Abra <Text style={s.endereco}>{enderecoDoPainel}</Text> no Chrome ou no Edge, no celular ou no computador, e toque em Instalar.
          Ícone na tela inicial, tela cheia e avisos no celular.
        </Text>
      </View>
    </View>
  );

  return (
    <Card>
      {conteudo}
      <View style={sh.fieldDivider} />
      <LinhaDeAtualizacao />
    </Card>
  );
}

// ------------------------------------------------------------
// Versão do app: verifica e recarrega. Vale para a aba do navegador
// também, mas é no app instalado que ela é a ÚNICA saída — lá não tem
// barra de endereço, então não tem recarregar.
// ------------------------------------------------------------
function LinhaDeAtualizacao() {
  const { estado, atualizar, ocupado } = useAtualizarApp();
  // Só staff, e só dentro da janela de congelamento (docs/CONGELAMENTO.md).
  const aviso = useAvisoDeCongelamento();
  const emDia = estado === "atualizado" || estado === "pausada";

  return (
    <View style={s.rowInfo}>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitulo}>Versão do app</Text>
        <Text style={s.rowDetalhe}>{detalheDaAtualizacao(estado)}</Text>
        {aviso ? <Text style={s.rowDetalhe}>{aviso}</Text> : null}
      </View>
      <Pressable
        onPress={atualizar}
        disabled={ocupado}
        style={[s.pill, emDia ? s.pillOn : s.pillNeutro]}
        accessibilityRole="button"
        accessibilityLabel="Atualizar a Aura para a versão mais nova"
      >
        <Text style={[s.pillTexto, { color: emDia ? Colors.green : Colors.violet3 }]}>
          {rotuloDaAtualizacao(estado)}
        </Text>
      </Pressable>
    </View>
  );
}

/** A versão do app no desenho novo: a mesma lógica da LinhaDeAtualizacao (o botão recarrega o app). */
function LinhaDeAtualizacaoNova() {
  const { estado, atualizar, ocupado } = useAtualizarApp();
  const aviso = useAvisoDeCongelamento();
  const emDia = estado === "atualizado" || estado === "pausada";
  return (
    <LinhaAjuste
      titulo="Versão do app"
      texto={detalheDaAtualizacao(estado) + (aviso ? " " + aviso : "")}
      direita={(
        <Pressable
          testID="app-atualizar"
          onPress={atualizar}
          disabled={ocupado}
          accessibilityRole="button"
          accessibilityLabel="Atualizar a Aura para a versão mais nova"
          style={({ hovered }: any) => ({ minHeight: alvoDeToque(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: emDia ? C.ok : C.line2, backgroundColor: hovered ? C.sel : C.d2, alignItems: "center", justifyContent: "center", opacity: ocupado ? 0.7 : 1 })}
        >
          <Text style={tx(13, emDia ? C.ok : C.ink, "600", { whiteSpace: "nowrap" })}>{rotuloDaAtualizacao(estado)}</Text>
        </Pressable>
      )}
    />
  );
}

// ------------------------------------------------------------
// Avisos no celular: liga/desliga o Web Push desta empresa neste aparelho.
// Só aparece quando o navegador suporta. 04/11/2026: era "Aviso de pedido
// novo" (pedido da loja online); com venda, crediário e orçamento
// (Aura-backend #953) o nome diz o que chega.
// ------------------------------------------------------------
export function LinhaDoAviso({ companyId, visual }: { companyId?: string; visual?: "novo" }) {
  const [estado, setEstado] = useState<EstadoDoAviso | "carregando">("carregando");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    estadoDoAviso().then((e) => { if (vivo) setEstado(e); }).catch(() => { if (vivo) setEstado("indisponivel"); });
    return () => { vivo = false; };
  }, []);

  if (estado === "indisponivel" || estado === "carregando") return null;

  async function alternar() {
    if (!companyId) return;
    setOcupado(true);
    try {
      const novo = estado === "ativo" ? await desativarAviso(companyId) : await ativarAviso(companyId);
      setEstado(novo);
      if (novo === "ativo") toast.success("Avisos ligados neste aparelho.");
      else if (novo === "bloqueado") toast.error("O navegador bloqueou as notificações. Libere nas configurações do site.");
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível alterar o aviso agora.");
    } finally {
      setOcupado(false);
    }
  }

  const ligado = estado === "ativo";
  if (visual === "novo") {
    return (
      <LinhaAjuste
        ajuste="avisos-no-celular"
        semBorda
        titulo="Avisos ligados neste aparelho"
        texto={estado === "bloqueado"
          ? "Bloqueado pelo navegador. Libere as notificações do site para ligar."
          : "Venda, crediário, orçamento e pedido online. Chega mesmo com a Aura fechada. No iPhone, só funciona com a Aura instalada como aplicativo."}
        direita={estado === "bloqueado" ? (
          <Etiqueta texto="Bloqueado" desligado />
        ) : (
          <Interruptor testID="avisos-no-celular" label="Avisos neste aparelho" value={ligado} onValueChange={() => { if (!ocupado && companyId) alternar(); }} />
        )}
      />
    );
  }
  return (
    <View style={s.rowInfo}>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitulo}>Avisos no celular</Text>
        <Text style={s.rowDetalhe}>
          {estado === "bloqueado"
            ? "Bloqueado pelo navegador. Libere as notificações do site para ligar."
            : "Venda, crediário, orçamento e pedido online. Chega mesmo com a Aura fechada."}
        </Text>
      </View>
      {estado === "bloqueado" ? (
        <View style={[s.pill, s.pillOff]}><Text style={[s.pillTexto, { color: Colors.amber }]}>Bloqueado</Text></View>
      ) : (
        <Pressable onPress={alternar} disabled={ocupado || !companyId} style={[s.pill, ligado ? s.pillOn : s.pillOff]} accessibilityRole="button">
          <Text style={[s.pillTexto, { color: ligado ? Colors.green : Colors.amber }]}>
            {ocupado ? "..." : ligado ? "Ligado" : "Ligar"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 4 },
  icone: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: Colors.violet },
  iconeOk: { backgroundColor: Colors.green },
  titulo: { fontSize: 14, fontWeight: "700", color: Colors.ink, lineHeight: 18 },
  descricao: { fontSize: 12, color: Colors.ink2, lineHeight: 17, marginTop: 3 },
  endereco: { color: Colors.violet3, fontWeight: "700" },
  btn: { alignSelf: "flex-start", backgroundColor: Colors.violet, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14, marginTop: 10 },
  btnTexto: { color: "#fff", fontSize: 13, fontWeight: "700" },
  rowInfo: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
  rowTitulo: { fontSize: 13, fontWeight: "600", color: Colors.ink },
  rowDetalhe: { fontSize: 11.5, color: Colors.ink3, marginTop: 2, lineHeight: 15 },
  pill: { borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10, borderWidth: 1 },
  pillOn: { backgroundColor: Colors.greenD, borderColor: Colors.green + "55" },
  pillOff: { backgroundColor: Colors.amberD, borderColor: Colors.amber + "55" },
  pillNeutro: { backgroundColor: Colors.bg3, borderColor: Colors.border2 },
  pillTexto: { fontSize: 11, fontWeight: "700" },
});

export default AuraNoCelularCard;
