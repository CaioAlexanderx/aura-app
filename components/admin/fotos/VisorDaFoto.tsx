// A foto grande ao lado do formulário: roda do mouse ou botões aumentam,
// arrastar move, e dá para girar a que veio deitada (30/12/2026).
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { Colors } from "@/constants/colors";
import type { FotoDoLote } from "@/services/mandaFotoApi";
import { useToque } from "./toque";

const PASSO = 1.35;
const MAX = 8;

function Botao({ children, onPress, rotulo, desligado, testID }: { children: string; onPress: () => void; rotulo: string; desligado?: boolean; testID?: string }) {
  const { toque } = useToque();
  return (
    <Pressable onPress={onPress} disabled={desligado} accessibilityRole="button" accessibilityLabel={rotulo} testID={testID}
      style={{ minWidth: toque(40), minHeight: toque(40), paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: Colors.border2, backgroundColor: Colors.bg4, alignItems: "center", justifyContent: "center", opacity: desligado ? 0.4 : 1 }}>
      <Text style={{ fontSize: 13, fontWeight: "700", color: Colors.ink }}>{children}</Text>
    </Pressable>
  );
}

export function VisorDaFoto({ fotos, atual, onAtual, onVenceu, altura }: {
  fotos: FotoDoLote[]; atual: number; onAtual: (i: number) => void;
  /** O endereço da foto venceu (15 min) ou não abriu. */
  onVenceu: () => void;
  altura: number;
}) {
  const [vista, setVista] = useState({ zoom: 1, x: 0, y: 0, giro: 0 });
  const [semFoto, setSemFoto] = useState<string | null>(null);
  const caixa = useRef<any>(null);
  const arrasto = useRef<{ x: number; y: number } | null>(null);
  const foto = fotos[atual] || null;
  useEffect(() => { setVista({ zoom: 1, x: 0, y: 0, giro: 0 }); }, [foto?.id]);

  const aproximar = (f: number) => setVista((v) => {
    const zoom = Math.min(MAX, Math.max(1, v.zoom * f));
    const r = zoom / v.zoom;
    return zoom === 1 ? { ...v, zoom, x: 0, y: 0 } : { ...v, zoom, x: v.x * r, y: v.y * r };
  });
  // A roda precisa de preventDefault, e o React registra a roda como passiva.
  useEffect(() => {
    const no = caixa.current as HTMLElement | null;
    if (!no || typeof no.addEventListener !== "function") return;
    const roda = (e: WheelEvent) => { e.preventDefault(); aproximar(e.deltaY < 0 ? PASSO : 1 / PASSO); };
    no.addEventListener("wheel", roda, { passive: false });
    return () => no.removeEventListener("wheel", roda);
  }, [!!foto]);

  const gestos: any = {
    onPointerDown: (e: any) => { arrasto.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY }; try { e.currentTarget.setPointerCapture(e.nativeEvent.pointerId); } catch { /* ok */ } },
    onPointerMove: (e: any) => {
      const a = arrasto.current;
      if (!a) return;
      const dx = e.nativeEvent.clientX - a.x, dy = e.nativeEvent.clientY - a.y;
      arrasto.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
      setVista((v) => (v.zoom === 1 ? v : { ...v, x: v.x + dx, y: v.y + dy }));
    },
    onPointerUp: () => { arrasto.current = null; },
    onPointerCancel: () => { arrasto.current = null; },
  };

  if (!foto) return null;
  return (
    <View testID="fotos-visor" style={{ gap: 10 }}>
      <View ref={caixa} {...gestos} style={{ height: altura, borderRadius: 14, borderWidth: 1, borderColor: Colors.border2, backgroundColor: "#0b0b12", overflow: "hidden", ...({ cursor: vista.zoom > 1 ? "grab" : "default", touchAction: vista.zoom > 1 ? "none" : "auto", userSelect: "none" } as any) }}>
        {foto.url && semFoto !== foto.url ? (
          <Image key={foto.url} source={{ uri: foto.url }} resizeMode="contain" accessibilityLabel={"Foto " + (atual + 1)}
            onError={() => { setSemFoto(foto.url); onVenceu(); }}
            style={{ width: "100%", height: "100%", transform: [{ translateX: vista.x }, { translateY: vista.y }, { scale: vista.zoom }, { rotate: vista.giro + "deg" }] }} />
        ) : <Text style={{ color: "#cfcbe0", fontSize: 13, margin: 16 }}>Abrindo a foto. Se ela não aparecer, atualize a página.</Text>}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Botao rotulo="Foto anterior" onPress={() => onAtual(atual - 1)} desligado={atual === 0} testID="fotos-anterior">{"‹"}</Botao>
        <Text testID="fotos-posicao" style={{ fontSize: 13, fontWeight: "700", color: Colors.ink, minWidth: 92, textAlign: "center" }}>{"Foto " + (atual + 1) + " de " + fotos.length}</Text>
        <Botao rotulo="Próxima foto" onPress={() => onAtual(atual + 1)} desligado={atual >= fotos.length - 1} testID="fotos-proxima">{"›"}</Botao>
        <View style={{ flex: 1 }} />
        <Botao rotulo="Diminuir" onPress={() => aproximar(1 / PASSO)} desligado={vista.zoom === 1}>{"−"}</Botao>
        <Botao rotulo="Aumentar" onPress={() => aproximar(PASSO)} desligado={vista.zoom >= MAX} testID="fotos-aumentar">+</Botao>
        <Botao rotulo="Girar a foto" onPress={() => setVista((v) => ({ ...v, giro: (v.giro + 90) % 360, x: 0, y: 0 }))}>Girar</Botao>
        <Botao rotulo="Ver a foto inteira" onPress={() => setVista({ zoom: 1, x: 0, y: 0, giro: 0 })}>Inteira</Botao>
      </View>
      {fotos.length > 1 ? (
        <ScrollView horizontal contentContainerStyle={{ gap: 6, paddingBottom: 6 }}>
          {fotos.map((f, i) => (
            <Pressable key={f.id} onPress={() => onAtual(i)} accessibilityRole="button" accessibilityLabel={"Abrir a foto " + (i + 1)} testID={"fotos-mini-" + i}
              style={{ width: 52, height: 52, borderRadius: 10, overflow: "hidden", borderWidth: 2, borderColor: i === atual ? Colors.violet : Colors.border, backgroundColor: Colors.bg4 }}>
              {f.url ? <Image source={{ uri: f.url }} resizeMode="cover" style={{ width: 48, height: 48 }} /> : null}
              <Text style={{ position: "absolute", left: 2, bottom: 2, fontSize: 10, fontWeight: "800", color: "#fff", backgroundColor: "rgba(0,0,0,.65)", paddingHorizontal: 4, borderRadius: 4 }}>{i + 1}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
