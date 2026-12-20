// ============================================================
// AURA. — Os passos do assistente "Preparar o cupom fiscal" (F1-8)
// Só desenho: estado e chamadas ficam em AssistenteNfce.tsx. Textos do
// mockup nfce-pronto-para-emitir.html; o que muda por estado vem de
// constants/nfceEstados.ts.
// ============================================================
import { useState } from "react";
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from "react-native";
import { Colors } from "@/constants/colors";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { copyToClipboard } from "@/utils/clipboard";
import {
  consultaDaIe, ESTADOS_COM_PASSO_DO_CSC, EXEMPLO_DA_IE, NOME_DO_ESTADO, noEstado, passosDaIe, passosDoCsc, passosEmTexto, TEXTO_DA_ATIVACAO_DA_EMPRESA, textoDaAtivacao,
} from "@/constants/nfceEstados";
import {
  causasDoTeste, fmtCep, fmtCnpjDaLoja, fmtDia, fmtDiaHora, fmtIe, fmtNumero, nomeDoEstado, paraQuem, previaDaNumeracao, sefazDe, textoDoRegime,
  type Prontidao, type RegimeDiverge, type ResultadoDoTeste,
} from "@/utils/nfceAtivacao";
import { Aviso, Botao, Caixinha, Campo, Erro, Linha, LinkExterno, ListaDePassos, Opcao, Pilula, st } from "./pecas";
import type { Destino } from "./CartaoProntoParaEmitir";

export type Erros = Record<string, string | undefined>;

// ── 1. Dados da empresa ────────────────────────────────────
export type FormDados = { ie: string; cep: string; rua: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string; ibge: string };
export type OrigemDosDados = { ie: "cnpj" | "cadastro" | null; endereco: "cnpj" | "cadastro" | null };

const dig = (v: string) => v.replace(/\D/g, "");
const TEXTO_DA_ORIGEM = { ie: "Veio da consulta do seu CNPJ (cadastro do estado)", endereco: "Veio do cadastro da Receita", cadastro: "Já estava no seu cadastro" };

