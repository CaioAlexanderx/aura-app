// "Fotografar a primeira peça": a câmera e, atrás dela, o cadastro do produto.
// Usam o Painel de estreia e o fim da venda de ensaio.
import { escolherFoto } from "@/components/screens/estoque/item-form/GaleriaDeFotos";
import { useFotoDaPrimeiraPeca } from "@/stores/fotoDaPrimeiraPeca";
import { ROTA_NOVO_PRODUTO_E_CAIXA } from "@/utils/checkinDestino";

export function fotografarPrimeiraPeca(ir: (rota: string) => void): void {
  const { limpar, guardar } = useFotoDaPrimeiraPeca.getState();
  limpar();
  // A câmera primeiro: fora do toque, o navegador do celular não abre.
  escolherFoto(guardar);
  ir(ROTA_NOVO_PRODUTO_E_CAIXA);
}
