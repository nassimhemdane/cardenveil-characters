import { projectEncounter } from "./Components/SharedView";
import { Socket } from "socket.io-client";

type Listener = (...args: any[]) => void;

const storageKey = (encounterId: string) =>
  `cardenveil.improved-initiative.player-view.${encounterId || "local"}`;

/** Socket.IO-compatible local transport for the static Cardenveil build. */
export class LocalSocket {
  public connected = true;
  private listeners = new Map<string, Set<Listener>>();
  private channel = new BroadcastChannel("cardenveil-improved-initiative");

  private live = location.hash.match(/^#live=([a-f0-9]{64})$/)?.[1];
  private polling = false;
  private async refresh() {
    const container = document.getElementById("playerview__container");
    if (!container) return;
    try {
      const response = await fetch("/api/initiative?id="+this.live,{cache:"no-store"});
      if (!response.ok) throw new Error();
      const state = await response.json();
      if (!Array.isArray(state?.Combatants)) throw new Error();
      this.dispatch("encounter updated",state);
      container.removeAttribute("data-offline");
    } catch {
      if(!container.hasAttribute("data-offline"))this.dispatch("encounter updated",{Combatants:[],RoundCounter:0,ActiveCombatantId:null});
      container.setAttribute("data-offline","Vue indisponible · reconnexion…");
    } finally {
      // Relecture chaque seconde ; un onglet joueur masqué ralentit pour ménager le quota Cloudflare.
      window.setTimeout(()=>this.refresh(),document.hidden?5000:1000);
    }
  }

  constructor() {
    if (this.live) return;
    this.channel.onmessage = event => {
      const { event: name, args } = event.data || {};
      if (name) this.dispatch(name, ...(args || []));
    };
    window.addEventListener("storage", event => {
      if (event.key?.startsWith("cardenveil.improved-initiative.player-view.")) {
        this.replay(event.key.split(".").pop() || "local");
      }
    });
    setTimeout(() => this.dispatch("connect"), 0);
  }

  public on(name: string, listener: Listener): this {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name)?.add(listener);
    return this;
  }

  public off(name: string, listener?: Listener): this {
    if (listener) this.listeners.get(name)?.delete(listener);
    else this.listeners.delete(name);
    return this;
  }

  public emit(name: string, ...args: any[]): this {
    if (this.live) {
      if (name === "join encounter" && !this.polling) {
        this.polling = true;
        this.refresh();
      }
      return this;
    }
    const encounterId = typeof args[0] === "string" ? args[0] : "local";
    if (name === "join encounter") {
      this.replay(encounterId);
      return this;
    }
    if (name === "request custom id") {
      const callback = args[1];
      if (typeof callback === "function") callback(true);
      return this;
    }
    if (name === "update encounter") {
      const state = this.read(encounterId);
      state.encounterState = args[1];
      projectEncounter(args[1]);
      this.write(encounterId, state);
      this.broadcast("encounter updated", args[1]);
      return this;
    }
    if (name === "update settings") {
      const state = this.read(encounterId);
      state.settings = args[1];
      this.write(encounterId, state);
      this.broadcast("settings updated", args[1]);
      return this;
    }
    if (name === "combat stats") {
      const state = this.read(encounterId);
      state.combatStats = args[1];
      this.write(encounterId, state);
      this.broadcast("combat stats", args[1]);
    }
    if (name === "suggest damage" || name === "suggest tag") {
      this.broadcast(name, ...args.slice(1));
    }
    return this;
  }

  private read(encounterId: string): Record<string, any> {
    try { return JSON.parse(localStorage.getItem(storageKey(encounterId)) || "{}"); }
    catch { return {}; }
  }

  private write(encounterId: string, state: Record<string, any>) {
    localStorage.setItem(storageKey(encounterId), JSON.stringify(state));
  }

  private replay(encounterId: string) {
    const state = this.read(encounterId);
    if (state.encounterState) this.dispatch("encounter updated", state.encounterState);
    if (state.settings) this.dispatch("settings updated", state.settings);
    if (state.combatStats) this.dispatch("combat stats", state.combatStats);
  }

  private broadcast(name: string, ...args: any[]) {
    this.dispatch(name, ...args);
    this.channel.postMessage({ event: name, args });
  }

  private dispatch(name: string, ...args: any[]) {
    this.listeners.get(name)?.forEach(listener => listener(...args));
  }
}

export const createLocalSocket = (): Socket =>
  new LocalSocket() as unknown as Socket;
