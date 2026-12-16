// ============================================================
// AURA. — Operador do Caixa e licença offline, no app para PC (ap-33, 14/12/2026)
//
// Mockup v2 aprovado ("Caixa offline", parte 3 · Aparelhos e PIN, e os
// estados da faixa da parte 1), no visual Vidro das Configurações.
//
//   - Faixa da licença: a partir do 3º dia sem renovar, "3 dias sem internet.
//     Conecte em até 4 dias..."; vencida, diz que sem internet o Caixa não
//     registra vendas (com internet tudo segue normal). Lida do banco local.
//   - Operador: "Vendendo: Ana · Trocar". Trocar abre o teclado do PIN
//     ("Quem vai vender"): toca no nome, digita 4 números. Confere no próprio
//     computador (lib/offline/pinLocal.ts), sem internet.
//   - A operadora vira a vendedora de cada venda nova (o Caixa limpa a
//     vendedora no fim da venda; aqui ela volta sozinha com o carrinho vazio).
//   - Lista de vendedoras do Caixa (ap-33, 16/12/2026): no PC, escolher na
//     lista uma vendedora que tem PIN abre o mesmo teclado e só escolhe com o
//     PIN certo (useEscolhaComPin). Sem PIN, escolhe como antes.
//
// Fora do app para PC (navegador, celular) não desenha nada.
// ============================================================
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { ehDesktop } from "@/lib/desktop";
import { useAuthStore } from "@/stores/auth";
import { abrirBancoDoDesktop } from "@/lib/offline/bancoDoDesktop";
import type { AdaptadorDoBanco } from "@/lib/offline/adaptador";
import {
  criarTravaDoPin, definirOperadorAtual, entrarComPin, iniciais, lerOperadorAtual, operadoresDoComputador,
  type OperadorLocal,
} from "@/lib/offline/pinLocal";
import { diaEMesSP, lerExpiraDaLicenca, situacaoDaLicencaLocal, textoDaLicenca, type SituacaoDaLicencaLocal } from "@/lib/offline/licencaLocal";
import { useWaFontes } from "@/components/whatsapp/waVisual";
import { AVISO_CFG as AVISO, C, ESCURO, ESTILO_PONTO, WEB, estiloMeta, estiloTitulo, superficie, tx } from "@/components/screens/configuracoes/casca/cfgVisual";

const BOTAO_VIOLETA: any = {
  backgroundColor: "#7c3aed",
  ...(WEB ? { backgroundImage: "linear-gradient(135deg,#8b5cf6,#7c3aed 45%,#6d28d9)", boxShadow: "0 0 0 1.5px rgba(236,228,255,.6),inset 0 1px 0 rgba(255,255,255,.45),0 12px 28px rgba(60,20,140,.45)" } : null),
};
// Vermelho do aviso de licença (mockup: faixa "3 dias sem internet").
const RUIM = ESCURO
  ? { tinta: "#ff9b9b", fundo: "rgba(255,120,120,.12)", linha: "rgba(255,155,155,.4)" }
  : { tinta: "#b42318", fundo: "rgba(180,35,24,.08)", linha: "rgba(180,35,24,.35)" };

type Operador = { id: string; nome: string };

// Uma trava só para o balcão: os erros do "Trocar" e os da lista de
// vendedoras contam juntos (alternar entre os dois não zera a contagem).
const travaDoBalcao = criarTravaDoPin();

async function conferirNoBalcao(
  db: AdaptadorDoBanco | null, op: OperadorLocal, pin: string, soConferir = false,
): Promise<{ ok: boolean; mensagem?: string; operador?: Operador }> {
  if (!db) return { ok: false, mensagem: "O banco deste computador não abriu." };
  const r = await entrarComPin(db, op, pin, travaDoBalcao, { soConferir });
  if (r.ok) return { ok: true, operador: r.operador };
  if (r.motivo === "TRAVADO") {
    const s = Math.max(1, Math.ceil((r.liberaEm - Date.now()) / 1000));
    return { ok: false, mensagem: "Muitas tentativas. Espere " + s + " s." };
  }
  if (r.motivo === "PIN_ERRADO") return { ok: false, mensagem: r.restam === 1 ? "PIN errado. Mais 1 tentativa." : "PIN errado." };
  if (r.motivo === "SEM_APARELHO") return { ok: false, mensagem: "Este computador ainda não foi cadastrado. Conecte à internet." };
  return { ok: false, mensagem: "Essa vendedora não tem PIN." };
}

