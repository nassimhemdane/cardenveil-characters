import * as React from "react";

export function LoadingIndicator() {
  return (
    <div className="loading-indicator">
      <img
        src="../img/boot-white-on-darkred-192.png"
        alt="Chargement de Cardenveil Encounters"
      />
      <p>Loading...</p>
    </div>
  );
}
