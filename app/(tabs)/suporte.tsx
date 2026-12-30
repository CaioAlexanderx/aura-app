// ============================================================
// AURA. — Ajuda (/suporte; mockup F1-Ajuda, 1.7, 30/12/2026)
//
// Era "Seu Analista de Negócios". O endereço e a chave de módulo ("suporte")
// continuam os mesmos. O WhatsApp é o caminho principal; quem prefere escrever
// usa as conversas de sempre, que são de uma loja por vez. Nada aqui depende
// do envio de fotos estar ligado.
// ============================================================
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AjudaEscrever } from "@/components/screens/ajuda/AjudaEscrever";
import { AjudaConversa } from "@/components/screens/ajuda/AjudaConversa";
import { AjudaInicio } from "@/components/screens/ajuda/AjudaInicio";
import { TelaDeUmaLoja } from "@/components/TelaDeUmaLoja";
import { TEXTOS_AJUDA } from "@/constants/ajuda";
import { useAuthStore } from "@/stores/auth";

type Vista = { nome: "inicio" } | { nome: "escrever" } | { nome: "conversa"; id: string };

export default function AjudaScreen() {
  const router = useRouter();
  const { escrever } = useLocalSearchParams<{ escrever?: string }>();
  const companyId = useAuthStore((s) => (s.consolidatedView ? null : s.company?.id)) || null;
  const [vista, setVista] = useState<Vista>(escrever ? { nome: "escrever" } : { nome: "inicio" });
  const inicio = () => setVista({ nome: "inicio" });

  if (vista.nome === "conversa" && companyId) return <AjudaConversa companyId={companyId} id={vista.id} onVoltar={inicio} />;
  if (vista.nome === "escrever") {
    return (
      <TelaDeUmaLoja mod="suporte" acao="escrever para a Aura" descricao={TEXTOS_AJUDA.escolhaALoja} destino="/suporte?escrever=1">
        {companyId ? <AjudaEscrever companyId={companyId} onVoltar={inicio} onEnviada={(id) => setVista({ nome: "conversa", id })} /> : null}
      </TelaDeUmaLoja>
    );
  }
  return (
    <AjudaInicio companyId={companyId}
      onVoltar={() => { if (router.canGoBack?.()) router.back(); else router.replace("/" as any); }}
      onEscrever={() => setVista({ nome: "escrever" })}
      onConversa={(id) => setVista({ nome: "conversa", id })} />
  );
}
