// ============================================================
// AURA. — Canal Digital · Aba Entrega (Fase 5 + polish 20/05/2026)
// Configura retirada e entrega:
//  • Retirada: endereço + ETA livre
//  • Entrega: modo de cobrança (flat | distance | neighborhood), CEP origem,
//    faixas por km (até 3), frete grátis acima de, ETA livre
//  • Horário de funcionamento (seg–dom)
//  • Preview do checkout do cliente
// Backend (PR paralelo) faz geocoding via BrasilAPI quando
// origin_zip é salvo. Frontend só envia o CEP em dígitos.
//
// Polish 20/05/2026:
//  • Inputs com prefixo R$ ganham borderRight separando prefixo
//    do valor + max-width 220 (cabe placeholder sem truncar)
//  • Modo de cobrança vira 2 mode-cards com descrição
//  • Separadores horizontais entre sub-seções
//  • CEP geolocalizado mostra badge verde de sucesso
//  • Empty state das faixas com CTA proeminente
//  • Frete grátis em sub-card destacado
//  • Mobile (<480px): mode-grid stack 1 coluna
// ============================================================
import { useState, useEffect, useRef, useMemo } from "react";
import {
  View, Text, StyleSheet, Pressable, TextInput, Switch, ActivityIndicator, Dimensions,
  type TextInputProps,
} from "react-native";
import { usePaletaDoCanal, type PaletaDoCanalTokens } from "./paletaDoCanal";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { IS_WIDE, Field, useChannelStyles } from "./shared";
import { useAccent } from "@/contexts/AccentTheme";
import type { AccentTokens } from "@/contexts/AccentTheme";
import {
  AVISO_SEM_RECEBIMENTO, desligarPedeConfirmacao, semComoReceber, textosDoPrazo,
  type CampoDeRecebimento,
  avisoDoDia, horarioPodeSalvar, situacaoDoDia,
  bairrosParaSalvar, escreverValor, lerValor, linhasDosBairros, type LinhaDeBairro,
} from "./entrega";
import { BairrosDaEntrega } from "./BairrosDaEntrega";
import { CampoComFoco, MolduraDoCampo, SEM_CONTORNO } from "./focoDoCampo";

// Narrow mode: phones estreitas (<480px) precisam stack do mode-grid
const NARROW = Dimensions.get("window").width < 480;

// ============================================================
// Tipos & defaults
// ============================================================
type PricingMode = "flat" | "distance" | "neighborhood";

function lerModo(v: any): PricingMode {
  return v === "distance" || v === "neighborhood" ? v : "flat";
}

type DistanceTier = { max_km: number; fee: number };

type BusinessHourDay = { open: string; close: string; closed?: boolean };

type BusinessHours = {
  seg: BusinessHourDay;
  ter: BusinessHourDay;
  qua: BusinessHourDay;
  qui: BusinessHourDay;
  sex: BusinessHourDay;
  sab: BusinessHourDay;
  dom: BusinessHourDay;
};

const DAYS: Array<{ key: keyof BusinessHours; label: string }> = [
  { key: "seg", label: "Seg" },
  { key: "ter", label: "Ter" },
  { key: "qua", label: "Qua" },
  { key: "qui", label: "Qui" },
  { key: "sex", label: "Sex" },
  { key: "sab", label: "Sáb" },
  { key: "dom", label: "Dom" },
];

const DEFAULT_HOURS: BusinessHours = {
  seg: { open: "09:00", close: "18:00", closed: false },
  ter: { open: "09:00", close: "18:00", closed: false },
  qua: { open: "09:00", close: "18:00", closed: false },
  qui: { open: "09:00", close: "18:00", closed: false },
  sex: { open: "09:00", close: "18:00", closed: false },
  sab: { open: "09:00", close: "13:00", closed: false },
  dom: { open: "", close: "", closed: true },
};

// ============================================================
// Normalizadores defensivos
// ============================================================
function normalizeHours(input: any): BusinessHours {
  if (!input || typeof input !== "object") return DEFAULT_HOURS;
  const out: any = {};
  for (const { key } of DAYS) {
    const d = input[key];
    if (d && typeof d === "object") {
      out[key] = {
        open: typeof d.open === "string" ? d.open : "",
        close: typeof d.close === "string" ? d.close : "",
        closed: !!d.closed || (!d.open && !d.close),
      };
    } else {
      out[key] = { open: "", close: "", closed: true };
    }
  }
  return out as BusinessHours;
}

function normalizeTiers(input: any): DistanceTier[] {
  if (!Array.isArray(input)) return [];
  return input
    .slice(0, 3)
    .map((t: any) => ({
      max_km: Number.isFinite(parseFloat(t?.max_km)) ? parseFloat(t.max_km) : 0,
      fee: Number.isFinite(parseFloat(t?.fee)) ? parseFloat(t.fee) : 0,
    }))
    .filter((t) => t.max_km > 0 || t.fee >= 0);
}

// ============================================================
// Helpers de parse/format
// ============================================================
/** O texto digitado fica como está quando já diz o valor salvo. */
const manterTexto = (salvo: number | null) => (atual: string) =>
  lerValor(atual) === salvo ? atual : escreverValor(salvo);

/** 2.5 vira "2,5"; zero, vazio. */
const escreverKm = (n: number) => (n ? String(n).replace(".", ",") : "");

