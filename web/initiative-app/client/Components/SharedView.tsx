import * as React from "react";

let latest: any;
let writer = "";
let url = "";
let message = "";
let scheduled = 0;
let inflight: Promise<void>;
// Délai de regroupement des modifications du MJ avant publication.
const PUBLISH_DELAY = 300;
const notify = () => window.dispatchEvent(new Event("initiative-sharing"));

async function publish() {
  const secret = writer;
  if (!secret || !latest) return;
  const snapshot = latest;
  try {
    const response = await fetch("/api/initiative", {
      method:"PUT", headers:{"Content-Type":"application/json",Authorization:"Bearer "+secret,...(url?{"X-Initiative-Update":"1"}:{})},
      body:JSON.stringify(snapshot)
    });
    const data = await response.json();
    if (!response.ok || !data.id) throw new Error(data.error||"");
    if (writer !== secret) return;
    url = location.origin + "/initiative/player.html#live=" + data.id;
    message = "";
  } catch (error) {
    message = error.message.includes("INITIATIVE") ? error.message : "Partage indisponible. Vérifiez le service Initiative et son stockage.";
    if (!url) writer = "";
  } finally {
    inflight = undefined;
    notify();
    if (writer && (snapshot !== latest || message)) schedule(message ? 8000 : PUBLISH_DELAY);
  }
}

function schedule(delay = PUBLISH_DELAY) {
  if (!scheduled && !inflight && writer) scheduled = window.setTimeout(() => {
    scheduled = 0;
    inflight = publish();
  },delay);
}

export function projectEncounter(view: any) {
  latest = view;
  schedule();
}

export function SharedView() {
  const [, refresh] = React.useReducer(n=>n+1,0);
  React.useEffect(()=>{
    window.addEventListener("initiative-sharing",refresh);
    return ()=>window.removeEventListener("initiative-sharing",refresh);
  },[]);
  async function toggle() {
    if (writer) {
      const secret = writer;
      writer = "";
      clearTimeout(scheduled);
      scheduled = 0;
      await inflight;
      try {
        const response = await fetch("/api/initiative",{method:"DELETE",headers:{Authorization:"Bearer "+secret}});
        if (!response.ok) throw new Error();
        url = ""; message = "";
      } catch { message = "Suppression non confirmée. Réessayez."; writer=secret; }
    } else {
      if (!latest) {message="En attente de la rencontre."; notify(); return;}
      writer = Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
      message = "Connexion…";
      inflight = publish();
    }
    notify();
  }
  return <div className="cv-share">
    <button type="button" onClick={toggle}>{writer?"Arrêter le partage":"Partager à distance"}</button>
    {url && <><input aria-label="Lien joueur" readOnly value={url} onFocus={e=>e.target.select()}/>
      <button type="button" onClick={()=>navigator.clipboard?.writeText(url)}>Copier le lien</button></>}
    {message && <small role="status">{message}</small>}
  </div>;
}
