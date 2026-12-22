import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

type Ctx = { open: boolean; setOpen: (v: boolean) => void };
const MenuCtx = createContext<Ctx>({ open: false, setOpen: () => undefined });

/** Trạng thái mở/đóng menu ☰ của Gia đình, dùng chung cho thanh đầu và ngăn menu */
export function FamilyMenuProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ open, setOpen }), [open]);
  return <MenuCtx.Provider value={value}>{children}</MenuCtx.Provider>;
}
export const useFamilyMenu = () => useContext(MenuCtx);
