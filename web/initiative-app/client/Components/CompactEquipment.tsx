import * as React from "react";
import { AtelierWidget } from "./AtelierWidget";
const text = (value: any): string =>
  Array.isArray(value)
    ? value.filter(item => typeof item === "string").join(" · ")
    : typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
export function CompactEquipment({
  source,
  bag = false
}: {
  source: any;
  bag?: boolean;
}) {
  const [detail, setDetail] = React.useState<any>(null);
  const weapons = Array.isArray(source?.weapons)
    ? source.weapons.filter(Boolean)
    : [];
  const equipment = source?.equipment || {};
  const entries = bag
    ? Array.isArray(source?.inventoryItems)
      ? source.inventoryItems
      : []
    : [
        ...weapons,
        ...(Array.isArray(equipment.armes) ? equipment.armes : []).filter(
          item =>
            !weapons.some(
              weapon =>
                (weapon.id && weapon.id === item?.id) ||
                (!item?.id && (weapon.nom === item?.nom || weapon.nom === item))
            )
        ),
        ...Object.entries(equipment)
          .filter(([key]) => key !== "armes")
          .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
      ];
  const items = entries
    .map(item => (typeof item === "string" ? { name: item } : item))
    .filter(
      item =>
        item &&
        typeof item === "object" &&
        (item.nom || item.name || item.armure != null)
    );
  return (
    <>
      <div className="v2-items">
        {items.map((item, index) => (
          <div className="v2-item" key={index}>
            <i
              className={`fas ${
                item.de
                  ? "fa-khanda"
                  : item.armure != null
                  ? "fa-shield-alt"
                  : "fa-box"
              }`}
              aria-hidden="true"
            />
            <span>
              <b>{text(item.nom || item.name) || "Armure"}</b>
              <small>
                {[
                  item.de ? `Dé ${item.de}` : "",
                  item.armure != null ? `Armure ${item.armure}` : "",
                  text(item.proprietes || item.tags || item.attributs),
                  item.quantite != null ? `× ${item.quantite}` : ""
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <button type="button" onClick={() => setDetail(item)}>
              Détails
            </button>
          </div>
        ))}
      </div>
      {!items.length && bag && <small>Sac vide</small>}
      {detail && (
        <AtelierWidget
          kind="item"
          model={{
            initialDraft: detail,
            readOnly: true,
            hiddenFields: ["deflexion"],
            editIndex: 0,
            editIsWeapon: !!detail.de,
            onPick: () => setDetail(null)
          }}
        />
      )}
    </>
  );
}
