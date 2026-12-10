import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Avvisi dei passi del programma accesi o spenti (resta salvato sul telefono). */
type RemindersState = {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
};

export const useReminders = create<RemindersState>()(
  persist((set) => ({ enabled: false, setEnabled: (enabled) => set({ enabled }) }), { name: "lievora-avvisi" }),
);
