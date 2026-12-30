// ============================================================
// AURA. — O convite de guardar, a partir da venda (30/12/2026)
//
//   - depois da venda: uma linha por peça; some com o toque;
//   - no detalhe da venda: a pílula embaixo do item.
// Sem nome digitado, abre a folha para a pessoa dar o nome. Quem não mexe no
// Estoque não vê nada. A venda que ainda está só no computador não tem a linha
// gravada (`itemId`) e também não convida.
// ============================================================
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { toast } from "@/components/Toast";
import { Colors } from "@/constants/colors";
import { Traco } from "@/components/painel-vidro/pecas";
import type { GrupoVendido } from "@/services/semCadastroApi";
import type { SemCadastro } from "@/utils/vendaSemCadastro";
import { TEXTOS_VENDIDOS as T } from "@/utils/vendidosSemCadastro";
import { FolhaGuardar } from "./FolhaGuardar";
import { PilulaGuardar } from "./pecas";
import { useGuardarVendido, usePodeGuardar, type Guardar } from "./useGuardarVendido";

function useConvite(companyId: string | null | undefined) {
  const guardarVendido = useGuardarVendido(companyId);
  const [folha, setFolha] = useState<GrupoVendido | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [guardados, setGuardados] = useState<Record<string, true>>({});
  async function guardar(g: Guardar): Promise<string | null> {
    const r = await guardarVendido(g);
    if (!r.ok) return r.erro;
    setGuardados((a) => ({ ...a, ...Object.fromEntries(g.itens.map((i) => [i, true as const])) }));
    setFolha(null);
    return null;
  }
  async function tocar(g: GrupoVendido) {
    if (!g.nome) { setFolha(g); return; }
    if (ocupado) return;
    setOcupado(true);
    const erro = await guardar({ itens: g.vendas.map((v) => v.item_id), nome: g.nome });
    setOcupado(false);
    if (erro) toast.error(erro);
  }
  return {
    ocupado, tocar, foi: (item: string) => !!guardados[item],
    folha: folha ? <FolhaGuardar grupo={folha} onGuardar={guardar} onFechar={() => setFolha(null)} /> : null,
  };
}

type ItemDaVenda = { semCadastro?: SemCadastro; itemId?: string; price: number; listPrice?: number };

type DepoisDaVenda = { companyId: string | null | undefined; saleId: string; itens: ItemDaVenda[] };

/** Depois da venda. Numa venda só de produtos, nada daqui roda: nem a consulta da permissão. */
export function GuardarDepoisDaVenda(p: DepoisDaVenda) {
  return (p.itens || []).some((i) => i.semCadastro && i.itemId) ? <DepoisDaVendaSemCadastro {...p} /> : null;
}

/** "Nova venda" continua sendo o botão principal. */
function DepoisDaVendaSemCadastro({ companyId, saleId, itens }: DepoisDaVenda) {
  const pode = usePodeGuardar();
  const c = useConvite(companyId);
  const grupos: GrupoVendido[] = [];
  for (const i of itens) {
    if (!i.semCadastro || !i.itemId || c.foi(i.itemId)) continue;
    const venda = { sale_id: saleId, item_id: i.itemId, em: new Date().toISOString() };
    const preco = i.listPrice ?? i.price;
    const igual = i.semCadastro.nome ? grupos.find((g) => g.nome === i.semCadastro!.nome && g.preco === preco) : undefined;
    if (igual) igual.vendas.push(venda);
    else grupos.push({ chave: i.itemId, nome: i.semCadastro.nome, preco, vezes: 1, vendas: [venda] });
  }
  if (!pode || (!grupos.length && !c.folha)) return null;
  return (
    <View style={{ width: "100%", marginTop: 10, gap: 4 }} testID="guardar-depois-da-venda">
      {grupos.map((g) => (
        <Pressable key={g.chave} onPress={() => { void c.tocar(g); }} disabled={c.ocupado} accessibilityRole="button" testID="guardar-da-venda"
          style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: c.ocupado ? 0.6 : 1 }}>
          <Traco d="M12 5v14 M5 12h14" tam={15} cor={Colors.violet3} />
          <Text style={{ fontSize: 13.5, fontWeight: "600", color: Colors.violet3, flexShrink: 1 }}>{T.comoProduto(g.nome, g.preco)}</Text>
        </Pressable>
      ))}
      {c.folha}
    </View>
  );
}

/** No detalhe da venda, embaixo do item vendido sem cadastro que ainda não virou produto. */
export function GuardarDoDetalhe(p: DoDetalhe) {
  return p.item.sem_cadastro === true && !p.item.product_id && p.item.id ? <DoDetalheSemCadastro {...p} /> : null;
}

type DoDetalhe = {
  companyId: string | null | undefined; saleId: string;
  item: { id: string; product_id: string | null; sem_cadastro?: boolean; nome: string | null; preco: number; em: string };
};

function DoDetalheSemCadastro({ companyId, saleId, item }: DoDetalhe) {
  const pode = usePodeGuardar();
  const c = useConvite(companyId);
  if (!pode || c.foi(item.id)) return null;
  const g: GrupoVendido = { chave: item.id, nome: item.nome, preco: item.preco, vezes: 1, vendas: [{ sale_id: saleId, item_id: item.id, em: item.em }] };
  return (
    <View style={{ alignSelf: "flex-start", marginTop: 6 }}>
      <PilulaGuardar onPress={() => { void c.tocar(g); }} disabled={c.ocupado} testID="detalhe-guardar" rotulo={T.comoProduto(item.nome, item.preco)}>{T.guardarNoEstoque}</PilulaGuardar>
      {c.folha}
    </View>
  );
}
