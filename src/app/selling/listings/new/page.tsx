'use client';

import Image from 'next/image';
import { DeploymentUpdate, useDeploymentUpdate } from '@/components/deployment-update';
import { readListingRecovery, removeListingRecovery, saveListingRecovery } from '@/lib/listing-draft-recovery';
import { userFacingError } from '@/lib/api-error-messages';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { useAuth } from '@/providers/auth-provider';
import { useForm, useWatch } from 'react-hook-form';
import { zod4FormResolver } from '@/lib/zod4-form-resolver';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GripVertical,
  Plus,
  ChevronDown,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { MarketplaceShell } from '@/components/layout/marketplace-shell';
import { SellingSidebar } from '@/components/selling/selling-sidebar';
import { CategoryPicker } from '@/components/selling/category-picker';
import {
  CategoryFields,
  toListingSpecifications,
  validateCategoryAttributes,
  type CategoryFieldErrors,
} from '@/components/selling/category-fields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { LocationFields } from '@/components/location/location-fields';
import { categoryService } from '@/services/category.service';
import { sellingService } from '@/services/selling.service';
import { locationService } from '@/services/location.service';
import type { ListingAttributes } from '@/types';
import { minListingPhotos, maxListingPhotos } from '@/lib/listing-media';
import { findCategoryPath } from '@/lib/category-tree';
import { useLocale } from '@/providers/locale-provider';
import { useMarket } from '@/providers/market-provider';

type Form = {
  category: string;
  title: string;
  description: string;
  price: number;
  condition: string;
  negotiable: boolean;
  state: string;
  stateName: string;
  city: string;
  district: string;
  latitude?: number;
  longitude?: number;
  locationToken?: string;
};
type PhotoPreview = {
  name: string;
  url: string;
  file: File;
  hash: string;
  perceptualHash: string;
};

type DraftMedia = {
  photos: Omit<PhotoPreview, 'url'>[];
  cover: number;
  video: File | null;
};

const MIN_PHOTO_WIDTH = 400;
const SCREENSHOT_NAME_RE =
  /(screen[\s_-]*shot|screenshot|screencap|print[\s_-]*screen|captura[\s_-]*(de[\s_-]*)?(tela|pantalla))/i;
const COMMON_SCREEN_SIZES = new Set([
  '1280x720', '1366x768', '1440x900', '1536x864', '1600x900',
  '1920x1080', '2560x1440', '3840x2160',
  '720x1280', '768x1366', '900x1440', '864x1536', '900x1600',
  '1080x1920', '1080x2340', '1080x2400', '1080x2460',
  '1170x2532', '1179x2556', '1242x2688', '1284x2778',
  '1290x2796', '1440x2960', '1440x3040', '1440x3088', '1440x3200',
]);

function bufferHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

const NIBBLE_POPCOUNT = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

function hashDistance(left: string, right: string) {
  if (left.length !== right.length) return 999;
  let distance = 0;
  for (let index = 0; index < left.length; index += 1) {
    const a = Number.parseInt(left[index], 16);
    const b = Number.parseInt(right[index], 16);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
    distance += NIBBLE_POPCOUNT[a ^ b] ?? 0;
  }
  return distance;
}

async function inspectPhoto(file: File) {
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = bufferHex(digest);

  let bitmap: ImageBitmap | undefined;
  let image: HTMLImageElement | undefined;
  let objectUrl: string | undefined;
  try {
    if (typeof createImageBitmap === 'function') {
      try { bitmap = await createImageBitmap(file); } catch { /* Browser decoder fallback. */ }
    }
    if (!bitmap) {
      objectUrl = URL.createObjectURL(file);
      image = new window.Image();
      const source = image;
      await new Promise<void>((resolve, reject) => {
        source.onload = () => resolve();
        source.onerror = () => reject(new Error('Could not decode image.'));
        source.src = objectUrl!;
      });
    }
    const width = bitmap?.width ?? image!.naturalWidth;
    const height = bitmap?.height ?? image!.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = 9;
    canvas.height = 8;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('Could not inspect this image.');
    }

    context.drawImage(bitmap ?? image!, 0, 0, 9, 8);
    const pixels = context.getImageData(0, 0, 9, 8).data;
    const bits: number[] = [];
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const leftIndex = (y * 9 + x) * 4;
        const rightIndex = (y * 9 + x + 1) * 4;
        const left =
          pixels[leftIndex] * 0.299 +
          pixels[leftIndex + 1] * 0.587 +
          pixels[leftIndex + 2] * 0.114;
        const right =
          pixels[rightIndex] * 0.299 +
          pixels[rightIndex + 1] * 0.587 +
          pixels[rightIndex + 2] * 0.114;
        bits.push(left > right ? 1 : 0);
      }
    }

    let perceptualHash = '';
    for (let index = 0; index < bits.length; index += 4) {
      const nibble =
        bits[index] * 8 +
        bits[index + 1] * 4 +
        bits[index + 2] * 2 +
        bits[index + 3];
      perceptualHash += nibble.toString(16);
    }

    return {
      hash,
      perceptualHash,
      width,
      height,
    };
  } finally {
    bitmap?.close();
    if (image) image.src = '';
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}


const defaultValues: Form = {
  category: '',
  title: '',
  description: '',
  price: 0,
  condition: 'Used',
  negotiable: false,
  state: '',
  stateName: '',
  city: '',
  district: '',
  locationToken: '',
};

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">{label}</span>
      {children}
      {error && <span className="mt-1 block text-sm text-red-600">{error}</span>}
    </label>
  );
}