export function Passo1({ p, f, inicial, origem, carregando, consultaFalhou, ieInativa, regime, editando, conferido, erros, estreito, buscandoCep, onMudar, onEditar, onConferir }: {
  p: Prontidao; f: FormDados; inicial: FormDados; origem: OrigemDosDados; carregando: boolean; consultaFalhou: boolean; ieInativa: boolean; regime: RegimeDiverge | null;
  editando: boolean; conferido: boolean; erros: Erros; estreito: boolean; buscandoCep: boolean;
  onMudar: (k: keyof FormDados, v: string) => void; onEditar: () => void; onConferir: () => void;
}) {
  if (carregando) {
    return (
      <View style={x.espera} accessibilityLiveRegion="polite" testID="nfce-passo1-carregando">
        <ActivityIndicator color={Colors.violet3} />
        <Text style={st.porqueT}>Buscando os dados do seu CNPJ…</Text>
      </View>
    );
  }
  const uf = f.uf || p.empresa.uf || "";
  const semIe = !dig(inicial.ie);
  const ieAberta = semIe || editando;
  const orig = (k: keyof FormDados, grupo: "ie" | "endereco") => {
    const mudou = k === "ie" || k === "cep" ? dig(f[k]) !== dig(inicial[k]) : f[k] !== inicial[k];
    if (mudou && f[k]) return { texto: "Você alterou", tom: "ambar" as const };
    if (!f[k]) return k === "ie" ? { texto: "Não veio na consulta", tom: "ambar" as const } : null;
    const de = origem[grupo];
    return de ? { texto: de === "cnpj" ? TEXTO_DA_ORIGEM[grupo] : TEXTO_DA_ORIGEM.cadastro, tom: "verde" as const } : null;
  };
  const consulta = consultaDaIe(uf);
  const corrigir = (id: string) => (
    <Botao tipo="leve" icone={editando ? "check" : "edit"} rotulo={editando ? "Pronto" : "Corrigir"} onPress={onEditar} testID={id} />
  );
  return (
    <View testID="nfce-passo1">
      <Text style={st.q}>Esses dados estão certos?</Text>
      <Text style={st.qs}>Eles saem impressos em todo cupom e a Sefaz confere cada um. A gente já trouxe tudo da consulta do seu CNPJ: é só conferir e, se algo estiver diferente, corrigir.</Text>
      {consultaFalhou ? (
        <View style={{ marginBottom: 14 }}>
          <Aviso tom="ambar" icone="info" titulo="Não conseguimos consultar o seu CNPJ agora">Mostramos o que já estava no seu cadastro. Confira e complete o que faltar.</Aviso>
        </View>
      ) : null}
      {regime ? (
        <View style={{ marginBottom: 14 }}>
          <Aviso tom="ambar" icone="alert" titulo="O regime da sua empresa está diferente na Receita" testID="nfce-regime-diverge">{textoDoRegime(regime)}</Aviso>
        </View>
      ) : null}

      <View style={st.bloco}>
        <View style={st.blocoH}>
          <View style={st.flex}>
            <Text style={st.blocoT}>Inscrição estadual</Text>
            <Text style={st.blocoS}>{"É o número da sua empresa na Secretaria da Fazenda do estado" + (uf === "SP" ? " (em SP, é o número do cadastro no CADESP)" : "") + "."}</Text>
          </View>
          {semIe ? null : corrigir("nfce-corrigir-ie")}
        </View>
        <Campo
          rotulo="Inscrição estadual" mono numerico editavel={ieAberta} valor={ieAberta ? f.ie : fmtIe(f.ie, uf)}
          onChange={(v) => onMudar("ie", v)} erro={erros.ie} origem={orig("ie", "ie")} placeholder={EXEMPLO_DA_IE[uf] || "Número da inscrição"} maxLength={20} testID="nfce-ie"
          ajuda={semIe ? "Está no comprovante de inscrição estadual da empresa, ou o seu contador tem em mãos." : undefined}
        />
        {ieInativa ? (
          <View style={{ marginBottom: semIe ? 12 : 0 }}>
            <Aviso tom="ambar" icone="alert" titulo="A inscrição aparece como inativa na consulta" testID="nfce-ie-inativa">A Sefaz só aceita o cupom com a inscrição ativa. Confira com o seu contador antes de seguir.</Aviso>
          </View>
        ) : null}
        {semIe ? (
          <View style={{ gap: 12 }} testID="nfce-ie-falta">
            <Aviso tom="ambar" icone="alert" titulo="Não achamos a sua inscrição estadual">Sem ela, a Sefaz não aceita o cupom. Se a sua empresa só presta serviço e não tem inscrição estadual, a nota certa é a NFS-e, na aba ao lado.</Aviso>
            <View style={st.porque}>
              <Text style={[st.blocoT, { marginBottom: 10 }]}>{"Ainda não tem? Veja como conseguir" + (uf ? " " + noEstado(uf) : "")}</Text>
              <ListaDePassos passos={passosDaIe(uf || null, p.empresa.mei)} testID="nfce-ie-passos" />
              {consulta ? <LinkExterno {...consulta} /> : null}
            </View>
          </View>
        ) : null}
      </View>

      <View style={st.bloco}>
        <View style={st.blocoH}>
          <View style={st.flex}>
            <Text style={st.blocoT}>Endereço da loja</Text>
            <Text style={st.blocoS}>O endereço de onde as vendas saem.</Text>
          </View>
          {corrigir("nfce-corrigir")}
        </View>
        <Linha estreito={estreito}>
          <Campo style={!estreito && { width: 150 }} rotulo="CEP" mono numerico editavel={editando} valor={fmtCep(f.cep)} onChange={(v) => onMudar("cep", v)} erro={erros.cep} origem={orig("cep", "endereco")} maxLength={9} testID="nfce-cep" />
          <Campo style={!estreito && { flex: 1 }} rotulo="Rua" editavel={editando} valor={f.rua} onChange={(v) => onMudar("rua", v)} erro={erros.rua} origem={orig("rua", "endereco")} maxLength={60} testID="nfce-rua" />
          <Campo style={!estreito && { width: 120 }} rotulo="Número" editavel={editando} valor={f.numero} onChange={(v) => onMudar("numero", v)} erro={erros.numero} origem={orig("numero", "endereco")} maxLength={10} testID="nfce-numero" />
        </Linha>
        <Linha estreito={estreito}>
          <Campo style={!estreito && { flex: 1 }} rotulo="Complemento" editavel={editando} valor={f.complemento} placeholder="Opcional" onChange={(v) => onMudar("complemento", v)} origem={orig("complemento", "endereco")} maxLength={60} testID="nfce-complemento" />
          <Campo style={!estreito && { flex: 1 }} rotulo="Bairro" editavel={editando} valor={f.bairro} onChange={(v) => onMudar("bairro", v)} erro={erros.bairro} origem={orig("bairro", "endereco")} maxLength={60} testID="nfce-bairro" />
          <Campo
            style={!estreito && { flex: 1 }} rotulo="Município / UF" editavel={false} valor={buscandoCep ? "Buscando…" : [f.cidade, f.uf].filter(Boolean).join(" / ")} origem={orig("cidade", "endereco")}
            erro={erros.cidade} ajuda={!f.cidade && !buscandoCep ? "Preencha o CEP e a cidade aparece aqui." : undefined} testID="nfce-cidade"
          />
        </Linha>
        <Campo
          rotulo="Código do município" mono editavel={false} valor={f.ibge} origem={orig("ibge", "endereco")} style={{ marginBottom: 0 }} testID="nfce-ibge"
          ajuda="Um número que o IBGE dá para cada cidade. Vai na nota para a Sefaz saber de onde é a venda. Ele se atualiza sozinho se você mudar o CEP."
        />
      </View>

      <Caixinha
        marcada={conferido} onPress={onConferir} erro={erros.confirmado} testID="nfce-conferi"
        titulo="Conferi: esses são os dados certos da minha empresa."
        texto="Mudou de endereço e ainda não atualizou na Receita? Corrija aqui mesmo e avise o seu contador."
      />
    </View>
  );
}