export type PropsDoOperador = {
  /** A vendedora escolhida na venda atual (employee_id), ou null. */
  vendedoraDaVenda: string | null;
  carrinhoVazio: boolean;
  /** O Caixa põe a operadora como vendedora da venda. */
  aoTrocar: (op: Operador) => void;
  /** Saiu do Caixa: o Caixa tira a operadora da venda em aberto. */
  aoSair?: (op: Operador) => void;
};

function useDadosDoComputador() {
  const [ops, setOps] = useState<OperadorLocal[]>([]);
  const [atual, setAtual] = useState<Operador | null>(null);
  const [licenca, setLicenca] = useState<SituacaoDaLicencaLocal | null>(null);
  // Loja da cópia local (meta company_id): só vale para a loja ativa.
  const [lojaDaCopia, setLojaDaCopia] = useState<string | null | undefined>(undefined);
  const db = useRef(ehDesktop() ? abrirBancoDoDesktop() : null).current;

  const recarregar = useCallback(async () => {
    if (!db) return;
    try {
      const [o, a, e, loja] = await Promise.all([
        operadoresDoComputador(db), lerOperadorAtual(db), lerExpiraDaLicenca(db),
        db.um<{ valor: string | null }>("SELECT valor FROM meta WHERE chave = 'company_id'", []),
      ]);
      setLojaDaCopia(loja ? loja.valor : null);
      setOps(o);
      setAtual(a ? { id: a.id, nome: a.nome } : null);
      setLicenca(situacaoDaLicencaLocal(e));
    } catch { /* banco ainda não abriu: tenta na próxima volta */ }
  }, [db]);

  useEffect(() => {
    if (!db) return;
    void recarregar();
    // A licença muda de dia e o PIN desce pela sincronização: relê a cada minuto.
    const t = setInterval(() => { void recarregar(); }, 60_000);
    return () => clearInterval(t);
  }, [db, recarregar]);

  return { db, ops, atual, setAtual, licenca, recarregar, lojaDaCopia };
}

export function FaixaDaLicenca({ licenca }: { licenca: SituacaoDaLicencaLocal | null }) {
  const t = licenca ? textoDaLicenca(licenca) : null;
  if (!licenca || !t) return null;
  const vencida = licenca.tipo === "vencida";
  return (
    <View
      testID={"faixa-licenca-" + licenca.tipo}
      role={vencida ? "alert" : "status"}
      style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: RUIM.linha, backgroundColor: RUIM.fundo, marginBottom: 8 }}
    >
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: RUIM.tinta }} />
      <Text style={tx(14, RUIM.tinta, "400", { flexShrink: 1, lineHeight: 20 })}>
        <Text style={{ fontWeight: "700" }}>{t.titulo}</Text>{" " + t.detalhe}
      </Text>
    </View>
  );
}

function LinhaDaLicenca({ licenca }: { licenca: SituacaoDaLicencaLocal | null }) {
  if (!licenca || licenca.tipo === "sem") return <Text style={estiloMeta(11)}>Este computador ainda não falou com o servidor</Text>;
  const cor = licenca.tipo === "ok" ? C.ok : licenca.tipo === "aviso" ? AVISO.tinta : RUIM.tinta;
  const texto = licenca.tipo === "vencida"
    ? "Venceu em " + diaEMesSP(licenca.expiraEm) + " · conecte para vender sem internet"
    : "Vende sem internet até " + diaEMesSP(licenca.expiraEm);
  return <Text testID="pin-licenca" style={{ ...estiloMeta(11), color: cor }}>{texto}</Text>;
}

const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "limpar", "0", "apagar"];

