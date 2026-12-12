// ============================================================
// Configurações › Impressão e etiquetas: os blocos (PR B, 29/11/2026)
//
// Cupom (quadro Impressão): duas linhas, cada uma dizendo o alcance dela.
//   · Imprimir o cupom ao finalizar a venda  (auto_print_receipt)  Vale para a loja
//   · Imprimir aqui / Neste aparelho não      (localStorage)        Vale para este computador
// No app para PC (ap-24) o bloco "Neste computador" (impressorasDoComputador.tsx)
// vem antes, e aqui os textos dizem que o cupom sai direto, sem janela.
// e, só quando o WhatsApp aparece para a loja e os papéis existem, o atalho
// "QR no cupom e no carnê" para WhatsApp › Papéis da loja.
//
// Desenho da etiqueta: as duas miniaturas REAIS (MiniaturaDesenhoEtiqueta, a
// mesma da impressão) num radiogroup, com as setas do teclado. Tamanho, vão,
// código de barras e a etiqueta impressa não mudam: clientes imprimem hoje.
// ============================================================
import React from "react";
import { View, Text, Pressable } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { ehDesktop } from "@/lib/desktop";
import type { PdvSettings } from "@/services/api";
import { lerImpressaoAutomaticaLigada, TEXTOS_DA_IMPRESSAO } from "@/utils/impressaoAutomatica";
import { ImpressaoNesteAparelho, type PaletaDoAparelho } from "@/components/screens/configuracoes/ImpressaoNesteAparelho";
import { MiniaturaDesenhoEtiqueta } from "@/components/screens/configuracoes/MiniaturaDesenhoEtiqueta";
import { guardarEscolha } from "@/components/whatsapp/waAbaGuardada";
import {
  LABEL_DESIGN_SIZES, LABEL_SIZE_KEYS, DEFAULT_LABEL_SIZE, LABEL_SIZE_PRESETS, labelDesignPadrao,
  type LabelDesign, type LabelSizeKey,
} from "@/components/screens/estoque/labels/buildLabelHtml";
import { C, WEB, tx } from "./cfgVisual";
import { EtiquetaDeAlcance } from "./cfgUi";
import { ICONES_EXTRAS, type PrimitivaDeIcone } from "./grupos";
import { usePdvDaCasca } from "./pdv";
import { useCascaSeHouver } from "./cascaContext";
import { BlocoSolido, Interruptor, LinhaAjuste, LinhaLivre, LinkSeta, PilulaLink, Salvo, useSalvos } from "./pecas";

const PALETA_DO_APARELHO_NOVA: Partial<PaletaDoAparelho> = {
  ink: C.ink, ink3: C.ink3, borda: C.line2, fundo: C.d2, ligadoBorda: C.selb, ligadoFundo: C.sel, ligadoTexto: C.ink, link: C.acc,
};

function useBlocoDoPdv() {
  const { display, salvar, isLoading } = usePdvDaCasca();
  const { marcar, salvo } = useSalvos();
  const gravar = (chave: keyof PdvSettings, valor: boolean | number | string | null) => marcar(String(chave), salvar(chave, valor));
  return { display, isLoading, gravar, salvo };
}

/** "Vale para {loja}". Fora da casca (testes soltos), "Vale para a loja". */
function useNomeDaLoja(): string {
  const casca = useCascaSeHouver();
  return casca && casca.nomeDaLoja ? casca.nomeDaLoja : "a loja";
}

// ── Cupom ────────────────────────────────────────────────────────────
/** Abre WhatsApp › Papéis da loja: a aba Configurações e a seção Papéis, guardadas (waAbaGuardada) antes de ir. */
export function guardarPapeisDoWhatsapp(): void {
  guardarEscolha("wa-aba", "config");
  guardarEscolha("wa-secao", "papeis");
}

