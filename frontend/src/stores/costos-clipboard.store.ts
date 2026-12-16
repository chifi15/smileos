import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { MaterialUsage } from "@/types/costos";

export interface CostosClipboard {
  materials: MaterialUsage[];
  name: string;
  sourceAptId: string;
}

interface CostosClipboardState {
  clipboard: CostosClipboard | null;
  setClipboard: (c: CostosClipboard | null) => void;
}

// Persistido en sessionStorage para poder copiar los materiales de una cita
// en un tratamiento y pegarlos en una cita de otro tratamiento.
export const useCostosClipboard = create<CostosClipboardState>()(
  persist(
    (set) => ({
      clipboard: null,
      setClipboard: (clipboard) => set({ clipboard }),
    }),
    {
      name: "smileos-costos-clipboard",
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
