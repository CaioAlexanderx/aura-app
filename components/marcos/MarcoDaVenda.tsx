// ============================================================
// AURA. — A primeira venda, depois da venda (30/12/2026)
//
// Só na venda número 1 da loja, com internet: nas outras este componente não
// pergunta nada. Quem decide é o servidor (a venda pode ter sido cancelada, a
// chave pode estar desligada).
//
// O lugar do cartão fica reservado enquanto a resposta não chega, para
// "Nova venda" não andar debaixo do dedo. Nada aqui recebe foco nem toque: o
// leitor de código segue começando a próxima venda.
// ============================================================
import { useEffect, useState } from "react";
import { View } from "react-native";
import { marcosApi, type DadosDaPrimeiraVenda } from "@/services/marcosApi";
import { useAuthStore } from "@/stores/auth";
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import { CartaoDoMarco } from "./CartaoDoMarco";
import { frasePrimeiraVenda } from "./regras";
import { useLojaDosMarcos } from "./useMarcos";

/** Cabeçalho e três linhas de frase. */
const ALTURA = 159;

export function MarcoDaVenda({ venda }: { venda: { id: string; saleNumber?: number | null; offline?: boolean } }) {
  const loja = useLojaDosMarcos();
  const nome = useAuthStore((s) => nomeDaLojaDe(s.company));
  const [dados, setDados] = useState<DadosDaPrimeiraVenda | null>(null);
  const pergunta = venda.saleNumber === 1 && !venda.offline && !!loja;

  useEffect(() => {
    if (!pergunta || !loja) return;
    let vivo = true;
    marcosApi.ler(loja).then((r) => {
      if (!vivo || r?.mostrar !== "primeira_venda" || r.dados.sale_id !== venda.id) return;
      setDados(r.dados);
      marcosApi.visto(loja, "primeira_venda").catch(() => {});
    }).catch(() => { /* sem o cartão */ });
    return () => { vivo = false; };
  }, [pergunta, loja, venda.id]);

  if (!pergunta) return null;
  return (
    <View pointerEvents="none" testID="venda-marco" style={{ width: "100%", minHeight: ALTURA, marginTop: 12 }} {...({ role: "status", "aria-live": "polite" } as any)}>
      {dados ? <CartaoDoMarco celular testID="venda-marco-cartao" texto={frasePrimeiraVenda(dados, nome, new Date())} /> : null}
    </View>
  );
}
