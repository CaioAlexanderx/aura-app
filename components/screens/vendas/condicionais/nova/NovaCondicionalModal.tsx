// ============================================================
// AURA. — Vendas › Condicionais › Nova condicional (C6, 26/11/2026)
//
// Mockup aprovado (condicional/mockup.html, fluxo "Nova condicional"). Passos:
//   0. (só no consolidado) "De qual loja as peças vão sair?";
//   1. Cliente: busca, "+ Novo cliente" (nome e telefone obrigatórios);
//   2. Peças: bipe ou busca, cor e tamanho, uma unidade por linha;
//   3. Prazo e conferência e 4. Pronto: C7.
//
// Wizard no padrão TrocaModal (CLAUDE.md, armadilha 5): ver ./Casca.
// Guardar não é venda: nada entra em Financeiro, Caixa nem comissão.
//
// Multi-CNPJ: a condicional é de UMA loja. Em loja única, a ativa; no
// consolidado, a escolhida no passo 0. A cliente é do dono (vale no grupo).
//
// Como ligar o botão "Nova condicional" (C5): ver ./useNovaCondicional.
// ============================================================
import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { Colors, CondicionalCores as CC } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { useAuthStore } from "@/stores/auth";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { lerVendaSemEstoque } from "@/utils/vendaSemEstoque";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { fmtBRL } from "../../../pdv/troca/types";
import { Casca, e } from "./Casca";
import { TEXTOS_DA_NOVA as T } from "./textos";
import { EscolhaDaLoja } from "./EscolhaDaLoja";
import { PassoCliente } from "./PassoCliente";
import { PassoPecas, barradaPorFaltaDeLivre } from "./PassoPecas";
import { NovoClienteCondicional, telefoneDaCondicionalValido } from "./NovoClienteCondicional";
import { usePecasDaLoja } from "./usePecasDaLoja";
import { totalDasPecas, livresDoProduto, type ClienteDaCondicional, type PecaDaCondicional } from "./busca";
import { ehIdDeCatalogo } from "@/utils/comanda";
import { pecasDoCarrinho, primeiroPassoDoCaixa, passoDepoisDaCliente, frasePecasDoCaixa, type LinhaDoCaixa } from "@/utils/condicionalDoCaixa";
import { type CondicionalGuardada, type FaltaDaCondicional } from "./api";
import { PassosDoFim, useGuardarCondicional, type EstadoDaNova } from "./PassosDoFim";
import { Descartar } from "./Descartar";

export type NovaCondicionalProps = {
  visible: boolean;
  onClose: () => void;
  /** O servidor guardou: a lista recarrega. */
  onCriada: (condicional: CondicionalGuardada) => void;
  /** "Ver a C-0029" no aviso de peça sem unidade livre (liga na lista/detalhe). */
  onVerCondicional?: (condicionalId: string, companyId?: string | null) => void;
  /** Para os testes: o "hoje" de São Paulo. */
  hoje?: string;
  /**
   * Veio do Caixa (Opções › Condicional, 29/11/2026): a cliente e as peças do carrinho já vêm
   * preenchidas e a janela abre direto no primeiro passo que falta (Cliente, Peças ou Prazo).
   */
  doCaixa?: {
    cliente: ClienteDaCondicional | null; linhas: LinhaDoCaixa[]; foraDaCondicional?: number;
    /** Aberta por uma reserva do "Quero essa": os textos dizem reserva, e não carrinho. */
    daReserva?: boolean;
    /** Sem cadastro: abre no "+ Novo cliente", já preenchido. */
    novoCliente?: { nome: string; tel: string } | null;
  } | null;
};

