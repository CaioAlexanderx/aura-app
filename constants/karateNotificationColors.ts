// ============================================================
// Ponte Shoji → sino de notificações (#1520, 09/12/2026).
//
// NotificationBell/Drawer leem o tema GLOBAL do app por padrão (escuro,
// violeta). Na topbar CLARA do celular do Karatê isso aparecia como um
// quadrado azul-marinho no meio do papel. Mesmo mecanismo do Studio
// (studioNotificationColors): o shell passa esta paleta via `colors`.
// ============================================================
import type { AuraColors } from "@/constants/colors";
import { ShojiPalette as P } from "@/constants/karateTheme";

export const karateNotificationColors: AuraColors = {
  bg:      P.paperWarm,
  bg2:     P.paper,
  bg3:     P.paper2,
  bg4:     P.paper3,
  ink:     P.ink,
  ink2:    P.ink2,
  ink3:    P.ink2,
  border:  P.line2,
  border2: P.line2,
  violet:  P.red,
  violet2: P.red2,
  violet3: P.red2,
  violet4: P.red,
  violetD: P.redWash,
  green:   P.ok,
  greenD:  P.okWash,
  red:     P.danger,
  redD:    P.dangerWash,
  amber:   P.warn,
  amberD:  P.warnWash,
} as AuraColors;
