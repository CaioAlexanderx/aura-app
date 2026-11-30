import { useState, useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { useFocusEffect } from "expo-router";
import { companiesApi } from "@/services/api";
import { syncProfileCache } from "./shared";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { toast } from "@/components/Toast";
import { resultadoDoErro, type Resultado } from "@/hooks/useCampoQueSalva";

/** Os campos do perfil que salvam sozinhos, um por vez (PUT /profile só com o campo que mudou). */
export type CampoDoPerfil = "trade_name" | "email" | "phone" | "address";

export const MENSAGEM_DE_DEMONSTRACAO = "No modo demonstrativo as alterações não são salvas.";

/**
 * O perfil da loja em Configurações: carrega o perfil e grava UM campo por vez (`salvarCampo`).
 * Quem salva sozinho é o campo (useCampoQueSalva); aqui ficam o PUT, a resposta e os efeitos
 * (empresa do store, caches, lista de lojas e o aviso da loja online).
 */
export function useConfigProfile() {
  const { user, company, setCompanyLogo, isDemo } = useAuthStore();
  const queryClient = useQueryClient();

  const [companyName, setCompanyName] = useState(nomeDaLojaDe(company));
  const [address,     setAddress]     = useState("");
  // Sem e-mail da loja, o campo fica vazio (a tela oferece o e-mail de acesso como atalho): mostrar o de
  // acesso aqui faria parecer que a loja já tem e-mail, e nada estaria gravado.
  const [email,       setEmail]       = useState("");
  const [phone,       setPhone]       = useState("");
  const [cnpj,        setCnpj]        = useState("");
  // 20/10/2026: conta sem CNPJ, cadastrada com CPF (backend: migration 400).
  const [cpf,         setCpf]         = useState("");
  const [taxRegime,   setTaxRegime]   = useState("");
  // A razão social só aparece em Documento se veio no perfil.
  const [legalName,   setLegalName]   = useState("");
  // Só a primeira leitura mostra "Carregando": reler o perfil ao voltar para a tela não pode tirar os campos de cena.
  const [loading,     setLoading]     = useState(true);
  const carregouRef = useRef(false);
  // Os valores salvos mais novos, para o cache do perfil não gravar o que ficou velho no render.
  const salvosRef = useRef({ companyName: "", cnpj: "", email: "", phone: "", address: "" });
  salvosRef.current = { companyName, cnpj, email: email || user?.email || "", phone, address };
  // O aviso "O nome da sua loja online também mudou." sai uma vez por sessão de edição do nome.
  const avisouSiteRef = useRef(false);

  const loadProfile = useCallback(async () => {
    if (!company?.id || isDemo) { setLoading(false); return; }
    if (!carregouRef.current) setLoading(true);
    try {
      const p = await companiesApi.getProfile(company.id);
      const name = nomeDaLojaDe(p) || nomeDaLojaDe(company);
      const em   = p.email      || "";
      const ph   = p.phone      || "";
      const addr = p.address    || "";
      const cn   = p.cnpj       || "";
      setCpf(p.cpf || "");
      setLegalName(p.legal_name || "");
      const reg  = p.tax_regime || "";
      setCompanyName(name); setCnpj(cn); setEmail(em);
      setPhone(ph); setAddress(addr); setTaxRegime(reg);
      carregouRef.current = true;
      // P1 #5: Load logo from server if available
      if (p.logo_url && !useAuthStore.getState().companyLogo) {
        setCompanyLogo(p.logo_url);
      }
      syncProfileCache({ companyName: name, cnpj: cn, email: em || user?.email || "", phone: ph, address: addr });
    } catch {} finally { setLoading(false); }
  }, [company?.id]);

  useFocusEffect(useCallback(() => { loadProfile(); }, [loadProfile]));

  /** O nome da loja online pode mudar de novo: nova sessão de edição do nome. */
  function novaSessaoDeEdicaoDoNome() { avisouSiteRef.current = false; }

  async function salvarCampo(campo: CampoDoPerfil, valor: string): Promise<Resultado> {
    const atual: any = useAuthStore.getState().company || company;
    if (!atual?.id) return { ok: false, tipo: "servidor", mensagem: "Escolha uma loja para salvar." };
    if (isDemo) return { ok: false, tipo: "servidor", mensagem: MENSAGEM_DE_DEMONSTRACAO };
    try {
      const res: any = await companiesApi.updateProfile(atual.id, { [campo]: valor.trim() });
      // A resposta é a verdade: o telefone volta normalizado, o nome com a regra do backend.
      if (campo === "trade_name") setCompanyName(res.trade_name !== undefined ? (res.trade_name || res.name || "") : valor.trim());
      if (campo === "email") setEmail(res.email !== undefined ? res.email : valor.trim());
      if (campo === "phone") setPhone(res.phone !== undefined ? res.phone : valor.trim());
      if (campo === "address") setAddress(res.address !== undefined ? res.address : valor.trim());
      // 21/11/2026: o nome novo vale na hora em todo o app (topo, Caixa,
      // fechamento, etiqueta, mensagens de WhatsApp), sem sair e entrar.
      // A regra é a de utils/nomeDaLoja.ts: fantasia, senão razão social.
      const empresaNova = {
        trade_name: res.trade_name !== undefined ? (res.trade_name || null) : (atual.trade_name ?? null),
        legal_name: res.legal_name !== undefined ? (res.legal_name || null) : (atual.legal_name ?? null),
        name: res.name || atual.name,
      };
      useAuthStore.getState().updateCompany({ ...empresaNova, name: nomeDaLojaDe(empresaNova) || atual.name } as any);
      // Telas que leem o perfil (Painel, banner) e o seletor de lojas.
      queryClient.invalidateQueries({ queryKey: ["company-profile", atual.id] });
      useAuthStore.getState().loadCompanies().catch(() => {});
      const s = salvosRef.current;
      syncProfileCache({
        companyName: campo === "trade_name" ? (res.trade_name || res.name || valor.trim()) : s.companyName,
        cnpj: s.cnpj,
        email: campo === "email" ? (res.email || valor.trim()) : s.email,
        phone: campo === "phone" ? (res.phone || valor.trim()) : s.phone,
        address: campo === "address" ? (res.address || valor.trim()) : s.address,
      });
      // 23/11/2026 (decisão do Caio): o backend renomeia a loja online quando
      // o nome dela era o nome antigo da loja, e avisa em site_name_atualizado.
      if (res.site_name_atualizado === true && !avisouSiteRef.current) {
        avisouSiteRef.current = true;
        toast.info("O nome da sua loja online também mudou.");
      }
      return { ok: true };
    } catch (err: any) {
      return resultadoDoErro(err, "Não deu para salvar agora.");
    }
  }

  function onCnpjSaved(newCnpj: string, preview: { name: string; address: string } | null) {
    setCnpj(newCnpj);
    if (preview) {
      if (!companyName.trim()) setCompanyName(preview.name);
      if (!address.trim()) setAddress(preview.address);
    }
    syncProfileCache({
      companyName: companyName || preview?.name || "",
      cnpj: newCnpj, email, phone,
      address: address || preview?.address || "",
    });
  }

  // P1 #5: Save logo URL to company profile
  async function saveLogoUrl(url: string) {
    if (!company?.id) return;
    try {
      await companiesApi.updateProfile(company.id, { logo_url: url });
    } catch {}
  }

  async function removeLogoUrl() {
    if (!company?.id) return;
    try {
      await companiesApi.updateProfile(company.id, { logo_url: "" });
    } catch {}
  }

  return {
    companyName, address, email, phone,
    cnpj, cpf, taxRegime, legalName,
    loading,
    salvarCampo, novaSessaoDeEdicaoDoNome,
    onCnpjSaved,
    saveLogoUrl, removeLogoUrl,
  };
}
