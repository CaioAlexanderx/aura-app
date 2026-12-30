import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { useState, useEffect, useMemo, type MutableRefObject } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, Platform, Switch, Linking, Image } from "react-native";
import { usePaletaDoCanal, type PaletaDoCanalTokens } from "./paletaDoCanal";
import { useAuthStore } from "@/stores/auth";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { BASE_URL } from "@/services/api";
import { Field, SectionTitle, StatusBadge, useChannelStyles, IS_WIDE } from "./shared";
import { maskPhone, maskCpfCnpj, maskDateBr, brDateToIso } from "@/utils/masks";
import { MpGatewayCard } from "./MpGatewayCard";
import { mpRecebendo } from "@/utils/mpConexao";
import { useAccent } from "@/contexts/AccentTheme";
import type { AccentTokens } from "@/contexts/AccentTheme";

import { SPECS, bannerParaPreview } from "./specsDeImagem";
import { usePaymentGateways } from "@/hooks/usePaymentGateways";
import {
  ajudaDos18, corpoDoMeuSite, formDoMeuSite, formatarPct, meuSiteAlterado, tecladoDaChavePix, dicaDoPublicado,
  escolhaDos18,
  FORMAS_NA_ENTREGA, alternarFormaNaEntrega, lerFormasNaEntrega,
  type FormDoMeuSite, type FormaNaEntrega,
} from "./meuSite";

/**
 * A tinta do nome da loja na prévia. O cartão da prévia é SEMPRE branco
 * (é a loja, não o painel): com a tinta do tema, o nome saía em
 * rgb(240,237,255) sobre branco no tema escuro — ilegível.
 */
const TINTA_DO_CARTAO = "#0F172A";

type Props = {
  config: any;
  saveConfig: (data: any) => Promise<any>;
  isSaving: boolean;
  requestDomain: (data: any) => Promise<void>;
  isRequestingDomain: boolean;
  uploadImage: (data: { type: "logo" | "banner"; content: string; content_type: string }) => Promise<any>;
  isUploadingImage: boolean;
  setupPix: (data: any) => Promise<any>;
  isSettingUpPix: boolean;
  /**
   * Contrato da Loja Digital (QA 26/09): a aba avisa quando tem alteração
   * não salva, e a tela pergunta antes de trocar de aba.
   */
  onAlteracoes?: (alterada: boolean) => void;
  /**
   * 19/10/2026 (tq-49): a tela entrega uma ref e a aba a preenche com o
   * MESMO handleSave dos botões Salvar. Serve à pergunta "Salvar antes de
   * sair?" ao trocar de aba. Resolve true quando gravou, false se falhou.
   */
  salvarRef?: MutableRefObject<(() => Promise<boolean>) | null>;
};

