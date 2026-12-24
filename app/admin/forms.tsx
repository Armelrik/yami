"use client";
import { useState, type FormEvent } from "react";
import { categories, type Dish, type Restaurant } from "../../lib/core";
import type { Group } from "../../lib/options";
import Options from "./options";
export type Send = (body: object) => Promise<any>;
// Réduit la photo dans le navigateur avant l'envoi.
async function shrink(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || !file.size) return undefined;
  const picture = await createImageBitmap(file);
  const ratio = Math.min(1, 900 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * ratio);
  canvas.height = Math.round(picture.height * ratio);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
}
function useItemForm(
  run: Send,
  build: (f: FormData) => object,
  done: () => void,
) {
  const [error, warn] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    warn("");
    let image;
    try {
      image = await shrink(f.get("photo"));
    } catch {
      return warn("Cette photo ne peut pas être lue.");
    }
    if (await run({ ...build(f), image })) {
      form.reset();
      done();
    }
  };
  return { submit, alert: error && <p role="alert">{error}</p> };
}
const Description = ({ value }: { value?: string }) => (
  <>
    Description
    <textarea
      name="description"
      aria-label="Description"
      rows={2}
      maxLength={300}
      defaultValue={value}
    />
  </>
);
const Photo = () => (
  <>
    Photo
    <input type="file" name="photo" aria-label="Photo" accept="image/*" />
  </>
);
export function RestaurantForm({
  value,
  run,
  done,
}: {
  value?: Restaurant;
  run: Send;
  done: () => void;
}) {
  const { submit, alert } = useItemForm(
    run,
    (f) => ({
      action: "restaurant",
      id: value?.id,
      name: f.get("name"),
      zone: f.get("zone"),
      description: f.get("description"),
    }),
    done,
  );
  return (
    <form onSubmit={submit}>
      Nom
      <input
        name="name"
        aria-label="Nom du restaurant"
        required
        maxLength={80}
        defaultValue={value?.name}
      />
      Quartier
      <input
        name="zone"
        aria-label="Quartier du restaurant"
        maxLength={60}
        defaultValue={value?.zone}
      />
      <Description value={value?.description} />
      <Photo />
      <button className="cta">Enregistrer</button>
      {alert}
    </form>
  );
}
export function DishForm({
  value,
  restaurant,
  request,
  run,
  done,
}: {
  value?: Omit<Dish, "available">;
  restaurant: string;
  request?: string;
  run: Send;
  done: () => void;
}) {
  const [options, choose] = useState<Group[]>(value?.options ?? []);
  const { submit, alert } = useItemForm(
    run,
    (f) => ({
      action: "dish",
      request,
      id: value?.id,
      restaurant,
      name: f.get("name"),
      price: Number(f.get("price")),
      category: Number(f.get("category")),
      description: f.get("description"),
      options,
    }),
    done,
  );
  return (
    <form onSubmit={submit}>
      Nom
      <input
        name="name"
        aria-label="Nom du plat"
        required
        maxLength={80}
        defaultValue={value?.name}
      />
      Prix en F CFA
      <input
        name="price"
        aria-label="Prix"
        type="number"
        min={1}
        max={1000000}
        required
        defaultValue={value?.price}
      />
      Catégorie
      <select
        name="category"
        aria-label="Catégorie"
        defaultValue={value?.category ?? 1}
      >
        {categories.slice(1).map((c, i) => (
          <option key={c} value={i + 1}>
            {c}
          </option>
        ))}
      </select>
      <Description value={value?.description} />
      <Photo />
      Tailles et suppléments
      <Options value={options} change={choose} />
      <button className="cta">Enregistrer</button>
      {alert}
    </form>
  );
}
