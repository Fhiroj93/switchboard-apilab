import { Store } from "@/lib/store";

/** The panel that is open at the side, if any. */
export type Drawer = "lessons" | "history" | null;
export const drawerStore = new Store<Drawer>(null);
