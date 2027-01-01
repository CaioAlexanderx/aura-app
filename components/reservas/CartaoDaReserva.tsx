// ============================================================
// AURA. — "Quero essa": a reserva no topo do Caixa (31/12/2026)
//
// O vidro com luz violeta do Painel. Mostra a reserva que vence primeiro; as
// outras, o prazo e o cancelar moram na folha. Função desligada, sem acesso ou
// sem internet: não desenha nada.
//
// Quem chama a pessoa é a loja, pelo WhatsApp dela: a Aura não envia nada.
// ============================================================
import { useEffect, useState, type ReactNode } from "react";
import { Image, ScrollView, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/Icon";
import { ResponsiveSheet } from "@/components/ResponsiveSheet";
import { toast } from "@/components/Toast";
import { BotaoCheio, BotaoRedondo, D, Fileira, Link } from "@/components/artes/pecas";
import { useConexaoDoCaixa } from "@/components/desktop/FaixaDeConexao";
import { CSS_DO_MOVIMENTO, Feixe, marca } from "@/components/painel-vidro/movimento";
import { IconeNoTom, SETA, Traco } from "@/components/painel-vidro/pecas";
import { LUZ, SECAO, TOM } from "@/components/painel-vidro/tons";
import { C, ESCURO, WEB, animaRise, tx, useCfgBase } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { useFrenteDeModa } from "@/hooks/useFrenteDeModa";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { chaveDasReservas, useReservas } from "@/hooks/useReservas";
import { precisaDeInternet } from "@/lib/offline/conexaoDoCaixa";
import { reservasApi, type Reserva, type ReservasDaLoja } from "@/services/reservasApi";
import { openWhatsApp } from "@/utils/whatsapp";
import { T, ateQuando, ateQuandoCurto, etiquetaDaOrigem, haQuanto, pecaDaReserva, primeiroNome, reservasNaTela } from "./textos";

const SACOLA = "M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z M3 6h18 M16 10a4 4 0 01-8 0";
const QUEBRA: any = WEB ? { overflowWrap: "anywhere" } : null;

type Props = {
  loja: string;
  celular: boolean;
  /** As reservas que já são linhas do carrinho saem do cartão. */
  noCarrinho: string[];
  /** Venda sendo gravada. */
  ocupado: boolean;
  /** A loja usa a venda condicional? */
  comCondicional: boolean;
  onVender: (r: Reserva) => Promise<boolean>;
  onCondicional: (r: Reserva) => Promise<boolean>;
  /** A folha abriu ou fechou: aberta, segura o leitor e os atalhos do Caixa. */
  onJanela: (aberta: boolean) => void;
  /** Caixa novo: já há um botão cheio na tela, e a reserva vira uma linha com "Ver" (abre a folha). */
  emLinha?: ((p: { texto: string; mais: string | null; quantas: number; ver: () => void }) => ReactNode) | null;
};

export function CartaoDaReserva({ loja, celular, noCarrinho, ocupado, comCondicional, onVender, onCondicional, onJanela, emLinha }: Props) {
  const comInternet = useNetworkStatus().isOnline;
  const semInternetNoPc = precisaDeInternet(useConexaoDoCaixa());
  const { dados } = useReservas(loja, { ligado: comInternet && !semInternetNoPc, acompanhar: true });
  if (!dados || !dados.itens.length || !comInternet || semInternetNoPc) return null;
  return <Conteudo dados={dados} {...{ loja, celular, noCarrinho, ocupado, comCondicional, onVender, onCondicional, onJanela, emLinha }} />;
}

function Conteudo({ dados, loja, celular, noCarrinho, ocupado, comCondicional, onVender, onCondicional, onJanela, emLinha }: Props & { dados: ReservasDaLoja }) {
  useCfgBase();
  const moda = useFrenteDeModa();
  const [agora, setAgora] = useState(() => Date.now());
  // "há 4 minutos" anda sozinho, e a reserva que venceu sai na hora.
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 20_000); return () => clearInterval(t); }, []);
  useEffect(() => { setAgora(Date.now()); }, [dados]);
  const [folha, setFolha] = useState(false);
  const [indo, setIndo] = useState<string | null>(null);

  const lista = reservasNaTela(dados.itens, noCarrinho, agora);
  const r = lista[0];
  const aberta = folha && lista.length > 0;
  useEffect(() => { if (folha && !lista.length) setFolha(false); }, [folha, lista.length]);
  useEffect(() => { onJanela(aberta); return () => onJanela(false); }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return null;

  const preso = ocupado || !!indo;
  async function ir(x: Reserva, fn: (x: Reserva) => Promise<boolean>) {
    if (preso) return;
    setFolha(false);
    setIndo(x.id);
    try { await fn(x); } finally { setIndo(null); }
  }
  // No mesmo toque: depois de uma espera, o navegador bloqueia a aba.
  function chamar(x: Reserva) { if (!openWhatsApp(x.telefone, x.mensagem)) toast.error(T.semWhatsapp); }

  const nome = primeiroNome(r.nome);
  const outras = lista.length - 1;
  const [degrade, chapado] = celular ? [SECAO.cartao, SECAO.cartaoChapado] : [SECAO.leve, SECAO.leveChapado];
  const verMais = (
    <Link peq onPress={() => setFolha(true)} testID="reserva-mais">
      {outras > 0 ? T.outras(outras) : dados.pode_mudar_prazo ? T.mais : T.cancelar}
    </Link>
  );
  return (
    <>
      {emLinha ? emLinha({ texto: T.emLinha(pecaDaReserva(r, moda), ateQuandoCurto(r.vence_em, agora), moda), mais: outras > 0 ? T.titulo(lista.length) : null, quantas: lista.length, ver: () => setFolha(true) }) : (
      <View testID="cartao-da-reserva" accessibilityLabel={T.cartao} {...marca("luz-forte")} {...(WEB ? ({ role: "region" } as any) : null)}
        style={[{ position: "relative", borderRadius: 20, borderWidth: 1, borderColor: LUZ.linha, padding: celular ? 16 : 18, marginBottom: 16, gap: 14, ...(WEB ? { backgroundImage: degrade } : { backgroundColor: chapado }) } as any, animaRise(0.05)]}>
        {WEB ? <style dangerouslySetInnerHTML={{ __html: CSS_DO_MOVIMENTO }} /> : null}
        <Feixe key={r.id} raio={20} />
        <View style={celular ? { gap: 12 } : { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 18, rowGap: 14 }}>
          {celular ? <Topo r={r} agora={agora} /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minWidth: 0, ...(celular ? {} : { flexGrow: 1, flexShrink: 1, flexBasis: 300 }) }}>
            <Foto r={r} />
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
              {celular ? null : <Topo r={r} agora={agora} />}
              <Frase r={r} moda={moda} />
            </View>
          </View>
          <View style={celular ? { gap: 10 } : { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <BotaoCheio d={SETA} onPress={() => ir(r, onVender)} desligado={preso} testID="reserva-vender">{indo === r.id ? T.abrindo : T.vender}</BotaoCheio>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {comCondicional ? <Pilula onPress={() => ir(r, onCondicional)} disabled={preso} testID="reserva-condicional" estilo={{ flex: celular ? 1 : undefined, paddingHorizontal: 12 }}>{T.condicional}</Pilula> : null}
              <BotaoChamar nome={nome} onPress={() => chamar(r)} testID="reserva-chamar" cresce={celular} />
            </View>
            {celular ? <View style={{ alignItems: "center", marginBottom: -8, marginTop: -4 }}>{verMais}</View> : verMais}
          </View>
        </View>
      </View>
      )}
      <ResponsiveSheet visible={aberta} onClose={() => setFolha(false)} maxWidth={520}
        sheetStyle={{ backgroundColor: ESCURO ? "#120c2b" : "#ffffff", borderColor: C.gb, borderTopLeftRadius: 24, borderTopRightRadius: 24 }} dataSet={{ cfgRoot: "1" }}>
        {aberta ? (
          <Folha lista={lista} loja={loja} agora={agora} moda={moda} podePrazo={dados.pode_mudar_prazo} comCondicional={comCondicional} preso={preso}
            onFechar={() => setFolha(false)} onVender={(x) => ir(x, onVender)} onCondicional={(x) => ir(x, onCondicional)} onChamar={chamar} />
        ) : null}
      </ResponsiveSheet>
    </>
  );
}

function Topo({ r, agora }: { r: Reserva; agora: number }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10, rowGap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: TOM.acao.fundo, borderWidth: 1, borderColor: TOM.acao.linha }}>
        <Traco d={SACOLA} tam={13} cor={TOM.acao.texto} traco={2.2} />
        <Text style={tx(12.5, TOM.acao.texto, "700", { lineHeight: 17 })}>{etiquetaDaOrigem(r.origem)}</Text>
      </View>
      <Text style={tx(13, C.ink3, "500")}>{haQuanto(r.criado_em, agora)}</Text>
    </View>
  );
}

