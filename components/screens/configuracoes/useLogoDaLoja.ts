import { Platform } from "react-native";
import { toast } from "@/components/Toast";
import { useAuthStore } from "@/stores/auth";
import { BASE_URL } from "@/services/api";

// ============================================================
// A logo da loja em Configurações: enviar e tirar.
//
// A mesma lógica que morava no ProfileHero (extraída em 29/11/2026, PR C):
// no web abre o seletor de arquivo (PNG, JPG ou WebP, até 2 MB), mostra a
// logo na hora, guarda no navegador, envia para o storage da loja e avisa o
// perfil (`onLogoSaved`). Tirar limpa tudo e avisa (`onLogoRemoved`).
// ============================================================

export function useLogoDaLoja({ onLogoSaved, onLogoRemoved }: { onLogoSaved?: (url: string) => void; onLogoRemoved?: () => void } = {}) {
  const { company, token, companyLogo, setCompanyLogo } = useAuthStore();

  async function enviarLogo() {
    if (Platform.OS !== "web") return;
    const input = document.createElement("input");
    input.type = "file"; input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = async (e: any) => {
      const file = e.target?.files?.[0]; if (!file) return;
      if (file.size > 2 * 1024 * 1024) { toast.error("Max 2MB"); return; }
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Full = reader.result as string;
        setCompanyLogo(base64Full);
        try { if (typeof localStorage !== "undefined") localStorage.setItem("aura_company_logo", base64Full); } catch {}

        if (company?.id && token) {
          try {
            const base64Data = base64Full.split(",")[1] || base64Full;
            const contentType = file.type || "image/png";
            const res = await fetch(`${BASE_URL}/companies/${company.id}/storage/upload`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
              body: JSON.stringify({ content: base64Data, filename: "logo." + (contentType.split("/")[1] || "png"), category: "branding", content_type: contentType }),
            });
            if (res.ok) {
              const data = await res.json();
              if (data.url) { setCompanyLogo(data.url); onLogoSaved?.(data.url); }
            }
          } catch {}
        }
        toast.success("Logo atualizada");
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  function tirarLogo() {
    setCompanyLogo("");
    try { if (typeof localStorage !== "undefined") localStorage.removeItem("aura_company_logo"); } catch {}
    onLogoRemoved?.();
    toast.info("Logo removida");
  }

  return { logo: companyLogo || "", enviarLogo, tirarLogo, podeEnviar: Platform.OS === "web" };
}
