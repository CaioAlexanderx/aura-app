// A arte do marco, pronta para postar ou baixar. Mora ao lado do cartão, no
// Painel, e responde a quem tocou em "Ver a arte" quando fecha.
import { useEffect, useRef } from "react";
import { FolhaDaArte } from "@/components/artes/FolhaDaArte";
import { useArteDoMarco } from "@/stores/arteDoMarco";
import { TEXTOS_MARCOS as T } from "./regras";

export function FolhaDoMarco() {
  const { pedido, responder } = useArteDoMarco();
  const ficou = useRef(false);
  useEffect(() => { ficou.current = false; }, [pedido]);
  // Saiu do Painel com a folha aberta: vale o que já tinha feito.
  useEffect(() => () => { useArteDoMarco.getState().responder(ficou.current); }, []);
  if (!pedido) return null;
  return (
    <FolhaDaArte visivel aoFechar={() => responder(ficou.current)} loja={pedido.loja} arte={pedido.arte}
      titulo={T.meta} apoio="A arte para postar já está pronta." outras={pedido.outras} tituloDasOutras={T.outrasArtes} nota={T.nuncaReais} aoPostar={() => { ficou.current = true; }} />
  );
}