// ── 2. CSC ─────────────────────────────────────────────────
export type FormCsc = { id: string; codigo: string; liberada: boolean };

export function Passo2({ p, f, erros, estreito, onMudar }: { p: Prontidao; f: FormCsc; erros: Erros; estreito: boolean; onMudar: (m: Partial<FormCsc>) => void }) {
  const [mostrar, setMostrar] = useState(false);
  const daEmpresa = p.empresa.uf;
  const comAbas = !!daEmpresa && (ESTADOS_COM_PASSO_DO_CSC as readonly string[]).includes(daEmpresa);
  const [ver, setVer] = useState<string | null>(daEmpresa);
  const { passos, nota } = passosDoCsc(ver, p.empresa.mei);
  const titulo = "Como pegar o seu CSC" + (ver ? " " + noEstado(ver) : "");

  async function copiar() {
    const ok = await copyToClipboard(passosEmTexto(titulo + " (cupom fiscal, NFC-e)", passos));
    if (ok) toast.success("Passo a passo copiado. Cole na conversa com o seu contador.");
    else toast.info("Não deu para copiar por aqui. Mande uma foto do passo a passo para o seu contador.");
  }

  return (
    <View testID="nfce-passo2">
      <Text style={st.q}>Agora, o seu CSC</Text>
      <Text style={st.qs}>
        <Text style={st.forte}>CSC quer dizer Código de Segurança do Contribuinte.</Text>
        {" Funciona como uma senha que a Sefaz entrega para a sua loja: ele entra no QR Code de cada cupom e prova que o cupom saiu de você. Só você ou o seu contador conseguem pegar esse código. A Aura não consegue pegar esse código por você."}
      </Text>
      <View style={{ flexDirection: estreito ? "column" : "row", gap: 16, alignItems: estreito ? "stretch" : "flex-start" }}>
        <View style={[st.bloco, { marginBottom: 0 }, !estreito && { flex: 1.1, minWidth: 0 }]}>
          <Text style={[st.blocoT, { marginBottom: 12 }]}>{titulo}</Text>
          {comAbas ? (
            <>
              <View style={x.abas} accessibilityRole="tablist" aria-label="Estado">
                {ESTADOS_COM_PASSO_DO_CSC.map((uf) => (
                  <Pressable key={uf} onPress={() => setVer(uf)} accessibilityRole="tab" accessibilityState={{ selected: ver === uf }} accessibilityLabel={NOME_DO_ESTADO[uf]} style={[x.aba, ver === uf && x.abaOn]} testID={"nfce-csc-uf-" + uf}>
                    <Text style={[x.abaT, ver === uf && { color: Colors.violet3, fontWeight: "700" }]}>{uf}</Text>
                  </Pressable>
                ))}
              </View>
              {ver !== daEmpresa ? <Text style={[st.mudo, { marginBottom: 10 }]}>{"Mostrando o passo a passo de " + NOME_DO_ESTADO[ver!] + ". A sua empresa é de " + nomeDoEstado(p) + "."}</Text> : null}
            </>
          ) : null}
          <ListaDePassos passos={passos} testID="nfce-csc-passos" />
          {nota ? <Text style={[st.mudo, { marginTop: 10 }]}>{nota}</Text> : null}
          <View style={[st.porque, { marginTop: 14 }]}>
            <Text style={st.porqueT}><Text style={st.forte}>O seu contador pode fazer isso por você.</Text> Mande este passo a passo para ele.</Text>
            <View style={{ flexDirection: "row", marginTop: 10 }}><Botao tipo="sec" icone="copy" rotulo="Copiar passo a passo" onPress={copiar} testID="nfce-copiar-passos" /></View>
          </View>
        </View>

        <View style={!estreito && { flex: 1, minWidth: 0 }}>
          {p.csc ? (
            <View style={{ marginBottom: 14 }}>
              <Aviso tom="verde" icone="check_circle" titulo="O seu código já está guardado" testID="nfce-csc-guardado">{"Identificador " + p.csc.id + ", código terminado em ••••" + p.csc.final + ". Para trocar, preencha os dois campos abaixo."}</Aviso>
            </View>
          ) : null}
          <Campo rotulo="Identificador do CSC (ID)" mono numerico valor={f.id} onChange={(id) => onMudar({ id })} placeholder="Ex.: 000001" maxLength={6} erro={erros.csc_id} testID="nfce-csc-id"
            ajuda="Um número curto. Na tela da Sefaz aparece como “ID” ou “Identificador”." />
          <Campo rotulo="Código CSC" mono valor={f.codigo} onChange={(codigo) => onMudar({ codigo })} placeholder="Cole aqui o código" maxLength={80} secreto={!mostrar} erro={erros.csc_token} testID="nfce-csc-codigo"
            ajuda="Uma sequência longa de letras e números. Copie e cole para não errar nenhuma letra."
            depois={
              <Pressable onPress={() => setMostrar(!mostrar)} style={x.olho} accessibilityRole="button" accessibilityLabel={mostrar ? "Esconder código" : "Mostrar código"} testID="nfce-csc-olho">
                <Icon name={mostrar ? "eye_off" : "eye"} size={18} color={Colors.ink2} />
              </Pressable>
            } />
          {daEmpresa === "MG" ? (
            <View style={{ marginBottom: 12 }}>
              <Caixinha marcada={f.liberada} onPress={() => onMudar({ liberada: !f.liberada })} erro={erros.producao_liberada} testID="nfce-mg-liberada"
                titulo="Já fiz a liberação do ambiente de produção no SIARE."
                texto="Se ainda não passaram 2 horas do credenciamento, pode salvar o CSC agora e voltar aqui depois." />
            </View>
          ) : null}
          <Aviso tom="roxo" icone="lock" titulo="Guardado com segurança">O código fica criptografado. Depois de salvo, nem a equipe da Aura consegue ver: aparece só o final dele. Não mande o código por WhatsApp ou e-mail; digite aqui.</Aviso>
        </View>
      </View>
    </View>
  );
}

