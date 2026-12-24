"use client";

import Image from "next/image";
import { useState } from "react";
import photos from "./category-photos.json";

type CategoryLike = { id?: string | null };
type Photo = { src: string; background: string };

const byId = new Map<string, Photo>(Object.entries(photos));

// Keep the established color treatments for the transparent artwork. The new
// photographic tiles fill their frame; each catalog slug has its own asset.
const backgrounds: Record<string, string> = {
  "bg-blue-50": "bg-blue-50",
  "bg-cyan-50": "bg-cyan-50",
  "bg-indigo-50": "bg-indigo-50",
  "bg-purple-50": "bg-purple-50",
  "bg-fuchsia-50": "bg-fuchsia-50",
  "bg-violet-50": "bg-violet-50",
  "bg-sky-50": "bg-sky-50",
  "bg-slate-100": "bg-slate-100",
  "bg-orange-50": "bg-orange-50",
  "bg-emerald-50": "bg-emerald-50",
  "bg-lime-50": "bg-lime-50",
  "bg-amber-50": "bg-amber-50",
  "bg-pink-50": "bg-pink-50",
  "bg-rose-50": "bg-rose-50",
  "bg-teal-50": "bg-teal-50",
  "bg-green-50": "bg-green-50",
  "bg-yellow-50": "bg-yellow-50",
  "bg-red-50": "bg-red-50",
  "bg-slate-50": "bg-slate-50",
};

function photoFor(category: CategoryLike) {
  return byId.get(String(category.id || "").trim());
}

function PhotoImage({ photo, thumbnail = false }: { photo: Photo; thumbnail?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const isLocalPhoto = photo.src.startsWith("/images/categories/");
  return (
    <Image
      src={photo.src}
      alt=""
      fill
      unoptimized
      sizes={thumbnail ? "32px" : "(max-width: 640px) 112px, 180px"}
      className={isLocalPhoto ? "object-cover" : thumbnail ? "object-contain" : "object-contain p-2 drop-shadow-sm"}
      onError={() => setFailed(true)}
    />
  );
}

export function CategoryArtwork({ category }: { category: CategoryLike }) {
  const photo = photoFor(category);
  // No inherited photo, generic icon, or guessed semantic match: newly added
  // unknown categories retain their readable label until a photo is reviewed.
  return (
    <div data-category-artwork={category.id || ""} className={`relative size-full overflow-hidden ${backgrounds[photo?.background || ""] || "bg-slate-50"}`}>
      {photo && <PhotoImage key={photo.src} photo={photo} />}
    </div>
  );
}

export function CategoryThumbnail({ category, className = "size-6 shrink-0" }: {
  category: CategoryLike;
  className?: string;
}) {
  const photo = photoFor(category);
  if (!photo) return null;
  return (
    <span data-category-thumbnail={category.id || ""} aria-hidden="true" className={`relative inline-block shrink-0 overflow-hidden rounded-sm ${backgrounds[photo.background] || "bg-slate-50"} ${className}`}>
      <PhotoImage key={photo.src} photo={photo} thumbnail />
    </span>
  );
}
