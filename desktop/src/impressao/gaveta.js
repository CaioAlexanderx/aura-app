// ============================================================
// AURA. — app para PC (ap-25): abrir a gaveta de dinheiro.
// Sem electron aqui de propósito (testado pelo jest da raiz, com spawn e
// net de mentira).
//
// Criado: 12/12/2026 (ap-25, parte do código; o teste de verdade é na
// bancada do req-08: Elgin USB + gaveta)
//
// A gaveta fica ligada na impressora de cupom (cabo RJ11/RJ12). Ela abre
// com um pulso elétrico que a IMPRESSORA dá quando recebe o comando ESC/POS
//     ESC p m t1 t2   =  1B 70 m t1 t2
// m = pino (0 = pino 2, o comum; 1 = pino 5), t1/t2 = tempo ligado/desligado
// em unidades de 2 ms (0x19 = 50 ms, 0xFA = 500 ms). É o padrão Epson que
// Elgin, Bematech, Daruma, Tanca, Sweda e Knup também entendem.
//
// O comando tem de chegar CRU na impressora (RAW), sem passar por desenho
// de página. Três caminhos, sem módulo nativo (nada para compilar no
// instalador):
//   - rede: impressora com IP → TCP na porta 9100 (node:net);
//   - Windows: spooler do Windows em modo RAW. PowerShell chama a
//     winspool.drv (OpenPrinter → StartDocPrinter "RAW" → WritePrinter)
//     por Add-Type (P/Invoke). O script é FIXO e vai por -EncodedCommand;
//     o nome da impressora e os bytes vão por variável de ambiente
//     (AURA_RAW_IMPRESSORA, AURA_RAW_DADOS em base64). Assim nada do
//     usuário vira código do PowerShell: nem aspas, nem $(), nem ` fazem
//     efeito. execFile (sem shell), -NoProfile -NonInteractive, com teto.
//   - Mac/Linux: "lp -d <impressora> -o raw", bytes pela entrada padrão.
// ============================================================
"use strict";

const { nomeValido, redeValida } = require("./configuracao");
const { erro } = require("./erros");

const TETO_MS = 15000; // Add-Type compila C# na primeira vez: 1 a 3 s

/** Bytes do pulso ESC p. pino 0|1; t1/t2 em unidades de 2 ms. */
function pulsoDaGaveta(pino, t1, t2) {
  const m = pino === 1 ? 1 : 0;
  const a = Number.isInteger(t1) && t1 >= 0 && t1 <= 255 ? t1 : 0x19;
  const b = Number.isInteger(t2) && t2 >= 0 && t2 <= 255 ? t2 : 0xfa;
  return Buffer.from([0x1b, 0x70, m, a, b]);
}

// O script não muda nunca. O que varia chega por $env.
const SCRIPT_RAW_WINDOWS = [
  "$ErrorActionPreference = 'Stop'",
  "$nome = $env:AURA_RAW_IMPRESSORA",
  "$dados = [Convert]::FromBase64String($env:AURA_RAW_DADOS)",
  "Add-Type -TypeDefinition @\"",
  "using System;",
  "using System.Runtime.InteropServices;",
  "public static class AuraRaw {",
  "  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]",
  "  public class DOCINFO {",
  "    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;",
  "    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;",
  "    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;",
  "  }",
  "  [DllImport(\"winspool.drv\", EntryPoint = \"OpenPrinterW\", SetLastError = true, CharSet = CharSet.Unicode)]",
  "  public static extern bool OpenPrinter(string nome, out IntPtr h, IntPtr padrao);",
  "  [DllImport(\"winspool.drv\", SetLastError = true)]",
  "  public static extern bool ClosePrinter(IntPtr h);",
  "  [DllImport(\"winspool.drv\", EntryPoint = \"StartDocPrinterW\", SetLastError = true, CharSet = CharSet.Unicode)]",
  "  public static extern int StartDocPrinter(IntPtr h, int nivel, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFO di);",
  "  [DllImport(\"winspool.drv\", SetLastError = true)]",
  "  public static extern bool EndDocPrinter(IntPtr h);",
  "  [DllImport(\"winspool.drv\", SetLastError = true)]",
  "  public static extern bool StartPagePrinter(IntPtr h);",
  "  [DllImport(\"winspool.drv\", SetLastError = true)]",
  "  public static extern bool EndPagePrinter(IntPtr h);",
  "  [DllImport(\"winspool.drv\", SetLastError = true)]",
  "  public static extern bool WritePrinter(IntPtr h, byte[] dados, int n, out int escritos);",
  "  public static int Enviar(string nome, byte[] dados) {",
  "    IntPtr h;",
  "    if (!OpenPrinter(nome, out h, IntPtr.Zero)) return Marshal.GetLastWin32Error();",
  "    try {",
  "      DOCINFO di = new DOCINFO();",
  "      di.pDocName = \"Aura\";",
  "      di.pDataType = \"RAW\";",
  "      if (StartDocPrinter(h, 1, di) == 0) return Marshal.GetLastWin32Error();",
  "      try {",
  "        if (!StartPagePrinter(h)) return Marshal.GetLastWin32Error();",
  "        int escritos;",
  "        bool ok = WritePrinter(h, dados, dados.Length, out escritos);",
  "        int falha = ok ? 0 : Marshal.GetLastWin32Error();",
  "        EndPagePrinter(h);",
  "        if (!ok) return falha;",
  "        if (escritos != dados.Length) return -1;",
  "      } finally { EndDocPrinter(h); }",
  "    } finally { ClosePrinter(h); }",
  "    return 0;",
  "  }",
  "}",
  "\"@",
  "$r = [AuraRaw]::Enviar($nome, $dados)",
  "if ($r -ne 0) { [Console]::Error.WriteLine('ERRO_WIN32 ' + $r); exit 3 }",
  "exit 0",
].join("\r\n");

