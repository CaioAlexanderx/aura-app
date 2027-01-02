// Caixa novo: sem internet, este computador consegue registrar a venda? Só lê; a
// resposta é a mesma que o envio usa (bancoLocalPronto), mas chega antes de tentar.
// No navegador e no celular não há cópia da loja: sem internet, a venda não sai.
import { useEffect, useState } from "react";
import { ehDesktop } from "@/lib/desktop";
import { bancoLocalPronto } from "@/lib/offline/respostasLocais";
import type { EstadoDaConexao } from "@/lib/offline/conexaoDoCaixa";

/** O banco que não responde não é uma cópia: passado isto, vale "sem cópia". */
const PRAZO_MS = 3000;

/** true = está sem internet E sem os dados da loja. `ligado` false não escuta nada. */
export function useVendaSemInternet(ligado: boolean, conexao: EstadoDaConexao | null): boolean {
  const [semRede, setSemRede] = useState(false);
  const [temCopia, setTemCopia] = useState<boolean | null>(null);
  useEffect(() => {
    if (!ligado || typeof window === "undefined" || typeof window.addEventListener !== "function" || typeof navigator === "undefined") return;
    const ver = () => setSemRede(navigator.onLine === false);
    ver();
    window.addEventListener("online", ver);
    window.addEventListener("offline", ver);
    return () => { window.removeEventListener("online", ver); window.removeEventListener("offline", ver); };
  }, [ligado]);
  // A faixa de conexão só existe no app para PC; no navegador vale o que ele diz da rede.
  const noPc = ehDesktop();
  const fora = ligado && (semRede || (noPc && conexao?.tipo === "offline"));
  useEffect(() => {
    if (!fora) { setTemCopia(null); return; }
    if (!noPc) { setTemCopia(false); return; }
    let vivo = true;
    const dizer = (tem: boolean) => { if (vivo) setTemCopia(tem); };
    const prazo = setTimeout(() => dizer(false), PRAZO_MS);
    bancoLocalPronto().then((db) => dizer(!!db), () => dizer(false)).finally(() => clearTimeout(prazo));
    return () => { vivo = false; clearTimeout(prazo); };
  }, [fora, noPc]);
  return fora && temCopia === false;
}
