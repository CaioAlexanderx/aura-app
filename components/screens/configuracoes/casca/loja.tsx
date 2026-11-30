// ============================================================
// Configurações › Sua loja: os blocos (PR C, 29/11/2026)
//
// O quadro "Sua loja": Logo e nome, Endereço e contato, Documento e Frente da
// loja. Sem botão Salvar e sem barra de "% completo": cada campo salva sozinho
// (useCampoQueSalva) e mostra "Salvo · Desfazer" ao lado do nome do campo.
// O PUT é um por campo (useConfigProfile.salvarCampo). Quem edita hoje continua
// editando: nenhuma regra de permissão nova.
// ============================================================
import React from "react";
import { View, Text, Pressable, ActivityIndicator } from "react-native";
import { useAuthStore } from "@/stores/auth";
import { useCampoQueSalva } from "@/hooks/useCampoQueSalva";
import { maskPhone } from "@/utils/masks";
import { TELEFONE_MAX_CARACTERES } from "@/utils/telefone";
import { CnpjSection } from "@/components/screens/configuracoes/CnpjSection";
import { FrenteDaLoja } from "@/components/screens/configuracoes/FrenteDaLoja";
import { useLogoDaLoja } from "@/components/screens/configuracoes/useLogoDaLoja";
import { AURA_WHATSAPP, fmtCNPJ, regimeLabel, validateEmail, validatePhone } from "@/components/screens/configuracoes/shared";
import type { useConfigProfile } from "@/components/screens/configuracoes/useConfigProfile";
import { C, TOQUE, WEB, alvo as alvoDeToque, tx } from "./cfgVisual";
import { BlocoSolido, CampoSoLeitura, GradeDeCampos, LinkSimples, Marcado } from "./pecas";
import { CampoSalva } from "./CampoSalva";
import { LogoCfg } from "./LogoCfg";
import { usePdvDaCasca } from "./pdv";
import { useCascaSeHouver } from "./cascaContext";

export type PerfilDaLoja = ReturnType<typeof useConfigProfile>;

function useCelular(): boolean {
  const c = useCascaSeHouver();
  return !!c && c.modo === "celular";
}