export function NovaCondicionalModal({ visible, onClose, onCriada, onVerCondicional, hoje, doCaixa }: NovaCondicionalProps) {
  const auth = useAuthStore() as any;
  const lojasDoGrupo: any[] = Array.isArray(auth.availableCompanies) ? auth.availableCompanies : [];
  const consolidado = !auth.company?.id && lojasDoGrupo.length > 0;

  const [passo, setPasso] = useState<0 | 1 | 2 | 3 | 4>(1);
  const [lojaId, setLojaId] = useState<string | null>(null);
  const [cliente, setCliente] = useState<ClienteDaCondicional | null>(null);
  const [telefoneAvulso, setTelefoneAvulso] = useState("");
  const [tentouContinuar, setTentouContinuar] = useState(false);
  const [novoCliente, setNovoCliente] = useState<{ busca: string; inicial?: { nome: string; tel: string } } | null>(null);
  const [pecas, setPecas] = useState<PecaDaCondicional[]>([]);
  const [faltas, setFaltas] = useState<FaltaDaCondicional[] | null>(null);
  // X ou Cancelar com dado já escolhido: pergunta "Descartar esta condicional?" (QA rodada 2).
  const [confirmaDescartar, setConfirmaDescartar] = useState(false);

  const lojaAtiva = consolidado ? lojaId : (auth.company?.id as string | undefined) || null;
  const { settings } = usePdvSettings(lojaAtiva);
  const vendeSemEstoque = lerVendaSemEstoque(settings);
  const { produtos, carregando, variantesDe, acharNoServidor } = usePecasDaLoja(lojaAtiva, visible && passo >= 1);

  const estado: EstadoDaNova = {
    lojaId: lojaAtiva, cliente, telefoneAvulso, pecas, faltas, hoje,
  };
  const guardar = useGuardarCondicional(estado, { onCriada });
  const ocupado = guardar.enviando;

  // Peça que não pode sair em condicional (só pode vir do Caixa: na Nova elas já são barradas ao entrar):
  // sob encomenda, ou sem livre numa loja que controla estoque. Chave da peça -> a frase do aviso na linha.
  const bloqueios = useMemo(() => {
    const out: Record<string, string> = {};
    const porProduto = new Map<string, PecaDaCondicional[]>();
    for (const p of pecas) {
      const l = porProduto.get(p.productId) || [];
      l.push(p);
      porProduto.set(p.productId, l);
    }
    porProduto.forEach((lista, id) => {
      const prod = produtos.find((x) => x.id === id);
      if (!prod) return;
      if (prod.sobEncomenda) { lista.forEach((p) => { out[p.chave] = T.sobEncomenda; }); return; }
      // Sem variante a conta é do produto; com variante quem arbitra é o servidor (409 COND_SEM_SALDO).
      if (!prod.temVariantes && barradaPorFaltaDeLivre(livresDoProduto(prod) - (lista.length - 1), vendeSemEstoque)) {
        lista.forEach((p) => { out[p.chave] = T.semLivreBarrada; });
      }
    });
    return out;
  }, [pecas, produtos, vendeSemEstoque]);
  const temBloqueio = Object.keys(bloqueios).length > 0;

  // Abriu pelo Caixa: assim que as peças da loja chegam, decide se abre em Peças.
  const decididoDoCaixa = useRef(true);
  useEffect(() => {
    if (!visible || !doCaixa || decididoDoCaixa.current || carregando || produtos.length === 0) return;
    decididoDoCaixa.current = true;
    if (cliente && temBloqueio && passo === 3) setPasso(primeiroPassoDoCaixa(cliente, true));
  }, [visible, doCaixa, carregando, produtos, cliente, temBloqueio, passo]);

  // Abriu: recomeça do zero.
  const abertoAntes = useRef(false);
  useEffect(() => {
    if (visible && !abertoAntes.current) {
      setPasso(consolidado ? 0 : 1);
      setLojaId(null);
      setCliente(null);
      setTelefoneAvulso("");
      setTentouContinuar(false);
      setNovoCliente(null);
      setPecas([]);
      setFaltas(null);
      setConfirmaDescartar(false);
      guardar.recomecar();
      decididoDoCaixa.current = false;
      if (doCaixa) {
        // Cliente e peças do carrinho; o passo inicial (sem cliente = Cliente, senão Prazo) e, depois que as
        // peças da loja chegam, Peças se alguma não puder sair (efeito abaixo).
        setCliente(doCaixa.cliente);
        setPecas(pecasDoCarrinho(doCaixa.linhas, ehIdDeCatalogo));
        setPasso(primeiroPassoDoCaixa(doCaixa.cliente, false));
        if (!doCaixa.cliente && doCaixa.novoCliente) setNovoCliente({ busca: "", inicial: doCaixa.novoCliente });
      }
    }
    abertoAntes.current = visible;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function fechar() {
    if (ocupado) return;
    // Cliente, peça ou cadastro em andamento: confirma antes de perder (o estado vale já nesta renderização).
    if (!!cliente || pecas.length > 0 || !!novoCliente) { setConfirmaDescartar(true); return; }
    onClose();
  }
  function descartar() {
    setConfirmaDescartar(false);
    onClose();
  }

  if (!visible) return null;

  const total = totalDasPecas(pecas);
  // Já há dado preenchido (cliente, peças ou cadastro aberto): clique fora NÃO fecha (QA 28/11).
  const temDado = !!cliente || pecas.length > 0 || !!novoCliente;
  const telefoneOk = !!cliente && (!!cliente.phone || telefoneDaCondicionalValido(telefoneAvulso));

  // ── Passo 0: loja (consolidado) ─────────────────────────────────────
  if (passo === 0) {
    return (
      <Casca titulo={T.titulo} passo={0} onFechar={fechar}
        corpo={<EscolhaDaLoja lojas={lojasDoGrupo} onEscolher={(id) => { setLojaId(id); setPasso(1); }} />} />
    );
  }

  // ── Pronto (C7) ─────────────────────────────────────────────────────
  if (passo === 4 && guardar.guardada) {
    const loja = lojasDoGrupo.find((l) => l.id === lojaAtiva) || auth.company;
    return (
      <Casca
        titulo={T.tituloGuardada}
        passo={4}
        fechaPeloFundo={false}
        onFechar={onClose}
        corpo={<PassosDoFim.Pronto guardada={guardar.guardada} lojaId={lojaAtiva} lojaNome={nomeDaLojaDe(loja)} />}
        rodape={
          <PassosDoFim.RodapeDoPronto
            onNova={() => { setPasso(consolidado ? 0 : 1); setLojaId(null); setCliente(null); setTelefoneAvulso(""); setPecas([]); setFaltas(null); guardar.recomecar(); }}
            onVerNaLista={onClose}
          />
        }
      />
    );
  }

  // ── Rodapé ──────────────────────────────────────────────────────────
  const Info = ({ children, testID }: { children: string; testID?: string }) => (
    <Text style={e.footerInfo} numberOfLines={2} testID={testID || "nova-rodape-info"}>{children}</Text>
  );

  let rodape: JSX.Element;
  if (passo === 1) {
    const podeSeguir = !!cliente;
    rodape = (
      <>
        <Info>{!cliente ? T.rodapeSemCliente : !telefoneOk && tentouContinuar ? T.rodapeSemTelefone : T.rodapeCliente(cliente.name)}</Info>
        <View style={e.footerActions}>
          <Pressable style={e.btnSec} onPress={fechar} testID="nova-cancelar" accessibilityRole="button"><Text style={e.btnSecTxt}>{T.cancelar}</Text></Pressable>
          <Pressable style={[e.btnPri, !podeSeguir && e.desligado]} disabled={!podeSeguir} testID="nova-continuar" accessibilityRole="button"
            onPress={() => { if (!telefoneOk) { setTentouContinuar(true); return; } setPasso(passoDepoisDaCliente(!!doCaixa, temBloqueio)); }}>
            <Text style={e.btnPriTxt}>{T.continuar}</Text><Icon name="arrow_right" size={14} color="#fff" />
          </Pressable>
        </View>
      </>
    );
  } else if (passo === 2) {
    const podeSeguir = pecas.length > 0 && !faltas?.length && !temBloqueio;
    rodape = (
      <>
        <Info>{pecas.length ? `${T.pecas(pecas.length)} · ${fmtBRL(total)}` : T.nenhumaPeca}</Info>
        <View style={e.footerActions}>
          <Pressable style={e.btnSec} onPress={() => setPasso(1)} testID="nova-voltar" accessibilityRole="button"><Icon name="arrow_left" size={14} color={Colors.ink} /><Text style={e.btnSecTxt}>{T.voltar}</Text></Pressable>
          <Pressable style={[e.btnPri, !podeSeguir && e.desligado]} disabled={!podeSeguir} testID="nova-continuar" accessibilityRole="button" onPress={() => setPasso(3)}>
            <Text style={e.btnPriTxt}>{T.continuar}</Text><Icon name="arrow_right" size={14} color="#fff" />
          </Pressable>
        </View>
      </>
    );
  } else {
    rodape = (
      <PassosDoFim.RodapeDoPasso3 estado={estado} guardar={guardar} total={total}
        onVoltar={() => setPasso(2)} onGuardada={() => setPasso(4)} onFaltas={(f) => { setFaltas(f); setPasso(2); }} />
    );
  }

  // ── Resumo roxo ─────────────────────────────────────────────────────
  const trilho = (
    <View testID="nova-resumo">
      <Text style={e.credRot}>{T.resumo}</Text>
      <View style={e.rLinha}><Text style={e.rRot}>{T.rCliente}</Text><Text style={e.rVal}>{cliente ? cliente.name : T.rAEscolher}</Text></View>
      <View style={e.rLinha}><Text style={e.rRot}>{T.rPecas}</Text><Text style={e.rVal}>{pecas.length ? T.pecas(pecas.length) : T.rNenhuma}</Text></View>
      <PassosDoFim.LinhasDoResumo estado={estado} guardar={guardar} />
      <View style={[e.rLinha, e.rTot]}><Text style={e.rRot}>{T.rTotal}</Text><Text style={e.rTotVal} testID="nova-resumo-total">{fmtBRL(total)}</Text></View>
      <View style={e.rNota}><Icon name="hanger" size={14} color={CC.cdInk} /><Text style={e.rNotaTxt}>{T.notaNadaCobrado}</Text></View>
    </View>
  );

  const miolo = passo === 1 && novoCliente && lojaAtiva ? (
    <NovoClienteCondicional
      companyId={lojaAtiva}
      busca={novoCliente.busca}
      inicial={novoCliente.inicial}
      onCancelar={() => setNovoCliente(null)}
      onPronto={(c) => { setCliente(c); setTelefoneAvulso(""); setNovoCliente(null); }}
    />
  ) : undefined;

  const casca = (
    <Casca
      titulo={T.titulo}
      passo={passo}
      fechaPeloFundo={!temDado}
      miolo={miolo}
      trilho={trilho}
      rodape={miolo ? undefined : rodape}
      onFechar={fechar}
      corpo={
        <>
        {!!doCaixa && <VeioDoCaixa cliente={cliente} pecas={pecas} total={total} fora={doCaixa.foraDaCondicional || 0} daReserva={doCaixa.daReserva} />}
        {passo === 1 ? (
          <PassoCliente
            cliente={cliente}
            onEscolher={(c) => { setCliente(c); setTelefoneAvulso(""); setTentouContinuar(false); }}
            onNovoCliente={(busca) => setNovoCliente({ busca })}
            telefoneAvulso={telefoneAvulso}
            onTelefoneAvulso={setTelefoneAvulso}
            erroTelefone={tentouContinuar && !telefoneOk}
          />
        ) : passo === 2 ? (
          <PassoPecas
            produtos={produtos}
            carregando={carregando}
            variantesDe={variantesDe}
            acharNoServidor={acharNoServidor}
            pecas={pecas}
            bloqueios={bloqueios}
            onAdicionar={(p) => { setPecas((l) => [...l, p]); setFaltas(null); guardar.limparErro(); }}
            onTirar={(chave) => { setPecas((l) => l.filter((x) => x.chave !== chave)); setFaltas(null); guardar.limparErro(); }}
            vendeSemEstoque={vendeSemEstoque}
            faltas={faltas}
            onVerCondicional={onVerCondicional ? (id) => onVerCondicional(id, lojaAtiva) : undefined}
          />
        ) : (
          <PassosDoFim.Passo3 estado={estado} guardar={guardar} />
        )}
        </>
      }
    />
  );
  return (
    <>
      {casca}
      {confirmaDescartar && <Descartar daCaixa={!!doCaixa} daReserva={!!doCaixa?.daReserva} onContinuar={() => setConfirmaDescartar(false)} onDescartar={descartar} />}
    </>
  );
}

/** O aviso tracejado petróleo no topo: "Veio do Caixa: Marina Duarte e 2 peças (R$ 319,80)". */
function VeioDoCaixa({ cliente, pecas, total, fora, daReserva }: { cliente: ClienteDaCondicional | null; pecas: PecaDaCondicional[]; total: number; fora: number; daReserva?: boolean }) {
  return (
    <View style={[e.nota, e.notaCaixa, { marginTop: 0, marginBottom: 14 }]} testID="nova-veio-do-caixa">
      <Icon name="hanger" size={14} color={CC.cdInk} />
      <Text style={e.notaTxt}>
        {daReserva ? T.veioDaReserva : T.veioDoCaixa}{" "}
        {!!cliente && <Text style={{ fontWeight: "700", color: Colors.ink }}>{cliente.name}</Text>}
        {!!cliente && " e "}
        <Text style={{ fontWeight: "700", color: Colors.ink }}>{frasePecasDoCaixa(pecas.length)}</Text>
        {" (" + fmtBRL(total) + ")."}
        {" " + T.veioDoCaixaMudar}
        {fora > 0 ? " " + T.veioDoCaixaFora(fora) : ""}
      </Text>
    </View>
  );
}

export default NovaCondicionalModal;
