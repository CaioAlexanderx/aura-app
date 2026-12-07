// ============================================================
// /conectar?pedido=<id> — autorização da conexão com o ChatGPT (07/12/2026)
//
// Rota pública (o AuthGuard deixa passar sem login: a própria página mostra
// o login da Aura no palco). A tela mora em components/conexoesIa.
// ============================================================
import TelaConectar from "@/components/conexoesIa/TelaConectar";

export default function Conectar() {
  return <TelaConectar />;
}
