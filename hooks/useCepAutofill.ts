// ============================================================
// hooks/useCepAutofill.ts — CEP preenche rua, bairro, cidade e UF
// (aura-app #1489, 08/12/2026).
//
// Uma busca só para todos os formulários do Dojô com endereço (cadastro
// de aluno, autocadastro e atualização por link, pedido de filiação,
// Conta Aura). Antes, o cadastro de aluno buscava em silêncio e só
// preenchia campo VAZIO: editando um aluno que já tinha endereço, trocar
// o CEP não mudava nada, e CEP inexistente não dava aviso nenhum. As
// outras telas nem buscavam.
//
// Regra de preenchimento (mesclarEnderecoDoCep):
//   - o CEP novo SUBSTITUI rua/bairro/cidade/UF (inclusive o endereço
//     antigo de quem trocou de casa);
//   - mas o que a pessoa digitou ENQUANTO a busca estava em voo vence
//     (QA 23/08: a resposta tardia sobrescrevia o bairro digitado);
//   - campo que o ViaCEP devolve vazio (CEP geral de cidade pequena não
//     tem rua) mantém o que já estava escrito.
// Número e complemento nunca são tocados. Tudo continua editável.
// ============================================================
import { useCallback, useEffect, useRef, useState } from "react";
import { buscarCep } from "@/components/endereco/endereco";

export type CamposDoCep = {
  street: string;
  neighborhood: string;
  city: string;
  state: string;
};

export type StatusDoCep = "idle" | "loading" | "found" | "notfound" | "error";

const CAMPOS: (keyof CamposDoCep)[] = ["street", "neighborhood", "city", "state"];

/**
 * O que aplicar depois da busca. `antes` = campos no momento em que a
 * busca saiu; `agora` = campos quando ela voltou; `achado` = ViaCEP.
 */
export function mesclarEnderecoDoCep(
  antes: CamposDoCep,
  agora: CamposDoCep,
  achado: CamposDoCep,
): Partial<CamposDoCep> {
  const patch: Partial<CamposDoCep> = {};
  for (const k of CAMPOS) {
    const novo = (achado[k] || "").trim();
    if (!novo) continue;
    if ((agora[k] || "") !== (antes[k] || "")) continue; // digitou durante a busca
    if ((agora[k] || "") === novo) continue;
    patch[k] = novo;
  }
  return patch;
}

/** Texto de apoio embaixo do campo CEP. `erro` = vermelho. */
export function mensagemDoCep(status: StatusDoCep): { hint?: string; erro?: string } {
  switch (status) {
    case "loading":  return { hint: "Buscando endereço…" };
    case "found":    return { hint: "Endereço preenchido pelo CEP ✓ (pode editar)" };
    case "notfound": return { erro: "CEP não encontrado. Confira os números ou preencha o endereço à mão." };
    case "error":    return { erro: "Não deu para buscar o CEP agora. Preencha o endereço à mão." };
    default:         return { hint: "Digite o CEP e o endereço se preenche sozinho" };
  }
}

type Opcoes = {
  /** Valores atuais dos campos (os do render). */
  campos: CamposDoCep;
  /** Aplica o que a busca achou. Só recebe os campos que mudam. */
  aplicar: (patch: Partial<CamposDoCep>) => void;
  /** Injetável para teste. Padrão: fetch (ViaCEP). */
  buscar?: typeof fetch;
};

/**
 * Chame `aoMudarCep(valor)` em todo onChangeText do CEP (depois da
 * máscara). No 8º dígito ele busca; com menos dígitos volta ao "idle".
 */
export function useCepAutofill({ campos, aplicar, buscar }: Opcoes) {
  const [status, setStatus] = useState<StatusDoCep>("idle");
  const camposRef = useRef(campos);
  camposRef.current = campos;
  const aplicarRef = useRef(aplicar);
  aplicarRef.current = aplicar;
  const seq = useRef(0);
  const ultimoCep = useRef("");
  const vivo = useRef(true);
  useEffect(() => () => { vivo.current = false; }, []);

  const aoMudarCep = useCallback(async (valor: string) => {
    const cep = String(valor || "").replace(/\D/g, "");
    if (cep.length !== 8) {
      ultimoCep.current = "";
      seq.current++;
      setStatus("idle");
      return;
    }
    if (cep === ultimoCep.current) return; // mesma tecla de novo / máscara
    ultimoCep.current = cep;
    const minha = ++seq.current;
    const antes = { ...camposRef.current };
    setStatus("loading");
    try {
      const e = await buscarCep(cep, buscar);
      if (!vivo.current || minha !== seq.current) return; // CEP já mudou
      if (!e) { setStatus("notfound"); return; }
      const patch = mesclarEnderecoDoCep(antes, camposRef.current, {
        street: e.rua, neighborhood: e.bairro, city: e.cidade, state: e.uf,
      });
      if (Object.keys(patch).length) aplicarRef.current(patch);
      setStatus("found");
    } catch {
      if (!vivo.current || minha !== seq.current) return;
      ultimoCep.current = ""; // deixa tentar de novo
      setStatus("error");
    }
  }, [buscar]);

  return { status, aoMudarCep, ...mensagemDoCep(status) };
}