// ── 3. Numeração ───────────────────────────────────────────
export type FormNumeracao = { jaEmitia: "sim" | "nao" | null; ambos: boolean; serie: string; ultimo: string; serieAura: string };

export function Passo3({ p, f, erros, estreito, onMudar }: { p: Prontidao; f: FormNumeracao; erros: Erros; estreito: boolean; onMudar: (m: Partial<FormNumeracao>) => void }) {
  // Nota já ligada: trocar série ou número faria repetir ou pular. O servidor recusa.
  if (p.situacao === "ativa") {
    return (
      <View testID="nfce-passo3-fixa">
        <Text style={st.q}>A numeração das suas notas</Text>
        <Aviso tom="verde" icone="check_circle" titulo={p.numeracao ? "Série " + p.numeracao.serie + ", próximo número " + fmtNumero(p.numeracao.proximo_numero) : "Cuidada pela equipe Aura"}>As suas notas já saem com esta numeração. Para mudar a série ou o número, fale com o suporte Aura.</Aviso>
      </View>
    );
  }
  const previa = previaDaNumeracao(f);
  const porque = f.jaEmitia === "nao"
    ? "Usamos a série 2 de propósito: se algum sistema antigo ou o próprio portal da Sefaz já tiver feito alguma nota na série 1, os números não se encontram."
    : f.ambos ? "Cada sistema numera na sua série, e nenhum cupom é recusado por número repetido."
    : "Assim o próximo cupom segue a sua sequência, e a Sefaz não recusa por número repetido.";
  return (
    <View testID="nfce-passo3">
      <Text style={st.q}>Você já emitia nota fiscal com outro sistema?</Text>
      <Text style={st.qs}>
        Cada cupom tem uma <Text style={st.forte}>série</Text> (um grupo de numeração) e um <Text style={st.forte}>número</Text>. A Sefaz recusa um cupom com número repetido na mesma série. Por isso precisamos saber de onde continuar.
      </Text>
      {p.numeracao ? (
        <View style={{ marginBottom: 14 }}>
          <Aviso tom="verde" icone="check_circle" titulo={"Hoje: série " + p.numeracao.serie + ", próximo número " + fmtNumero(p.numeracao.proximo_numero)} testID="nfce-numeracao-atual">Se estiver certo, é só continuar. Para mudar, escolha uma das opções.</Aviso>
        </View>
      ) : null}
      <View style={{ flexDirection: estreito ? "column" : "row", gap: 12, marginBottom: 16 }} accessibilityRole="radiogroup">
        <Opcao ativa={f.jaEmitia === "sim"} onPress={() => onMudar({ jaEmitia: "sim" })} titulo="Sim, já emitia cupom fiscal" texto="A Aura continua a partir do próximo número, sem pular nem repetir." testID="nfce-ja-emitia-sim" />
        <Opcao ativa={f.jaEmitia === "nao"} onPress={() => onMudar({ jaEmitia: "nao" })} titulo="Não, vai ser a primeira vez" texto="A gente cuida de tudo e começa do zero." testID="nfce-ja-emitia-nao" />
      </View>
      {erros.modo ? <View style={{ marginTop: -8, marginBottom: 12 }}><Erro texto={erros.modo} testID="nfce-modo-erro" /></View> : null}
      {f.jaEmitia === "sim" ? (
        <View style={st.bloco}>
          {f.ambos ? (
            <Linha estreito={estreito}>
              <Campo style={!estreito && { flex: 1 }} rotulo="Série só da Aura" mono numerico valor={f.serieAura} onChange={(serieAura) => onMudar({ serieAura })} maxLength={3} erro={erros.serie} ajuda="Escolha uma série que o outro sistema não usa." testID="nfce-serie-aura" />
              <Campo style={!estreito && { flex: 1 }} rotulo="Começa no número" mono editavel={false} valor="1" />
            </Linha>
          ) : (
            <Linha estreito={estreito}>
              <Campo style={!estreito && { flex: 1 }} rotulo="Série que você usava" mono numerico valor={f.serie} onChange={(serie) => onMudar({ serie })} maxLength={3} erro={erros.serie} ajuda="Quase sempre é 1. Aparece no cupom impresso, perto do número." testID="nfce-serie" />
              <Campo style={!estreito && { flex: 1 }} rotulo="Número do último cupom emitido" mono numerico valor={f.ultimo} onChange={(ultimo) => onMudar({ ultimo })} maxLength={9} placeholder="Ex.: 1284" erro={erros.ultimo_numero} ajuda="Está no último cupom impresso ou no relatório do sistema antigo. Na dúvida, o seu contador sabe." testID="nfce-ultimo" />
            </Linha>
          )}
          <Caixinha marcada={f.ambos} onPress={() => onMudar({ ambos: !f.ambos })} testID="nfce-ambos"
            titulo="Vou continuar emitindo pelo outro sistema também"
            texto="Então é melhor cada sistema ter a sua série, para os números nunca se encontrarem." />
        </View>
      ) : null}
      {f.jaEmitia === "nao" && erros.serie ? <View style={{ marginBottom: 12 }}><Erro texto={erros.serie} /></View> : null}
      {previa ? (
        <View style={[x.previa, estreito && { flexDirection: "column", alignItems: "flex-start" }]} testID="nfce-previa">
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={x.caixaN}><Text style={x.caixaNR}>SÉRIE</Text><Text style={x.caixaNV}>{previa.serie}</Text></View>
            <View style={x.caixaN}><Text style={x.caixaNR}>PRÓXIMO Nº</Text><Text style={x.caixaNV}>{previa.proximo}</Text></View>
          </View>
          <View style={!estreito && st.flex}>
            <Text style={st.blocoT}>{previa.proximo === "—" ? "Informe o último número para ver o próximo." : "O seu próximo cupom sai na série " + previa.serie + ", com o número " + previa.proximo + "."}</Text>
            <Text style={[st.porqueT, { fontSize: 12.5, marginTop: 3 }]}>{porque}</Text>
          </View>
        </View>
      ) : null}
      <Text style={st.mudo}>A nota de serviço (NFS-e) tem numeração própria e não muda com isso.</Text>
    </View>
  );
}