export default function NewListingPage() {
  'use no memo';

  const { user } = useAuth();
  const { t, tr, locale, categoryName: localizedCategoryName } = useLocale();
  const { market, formatMoney, listingMediaPolicy } = useMarket();
  const steps = locale === 'pt-BR' ? ['Item e fotos', 'Detalhes e preço', 'Revisar'] : ['Item and photos', 'Details and price', 'Review'];
  const schema = useMemo(() => z.object({
    category: z.string().min(1, t('selling.new.validation.category')),
    title: z.string().min(8, t('selling.new.validation.title')).max(90),
    description: z.string().min(30, t('selling.new.validation.description')),
    price: z.coerce.number().min(0, t('selling.new.validation.price')),
    condition: z.string().max(32),
    negotiable: z.boolean(),
    state: z.string().min(1),
    stateName: z.string().optional(),
    city: z.string().min(1),
    district: z.string().min(2, t('selling.new.validation.district')),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    locationToken: z.string().optional(),
  }), [t]);

  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: categoryService.getCategories, staleTime: 5 * 60_000 });
  const categories = categoriesQuery.data ?? [];

  const [step, setStep] = useState(0);
  const [clearOpen, setClearOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [photos, setPhotos] = useState<PhotoPreview[]>([]);
  const [cover, setCover] = useState(0);
  const [photoError, setPhotoError] = useState('');
  const [video, setVideo] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState('');
  const [videoError, setVideoError] = useState('');
  const videoValidationId = useRef(0);
  const [done, setDone] = useState(false);
  const [attributes, setAttributes] = useState<ListingAttributes>({});
  const [attributeErrors, setAttributeErrors] = useState<CategoryFieldErrors>({});

  const form = useForm<Form>({
    resolver: zod4FormResolver<Form>(schema),
    defaultValues,
  });

  const draftUserId = user?.id;
  const draftKey = `marketlift-listing-draft:v1:${draftUserId}:${market.code}`;
  const draftLoaded = useRef(false);
  const draftSubmitted = useRef(false);
  const recoveryReload = useRef(false);
  const restoredRecoveryKey = useRef<string | undefined>(undefined);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [mediaChecks, setMediaChecks] = useState(0);
  const mediaBusy = useRef(false);
  const submissionBusy = useRef(false);
  const updateAvailable = useDeploymentUpdate(Boolean(user));
  const [draftNotice, setDraftNotice] = useState('');
  const [draftReady, setDraftReady] = useState(false);
  useEffect(() => {
    if (!draftUserId || draftLoaded.current) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const raw = sessionStorage.getItem(draftKey);
        if (raw) {
          const draft = JSON.parse(raw);
          if (draft.version === 1 && Date.now() - draft.savedAt < 7 * 86400000 && draft.values && typeof draft.values === 'object') {
            const recoveryKey = typeof draft.recoveryKey === 'string' && draft.recoveryKey.startsWith(`${draftKey}:`)
              ? draft.recoveryKey
              : undefined;
            const media = recoveryKey
              ? await readListingRecovery<DraftMedia>(recoveryKey).catch(() => undefined)
              : undefined;
            if (cancelled) return;
            restoredRecoveryKey.current = recoveryKey;
            if (media) {
              setPhotos(media.photos.map(photo => ({ ...photo, url: URL.createObjectURL(photo.file) })));
              setCover(Number.isInteger(draft.cover) ? draft.cover : media.cover);
              setVideo(media.video);
              if (media.video) setVideoPreview(URL.createObjectURL(media.video));
            }
            // The seller must reconfirm the location to get a fresh token.
            form.reset({ ...defaultValues, ...draft.values, locationToken: '' });
            setAttributes(draft.attributes || {});
            setDraftNotice(media
              ? (locale === 'pt-BR' ? 'Rascunho e mídia restaurados. Confirme a localização novamente.' : 'Draft and media restored. Confirm the location again.')
              : locale === 'pt-BR' ? 'Rascunho restaurado. Confira os dados, selecione as fotos e confirme a localização novamente.' : 'Draft restored. Review the details, select photos and confirm the location again.');
          }
        }
      } catch { /* Malformed or unavailable storage does not prevent posting. */ }
      draftLoaded.current = true;
      setDraftReady(true);
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [draftKey, form, locale, draftUserId]);
  const saveDraft = useCallback((recoveryKey = restoredRecoveryKey.current) => {
    sessionStorage.setItem(draftKey, JSON.stringify({
      version: 1, savedAt: Date.now(),
      values: { ...form.getValues(), locationToken: '' }, attributes, recoveryKey, cover,
    }));
  }, [draftKey, form, attributes, cover]);
  const values = useWatch({ control: form.control });
  useEffect(() => {
    if (!draftUserId || !draftReady || done || updating) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      let key: string | undefined;
      try {
        if (draftSubmitted.current || recoveryReload.current) return;
        if (!photos.length && !video) {
          const previous = restoredRecoveryKey.current;
          if (previous) {
            restoredRecoveryKey.current = undefined;
            saveDraft();
            void removeListingRecovery(previous).catch(() => undefined);
          }
          return;
        }
        key = await saveListingRecovery<DraftMedia>(draftKey, {
          photos: photos.map(({ file, name, hash, perceptualHash }) => ({ file, name, hash, perceptualHash })),
          cover,
          video,
        });
        if (cancelled || draftSubmitted.current || recoveryReload.current) {
          await removeListingRecovery(key);
          return;
        }
        const previous = restoredRecoveryKey.current;
        saveDraft(key);
        restoredRecoveryKey.current = key;
        if (previous && previous !== key) void removeListingRecovery(previous).catch(() => undefined);
      } catch {
        if (key && key !== restoredRecoveryKey.current) void removeListingRecovery(key).catch(() => undefined);
      }
    }, 500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [draftUserId, draftReady, done, updating, photos, video, cover, draftKey, saveDraft]);
  useEffect(() => {
    if (!draftReady || done) return;
    const save = () => {
      if (draftSubmitted.current || recoveryReload.current) return;
      try {
        const current = form.getValues();
        if (current.category || current.title || current.description) {
          saveDraft();
        }
      } catch { /* The unload prompt still protects unsaved input. */ }
    };
    const timer = window.setTimeout(save, 400);
    const warn = (event: BeforeUnloadEvent) => {
      if (recoveryReload.current) return;
      save();
      if (form.getValues('title') || photos.length) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => { window.clearTimeout(timer); save(); window.removeEventListener('beforeunload', warn); };
  }, [draftReady, values, done, form, photos.length, video, saveDraft]);
  const selectedCategory = findCategoryPath(categories, values.category || '')?.at(-1);
  const categoryName = selectedCategory ? localizedCategoryName(selectedCategory.id, selectedCategory.name) : t('selling.new.step.details');
  const maxPhotos = maxListingPhotos(categories, values.category || '', listingMediaPolicy);
  const minPhotos = minListingPhotos(categories, values.category || '', listingMediaPolicy);
  const locationLabel = values.city && values.state ? [values.district, values.city, values.stateName || values.state].filter(Boolean).join(', ') : locale === 'pt-BR' ? 'Selecionar localização *' : 'Select location *';
  const canContinue = Boolean((values.title?.trim().length ?? 0) >= 8 && values.category && values.state && values.city && (values.district?.trim().length ?? 0) >= 2 && photos.length >= minPhotos);

  const categoryQuery = useQuery({
    queryKey: ['category-configuration', values.category],
    queryFn: () => categoryService.getConfiguration(values.category ?? ''),
    enabled: Boolean(values.category),
    staleTime: 5 * 60_000,
  });

  const categoryConfig = categoryQuery.data ?? null;

  const discardRecovery = () => {
    if (restoredRecoveryKey.current) {
      void removeListingRecovery(restoredRecoveryKey.current).catch(() => undefined);
      restoredRecoveryKey.current = undefined;
    }
  };

  const clearDraft = () => {
    try { sessionStorage.removeItem(draftKey); } catch { /* Storage may be disabled. */ }
    discardRecovery();
  };

  const mutation = useMutation({
    mutationFn: sellingService.createListing,
    onSuccess: () => { draftSubmitted.current = true; setDone(true); clearDraft(); },
    onSettled: () => { submissionBusy.current = false; },
  });

  const updateWithDraft = async () => {
    setUpdating(true);
    setUpdateError('');
    let recoveryKey: string | undefined;
    try {
      if (!done) {
        if (photos.length || video) {
          recoveryKey = await saveListingRecovery<DraftMedia>(draftKey, {
            photos: photos.map(({ file, name, hash, perceptualHash }) => ({ file, name, hash, perceptualHash })),
            cover,
            video,
          });
        }
        saveDraft(recoveryKey);
      }
      if (recoveryKey) discardRecovery();
      recoveryReload.current = true;
      window.location.reload();
    } catch {
      recoveryReload.current = false;
      if (recoveryKey) void removeListingRecovery(recoveryKey).catch(() => undefined);
      setUpdating(false);
      setUpdateError(locale === 'pt-BR'
        ? 'Não foi possível salvar o rascunho neste navegador. Termine o anúncio antes de atualizar.'
        : 'This browser could not save the draft. Finish the listing before updating.');
    }
  };

  const chooseCategory = (categoryId: string) => {
    form.setValue('category', categoryId, { shouldValidate: true });
    setAttributes({});
    setAttributeErrors({});
    const nextMaxPhotos = maxListingPhotos(categories, categoryId, listingMediaPolicy);
    if (photos.length > nextMaxPhotos) {
      setPhotoError(t('selling.new.photoMaximum', { count: nextMaxPhotos }));
    }
  };

  const updateAttribute = (fieldId: string, value: ListingAttributes[string]) => {
    setAttributes((current) => ({ ...current, [fieldId]: value }));
    setAttributeErrors((current) => {
      if (!current[fieldId]) return current;
      const nextErrors = { ...current };
      delete nextErrors[fieldId];
      return nextErrors;
    });
  };

  const next = async () => {
    if (mediaBusy.current) return;
    if (step === 1) {
      const valid = await form.trigger(['description', 'price', 'condition']);
      if (!valid || !categoryConfig) return;
      if (categoryConfig.pricing.mode === 'required' && Number(form.getValues('price')) <= 0) {
        form.setError('price', { type: 'manual', message: t('selling.new.validation.pricePositive') });
        return;
      }
      const errors = validateCategoryAttributes(categoryConfig, attributes, t, tr);
      setAttributeErrors(errors);
      if (Object.keys(errors).length) {
        document.getElementById(`category-field-${Object.keys(errors)[0]}`)?.focus();
        return;
      }
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const valid = await form.trigger(['title', 'category', 'state', 'city', 'district']);
    if (!valid) return;
    if (photos.length < minPhotos) {
      setPhotoError(t('selling.new.validation.minimumPhotos', { count: minPhotos, current: photos.length }));
      return;
    }
    if (!form.getValues('locationToken')) {
      try {
        const resolved = await locationService.resolveSelection({
          countryCode: market.code,
          state: form.getValues('stateName') || form.getValues('state'),
          stateCode: form.getValues('state'),
          city: form.getValues('city'),
          district: form.getValues('district'),
        });
        if (!resolved?.locationToken) throw new Error('Location not resolved.');
        form.setValue('state', resolved.stateCode || form.getValues('state'), { shouldDirty: true, shouldValidate: true });
        form.setValue('stateName', resolved.state || form.getValues('stateName'), { shouldDirty: true });
        form.setValue('city', resolved.city || form.getValues('city'), { shouldDirty: true, shouldValidate: true });
        form.setValue('district', resolved.district || form.getValues('district'), { shouldDirty: true, shouldValidate: true });
        form.setValue('latitude', resolved.latitude, { shouldDirty: true });
        form.setValue('longitude', resolved.longitude, { shouldDirty: true });
        form.setValue('locationToken', resolved.locationToken, { shouldDirty: true });
      } catch {
        setLocationOpen(true);
        form.setError('district', { type: 'manual', message: t('selling.new.validation.locationSuggestion') });
        return;
      }
    }
    setStep(1);
  };

  const addPhotos = async (files: File[]) => {
    if (!files) return;

    setPhotoError('');
    const accepted = [...photos];
    const messages: string[] = [];
    const existingHashes = new Set(accepted.map((photo) => photo.hash));
    const existingPerceptual = accepted.map((photo) => photo.perceptualHash);

    for (const file of Array.from(files)) {
      if (accepted.length >= maxPhotos) {
        messages.push(t('selling.new.photoMaximum', { count: maxPhotos }));
        break;
      }

      if (SCREENSHOT_NAME_RE.test(file.name)) {
        messages.push(t('selling.new.photoScreenshot', { name: file.name }));
        continue;
      }

      try {
        const inspected = await inspectPhoto(file);

        if (inspected.width < MIN_PHOTO_WIDTH) {
          messages.push(
            t('selling.new.photoMinimumWidth', {
              name: file.name,
              width: MIN_PHOTO_WIDTH,
            }),
          );
          continue;
        }

        if (
          file.type === 'image/png' &&
          COMMON_SCREEN_SIZES.has(`${inspected.width}x${inspected.height}`)
        ) {
          messages.push(t('selling.new.photoScreenshot', { name: file.name }));
          continue;
        }

        const duplicate =
          existingHashes.has(inspected.hash) ||
          existingPerceptual.some(
            (previous) =>
              hashDistance(inspected.perceptualHash, previous) <= 3,
          );

        if (duplicate) {
          messages.push(t('selling.new.photoDuplicate', { name: file.name }));
          continue;
        }

        const preview = URL.createObjectURL(file);
        accepted.push({
          name: file.name,
          url: preview,
          file,
          hash: inspected.hash,
          perceptualHash: inspected.perceptualHash,
        });
        existingHashes.add(inspected.hash);
        existingPerceptual.push(inspected.perceptualHash);
      } catch {
        messages.push(t('selling.new.photoUnreadable', { name: file.name }));
      }
    }

    if (accepted.length !== photos.length) discardRecovery();
    setPhotos(accepted);
    if (messages.length) setPhotoError(messages[0]);
  };

  const selectVideo = async (file?: File) => {
    const requestId = ++videoValidationId.current;
    setVideoError('');
    if (!file) return;
    if (file.type !== 'video/mp4') {
      setVideoError(locale === 'pt-BR' ? 'Envie um vídeo MP4.' : 'Upload an MP4 video.');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setVideoError(locale === 'pt-BR' ? 'O vídeo deve ter no máximo 50 MB.' : 'The video must be 50 MB or smaller.');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const duration = await new Promise<number>((resolve, reject) => {
        const element = document.createElement('video');
        element.preload = 'metadata';
        const cleanup = () => {
          window.clearTimeout(timeout);
          element.onloadedmetadata = null;
          element.onerror = null;
          element.removeAttribute('src');
          element.load();
        };
        const timeout = window.setTimeout(() => {
          cleanup();
          reject(new Error('video metadata timeout'));
        }, 15000);
        element.onloadedmetadata = () => {
          const duration = element.duration;
          cleanup();
          resolve(duration);
        };
        element.onerror = () => {
          cleanup();
          reject(new Error('invalid video'));
        };
        element.src = url;
      });
      if (requestId !== videoValidationId.current) {
        URL.revokeObjectURL(url);
        return;
      }
      if (!Number.isFinite(duration) || duration <= 0 || duration > 30.25) {
        URL.revokeObjectURL(url);
        setVideoError(locale === 'pt-BR' ? 'O vídeo deve ter no máximo 30 segundos.' : 'The video must be 30 seconds or shorter.');
        return;
      }
      if (videoPreview.startsWith('blob:')) URL.revokeObjectURL(videoPreview);
      discardRecovery();
      setVideo(file);
      setVideoPreview(url);
    } catch {
      URL.revokeObjectURL(url);
      if (requestId !== videoValidationId.current) return;
      setVideoError(locale === 'pt-BR' ? 'Não foi possível ler este vídeo.' : 'This video could not be read.');
    }
  };

  const removeVideo = () => {
    discardRecovery();
    videoValidationId.current += 1;
    if (videoPreview.startsWith('blob:')) URL.revokeObjectURL(videoPreview);
    setVideo(null);
    setVideoPreview('');
    setVideoError('');
  };

  const checkMedia = async (inspect: () => Promise<void>) => {
    if (mediaBusy.current) return;
    mediaBusy.current = true;
    setMediaChecks(count => count + 1);
    try {
      await inspect();
    } catch {
      setPhotoError(locale === 'pt-BR' ? 'Não foi possível processar a mídia. Tente novamente.' : 'Could not process the media. Please try again.');
    } finally {
      mediaBusy.current = false;
      setMediaChecks(count => count - 1);
    }
  };

  const removePhoto = (index: number) => {
    if (mediaBusy.current || submissionBusy.current) return;
    discardRecovery();
    setPhotos((current) => {
      const target = current[index];
      if (target?.url.startsWith('blob:')) URL.revokeObjectURL(target.url);
      return current.filter((_, photoIndex) => photoIndex !== index);
    });
    setCover((current) => {
      if (index < current) return current - 1;
      if (index === current) return 0;
      return current;
    });
  };

  const resetWizard = () => {
    if (mediaBusy.current || submissionBusy.current) return;
    draftSubmitted.current = false;
    setDraftNotice('');
    photos.forEach((photo) => {
      if (photo.url.startsWith('blob:')) URL.revokeObjectURL(photo.url);
    });
    setPhotos([]);
    setCover(0);
    setPhotoError('');
    removeVideo();
    setStep(0);
    setDone(false);
    setAttributes({});
    setAttributeErrors({});
    form.reset(defaultValues);
    setLocationOpen(false);
    setClearOpen(false);
    clearDraft();
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => form.handleSubmit((data) => {
    if (step !== 2 || mediaBusy.current || submissionBusy.current || mutation.isPending) return;
    if (photos.length < minPhotos) {
      setPhotoError(t('selling.new.validation.minimumPhotosPublish', { count: minPhotos }));
      setStep(0);
      return;
    }

    if (photos.length > maxPhotos) {
      setPhotoError(t('selling.new.photoMaximum', { count: maxPhotos }));
      setStep(0);
      return;
    }

    if (!categoryConfig) {
      setStep(1);
      return;
    }

    if (categoryConfig.pricing.mode === 'required' && Number(data.price) <= 0) {
      form.setError('price', { type: 'manual', message: t('selling.new.validation.pricePositive') });
      setStep(1);
      return;
    }

    const condition = categoryConfig.condition.enabled
      ? categoryConfig.condition.options.includes(data.condition)
        ? data.condition
        : categoryConfig.condition.options[0] ?? ''
      : undefined;

    const errors = validateCategoryAttributes(categoryConfig, attributes, t, tr);
    if (Object.keys(errors).length) {
      setAttributeErrors(errors);
      setStep(1);
      return;
    }

    submissionBusy.current = true;
    mutation.mutate({
      title: data.title,
      description: data.description,
      price: data.price,
      category: data.category,
      condition,
      negotiable: data.negotiable,
      images: photos.map((photo) => photo.file),
      video: video ?? undefined,
      location: {
        countryCode: market.code,
        state: data.stateName || data.state,
        stateCode: data.state,
        city: data.city,
        district: data.district,
        latitude: data.latitude,
        longitude: data.longitude,
        locationToken: data.locationToken,
      },
      attributes,
      categorySchemaVersion: categoryConfig.schemaVersion,
      specifications: toListingSpecifications(categoryConfig, attributes),
    });
  })(event);

  if (done) {
    return (
      <MarketplaceShell>
        {updateAvailable && <DeploymentUpdate onUpdate={() => window.location.reload()} />}
        <main translate="no" className="notranslate mx-auto max-w-2xl px-4 py-16 text-center">


          <div className="rounded-2xl border bg-white p-5 shadow-sm sm:p-10">
            <div className="mx-auto grid size-14 place-items-center rounded-full bg-brand-50 text-brand-700">
              <Check className="size-7" />
            </div>
            <h1 className="mt-5 text-3xl font-black">{t('selling.new.published')}</h1>
            <p className="mt-2 text-slate-500">
              {t('selling.new.publishedBody')}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild><Link href="/selling/listings" onClick={resetWizard}>{t('selling.new.myListings')}</Link></Button>
              <Button variant="outline" onClick={resetWizard}>{t('selling.new.postAnother')}</Button>
            </div>
          </div>
        </main>
      </MarketplaceShell>
    );
  }

  return (
    <MarketplaceShell>
      {updateAvailable && <DeploymentUpdate onUpdate={updateWithDraft} error={updateError}
        disabled={!draftReady || updating || mediaChecks > 0 || mutation.isPending} />}
      <main inert={updating || (Boolean(user) && !draftReady)} className="mx-auto max-w-7xl px-4 py-5 pb-28 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
        {draftNotice && <div role="status" className="mb-5 text-sm text-slate-600">{draftNotice}</div>}
        {draftReady && <p className="mb-4 text-xs text-slate-600">{locale === 'pt-BR' ? 'O rascunho é salvo nesta aba por até 7 dias, incluindo a mídia quando o navegador permite.' : 'Drafts are saved in this tab for up to 7 days, including media when browser storage permits.'}</p>}
        <div className="mb-5 sm:mb-7">
          <p className="text-sm font-bold uppercase tracking-wider text-brand-700">{t('selling.new.title')}</p>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{t('selling.new.heading')}</h1>
          <p className="mt-1 text-slate-500">{t('selling.new.body')}</p>
        </div>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 sm:gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          <SellingSidebar />
          <div className="min-w-0 max-w-xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-900">{locale === 'pt-BR' ? 'Publicar anúncio' : 'Post an ad'}</span>
              <button type="button" onClick={() => setClearOpen(true)} disabled={mutation.isPending || mediaChecks > 0} className="rounded-md px-2 py-1 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40">{locale === 'pt-BR' ? 'Limpar' : 'Clear'}</button>
            </div>
            {/* Browser translators can replace bare text nodes with font wrappers.
                Keep both the progress icon and its localized label in stable
                containers, so React never inserts a sibling at a detached node. */}
            <div translate="no" className="notranslate mb-5 flex gap-2 overflow-x-auto pb-2" aria-label={t('selling.new.progress')}>
              {steps.map((label, index) => (
                <div
                  key={label}
                  aria-current={index === step ? 'step' : undefined}
                  className={`flex min-w-fit items-center gap-2 rounded-full px-3 py-2 text-xs font-bold ${
                    index === step
                      ? 'bg-brand-600 text-white'
                      : index < step
                        ? 'bg-brand-50 text-brand-700'
                        : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  <span className="inline-flex shrink-0 items-center">
                    {index < step ? <Check className="size-3.5" aria-hidden="true" /> : <span>{index + 1}</span>}
                  </span>
                  <span>{label}</span>
                </div>
              ))}
            </div>

            <form translate="no" onSubmit={submit} className="notranslate rounded-2xl border bg-white p-5 shadow-sm sm:p-5">
              {step === 0 && (
                <section>
                  <Field label={`${t('selling.new.titleLabel')} *`} error={form.formState.errors.title?.message}>
                    <Input {...form.register('title')} placeholder={t('selling.new.titlePlaceholder')} />
                  </Field>
                  <h2 className="mt-5 text-sm font-bold">{t('selling.new.chooseCategory')} <span aria-hidden="true" className="text-red-600">*</span></h2>
                  <CategoryPicker
                    categories={categories}
                    title={values.title}
                    selectedId={values.category}
                    onSelect={chooseCategory}
                    categoryName={localizedCategoryName}
                  />
                  {form.formState.errors.category && (
                    <p className="mt-3 text-sm text-red-600">{form.formState.errors.category.message}</p>
                  )}
                </section>
              )}

              {step === 1 && (
                <section>
                  <h2 className="text-xl font-black">{t('selling.new.basic')}</h2>
                  <div className="mt-5 space-y-4">
                    <Field label={t('selling.new.descriptionLabel')} error={form.formState.errors.description?.message}>
                      <textarea
                        {...form.register('description')}
                        className="min-h-40 w-full rounded-xl border bg-white p-3 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder={t('selling.new.descriptionPlaceholder')}
                      />
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={`${(categoryConfig ? tr(categoryConfig.pricing.label) : t('selling.new.priceLabel')).replace(/\s*\(R\$\)/gi, '')} (${market.currencySymbol})`} error={form.formState.errors.price?.message}>
                        <Input
                          type="number"
                          min="0"
                          {...form.register('price')}
                          placeholder={categoryConfig?.pricing.placeholder ? tr(categoryConfig.pricing.placeholder) : undefined}
                        />
                        {categoryConfig?.pricing.mode === 'optional' && (
                          <span className="mt-1 block text-xs text-slate-500">{t('selling.new.optional')}</span>
                        )}
                      </Field>
                      {categoryConfig?.condition.enabled && (
                        <Field
                          label={t('selling.new.condition')}
                          error={form.formState.errors.condition?.message}
                        >
                          <select
                            value={
                              categoryConfig.condition.options.includes(
                                values.condition ?? '',
                              )
                                ? values.condition
                                : categoryConfig.condition.options[0] ?? ''
                            }
                            onChange={(event) =>
                              form.setValue('condition', event.target.value, {
                                shouldDirty: true,
                                shouldValidate: true,
                              })
                            }
                            className="h-11 w-full rounded-xl border bg-white px-3 text-sm"
                          >
                            {categoryConfig.condition.options.map((option) => (
                              <option key={option} value={option}>
                                {tr(option)}
                              </option>
                            ))}
                          </select>
                        </Field>
                      )}
                    </div>
                    <label className="flex items-center gap-3 rounded-xl border p-4">
                      <input type="checkbox" {...form.register('negotiable')} className="size-5 accent-brand-600" />
                      <span>
                        <b className="block text-sm">{t('selling.new.priceNegotiable')}</b>
                        <span className="text-xs text-slate-500">{t('selling.new.priceNegotiableBody')}</span>
                      </span>
                    </label>
                  </div>
                </section>
              )}

              {step === 0 && (
                <section className="mt-8 border-t pt-8">
                  <h2 className="text-base font-bold">{t('selling.new.step.location')} <span aria-hidden="true" className="text-red-600">*</span></h2>
                  <button
                    type="button"
                    aria-expanded={locationOpen}
                    aria-controls="marketlift-post-location-fields"
                    onClick={() => setLocationOpen((open) => !open)}
                    className="mt-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-left text-sm hover:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                  >
                    <span className={values.city && values.state ? 'truncate font-semibold text-slate-900' : 'text-slate-500'}>{locationLabel}</span>
                    <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition ${locationOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {(form.formState.errors.state || form.formState.errors.city || form.formState.errors.district) && (
                    <p role="alert" className="mt-2 text-sm text-red-600">{form.formState.errors.district?.message || form.formState.errors.city?.message || form.formState.errors.state?.message}</p>
                  )}
                  {locationOpen && <div id="marketlift-post-location-fields" className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                    <LocationFields
                      value={{
                        countryCode: market.code,
                        state: values.stateName ?? '',
                        stateCode: values.state ?? '',
                        city: values.city ?? '',
                        district: values.district ?? '',
                        latitude: values.latitude,
                        longitude: values.longitude,
                        locationToken: values.locationToken,
                      }}
                      onChange={(location) => {
                        form.setValue('state', location.stateCode, { shouldDirty: true, shouldValidate: true });
                        form.setValue('stateName', location.state || location.stateCode, { shouldDirty: true });
                        form.setValue('city', location.city, { shouldDirty: true, shouldValidate: true });
                        form.setValue('district', location.district, { shouldDirty: true, shouldValidate: true });
                        form.setValue('latitude', location.latitude, { shouldDirty: true });
                        form.setValue('longitude', location.longitude, { shouldDirty: true });
                        form.setValue('locationToken', location.locationToken || '', { shouldDirty: true });
                        if (location.locationToken && location.stateCode && location.city && location.district) setLocationOpen(false);
                      }}
                      labels={{
                        region: t('search.region'),
                        state: t('selling.new.state'),
                        city: t('selling.new.city'),
                        district: t('selling.new.district'),
                      }}
                      placeholders={{
                        city: t('selling.new.city'),
                        district: t('selling.new.districtPlaceholder'),
                      }}
                      errors={{
                        stateCode: form.formState.errors.state?.message,
                        city: form.formState.errors.city?.message,
                        district: form.formState.errors.district?.message,
                      }}
                      countryCode={market.code}
                      className="grid gap-3 sm:grid-cols-2"
                    />
                  </div>}
                </section>
              )}

              {step === 0 && (
                <section className="mt-8 border-t pt-8">
                  <h2 className="text-base font-bold">{t('selling.new.step.photos')}</h2>
                  <p className="mt-1 text-sm text-slate-500">{t('selling.new.photosBody')}</p>
                  <p className="mt-2 text-xs font-semibold text-slate-500">
                    {minPhotos > 0
                      ? (locale === 'pt-BR' ? `Este item precisa de pelo menos ${minPhotos} foto${minPhotos === 1 ? '' : 's'} nítida${minPhotos === 1 ? '' : 's'} (mínimo ${MIN_PHOTO_WIDTH}px). Mostre ângulos diferentes e eventuais defeitos.` : `This item needs at least ${minPhotos} clear photo${minPhotos === 1 ? '' : 's'} (minimum ${MIN_PHOTO_WIDTH}px). Show different views and any defects.`)
                      : locale === 'pt-BR' ? 'Fotos opcionais nesta categoria.' : 'Photos are optional for this category.'}
                  </p>
                  {photoError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700"
                    >
                      {photoError}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <label className="flex size-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/50 text-center text-brand-700 transition hover:border-brand-500 hover:bg-brand-50 focus-within:ring-2 focus-within:ring-brand-500">
                      <input
                        type="file"
                        disabled={mediaChecks > 0 || mutation.isPending}
                        aria-label={t('selling.new.choosePhotos')}
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        className="sr-only"
                        onChange={(event) => { void checkMedia(() => addPhotos(Array.from(event.target.files ?? []))); event.target.value = ''; }}
                      />
                      <Plus className="size-6" aria-hidden="true" />
                      <span className="text-xs font-semibold">{t('selling.new.choosePhotos')}</span>
                    </label>
                    <div className="max-w-xs text-xs leading-5 text-slate-500">
                      <p>{t('selling.new.photoTypes')}</p>
                      <p>{locale === 'pt-BR' ? 'A primeira foto será a capa. Você pode escolher outra abaixo.' : 'The first photo is the cover. You can choose another below.'}</p>
                    </div>
                  </div>
                  {photos.length > 0 && (
                    <>
                      <p className="mt-4 text-sm font-semibold text-slate-600">
                        {t('selling.new.photoCount', {
                          current: photos.length,
                          maximum: maxPhotos,
                        })}
                        {photos.length < minPhotos
                          ? ` · ${t('selling.new.photosMoreRequired', { count: minPhotos - photos.length })}`
                          : ` · ${t('selling.new.photosMinimumReached')}`}
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {photos.map((photo, index) => (
                        <div key={photo.url} className={`relative aspect-square overflow-hidden rounded-xl border ${cover === index ? 'ring-2 ring-brand-500' : ''}`}>
                          <Image src={photo.url} alt={t('selling.new.photoPreview', { name: photo.name })} fill unoptimized className="object-cover" />
                          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 p-2 text-white">
                            <button type="button" className="min-h-11 px-2 text-xs font-bold" onClick={() => setCover(index)}>{cover === index ? t('selling.new.cover') : t('selling.new.setCover')}</button>
                            <button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-white/15" onClick={() => removePhoto(index)} aria-label={t('selling.new.removePhoto', { name: photo.name })}><Trash2 className="size-4" /></button>
                          </div>
                          <GripVertical className="absolute left-2 top-2 size-4 text-white drop-shadow" />
                        </div>
                      ))}
                      </div>
                    </>
                  )}

                  <details className="mt-5 rounded-xl border border-slate-200 bg-white p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-slate-600">{locale === 'pt-BR' ? 'Adicionar vídeo (opcional)' : 'Add a video (optional)'}</summary>
                    <div className="mt-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-bold">{locale === 'pt-BR' ? 'Vídeo do anúncio (opcional)' : 'Listing video (optional)'}</p>
                        <p className="text-xs text-slate-500">{locale === 'pt-BR' ? '1 vídeo MP4, até 30 segundos e 50 MB.' : '1 MP4 video, up to 30 seconds and 50 MB.'}</p>
                      </div>
                      {video && <button type="button" onClick={removeVideo} className="text-sm font-bold text-red-600">{locale === 'pt-BR' ? 'Remover' : 'Remove'}</button>}
                    </div>
                    {!video && (
                      <label className="mt-3 flex min-h-24 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed p-4 text-sm font-semibold text-slate-600 hover:border-brand-400">
                        {locale === 'pt-BR' ? 'Adicionar vídeo' : 'Add video'}
                        <input type="file" disabled={mediaChecks > 0 || mutation.isPending} accept="video/mp4" className="hidden" onChange={(event) => void checkMedia(() => selectVideo(event.target.files?.[0]))} />
                      </label>
                    )}
                    {videoPreview && <video src={videoPreview} controls preload="metadata" className="mt-3 max-h-72 w-full rounded-xl bg-black" />}
                    {videoError && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{videoError}</p>}
                    </div>
                  </details>
                </section>
              )}

              {step === 1 && (
                <section className="mt-8 border-t pt-8">
                  <h2 className="text-xl font-black">{t('selling.new.detailsTitle', { category: categoryName })}</h2>
                  {categoryQuery.isLoading ? (
                    <div className="mt-5 grid gap-4 sm:grid-cols-2" aria-label={t('selling.new.loadingFields')}>
                      {[1, 2, 3, 4, 5, 6].map((item) => <div key={item} className="h-16 animate-pulse rounded-xl bg-slate-100" />)}
                    </div>
                  ) : categoryQuery.isError || !categoryConfig ? (
                    <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-5">
                      <p className="font-bold text-red-900">{t('selling.new.categoryError')}</p>
                      <p className="mt-1 text-sm text-red-700">{t('selling.new.categoryErrorBody')}</p>
                      <Button type="button" variant="outline" className="mt-4" onClick={() => categoryQuery.refetch()}>
                        <RefreshCw className="size-4" /> {t('common.retry')}
                      </Button>
                    </div>
                  ) : (
                    <>
                      <p className="mt-1 text-sm text-slate-500">{tr(categoryConfig.description)}</p>
                      <p className="mt-3 text-xs font-semibold text-slate-400">{t('selling.new.required')}</p>
                      <div className="mt-5">
                        <CategoryFields config={categoryConfig} values={attributes} errors={attributeErrors} onChange={updateAttribute} />
                      </div>
                    </>
                  )}
                </section>
              )}

              {step === 2 && (
                <section>
                  <h2 className="text-xl font-black">{t('selling.new.reviewTitle')}</h2>
                  <div className="mt-5 overflow-hidden rounded-2xl border">
                    <div className="grid md:grid-cols-[280px_1fr]">
                      <div className="relative min-h-60 bg-slate-100">
                        {photos[cover] ? (
                          <Image src={photos[cover].url} alt={t('selling.new.coverPreview')} fill unoptimized className="object-cover" />
                        ) : (
                          <div className="grid min-h-60 place-items-center text-sm text-slate-400">{t('selling.new.noPhoto')}</div>
                        )}
                      </div>
                      <div className="p-6">
                        <div className="flex items-start justify-between gap-3 text-sm">
                          <p className="font-semibold text-brand-700">{locale === 'pt-BR' ? 'Categoria' : 'Category'}: {(findCategoryPath(categories, values.category || '') ?? []).map((item) => localizedCategoryName(item.id, item.name)).join(' / ') || categoryName}</p>
                          <button type="button" className="shrink-0 font-semibold text-brand-700 underline" onClick={() => setStep(0)}>{locale === 'pt-BR' ? 'Alterar' : 'Change'}</button>
                        </div>
                        <h3 className="mt-2 text-2xl font-black">{values.title || t('selling.new.untitled')}</h3>
                        <p className="mt-2 text-2xl font-black text-brand-700">{formatMoney(Number(values.price || 0))}</p>
                        <p className="mt-3 text-sm text-slate-500">
                          {values.city}, {values.state}
                          {categoryConfig?.condition.enabled ? ` · ${tr(String(values.condition))}` : ''}
                          {values.negotiable ? ` · ${t('listing.negotiable')}` : ''}
                        </p>
                        <p className="mt-5 line-clamp-4 text-sm leading-6 text-slate-600">{values.description || t('selling.new.noDescription')}</p>
                      </div>
                    </div>
                  </div>

                  {categoryConfig && Object.keys(attributes).length > 0 && (
                    <div className="mt-5 rounded-2xl border p-5">
                      <h3 className="font-black">{t('selling.new.detailsTitle', { category: categoryName })}</h3>
                      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                        {Object.entries(toListingSpecifications(categoryConfig, attributes)).map(([label, value]) => (
                          <div key={label} className="rounded-xl bg-slate-50 p-3">
                            <dt className="text-xs font-bold uppercase tracking-wide text-slate-400">{tr(label)}</dt>
                            <dd className="mt-1 text-sm font-semibold">{tr(String(value))}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  <div className="mt-4 text-sm text-slate-600">
                    {t('selling.new.notice')}
                  </div>

                  {mutation.isError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                    >
                      <p className="font-bold">{t('selling.new.publishFailureTitle')}</p>
                      <p className="mt-1 font-medium">
                        {userFacingError(mutation.error, locale, t('selling.new.publishError'))}
                      </p>
                    </div>
                  )}

                  <Button type="submit" className="mt-5 w-full" size="lg" disabled={mediaChecks > 0} loading={mutation.isPending} loadingText={t('selling.new.publishing')}>{t('selling.new.publish')}</Button>
                </section>
              )}

              <div className="mt-8 flex items-center justify-between gap-3 border-t pt-5">
                <Button type="button" variant="outline" disabled={step === 0 || mutation.isPending} onClick={() => setStep((current) => Math.max(0, current - 1))}>
                  <ArrowLeft className="size-4" /> {t('common.back')}
                </Button>
                {step < 2 && (
                  <Button type="button" disabled={mediaChecks > 0 || mutation.isPending || categoryQuery.isLoading || (step === 0 && !canContinue)} onClick={next}>
                    {t('common.continue')} <ArrowRight className="size-4" />
                  </Button>
                )}
              </div>
              {step === 0 && !canContinue && (
                <p className="mt-2 text-right text-xs text-slate-500">
                  {locale === 'pt-BR'
                    ? 'Preencha o título, a categoria, a localização e as fotos exigidas para continuar.'
                    : 'Complete the title, category, location, and required photos to continue.'}
                </p>
              )}
            </form>
          </div>
        </div>
        <Dialog open={clearOpen} onOpenChange={setClearOpen}>
          <DialogContent translate="no" className="notranslate">
            <DialogHeader>
              <DialogTitle>{locale === 'pt-BR' ? 'Limpar este anúncio?' : 'Clear this listing?'}</DialogTitle>
              <DialogDescription>{locale === 'pt-BR' ? 'Título, categoria, localização, fotos e informações preenchidas serão apagados.' : 'Your title, category, location, photos and entered details will be deleted.'}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setClearOpen(false)}>{locale === 'pt-BR' ? 'Continuar editando' : 'Keep editing'}</Button>
              <Button type="button" variant="destructive" onClick={resetWizard}>{locale === 'pt-BR' ? 'Sim, limpar' : 'Yes, clear'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </MarketplaceShell>
  );
}
