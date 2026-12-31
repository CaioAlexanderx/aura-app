// ============================================================
// AURA. — "Mandar comprovante" na venda concluída (plano 2027, 4B, 30/12/2026)
//
// Mockup aprovado: F4-Mandar-comprovante. Só aparece com a chave da Aura
// ligada (settings.comprovante) e para venda que já está no servidor: a que
// ficou guardada no computador, sem internet, ainda não tem comprovante.
//
// Nada aqui segura o Caixa: "Agora não" e "Nova venda" não esperam resposta.
// O endereço é pedido ao abrir a folha, para o WhatsApp abrir dentro do toque
// (depois de uma espera de rede o navegador bloqueia a janela). Se ele não
// chegou a tempo, a folha avisa quando ficar pronto e pede outro toque.
// ============================================================
import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { ehVendaDoServidor } from "@/services/impressaoNoQuadro";
import { comprovanteApi, type ClienteDoComprovante } from "@/services/comprovanteApi";
import { C, tx } from "@/components/screens/configuracoes/casca/cfgVisual";
import { Traco } from "@/components/painel-vidro/pecas";
import { Pilula } from "@/components/screens/vendas/vendasVidro";
import { TEXTOS_COMPROVANTE as T, comprovanteLigado, primeiroNomeDe } from "@/utils/comprovanteDaVenda";
import { D, FolhaDoComprovante } from "./FolhaDoComprovante";

export type VendaDoComprovante = {
  id: string; offline?: boolean; customerId?: string | null; customerName?: string | null; customerPhone?: string | null;
};
type Props = {
  companyId?: string | null;
  loja: string;
  venda: VendaDoComprovante;
  settings: { comprovante?: unknown } | null | undefined;
  onNovaVenda: () => void;
};

export function MandarComprovante(props: Props) {
  const { companyId, venda, settings } = props;
  if (!comprovanteLigado(settings) || !companyId || venda.offline || !ehVendaDoServidor(venda.id)) return null;
  return <Convite key={venda.id} {...props} companyId={companyId} />;
}

/** O pedido do endereço: `null` enquanto espera. */
export type Pedido = { url: string | null; erro: string | null };
export type Salvo = { estado: "salvando" } | { estado: "salvo"; cliente: ClienteDoComprovante | null } | { estado: "erro" } | null;

const textoDoErro = (e: any) => (e && e.status >= 400 && e.status < 500 && e.data && typeof e.data.error === "string" ? e.data.error : T.erroRede);

function Convite({ companyId, loja, venda, onNovaVenda }: Props & { companyId: string }) {
  const [aberta, setAberta] = useState(false);
  const [nome, setNome] = useState(() => primeiroNomeDe(venda.customerName));
  const [whatsapp, setWhatsapp] = useState(venda.customerPhone || "");
  const [pedido, setPedido] = useState<Pedido>({ url: null, erro: null });
  const [salvo, setSalvo] = useState<Salvo>(null);
  const vivo = useRef(true);
  const pedindo = useRef(false);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const pedir = async () => {
    if (pedindo.current) return;
    pedindo.current = true;
    setPedido({ url: null, erro: null });
    try {
      const r = await comprovanteApi.pedir(companyId, venda.id);
      if (vivo.current) setPedido({ url: r.url, erro: null });
    } catch (e) {
      if (vivo.current) setPedido({ url: null, erro: textoDoErro(e) });
    } finally {
      pedindo.current = false;
    }
  };
  /** Sem esperar: se a próxima venda começar antes, o servidor termina sozinho. */
  const salvar = async () => {
    if (!nome.trim() || !whatsapp.trim() || venda.customerId) return;
    setSalvo({ estado: "salvando" });
    try {
      const r = await comprovanteApi.pedir(companyId, venda.id, { nome: nome.trim(), whatsapp: whatsapp.trim() });
      if (vivo.current) setSalvo({ estado: "salvo", cliente: r.cliente });
    } catch {
      if (vivo.current) setSalvo({ estado: "erro" });
    }
  };
  const abrir = () => { setAberta(true); if (!pedido.url) void pedir(); };

  return (
    <>
      <Pilula on onPress={abrir} testID="venda-mandar-comprovante" estilo={{ width: "100%", minHeight: 48, marginTop: 14 }}>
        <Traco d={D.conversa} tam={16} cor={C.ink} />
        <Text style={tx(14, C.ink, "700")}>{T.convite}</Text>
      </Pilula>
      {aberta ? (
        <FolhaDoComprovante
          loja={loja} temCliente={!!venda.customerId} nome={nome} whatsapp={whatsapp} onNome={setNome} onWhatsapp={setWhatsapp}
          pedido={pedido} onPedir={pedir} salvo={salvo} onSalvar={salvar} onFechar={() => setAberta(false)} onNovaVenda={onNovaVenda}
        />
      ) : null}
    </>
  );
}