function Foto({ r }: { r: Reserva }) {
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [r.produto.foto]);
  if (!r.produto.foto || falhou) return <IconeNoTom d={SACOLA} tom="acao" lado={56} raio={14} tam={24} />;
  return (
    <Image source={{ uri: r.produto.foto }} onError={() => setFalhou(true)} accessibilityIgnoresInvertColors accessibilityLabel={r.produto.nome} resizeMode="cover" testID="reserva-foto"
      style={{ width: 56, height: 56, borderRadius: 14, flexShrink: 0, backgroundColor: C.line }} />
  );
}

function Frase({ r, moda }: { r: Reserva; moda: boolean }) {
  return (
    <View style={{ gap: 2, minWidth: 0 }}>
      <Text testID="reserva-frase" numberOfLines={4} style={[tx(16, C.ink, "400", { lineHeight: 22 }), QUEBRA]}>
        <Text style={{ fontWeight: "700" }}>{primeiroNome(r.nome)}</Text>{" reservou "}<Text style={{ fontWeight: "700" }}>{pecaDaReserva(r, moda)}</Text>.
      </Text>
      {r.peca_em ? <Text testID="reserva-peca-em" style={[tx(13.5, C.ink2, "400", { lineHeight: 19 }), QUEBRA]}>{T.estaEm(r.peca_em, moda)}</Text> : null}
      {r.tem_no_estoque === false ? <Text testID="reserva-sem-estoque" style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{T.semEstoque}</Text> : null}
    </View>
  );
}

