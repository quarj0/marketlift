"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ImagePlus, Loader2, RefreshCw } from "lucide-react";

import { CategoryPicker } from "@/components/selling/category-picker";
import { LocationFields } from "@/components/location/location-fields";
import { MarketplaceShell } from "@/components/layout/marketplace-shell";
import { SellingSidebar } from "@/components/selling/selling-sidebar";
import {
  CategoryFields,
  validateCategoryAttributes,
  type CategoryFieldErrors,
} from "@/components/selling/category-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";
import { categoryService } from "@/services/category.service";
import { maxListingPhotos } from "@/lib/listing-media";
import { sellingService } from "@/services/selling.service";
import type { ListingAttributes, ListingCondition } from "@/types";

export function EditListingClient() {
  const { t, tr, locale, categoryName } = useLocale();
  const { market, listingMediaPolicy } = useMarket();
  const params = useParams<{ id: string }>();
  const listingId = params.id;
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: "",
    description: "",
    price: 0,
    condition: "Used" as ListingCondition,
    negotiable: false,
    stateName: "",
    stateCode: "",
    city: "",
    district: "",
    locationToken: undefined as string | undefined,
    latitude: undefined as number | undefined,
    longitude: undefined as number | undefined,
  });
  const [attributes, setAttributes] = useState<ListingAttributes>({});
  const [attributeErrors, setAttributeErrors] = useState<CategoryFieldErrors>(
    {},
  );
  const [replacementPhotos, setReplacementPhotos] = useState<File[]>([]);
  const [replacementPhotoError, setReplacementPhotoError] = useState("");
  const [replacementVideo, setReplacementVideo] = useState<File | null>(null);
  const [replacementVideoPreview, setReplacementVideoPreview] = useState("");
  const [removeExistingVideo, setRemoveExistingVideo] = useState(false);
  const [videoError, setVideoError] = useState("");
  const videoValidationId = useRef(0);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");

  const listingQuery = useQuery({
    queryKey: ["selling", "listing", listingId],
    queryFn: () => sellingService.getListing(listingId),
    enabled: Boolean(listingId),
  });
  const listing = listingQuery.data;
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [categoryConfirmed, setCategoryConfirmed] = useState(false);
  const activeCategoryId = selectedCategoryId ?? listing?.category ?? "";
  const categoryChanged = Boolean(listing && activeCategoryId !== listing.category);

  const categoryQuery = useQuery({
    queryKey: ["category-configuration", activeCategoryId],
    queryFn: () => categoryService.getConfiguration(activeCategoryId),
    enabled: Boolean(activeCategoryId),
    staleTime: 5 * 60_000,
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: categoryService.getCategories,
    staleTime: 5 * 60_000,
  });
  const maxPhotos = maxListingPhotos(categoriesQuery.data ?? [], activeCategoryId, listingMediaPolicy);

  useEffect(() => {
    if (!listing) return;
    const frame = window.requestAnimationFrame(() => {
      setForm({
        title: listing.title,
        description: listing.description,
        price: listing.price,
        condition: listing.condition ?? "Used",
        negotiable: Boolean(listing.negotiable),
        stateName: listing.location.state || "",
        stateCode: listing.location.stateCode || "",
        city: listing.location.city || "",
        district: listing.location.district || "",
        locationToken: listing.location.locationToken,
        latitude: listing.location.latitude,
        longitude: listing.location.longitude,
      });
      setAttributes(listing.attributes ?? {});
    });
    return () => window.cancelAnimationFrame(frame);
  }, [listing]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!listing || !categoryQuery.data)
        throw new Error(t("selling.edit.dataUnavailable"));
      return sellingService.updateListing(listing.id, {
        title: form.title.trim(),
        description: form.description.trim(),
        price: Number(form.price),
        category: activeCategoryId,
        condition: categoryQuery.data.condition.enabled
          ? form.condition
          : undefined,
        negotiable: form.negotiable,
        location: {
          countryCode: listing.location.countryCode || market.code,
          state: form.stateName || listing.location.state || form.stateCode,
          stateCode: form.stateCode,
          city: form.city.trim(),
          district: form.district.trim(),
          locationToken: form.locationToken,
          latitude: form.latitude,
          longitude: form.longitude,
        },
        images: replacementPhotos.length ? replacementPhotos : undefined,
        video: replacementVideo ?? undefined,
        removeVideo: removeExistingVideo,
        attributes,
        categorySchemaVersion: categoryQuery.data.schemaVersion,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["selling", "listing", listingId], updated);
      void queryClient.invalidateQueries({ queryKey: ["selling-listings"] });
      void queryClient.invalidateQueries({ queryKey: ["listing"] });
      void queryClient.invalidateQueries({ queryKey: ["listing-pages"] });
      void queryClient.invalidateQueries({ queryKey: ["marketplace"] });
      void queryClient.invalidateQueries({ queryKey: ["listing-commerce"] });
      setSelectedCategoryId(null);
      setCategoryConfirmed(false);
      setReplacementPhotos([]);
      if (replacementVideoPreview.startsWith("blob:")) URL.revokeObjectURL(replacementVideoPreview);
      setReplacementVideo(null);
      setReplacementVideoPreview("");
      setRemoveExistingVideo(false);
      setVideoError("");
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    },
  });

  const save = () => {
    setSaveError("");
    if (!categoryQuery.data || (categoryChanged && listing?.status === "published" && !categoryConfirmed)) return;
    const errors = validateCategoryAttributes(
      categoryQuery.data,
      attributes,
      t,
      tr,
    );
    setAttributeErrors(errors);
    if (Object.keys(errors).length) return;
    const invalid = form.title.trim().length < 8
      ? (locale === "pt-BR" ? "Digite um título com pelo menos 8 caracteres." : "Enter a title with at least 8 characters.")
      : !form.description.trim()
        ? (locale === "pt-BR" ? "Preencha a descrição do anúncio." : "Enter a listing description.")
        : !form.city.trim()
          ? (locale === "pt-BR" ? "Selecione a cidade do anúncio." : "Choose the listing’s city.")
          : !form.district.trim()
            ? (locale === "pt-BR" ? "Preencha o bairro antes de salvar." : "Enter the neighborhood before saving.") : "";
    if (invalid) { setSaveError(invalid); return; }
    mutation.mutate();
  };

  return (
    <MarketplaceShell>
      <main className="mx-auto max-w-7xl px-4 py-5 pb-28 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
        <div className="mb-5 sm:mb-7">
          <p className="text-sm font-bold uppercase tracking-wider text-brand-700">
            {t("selling.eyebrow")}
          </p>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
            {t("selling.edit.title")}
          </h1>
          <p className="mt-1 text-slate-500">{t("selling.edit.body")}</p>
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          <SellingSidebar />

          {listingQuery.isLoading ? (
            <section className="grid min-h-72 place-items-center rounded-2xl border bg-white">
              <Loader2 className="size-6 animate-spin text-brand-600" />
            </section>
          ) : listingQuery.isError || !listing ? (
            <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
              <p className="font-semibold text-rose-800">{t("common.error")}</p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => listingQuery.refetch()}
              >
                {t("common.tryAgain")}
              </Button>
            </section>
          ) : (
            <section className="min-w-0 rounded-2xl border bg-white p-5 shadow-sm sm:p-4">
              <div className="mb-5 space-y-2">
                <h2 className="text-sm font-bold">{locale === "pt-BR" ? "Categoria" : "Category"}</h2>
                <CategoryPicker categories={categoriesQuery.data ?? []} title={form.title} selectedId={activeCategoryId} selectedLabel={categoryQuery.data ? categoryName(categoryQuery.data.id, categoryQuery.data.name) : undefined} categoryName={categoryName} onSelect={(id) => {
                  if (id === activeCategoryId) return;
                  setSelectedCategoryId(id);
                  setCategoryConfirmed(false);
                  setAttributeErrors({});
                  setAttributes(id === listing.category ? listing.attributes ?? {} : {});
                  setSaved(false);
                }} />
                {categoryChanged && <p className="text-xs leading-5 text-slate-600">{locale === "pt-BR" ? "Preencha os detalhes da nova categoria. Depois de salvar, revise suas configurações de venda online." : "Fill in the new category’s details. After saving, review your online sales settings."}</p>}
                {categoryChanged && listing.status === "published" && <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={categoryConfirmed} onChange={(event) => setCategoryConfirmed(event.target.checked)} className="mt-1" /><span>{locale === "pt-BR" ? "Estou corrigindo a categoria deste mesmo item, sem substituí-lo por outro produto." : "I’m correcting the category of this same item, without replacing it with another product."}</span></label>}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="sm:col-span-2">
                  <span className="mb-1.5 block text-sm font-bold">
                    {t("selling.edit.titleLabel")}
                  </span>
                  <Input
                    value={form.title}
                    maxLength={90}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        title: event.target.value,
                      }))
                    }
                  />
                </label>
                <label>
                  <span className="mb-1.5 block text-sm font-bold">{`${(categoryQuery.data?.pricing.label ? tr(categoryQuery.data.pricing.label) : t("selling.edit.price")).replace(/\s*\(R\$\)/gi, "")} (${market.currencySymbol})`}</span>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.price}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        price: Number(event.target.value),
                      }))
                    }
                  />
                </label>
                {categoryQuery.data?.condition.enabled && (
                  <label>
                    <span className="mb-1.5 block text-sm font-bold">
                      {t("selling.edit.condition")}
                    </span>
                    <select
                      className="h-11 w-full rounded-xl border bg-white px-3 text-sm"
                      value={form.condition}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          condition: event.target.value as ListingCondition,
                        }))
                      }
                    >
                      {categoryQuery.data.condition.options.map((condition) => (
                        <option key={condition} value={condition}>{tr(condition)}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="sm:col-span-2">
                  <span className="mb-1.5 block text-sm font-bold">
                    {t("selling.edit.description")}
                  </span>
                  <textarea
                    value={form.description}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    className="min-h-40 w-full rounded-xl border p-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  />
                </label>
                <label className="flex items-center gap-3 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={form.negotiable}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        negotiable: event.target.checked,
                      }))
                    }
                    className="size-5 accent-brand-600"
                  />
                  <span className="text-sm font-semibold">
                    {t("selling.new.priceNegotiable")}
                  </span>
                </label>
              </div>

              <div className="mt-8 border-t pt-6">
                <h2 className="text-lg font-black">
                  {t("selling.new.step.location")}
                </h2>
                <div className="mt-4">
                  <LocationFields
                    value={{
                      countryCode: listing.location.countryCode || market.code,
                      state: form.stateName,
                      stateCode: form.stateCode,
                      city: form.city,
                      district: form.district,
                      locationToken: form.locationToken,
                      latitude: form.latitude,
                      longitude: form.longitude,
                    }}
                    onChange={(location) =>
                      setForm((current) => ({
                        ...current,
                        stateName: location.state || location.stateCode,
                        stateCode: location.stateCode,
                        city: location.city,
                        district: location.district,
                        locationToken: location.locationToken,
                        latitude: location.latitude,
                        longitude: location.longitude,
                      }))
                    }
                    labels={{
                      region: t("search.region"),
                      state: t("selling.new.state"),
                      city: t("selling.edit.city"),
                      district: t("selling.edit.neighborhood"),
                    }}
                    placeholders={{
                      city: t("selling.edit.city"),
                      district: t("selling.edit.neighborhood"),
                    }}
                    countryCode={listing.location.countryCode || market.code}
                  />
                </div>
              </div>

              <div className="mt-8 border-t pt-6">
                <h2 className="text-lg font-black">
                  {t("selling.edit.vehicle")}
                </h2>
                {categoryQuery.isLoading ? (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {[1, 2, 3, 4].map((item) => (
                      <div
                        key={item}
                        className="h-16 animate-pulse rounded-xl bg-slate-100"
                      />
                    ))}
                  </div>
                ) : categoryQuery.isError || !categoryQuery.data ? (
                  <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="text-sm font-semibold text-red-800">
                      {t("selling.edit.vehicleError")}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-3"
                      onClick={() => categoryQuery.refetch()}
                    >
                      <RefreshCw className="size-4" /> {t("common.retry")}
                    </Button>
                  </div>
                ) : (
                  <>
                    <p className="mt-1 text-sm text-slate-500">
                      {tr(categoryQuery.data.description)}
                    </p>
                    <div className="mt-4">
                      <CategoryFields
                        config={categoryQuery.data}
                        values={attributes}
                        errors={attributeErrors}
                        onChange={(fieldId, value) => {
                          setAttributes((current) => ({
                            ...current,
                            [fieldId]: value,
                          }));
                          setSaved(false);
                        }}
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="mt-8 border-t pt-6">
                <h2 className="text-lg font-black">
                  {t("selling.new.step.photos")}
                </h2>
                {listing.images.length > 0 &&
                  replacementPhotos.length === 0 && (
                    <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
                      {listing.images.map((src, index) => (
                        <Image
                          key={src}
                          src={src}
                          alt={`${listing.title} ${index + 1}`}
                          width={112}
                          height={84}
                          className="h-24 w-28 shrink-0 rounded-xl border object-cover"
                        />
                      ))}
                    </div>
                  )}
                <label className="mt-4 flex min-h-24 cursor-pointer items-center justify-center gap-3 rounded-xl border-2 border-dashed p-4 text-sm font-semibold text-slate-600 hover:border-brand-400 hover:bg-brand-50/30">
                  <ImagePlus className="size-5" />
                  {replacementPhotos.length
                    ? `${replacementPhotos.length} ${t("selling.new.step.photos")}`
                    : t("selling.new.choosePhotos")}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="sr-only"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      if (files.length > maxPhotos) {
                        setReplacementPhotoError(
                          t("selling.new.photoMaximum", { count: maxPhotos }),
                        );
                        event.target.value = "";
                        return;
                      }
                      setReplacementPhotoError("");
                      setReplacementPhotos(files);
                    }}
                  />
                </label>
                {replacementPhotoError && (
                  <p className="mt-2 text-sm font-semibold text-rose-700">
                    {replacementPhotoError}
                  </p>
                )}

                <div className="mt-6 rounded-xl border p-4">
                  <p className="font-bold">{locale === "pt-BR" ? "Vídeo do anúncio (opcional)" : "Listing video (optional)"}</p>
                  <p className="text-xs text-slate-500">{locale === "pt-BR" ? "1 vídeo MP4, até 30 segundos e 50 MB." : "1 MP4 video, up to 30 seconds and 50 MB."}</p>
                  {listing.videoUrl && !removeExistingVideo && !replacementVideoPreview && (
                    <video src={listing.videoUrl} controls preload="metadata" className="mt-3 max-h-64 w-full rounded-xl bg-black" />
                  )}
                  {replacementVideoPreview && (
                    <video src={replacementVideoPreview} controls preload="metadata" className="mt-3 max-h-64 w-full rounded-xl bg-black" />
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <label className="cursor-pointer rounded-lg border px-3 py-2 text-sm font-bold">
                      {listing.videoUrl || replacementVideo ? (locale === "pt-BR" ? "Substituir vídeo" : "Replace video") : (locale === "pt-BR" ? "Adicionar vídeo" : "Add video")}
                      <input type="file" accept="video/mp4" className="hidden" onChange={(event) => {
                        const file = event.target.files?.[0];
                        const requestId = ++videoValidationId.current;
                        if (!file) return;
                        setVideoError("");
                        if (file.type !== "video/mp4" || file.size > 50 * 1024 * 1024) {
                          setVideoError(locale === "pt-BR" ? "Use um vídeo MP4 de até 50 MB." : "Use an MP4 video up to 50 MB.");
                          event.target.value = "";
                          return;
                        }
                        const url = URL.createObjectURL(file);
                        const probe = document.createElement("video");
                        probe.preload = "metadata";
                        probe.onloadedmetadata = () => {
                          if (requestId !== videoValidationId.current) {
                            URL.revokeObjectURL(url);
                            return;
                          }
                          if (!Number.isFinite(probe.duration) || probe.duration <= 0 || probe.duration > 30.25) {
                            URL.revokeObjectURL(url);
                            setVideoError(locale === "pt-BR" ? "O vídeo deve ter no máximo 30 segundos." : "The video must be 30 seconds or shorter.");
                            return;
                          }
                          if (replacementVideoPreview.startsWith("blob:")) URL.revokeObjectURL(replacementVideoPreview);
                          setReplacementVideo(file);
                          setReplacementVideoPreview(url);
                          setRemoveExistingVideo(false);
                        };
                        probe.onerror = () => {
                          URL.revokeObjectURL(url);
                          if (requestId !== videoValidationId.current) return;
                          setVideoError(locale === "pt-BR" ? "Não foi possível ler este vídeo." : "This video could not be read.");
                        };
                        probe.src = url;
                      }} />
                    </label>
                    {(listing.videoUrl || replacementVideo) && (
                      <button type="button" className="rounded-lg px-3 py-2 text-sm font-bold text-red-600" onClick={() => {
                        videoValidationId.current += 1;
                        if (replacementVideoPreview.startsWith("blob:")) URL.revokeObjectURL(replacementVideoPreview);
                        setReplacementVideo(null);
                        setReplacementVideoPreview("");
                        setRemoveExistingVideo(Boolean(listing.videoUrl));
                        setVideoError("");
                      }}>{locale === "pt-BR" ? "Remover vídeo" : "Remove video"}</button>
                    )}
                  </div>
                  {videoError && <p className="mt-2 text-sm font-semibold text-red-700">{videoError}</p>}
                </div>
              </div>

              {saved && (
                <div className="mt-5 flex items-center gap-2 text-sm font-medium text-slate-700">
                  <CheckCircle2 className="size-4" /> {t("selling.edit.saved")}
                </div>
              )}
              {saveError && <p role="alert" className="mt-5 text-sm font-semibold text-rose-700">{saveError}</p>}
              {mutation.isError && (
                <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                  {mutation.error instanceof Error
                    ? mutation.error.message
                    : t("common.error")}
                </p>
              )}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Button
                  onClick={save}
                  loading={mutation.isPending}
                  disabled={categoryQuery.isLoading || !categoryQuery.data || (categoryChanged && listing.status === "published" && !categoryConfirmed)}
                >
                  {t("selling.edit.save")}
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/selling/listings">{t("common.cancel")}</Link>
                </Button>
              </div>
            </section>
          )}
        </div>
      </main>
    </MarketplaceShell>
  );
}
