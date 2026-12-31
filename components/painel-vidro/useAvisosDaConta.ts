// ============================================================
// AURA. — Os avisos da conta no Painel, em fila (28/12/2026)
//
// Substitui as faixas empilhadas (e-mail, WhatsApp do cadastro, instalar no
// celular, ligar avisos, completar cadastro). Cada um mantém a regra de quando
// aparece; aqui só se junta, na ordem, e o Painel mostra um por vez.
//
// "Agora não" fica lembrado neste aparelho por 14 dias. Instalar e ligar
// avisos seguem a lembrança que já tinham, a mesma do Caixa e de Configurações.
// O mês da loja (30/12/2026) entra na mesma fila do dia 1º ao dia 7. Abre a
// fila até a pessoa ver o mês; depois passa para o fim, para não segurar os outros.
// Cobrança não entra na fila: continua no alto da tela, sem "Agora não".
// ============================================================
import { useEffect, useState } from "react";
import { Linking, Platform, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { authApi, companiesApi, request } from "@/services/api";
import { ativarAviso, estadoDoAviso, type EstadoDoAviso } from "@/services/webPush";
import { useAuthStore } from "@/stores/auth";
import { useInstalarApp } from "@/hooks/useInstalarApp";
import { useMesDaLoja } from "@/hooks/useMesDaLoja";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { toast } from "@/components/Toast";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { MOD_MES_DA_LOJA, ROTA_MES_DA_LOJA, TEXTOS_DO_MES, mesAnterior, naJanelaDoPainel } from "@/components/mes-da-loja/regras";
import { TEXTO_DO_CONVITE, conviteDispensado, dispensarConvite, podeVerConvite } from "@/utils/avisosNoCelular";
import { permissionsQueryKey } from "@/utils/permissionsQueryKey";
import { FALHA_AO_REENVIAR, reenviarConfirmacao } from "@/utils/reenviarConfirmacao";
import { TEXTOS_ZAP_NO_PAINEL, handshakeDoMe, linkDoHandshake, type HandshakeDoMe } from "@/utils/whatsappDoCadastro";
import { adiar, foiAdiado } from "./regras/lembranca";
import { faltaNoCadastro, textoDoCadastro } from "./regras/cadastro";

export type ChaveDeAviso = "email" | "whatsapp" | "instalar" | "avisos" | "cadastro" | "mes";
export type AvisoDaConta = {
  chave: ChaveDeAviso;
  texto: string;
  botao: string;
  ocupado?: boolean;
  agir: () => void;
  agoraNao: () => void;
};

/** Mesmo corte do menu: até 768 px é celular (Sidebar x barra de baixo). */
export const LARGURA_CELULAR = 768;
const WEB = Platform.OS === "web";

export function useAvisosDaConta(): { fila: AvisoDaConta[]; guiaDoIphone: boolean; fecharGuia: () => void } {
  const { user, company, companyLogo, token, isDemo, isStaff, consolidatedView } = useAuthStore() as any;
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cid: string | null = company?.id || null;
  const ligado = !!token && !!user && !!cid && !isDemo && !consolidatedView;
  const [adiados, setAdiados] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState<ChaveDeAviso | null>(null);
  const [guiaDoIphone, setGuia] = useState(false);
  const instalar = useInstalarApp();
  // Completar o cadastro é nas Configurações: sem acesso a elas, sem aviso.
  const visiveis = useVisibleModules();
  const podeCadastro = visiveis.has("configuracoes");
  const hoje = hojeEmSaoPaulo(new Date());
  const mes = useMesDaLoja(mesAnterior(hoje), ligado && naJanelaDoPainel(hoje) && visiveis.has(MOD_MES_DA_LOJA)).data;

  const idDaLembranca = (c: ChaveDeAviso) => c + "." + (c === "email" ? user?.id : cid);
  const calado = (c: ChaveDeAviso) => adiados.includes(idDaLembranca(c)) || foiAdiado(idDaLembranca(c));
  const calar = (c: ChaveDeAviso, lembrar = true) => {
    if (lembrar) adiar(idDaLembranca(c));
    setAdiados((l) => [...l, idDaLembranca(c)]);
  };
  async function fazer(c: ChaveDeAviso, acao: () => Promise<void>, falhou: string) {
    if (ocupado) return;
    setOcupado(c);
    try { await acao(); } catch (e: any) { toast.error(e?.message || falhou); } finally { setOcupado(null); }
  }

  // ── o que cada aviso precisa saber ────────────────────────
  // WhatsApp do cadastro: uma leitura do /auth/me ao abrir, sem repetir.
  const zap = useQuery<HandshakeDoMe | null>({
    queryKey: ["whatsapp-handshake", cid],
    enabled: ligado && !isStaff,
    retry: false, staleTime: Infinity, gcTime: 30 * 60_000, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async () => { try { return handshakeDoMe(await authApi.meSession()); } catch { return null; } },
  });
  const perfil = useQuery({
    queryKey: ["company-profile", cid],
    queryFn: () => companiesApi.getProfile(cid as string),
    enabled: ligado,
    staleTime: 30_000,
  });
  const permissoes = useQuery({
    queryKey: permissionsQueryKey(company?.id, consolidatedView),
    queryFn: () => request<any>("/auth/my-permissions"),
    enabled: !!token && WEB,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const [push, setPush] = useState<EstadoDoAviso | "carregando">("carregando");
  useEffect(() => {
    if (!WEB || !ligado || conviteDispensado()) return;
    let vivo = true;
    estadoDoAviso().then((e) => { if (vivo) setPush(e); }).catch(() => { if (vivo) setPush("indisponivel"); });
    return () => { vivo = false; };
  }, [ligado]);

  const fecharGuia = () => { setGuia(false); instalar.dispensar(); };
  if (!ligado) return { fila: [], guiaDoIphone: false, fecharGuia };

  // ── a fila ────────────────────────────────────────────────
  const fila: AvisoDaConta[] = [];

  if (!user.email_verified) fila.push({
    chave: "email", texto: "Confirme seu e-mail para não perder o acesso à conta.", botao: "Confirmar e-mail",
    agir: () => fazer("email", reenviarConfirmacao, FALHA_AO_REENVIAR),
    agoraNao: () => calar("email"),
  });

  // NOVO (fora do mockup): o texto do WhatsApp e o do cadastro vêm das faixas antigas.
  const codigo = zap.data && zap.data.estado !== "confirmado" ? zap.data : null;
  if (codigo) fila.push({
    chave: "whatsapp", texto: TEXTOS_ZAP_NO_PAINEL.titulo + ". " + TEXTOS_ZAP_NO_PAINEL.sub(codigo.codigo), botao: TEXTOS_ZAP_NO_PAINEL.botao,
    agir: () => {
      // Num toque só, síncrono: senão o navegador bloqueia a aba.
      const url = linkDoHandshake(codigo.codigo);
      if (WEB) window.open(url, "_blank", "noopener");
      else Linking.openURL(url).catch(() => {});
    },
    agoraNao: () => calar("whatsapp"),
  });

  const daParaInstalar = instalar.podeInstalar || instalar.ehIphone;
  if (WEB && width <= LARGURA_CELULAR && !instalar.instalado && !instalar.dispensado && daParaInstalar) fila.push({
    chave: "instalar", texto: "Instale a Aura no celular para vender de qualquer lugar.", botao: "Instalar",
    agir: () => {
      if (instalar.ehIphone) { setGuia(true); return; }
      fazer("instalar", async () => {
        const r = await instalar.instalar();
        if (r === "aceito") toast.success("Aura instalada! Procure o ícone na tela inicial.");
        else if (r === "indisponivel") toast.error("O navegador não ofereceu a instalação agora. Tente de novo mais tarde.");
      }, "Não foi possível instalar agora.");
    },
    agoraNao: instalar.dispensar,
  });

  // Ligar avisos: só quem decide (dona, admin, acesso total), uma vez por aparelho.
  const decide = (company?.member_role || "owner") === "owner" || podeVerConvite(permissoes.data);
  if (push === "inativo" && decide && !conviteDispensado()) {
    const chega = () => { dispensarConvite(); calar("avisos", false); };
    fila.push({
      chave: "avisos", texto: "Ligue os avisos de venda e de estoque neste aparelho.", botao: "Ligar avisos",
      agir: () => fazer("avisos", async () => {
        const novo = await ativarAviso(cid as string);
        setPush(novo);
        if (novo === "ativo") { toast.success(TEXTO_DO_CONVITE.ligado); chega(); }
        else if (novo === "bloqueado") { toast.error(TEXTO_DO_CONVITE.bloqueado); chega(); }
      }, "Não foi possível ligar os avisos agora."),
      agoraNao: chega,
    });
  }

  const falta = podeCadastro && perfil.isSuccess ? faltaNoCadastro({ perfil: perfil.data, company, email: user?.email, logo: companyLogo }) : [];
  if (falta.length) fila.push({
    chave: "cadastro", texto: textoDoCadastro(falta), botao: "Completar nas Configurações",
    agir: () => router.push("/configuracoes" as any),
    agoraNao: () => calar("cadastro"),
  });

  if (mes?.mostrar && naJanelaDoPainel(hoje)) {
    const visto = "mes-visto." + cid;
    fila[foiAdiado(visto) ? "push" : "unshift"]({
      chave: "mes", texto: TEXTOS_DO_MES.aviso(mes.mes), botao: TEXTOS_DO_MES.verMes,
      agir: () => { adiar(visto); router.push(ROTA_MES_DA_LOJA as any); },
      agoraNao: () => calar("mes"),
    });
  }

  return { fila: fila.filter((a) => !calado(a.chave)).map((a) => ({ ...a, ocupado: ocupado === a.chave })), guiaDoIphone, fecharGuia };
}