/** Campo de número que guarda o texto da lojista: "12," não vira "12,00" no meio da digitação. */
function CampoDeNumero({ valor, escrever, aoMudar, ...resto }: {
  valor: number; escrever: (n: number) => string; aoMudar: (n: number) => void;
} & Omit<TextInputProps, "value" | "onChangeText">) {
  const [texto, setTexto] = useState(escrever(valor));
  useEffect(() => {
    setTexto((atual) => ((lerValor(atual) ?? 0) === valor ? atual : escrever(valor)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);
  return (
    <TextInput
      {...resto}
      value={texto}
      onChangeText={(v) => {
        setTexto(v);
        const n = lerValor(v);
        if (n != null || !v.trim()) aoMudar(n ?? 0);
      }}
    />
  );
}

function maskZip(v: string): string {
  const digits = (v || "").replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 5) return digits;
  return digits.slice(0, 5) + "-" + digits.slice(5);
}

function zipDigits(v: string): string {
  return (v || "").replace(/\D/g, "").slice(0, 8);
}

function maskTime(v: string): string {
  const digits = (v || "").replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return digits.slice(0, 2) + ":" + digits.slice(2);
}

function isValidTime(v: string): boolean {
  if (!v) return true; // vazio = fechado, ok
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  if (!m) return false;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  return h >= 0 && h <= 23 && min >= 0 && min <= 59;
}

// ============================================================
// Componente principal
// ============================================================
type Props = {
  config: any;
  saveConfig: (data: any) => Promise<any>;
  isSaving: boolean;
  /** Qual vitrine: o Studio vende sob encomenda e o prazo é em dias úteis. */
  vitrine?: "comum" | "studio";
  /** Contrato da Loja Digital: a aba avisa quando tem escolha pendente. */
  onAlteracoes?: (alterada: boolean) => void;
};

export function TabEntrega({ config, saveConfig, isSaving, vitrine = "comum", onAlteracoes }: Props) {
  const cs = useChannelStyles();
  const accent = useAccent();
  const p = usePaletaDoCanal();
  const s = useMemo(() => buildStyles(accent, p), [accent, p]);

  // --- State ----------------------------------------------------
  const [pickupEnabled, setPickupEnabled] = useState(config.pickup_enabled !== false);
  const [deliveryEnabled, setDeliveryEnabled] = useState(!!config.delivery_enabled);

  const [pickupAddress, setPickupAddress] = useState<string>(config.pickup_address || "");
  const [pickupEtaText, setPickupEtaText] = useState<string>(config.pickup_eta_text || "");
  const [deliveryEtaText, setDeliveryEtaText] = useState<string>(config.delivery_eta_text || "");

  // Pedido mínimo e taxa por bairro (tq-45 e tq-46): só com o servidor que
  // já conhece os campos. A vitrine Studio tem checkout próprio, que não os
  // usa: lá a tela segue com as duas opções de sempre.
  const temRegrasNovas = vitrine !== "studio" && Array.isArray(config.delivery_neighborhoods);
  const modoSalvo: PricingMode =
    config.delivery_pricing_mode === "neighborhood" && !temRegrasNovas ? "flat" : lerModo(config.delivery_pricing_mode);
  const [pricingMode, setPricingMode] = useState<PricingMode>(modoSalvo);
  const [bairros, setBairros] = useState<LinhaDeBairro[]>(linhasDosBairros(config.delivery_neighborhoods));
  // Nenhum bairro valendo na loja. Com uma linha pela metade, quem vale ainda é
  // a lista já salva: o aviso só aparece quando é verdade.
  const semBairroValendo = bairrosParaSalvar(bairros).length === 0
    && (modoSalvo !== "neighborhood" || !bairros.length || !config.delivery_neighborhoods?.length);
  const [minimoText, setMinimoText] = useState<string>(escreverValor(config.delivery_min_order_amount));

  const [deliveryFeeText, setDeliveryFeeText] = useState<string>(
    escreverValor(config.delivery_fee)
  );

  const [originZipMasked, setOriginZipMasked] = useState<string>(maskZip(config.origin_zip || ""));

  const [tiers, setTiers] = useState<DistanceTier[]>(normalizeTiers(config.delivery_distance_tiers));

  const [freeAboveText, setFreeAboveText] = useState<string>(
    config.delivery_free_above_amount != null ? escreverValor(config.delivery_free_above_amount) : ""
  );

  const [businessHours, setBusinessHours] = useState<BusinessHours>(
    normalizeHours(config.business_hours)
  );

  // "Aberta 24 horas" e um estado proprio, nao uma grade preenchida de
  // 00:00 as 23:59 nos sete dias. Ver migration 310 no backend: dizer 24h
  // por horario deixava a loja Fechada no ultimo minuto de cada dia.
  const [alwaysOpen, setAlwaysOpen] = useState<boolean>(config.always_open === true);

  // --- Sync com config externo ---------------------------------
  useEffect(() => { setPickupEnabled(config.pickup_enabled !== false); }, [config.pickup_enabled]);
  useEffect(() => { setDeliveryEnabled(!!config.delivery_enabled); }, [config.delivery_enabled]);
  useEffect(() => { setPickupAddress(config.pickup_address || ""); }, [config.pickup_address]);
  useEffect(() => { setPickupEtaText(config.pickup_eta_text || ""); }, [config.pickup_eta_text]);
  useEffect(() => { setDeliveryEtaText(config.delivery_eta_text || ""); }, [config.delivery_eta_text]);
  useEffect(() => { setPricingMode(modoSalvo); }, [modoSalvo]);
  // A resposta do próprio salvamento não mexe no que está na tela: a lojista
  // pode já estar digitando a próxima linha.
  const bairrosEnviados = useRef<string | null>(null);
  const bairrosDoServidor = JSON.stringify(config.delivery_neighborhoods ?? null);
  useEffect(() => {
    if (bairrosEnviados.current === bairrosDoServidor) return;
    bairrosEnviados.current = null;
    setBairros(linhasDosBairros(config.delivery_neighborhoods));
  }, [bairrosDoServidor]);
  useEffect(() => {
    const salvo = config.delivery_min_order_amount ?? null;
    setMinimoText((atual) => ((lerValor(atual) || null) === salvo ? atual : escreverValor(salvo)));
  }, [config.delivery_min_order_amount]);
  useEffect(() => { setDeliveryFeeText(manterTexto(config.delivery_fee ?? null)); }, [config.delivery_fee]);
  useEffect(() => { setOriginZipMasked(maskZip(config.origin_zip || "")); }, [config.origin_zip]);
  const faixasEnviadas = useRef<string | null>(null);
  const faixasDoServidor = JSON.stringify(normalizeTiers(config.delivery_distance_tiers));
  useEffect(() => {
    if (faixasEnviadas.current === faixasDoServidor) return;
    faixasEnviadas.current = null;
    setTiers(normalizeTiers(config.delivery_distance_tiers));
  }, [faixasDoServidor]);
  useEffect(() => {
    setFreeAboveText(manterTexto(config.delivery_free_above_amount ?? null));
  }, [config.delivery_free_above_amount]);
  useEffect(() => {
    setBusinessHours(normalizeHours(config.business_hours));
  }, [JSON.stringify(config.business_hours)]);
  useEffect(() => { setAlwaysOpen(config.always_open === true); }, [config.always_open]);

  // --- Save debounce 800ms -------------------------------------
  // O patch ACUMULA até o timer disparar: antes cada chamada trocava o
  // patch inteiro, e ligar a retirada e mexer no prazo em menos de 800 ms
  // salvava só o prazo.
  const saveTimer = useRef<any>(null);
  const patchPendente = useRef<Record<string, any>>({});
  function scheduleSave(patch: Record<string, any>) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    patchPendente.current = { ...patchPendente.current, ...patch };
    saveTimer.current = setTimeout(async () => {
      const corpo = patchPendente.current;
      patchPendente.current = {};
      try {
        await saveConfig(corpo);
      } catch (err: any) {
        toast.error(err?.message || "Erro ao salvar entrega");
      }
    }, 800);
  }

  // Saiu da aba com um salvamento na fila (trocar de aba monta a tela de
  // novo): salva AGORA em vez de esperar o timer de uma tela que acabou.
  useEffect(() => () => {
    if (!saveTimer.current) return;
    clearTimeout(saveTimer.current);
    const corpo = patchPendente.current;
    patchPendente.current = {};
    if (Object.keys(corpo).length) saveConfig(corpo).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Sem retirada nem entrega: pergunta antes -------------------
  // QA 26/09: desligar as duas salvava calado, e a loja passava a aceitar
  // pedido que o cliente não tinha como receber.
  const [confirmarDesligar, setConfirmarDesligar] = useState<CampoDeRecebimento | null>(null);
  useEffect(() => { onAlteracoes?.(!!confirmarDesligar); }, [confirmarDesligar, onAlteracoes]);
  useEffect(() => () => onAlteracoes?.(false), [onAlteracoes]);

  function aplicarRecebimento(campo: CampoDeRecebimento, v: boolean) {
    if (campo === "pickup_enabled") setPickupEnabled(v);
    else setDeliveryEnabled(v);
    scheduleSave({ [campo]: v });
  }

  // --- Handlers de toggles -------------------------------------
  function handlePickupToggle(v: boolean) {
    if (desligarPedeConfirmacao("pickup_enabled", v, { pickup: pickupEnabled, delivery: deliveryEnabled })) {
      setConfirmarDesligar("pickup_enabled");
      return;
    }
    setConfirmarDesligar(null);
    aplicarRecebimento("pickup_enabled", v);
  }
  function handleDeliveryToggle(v: boolean) {
    if (desligarPedeConfirmacao("delivery_enabled", v, { pickup: pickupEnabled, delivery: deliveryEnabled })) {
      setConfirmarDesligar("delivery_enabled");
      return;
    }
    setConfirmarDesligar(null);
    aplicarRecebimento("delivery_enabled", v);
  }
  // Nao apaga business_hours ao ligar: se a lojista desligar depois, a
  // grade que ela preencheu continua la. O backend ignora enquanto
  // always_open estiver ligado.
  function handleAlwaysOpenToggle(v: boolean) {
    setAlwaysOpen(v);
    scheduleSave({ always_open: v });
  }

  // --- Handlers de campos texto livres -------------------------
  function handlePickupAddress(v: string) {
    setPickupAddress(v);
    scheduleSave({ pickup_address: v });
  }
  function handlePickupEta(v: string) {
    setPickupEtaText(v);
    scheduleSave({ pickup_eta_text: v });
  }
  function handleDeliveryEta(v: string) {
    setDeliveryEtaText(v);
    scheduleSave({ delivery_eta_text: v });
  }

  // --- Modo de cobrança ---------------------------------------
  function handlePricingMode(v: PricingMode) {
    setPricingMode(v);
    // Por bairro sem nenhum bairro deixaria a loja sem entrega: o modo só
    // vale quando o primeiro bairro estiver pronto (handleBairros).
    if (v === "neighborhood" && bairrosParaSalvar(bairros).length === 0) {
      scheduleSave({ delivery_pricing_mode: modoSalvo });
      return;
    }
    scheduleSave({ delivery_pricing_mode: v });
  }

  function handleBairros(linhas: LinhaDeBairro[]) {
    const tirouLinha = linhas.length < bairros.length;
    setBairros(linhas);
    const lista = bairrosParaSalvar(linhas);
    // Todas as linhas pela metade: espera terminar, em vez de apagar a lista.
    if (!lista.length && !tirouLinha) return;
    bairrosEnviados.current = JSON.stringify(lista);
    scheduleSave({
      delivery_neighborhoods: lista,
      ...(lista.length ? { delivery_pricing_mode: "neighborhood" } : {}),
    });
  }

  // --- Pedido mínimo ------------------------------------------
  function handleMinimo(v: string) {
    setMinimoText(v);
    const n = lerValor(v);
    if (v.trim() && n == null) return;
    scheduleSave({ delivery_min_order_amount: n || null });
  }

  // --- Taxa única ---------------------------------------------
  function handleDeliveryFee(v: string) {
    setDeliveryFeeText(v);
    const n = lerValor(v);
    if (v.trim() && n == null) return;
    scheduleSave({ delivery_fee: n ?? 0 });
  }

  // --- CEP origem ---------------------------------------------
  function handleOriginZip(v: string) {
    const masked = maskZip(v);
    setOriginZipMasked(masked);
    const digits = zipDigits(masked);
    // Só persiste quando vazio ou 8 dígitos (válido)
    if (digits.length === 0 || digits.length === 8) {
      scheduleSave({ origin_zip: digits });
    }
  }

  // --- Frete grátis acima --------------------------------------
  function handleFreeAbove(v: string) {
    setFreeAboveText(v);
    const n = lerValor(v);
    if (v.trim() && n == null) return;
    scheduleSave({ delivery_free_above_amount: n });
  }

  // --- Tiers --------------------------------------------------
  function persistTiers(next: DistanceTier[]) {
    // Ordena por max_km asc e filtra inválidos antes de salvar
    const cleaned = next
      .map((t) => ({
        max_km: Number.isFinite(parseFloat(String(t.max_km))) ? parseFloat(String(t.max_km)) : 0,
        fee: Number.isFinite(parseFloat(String(t.fee))) ? parseFloat(String(t.fee)) : 0,
      }))
      .filter((t) => t.max_km > 0 && t.fee >= 0)
      .sort((a, b) => a.max_km - b.max_km);
    faixasEnviadas.current = JSON.stringify(cleaned);
    scheduleSave({ delivery_distance_tiers: cleaned });
  }

  function addTier() {
    if (tiers.length >= 3) {
      toast.info("Máximo de 3 faixas");
      return;
    }
    // Sugere max_km um pouco acima da última faixa
    const last = tiers[tiers.length - 1];
    const suggestedKm = last ? last.max_km + 5 : 5;
    const next: DistanceTier[] = [...tiers, { max_km: suggestedKm, fee: 0 }];
    setTiers(next);
    persistTiers(next);
  }

  function removeTier(idx: number) {
    const next = tiers.filter((_, i) => i !== idx);
    setTiers(next);
    persistTiers(next);
  }

  function updateTier(idx: number, patch: Partial<DistanceTier>) {
    const next = tiers.map((t, i) => (i === idx ? { ...t, ...patch } : t));
    setTiers(next);
    persistTiers(next);
  }

  // --- Horário ------------------------------------------------
  function updateHourDay(key: keyof BusinessHours, patch: Partial<BusinessHourDay>) {
    const nextDay: BusinessHourDay = { ...businessHours[key], ...patch };
    const isClosed = !nextDay.open && !nextDay.close;
    nextDay.closed = isClosed;
    const next: BusinessHours = { ...businessHours, [key]: nextDay };
    setBusinessHours(next);
    // Só salva a grade inteira válida (19/10/2026): HH:MM, os dois campos
    // preenchidos (ou os dois vazios) e fechamento diferente da abertura.
    // Fechar depois da meia-noite (18:00 às 02:00) vale. Salvar um dia pela
    // metade poria o selo "Fechada" e o aviso "será entregue a partir de..."
    // errados na vitrine enquanto a lojista ainda digita.
    if (horarioPodeSalvar(DAYS.map(({ key: k }) => next[k]))) {
      scheduleSave({ business_hours: next });
    }
  }

  // --- Estado derivado: geocoding ------------------------------
  const originZipDigits = zipDigits(originZipMasked);
  const hasGeocode =
    pricingMode === "distance" &&
    originZipDigits.length === 8 &&
    config.origin_lat != null &&
    config.origin_lng != null;
  const geocodeFailed =
    pricingMode === "distance" &&
    originZipDigits.length === 8 &&
    (config.origin_lat == null || config.origin_lng == null);

  // --- Preview do checkout -------------------------------------
  const previewFlatPrice =
    pricingMode === "flat"
      ? lerValor(deliveryFeeText) ?? 0
      : tiers.length > 0
        ? tiers[0].fee
        : 0;
  const previewTierLabel =
    pricingMode === "distance" && tiers.length > 0
      ? `Até ${escreverKm(tiers[0].max_km)} km`
      : "";
  const prazo = textosDoPrazo(vitrine);
  const titulo = (icone: string, texto: string) => (
    <View style={s.cardTitleRow}>
      <Icon name={icone as any} size={16} color={accent.primaryStrong} />
      <Text style={s.cardTitle}>{texto}</Text>
    </View>
  );

  // ============================================================
  // Render
  // ============================================================
  return (
    <View>
      <View style={s.tabIntro}>
        <Icon name="info" size={14} color={accent.primaryStrong} />
        <Text style={s.tabIntroText}>
          Configure como o cliente recebe o pedido: retirada, entrega ou ambos. Tudo aparece direto no checkout da sua loja.
        </Text>
      </View>

      {confirmarDesligar ? (
        <View style={[s.warnBox, { marginTop: 0, marginBottom: 12 }]} accessibilityRole="alert" testID="confirmar-sem-recebimento">
          <Icon name="alert" size={14} color={p.amber} />
          <View style={{ flex: 1, gap: 10 }}>
            <Text style={s.warnText}>
              {AVISO_SEM_RECEBIMENTO} Desligar {confirmarDesligar === "pickup_enabled" ? "a retirada" : "a entrega"} mesmo assim?
            </Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <Pressable
                onPress={() => setConfirmarDesligar(null)}
                accessibilityRole="button"
                style={s.confirmBtnGhost}
              >
                <Text style={s.confirmBtnGhostText}>Manter ligada</Text>
              </Pressable>
              <Pressable
                onPress={() => { const campo = confirmarDesligar; setConfirmarDesligar(null); aplicarRecebimento(campo, false); }}
                accessibilityRole="button"
                style={s.confirmBtn}
              >
                <Text style={s.confirmBtnText}>Desligar mesmo assim</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : semComoReceber(pickupEnabled, deliveryEnabled) ? (
        <View style={[s.warnBox, { marginTop: 0, marginBottom: 12 }]} accessibilityRole="alert" testID="aviso-sem-recebimento">
          <Icon name="alert" size={14} color={p.amber} />
          <Text style={s.warnText}>{AVISO_SEM_RECEBIMENTO} Ligue a retirada ou a entrega.</Text>
        </View>
      ) : null}

      {/* Cards grid */}
      <View style={IS_WIDE ? s.gridWide : s.gridStack}>
        {/* ---------------- Card 1: Retirada ---------------- */}
        <View style={[cs.card, IS_WIDE && s.gridCell]}>
          <View style={s.cardHead}>
            {titulo("store", "Retirada no local")}
            <Switch
              testID="toggle-retirada"
              accessibilityLabel="Retirada no local"
              value={pickupEnabled}
              onValueChange={handlePickupToggle}
              trackColor={{ false: accent.border, true: accent.primary }}
              thumbColor="#fff"
            />
          </View>

          {pickupEnabled ? (
            <View style={{ marginTop: 6 }}>
              <Field
                comFoco
                label="Endereço de retirada"
                value={pickupAddress}
                onChange={handlePickupAddress}
                placeholder="Ex: Rua das Flores, 123 — Centro, Jacareí/SP"
                multiline
              />
              <Text style={s.helper}>
                Aparece para o cliente no checkout depois que ele escolhe "Retirar". Pode ser diferente do endereço do negócio.
              </Text>

              <View style={s.sectionSep} />

              <Field
                comFoco
                label="Tempo para ficar pronto"
                value={pickupEtaText}
                onChange={handlePickupEta}
                placeholder={prazo.retiradaPlaceholder}
              />
              <Text style={s.helper}>
                {prazo.retiradaAjuda}
              </Text>
            </View>
          ) : (
            <Text style={s.disabledHint}>
              Cliente não verá opção de retirar na loja.
            </Text>
          )}
        </View>

        {/* ---------------- Card 2: Entrega ---------------- */}
        <View style={[cs.card, IS_WIDE && s.gridCell]}>
          <View style={s.cardHead}>
            {titulo("truck", "Entrega a domicílio")}
            <Switch
              testID="toggle-entrega"
              accessibilityLabel="Entrega a domicílio"
              value={deliveryEnabled}
              onValueChange={handleDeliveryToggle}
              trackColor={{ false: accent.border, true: accent.primary }}
              thumbColor="#fff"
            />
          </View>

          {deliveryEnabled ? (
            <View style={{ marginTop: 6 }}>
              {/* --- Modo de cobrança (mode-cards com descrição) --- */}
              <Text style={cs.fieldLabel}>Modo de cobrança</Text>
              <View style={NARROW ? s.modeGridStack : s.modeGrid}>
                <Pressable
                  style={[s.modeCard, pricingMode === "flat" && s.modeCardActive]}
                  onPress={() => handlePricingMode("flat")}
                >
                  <Text style={[s.modeCardName, pricingMode === "flat" && s.modeCardNameActive]}>
                    Taxa única
                  </Text>
                  <Text style={s.modeCardDesc}>
                    Mesmo valor para qualquer endereço
                  </Text>
                </Pressable>
                <Pressable
                  style={[s.modeCard, pricingMode === "distance" && s.modeCardActive]}
                  onPress={() => handlePricingMode("distance")}
                >
                  <Text style={[s.modeCardName, pricingMode === "distance" && s.modeCardNameActive]}>
                    Por distância
                  </Text>
                  <Text style={s.modeCardDesc}>
                    Valor varia com km do cliente
                  </Text>
                </Pressable>
                {temRegrasNovas ? (
                  <Pressable
                    style={[s.modeCard, pricingMode === "neighborhood" && s.modeCardActive]}
                    onPress={() => handlePricingMode("neighborhood")}
                  >
                    <Text style={[s.modeCardName, pricingMode === "neighborhood" && s.modeCardNameActive]}>
                      Por bairro
                    </Text>
                    <Text style={s.modeCardDesc}>
                      Cada bairro com sua taxa e seu tempo
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* --- Por bairro --- */}
              {pricingMode === "neighborhood" && (
                <>
                  <View style={s.sectionSep} />
                  <Text style={cs.fieldLabel}>Bairros que você atende</Text>
                  <Text style={s.helper}>
                    Bairro, taxa e tempo. O cliente escolhe nesta lista, e fora dela não dá para pedir entrega.
                  </Text>
                  {semBairroValendo ? (
                    <View style={s.warnBox} accessibilityRole="alert">
                      <Icon name="alert" size={14} color={p.amber} />
                      <Text style={s.warnText}>
                        {modoSalvo === "neighborhood"
                          ? "Sem nenhum bairro, a loja fica sem entrega. Adicione um bairro ou escolha outro modo de cobrança."
                          : "Adicione o primeiro bairro. Até lá, a loja continua cobrando como antes."}
                      </Text>
                    </View>
                  ) : null}
                  <BairrosDaEntrega linhas={bairros} aoMudar={handleBairros} />
                </>
              )}

              {/* --- Flat --- */}
              {pricingMode === "flat" && (
                <>
                  <View style={s.sectionSep} />
                  <Text style={cs.fieldLabel}>Taxa de entrega</Text>
                  <MolduraDoCampo style={s.inlineInput}>
                    <View style={s.inlinePrefixWrap}>
                      <Text style={s.inlinePrefix}>R$</Text>
                    </View>
                    <TextInput
                      style={[s.inlineField, SEM_CONTORNO]}
                      value={deliveryFeeText}
                      onChangeText={handleDeliveryFee}
                      placeholder="0,00"
                      placeholderTextColor={p.ink3}
                      keyboardType="decimal-pad"
                    />
                  </MolduraDoCampo>
                  <Text style={s.helper}>
                    Mesmo valor para qualquer endereço dentro da área que você atende.
                  </Text>
                </>
              )}

              {/* --- Distance --- */}
              {pricingMode === "distance" && (
                <>
                  <View style={s.sectionSep} />
                  <Text style={cs.fieldLabel}>CEP de origem</Text>
                  <MolduraDoCampo style={[s.inlineInput, { maxWidth: 200 }]}>
                    <TextInput
                      style={[s.inlineField, { paddingLeft: 4 }, SEM_CONTORNO]}
                      value={originZipMasked}
                      onChangeText={handleOriginZip}
                      placeholder="00000-000"
                      placeholderTextColor={p.ink3}
                      keyboardType="numeric"
                      maxLength={9}
                    />
                  </MolduraDoCampo>
                  <Text style={s.helper}>
                    A distância é calculada em km entre esse CEP e o CEP do cliente.
                  </Text>

                  {hasGeocode && (
                    <View style={s.geoOkBadge}>
                      <Icon name="check" size={12} color={p.green} />
                      <Text style={s.geoOkText}>CEP geolocalizado</Text>
                    </View>
                  )}

                  {geocodeFailed && (
                    <View style={s.warnBox}>
                      <Icon name="alert" size={14} color={p.amber} />
                      <Text style={s.warnText}>
                        Esse CEP não foi geolocalizado. A cobrança vai cair em taxa única para todos os pedidos. Tente outro CEP próximo.
                      </Text>
                    </View>
                  )}

                  <View style={s.sectionSep} />

                  <Text style={cs.fieldLabel}>
                    Faixas de cobrança por distância
                  </Text>

                  {tiers.length === 0 ? (
                    <View style={s.tierEmpty}>
                      <View style={s.tierEmptyIcon}>
                        <Icon name="ruler" size={22} color={accent.primaryStrong} />
                      </View>
                      <Text style={s.tierEmptyTitle}>Nenhuma faixa configurada</Text>
                      <Text style={s.tierEmptyHint}>
                        Defina até 3 faixas por distância. Ex: "Até 5 km = R$ 10 · Até 10 km = R$ 18 · Até 20 km = R$ 28".
                      </Text>
                      <Pressable style={s.tierEmptyCta} onPress={addTier}>
                        <Icon name="plus" size={14} color={accent.primaryStrong} />
                        <Text style={s.tierEmptyCtaText}>Adicionar primeira faixa</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <>
                      {tiers.map((t, idx) => (
                        <View key={idx} style={s.tierRow}>
                          <MolduraDoCampo style={s.tierField}>
                            <CampoDeNumero
                              style={[s.tierInput, SEM_CONTORNO]}
                              valor={t.max_km}
                              escrever={escreverKm}
                              aoMudar={(n) => updateTier(idx, { max_km: n })}
                              accessibilityLabel={`Distância da faixa ${idx + 1}`}
                              placeholder="0"
                              placeholderTextColor={p.ink3}
                              keyboardType="decimal-pad"
                            />
                            <Text style={s.tierUnit}>km</Text>
                          </MolduraDoCampo>
                          <MolduraDoCampo style={s.tierField}>
                            <View style={s.inlinePrefixWrapSm}>
                              <Text style={s.tierPrefix}>R$</Text>
                            </View>
                            <CampoDeNumero
                              style={[s.tierInput, SEM_CONTORNO]}
                              valor={t.fee}
                              escrever={escreverValor}
                              aoMudar={(n) => updateTier(idx, { fee: n })}
                              accessibilityLabel={`Taxa da faixa ${idx + 1}`}
                              placeholder="0,00"
                              placeholderTextColor={p.ink3}
                              keyboardType="decimal-pad"
                            />
                          </MolduraDoCampo>
                          <Pressable
                            onPress={() => removeTier(idx)}
                            style={s.tierRemove}
                            accessibilityLabel="Remover faixa"
                          >
                            <Icon name="x" size={14} color={p.ink3} />
                          </Pressable>
                        </View>
                      ))}

                      {tiers.length < 3 && (
                        <Pressable style={s.addTierBtn} onPress={addTier}>
                          <Icon name="plus" size={14} color={accent.primaryStrong} />
                          <Text style={s.addTierText}>Adicionar faixa ({tiers.length}/3)</Text>
                        </Pressable>
                      )}

                      <Text style={s.helper}>
                        Exemplo: {tiers
                          .map((t) => `Até ${escreverKm(t.max_km)} km = R$${escreverValor(t.fee)}`)
                          .join(" · ")}.
                      </Text>
                    </>
                  )}
                </>
              )}

              <View style={s.sectionSep} />

              {/* --- Frete grátis (sub-card destacado) --- */}
              <View style={s.freteBlock}>
                <View style={s.freteBlockHead}>
                  <Icon name="tag" size={16} color={accent.primaryStrong} />
                  <Text style={s.freteBlockTitle}>Frete grátis acima de</Text>
                </View>
                <MolduraDoCampo style={s.inlineInput}>
                  <View style={s.inlinePrefixWrap}>
                    <Text style={s.inlinePrefix}>R$</Text>
                  </View>
                  <TextInput
                    style={[s.inlineField, SEM_CONTORNO]}
                    value={freeAboveText}
                    onChangeText={handleFreeAbove}
                    placeholder="0,00"
                    placeholderTextColor={p.ink3}
                    keyboardType="decimal-pad"
                  />
                </MolduraDoCampo>
                <Text style={s.helper}>
                  Opcional. Cliente que comprar acima desse valor não paga frete.
                </Text>
              </View>

              {temRegrasNovas ? (
                <>
                  <View style={s.sectionSep} />
                  <Text style={cs.fieldLabel}>Pedido mínimo</Text>
                  <MolduraDoCampo style={s.inlineInput}>
                    <View style={s.inlinePrefixWrap}>
                      <Text style={s.inlinePrefix}>R$</Text>
                    </View>
                    <TextInput
                      style={[s.inlineField, SEM_CONTORNO]}
                      value={minimoText}
                      onChangeText={handleMinimo}
                      placeholder="0,00"
                      placeholderTextColor={p.ink3}
                      accessibilityLabel="Pedido mínimo"
                      keyboardType="decimal-pad"
                    />
                  </MolduraDoCampo>
                  <Text style={s.helper}>
                    Opcional. Conta o valor dos produtos, sem a taxa. Vale para entrega, não para retirada.
                  </Text>
                </>
              ) : null}

              <View style={s.sectionSep} />

              {/* --- ETA --- */}
              <Field
                comFoco
                label="Tempo estimado de entrega"
                value={deliveryEtaText}
                onChange={handleDeliveryEta}
                placeholder={prazo.entregaPlaceholder}
              />
              <Text style={s.helper}>
                {pricingMode === "neighborhood"
                  ? "Aparece nos bairros em que você não preencheu o tempo."
                  : prazo.entregaAjuda}
              </Text>
            </View>
          ) : (
            <Text style={s.disabledHint}>
              Cliente não verá opção de entrega a domicílio.
            </Text>
          )}
        </View>
      </View>

      {/* ---------------- Card 3: Horário (full width) ---------------- */}
      <View style={[cs.card, { marginTop: 4 }]}>
        <View style={s.cardHead}>
          {titulo("clock", "Horário de funcionamento")}
          <Text style={s.cardHeadHint}>
            {alwaysOpen
              ? 'Cliente vê "Aberta" no topo da loja, sempre'
              : 'Fora do horário a loja aparece "Fechada" e o cliente é avisado de que o pedido será entregue quando ela abrir'}
          </Text>
        </View>
        <View style={s.always24Row}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={s.always24Title}>Aberta 24 horas</Text>
            <Text style={s.always24Hint}>
              A loja nunca aparece como fechada. Não precisa preencher os dias.
            </Text>
          </View>
          <Switch
            testID="toggle-24h"
            value={alwaysOpen}
            onValueChange={handleAlwaysOpenToggle}
            trackColor={{ false: accent.border, true: accent.primary }}
            thumbColor="#fff"
          />
        </View>

        {alwaysOpen ? null : (
        <>
        <Text style={s.helper}>
          Use o mesmo horário para retirada e entrega, ou deixe um dia em branco para marcar como fechado.
        </Text>

        <View testID="grade-de-horarios" style={{ marginTop: 10 }}>
          {DAYS.map(({ key, label }) => {
            const day = businessHours[key];
            const isClosed = !day.open && !day.close;
            const situacao = situacaoDoDia(day.open, day.close);
            const aviso = avisoDoDia(situacao);
            const erroNoDia = situacao === "igual";
            return (
              <View key={key} style={s.hourRow}>
                <Text style={s.hourLabel}>{label}</Text>
                <View style={s.hourFieldGroup}>
                  <Text style={s.hourSmall}>Abre</Text>
                  <CampoComFoco
                    style={s.hourInput}
                    erro={((day.open && !isValidTime(day.open)) || erroNoDia) && s.hourInputError}
                    value={day.open}
                    onChangeText={(v) => updateHourDay(key, { open: maskTime(v) })}
                    placeholder="—"
                    placeholderTextColor={p.ink3}
                    keyboardType="numeric"
                    maxLength={5}
                  />
                </View>
                <View style={s.hourFieldGroup}>
                  <Text style={s.hourSmall}>Fecha</Text>
                  <CampoComFoco
                    style={s.hourInput}
                    erro={((day.close && !isValidTime(day.close)) || erroNoDia) && s.hourInputError}
                    value={day.close}
                    onChangeText={(v) => updateHourDay(key, { close: maskTime(v) })}
                    placeholder="—"
                    placeholderTextColor={p.ink3}
                    keyboardType="numeric"
                    maxLength={5}
                  />
                </View>
                <View style={s.hourStatus}>
                  <View
                    style={[
                      s.hourDot,
                      { backgroundColor: isClosed ? p.red : p.green },
                    ]}
                  />
                  <Text
                    style={[
                      s.hourStatusText,
                      // AA fix (QA LJ-48): p.red/p.green são a cor viva
                      // (usada no ponto ao lado); texto pequeno precisa da
                      // variante Ink pra bater 4,5:1.
                      { color: isClosed ? p.redInk : p.greenInk },
                    ]}
                  >
                    {isClosed ? "Fechada" : "Aberta"}
                  </Text>
                </View>
                {aviso ? (
                  <Text
                    testID={`aviso-horario-${key}`}
                    style={[s.hourAviso, situacao !== "vira_a_noite" && { color: p.redInk }]}
                  >
                    {aviso}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
        </>
        )}
      </View>

      {/* ---------------- Preview do checkout ---------------- */}
      {(pickupEnabled || deliveryEnabled) && (
        <View style={s.previewCard}>
          <Text style={s.previewLabel}>Como aparece no checkout do cliente</Text>

          {pickupEnabled && (
            <View style={s.previewRow}>
              <View style={s.previewIcon}>
                <Icon name="store" size={18} color={accent.primaryStrong} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.previewTitle}>Retirar na loja</Text>
                <Text style={s.previewSub} numberOfLines={2}>
                  {pickupAddress
                    ? pickupAddress
                    : "Endereço aparece aqui"}
                  {pickupEtaText ? ` · ${pickupEtaText}` : ""}
                </Text>
              </View>
              <Text style={s.previewPrice}>Grátis</Text>
            </View>
          )}

          {deliveryEnabled && (
            <View style={[s.previewRow, pickupEnabled && { marginTop: 8 }]}>
              <View style={s.previewIcon}>
                <Icon name="truck" size={18} color={accent.primaryStrong} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.previewTitle}>Entrega a domicílio</Text>
                <Text style={s.previewSub} numberOfLines={2}>
                  {pricingMode === "neighborhood"
                    ? "A taxa depende do bairro"
                    : previewTierLabel ? `${previewTierLabel}` : "Cobertura conforme distância"}
                  {pricingMode !== "neighborhood" && deliveryEtaText ? ` · ${deliveryEtaText}` : ""}
                </Text>
              </View>
              <Text style={s.previewPrice}>
                {pricingMode === "neighborhood" ? "A calcular" : previewFlatPrice > 0 ? `R$ ${escreverValor(previewFlatPrice)}` : "—"}
              </Text>
            </View>
          )}
        </View>
      )}

      {isSaving && (
        <View style={s.savingPill}>
          <ActivityIndicator size="small" color={accent.primary} />
          <Text style={s.savingText}>Salvando…</Text>
        </View>
      )}
    </View>
  );
}

// ============================================================
// Estilos
// ============================================================
function buildStyles(accent: AccentTokens, p: PaletaDoCanalTokens) {
  return StyleSheet.create({
  tabIntro: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: accent.primarySoft,
    borderLeftWidth: 3, borderLeftColor: accent.primary,
    paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 8, marginBottom: 12,
  },
  // WCAG AA: 12px magenta sobre primarySoft — peso 700 garante leitura sob Studio.
  tabIntroText: { flex: 1, fontSize: 12, color: accent.primaryStrong, lineHeight: 17, fontWeight: "700" },

  gridWide: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  gridStack: { flexDirection: "column" },
  gridCell: { flex: 1, marginBottom: 0 },

  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 8,
  },
  cardTitleRow: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  cardTitle: { fontSize: 14, fontWeight: "700", color: p.ink, flexShrink: 1 },
  cardHeadHint: { fontSize: 10, color: p.ink3, fontWeight: "500", textAlign: "right", flex: 1 },
  emoji: { fontSize: 16 },

  // Helper text — espaçamento natural abaixo do input (era marginTop:-8, colava)
  helper: { fontSize: 11, color: p.ink3, lineHeight: 15, marginTop: 4, marginBottom: 0 },
  disabledHint: {
    fontSize: 12, color: p.ink3, fontStyle: "italic",
    paddingVertical: 6,
  },

  // Separadores entre sub-seções dentro do mesmo card
  sectionSep: {
    height: 1,
    backgroundColor: p.border,
    marginVertical: 16,
  },

  // Inputs com prefixo/sufixo inline (R$, km) — POLISH: max-width 220, height 44, borderRight no prefix
  inlineInput: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: p.bg4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.border,
    paddingHorizontal: 14,
    height: 44,
    maxWidth: 220,
  },
  inlinePrefixWrap: {
    paddingRight: 10,
    marginRight: 10,
    borderRightWidth: 1,
    borderRightColor: p.border,
    height: 22,
    justifyContent: "center",
  },
  inlinePrefix: {
    fontSize: 13, color: p.ink3, fontWeight: "700",
  },
  inlineField: {
    flex: 1,
    fontSize: 14, color: p.ink,
    paddingVertical: 0,
    height: "100%",
    fontWeight: "500",
  },

  // Mode-cards (Modo de cobrança) — substitui ChipToggle
  modeGrid: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  modeGridStack: {
    flexDirection: "column",
    gap: 8,
    marginTop: 8,
  },
  modeCard: {
    flex: 1,
    backgroundColor: p.bg4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.border,
    padding: 12,
  },
  modeCardActive: {
    backgroundColor: accent.primarySoft,
    borderColor: accent.primary,
  },
  modeCardName: {
    fontSize: 13,
    fontWeight: "700",
    color: p.ink,
    marginBottom: 3,
  },
  modeCardNameActive: { color: accent.primaryStrong },
  modeCardDesc: {
    fontSize: 11,
    color: p.ink3,
    lineHeight: 15,
  },

  // Geocode success badge
  geoOkBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    backgroundColor: p.greenD,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 8,
  },
  geoOkText: {
    fontSize: 10,
    // AA fix (QA LJ-48, mesmo padrão de hourStatusText acima).
    color: p.greenInk,
    fontWeight: "700",
    letterSpacing: 0.2,
  },

  // Warning âmbar (CEP não geolocalizado)
  warnBox: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: p.amberD,
    borderLeftWidth: 3, borderLeftColor: p.amber,
    paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 8, marginTop: 10,
  },
  warnText: { flex: 1, fontSize: 11, color: p.amber, lineHeight: 15 },

  // Empty state das faixas
  tierEmpty: {
    backgroundColor: p.bg4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.border,
    borderStyle: "dashed",
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: "center",
    marginTop: 6,
  },
  tierEmptyIcon: { marginBottom: 6 },
  // Confirmação de "sem retirada nem entrega": 44 px de alvo no celular.
  confirmBtn: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, backgroundColor: accent.primary, alignItems: "center", justifyContent: "center" },
  confirmBtnText: { fontSize: 13, color: "#fff", fontWeight: "700" },
  confirmBtnGhost: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: p.border, backgroundColor: p.bg4, alignItems: "center", justifyContent: "center" },
  confirmBtnGhostText: { fontSize: 13, color: p.ink, fontWeight: "700" },
  tierEmptyTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: p.ink,
    marginBottom: 4,
  },
  tierEmptyHint: {
    fontSize: 11,
    color: p.ink3,
    lineHeight: 15,
    textAlign: "center",
    maxWidth: 360,
    marginBottom: 12,
  },
  tierEmptyCta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: accent.primarySoft,
    borderWidth: 1,
    borderColor: p.border2,
  },
  tierEmptyCtaText: {
    fontSize: 12,
    color: accent.primaryStrong,
    fontWeight: "700",
  },

  // Tiers (filled)
  tierRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  tierField: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: p.bg4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.border,
    paddingHorizontal: 10,
    height: 40,
  },
  inlinePrefixWrapSm: {
    paddingRight: 8,
    marginRight: 8,
    borderRightWidth: 1,
    borderRightColor: p.border,
    height: 18,
    justifyContent: "center",
  },
  tierInput: {
    flex: 1,
    fontSize: 13,
    color: p.ink,
    paddingVertical: 0,
    height: "100%",
    fontWeight: "500",
  },
  tierUnit: { fontSize: 11, color: p.ink3, fontWeight: "600", marginLeft: 6 },
  tierPrefix: { fontSize: 13, color: p.ink3, fontWeight: "700" },
  tierRemove: {
    width: 32, height: 32, borderRadius: 8,
    alignItems: "center", justifyContent: "center",
    backgroundColor: p.bg4,
    borderWidth: 1, borderColor: p.border,
  },
  addTierBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: p.bg4,
    borderWidth: 1,
    borderColor: p.border,
    borderStyle: "dashed",
    marginTop: 10,
    marginBottom: 6,
  },
  // WCAG AA: 12px magenta sobre p.bg4 — peso 700.
  addTierText: { fontSize: 12, color: accent.primaryStrong, fontWeight: "700" },

  // Frete grátis em sub-card destacado
  freteBlock: {
    backgroundColor: p.bg4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.border,
    padding: 14,
  },
  freteBlockHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  freteBlockEmoji: { fontSize: 16 },
  freteBlockTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: p.ink2,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },

  // Horário
  //
  // A linha do "Aberta 24 horas" fica ACIMA da grade e a substitui quando
  // ligada: são dois jeitos de dizer a mesma coisa, e mostrar os dois ao
  // mesmo tempo faria a lojista achar que precisa preencher os dois.
  always24Row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    marginTop: 2,
  },
  always24Title: { fontSize: 13, fontWeight: "700", color: p.ink },
  always24Hint: { fontSize: 11, color: p.ink3, lineHeight: 15, marginTop: 2 },

  hourRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: p.border,
  },
  hourLabel: {
    width: 40,
    fontSize: 13,
    fontWeight: "700",
    color: p.ink,
  },
  hourFieldGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  hourSmall: {
    fontSize: 10,
    color: p.ink3,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  hourInput: {
    flex: 1,
    minWidth: 60,
    maxWidth: 80,
    backgroundColor: p.bg4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: p.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: p.ink,
    textAlign: "center",
  },
  hourInputError: { borderColor: p.red },
  hourStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    width: 70,
    justifyContent: "flex-end",
  },
  hourDot: { width: 8, height: 8, borderRadius: 4 },
  hourStatusText: { fontSize: 11, fontWeight: "700" },
  // "Fecha no dia seguinte" / erro do dia: linha inteira, alinhada aos campos.
  hourAviso: { width: "100%", paddingLeft: 50, fontSize: 11, lineHeight: 15, color: p.ink3 },

  // Preview
  previewCard: {
    backgroundColor: p.bg4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: p.border,
    padding: 16,
    marginTop: 12,
  },
  previewLabel: {
    fontSize: 11,
    color: p.ink3,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: p.bg3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.border,
    padding: 12,
  },
  previewIcon: {
    width: 36, height: 36, borderRadius: 8,
    backgroundColor: accent.primarySoft,
    alignItems: "center", justifyContent: "center",
  },
  previewTitle: { fontSize: 13, fontWeight: "700", color: p.ink },
  previewSub: { fontSize: 11, color: p.ink3, marginTop: 2, lineHeight: 15 },
  previewPrice: { fontSize: 13, fontWeight: "700", color: accent.primaryStrong },

  savingPill: {
    position: "absolute",
    bottom: 16, left: 16,
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: accent.primarySoft,
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1, borderColor: p.border,
  },
  // WCAG AA: 12px magenta sobre primarySoft — peso 700.
  savingText: { fontSize: 12, color: accent.primaryStrong, fontWeight: "700" },
  });
}