/** -EncodedCommand: o script em UTF-16LE, em base64. */
function scriptCodificado(script) {
  return Buffer.from(script, "utf16le").toString("base64");
}

/**
 * Comando para mandar `bytes` CRUS à impressora `nome`.
 * @returns {{ arquivo: string, args: string[], env?: object, entrada?: Buffer } | null}
 */
function comandoRaw(plataforma, nome, bytes) {
  const n = nomeValido(nome);
  if (!n || !bytes || !bytes.length) return null;
  if (plataforma === "win32") {
    return {
      arquivo: "powershell.exe",
      args: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", scriptCodificado(SCRIPT_RAW_WINDOWS)],
      env: { AURA_RAW_IMPRESSORA: n, AURA_RAW_DADOS: Buffer.from(bytes).toString("base64") },
    };
  }
  // "-" na frente viraria opção do lp.
  if (n.startsWith("-")) return null;
  return { arquivo: "lp", args: ["-d", n, "-o", "raw", "-s"], entrada: Buffer.from(bytes) };
}

/** Saída do comando → resultado. 1801 = ERROR_INVALID_PRINTER_NAME. */
function resultadoDoComando(codigoDeSaida, saidaDeErro, tempoEsgotado) {
  if (tempoEsgotado) return erro("TEMPO_ESGOTADO");
  if (codigoDeSaida === 0) return { ok: true };
  const t = String(saidaDeErro || "");
  if (/ERRO_WIN32 1801\b|does not exist|n[aã]o existe|unknown destination|destino desconhecido/i.test(t)) return erro("IMPRESSORA_NAO_ENCONTRADA", t);
  return erro("FALHOU", t || "saída " + codigoDeSaida);
}

/** Roda o comando (spawn injetado), com teto. */
function rodar(cmd, deps) {
  return new Promise((resolver) => {
    let terminou = false;
    let saidaDeErro = "";
    let filho;
    const fim = (codigo, estourou) => {
      if (terminou) return;
      terminou = true;
      clearTimeout(teto);
      resolver(resultadoDoComando(codigo, saidaDeErro, estourou));
    };
    const teto = setTimeout(() => {
      try { filho && filho.kill(); } catch { /* já saiu */ }
      fim(null, true);
    }, deps.tetoMs || TETO_MS);
    try {
      filho = deps.spawn(cmd.arquivo, cmd.args, {
        env: cmd.env ? Object.assign({}, deps.env || {}, cmd.env) : deps.env,
        windowsHide: true,
        shell: false,
        stdio: ["pipe", "ignore", "pipe"],
      });
    } catch (e) {
      saidaDeErro = String((e && e.message) || e);
      fim(-1, false);
      return;
    }
    if (filho.stderr) filho.stderr.on("data", (d) => { if (saidaDeErro.length < 2000) saidaDeErro += String(d); });
    filho.on("error", (e) => { saidaDeErro += String((e && e.message) || e); fim(-1, false); });
    filho.on("close", (codigo) => fim(codigo, false));
    try {
      if (filho.stdin) filho.stdin.end(cmd.entrada || undefined);
    } catch { /* o close conta a história */ }
  });
}

/** Bytes crus para uma impressora de rede (TCP, 9100). */
function enviarPelaRede(rede, bytes, deps) {
  const r = redeValida(rede);
  if (!r) return Promise.resolve(erro("PEDIDO_INVALIDO", "endereço de rede inválido"));
  return new Promise((resolver) => {
    let terminou = false;
    const fim = (res) => { if (!terminou) { terminou = true; try { sock.destroy(); } catch { /* nada */ } resolver(res); } };
    const sock = deps.net.connect({ host: r.host, port: r.porta });
    sock.setTimeout(deps.tetoRedeMs || 4000);
    sock.on("connect", () => sock.end(Buffer.from(bytes), () => fim({ ok: true })));
    sock.on("timeout", () => fim(erro("TEMPO_ESGOTADO")));
    sock.on("error", (e) => {
      const c = e && e.code;
      fim(c === "ECONNREFUSED" || c === "EHOSTUNREACH" || c === "ENETUNREACH" || c === "ETIMEDOUT" ? erro("IMPRESSORA_OFFLINE", c) : erro("FALHOU", c || String(e)));
    });
  });
}

/**
 * Manda `bytes` para onde a configuração da gaveta manda.
 * Rede ganha de impressora; impressora vazia = a do cupom.
 */
function enviarRaw(config, bytes, deps) {
  const g = (config && config.gaveta) || {};
  if (g.rede) return enviarPelaRede(g.rede, bytes, deps);
  const nome = g.impressora || (config && config.impressoras && config.impressoras.cupom) || null;
  if (!nome) return Promise.resolve(erro("SEM_IMPRESSORA"));
  const cmd = comandoRaw(deps.plataforma, nome, bytes);
  if (!cmd) return Promise.resolve(erro("PEDIDO_INVALIDO", "nome de impressora inválido"));
  return rodar(cmd, deps);
}

/** abrirGaveta(): só com a gaveta ligada nas configurações deste computador. */
function abrirGaveta(config, deps) {
  const g = (config && config.gaveta) || {};
  if (!g.ligada) return Promise.resolve(erro("GAVETA_DESLIGADA"));
  return enviarRaw(config, pulsoDaGaveta(g.pino), deps);
}

module.exports = {
  TETO_MS,
  pulsoDaGaveta,
  SCRIPT_RAW_WINDOWS,
  scriptCodificado,
  comandoRaw,
  resultadoDoComando,
  rodar,
  enviarPelaRede,
  enviarRaw,
  abrirGaveta,
};