/** O teclado do PIN ("Quem vai vender"), em modal. */
export function TecladoDoPin({ aberto, ops, atualId, licenca, aoEntrar, aoFechar, aoSemOperador, conferir }: {
  aberto: boolean;
  ops: OperadorLocal[];
  atualId: string | null;
  licenca: SituacaoDaLicencaLocal | null;
  aoEntrar: (op: Operador) => void;
  aoFechar: () => void;
  aoSemOperador: () => void;
  conferir: (op: OperadorLocal, pin: string) => Promise<{ ok: boolean; mensagem?: string; operador?: Operador }>;
}) {
  const comPin = ops.filter((o) => o.temPin);
  const semPin = ops.filter((o) => !o.temPin);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [digitos, setDigitos] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    const inicial = comPin.find((o) => o.id === atualId) ? atualId : comPin.length === 1 ? comPin[0].id : null;
    setEscolhida(inicial); setDigitos(""); setMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  const op = comPin.find((o) => o.id === escolhida) || null;

  const tentar = useCallback(async (pin: string) => {
    if (!op) return;
    setConferindo(true);
    const r = await conferir(op, pin);
    setConferindo(false);
    setDigitos("");
    if (r.ok && r.operador) aoEntrar(r.operador);
    else setMsg(r.mensagem || "PIN errado.");
  }, [op, conferir, aoEntrar]);

  const tecla = useCallback((k: string) => {
    if (conferindo) return;
    if (!op) { setMsg("Toque no seu nome primeiro."); return; }
    setMsg(null);
    if (k === "limpar") { setDigitos(""); return; }
    if (k === "apagar") { setDigitos((d) => d.slice(0, -1)); return; }
    // Sem efeito dentro do setState (o StrictMode roda o updater duas vezes).
    if (digitos.length >= 4) return;
    const novo = digitos + k;
    setDigitos(novo);
    if (novo.length === 4) void tentar(novo);
  }, [conferindo, op, tentar, digitos]);

  // Teclado físico: números, Backspace, Delete e Esc.
  useEffect(() => {
    if (!aberto || !WEB || typeof window === "undefined") return;
    const ao = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); tecla(e.key); }
      else if (e.key === "Backspace") { e.preventDefault(); tecla("apagar"); }
      else if (e.key === "Delete") { e.preventDefault(); tecla("limpar"); }
      else if (e.key === "Escape") { e.preventDefault(); aoFechar(); }
    };
    window.addEventListener("keydown", ao);
    return () => window.removeEventListener("keydown", ao);
  }, [aberto, tecla, aoFechar]);

  return (
    <Modal visible={aberto} transparent animationType="fade" onRequestClose={aoFechar}>
      <Pressable
        onPress={aoFechar}
        accessibilityLabel="Fechar"
        style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20, backgroundColor: ESCURO ? "rgba(4,2,15,.72)" : "rgba(24,23,43,.38)" }}
      >
        <Pressable
          onPress={() => undefined}
          testID="pin-teclado"
          accessibilityViewIsModal
          {...({ role: "dialog", "aria-modal": true, "aria-label": "Quem vai vender" } as any)}
          style={[superficie("glass", 26), { width: "100%", maxWidth: 400, alignItems: "center", gap: 16, paddingVertical: 24, paddingHorizontal: 18 } as any]}
        >
          <Text accessibilityRole="header" style={estiloTitulo(26)}>Quem vai vender<Text style={ESTILO_PONTO}>.</Text></Text>

          {comPin.length === 0 ? (
            <Text testID="pin-ninguem" style={tx(14, C.ink2, "400", { textAlign: "center", lineHeight: 21 })}>
              Nenhuma vendedora tem PIN neste computador ainda. Defina em Configurações › Aparelhos › PIN do Caixa (com internet).
            </Text>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 14 }} role="radiogroup" aria-label="Vendedora">
              {comPin.map((o) => {
                const on = o.id === escolhida;
                return (
                  <Pressable
                    key={o.id}
                    testID={"pin-quem-" + o.id}
                    onPress={() => { setEscolhida(o.id); setDigitos(""); setMsg(null); }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={o.nome}
                    style={{ alignItems: "center", gap: 6, width: 72 }}
                  >
                    <View style={[{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" }, on ? { ...BOTAO_VIOLETA, ...(WEB ? { boxShadow: "0 0 0 3px rgba(154,108,247,.4)" } : null) } : { backgroundColor: C.d2, borderWidth: 1, borderColor: C.gb }]}>
                      <Text style={tx(15, on ? "#fff" : C.ink, "700")}>{iniciais(o.nome)}</Text>
                    </View>
                    <Text numberOfLines={1} style={tx(13, on ? C.ink : C.ink3, on ? "600" : "400")}>{o.nome.split(" ")[0]}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <View style={{ flexDirection: "row", gap: 12 }} accessibilityLabel={digitos.length + " de 4 dígitos"} testID="pin-pontos">
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: i < digitos.length ? C.ink : C.ink3, backgroundColor: i < digitos.length ? C.ink : "transparent" }} />
            ))}
          </View>

          <View style={{ minHeight: 20 }}>
            {conferindo ? <Text style={tx(13, C.ink3)}>Conferindo…</Text>
              : msg ? <Text role="alert" testID="pin-msg" style={tx(13, RUIM.tinta, "600", { textAlign: "center" })}>{msg}</Text>
              : null}
          </View>

          <View style={{ width: 212, flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {TECLAS.map((k) => {
              const especial = k === "limpar" || k === "apagar";
              return (
                <Pressable
                  key={k}
                  testID={"pin-tecla-" + k}
                  onPress={() => tecla(k)}
                  accessibilityRole="button"
                  accessibilityLabel={k === "limpar" ? "Limpar" : k === "apagar" ? "Apagar" : k}
                  style={({ hovered, pressed }: any) => ({
                    width: 64, height: 56, borderRadius: 16, alignItems: "center", justifyContent: "center",
                    borderWidth: 1, borderColor: C.gb, backgroundColor: pressed || hovered ? C.sel : C.d2,
                  })}
                >
                  <Text style={especial ? tx(13, C.ink3, "500") : tx(20, C.ink, "600")}>{k === "limpar" ? "Limpar" : k === "apagar" ? "Apagar" : k}</Text>
                </Pressable>
              );
            })}
          </View>

          <LinhaDaLicenca licenca={licenca} />

          {semPin.length > 0 && comPin.length > 0 ? (
            <Text style={tx(12.5, C.ink3, "400", { textAlign: "center", lineHeight: 18 })}>
              {"Sem PIN: " + semPin.map((o) => o.nome.split(" ")[0]).join(", ") + ". Defina em Configurações › Aparelhos."}
            </Text>
          ) : null}

          <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap", justifyContent: "center" }}>
            {atualId ? (
              <Pressable onPress={aoSemOperador} testID="pin-sem-operador" accessibilityRole="button" style={{ minHeight: 32, justifyContent: "center" }}>
                <Text style={tx(13.5, C.acc, "600")}>Sair do Caixa</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={aoFechar} testID="pin-fechar" accessibilityRole="button" style={{ minHeight: 32, justifyContent: "center" }}>
              <Text style={tx(13.5, C.acc, "600")}>Fechar</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Faixa da licença + "Vendendo: Ana · Trocar" no topo do Caixa do app para PC. */
export function OperadorDoCaixa({ vendedoraDaVenda, carrinhoVazio, aoTrocar, aoSair }: PropsDoOperador) {
  useWaFontes();
  const { db, ops, atual, setAtual, licenca, recarregar, lojaDaCopia } = useDadosDoComputador();
  const lojaAtiva = useAuthStore((s: any) => s.company?.id ?? null);
  const consolidada = useAuthStore((s: any) => !!s.consolidatedView);
  // Cópia de outra loja (PC que trocou de loja) ou visão consolidada: a
  // operadora do PIN não vale aqui (o servidor recusaria o employee_id).
  const valeNestaLoja = !consolidada && !!lojaAtiva && lojaDaCopia === lojaAtiva;
  const [aberto, setAberto] = useState(false);
  const aoTrocarRef = useRef(aoTrocar);
  aoTrocarRef.current = aoTrocar;

  // Venda nova (carrinho vazio, sem vendedora): a operadora volta a ser a vendedora.
  useEffect(() => {
    if (valeNestaLoja && atual && carrinhoVazio && !vendedoraDaVenda) aoTrocarRef.current(atual);
  }, [valeNestaLoja, atual, carrinhoVazio, vendedoraDaVenda]);

  const conferir = useCallback((op: OperadorLocal, pin: string) => conferirNoBalcao(db, op, pin), [db]);

  if (!db || !valeNestaLoja) return null;
  const temAlguemComPin = ops.some((o) => o.temPin);

  return (
    <View testID="operador-do-caixa">
      <FaixaDaLicenca licenca={licenca} />
      {temAlguemComPin || atual ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
          <Text style={estiloMeta(11)}>{atual ? "Vendendo" : "Caixa"}</Text>
          {atual ? <Text testID="operador-atual" style={tx(14, C.ink, "700")}>{atual.nome}</Text> : null}
          <Pressable
            testID="operador-trocar"
            onPress={() => { void recarregar(); setAberto(true); }}
            accessibilityRole="button"
            style={({ hovered }: any) => ({ minHeight: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2, justifyContent: "center" })}
          >
            <Text style={tx(13, C.ink, "600")}>{atual ? "Trocar" : "Entrar com PIN"}</Text>
          </Pressable>
        </View>
      ) : null}
      <TecladoDoPin
        aberto={aberto}
        ops={ops}
        atualId={atual?.id ?? null}
        licenca={licenca}
        conferir={conferir}
        aoEntrar={(op) => { setAtual(op); setAberto(false); aoTrocarRef.current(op); }}
        aoSemOperador={() => { const saiu = atual; void definirOperadorAtual(db, null).then(recarregar); setAtual(null); setAberto(false); if (saiu && aoSair) aoSair(saiu); }}
        aoFechar={() => setAberto(false)}
      />
    </View>
  );
}

/**
 * Lista de vendedoras do Caixa no app para PC: quem tem PIN neste computador
 * só é escolhida com o PIN dela (o mesmo teclado do "Trocar"). Sem PIN, a
 * operadora que já entrou por PIN, navegador e celular: escolhe direto.
 * Desenhe `teclado` uma vez na tela; chame `escolher` no lugar de escolher.
 */
export function useEscolhaComPin() {
  const db = useRef(ehDesktop() ? abrirBancoDoDesktop() : null).current;
  const [pedido, setPedido] = useState<{ op: OperadorLocal; aoConfirmar: () => void } | null>(null);
  const [licenca, setLicenca] = useState<SituacaoDaLicencaLocal | null>(null);

  const escolher = useCallback(async (v: { id: string; nome: string }, aoConfirmar: () => void) => {
    if (!db) { aoConfirmar(); return; }
    let op: OperadorLocal | undefined;
    let atual: { id: string } | null = null;
    try {
      const [ops, a, e] = await Promise.all([operadoresDoComputador(db), lerOperadorAtual(db), lerExpiraDaLicenca(db)]);
      op = ops.find((o) => o.id === v.id && o.temPin);
      atual = a;
      setLicenca(situacaoDaLicencaLocal(e));
    } catch { /* banco não abriu: sem PIN para conferir, escolhe como antes */ }
    // Sem PIN neste computador, ou é a própria operadora (já entrou por PIN).
    if (!op || (atual && atual.id === v.id)) { aoConfirmar(); return; }
    setPedido({ op, aoConfirmar });
  }, [db]);

  const conferir = useCallback((op: OperadorLocal, pin: string) => conferirNoBalcao(db, op, pin, true), [db]);

  const teclado = db ? (
    <TecladoDoPin
      aberto={!!pedido}
      ops={pedido ? [pedido.op] : []}
      atualId={null}
      licenca={licenca}
      conferir={conferir}
      aoEntrar={() => { const p = pedido; setPedido(null); if (p) p.aoConfirmar(); }}
      aoSemOperador={() => setPedido(null)}
      aoFechar={() => setPedido(null)}
    />
  ) : null;

  return { escolher, teclado };
}