export function BlocoCupom() {
  const { company } = useAuthStore() as any;
  const nomeDaLoja = useNomeDaLoja();
  const casca = useCascaSeHouver();
  const { display, isLoading, gravar, salvo } = useBlocoDoPdv();
  const ligado = lerImpressaoAutomaticaLigada(display);
  // O atalho só existe quando o WhatsApp aparece para a loja e os papéis existem (ctx.qrNoCupom, calculado na casca).
  const comAtalhoDoQr = !!casca && casca.ctx.qrNoCupom === true;
  // ap-24 (12/12/2026): no app para PC o cupom sai direto na impressora escolhida em "Neste computador", sem janela.
  const desktop = ehDesktop();
  return (
    <BlocoSolido id="cupom" titulo="Cupom" sub="O cupom que sai quando a venda é finalizada." carregando={isLoading}>
      {/* 17/11/2026 (p-159): impressão automática do cupom não fiscal. A loja liga aqui; cada aparelho escolhe se imprime. */}
      <LinhaAjuste
        ajuste="imprimir-o-cupom-ao-finalizar"
        titulo={TEXTOS_DA_IMPRESSAO.opcao}
        texto={desktop ? TEXTOS_DA_IMPRESSAO.apoioDesktop : TEXTOS_DA_IMPRESSAO.apoio}
        extra={<EtiquetaDeAlcance icone={ICONES_EXTRAS.loja} testID="cupom-alcance-loja">{"Vale para " + nomeDaLoja}</EtiquetaDeAlcance>}
        salvo={<Salvo visivel={salvo("auto_print_receipt")} />}
        direita={<Interruptor value={ligado} onValueChange={(v) => { gravar("auto_print_receipt", v); }} label={TEXTOS_DA_IMPRESSAO.opcao} testID="toggle-imprimir-cupom-auto" />}
      />
      {ligado ? (
        <LinhaLivre ajuste="imprimir-sem-a-janela">
          <ImpressaoNesteAparelho companyId={company?.id} paleta={PALETA_DO_APARELHO_NOVA} alcance desktop={desktop} />
        </LinhaLivre>
      ) : null}
      {comAtalhoDoQr ? (
        <LinhaAjuste
          ajuste="qr-no-cupom"
          titulo="QR no cupom e no carnê"
          texto="Fica em WhatsApp › Papéis da loja."
          direita={<LinkSeta href="/whatsapp" aoAbrir={guardarPapeisDoWhatsapp} testID="link-qr-no-cupom">Abrir os papéis da loja</LinkSeta>}
        />
      ) : null}
    </BlocoSolido>
  );
}

// ── Desenho da etiqueta ──────────────────────────────────────────────
// 18/10/2026 (card f1-16): desenho da etiqueta, opção da loja. Só muda o texto da etiqueta; tamanho, vão e código de barras são os mesmos.
const DESENHOS_DA_ETIQUETA: Array<{ key: LabelDesign; nome: string; hint: string }> = [
  { key: "classico", nome: "Clássico", hint: "Código de barras no meio, nome e preço embaixo" },
  { key: "editorial", nome: "Editorial", hint: "Loja no topo, nome inteiro do produto, preço em destaque e código no rodapé" },
];

const ICONE_ETIQUETA: PrimitivaDeIcone[] = ICONES_EXTRAS.loja;

/** A aba Etiquetas do Estoque. */
export const ROTA_DAS_ETIQUETAS = "/estoque?aba=etiquetas";

