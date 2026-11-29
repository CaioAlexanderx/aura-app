// Ícone "smartphone" (Feather) no Icon do app: o item "O celular continua valendo" da conexão usa ele.
import React from "react";
import renderer from "react-test-renderer";
import { Icon } from "@/components/Icon";

describe("Icon smartphone", () => {
  it("existe e desenha o traçado do Feather (não renderiza vazio)", () => {
    const t = renderer.create(<Icon name="smartphone" size={19} color="#fff" />);
    const json = JSON.stringify(t.toJSON());
    expect(json).toContain("M7 2h10a2 2 0 012 2v16a2 2 0 01-2 2H7a2 2 0 01-2-2V4a2 2 0 012-2z");
    expect(json).toContain("M12 18h.01");
  });
});
