import * as React from "react";

export interface AtelierApi {
  combatStats(sheet: any): any;
  impact(
    amount: number,
    armor?: number,
    parry?: number,
    type?: string
  ): { raw: number; damage: number; armor: number; parry: number };
  sound(family: string, volume?: number): Promise<void>;
  localCharacter(): Promise<any>;
  giveItem(sheet: any, payload: any): any;
  mount(
    target: HTMLElement,
    kind: string,
    props: any
  ): { update(props: any): void; destroy(): void };
  attack(weapon: any, stats: any, miss: number, options?: any): Promise<any>;
  weapons: any[];
  attackWeapon(weapon:any, stats:any, miss:number): {de:string;bonus:number};
  weaponProfile(weapon: any): { type: string; properties: string[] };
  weaponTypes: Array<{ value: string; label: string; properties: string[] }>;
  animate(data: any): Promise<any>;
}
declare global {
  interface Window {
    CardenveilAtelier?: AtelierApi;
  }
}
let pending: Promise<AtelierApi>;
export function loadAtelier(): Promise<AtelierApi> {
  if (window.CardenveilAtelier)
    return Promise.resolve(window.CardenveilAtelier);
  if (pending) return pending;
  pending = fetch("/atelier/initiative-widgets.html", { cache: "no-store" })
    .then(response => {
      if (!response.ok)
        throw new Error(
          "Les composants Atelier sont indisponibles. Reconstruire l’Atelier."
        );
      return response.text();
    })
    .then(
      html =>
        new Promise<AtelierApi>((resolve, reject) => {
          const doc = new DOMParser().parseFromString(html, "text/html");
          doc.querySelectorAll('link[rel="stylesheet"]').forEach(node => {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = node.getAttribute("href");
            document.head.appendChild(link);
          });
          const source = doc
            .querySelector('script[type="module"]')
            ?.getAttribute("src");
          if (!source) {
            reject(new Error("Entrée des composants Atelier manquante."));
            return;
          }
          const script = document.createElement("script");
          script.type = "module";
          script.src = source;
          const timeout = window.setTimeout(
            () => reject(new Error("Le chargement Atelier a expiré.")),
            15000
          );
          script.onload = () => {
            clearTimeout(timeout);
            if (window.CardenveilAtelier) resolve(window.CardenveilAtelier);
            else reject(new Error("Composants Atelier non initialisés."));
          };
          script.onerror = () => {
            clearTimeout(timeout);
            reject(new Error("Chargement des composants Atelier impossible."));
          };
          document.head.appendChild(script);
        })
    )
    .catch(error => {
      pending = undefined;
      throw error;
    });
  return pending;
}

export function AtelierWidget({
  kind,
  model,
  fallback = null
}: {
  kind: string;
  model: any;
  fallback?: React.ReactNode;
}) {
  const host = React.useRef<HTMLDivElement>(null);
  const instance = React.useRef<ReturnType<AtelierApi["mount"]>>(null);
  const latest = React.useRef(model);
  latest.current = model;
  const [ready, setReady] = React.useState(false);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    if (typeof fetch !== "function") return;
    let active = true;
    loadAtelier()
      .then(api => {
        if (!active || !host.current) return;
        instance.current = api.mount(host.current, kind, latest.current);
        setReady(true);
      })
      .catch(reason => {
        if (active) setError(reason.message);
      });
    return () => {
      active = false;
      instance.current?.destroy();
      instance.current = null;
    };
  }, [kind]);
  React.useEffect(() => {
    instance.current?.update(model);
  });
  return (
    <div className={`c-atelier-widget c-atelier-widget--${kind}`}>
      <div ref={host} />
      {!ready && fallback}
      {error && (
        <small className="c-widget-error" role="status">
          {error}
        </small>
      )}
    </div>
  );
}
