import {
  AlertCircle,
  Camera,
  Check,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  CREDIT_CARD_BRANDS,
  CREDIT_CARD_COLOR_THEMES,
  CreditCardBrand,
  CreditCardColorTheme,
  CreditCardEntry,
  formatCOP,
  formatCOPCompact,
  formatThousandsDots,
} from '../data/budgetData';

interface CreditCardsSectionProps {
  creditCards: CreditCardEntry[];
  onCreateCreditCard: (entry: CreditCardEntry) => Promise<void> | void;
  onUpdateCreditCard: (entry: CreditCardEntry) => Promise<void> | void;
  onDeleteCreditCard: (cardId: string) => Promise<void> | void;
}

interface ScannedCardResponse {
  isCreditOrDebitCard?: boolean;
  bankName?: string;
  brand?: CreditCardBrand;
  last4?: string;
  cardholderName?: string;
  expiryLabel?: string;
  suggestedAlias?: string;
  confidenceNote?: string;
  error?: string;
}

function fileToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('No se pudo leer la imagen.'));
        return;
      }
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Error leyendo la imagen.'));
    reader.readAsDataURL(blob);
  });
}

async function prepareCardImageBase64(
  file: File
): Promise<{ base64: string; mimeType: string; byteSize: number }> {
  if (file.size <= 1.5 * 1024 * 1024) {
    return {
      base64: await fileToBase64(file),
      mimeType: file.type || 'image/jpeg',
      byteSize: file.size,
    };
  }

  const tempUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = tempUrl;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('No se pudo decodificar la imagen.'));
    });

    const maxWidth = 1600;
    const scale = Math.min(1, maxWidth / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        base64: await fileToBase64(file),
        mimeType: file.type || 'image/jpeg',
        byteSize: file.size,
      };
    }

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88)
    );
    if (!jpegBlob) {
      return {
        base64: await fileToBase64(file),
        mimeType: file.type || 'image/jpeg',
        byteSize: file.size,
      };
    }
    return {
      base64: await fileToBase64(jpegBlob),
      mimeType: 'image/jpeg',
      byteSize: jpegBlob.size,
    };
  } catch {
    return {
      base64: await fileToBase64(file),
      mimeType: file.type || 'image/jpeg',
      byteSize: file.size,
    };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export function CreditCardsSection({
  creditCards,
  onCreateCreditCard,
  onUpdateCreditCard,
  onDeleteCreditCard,
}: CreditCardsSectionProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCardEntry | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form fields (PCI-safe: only last 4 digits, never PAN/CVV)
  const [alias, setAlias] = useState('');
  const [bankName, setBankName] = useState('');
  const [brand, setBrand] = useState<CreditCardBrand>('Visa');
  const [last4, setLast4] = useState('');
  const [cardholderName, setCardholderName] = useState('');
  const [expiryLabel, setExpiryLabel] = useState('');
  const [creditLimitDigits, setCreditLimitDigits] = useState('');
  const [currentDebtDigits, setCurrentDebtDigits] = useState('');
  const [cutoffDay, setCutoffDay] = useState('15');
  const [paymentDay, setPaymentDay] = useState('5');
  const [colorTheme, setColorTheme] = useState<CreditCardColorTheme>('violet');

  const [formError, setFormError] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);

  // Camera scanner modal state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [isAnalyzingScan, setIsAnalyzingScan] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackFileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (!isScannerOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      setCameraError(null);
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          'No pudimos abrir la cámara en vivo desde este navegador. Usa el botón "Tomar foto / subir imagen" debajo.'
        );
        return;
      }

      setIsStartingCamera(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Permiso de cámara denegado. Actívalo o usa "Tomar foto / subir imagen" para capturar la tarjeta desde tu celular.'
          );
        } else {
          setCameraError(
            'No se detectó cámara disponible en vivo. Usa "Tomar foto / subir imagen" para escanear la tarjeta.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsStartingCamera(false);
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isScannerOpen]);

  const resetFormFields = () => {
    setAlias('');
    setBankName('');
    setBrand('Visa');
    setLast4('');
    setCardholderName('');
    setExpiryLabel('');
    setCreditLimitDigits('');
    setCurrentDebtDigits('');
    setCutoffDay('15');
    setPaymentDay('5');
    setColorTheme('violet');
    setFormError(null);
  };

  const openManualCreate = () => {
    setEditingCard(null);
    setScanNotice(null);
    resetFormFields();
    setIsFormOpen(true);
  };

  const openEditCard = (card: CreditCardEntry) => {
    setEditingCard(card);
    setScanNotice(null);
    setAlias(card.alias);
    setBankName(card.bankName);
    setBrand(card.brand);
    setLast4(card.last4);
    setCardholderName(card.cardholderName);
    setExpiryLabel(card.expiryLabel);
    setCreditLimitDigits(String(Math.round(card.creditLimit)));
    setCurrentDebtDigits(String(Math.round(card.currentDebt)));
    setCutoffDay(String(card.cutoffDay));
    setPaymentDay(String(card.paymentDay));
    setColorTheme(card.colorTheme);
    setFormError(null);
    setIsFormOpen(true);
  };

  const analyzeCardImage = async (imageBase64: string, mimeType: string) => {
    setIsAnalyzingScan(true);
    setCameraError(null);
    try {
      const response = await fetch('/api/cards/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64, mimeType }),
      });
      let data: ScannedCardResponse = {};
      try {
        data = (await response.json()) as ScannedCardResponse;
      } catch {
        data = {};
      }
      if (!response.ok) {
        setCameraError(
          data.error || `No se pudo analizar la imagen de la tarjeta (HTTP ${response.status}).`
        );
        return;
      }

      if (data.isCreditOrDebitCard === false) {
        setCameraError(
          'La foto no parece ser una tarjeta bancaria. Enfoca la parte frontal donde se ven el banco y los últimos 4 dígitos.'
        );
        return;
      }

      setEditingCard(null);
      resetFormFields();
      const detectedBank = (data.bankName ?? '').trim();
      const detectedBrand =
        data.brand && CREDIT_CARD_BRANDS.includes(data.brand)
          ? data.brand
          : 'Visa';
      const detectedLast4 = (data.last4 ?? '').replace(/\D/g, '').slice(-4);
      const detectedAlias =
        (data.suggestedAlias ?? '').trim() ||
        [detectedBank, detectedBrand].filter(Boolean).join(' ') ||
        'Mi tarjeta';

      setBankName(detectedBank);
      setBrand(detectedBrand);
      setLast4(detectedLast4);
      setCardholderName((data.cardholderName ?? '').trim());
      setExpiryLabel((data.expiryLabel ?? '').trim());
      setAlias(detectedAlias);
      setScanNotice(
        detectedLast4.length === 4
          ? `Tarjeta detectada (terminada en ${detectedLast4}). Revisa los datos y completa tu cupo mensual.`
          : 'Datos parciales detectados. Completa los últimos 4 dígitos y el cupo de tu tarjeta.'
      );

      setIsScannerOpen(false);
      setIsFormOpen(true);
    } catch {
      setCameraError('Error de conexión al analizar la fotografía.');
    } finally {
      setIsAnalyzingScan(false);
    }
  };

  const handleCaptureFromVideo = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError('La cámara aún está enfocando. Intenta en un segundo.');
      return;
    }

    const canvas = document.createElement('canvas');
    const maxWidth = 1280;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('No se pudo capturar el cuadro de la cámara.');
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1] || '';
    if (!base64 || base64.length < 16) {
      setCameraError('No se pudo capturar una imagen válida de la cámara. Intenta de nuevo.');
      return;
    }
    await analyzeCardImage(base64, 'image/jpeg');
  };

  const handleFallbackPhotoSelected = async (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setCameraError('La imagen supera el máximo soportado (25 MB).');
      return;
    }
    try {
      const prepared = await prepareCardImageBase64(file);
      if (prepared.byteSize > 9 * 1024 * 1024) {
        setCameraError('La imagen comprimida aún supera el máximo permitido (9 MB).');
        return;
      }
      await analyzeCardImage(prepared.base64, prepared.mimeType);
    } catch {
      setCameraError('No se pudo leer la fotografía seleccionada.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanLast4 = last4.replace(/\D/g, '').slice(-4);
    const cleanBank = bankName.trim();
    const cleanAlias = alias.trim() || `${cleanBank || 'Tarjeta'} ${brand}`;
    const cleanExpiry = expiryLabel.trim();
    const creditLimit = Number(creditLimitDigits || '0');
    const currentDebt = Number(currentDebtDigits || '0');
    const rawCutoff = Number(cutoffDay);
    const rawPayment = Number(paymentDay);

    if (!cleanBank) {
      setFormError('Escribe el nombre del banco o entidad emisora.');
      return;
    }
    if (cleanAlias.length < 2) {
      setFormError('El alias debe tener al menos 2 caracteres.');
      return;
    }
    if (!/^\d{4}$/.test(cleanLast4)) {
      setFormError('Ingresa exactamente los últimos 4 dígitos de la tarjeta.');
      return;
    }
    if (
      !Number.isInteger(rawCutoff) ||
      rawCutoff < 1 ||
      rawCutoff > 31 ||
      !Number.isInteger(rawPayment) ||
      rawPayment < 1 ||
      rawPayment > 31
    ) {
      setFormError('El día de corte y el día de pago deben estar entre 1 y 31.');
      return;
    }
    if (cleanExpiry && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(cleanExpiry)) {
      setFormError('Formato de vencimiento inválido. Usa MM/AA (ej. 08/29).');
      return;
    }

    const parsedCutoff = rawCutoff;
    const parsedPayment = rawPayment;

    setIsSaving(true);
    try {
      const payload: CreditCardEntry = {
        id: editingCard
          ? editingCard.id
          : `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        alias: cleanAlias.slice(0, 60),
        bankName: cleanBank.slice(0, 60),
        brand,
        last4: cleanLast4,
        cardholderName: cardholderName.trim().slice(0, 60),
        expiryLabel: cleanExpiry,
        creditLimit,
        currentDebt,
        cutoffDay: parsedCutoff,
        paymentDay: parsedPayment,
        colorTheme,
        createdAt: editingCard ? editingCard.createdAt : Date.now(),
      };

      if (editingCard) {
        await onUpdateCreditCard(payload);
      } else {
        await onCreateCreditCard(payload);
      }

      setIsFormOpen(false);
      setEditingCard(null);
      setScanNotice(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo guardar la tarjeta.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const totalCreditLimit = creditCards.reduce(
    (sum, c) => sum + c.creditLimit,
    0
  );
  const totalDebt = creditCards.reduce((sum, c) => sum + c.currentDebt, 0);
  const totalAvailableCredit = Math.max(0, totalCreditLimit - totalDebt);

  return (
    <section
      aria-labelledby="tarjetas-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors dark:border-white/[0.08] dark:bg-[#0E141D] dark:shadow-none sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400">
            <CreditCard className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="tarjetas-heading"
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Mis tarjetas de crédito
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 sm:text-sm">
              Escanea con la cámara de tu celular o agrega manualmente para controlar cupo y fechas de pago
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCameraError(null);
              setIsScannerOpen(true);
            }}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-violet-500 sm:text-sm"
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Escanear con cámara</span>
          </button>

          <button
            type="button"
            onClick={openManualCreate}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 dark:border-white/[0.08] dark:bg-[#141C27] dark:text-slate-200 dark:hover:bg-white/[0.08] sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Agregar manual</span>
          </button>
        </div>
      </div>

      {sectionError && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <span>{sectionError}</span>
          <button
            type="button"
            onClick={() => setSectionError(null)}
            aria-label="Cerrar error de tarjetas"
            className="rounded p-0.5 hover:bg-rose-500/15"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Cupo total asignado
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCOP(totalCreditLimit)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Deuda actual en tarjetas
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {formatCOP(totalDebt)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-[#090D14]">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Cupo disponible total
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatCOP(totalAvailableCredit)}
          </p>
        </div>
      </div>

      {/* Review / Manual Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-5 space-y-4 rounded-xl border border-violet-500/40 bg-slate-50 p-4 dark:bg-[#090D14] sm:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {editingCard
                ? 'Editar tarjeta de crédito'
                : 'Guardar tarjeta de crédito'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setScanNotice(null);
              }}
              aria-label="Cerrar formulario de tarjeta"
              className="rounded-md p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Por tu seguridad, nunca guardamos el número completo de 16 dígitos ni el código CVV; únicamente almacenamos los últimos 4 dígitos para identificarla.
            </span>
          </div>

          {scanNotice && (
            <p className="rounded-lg border border-violet-500/30 bg-violet-50 px-3 py-2 text-xs font-medium text-violet-800 dark:bg-violet-950/40 dark:text-violet-200">
              {scanNotice}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="card-bank"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Banco o entidad *
              </label>
              <input
                id="card-bank"
                type="text"
                maxLength={60}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Ej. Bancolombia, Nu, Davivienda"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="card-alias"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Alias o nombre corto
              </label>
              <input
                id="card-alias"
                type="text"
                maxLength={60}
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                placeholder="Ej. Nu Morada, Visa Oro"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="card-brand"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Franquicia
              </label>
              <select
                id="card-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value as CreditCardBrand)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              >
                {CREDIT_CARD_BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="card-last4"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Últimos 4 dígitos *
              </label>
              <input
                id="card-last4"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={last4}
                onChange={(e) =>
                  setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="4821"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="card-holder"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Titular (opcional)
              </label>
              <input
                id="card-holder"
                type="text"
                maxLength={60}
                value={cardholderName}
                onChange={(e) => setCardholderName(e.target.value)}
                placeholder="Ej. CAMILA PEREZ"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="card-expiry"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Vencimiento MM/AA (opcional)
              </label>
              <input
                id="card-expiry"
                type="text"
                maxLength={5}
                value={expiryLabel}
                onChange={(e) => setExpiryLabel(e.target.value)}
                placeholder="08/29"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="card-limit"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cupo total (COP)
              </label>
              <input
                id="card-limit"
                type="text"
                inputMode="numeric"
                value={formatThousandsDots(creditLimitDigits)}
                onChange={(e) =>
                  setCreditLimitDigits(
                    e.target.value.replace(/\D/g, '').slice(0, 10)
                  )
                }
                placeholder="5.000.000"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="card-debt"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Deuda o saldo usado (COP)
              </label>
              <input
                id="card-debt"
                type="text"
                inputMode="numeric"
                value={formatThousandsDots(currentDebtDigits)}
                onChange={(e) =>
                  setCurrentDebtDigits(
                    e.target.value.replace(/\D/g, '').slice(0, 10)
                  )
                }
                placeholder="850.000"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="card-cutoff"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Día corte
                </label>
                <input
                  id="card-cutoff"
                  type="number"
                  min={1}
                  max={31}
                  value={cutoffDay}
                  onChange={(e) => setCutoffDay(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="card-payment"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Día pago
                </label>
                <input
                  id="card-payment"
                  type="number"
                  min={1}
                  max={31}
                  value={paymentDay}
                  onChange={(e) => setPaymentDay(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/[0.1] dark:bg-[#0E141D] dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Color Selector */}
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Color visual de la tarjeta
            </p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {CREDIT_CARD_COLOR_THEMES.map((themeItem) => (
                <button
                  key={themeItem.id}
                  type="button"
                  onClick={() => setColorTheme(themeItem.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                    colorTheme === themeItem.id
                      ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-200'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-white/[0.08] dark:bg-[#0E141D] dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`h-3 w-3 rounded-full bg-gradient-to-br ${themeItem.gradientClass}`}
                    aria-hidden="true"
                  />
                  <span>{themeItem.label}</span>
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsFormOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#141C27] dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isSaving
                  ? 'Guardando...'
                  : editingCard
                    ? 'Guardar cambios'
                    : 'Guardar tarjeta'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Cards Grid */}
      {creditCards.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-7 text-center dark:border-white/[0.1] dark:bg-[#090D14]">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Aún no tienes tarjetas de crédito registradas
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Usa “Escanear con cámara” para capturar los datos básicos de tu tarjeta desde el celular o agrégala manualmente.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {creditCards.map((card) => {
            const themeObj =
              CREDIT_CARD_COLOR_THEMES.find((t) => t.id === card.colorTheme) ??
              CREDIT_CARD_COLOR_THEMES[0];
            const available = Math.max(0, card.creditLimit - card.currentDebt);
            const usagePct =
              card.creditLimit > 0
                ? Math.min(100, Math.round((card.currentDebt / card.creditLimit) * 100))
                : 0;

            return (
              <div
                key={card.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/[0.08] dark:bg-[#090D14]"
              >
                {/* Visual Credit Card Face */}
                <div
                  className={`relative overflow-hidden rounded-xl bg-gradient-to-br ${themeObj.gradientClass} p-4 text-white shadow-md`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-white/80">
                        {card.bankName}
                      </p>
                      <h3 className="font-display text-sm font-bold text-white">
                        {card.alias}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <span className="rounded-md bg-white/15 px-2 py-0.5 text-[11px] font-semibold">
                        {card.brand}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditCard(card)}
                        aria-label={`Editar tarjeta ${card.alias}`}
                        title="Editar tarjeta"
                        className="rounded-md bg-white/10 p-1.5 text-white/85 transition-colors hover:bg-white/25 hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {confirmDeleteId === card.id ? (
                        <div className="flex items-center gap-1 rounded-md bg-rose-950/90 px-1.5 py-0.5 text-white">
                          <button
                            type="button"
                            disabled={deletingId === card.id}
                            onClick={async () => {
                              setDeletingId(card.id);
                              setSectionError(null);
                              try {
                                await onDeleteCreditCard(card.id);
                                setConfirmDeleteId(null);
                              } catch (err) {
                                setSectionError(
                                  err instanceof Error
                                    ? err.message
                                    : 'No se pudo eliminar la tarjeta.'
                                );
                              } finally {
                                setDeletingId(null);
                              }
                            }}
                            className="text-[11px] font-semibold text-rose-200 hover:text-white disabled:opacity-50"
                          >
                            {deletingId === card.id ? '...' : 'Borrar'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === card.id}
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label="Cancelar eliminación"
                            className="text-white/70 hover:text-white disabled:opacity-50"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(card.id)}
                          aria-label={`Eliminar tarjeta ${card.alias}`}
                          title="Eliminar tarjeta"
                          className="rounded-md bg-white/10 p-1.5 text-white/85 transition-colors hover:bg-rose-500/80 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-4 font-mono text-base font-semibold tracking-widest text-white/95">
                    •••• •••• •••• {card.last4}
                  </p>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-white/80">
                    <span className="truncate uppercase">
                      {card.cardholderName || 'Titular registrado'}
                    </span>
                    {card.expiryLabel && (
                      <span className="font-mono">VENCE {card.expiryLabel}</span>
                    )}
                  </div>
                </div>

                {/* Card Utilization & Billing Info */}
                <div className="mt-3 space-y-2.5 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Cupo total
                      </p>
                      <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatCOPCompact(card.creditLimit)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Deuda actual
                      </p>
                      <p className="font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        {formatCOPCompact(card.currentDebt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Disponible
                      </p>
                      <p className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatCOPCompact(available)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Uso del cupo</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {usagePct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.08]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          usagePct >= 80
                            ? 'bg-rose-500'
                            : usagePct >= 50
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${usagePct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                    <span>Corte: día {card.cutoffDay}</span>
                    <span>Pago límite: día {card.paymentDay}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Camera Credit Card Scanner Modal */}
      {isScannerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="card-scanner-title"
          onClick={() => !isAnalyzingScan && setIsScannerOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/[0.1] dark:bg-[#0E141D]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3
                  id="card-scanner-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white"
                >
                  Escanear tarjeta con cámara
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enfoca el frente de tu tarjeta (solo extraeremos banco, franquicia y los últimos 4 dígitos).
                </p>
              </div>
              <button
                type="button"
                disabled={isAnalyzingScan}
                onClick={() => setIsScannerOpen(false)}
                aria-label="Cerrar escáner de tarjeta"
                className="rounded-lg border border-slate-200 bg-slate-100 p-2 text-slate-600 hover:bg-slate-200 dark:border-white/[0.08] dark:bg-[#141C27] dark:text-slate-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative mt-4 aspect-[1.586/1] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-white/[0.1]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />

              {/* Card Alignment Frame */}
              <div className="pointer-events-none absolute inset-4 rounded-xl border-2 border-dashed border-amber-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.3)]" />

              {(isStartingCamera || isAnalyzingScan) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/65 text-white">
                  <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
                  <p className="text-xs font-medium">
                    {isAnalyzingScan
                      ? 'Leyendo datos seguros de la tarjeta...'
                      : 'Activando cámara trasera...'}
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <span>{cameraError}</span>
              </div>
            )}

            <input
              ref={fallbackFileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleFallbackPhotoSelected(e)}
            />

            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={isAnalyzingScan || isStartingCamera || Boolean(cameraError)}
                onClick={() => void handleCaptureFromVideo()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Capturar tarjeta</span>
              </button>

              <button
                type="button"
                disabled={isAnalyzingScan}
                onClick={() => fallbackFileInputRef.current?.click()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 dark:border-white/[0.1] dark:bg-[#141C27] dark:text-white dark:hover:bg-white/[0.08]"
              >
                <Upload className="h-4 w-4 text-amber-500" aria-hidden="true" />
                <span>Tomar foto / subir imagen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
