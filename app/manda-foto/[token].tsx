// ============================================================
// /manda-foto/<token> — o celular que leu o código do computador (30/12/2026)
//
// Rota pública (o AuthGuard deixa passar sem login). A tela mora em
// components/manda-foto.
// ============================================================
import { useLocalSearchParams } from "expo-router";
import { valorDoLink } from "@/hooks/useLimparEndereco";
import { PaginaDoCelular } from "@/components/manda-foto/PaginaDoCelular";

export default function MandaFotoPublica() {
  return <PaginaDoCelular token={valorDoLink(useLocalSearchParams<{ token?: string }>().token) || ""} />;
}