// ── 4. Teste de conexão ────────────────────────────────────
export type EstadoDoTeste = "parado" | "testando" | "ok" | "erro";

function Resumo({ p, estreito }: { p: Prontidao; estreito: boolean }) {
  const itens = [
    ["Empresa", fmtCnpjDaLoja(p.empresa.cnpj)],
    ["Certificado", p.certificado ? "Vigente até " + fmtDia(p.certificado.valido_ate) : "Cuidado pela equipe Aura"],
    ["Numeração", p.numeracao ? "Série " + p.numeracao.serie + " · nº " + fmtNumero(p.numeracao.proximo_numero) : "Cuidada pela equipe Aura"],
  ];
  return (
    <View style={{ flexDirection: estreito ? "column" : "row", gap: 10, marginBottom: 14 }}>
      {itens.map(([r, v]) => <View key={r} style={[x.uso, !estreito && { flex: 1 }]}><Text style={st.mudo}>{r}</Text><Text style={x.usoV}>{v}</Text></View>)}
    </View>
  );
}

function Caminho({ p, estado }: { p: Prontidao; estado: EstadoDoTeste }) {
  const fio = [x.fio, estado === "testando" && { backgroundColor: Colors.violet3 }, estado === "ok" && { backgroundColor: "#34d399" }];
  const no = (icone: string, t: string, s: string) => (
    <View style={x.no}><View style={x.noI}><Icon name={icone} size={17} color={Colors.violet3} /></View><Text style={x.noT}>{t}</Text><Text style={x.noS}>{s}</Text></View>
  );
  return (
    <View style={x.caminho} aria-hidden>
      {no("store", "Sua loja", "certificado A1")}<View style={fio} />{no("sparkles", "Aura", "monta a pergunta")}<View style={fio} />{no("building", ("Sefaz " + (p.empresa.uf || "")).trim(), "responde")}
    </View>
  );
}