export function TabMeuSite({ config, saveConfig, isSaving, requestDomain, isRequestingDomain, uploadImage, isUploadingImage, setupPix, isSettingUpPix, onAlteracoes, salvarRef }: Props) {
  const cs = useChannelStyles();
  const accent = useAccent();
  const p = usePaletaDoCanal();
  const s = useMemo(() => buildStyles(accent, p), [accent, p]);
  const { company } = useAuthStore();
  const [siteName, setSiteName] = useState(config.site_name || nomeDaLojaDe(company));
  const [tagline, setTagline] = useState(config.tagline || "");
  const [description, setDescription] = useState(config.description || "");
  const [phone, setPhone] = useState(maskPhone(config.phone || ""));
  const [whatsapp, setWhatsapp] = useState(maskPhone(config.whatsapp || ""));
  const [instagram, setInstagram] = useState(config.instagram || "");
  // 02/09/2026: as tres redes do rodape da loja. O backend normaliza o @
  // (services/redesSociais.js), entao aqui e so o campo.
  const [tiktok, setTiktok] = useState(config.tiktok || "");
  const [facebook, setFacebook] = useState(config.facebook || "");
  const [address, setAddress] = useState(config.address || "");
  // primary_color continua no payload mas a UI de edicao mora em Tab Design (Rec #1)
  const [color, setColor] = useState(config.primary_color || "#7c3aed");
  const [published, setPublished] = useState(config.is_published ?? false);
  const [domainInput, setDomainInput] = useState("");
  const [domainPlan, setDomainPlan] = useState<"1year" | "2years">("1year");
  const [uploadingType, setUploadingType] = useState<"logo" | "banner" | null>(null);

  // Pix setup form
  const [showPixForm, setShowPixForm] = useState(false);
  const [pixName, setPixName] = useState("");
  const [pixCpfCnpj, setPixCpfCnpj] = useState("");
  const [pixEmail, setPixEmail] = useState("");
  const [pixPhone, setPixPhone] = useState("");
  const [pixBirthDate, setPixBirthDate] = useState("");
  const [pixCompanyType, setPixCompanyType] = useState<"MEI" | "LTDA" | "INDIVIDUAL">("MEI");

  // Pix manual (chave proxima do lojista — substitui o fluxo Asaas)
  const [pixKey, setPixKey] = useState(config.pix_key || "");
  const [pixKeyType, setPixKeyType] = useState<"CPF" | "CNPJ" | "EMAIL" | "PHONE" | "RANDOM">((config.pix_key_type as any) || "CPF");
  const [pixHolderName, setPixHolderName] = useState(config.pix_holder_name || "");
  const [pixHolderCity, setPixHolderCity] = useState(config.pix_holder_city || "");
  const [payOnDelivery, setPayOnDelivery] = useState(config.pay_on_delivery_enabled === true);
  // tq-44: formas de pagar na entrega (dinheiro, cartão na máquina, Pix na hora).
  const [payOnDeliveryMethods, setPayOnDeliveryMethods] = useState<FormaNaEntrega[]>(
    lerFormasNaEntrega(config.pay_on_delivery_methods)
  );
  const [cardEnabled, setCardEnabled] = useState(config.card_enabled !== false);
  const [parcelas, setParcelas] = useState<number | null>(config.card_max_installments ?? null);

  // Politica de troca (24/08/2026). O texto padrao NAO e escrito aqui: vem
  // do backend, do mesmo lugar que a loja usa pra renderizar o rodape. Se
  // fosse duplicado, uma correcao no texto passaria a valer na loja e nao
  // no painel — e ela leria uma politica e publicaria outra.
  const politicaPadrao = config.politica_troca_padrao || "";
  const [politica, setPolitica] = useState(config.politica_troca || "");

  // Desconto no Pix (migration 309). Guardado como TEXTO enquanto ela
  // digita: com number, apagar o campo vira NaN e o input trava.
  const [pixPct, setPixPct] = useState(String(config.pix_discount_pct ?? 0));
  // O parcelamento so aparece na loja com cartao FUNCIONANDO. Sem isso a
  // lojista escolheria "até 6x", salvaria, e nada apareceria — sem
  // explicacao nenhuma. Encontrado no QA: nenhuma loja tem MP hoje.
  // tq-96: conexão que caiu não conta — o checkout já tirou o cartão.
  const { mpGateway } = usePaymentGateways();
  const mpConfigurado = mpRecebendo(mpGateway);

  // O que está salvo no servidor — a régua de "tem alteração?".
  const [salvo, setSalvo] = useState<FormDoMeuSite>(() => formDoMeuSite(config, nomeDaLojaDe(company)));
  const [pedir18, setPedir18] = useState(salvo.pedir18);

  function aplicar(f: FormDoMeuSite) {
    setSiteName(f.siteName); setTagline(f.tagline);
    setDescription(f.description); setPhone(f.phone);
    setWhatsapp(f.whatsapp); setInstagram(f.instagram);
    setTiktok(f.tiktok); setFacebook(f.facebook);
    setAddress(f.address); setColor(f.color);
    setPublished(f.published);
    setPixKey(f.pixKey);
    setPixKeyType(f.pixKeyType);
    setPixHolderName(f.pixHolderName);
    setPixHolderCity(f.pixHolderCity);
    setPayOnDelivery(f.payOnDelivery);
    setPayOnDeliveryMethods(f.payOnDeliveryMethods);
    setCardEnabled(f.cardEnabled);
    setParcelas(f.parcelas);
    setPolitica(f.politica);
    setPixPct(f.pixPct);
    setPedir18(f.pedir18);
  }

  useEffect(() => {
    if (!config.exists) return;
    const f = formDoMeuSite(config, nomeDaLojaDe(company));
    aplicar(f);
    setSalvo(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.exists]);

  function pickImage(type: "logo" | "banner") {
    if (Platform.OS !== "web") return;
    try {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/jpeg,image/png,image/webp";
      input.style.cssText = "position:fixed;top:-100px;left:-100px;opacity:0";
      document.body.appendChild(input);
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;
        try { document.body.removeChild(input); } catch {}
        if (file.size > 5 * 1024 * 1024) { toast.error("Imagem muito grande (máx. 5 MB)"); return; }
        const reader = new FileReader();
        reader.onload = async (e) => {
          const dataUrl = e.target?.result as string;
          const base64 = dataUrl.split(",")[1];
          if (!base64) return;
          setUploadingType(type);
          try {
            await uploadImage({ type, content: base64, content_type: file.type });
          } finally {
            setUploadingType(null);
          }
        };
        reader.readAsDataURL(file);
      });
      input.click();
    } catch {}
  }

  const formAtual: FormDoMeuSite = {
    siteName, tagline, description, phone, whatsapp, instagram, tiktok, facebook, address,
    color, published, pixKey, pixKeyType, pixHolderName, pixHolderCity,
    payOnDelivery, payOnDeliveryMethods, cardEnabled, parcelas, politica, pixPct,
    pedir18, pedir18DaFrente: salvo.pedir18DaFrente,
    pedir18Escolhida: salvo.pedir18Escolhida || pedir18 !== salvo.pedir18,
  };
  const alterado = meuSiteAlterado(formAtual, salvo, politicaPadrao);
  useEffect(() => { onAlteracoes?.(alterado); }, [alterado, onAlteracoes]);
  // Saiu da aba: nada pendente por aqui.
  useEffect(() => () => onAlteracoes?.(false), [onAlteracoes]);

  async function handleSave(): Promise<boolean> {
    // Corpo com TODAS as chaves de texto, campo vazio = null (apagar).
    // Ver CHAVES_DE_TEXTO em meuSite.ts.
    const corpo = { ...corpoDoMeuSite(formAtual, politicaPadrao), ...escolhaDos18(formAtual, salvo) };
    let resposta: any;
    try {
      resposta = await saveConfig(corpo);
    } catch {
      // O hook já mostrou o erro; a edição continua na tela.
      return false;
    }
    // A tela passa a mostrar o que o servidor GRAVOU: ele apara o desconto
    // (35 vira 30) e normaliza as redes. Sem isto ela via 35 depois de
    // salvar e só descobria o 30 na loja.
    const gravado = resposta?.config
      ? formDoMeuSite({ ...config, ...resposta.config }, nomeDaLojaDe(company))
      : { ...formAtual, pixPct: formatarPct(corpo.pix_discount_pct) };
    aplicar(gravado);
    setSalvo(gravado);
    // QA fix (LJ-05, 28/09/2026): "Salvando..." voltava pro rótulo normal
    // sem nenhuma confirmação — a lojista não sabia se salvou de verdade.
    // O erro já era avisado (toast do hook); faltava o sucesso.
    toast.success("Configurações salvas.");
    return true;
  }

  // tq-96: logo depois de conectar o Mercado Pago, o cartão pergunta se liga
  // o pagamento por cartão. Grava só esse campo e marca como salvo, para não
  // virar "alteração não salva" no resto do formulário.
  async function ligarCartaoDepoisDeConectar(): Promise<void> {
    await saveConfig({ card_enabled: true });
    setCardEnabled(true);
    setSalvo((anterior) => ({ ...anterior, cardEnabled: true }));
  }

  // Sem lista de dependências de propósito: a ref sempre aponta para o
  // handleSave da renderização atual (formulário e `salvo` em dia).
  useEffect(() => {
    if (!salvarRef) return;
    salvarRef.current = handleSave;
    return () => { salvarRef.current = null; };
  });

  async function handleRequestDomain() {
    const d = domainInput.trim().toLowerCase();
    if (!d || !d.includes(".")) { toast.error("Informe um domínio válido (ex: meunegocio.com.br)"); return; }
    await requestDomain({ domain: d, plan: domainPlan }); setDomainInput("");
  }

  async function handleSetupPix() {
    if (!pixName.trim()) { toast.error("Informe o nome ou razão social"); return; }
    if (!pixEmail.trim()) { toast.error("Informe o e-mail"); return; }
    if (!pixCpfCnpj.trim()) { toast.error("Informe o CPF ou CNPJ"); return; }
    if (!pixPhone.trim()) { toast.error("Informe o celular"); return; }

    // Asaas exige data de nascimento para CPF (INDIVIDUAL) e MEI
    const requiresDob = pixCompanyType === "INDIVIDUAL" || pixCompanyType === "MEI";
    let isoBirthDate: string | null = null;
    if (requiresDob) {
      if (!pixBirthDate.trim()) {
        toast.error("Informe a data de nascimento");
        return;
      }
      isoBirthDate = brDateToIso(pixBirthDate);
      if (!isoBirthDate) {
        toast.error("Data de nascimento inválida (use DD/MM/AAAA)");
        return;
      }
    }

    await setupPix({
      name: pixName.trim(),
      email: pixEmail.trim(),
      cpf_cnpj: pixCpfCnpj.trim(),
      mobile_phone: pixPhone.trim(),
      company_type: pixCompanyType,
      birth_date: isoBirthDate || undefined,
    });
    setShowPixForm(false);
  }

  const slug = config.slug || (siteName || "minha-loja").toLowerCase().replace(/\s+/g, "-").slice(0, 40);
  const storefrontUrl = config.storefront_url || `${BASE_URL}/storefront/${slug}/page`;
  const hasDomain = config.custom_domain && config.custom_domain_status !== "none";
  const asaasConfigured = !!(company as any)?.asaas_subconta_id;
  const dobRequired = pixCompanyType === "INDIVIDUAL" || pixCompanyType === "MEI";

  // Fase 3 — Rec #9: mini-mockup le banner[0] enabled+image se houver.
  // QA fix (LJ-01, 28/09/2026): bannerParaPreview ignora banner sem
  // conteúdo (banner de fábrica) — ver o comentário em specsDeImagem.ts.
  const banners: any[] = Array.isArray(config.banners) ? config.banners : [];
  const heroBanner = bannerParaPreview(banners);
  const heroImage: string | null = heroBanner?.image_url || null;
  const heroHeadline: string = (heroBanner?.headline || tagline || description || "Bem-vindo ao nosso site").toString();
  const mockHeight = IS_WIDE ? 180 : 140;

  const PIX_KEY_TYPES: { value: "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "RANDOM"; label: string }[] = [
    { value: "CPF", label: "CPF" },
    { value: "CNPJ", label: "CNPJ" },
    { value: "EMAIL", label: "E-mail" },
    { value: "PHONE", label: "Celular" },
    { value: "RANDOM", label: "Aleatória" },
  ];

  const PIX_TYPES: { value: "MEI" | "LTDA" | "INDIVIDUAL"; label: string }[] = [
    { value: "MEI", label: "MEI" },
    { value: "LTDA", label: "Empresa (LTDA/SA)" },
    { value: "INDIVIDUAL", label: "Pessoa Física" },
  ];

  function copyStorefrontUrl() {
    if (Platform.OS === "web" && typeof navigator !== "undefined") {
      try { navigator.clipboard?.writeText(storefrontUrl); } catch {}
    }
    toast.info("Link copiado!");
  }

  return (
    <View>
      {/* Mini-mockup, NAO sticky.
          Ele era sticky pra acompanhar a lojista enquanto ela mexia nas
          configuracoes. Mas esta aba e nome, telefone, endereco e Pix —
          nada disso muda o visual da loja, entao o preview grudado nao
          respondia a nada e so cobria o formulario (no QA ele escondia o
          botao "Salvar pagamentos"). O preview que reage ao que se mexe
          vive na aba Design, onde ele tem o que refletir.

          Aqui ele continua como cabecalho: e onde estao "Copiar link" e
          "Ver loja". */}
      <View style={s.mockupWrap}>
        <View style={s.mockupFrame}>
          {/* Mini-topbar */}
          <View style={s.mockupTopbar}>
            <View style={s.mockupLogoSlot}>
              {config.logo_url ? (
                <Image source={{ uri: config.logo_url }} style={s.mockupLogoImg} resizeMode="cover" />
              ) : (
                <View style={[s.mockupLogoFallback, { backgroundColor: color }]}>
                  <Text style={s.mockupLogoInitial}>{(siteName || "A").charAt(0).toUpperCase()}</Text>
                </View>
              )}
            </View>
            <Text style={[s.mockupBrand, { color: TINTA_DO_CARTAO }]} numberOfLines={1}>{siteName || "Meu Negócio"}</Text>
            <View style={[s.mockupStatus, { backgroundColor: published ? p.greenD : p.bg4 }]}>
              <View style={[s.mockupStatusDot, { backgroundColor: published ? p.green : p.ink3 }]} />
              {/* AA fix (QA LJ-48): "Publicada" em p.green sobre p.greenD
                  dava 2,24:1 — p.greenInk é a variante escura, só pro texto. */}
              <Text style={[s.mockupStatusText, { color: published ? p.greenInk : p.ink3 }]}>
                {published ? "Publicada" : "Rascunho"}
              </Text>
            </View>
          </View>

          {/* Mini-hero/banner — usa imagem do banner ou gradiente da cor primaria */}
          <View style={[s.mockupHero, { height: mockHeight, backgroundColor: color }]}>
            {heroImage ? (
              <Image source={{ uri: heroImage }} style={s.mockupHeroImg} resizeMode="cover" />
            ) : null}
            {/* Overlay com darken sutil pra dar leitura do texto */}
            <View style={s.mockupHeroOverlay} pointerEvents="none" />
            <View style={s.mockupHeroContent} pointerEvents="none">
              <Text style={s.mockupHeroHeadline} numberOfLines={2}>{heroHeadline}</Text>
              <View style={s.mockupHeroCta}>
                <View style={s.mockupHeroCtaInner} />
              </View>
            </View>
          </View>
        </View>

        {/* Acoes abaixo do mockup */}
        <View style={s.mockupActions}>
          <Pressable onPress={copyStorefrontUrl} style={s.mockupBtnGhost} accessibilityRole="button">
            <Icon name="copy" size={13} color={accent.primaryStrong} />
            <Text style={s.mockupBtnGhostText}>Copiar link</Text>
          </Pressable>
          {Platform.OS === "web" && (
            <Pressable onPress={() => Linking.openURL(storefrontUrl)} style={s.mockupBtnPrimary} accessibilityRole="link">
              <Icon name="globe" size={13} color="#fff" />
              <Text style={s.mockupBtnPrimaryText}>Ver loja</Text>
            </Pressable>
          )}
        </View>
        <View style={s.mockupUrlRow}>
          <Icon name="globe" size={11} color={p.ink3} />
          <Text style={s.mockupUrlText} numberOfLines={1}>{storefrontUrl}</Text>
        </View>
      </View>

      <SectionTitle title="Informações do negócio" />
      <View style={cs.card}>
        <View style={cs.switchRow}>
          <View style={{ flex: 1 }}><Text style={cs.switchLabel}>Site publicado</Text><Text style={cs.switchHint}>{dicaDoPublicado(published, salvo.published)}</Text></View>
          <Switch value={published} onValueChange={setPublished} trackColor={{ true: p.green, false: p.bg4 }} thumbColor="#fff" />
        </View>
        <View style={cs.divider} />
        <Field label="Nome do negócio" value={siteName} onChange={setSiteName} placeholder="Ex: Ateliê da Helena · Personalizados" />
        <Field label="Slogan (opcional)" value={tagline} onChange={setTagline} placeholder="Qualidade que fala por si" />
        <Field label="Descrição" value={description} onChange={setDescription} placeholder="Conte sobre seu negócio..." multiline />
        <Field label="WhatsApp" value={whatsapp} onChange={(v) => setWhatsapp(maskPhone(v))} placeholder="(12) 99999-0000" />
        <Field label="Instagram" value={instagram} onChange={setInstagram} placeholder="@seunegocio" />
        <Field label="TikTok" value={tiktok} onChange={setTiktok} placeholder="@seunegocio" />
        <Field label="Facebook" value={facebook} onChange={setFacebook} placeholder="@seunegocio" />
        <Text style={cs.hint}>
          Cada rede preenchida vira um ícone no rodapé da sua loja. Pode colar o @ ou o link do perfil.
        </Text>
        <Field label="Telefone" value={phone} onChange={(v) => setPhone(maskPhone(v))} placeholder="(12) 3333-0000" />
        <Field label="Endereço" value={address} onChange={setAddress} placeholder="Rua Principal, 100 - Jacarei/SP" />
        <Pressable onPress={handleSave} disabled={isSaving} style={[cs.saveBtn, isSaving && { opacity: 0.6 }]}><Text style={cs.saveBtnText}>{isSaving ? "Salvando..." : "Salvar configurações"}</Text></Pressable>
      </View>

      {/* Logo (cor principal e capa/banner foram movidas pra Tab Design — Rec #1) */}
      <SectionTitle title="Logo" />
      <View style={cs.card}>
        <Text style={cs.hint}>Imagem que aparece no cabeçalho da loja. Cor principal e banners ficam em Design.</Text>

        <Text style={cs.fieldLabel}>Logo</Text>
        <View style={s.imgRow}>
          <View style={s.logoPreview}>
            {config.logo_url ? (
              <Image source={{ uri: config.logo_url }} style={{ width: "100%", height: "100%", borderRadius: 12 }} resizeMode="cover" />
            ) : (
              <View style={[s.logoPlaceholder, { backgroundColor: color }]}>
                <Text style={s.logoInitial}>{(siteName || "A").charAt(0).toUpperCase()}</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            {/* PNG TRANSPARENTE, e a spec diz por que: logo com fundo
                branco vira um quadrado visivel sobre a cor da loja. */}
            <Text style={s.imgHint}>{SPECS.logo.resumo}</Text>
            {Platform.OS === "web" && (
              <Pressable
                onPress={() => pickImage("logo")}
                disabled={isUploadingImage}
                style={[s.imgBtn, isUploadingImage && uploadingType === "logo" && { opacity: 0.6 }]}
              >
                <Icon name="upload" size={13} color={accent.primaryStrong} />
                <Text style={s.imgBtnText}>{uploadingType === "logo" ? "Enviando..." : config.logo_url ? "Trocar logo" : "Enviar logo"}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>

      {/* Pagamentos — chave Pix manual + entrega */}
      <SectionTitle title="Pagamentos" />
      <View style={cs.card}>
        <Text style={cs.hint}>Como você quer receber dos clientes? Pode marcar mais de uma opção.</Text>

        {/* Migration 121: toggle independente das credenciais MP.
            Default true. Quando false, has_card vira false mesmo com credenciais. */}
        <View style={cs.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={cs.switchLabel}>Aceitar cartão de crédito</Text>
            <Text style={cs.switchHint}>{cardEnabled ? (mpConfigurado ? "O cliente vê a opção de cartão no checkout." : "Conecte o Mercado Pago logo abaixo para o cartão aparecer na loja.") : "Cartão desativado — cliente só vê Pix e/ou pagamento na entrega"}</Text>
          </View>
          <Switch value={cardEnabled} onValueChange={setCardEnabled} trackColor={{ true: p.green, false: p.bg4 }} thumbColor="#fff" />
        </View>

        {/* Migration 301 — parcelamento MOSTRADO na pagina do produto.
            O numero e declarado por ela: a tabela de gateway guarda
            credencial e nada mais, e o Mercado Pago so decide parcelas no
            checkout. Melhor a lojista dizer a politica dela do que a loja
            inventar um numero. */}
        {cardEnabled ? (
          <View style={{ paddingTop: 10, gap: 8 }}>
            <Text style={cs.fieldLabel}>Parcelamento mostrado na loja</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {[null, 2, 3, 4, 6, 10, 12].map((n) => {
                const sel = (parcelas ?? null) === n;
                return (
                  <Pressable
                    key={String(n)}
                    onPress={() => setParcelas(n)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: sel }}
                    style={{
                      paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
                      borderWidth: 1,
                      borderColor: sel ? accent.primary : p.border,
                      backgroundColor: sel ? accent.primarySoft : "transparent",
                    }}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: sel ? "800" : "600", color: sel ? accent.primary : p.ink2 }}>
                      {n === null ? "Não mostrar" : `até ${n}x`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={cs.hint}>
              {!mpConfigurado
                ? "Conecte o Mercado Pago abaixo para o parcelamento aparecer na loja. Sem cartão funcionando, anunciar parcela seria promessa que a loja não cumpre."
                : parcelas
                  ? `A página do produto passa a mostrar "ou ${parcelas}x de ...". Parcela mínima de R$ 5: produto barato mostra menos vezes.`
                  : "A loja mostra só o preço à vista."}
            </Text>
          </View>
        ) : null}

        <View style={cs.divider} />

        {/* Toggle: pagamento na entrega */}
        <View style={cs.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={cs.switchLabel}>Aceitar pagamento na entrega</Text>
            <Text style={cs.switchHint}>Cliente paga em dinheiro/cartão no momento da entrega ou retirada</Text>
          </View>
          <Switch value={payOnDelivery} onValueChange={setPayOnDelivery} trackColor={{ true: p.green, false: p.bg4 }} thumbColor="#fff" />
        </View>
        {payOnDelivery ? (
          <View testID="formas-na-entrega" style={{ marginTop: 10, gap: 8 }}>
            <Text style={cs.fieldLabel}>Como você recebe na porta?</Text>
            {FORMAS_NA_ENTREGA.map((f) => {
              const marcada = payOnDeliveryMethods.includes(f.valor);
              return (
                <Pressable
                  key={f.valor}
                  testID={`forma-na-entrega-${f.valor}`}
                  onPress={() => setPayOnDeliveryMethods((atuais) => alternarFormaNaEntrega(atuais, f.valor))}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: marcada }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
                >
                  <View style={{
                    width: 20, height: 20, borderRadius: 5, borderWidth: 1.5,
                    borderColor: marcada ? accent.primary : p.border,
                    backgroundColor: marcada ? accent.primary : "transparent",
                    alignItems: "center", justifyContent: "center",
                  }}>
                    {marcada ? <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800", lineHeight: 15 }}>✓</Text> : null}
                  </View>
                  <Text style={{ fontSize: 13.5, color: p.ink, fontWeight: "600" }}>{f.rotulo}</Text>
                </Pressable>
              );
            })}
            <Text style={cs.hint}>
              {payOnDeliveryMethods.length
                ? "O cliente escolhe uma dessas formas no checkout (no dinheiro, diz para quanto é o troco). O pedido chega em Pedidos para você aceitar, com o tempo de preparo, ou recusar. O estoque só baixa quando você aceita, e o valor entra no Financeiro como a receber até você marcar entregue."
                : "Marque as formas que você recebe para o cliente escolher no checkout e você aceitar cada pedido antes de preparar. Sem nenhuma marcada, o pedido entra já confirmado, como hoje."}
            </Text>
          </View>
        ) : null}
        {/* Confirmação de 18 anos: sai ligada na frente Adega e bar; depois
            que a lojista mexe, vale a escolha dela. A linha de chave já traz
            a régua de baixo. */}
        {pedir18 === undefined ? <View style={cs.divider} /> : (
          <>
            {payOnDelivery ? <View style={cs.divider} /> : null}
            <View style={[cs.switchRow, { marginBottom: 14 }]}>
              <View style={{ flex: 1 }}>
                <Text style={cs.switchLabel}>Pedir confirmação de 18 anos</Text>
                <Text style={cs.switchHint}>
                  {ajudaDos18(pedir18, !!formAtual.pedir18Escolhida, !!formAtual.pedir18DaFrente)}
                </Text>
              </View>
              <Switch
                testID="pedir-18-anos"
                accessibilityLabel="Pedir confirmação de 18 anos"
                value={pedir18}
                onValueChange={setPedir18}
                trackColor={{ true: p.green, false: p.bg4 }}
                thumbColor="#fff"
              />
            </View>
          </>
        )}

        {/* Form chave Pix manual */}
        <Text style={[cs.fieldLabel, { marginBottom: 4 }]}>Chave Pix (recebimento online)</Text>
        <Text style={[cs.hint, { marginTop: 0, marginBottom: 12 }]}>
          Cliente paga via Pix copia-e-cola, anexa o comprovante e você aprova manualmente em Pedidos.
        </Text>

        <Text style={cs.fieldLabel}>Tipo da chave</Text>
        <View style={s.typeRow}>
          {PIX_KEY_TYPES.map(t => (
            <Pressable
              key={t.value}
              onPress={() => { setPixKeyType(t.value); setPixKey(""); }}
              style={[s.typeBtn, pixKeyType === t.value && s.typeBtnActive]}
            >
              <Text style={[s.typeBtnText, pixKeyType === t.value && s.typeBtnTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={cs.fieldLabel}>Chave</Text>
        <TextInput
          style={cs.input}
          value={pixKey}
          onChangeText={(v) => {
            if (pixKeyType === "CPF" || pixKeyType === "CNPJ") setPixKey(maskCpfCnpj(v));
            else if (pixKeyType === "PHONE") setPixKey(maskPhone(v));
            else setPixKey(v);
          }}
          placeholder={
            pixKeyType === "CPF" ? "000.000.000-00" :
            pixKeyType === "CNPJ" ? "00.000.000/0000-00" :
            pixKeyType === "EMAIL" ? "voce@exemplo.com" :
            pixKeyType === "PHONE" ? "(11) 99999-0000" :
            "00000000-0000-0000-0000-000000000000"
          }
          placeholderTextColor={p.ink3}
          // Numérico só para CPF, CNPJ e celular; e-mail abre o teclado
          // com @ e a aleatória, o de texto.
          {...tecladoDaChavePix(pixKeyType, pixKey)}
          autoCorrect={false}
        />

        <Field label="Nome do recebedor" value={pixHolderName} onChange={setPixHolderName} placeholder="Nome que aparece para o cliente no app do banco" />
        <Field label="Cidade do recebedor" value={pixHolderCity} onChange={setPixHolderCity} placeholder="São Paulo" />

        {/* Migration 309 — desconto no Pix.
            Fica aqui, junto da chave, e não em Design: é decisão de
            pagamento, não de visual. Só aceita número, e o teclado no
            celular abre numérico. */}
        <Field
          label="Desconto para quem pagar no Pix (%)"
          value={pixPct}
          onChange={(v) => setPixPct(v.replace(/[^0-9.,]/g, "").slice(0, 5))}
          placeholder="0"
          inputMode="decimal"
          keyboardType="decimal-pad"
          testID="pix-pct"
        />
        <Text style={cs.hint}>
          {Number(pixPct.replace(",", ".")) > 0
            ? `Cada produto vai mostrar "ou R$ X no Pix" com ${formatarPct(pixPct)}% a menos. Deixe 0 para não mostrar nada.`
            : "Com 0, o preço no Pix não aparece. Preencha para mostrar o desconto em cada produto da loja."}
        </Text>
        {Number(pixPct.replace(",", ".")) > 30 ? (
          <View style={cs.infoCard}>
            <Icon name="alert" size={13} color={accent.primaryStrong} />
            <Text style={cs.infoText}>
              O máximo é 30%. Vamos salvar 30 — se você quis dizer R$ 30 de desconto,
              este campo não é o lugar: ele trabalha em porcentagem.
            </Text>
          </View>
        ) : null}

        {asaasConfigured && (
          <View style={cs.infoCard}>
            <Icon name="alert" size={13} color={accent.primaryStrong} />
            <Text style={cs.infoText}>
              Conta Asaas legada ativa. A chave Pix manual cadastrada acima passa a prevalecer no checkout.
            </Text>
          </View>
        )}

        <Pressable onPress={handleSave} disabled={isSaving} style={[cs.saveBtn, isSaving && { opacity: 0.6 }, { marginTop: 12 }]}>
          <Text style={cs.saveBtnText}>{isSaving ? "Salvando..." : "Salvar pagamentos"}</Text>
        </Pressable>
      </View>

      {/* MP Fase 0 (20/05/2026): cartao de credito via Mercado Pago.
          Card autonomo — gerencia proprio estado via usePaymentGateways hook. */}
      <MpGatewayCard cartaoLigado={cardEnabled} onLigarCartao={ligarCartaoDepoisDeConectar} />

      {/* Trocas e devolucoes (24/08/2026).
          O rodape da loja publica esse texto. Nenhuma das lojas escreveria
          uma politica do zero — nenhuma preencheu nem o aviso da faixa
          superior — entao o campo ja nasce com o padrao dentro, editavel.
          Ele fica logo abaixo de Pagamentos porque as duas coisas respondem
          a mesma pergunta do cliente: da pra confiar em comprar aqui. */}
      <SectionTitle title="Trocas e devoluções" />
      <View style={cs.card}>
        <Text style={cs.hint}>
          Esse texto aparece no rodapé da sua loja. Já deixamos preenchido com o prazo
          que a lei garante ao cliente. Se você troca em mais dias ou tem alguma regra
          própria, reescreva do seu jeito.
        </Text>

        <View style={{ height: 10 }} />

        <Field
          label="O que você oferece em troca ou devolução"
          value={politica || politicaPadrao}
          onChange={setPolitica}
          placeholder={politicaPadrao}
          multiline
        />

        {politica.trim() && politica.trim() !== politicaPadrao.trim() ? (
          <Pressable onPress={() => setPolitica("")} accessibilityRole="button">
            <Text style={[cs.hint, { color: accent.primaryStrong, fontWeight: "700" }]}>
              Voltar ao texto sugerido
            </Text>
          </Pressable>
        ) : null}

        <View style={cs.infoCard}>
          <Icon name="alert" size={13} color={accent.primaryStrong} />
          <Text style={cs.infoText}>
            Prometa só o que você consegue cumprir: o que estiver escrito aqui vale
            para o cliente.
          </Text>
        </View>

        <Pressable onPress={handleSave} disabled={isSaving} style={[cs.saveBtn, isSaving && { opacity: 0.6 }, { marginTop: 12 }]}>
          <Text style={cs.saveBtnText}>{isSaving ? "Salvando..." : "Salvar política"}</Text>
        </Pressable>
      </View>

      <SectionTitle title="Domínio personalizado" />
      <View style={cs.card}>
        {hasDomain ? (
          <View>
            <View style={s.domainRow}><Icon name="globe" size={16} color={accent.primaryStrong} /><Text style={s.domainName}>{config.custom_domain}</Text><StatusBadge status={config.custom_domain_status} /></View>
            {config.custom_domain_status === "pending_dns" && <View style={cs.infoCard}><Icon name="alert" size={13} color={p.amber} /><Text style={cs.infoText}>A equipe Aura vai configurar seu domínio em até 48h úteis.</Text></View>}
          </View>
        ) : (
          <View>
            <Text style={s.domainDesc}>Registre um domínio .com.br exclusivo. Configurado pela equipe Aura.</Text>
            <Text style={cs.fieldLabel}>Duração</Text>
            <View style={s.planRow}>
              <Pressable onPress={() => setDomainPlan("1year")} style={[s.planBtn, domainPlan === "1year" && s.planBtnActive]}>
                <Text style={[s.planBtnLabel, domainPlan === "1year" && s.planBtnLabelActive]}>1 ano</Text>
                <Text style={[s.planBtnPrice, domainPlan === "1year" && s.planBtnLabelActive]}>R$ 80</Text>
              </Pressable>
              <Pressable onPress={() => setDomainPlan("2years")} style={[s.planBtn, domainPlan === "2years" && s.planBtnActive]}>
                <Text style={[s.planBtnLabel, domainPlan === "2years" && s.planBtnLabelActive]}>2 anos</Text>
                {/* AA fix (QA LJ-48): p.green em 10px sobre branco dava 2,54:1. */}
                <Text style={[s.planBtnPrice, domainPlan === "2years" && s.planBtnLabelActive]}>R$ 152 <Text style={{ fontSize: 10, color: p.greenInk }}>(-5%)</Text></Text>
              </Pressable>
            </View>
            <Text style={[cs.fieldLabel, { marginTop: 12 }]}>Domínio desejado</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput style={[cs.input, { flex: 1 }]} value={domainInput} onChangeText={setDomainInput} placeholder="meunegocio.com.br" placeholderTextColor={p.ink3} autoCapitalize="none" autoCorrect={false} />
              <Pressable onPress={handleRequestDomain} disabled={isRequestingDomain} style={[s.domainBtn, isRequestingDomain && { opacity: 0.6 }]}><Text style={s.domainBtnText}>{isRequestingDomain ? "..." : "Solicitar"}</Text></Pressable>
            </View>
            <View style={cs.infoCard}><Icon name="alert" size={13} color={accent.primaryStrong} /><Text style={cs.infoText}>Após solicitar, a equipe Aura confirma e configura em até 48h úteis.</Text></View>
          </View>
        )}
      </View>
    </View>
  );
}

function buildStyles(accent: AccentTokens, p: PaletaDoCanalTokens) {
  return StyleSheet.create({
  // Fase 3 — Rec #9: mini-mockup (substitui o preview plano)
  mockupWrap: {
    backgroundColor: p.bg3,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: p.border2,
    padding: 10,
    marginBottom: 16,
    gap: 8,
  },
  mockupFrame: {
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: p.border,
    backgroundColor: "#fff",
  },
  mockupTopbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: p.border,
  },
  mockupLogoSlot: {
    width: 26,
    height: 26,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: p.bg4,
    flexShrink: 0,
  },
  mockupLogoImg: { width: "100%", height: "100%" },
  mockupLogoFallback: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  mockupLogoInitial: { fontSize: 14, fontWeight: "800", color: "#fff" },
  mockupBrand: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: p.ink,
  },
  mockupStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexShrink: 0,
  },
  mockupStatusDot: { width: 5, height: 5, borderRadius: 3 },
  mockupStatusText: { fontSize: 10, fontWeight: "700" },
  mockupHero: {
    width: "100%",
    overflow: "hidden",
    position: "relative",
    alignItems: "flex-start",
    justifyContent: "flex-end",
  },
  mockupHeroImg: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    width: "100%",
    height: "100%",
  },
  mockupHeroOverlay: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.18)",
  },
  mockupHeroContent: {
    padding: 14,
    gap: 8,
    width: "70%",
  },
  mockupHeroHeadline: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 17,
    textShadowColor: "rgba(0,0,0,0.3)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  mockupHeroCta: {
    width: 80,
    height: 18,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.9)",
    alignItems: "center",
    justifyContent: "center",
  },
  mockupHeroCtaInner: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: p.ink,
    opacity: 0.5,
  },
  mockupActions: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 2,
  },
  mockupBtnGhost: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    // Alvo de toque de 44 px no celular (QA 26/09).
    minHeight: IS_WIDE ? undefined : 44,
    borderRadius: 8,
    backgroundColor: p.bg4,
    borderWidth: 1,
    borderColor: p.border,
  },
  // WCAG AA: 11px magenta sobre p.bg4 cinza claro ~3.4:1 — peso 700 puxa pro critério "bold ≥14px" (3:1).
  mockupBtnGhostText: { fontSize: 11, color: accent.primaryStrong, fontWeight: "700" },
  mockupBtnPrimary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: IS_WIDE ? undefined : 44,
    borderRadius: 8,
    backgroundColor: accent.primary,
  },
  mockupBtnPrimaryText: { fontSize: 11, color: "#fff", fontWeight: "700" },
  mockupUrlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 2,
  },
  mockupUrlText: { flex: 1, fontSize: 10, color: p.ink3, fontWeight: "500" },

  // Identidade visual
  imgRow: { flexDirection: "row", alignItems: "flex-start", gap: 16, marginBottom: 4 },
  logoPreview: { width: 80, height: 80, borderRadius: 14, borderWidth: 1, borderColor: p.border, overflow: "hidden", flexShrink: 0 },
  logoPlaceholder: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  logoInitial: { fontSize: 28, fontWeight: "800", color: "#fff" },
  imgHint: { fontSize: 11, color: p.ink3, lineHeight: 16 },
  imgBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: p.bg4, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: p.border, alignSelf: "flex-start" },
  // WCAG AA: 12px magenta sobre p.bg4 — peso 700 garante leitura sob Studio.
  imgBtnText: { fontSize: 12, color: accent.primaryStrong, fontWeight: "700" },
  bannerPreview: { width: "100%", height: 100, borderRadius: 10, borderWidth: 1, borderColor: p.border, overflow: "hidden" },
  bannerPlaceholder: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center", gap: 6 },
  bannerPlaceholderText: { fontSize: 12, fontWeight: "600" },
  // Pagamentos
  pixRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  pixIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  pixTitle: { fontSize: 13, fontWeight: "700", color: p.ink, marginBottom: 3 },
  pixDesc: { fontSize: 11, color: p.ink3, lineHeight: 16 },
  pixBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, flexShrink: 0 },
  pixBadgeText: { fontSize: 10, fontWeight: "700" },
  activatePixBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: accent.primary, borderRadius: 12, paddingVertical: 14, marginTop: 4 },
  activatePixBtnText: { fontSize: 14, fontWeight: "700", color: "#fff" },
  pixForm: { backgroundColor: p.bg4, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: p.border2 },
  pixFormTitle: { fontSize: 13, fontWeight: "700", color: p.ink, marginBottom: 4 },
  pixFormHint: { fontSize: 11, color: p.ink3, lineHeight: 16, marginBottom: 12 },
  typeRow: { flexDirection: "row", gap: 8, marginBottom: 12, flexWrap: "wrap" },
  typeBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1.5, borderColor: p.border, backgroundColor: p.bg3 },
  typeBtnActive: { borderColor: accent.border, backgroundColor: accent.primarySoft },
  typeBtnText: { fontSize: 12, color: p.ink3, fontWeight: "600" },
  // WCAG AA: 12px magenta sobre primarySoft (#EFF6FF) — peso 700 obrigatório no estado ativo.
  typeBtnTextActive: { color: accent.primaryStrong, fontWeight: "700" },
  pixCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: p.border, alignItems: "center" },
  pixCancelBtnText: { fontSize: 13, color: p.ink3, fontWeight: "600" },
  pixConfirmBtn: { flex: 2, paddingVertical: 12, borderRadius: 10, backgroundColor: accent.primary, alignItems: "center" },
  pixConfirmBtnText: { fontSize: 13, color: "#fff", fontWeight: "700" },
  // Dominio
  domainDesc: { fontSize: 12, color: p.ink3, lineHeight: 18, marginBottom: 16 },
  domainRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  domainName: { flex: 1, fontSize: 14, color: p.ink, fontWeight: "600" },
  domainBtn: { backgroundColor: accent.primary, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, flexShrink: 0 },
  domainBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  planRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  planBtn: { flex: 1, backgroundColor: p.bg4, borderRadius: 12, padding: 14, borderWidth: 2, borderColor: p.border, alignItems: "center", gap: 4 },
  planBtnActive: { borderColor: accent.border, backgroundColor: accent.primarySoft },
  planBtnLabel: { fontSize: 13, color: p.ink3, fontWeight: "600" },
  planBtnPrice: { fontSize: 18, color: p.ink3, fontWeight: "800" },
  // WCAG AA: 13px magenta sobre primarySoft — peso 700 no ativo.
  planBtnLabelActive: { color: accent.primaryStrong, fontWeight: "700" },
  });
}
