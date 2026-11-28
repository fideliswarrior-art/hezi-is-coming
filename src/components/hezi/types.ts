import type {
  HeziEventItem,
  HeziNotification,
  HeziPartner,
  HeziUser,
} from "@/lib/hezi/store";

export type AppTab = "home" | "pelada" | "painel" | "login" | "assinante" | "rankings" | "teams" | "partner_panel";
export type StaffSubTabKey =
  | "cm"
  | "nf"
  | "ev"
  | "av"
  | "al"
  | "us"
  | "pa"
  | "db"
  | "parceiros"
  | "perfil";

export interface AppContextProps {
  users: HeziUser[];
  evs: HeziEventItem[];
  partners: HeziPartner[];
  currentPartner: HeziPartner | null;
  setEvs: (evs: HeziEventItem[]) => void;
  notifications: HeziNotification[];
  me: HeziUser | null;
  role: "visitante" | "jogador" | "aluno" | "professor" | "partner" | "admin";
  upd: (id: number, patch: Partial<HeziUser>) => void;
  addUser: (u: HeziUser) => void;
  deleteUser: (id: number) => void;
  addPartner: (p: HeziPartner) => void;
  updPartner: (id: string, patch: Partial<HeziPartner>) => void;
  deletePartner: (id: string) => void;
  say: (msg: string) => void;
  join: (eid: number) => void;
  leaveQueue: (eid: number) => void;
  cancelQueueRequest: (notifId: string) => void;
  approveQueueRequest: (notifId: string) => void;
  rejectQueueRequest: (notifId: string) => void;
  sendGroupInvite: (toUserId: number, eventId: number) => void;
  acceptGroupInvite: (notifId: string) => void;
  rejectGroupInvite: (notifId: string) => void;
  openEmailVerifyForUser: (u: HeziUser) => void;
  selectedEventId: number | null;
  setSelectedEventId: (id: number | null) => void;
  setTab: (tab: AppTab) => void;
  setCad: (open: boolean) => void;
  openCourtMaster: () => void;
  goMeuPerfil: () => void;
  goQueroSerAssinante: () => void;
  openLoginForAssinante: () => void;
  openRegisterForAssinante: () => void;
}
