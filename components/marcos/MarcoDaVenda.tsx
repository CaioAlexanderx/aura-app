// ============================================================
// AURA. — A primeira venda, depois da venda (30/12/2026)
//
// Só na venda número 1 da loja, com internet: nas outras este componente não
// pergunta nada. Quem decide é o servidor (a venda pode ter sido cancelada, a
// chave pode estar desligada).
//
// Enquanto a resposta não chega, o mesmo cartão guarda o lugar, invisível, com
// os dados da venda que está na tela: "Nova venda" não anda debaixo do dedo. Nada aqui recebe foco nem toque: o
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

type Venda = { id: string; saleNumber?: number | null; offline?: boolean; total: number; payment: string; payments?: unknown[] };

export function MarcoDaVenda({ venda }: { venda: Venda }) {
  const loja = useLojaDosMarcos();
  const nome = useAuthStore((s) => nomeDaLojaDe(s.company));
  const [agora] = useState(() => new Date());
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
  const daTela: DadosDaPrimeiraVenda = {
    sale_id: venda.id, origem: "caixa", valor: venda.total, forma: venda.payments?.length ? null : venda.payment, em: agora.toISOString(), sem_hora: false,
  };
  return (
    <View pointerEvents="none" testID="venda-marco" style={{ width: "100%", marginTop: 12 }} {...({ role: "status", "aria-live": "polite" } as any)}>
      {dados
        ? <CartaoDoMarco celular testID="venda-marco-cartao" texto={frasePrimeiraVenda(dados, nome, agora)} />
        : <View testID="venda-marco-lugar" style={{ opacity: 0 }} {...({ "aria-hidden": true } as any)}><CartaoDoMarco celular texto={frasePrimeiraVenda(daTela, nome, agora)} /></View>}
    </View>
  );
}
