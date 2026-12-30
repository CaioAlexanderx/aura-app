// ============================================================
// AURA. — Anotar um fiado (30/12/2026). Mockup aprovado: F5-Anotar-fiado.
//
// Só a dívida: quem, quanto e quando vence. Quem já tem cadastro aparece
// enquanto se digita; quem não tem nasce só com o nome.
//
// A chave de repetição vale até o servidor dizer que anotou: tocar de novo
// depois de a internet cair devolve o mesmo fiado, nunca um segundo.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { creditApi, type ClienteDaBusca } from "@/services/creditApi";
import { useAuthStore } from "@/stores/auth";
import { C, ESTILO_PONTO, WEB, estiloTitulo, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Cartao, IconeNoTom } from "@/components/painel-vidro/pecas";
import { hojeEmSaoPaulo, ddmm, reais } from "@/components/calendario-financeiro/regras";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { maskCurrency } from "@/utils/masks";
import { BotaoCheio, Campo, D, LinkDeFiado, TelaDeFiado } from "./pecas";
import { textoDoLink } from "@/utils/caderno";
import { useCaderno } from "./caderno/useCaderno";
import { ROTA_CADERNO, rotaDeConferirCaderno } from "./links";
import { diaPorExtenso, fimDoTelefone, lerVencimento, mascararDia, mesmoNome } from "./regras";

const ESPERA_DA_BUSCA_MS = 250;
const novaChave = () => "fiado-" + Date.now() + "-" + Math.random().toString(36).slice(2, 12);
const centavos = (t: string) => Number(t.replace(/\D/g, "") || 0);