// ── Logo e nome ──────────────────────────────────────────────────────
export function BlocoLogoENome({ perfil }: { perfil: PerfilDaLoja }) {
  const cel = useCelular();
  const { logo, enviarLogo, tirarLogo, podeEnviar } = useLogoDaLoja({ onLogoSaved: perfil.saveLogoUrl, onLogoRemoved: perfil.removeLogoUrl });
  const nome = useCampoQueSalva({
    valorSalvo: perfil.companyName,
    salvar: (v) => perfil.salvarCampo("trade_name", v),
    aoEntrar: perfil.novaSessaoDeEdicaoDoNome,
  });
  const nomeAgora = nome.valor || perfil.companyName;
  return (
    <BlocoSolido id="logo" titulo="Logo e nome">
      <View style={{ flexDirection: cel ? "column" : "row", alignItems: cel ? "stretch" : "center", gap: cel ? 16 : 22, paddingHorizontal: cel ? 16 : 24, paddingTop: 12, paddingBottom: 22, borderTopWidth: 1, borderTopColor: C.line }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <Marcado ajuste="logo-da-loja">
            <LogoCfg nome={nomeAgora || "Sua loja"} url={logo} tamanho={88} testID="loja-logo" />
          </Marcado>
          {cel ? (
            <View style={{ gap: 4, alignItems: "flex-start" }}>
              <AcoesDaLogo logo={logo} podeEnviar={podeEnviar} enviarLogo={enviarLogo} tirarLogo={tirarLogo} />
            </View>
          ) : null}
        </View>
        <Marcado ajuste="nome-da-loja" style={{ flex: 1 }}>
          <CampoSalva
            campo={nome} id="cfg-f-nome" idTeste="campo-nome-da-loja" rotulo="Nome da loja" autoCapitalize="words"
            hint="Aparece no cupom, na vitrine e nos e-mails para as clientes." placeholder="Ex: Lume Moda"
          />
        </Marcado>
        {!cel ? (
          <View style={{ gap: 8, alignItems: "center" }}>
            <AcoesDaLogo logo={logo} podeEnviar={podeEnviar} enviarLogo={enviarLogo} tirarLogo={tirarLogo} />
          </View>
        ) : null}
      </View>
    </BlocoSolido>
  );
}

function AcoesDaLogo({ logo, podeEnviar, enviarLogo, tirarLogo }: { logo: string; podeEnviar: boolean; enviarLogo: () => void; tirarLogo: () => void }) {
  return (
    <>
      {podeEnviar ? (
        <Pressable
          testID="loja-trocar-logo" accessibilityRole="button" onPress={enviarLogo}
          style={({ hovered }: any) => ({ minHeight: alvoDeToque(36), paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: hovered ? C.sel : C.d2, alignItems: "center", justifyContent: "center" })}
        >
          <Text style={tx(13, C.ink, "600", { whiteSpace: "nowrap" })}>{logo ? "Trocar a logo" : "Enviar a logo"}</Text>
        </Pressable>
      ) : null}
      {logo ? (
        <Pressable testID="loja-tirar-logo" accessibilityRole="button" onPress={tirarLogo} style={{ minHeight: alvoDeToque(36), justifyContent: "center", alignItems: "center", paddingHorizontal: 2 }}>
          <Text style={tx(13, C.acc, "600")}>Tirar a logo</Text>
        </Pressable>
      ) : null}
    </>
  );
}

/** O atalho some ao ser usado: o foco segue no campo, e não no topo da página. */
function focarCampo(testID: string) {
  if (!WEB || typeof document === "undefined") return;
  const el: any = document.querySelector('[data-testid="' + testID + '"]');
  if (el && typeof el.focus === "function") el.focus();
}

// ── Endereço e contato ───────────────────────────────────────────────
export function BlocoContato({ perfil }: { perfil: PerfilDaLoja }) {
  const cel = useCelular();
  const endereco = useCampoQueSalva({ valorSalvo: perfil.address, salvar: (v) => perfil.salvarCampo("address", v) });
  const email = useCampoQueSalva({ valorSalvo: perfil.email, salvar: (v) => perfil.salvarCampo("email", v), validar: validateEmail });
  // A loja sem e-mail: um toque grava o e-mail de acesso da pessoa.
  const acesso = String((useAuthStore() as any)?.user?.email || "");
  const semEmail = !perfil.email && !email.valor && !!acesso;
  const telefone = useCampoQueSalva({ valorSalvo: perfil.phone, salvar: (v) => perfil.salvarCampo("phone", v), validar: validatePhone, mascara: maskPhone });
  return (
    <BlocoSolido id="contato" titulo="Endereço e contato" sub="Onde a cliente encontra a loja.">
      <GradeDeCampos colunas={2} testID="loja-contato">
        <Marcado ajuste="endereco" style={WEB && !cel ? ({ gridColumn: "span 2" } as any) : null}>
          <CampoSalva campo={endereco} id="cfg-f-endereco" idTeste="campo-endereco" rotulo="Endereço" multilinha autoCapitalize="sentences" placeholder="Rua, número, cidade - UF" />
        </Marcado>
        <Marcado ajuste="email-da-loja">
          <CampoSalva
            campo={email} id="cfg-f-email" idTeste="campo-email-da-loja" rotulo="E-mail da loja" teclado="email-address"
            hint="Usado nas comunicações e nas notas fiscais." placeholder="contato@empresa.com"
            nota={semEmail ? (
              <LinkSimples testID="loja-usar-email-de-acesso" onPress={() => { email.aoDigitar(acesso); email.aoEnviar(); if (!TOQUE) focarCampo("campo-email-da-loja"); }}>
                {"Usar " + acesso + " (o seu e-mail de acesso)"}
              </LinkSimples>
            ) : null}
          />
        </Marcado>
        <Marcado ajuste="telefone-da-loja">
          <CampoSalva
            campo={telefone} id="cfg-f-telefone" idTeste="campo-telefone-da-loja" rotulo="Telefone" teclado="phone-pad" maxLength={TELEFONE_MAX_CARACTERES}
            hint="Aparece na vitrine e no canal digital." placeholder="(12) 99999-0000"
          />
        </Marcado>
      </GradeDeCampos>
    </BlocoSolido>
  );
}

// ── Documento ────────────────────────────────────────────────────────
export function BlocoDocumento({ perfil }: { perfil: PerfilDaLoja }) {
  const cel = useCelular();
  const temCnpj = !!perfil.cnpj;
  return (
    <BlocoSolido id="documento" titulo="Documento" sub="Vem da Receita Federal pelo CNPJ.">
      <Marcado ajuste="cnpj-e-regime">
        {temCnpj ? (
          <>
            <GradeDeCampos colunas={perfil.legalName ? 3 : 2} modelo={perfil.legalName ? "max-content minmax(0,1fr) max-content" : undefined} testID="loja-documento">
              <CampoSoLeitura rotulo="CNPJ" valor={fmtCNPJ(perfil.cnpj)} testID="documento-cnpj" />
              {perfil.legalName ? <CampoSoLeitura rotulo="Razão social" valor={perfil.legalName} testID="documento-razao" /> : null}
              <CampoSoLeitura rotulo="Regime" valor={regimeLabel(perfil.taxRegime) || "—"} testID="documento-regime" />
            </GradeDeCampos>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 18, flexWrap: "wrap", paddingVertical: 14, paddingHorizontal: cel ? 16 : 24, borderTopWidth: 1, borderTopColor: C.line, minHeight: 56 }}>
              <Text style={tx(13.5, C.ink2, "400", { flex: 1, minWidth: 220, lineHeight: 19, maxWidth: 560 })}>
                Para mudar o CNPJ ou o regime, fale com a gente. A troca mexe na nota fiscal, por isso passa pela equipe.
              </Text>
              <LinkSimples href={AURA_WHATSAPP} externo testID="documento-falar">Falar com a gente</LinkSimples>
            </View>
          </>
        ) : (
          <View style={{ paddingHorizontal: cel ? 16 : 24, paddingTop: 18, paddingBottom: 22, borderTopWidth: 1, borderTopColor: C.line }}>
            <CnpjSection novo cnpj={perfil.cnpj} cpf={perfil.cpf} taxRegime={perfil.taxRegime} onCnpjSaved={perfil.onCnpjSaved} />
          </View>
        )}
      </Marcado>
    </BlocoSolido>
  );
}

// ── Frente da loja ───────────────────────────────────────────────────
/** O painel de hoje, com o estado único da casca, no bloco do quadro. */
export function BlocoFrente() {
  const { display, invalidate, isLoading } = usePdvDaCasca();
  return (
    <BlocoSolido id="frente" carregando={isLoading}>
      <Marcado ajuste="frente-da-loja">
        <FrenteDaLoja novo display={display} onChanged={invalidate} />
      </Marcado>
    </BlocoSolido>
  );
}

export function CarregandoPerfil() {
  return (
    <View style={{ alignItems: "center", paddingVertical: 40, gap: 10 }}>
      <ActivityIndicator color={C.acc} />
      <Text style={tx(12, C.ink3)}>Carregando perfil...</Text>
    </View>
  );
}