export function BlocoDesenhoEtiqueta() {
  const nomeDaLoja = useNomeDaLoja();
  const casca = useCascaSeHouver();
  const cel = !!casca && casca.modo === "celular";
  const { display, isLoading, gravar, salvo } = useBlocoDoPdv();

  // Desenho da etiqueta: a escolha salva ou, sem escolha (null), o padrão do modelo da loja — o que ela imprime hoje.
  const rawSize = (display as any).label_size;
  const modeloDaLoja: LabelSizeKey = (LABEL_SIZE_KEYS as string[]).indexOf(rawSize) >= 0 ? rawSize : DEFAULT_LABEL_SIZE;
  const desenhoAtivo: LabelDesign = display.label_design === "classico" || display.label_design === "editorial"
    ? display.label_design
    : labelDesignPadrao(modeloDaLoja);
  const modeloAceitaDesenho = LABEL_DESIGN_SIZES.indexOf(modeloDaLoja) >= 0;

  function escolher(d: LabelDesign) {
    if (display.label_design !== d) gravar("label_design", d);
  }

  // Setas do teclado no radiogroup: andam entre as opções e escolhem (como um radio de verdade).
  function aoTeclar(e: any) {
    const tecla = e && e.key;
    const adiante = tecla === "ArrowRight" || tecla === "ArrowDown";
    const atras = tecla === "ArrowLeft" || tecla === "ArrowUp";
    if (!adiante && !atras) return;
    if (e.preventDefault) e.preventDefault();
    const i = DESENHOS_DA_ETIQUETA.findIndex((d) => d.key === desenhoAtivo);
    const n = DESENHOS_DA_ETIQUETA.length;
    const proximo = DESENHOS_DA_ETIQUETA[(i + (adiante ? 1 : n - 1)) % n];
    escolher(proximo.key);
    try {
      const el = typeof document !== "undefined" ? document.getElementById("cfg-etiqueta-" + proximo.key) : null;
      if (el && (el as any).focus) (el as any).focus();
    } catch { /* sem foco */ }
  }

  return (
    <BlocoSolido
      id="etiqueta"
      titulo="Desenho da etiqueta"
      carregando={isLoading}
      direitaNoFim={<EtiquetaDeAlcance icone={ICONE_ETIQUETA} testID="etiqueta-alcance">{"Vale para " + nomeDaLoja}</EtiquetaDeAlcance>}
    >
      {/* 18/10/2026 (card p-36): miniatura de cada desenho, e o texto diz primeiro a quais modelos a escolha vale
          (LABEL_DESIGN_SIZES: 99x21 e 105x21, ambos 33x21, e 30x25). A aba Etiquetas do Estoque traz
          "Desenho: ... · mudar", que abre esta seção pelo foco (/configuracoes?foco=desenho-etiqueta). */}
      <LinhaLivre ajuste="desenho-etiqueta">
        <Text testID="desenho-etiqueta-modelos" style={tx(14, C.ink, "700", { lineHeight: 19 })}>Vale para as etiquetas 33x21mm (com ou sem vão) e 30x25mm.</Text>
        <Text style={tx(13.5, C.ink2, "400", { marginTop: 2, lineHeight: 19, maxWidth: 640 })}>
          {"As de 40x25mm, a bobina 58mm e a Minha medida têm desenho fixo. O tamanho e o código de barras não mudam. A escolha vale em todos os computadores da loja." +
            (modeloAceitaDesenho ? "" : " O seu modelo (" + LABEL_SIZE_PRESETS[modeloDaLoja].uiLabel + ") continua com o desenho de hoje.")}
        </Text>
        <View
          accessibilityRole={"radiogroup" as any}
          accessibilityLabel="Desenho da etiqueta"
          {...(WEB ? ({ onKeyDown: aoTeclar } as any) : {})}
          style={[{ marginTop: 14, gap: 16 }, WEB ? ({ display: "grid", gridTemplateColumns: cel ? "minmax(0,1fr)" : "repeat(2,minmax(0,1fr))" } as any) : { flexDirection: "column" }]}
        >
          {DESENHOS_DA_ETIQUETA.map((d) => {
            const ativo = desenhoAtivo === d.key;
            return (
              <Pressable
                key={d.key}
                nativeID={"cfg-etiqueta-" + d.key}
                testID={"desenho-etiqueta-" + d.key}
                accessibilityRole="radio"
                accessibilityLabel={d.nome}
                accessibilityState={{ selected: ativo, checked: ativo }}
                {...(WEB ? ({ tabIndex: ativo ? 0 : -1 } as any) : {})}
                onPress={() => escolher(d.key)}
                style={[{
                  padding: 18, borderRadius: 22, borderWidth: 1, gap: 14, minWidth: 0,
                  borderColor: ativo ? C.selb : C.line2, backgroundColor: ativo ? C.sel : C.d2,
                } as any, ativo && WEB ? ({ boxShadow: "0 0 0 3px " + C.sel } as any) : null]}
              >
                <MiniaturaDesenhoEtiqueta desenho={d.key} />
                <View style={{ gap: 2 }}>
                  <Text style={tx(16, C.ink, "700")}>{d.nome}</Text>
                  <Text style={tx(13.5, C.ink2, "400", { lineHeight: 19 })}>{d.hint}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </LinhaLivre>
      <LinhaAjuste
        altura={60}
        titulo="Vale para as próximas impressões"
        texto="Para imprimir, vá em Estoque › Etiquetas."
        salvo={<Salvo visivel={salvo("label_design")} />}
        direita={<PilulaLink href={ROTA_DAS_ETIQUETAS} testID="link-abrir-as-etiquetas">Abrir as etiquetas</PilulaLink>}
      />
    </BlocoSolido>
  );
}