function BotaoChamar({ nome, onPress, testID, cresce }: { nome: string; onPress: () => void; testID: string; cresce?: boolean }) {
  return (
    <Pilula onPress={onPress} testID={testID} label={T.chamar(nome) + " no WhatsApp"} estilo={{ flex: cresce ? 1 : undefined, paddingHorizontal: 12, minWidth: 0 }}>
      <Icon name="whatsapp" size={16} color={ESCURO ? "#4ade80" : "#15803d"} />
      <Text numberOfLines={1} style={tx(14, C.ink, "600", { flexShrink: 1 })}>{T.chamar(nome)}</Text>
    </Pilula>
  );
}

function Folha({ lista, loja, agora, moda, podePrazo, comCondicional, preso, onFechar, onVender, onCondicional, onChamar }: {
  lista: Reserva[]; loja: string; agora: number; moda: boolean; podePrazo: boolean; comCondicional: boolean; preso: boolean;
  onFechar: () => void; onVender: (r: Reserva) => void; onCondicional: (r: Reserva) => void; onChamar: (r: Reserva) => void;
}) {
  const qc = useQueryClient();
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [mudando, setMudando] = useState<string | null>(null);
  const chave = chaveDasReservas(loja);
  const trocar = (fn: (i: Reserva[]) => Reserva[]) => qc.setQueryData<ReservasDaLoja | null>(chave, (d) => (d ? { ...d, itens: fn(d.itens) } : d));

  async function mudar(r: Reserva, fn: () => Promise<void>) {
    if (mudando) return;
    setMudando(r.id);
    try {
      await fn();
      setConfirmando(null);
    } catch (e: any) {
      const codigo = e?.data?.code || e?.code;
      if (["RESERVA_NAO_ENCONTRADA", "RESERVA_VENCIDA", "RESERVA_RESOLVIDA"].includes(codigo)) toast.info(T.jaSaiu);
      else toast.error((e?.status >= 400 && e?.status < 500 && String(e?.data?.error || "").trim()) || T.naoDeu);
    } finally {
      setMudando(null);
      // `mensagem` traz o prazo: vem de novo do servidor.
      qc.invalidateQueries({ queryKey: chave });
    }
  }
  const cancelar = (r: Reserva) => mudar(r, async () => {
    await reservasApi.cancelar(loja, r.id);
    trocar((i) => i.filter((x) => x.id !== r.id));
    // A peça voltou: a grade confere o que está livre.
    qc.invalidateQueries({ queryKey: ["products", loja] });
    toast.success(T.cancelada);
  });
  const estender = (r: Reserva) => mudar(r, async () => {
    const { vence_em } = await reservasApi.estender(loja, r.id, 24);
    trocar((i) => i.map((x) => (x.id === r.id ? { ...x, vence_em } : x)));
    toast.success(T.estendida(ateQuando(vence_em, Date.now())));
  });

  return (
    <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 18, gap: 14 }} testID="folha-das-reservas" {...(WEB ? ({ role: "dialog", "aria-label": T.titulo(lista.length) } as any) : null)}>
      <Fileira>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 2 } as any) : null)} style={tx(18, C.ink, "800", { lineHeight: 23, letterSpacing: -0.36 })}>{T.titulo(lista.length)}</Text>
          <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{T.apoio(moda)}</Text>
        </View>
        <BotaoRedondo d={D.fechar} rotulo={T.fechar} onPress={onFechar} testID="reservas-fechar" />
      </Fileira>
      {lista.map((r) => {
        const nome = primeiroNome(r.nome);
        const parado = preso || !!mudando;
        return (
          <View key={r.id} testID={`reserva-${r.id}`} style={{ borderRadius: 18, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, padding: 14, gap: 12 }}>
            <Topo r={r} agora={agora} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Foto r={r} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Frase r={r} moda={moda} />
                <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{T.ate(ateQuando(r.vence_em, agora))}</Text>
              </View>
            </View>
            {confirmando === r.id ? (
              <View style={{ gap: 10 }} testID={`reserva-confirmar-${r.id}`}>
                <Text accessibilityLiveRegion="polite" style={tx(14.5, C.ink, "600", { lineHeight: 20 })}>{T.cancelarPergunta(nome, moda)}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                  <Pilula onPress={() => setConfirmando(null)} disabled={!!mudando} testID={`reserva-voltar-${r.id}`}>{T.voltar}</Pilula>
                  <Pilula on onPress={() => cancelar(r)} disabled={parado} testID={`reserva-cancelar-sim-${r.id}`}>{T.cancelar}</Pilula>
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <Pilula on onPress={() => onVender(r)} disabled={parado} testID={`reserva-vender-${r.id}`}>{T.vender}</Pilula>
                {comCondicional ? <Pilula onPress={() => onCondicional(r)} disabled={parado} testID={`reserva-condicional-${r.id}`}>{T.condicional}</Pilula> : null}
                <BotaoChamar nome={nome} onPress={() => onChamar(r)} testID={`reserva-chamar-${r.id}`} />
                {podePrazo ? <Pilula onPress={() => estender(r)} disabled={parado} testID={`reserva-estender-${r.id}`}>{T.estender}</Pilula> : null}
                <Link peq onPress={() => setConfirmando(r.id)} desligado={parado} testID={`reserva-cancelar-${r.id}`}>{T.cancelar}</Link>
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}