export function Passo4({ p, estado, etapa, resultado, estreito, automatica, onAutomatica, onIr }: {
  p: Prontidao; estado: EstadoDoTeste; etapa: number; resultado: ResultadoDoTeste | null; estreito: boolean;
  automatica: boolean; onAutomatica: () => void; onIr: (d: Destino) => void;
}) {
  const [detalhe, setDetalhe] = useState(false);
  const jaLigada = p.situacao === "ativa";
  const uf = p.empresa.uf || "";
  if (estado === "testando") {
    const linhas = ["Abrindo o seu certificado", "Conferindo se o certificado é desta empresa", "Perguntando à Sefaz de " + uf + " se está tudo funcionando", "Conferindo a resposta"];
    return (
      <View testID="nfce-passo4-testando">
        <Text style={st.q}>Testando a conexão…</Text>
        <Text style={st.qs}>Leva só alguns segundos. Pode deixar esta tela aberta.</Text>
        <Caminho p={p} estado={estado} />
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          {linhas.map((l, i) => (
            <View key={l} style={[x.etapa, i === etapa && { backgroundColor: Colors.violetD }]}>
              <View style={x.etapaI}>{i < etapa ? <Icon name="check" size={14} color={Colors.green} /> : i === etapa ? <ActivityIndicator size="small" color={Colors.violet3} /> : <Icon name="circle" size={13} color={Colors.ink3} />}</View>
              <Text style={[st.porqueT, i === etapa && { color: Colors.ink }]}>{l}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
  if (estado === "ok") {
    const ms = Number(resultado?.latencia_ms) || 0;
    const seg = ms ? (ms / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + (ms >= 2000 ? " segundos" : " segundo") : null;
    const quando = fmtDiaHora(resultado?.em || p.teste?.em);
    return (
      <View testID="nfce-passo4-ok">
        <View style={{ marginBottom: 14 }}>
          <Aviso tom="verde" icone="check_circle" titulo={"Deu certo! A Sefaz de " + uf + " respondeu: serviço funcionando."}>
            {"Respondeu em " + (seg ? seg + " · " : "") + quando + ". O certificado é desta empresa e está dentro da validade."}
          </Aviso>
        </View>
        <Caminho p={p} estado={estado} />
        {jaLigada ? (
          <View style={st.porque}><Text style={st.porqueT}>As suas notas continuam ligadas, com a mesma numeração.</Text></View>
        ) : (
          <>
            <View style={[st.porque, { marginBottom: 12 }]}>
              <Text style={st.porqueT}>
                <Text style={st.forte}>Falta um clique: ligar as suas notas.</Text>
                {" Ao ligar, cada venda no Caixa pode sair com um cupom fiscal de verdade" + (p.numeracao ? ", com a série " + p.numeracao.serie + " começando no número " + fmtNumero(p.numeracao.proximo_numero) : "") + ". Se a primeira nota encontrar algum problema (por exemplo, no CSC), a gente avisa aqui e explica como resolver."}
              </Text>
            </View>
            <Caixinha marcada={automatica} onPress={onAutomatica} testID="nfce-automatica"
              titulo="Emitir o cupom sozinho ao finalizar cada venda"
              texto="Se deixar desmarcado, você escolhe na hora, venda por venda. Dá para mudar depois, aqui em Notas fiscais." />
          </>
        )}
      </View>
    );
  }
  if (estado === "erro") {
    const { causas, provavel } = causasDoTeste(p, { motivo: resultado?.motivo ?? null, cnpj_do_certificado: resultado?.cnpj_do_certificado });
    return (
      <View testID="nfce-passo4-erro">
        <Aviso tom="ambar" icone="alert" titulo="Não conseguimos confirmar com a Sefaz desta vez">Fique tranquilo: nada foi emitido e nada mudou na sua conta. Veja o que pode ter acontecido e como resolver:</Aviso>
        <View style={{ gap: 10, marginVertical: 14 }}>
          {causas.map((k) => (
            <View key={k.chave} style={[x.causa, k.chave === provavel && { borderColor: Colors.amber }, estreito && { flexDirection: "column", alignItems: "stretch" }]}>
              <View style={[{ flexDirection: "row", gap: 12, alignItems: "flex-start", minWidth: 0 }, !estreito && { flex: 1 }]}>
                <View style={x.causaI}><Icon name={k.icone} size={17} color={k.chave === provavel ? Colors.amber : Colors.ink2} /></View>
                <View style={st.flex}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <Text style={st.chkT}>{k.titulo}</Text>
                    {k.chave === provavel ? <Pilula tom="ambar" texto="Mais provável" /> : null}
                  </View>
                  <Text style={st.chkP}>{k.texto}</Text>
                </View>
              </View>
              <Botao tipo={k.chave === provavel ? "pri" : "sec"} rotulo={k.botao} onPress={() => onIr(k.vai)} testID={"nfce-causa-" + k.chave} />
            </View>
          ))}
        </View>
        {!provavel ? (
          <View style={[st.porque, { marginBottom: 10 }]}><Text style={st.porqueT}><Text style={st.forte}>Também pode ser a Sefaz instável.</Text> Isso acontece de vez em quando. Espere alguns minutos e toque em “Testar de novo”.</Text></View>
        ) : null}
        <View style={{ alignSelf: "flex-start" }}>
          <Botao tipo="leve" rotulo="Detalhe técnico, para o contador ou o suporte" depois={detalhe ? "chevron_up" : "chevron_down"} onPress={() => setDetalhe(!detalhe)} testID="nfce-detalhe-tecnico" />
        </View>
        {detalhe ? (
          <View style={st.porque} testID="nfce-detalhe">
            <Text style={st.mudo} selectable>{[resultado?.detalhe, "Empresa " + fmtCnpjDaLoja(p.empresa.cnpj) + " · Sefaz " + uf + (resultado?.em ? " · " + fmtDiaHora(resultado.em) : "")].filter(Boolean).join("\n")}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View testID="nfce-passo4">
      <Text style={st.q}>{jaLigada ? "Um teste com a Sefaz" : "Último passo: um teste com a Sefaz"}</Text>
      <Text style={st.qs}>{"Vamos usar o seu certificado para perguntar à " + sefazDe(p) + " se está tudo pronto para receber as suas notas. Nenhuma nota é emitida e nada é cobrado."}</Text>
      <Caminho p={p} estado={estado} />
      <Resumo p={p} estreito={estreito} />
      {jaLigada ? null : (
        <Aviso tom="roxo" icone="info" titulo="Depois do teste, as suas notas passam a valer de verdade">Não existe fase de treino: depois que você ligar, cada cupom emitido vai para a Sefaz como nota fiscal oficial (o que o pessoal da área chama de “produção”). Por isso o teste vem antes.</Aviso>
      )}
    </View>
  );
}

// ── 4. Estado que a equipe Aura liga ───────────────────────
export function Passo4Equipe({ p, estreito }: { p: Prontidao; estreito: boolean }) {
  const estado = paraQuem(p);
  if (p.pedido) {
    const linha = (forte: string, resto: string) => (
      <View style={st.passo}><Icon name="check" size={14} color={Colors.green} /><Text style={[st.porqueT, st.flex]}>{forte ? <Text style={st.forte}>{forte}</Text> : null}{resto}</Text></View>
    );
    return (
      <View testID="nfce-passo4-pedido">
        <View style={{ marginBottom: 14 }}>
          <Aviso tom="verde" icone="check_circle" titulo="Pedido recebido. Agora é com a gente.">{"A equipe Aura vai ligar a emissão do cupom fiscal para " + estado + " e falar com você pelo WhatsApp para combinar o primeiro cupom. Pedido feito em " + fmtDiaHora(p.pedido.em) + "."}</Aviso>
        </View>
        <View style={{ gap: 10 }}>
          {linha("Tudo o que você preencheu fica guardado:", " dados da empresa, CSC e numeração.")}
          {linha("", "Enquanto isso, o Caixa vende normalmente, com recibo.")}
          {linha("", "Quando estiver ligado, o cartão em Notas fiscais fica verde.")}
        </View>
      </View>
    );
  }
  return (
    <View testID="nfce-passo4-equipe">
      <Text style={st.q}>Último passo: pedir a ativação</Text>
      <Text style={st.qs}>{p.caminho_motivo === "regime" || p.caminho_motivo === "reativacao" ? TEXTO_DA_ATIVACAO_DA_EMPRESA : textoDaAtivacao(p.empresa.uf, estado, p.empresa.mei)}</Text>
      <Resumo p={p} estreito={estreito} />
      <View style={st.porque}><Text style={st.porqueT}>Nada é emitido e nada é cobrado ao pedir. É só tocar em <Text style={st.forte}>“Pedir ativação”</Text>.</Text></View>
    </View>
  );
}

// ── 5. Concluído ───────────────────────────────────────────
export function Passo5({ p, estreito, onCaixa, onFechar }: { p: Prontidao; estreito: boolean; onCaixa: () => void; onFechar: () => void }) {
  const linhas: [string, string][] = [
    ["Empresa", p.empresa.nome + " · " + fmtCnpjDaLoja(p.empresa.cnpj)],
    ["Numeração", p.numeracao ? "Série " + p.numeracao.serie + " · próximo nº " + fmtNumero(p.numeracao.proximo_numero) : "—"],
    ["Notas", "Valendo de verdade (produção)"],
    ["Ao finalizar a venda", p.emissao_automatica ? "O cupom sai sozinho" : "Você escolhe na hora"],
    ["Certificado digital", p.certificado ? "Até " + fmtDia(p.certificado.valido_ate) + " · avisamos 30 dias antes" : "—"],
  ];
  return (
    <View style={x.fim} testID="nfce-passo5">
      <View style={x.fimI}><Icon name="check" size={32} color={Colors.green} /></View>
      <Text style={x.fimT} accessibilityRole="header">Pronto! Os seus cupons fiscais já saem.</Text>
      <Text style={[st.porqueT, { textAlign: "center", maxWidth: 480 }]}>
        {(p.ativada_em ? "A emissão foi ligada em " + fmtDiaHora(p.ativada_em) + ". " : "") + (p.emissao_automatica ? "Na próxima venda no Caixa, o cupom vai direto para a " : "Na próxima venda no Caixa, toque em “Emitir NFC-e” e o cupom vai direto para a ") + sefazDe(p) + "."}
      </Text>
      <View style={x.fimL}>
        {linhas.map(([r, v], i) => <View key={r} style={[x.fimR, i > 0 && { borderTopWidth: 1, borderTopColor: Colors.border }]}><Text style={st.mudo}>{r}</Text><Text style={x.fimV}>{v}</Text></View>)}
      </View>
      <View style={{ flexDirection: estreito ? "column" : "row", gap: 10, alignSelf: estreito ? "stretch" : "center" }}>
        <Botao rotulo="Ir para o Caixa" depois="arrow_right" onPress={onCaixa} testID="nfce-ir-caixa" />
        <Botao tipo="sec" rotulo="Voltar para Notas fiscais" onPress={onFechar} testID="nfce-voltar-notas" />
      </View>
      <Text style={[st.mudo, { textAlign: "center", maxWidth: 480 }]}>Se a primeira nota encontrar algum problema, a gente avisa aqui em Notas fiscais e explica o que fazer.</Text>
    </View>
  );
}

const x = StyleSheet.create({
  espera: { alignItems: "center", gap: 12, paddingVertical: 48 },
  abas: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  aba: { minHeight: 44, minWidth: 52, alignItems: "center", justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 13 },
  abaOn: { borderColor: Colors.violet, backgroundColor: Colors.violetD },
  abaT: { fontSize: 12.5, color: Colors.ink2, fontWeight: "600" },
  olho: { position: "absolute", right: 0, top: 0, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  previa: { flexDirection: "row", gap: 14, alignItems: "center", backgroundColor: Colors.violetD, borderWidth: 1, borderColor: Colors.violet + "59", borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, marginBottom: 14 },
  caixaN: { borderWidth: 1, borderColor: Colors.border2, borderRadius: 10, backgroundColor: Colors.bg2, paddingVertical: 8, paddingHorizontal: 12, alignItems: "center" },
  caixaNR: { fontSize: 10, color: Colors.ink3, letterSpacing: 0.7 },
  caixaNV: { fontSize: 18, fontWeight: "700", color: Colors.ink, fontVariant: ["tabular-nums"] },
  uso: { backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  usoV: { fontSize: 13, fontWeight: "600", color: Colors.ink, marginTop: 2 },
  caminho: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 6, marginBottom: 18 },
  no: { alignItems: "center", gap: 4, flexShrink: 1, flexBasis: 132, minWidth: 0, backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 8 },
  noI: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.violetD, alignItems: "center", justifyContent: "center" },
  noT: { fontSize: 13, fontWeight: "700", color: Colors.ink, textAlign: "center" },
  noS: { fontSize: 11.5, color: Colors.ink2, textAlign: "center" },
  fio: { width: 24, height: 2, borderRadius: 2, backgroundColor: Colors.border2 },
  etapa: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 },
  etapaI: { width: 22, height: 22, alignItems: "center", justifyContent: "center" },
  causa: { flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: Colors.bg3, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 14 },
  causaI: { width: 34, height: 34, borderRadius: 10, backgroundColor: Colors.bg4, alignItems: "center", justifyContent: "center" },
  fim: { alignItems: "center", gap: 14, paddingVertical: 18 },
  fimI: { width: 68, height: 68, borderRadius: 34, backgroundColor: Colors.greenD, alignItems: "center", justifyContent: "center" },
  fimT: { fontSize: 20, fontWeight: "700", color: Colors.ink, textAlign: "center", letterSpacing: -0.3 },
  fimL: { maxWidth: 560, width: "100%", borderWidth: 1, borderColor: Colors.border, borderRadius: 14, paddingHorizontal: 16, backgroundColor: Colors.bg3 },
  fimR: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, paddingVertical: 11 },
  fimV: { fontSize: 13, fontWeight: "600", color: Colors.ink, flexShrink: 1 },
});