export function AnotarFiado() {
  const router = useRouter();
  const qc = useQueryClient();
  const loja = useAuthStore((s) => s.company?.id) as string;
  const [quem, setQuem] = useState("");
  const [escolhido, setEscolhido] = useState<ClienteDaBusca | null>(null);
  const [valor, setValor] = useState("");
  const [vence, setVence] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [falta, setFalta] = useState<{ campo?: "quem" | "quanto" | "vence"; texto: string; cliente?: string } | null>(null);
  const [iguais, setIguais] = useState<ClienteDaBusca[]>([]);
  const [feito, setFeito] = useState<{ id: string; texto: string } | null>(null);
  const chave = useRef(novaChave());
  const ocupado = useRef(false);
  const campoQuem = useRef<any>(null);
  // Caderno por foto: com a chave desligada ou servidor antigo, o link não existe.
  const caderno = useCaderno(loja).data;
  const linkDoCaderno = textoDoLink(caderno);
  const cadernosProntos = (caderno?.lotes || []).filter((l) => l.status === "pronto");

  const nome = quem.trim().replace(/\s+/g, " ");
  const hoje = hojeEmSaoPaulo();
  const dia = lerVencimento(vence, hoje);

  const [busca, setBusca] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setBusca(escolhido || nome.length < 2 ? "" : nome), ESPERA_DA_BUSCA_MS);
    return () => clearTimeout(t);
  }, [nome, escolhido]);
  const buscar = (q: string) => ({
    queryKey: ["fiado-quem", loja, q], queryFn: () => creditApi.searchCustomers(loja, q, { grupo: true }), staleTime: 30_000,
  });
  const achados = useQuery({ ...buscar(busca), enabled: !!loja && !!busca, retry: false });
  const sugestoes = busca && !escolhido && !iguais.length ? (achados.data?.customers || []).slice(0, 4) : [];

  const mexeu = () => { setFalta(null); setFeito(null); };
  const escolher = (c: ClienteDaBusca) => { setEscolhido(c); setQuem(c.name); setIguais([]); setFalta(null); };

  async function anotar(decidido?: { cliente: ClienteDaBusca | null }) {
    if (ocupado.current) return;
    const cliente = decidido ? decidido.cliente : escolhido;
    if (!nome) return setFalta({ campo: "quem", texto: "Diga de quem é o fiado." });
    if (!centavos(valor)) return setFalta({ campo: "quanto", texto: "Diga quanto é o fiado." });
    if (!dia) return setFalta({ campo: "vence", texto: "Diga o dia e o mês em que vence, como 10/02." });
    ocupado.current = true;
    setSalvando(true);
    setFalta(null);
    try {
      if (!cliente && !decidido) {
        // Sem resposta da busca, segue: o cadastro também aceita nome igual.
        const r = await qc.fetchQuery(buscar(nome)).catch(() => null);
        const mesmos = nome.length < 2 ? [] : mesmoNome(r?.customers || [], nome).slice(0, 4);
        if (mesmos.length) { setIguais(mesmos); return; }
      }
      const r = await creditApi.anotarFiado(loja, {
        ...(cliente ? { customer_id: cliente.id } : { new_customer: { name: nome } }), amount: centavos(valor) / 100, first_due_date: dia,
      }, chave.current);
      chave.current = novaChave();
      const p = r.installments?.[0];
      const jaTinha = p ? Number(p.covered_amount || 0) : 0;
      const resta = p ? Number(p.amount_due) - jaTinha : 0;
      setFeito({
        id: r.customer.id,
        texto: "Anotado: " + r.customer.name + ", " + reais(centavos(valor) / 100) + ", vence em " + ddmm(dia) + "."
          + (jaTinha > 0 ? (resta > 0 ? " " + r.customer.name + " tinha crédito na loja: falta pagar " + reais(resta) + "." : " O crédito que " + r.customer.name + " tinha na loja pagou tudo.") : ""),
      });
      setQuem(""); setEscolhido(null); setValor(""); setVence(""); setIguais([]);
      for (const k of ["credit-balances", "credit-dashboard", "credit-aging", "credit-customer", "calendario-financeiro", "fiado-quem"]) qc.invalidateQueries({ queryKey: [k] });
      campoQuem.current?.focus?.();
    } catch (e: any) {
      const anotado = e?.data?.code === "FIADO_JA_ANOTADO" ? e.data.anotado : null;
      if (anotado) chave.current = novaChave();
      const naoBate = e?.data?.code === "FIADO_NAO_BATE";
      setFalta({
        ...(naoBate && cliente ? { cliente: cliente.id } : {}),
        texto: naoBate ? "Nada foi anotado. Confira o saldo de " + (cliente?.name || nome) + " no Crediário."
          : e?.data?.code === "LIMITE_DE_CLIENTES" && e.data.limit ? "Seu plano vai até " + Number(e.data.limit).toLocaleString("pt-BR") + " clientes cadastrados."
          : anotado ? "O fiado anterior já tinha sido anotado: " + (anotado.nome || "cliente") + ", " + reais(anotado.valor) + ". Toque em Anotar de novo só se este for outro."
          : e?.isNetworkError ? "Sem resposta agora. Pode tocar em Anotar de novo: não sai repetido." : e?.message || "Não deu para anotar agora. Tente de novo.",
      });
    } finally {
      ocupado.current = false;
      setSalvando(false);
    }
  }

  const eEsta = (c: ClienteDaBusca) => { escolher(c); void anotar({ cliente: c }); };
  const verNoCrediario = (id: string) => router.push(("/crediario?cliente=" + encodeURIComponent(id)) as any);

  return (
    <TelaDeFiado testID="anotar-fiado" gap={16} topo={<Text style={tx(16, C.ink, "700")}>Fiado</Text>}>
      {(celular) => (
        <>
          <Text accessibilityRole="header" {...(WEB ? ({ "aria-level": 1 } as any) : null)} style={[estiloTitulo(36), { lineHeight: 38 }]}>
            Anotar um fiado<Text style={ESTILO_PONTO}>.</Text>
          </Text>
          <Cartao nivel="principal" celular={celular} gap={14} style={{ padding: 16 }}>
            <View style={{ gap: 6 }}>
              <Campo rotulo="Quem" testID="fiado-quem" refDoCampo={campoQuem} value={quem} placeholder="Nome do cliente" erro={falta?.campo === "quem"} maxLength={200}
                onChangeText={(t) => { setQuem(t); setEscolhido(null); setIguais([]); mexeu(); }} />
              {escolhido ? <Text style={tx(12.5, C.ink3)} testID="fiado-tem-cadastro">{"Já tem cadastro, " + fimDoTelefone(escolhido.phone)}</Text> : null}
              {sugestoes.map((c) => <LinhaDeQuem key={c.id} c={c} onPress={() => escolher(c)} />)}
            </View>
            <Campo rotulo="Quanto" testID="fiado-quanto" grande value={valor} placeholder="R$ 0,00" keyboardType="decimal-pad" erro={falta?.campo === "quanto"}
              onChangeText={(t) => { setValor(centavos(t) ? "R$ " + maskCurrency(t.replace(/\D/g, "").slice(0, 9)) : ""); mexeu(); }} />
            <View style={{ gap: 6 }}>
              <Campo rotulo="Vence em" testID="fiado-vence" value={vence} placeholder="dia/mês" keyboardType="number-pad" erro={falta?.campo === "vence"}
                onChangeText={(t) => { setVence(mascararDia(t)); mexeu(); }} onSubmitEditing={() => { void anotar(); }} />
              {dia ? <Text style={tx(12.5, C.ink3)} testID="fiado-dia">{diaPorExtenso(dia)}</Text> : null}
            </View>
          </Cartao>

          {iguais.length ? (
            <Cartao nivel="principal" celular={celular} gap={8} testID="fiado-mesmo-nome" style={{ padding: 16 }}>
              <Text style={tx(15, C.ink, "700", { lineHeight: 20 })}>{"Já existe " + iguais[0].name + " no cadastro. É a mesma pessoa?"}</Text>
              {iguais.map((c) => (
                <View key={c.id} style={{ gap: 8 }}>
                  <LinhaDeQuem c={c} onPress={() => eEsta(c)} />
                  {iguais.length > 1 ? <MesmaPessoa c={c} onPress={() => eEsta(c)} /> : null}
                </View>
              ))}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {iguais.length === 1 ? <MesmaPessoa c={iguais[0]} onPress={() => eEsta(iguais[0])} /> : null}
                <Pilula onPress={() => { setIguais([]); void anotar({ cliente: null }); }} testID="fiado-outra-pessoa">É outra pessoa</Pilula>
              </View>
            </Cartao>
          ) : (
            <BotaoCheio d={D.certo} desligado={salvando} onPress={() => { void anotar(); }} testID="fiado-anotar">{salvando ? "Anotando" : "Anotar"}</BotaoCheio>
          )}

          <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>
            {falta ? <Text accessibilityRole="alert" testID="fiado-aviso" style={tx(14, C.erro, "600", { lineHeight: 20 })}>{falta.texto}</Text> : null}
            {falta?.cliente ? <LinkDeFiado testID="fiado-conferir" onPress={() => verNoCrediario(falta.cliente!)}>Ver no Crediário</LinkDeFiado> : null}
            {feito ? (
              <>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <IconeNoTom d={D.certo} tom="bom" lado={32} raio={11} tam={16} traco={2.4} />
                  <Text testID="fiado-feito" style={tx(14.5, C.ink, "600", { flex: 1, minWidth: 0, lineHeight: 20 })}>{feito.texto}</Text>
                </View>
                <LinkDeFiado testID="fiado-ver" onPress={() => verNoCrediario(feito.id)}>Ver no Crediário</LinkDeFiado>
              </>
            ) : null}
          </View>
          {linkDoCaderno ? (
            <LinkDeFiado testID="fiado-caderno" onPress={() => router.push((cadernosProntos.length === 1 ? rotaDeConferirCaderno(cadernosProntos[0].id) : ROTA_CADERNO) as any)}>{linkDoCaderno}</LinkDeFiado>
          ) : null}
        </>
      )}
    </TelaDeFiado>
  );
}

function MesmaPessoa({ c, onPress }: { c: ClienteDaBusca; onPress: () => void }) {
  return <Pilula onPress={onPress} label={"É a mesma pessoa: " + c.name + ", " + fimDoTelefone(c.phone)} testID={"fiado-mesma-pessoa-" + c.id}>É a mesma pessoa</Pilula>;
}

function LinhaDeQuem({ c, onPress }: { c: ClienteDaBusca; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" testID={"fiado-pessoa-" + c.id}
      style={{ minHeight: 44, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.d2, flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Text numberOfLines={1} style={tx(14.5, C.ink, "700", { flex: 1, minWidth: 0 })}>{c.name}</Text>
      <Text style={tx(12.5, C.ink3)}>{fimDoTelefone(c.phone)}</Text>
    </Pressable>
  );
}
