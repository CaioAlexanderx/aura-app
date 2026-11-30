// E11 — faixa "em fase de testes" na tela de WhatsApp: texto, botão com o link exato, constante, dojô e conta da Aura.
import React from "react";
import { render, screen, fireEvent, configure } from "@testing-library/react-native";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

import { Linking } from "react-native";
import { FaixaEmTestes, TEXTO_EM_TESTES } from "@/components/whatsapp/FaixaEmTestes";
import { faixaEmTestesVisivel, WHATSAPP_EM_TESTES } from "@/utils/whatsappOficialLiberado";

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });

describe("faixa em fase de testes", () => {
  it("a constante vem ligada", () => { expect(WHATSAPP_EM_TESTES).toBe(true); });

  it("mostra o texto e o botão abre a conversa com a Aura, com a mensagem exata e sem dado nenhum", () => {
    const abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
    render(<FaixaEmTestes />);
    expect(JSON.stringify(screen.toJSON())).toContain(TEXTO_EM_TESTES);
    expect(TEXTO_EM_TESTES).toBe("O WhatsApp na Aura está em fase de testes. Se algo não funcionar como você esperava, fale com a gente.");
    const b = ids("wa-faixa-em-testes-falar").find((a: any) => a.props.accessibilityRole === "button")!;
    expect(b.props.accessibilityLabel).toBe("Falar com a Aura sobre o WhatsApp na Aura");
    fireEvent.press(b);
    expect(abrir).toHaveBeenCalledWith("https://wa.me/5511956305269?text=" + encodeURIComponent("Estou usando o WhatsApp na Aura e preciso de ajuda"));
    abrir.mockRestore();
  });

  it("visibilidade: some com a constante falsa, no dojô, na federação e na conta da Aura", () => {
    expect(faixaEmTestesVisivel({ id: "l1" })).toBe(true);
    expect(faixaEmTestesVisivel(null)).toBe(true);
    expect(faixaEmTestesVisivel({ id: "l1" }, false)).toBe(false);
    expect(faixaEmTestesVisivel({ vertical_active: "karate_dojo" })).toBe(false);
    expect(faixaEmTestesVisivel({ vertical: "karate_federation" })).toBe(false);
    expect(faixaEmTestesVisivel({ hub_tenant: true })).toBe(false);
  });
});
