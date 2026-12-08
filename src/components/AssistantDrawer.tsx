import jsQR from 'jsqr';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileAudio,
  FileText,
  ImagePlus,
  Loader2,
  Mic,
  Pencil,
  QrCode,
  Send,
  Square,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  ALL_CATEGORIES,
  ExpenseCategory,
  formatCOP,
} from '../data/budgetData';

export interface RegisteredExpenseConfirmation {
  amount: number;
  date: string;
  description: string;
  category: ExpenseCategory;
}

export interface UpdatedExpenseCommand {
  expenseId: string;
  amount?: number;
  date?: string;
  description?: string;
  category?: ExpenseCategory;
}

export interface DeletedExpenseCommand {
  expenseId: string;
  reason?: string;
}

export interface MessageAttachmentPreview {
  kind: 'image' | 'audio' | 'pdf';
  previewUrl: string;
  label: string;
}

export interface AssistantActionBadge {
  actionType: 'created' | 'updated' | 'deleted';
  description: string;
  category?: string;
  date?: string;
  amount?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
  attachment?: MessageAttachmentPreview;
  qrText?: string;
  actionBadge?: AssistantActionBadge;
  actionBadges?: AssistantActionBadge[];
}

export interface AssistantExpenseItem {
  id: string;
  date: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
}

export interface AssistantBudgetContext {
  userName: string;
  monthLabel: string;
  todayISO: string;
  baseBudget: number;
  totalIncome: number;
  monthlyBudget: number;
  totalSpent: number;
  availableBalance: number;
  spentPercentage: number;
  expenses: AssistantExpenseItem[];
}

interface PendingAttachment {
  kind: 'image' | 'audio' | 'pdf';
  mimeType: string;
  data: string;
  previewUrl: string;
  label: string;
}

interface AssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userName: string;
  onChangeUserName: (name: string) => void;
  budgetContext: AssistantBudgetContext;
  onRegisterExpense: (expense: RegisteredExpenseConfirmation) => Promise<void> | void;
  onUpdateExpenseByAI: (
    command: UpdatedExpenseCommand
  ) => Promise<AssistantActionBadge | null>;
  onDeleteExpenseByAI: (
    command: DeletedExpenseCommand
  ) => Promise<AssistantActionBadge | null>;
}

interface ServerFunctionCall {
  name?: string;
  args?: Record<string, unknown>;
}

const STARTER_PROMPTS = [
  'Gasté 35.000 en mercado hoy',
  '¿Me alcanza para comprar unos tenis de 250.000?',
  'Cambia o borra mi último gasto',
];

const MAX_FILE_BYTES = 9 * 1024 * 1024;

function normalizeCategory(raw: unknown): ExpenseCategory {
  if (typeof raw === 'string') {
    const exact = ALL_CATEGORIES.find(
      (cat) => cat.toLowerCase() === raw.trim().toLowerCase()
    );
    if (exact) return exact;

    const lower = raw.toLowerCase();
    if (lower.includes('mercado') || lower.includes('despensa') || lower.includes('super')) {
      return 'Mercado y despensa';
    }
    if (lower.includes('aseo') || lower.includes('limpieza') || lower.includes('detergente')) {
      return 'Aseo y limpieza del hogar';
    }
    if (lower.includes('salud') || lower.includes('farmacia') || lower.includes('medic')) {
      return 'Salud y farmacia';
    }
    if (lower.includes('hogar') || lower.includes('manten') || lower.includes('cocina')) {
      return 'Hogar y mantenimiento';
    }
    if (lower.includes('educ') || lower.includes('hijo') || lower.includes('coleg')) {
      return 'Educación e hijos';
    }
    if (lower.includes('mascot') || lower.includes('perro') || lower.includes('gato')) {
      return 'Mascotas';
    }
    if (lower.includes('aliment') || lower.includes('comida') || lower.includes('almuerz')) {
      return 'Alimentación';
    }
    if (lower.includes('transporte') || lower.includes('bus') || lower.includes('taxi')) {
      return 'Transporte';
    }
    if (lower.includes('servicio') || lower.includes('luz') || lower.includes('agua')) {
      return 'Servicios públicos';
    }
    if (lower.includes('ropa') || lower.includes('compra')) {
      return 'Ropa y compras personales';
    }
    if (lower.includes('entreten') || lower.includes('ocio') || lower.includes('cine')) {
      return 'Entretenimiento y ocio';
    }
  }
  return 'Alimentación';
}

function renderFormattedText(text: string) {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((segment, index) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return (
        <strong key={index} className="font-semibold">
          {segment.slice(2, -2)}
        </strong>
      );
    }
    return <span key={index}>{segment}</span>;
  });
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('No se pudo leer el archivo adjunto.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Error leyendo el archivo.'));
    reader.readAsDataURL(blob);
  });
}

async function prepareImagePayload(
  file: File
): Promise<{ base64: string; mimeType: string; previewBlob: Blob }> {
  if (file.size <= 1.5 * 1024 * 1024) {
    return {
      base64: await blobToBase64(file),
      mimeType: file.type || 'image/jpeg',
      previewBlob: file,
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

    const maxDim = 1800;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        base64: await blobToBase64(file),
        mimeType: file.type || 'image/jpeg',
        previewBlob: file,
      };
    }

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88)
    );
    if (!jpegBlob) {
      return {
        base64: await blobToBase64(file),
        mimeType: file.type || 'image/jpeg',
        previewBlob: file,
      };
    }
    return {
      base64: await blobToBase64(jpegBlob),
      mimeType: 'image/jpeg',
      previewBlob: jpegBlob,
    };
  } catch {
    return {
      base64: await blobToBase64(file),
      mimeType: file.type || 'image/jpeg',
      previewBlob: file,
    };
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

export function AssistantDrawer({
  isOpen,
  onClose,
  userName,
  onChangeUserName,
  budgetContext,
  onRegisterExpense,
  onUpdateExpenseByAI,
  onDeleteExpenseByAI,
}: AssistantDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'model',
      text: `Hola ${userName}, soy tu asistente de presupuesto. Puedo registrar gastos por texto, foto, PDF, código QR o voz, y también editar o eliminar tus gastos registrados cuando me lo pidas.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingAttachment, setPendingAttachment] =
    useState<PendingAttachment | null>(null);
  const [pendingQrText, setPendingQrText] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // QR Scanner state
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [isStartingQrCam, setIsStartingQrCam] = useState(false);
  const [qrCamError, setQrCamError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const qrFallbackInputRef = useRef<HTMLInputElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartRef = useRef<number>(0);
  const recordingChunksRef = useRef<Blob[]>([]);

  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);
  const qrAnimRef = useRef<number | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());

  const trackBlobUrl = (url: string) => {
    if (url.startsWith('blob:')) {
      blobUrlsRef.current.add(url);
    }
    return url;
  };

  const replacePendingAttachment = (next: PendingAttachment | null) => {
    setPendingAttachment((prev) => {
      if (prev && prev.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(prev.previewUrl);
        blobUrlsRef.current.delete(prev.previewUrl);
      }
      return next;
    });
  };

  // Sync welcome greeting when userName updates asynchronously from Firestore profile
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'welcome-msg'
          ? {
              ...m,
              text: `Hola ${userName}, soy tu asistente de presupuesto. Puedo registrar gastos por texto, foto, PDF, código QR o voz, y también editar o eliminar tus gastos registrados cuando me lo pidas.`,
            }
          : m
      )
    );
  }, [userName]);

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    const timer = setTimeout(() => inputRef.current?.focus(), 120);
    return () => clearTimeout(timer);
  }, [isOpen, messages, isLoading, pendingAttachment, pendingQrText]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isQrScannerOpen) {
          setIsQrScannerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isQrScannerOpen, onClose]);

  const stopQrCamera = () => {
    if (qrAnimRef.current !== null) {
      cancelAnimationFrame(qrAnimRef.current);
      qrAnimRef.current = null;
    }
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((track) => track.stop());
      qrStreamRef.current = null;
    }
    if (qrVideoRef.current) {
      qrVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      stopQrCamera();
      blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobUrlsRef.current.clear();
    };
  }, []);

  // Live QR Camera + jsQR Frame Loop
  useEffect(() => {
    if (!isQrScannerOpen || !isOpen) {
      stopQrCamera();
      return;
    }

    let cancelled = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const scanFrame = () => {
      if (cancelled) return;
      const video = qrVideoRef.current;
      if (
        video &&
        ctx &&
        video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        const scale = Math.min(1, 720 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (decoded && decoded.data && decoded.data.trim().length > 0) {
          setPendingQrText(decoded.data.trim().slice(0, 2000));
          setIsQrScannerOpen(false);
          setMediaError(null);
          return;
        }
      }
      qrAnimRef.current = requestAnimationFrame(scanFrame);
    };

    const startCamera = async () => {
      setQrCamError(null);
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setQrCamError(
          'Cámara en vivo no disponible aquí. Usa "Tomar foto / subir QR" debajo.'
        );
        return;
      }

      setIsStartingQrCam(true);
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
        qrStreamRef.current = stream;
        if (qrVideoRef.current) {
          qrVideoRef.current.srcObject = stream;
          await qrVideoRef.current.play().catch(() => undefined);
        }
        setIsStartingQrCam(false);
        qrAnimRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (cancelled) return;
        setIsStartingQrCam(false);
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setQrCamError(
            'Permiso de cámara denegado. Usa "Tomar foto / subir QR" para escanear desde tu galería o cámara del celular.'
          );
        } else {
          setQrCamError(
            'No pudimos abrir la cámara en vivo. Usa "Tomar foto / subir QR" debajo.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopQrCamera();
    };
  }, [isQrScannerOpen, isOpen]);

  const stopRecordingCleanup = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
  };

  const handleToggleRecording = async () => {
    setMediaError(null);

    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setMediaError(
        'Tu navegador no soporta grabación de audio directa. Puedes cargar un archivo de audio.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      recordingChunksRef.current = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const supportedMime =
        typeof MediaRecorder !== 'undefined'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
          : undefined;

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const elapsed = Math.max(
          1,
          Math.round((Date.now() - recordingStartRef.current) / 1000)
        );
        stopRecordingCleanup();
        const mimeType = recorder.mimeType || supportedMime || 'audio/webm';
        const blob = new Blob(recordingChunksRef.current, { type: mimeType });
        if (blob.size === 0) {
          setMediaError('No se capturó audio. Intenta grabar nuevamente.');
          return;
        }
        if (blob.size > MAX_FILE_BYTES) {
          setMediaError('La nota de voz supera el límite de 9 MB.');
          return;
        }
        try {
          const base64 = await blobToBase64(blob);
          const previewUrl = trackBlobUrl(URL.createObjectURL(blob));
          replacePendingAttachment({
            kind: 'audio',
            mimeType,
            data: base64,
            previewUrl,
            label: `Nota de voz (${formatDuration(elapsed)})`,
          });
        } catch {
          setMediaError('No se pudo procesar la nota de voz grabada.');
        }
      };

      recordingStartRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      stopRecordingCleanup();
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMediaError(
          'Permiso de micrófono denegado. Habilítalo en tu navegador o carga un archivo de audio.'
        );
      } else {
        setMediaError(
          'No se pudo acceder al micrófono. También puedes subir un archivo de audio.'
        );
      }
    }
  };

  const handleFileSelected = async (
    e: ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'audio' | 'pdf'
  ) => {
    setMediaError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const maxInputBytes = kind === 'image' ? 25 * 1024 * 1024 : MAX_FILE_BYTES;
    if (file.size > maxInputBytes) {
      setMediaError(
        kind === 'image'
          ? 'La imagen supera el máximo soportado (25 MB).'
          : 'El archivo supera el tamaño máximo permitido (9 MB).'
      );
      return;
    }

    try {
      if (kind === 'image') {
        const prepared = await prepareImagePayload(file);
        if (prepared.previewBlob.size > MAX_FILE_BYTES) {
          setMediaError('La imagen comprimida aún supera el límite de 9 MB.');
          return;
        }
        const previewUrl = trackBlobUrl(URL.createObjectURL(prepared.previewBlob));
        replacePendingAttachment({
          kind: 'image',
          mimeType: prepared.mimeType,
          data: prepared.base64,
          previewUrl,
          label: file.name,
        });
        return;
      }

      const base64 = await blobToBase64(file);
      const previewUrl = trackBlobUrl(URL.createObjectURL(file));
      const fallbackMime = kind === 'pdf' ? 'application/pdf' : 'audio/mp3';
      replacePendingAttachment({
        kind,
        mimeType: file.type || fallbackMime,
        data: base64,
        previewUrl,
        label: file.name,
      });
    } catch {
      setMediaError('No se pudo leer el archivo seleccionado.');
    }
  };

  const handleQrFallbackPhotoSelected = async (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    setQrCamError(null);
    setMediaError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 25 * 1024 * 1024) {
      setQrCamError('La imagen supera el tamaño máximo permitido (25 MB).');
      return;
    }

    const tempUrl = URL.createObjectURL(file);
    try {
      let decodedData: string | null = null;
      try {
        const img = new Image();
        img.src = tempUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('No se pudo cargar la imagen QR.'));
        });

        const canvas = document.createElement('canvas');
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');

        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded && decoded.data && decoded.data.trim().length > 0) {
            decodedData = decoded.data.trim().slice(0, 2000);
          }
        }
      } catch {
        // Fallback to sending image directly to Gemini if browser cannot decode format (e.g. HEIC)
      }

      if (decodedData) {
        setPendingQrText(decodedData);
        setIsQrScannerOpen(false);
        return;
      }

      const prepared = await prepareImagePayload(file);
      if (prepared.previewBlob.size > MAX_FILE_BYTES) {
        setQrCamError('La fotografía comprimida aún supera el límite de 9 MB.');
        return;
      }
      const previewUrl = trackBlobUrl(URL.createObjectURL(prepared.previewBlob));
      replacePendingAttachment({
        kind: 'image',
        mimeType: prepared.mimeType,
        data: prepared.base64,
        previewUrl,
        label: `QR (${file.name})`,
      });
      setIsQrScannerOpen(false);
    } catch {
      setQrCamError('No se pudo procesar la fotografía del código QR.');
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    const attachmentToSend = pendingAttachment;
    const qrToSend = pendingQrText;

    if ((!trimmed && !attachmentToSend && !qrToSend) || isLoading || isRecording) {
      return;
    }

    const displayText =
      trimmed ||
      (qrToSend && !attachmentToSend
        ? 'Escaneé un código QR para analizar el gasto.'
        : attachmentToSend?.kind === 'image'
          ? 'Envié una imagen para analizar el gasto.'
          : attachmentToSend?.kind === 'pdf'
            ? `Envié el PDF "${attachmentToSend.label}" para analizar el gasto.`
            : 'Envié una nota de voz para registrar el gasto.');

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: displayText,
      qrText: qrToSend || undefined,
      attachment: attachmentToSend
        ? {
            kind: attachmentToSend.kind,
            previewUrl: attachmentToSend.previewUrl,
            label: attachmentToSend.label,
          }
        : undefined,
    };

    const historyPayload = messages
      .filter((m) => !m.isError && m.id !== 'welcome-msg')
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setPendingAttachment(null);
    setPendingQrText(null);
    setMediaError(null);
    setIsLoading(true);

    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          budgetContext,
          qrPayload: qrToSend || undefined,
          attachment: attachmentToSend
            ? {
                kind: attachmentToSend.kind,
                mimeType: attachmentToSend.mimeType,
                data: attachmentToSend.data,
              }
            : undefined,
        }),
      });

      let data: {
        text?: string;
        functionCalls?: ServerFunctionCall[];
        error?: string;
        code?: string;
        status?: number;
      } = {};

      try {
        data = await response.json();
      } catch {
        data = {
          error: `Respuesta inesperada del servidor (HTTP ${response.status}).`,
        };
      }

      if (!response.ok) {
        const status = data.status ?? response.status;
        const code = data.code ?? '';
        const rawErr = data.error ?? `Error HTTP ${response.status}`;

        let friendlyError = rawErr;
        if (
          status === 503 ||
          code === 'UNAVAILABLE' ||
          /\b503\b|UNAVAILABLE|high demand|overloaded/i.test(rawErr)
        ) {
          friendlyError =
            'El asistente está muy solicitado en este momento. Por favor, intenta de nuevo en un minuto.';
        } else if (
          status === 429 ||
          code === 'RESOURCE_EXHAUSTED' ||
          /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(rawErr)
        ) {
          friendlyError =
            'He alcanzado mi límite de mensajes por ahora. Intenta de nuevo más tarde.';
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'model',
            text: friendlyError,
            isError: true,
          },
        ]);
        return;
      }

      const appliedBadges: AssistantActionBadge[] = [];
      let notFoundCount = 0;
      const calls = Array.isArray(data.functionCalls) ? data.functionCalls : [];

      for (const call of calls) {
        if (!call.args) continue;

        if (call.name === 'registerExpense') {
          const rawAmount = Number(call.args.amount);
          const rawDate =
            typeof call.args.date === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(call.args.date)
              ? call.args.date
              : budgetContext.todayISO;
          const rawDescription =
            typeof call.args.description === 'string' &&
            call.args.description.trim().length > 0
              ? call.args.description.trim()
              : 'Gasto registrado';
          const mappedCategory = normalizeCategory(call.args.category);

          if (!Number.isNaN(rawAmount) && rawAmount > 0) {
            const confirmation: RegisteredExpenseConfirmation = {
              amount: Math.round(rawAmount),
              date: rawDate,
              description: rawDescription,
              category: mappedCategory,
            };
            await onRegisterExpense(confirmation);
            appliedBadges.push({
              actionType: 'created',
              description: confirmation.description,
              category: confirmation.category,
              date: confirmation.date,
              amount: confirmation.amount,
            });
          }
        } else if (call.name === 'updateExpense') {
          const expenseId =
            typeof call.args.expenseId === 'string'
              ? call.args.expenseId.trim()
              : '';
          if (expenseId) {
            const rawAmount = Number(call.args.amount);
            const badge = await onUpdateExpenseByAI({
              expenseId,
              amount:
                !Number.isNaN(rawAmount) && rawAmount > 0
                  ? Math.round(rawAmount)
                  : undefined,
              date:
                typeof call.args.date === 'string' &&
                /^\d{4}-\d{2}-\d{2}$/.test(call.args.date)
                  ? call.args.date
                  : undefined,
              description:
                typeof call.args.description === 'string' &&
                call.args.description.trim()
                  ? call.args.description.trim()
                  : undefined,
              category:
                typeof call.args.category === 'string'
                  ? normalizeCategory(call.args.category)
                  : undefined,
            });
            if (badge) {
              appliedBadges.push(badge);
            } else {
              notFoundCount += 1;
            }
          }
        } else if (call.name === 'deleteExpense') {
          const expenseId =
            typeof call.args.expenseId === 'string'
              ? call.args.expenseId.trim()
              : '';
          if (expenseId) {
            const badge = await onDeleteExpenseByAI({
              expenseId,
              reason:
                typeof call.args.reason === 'string'
                  ? call.args.reason
                  : undefined,
            });
            if (badge) {
              appliedBadges.push(badge);
            } else {
              notFoundCount += 1;
            }
          }
        }
      }

      const lastBadge =
        appliedBadges.length > 0
          ? appliedBadges[appliedBadges.length - 1]
          : undefined;

      let replyText =
        typeof data.text === 'string' && data.text.trim().length > 0
          ? data.text.trim()
          : lastBadge
            ? `¡Listo, ${userName}! Acción completada sobre "${lastBadge.description}".`
            : 'No pude generar una respuesta. Intenta de nuevo.';

      if (notFoundCount > 0 && appliedBadges.length === 0) {
        replyText = `No encontré ese gasto en el mes seleccionado (${budgetContext.monthLabel}). Verifica el mes activo o indícame exactamente cuál movimiento deseas modificar.`;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `model-${Date.now()}`,
          role: 'model',
          text: replyText,
          actionBadge: lastBadge,
          actionBadges: appliedBadges.length > 0 ? appliedBadges : undefined,
        },
      ]);
    } catch (err) {
      const technicalMessage =
        err instanceof Error
          ? err.message
          : 'Error de conexión con el servidor.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          text: technicalMessage,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  if (!isOpen) return null;

  const canSubmit =
    !isLoading &&
    !isRecording &&
    (input.trim().length > 0 ||
      pendingAttachment !== null ||
      pendingQrText !== null);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assistant-drawer-title"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-slate-50 shadow-2xl dark:border-white/[0.08] dark:bg-[#0B1018]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="border-b border-slate-200 bg-white px-5 py-4 dark:border-white/[0.08] dark:bg-[#0E141D]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600/15 text-violet-600 ring-1 ring-violet-500/30 dark:bg-violet-600/20 dark:text-violet-300"
                aria-hidden="true"
              >
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="assistant-drawer-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white"
                >
                  Asistente Financiero
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {budgetContext.monthLabel} · Disponible{' '}
                  <span className="font-mono text-teal-600 dark:text-teal-400 tabular-nums">
                    {formatCOP(budgetContext.availableBalance)}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar asistente"
              className="rounded-lg border border-slate-200 bg-slate-100 p-2 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#141C27] dark:text-slate-300 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Dynamic User Name Bar */}
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-white/[0.07] dark:bg-[#090D14]">
            <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <label htmlFor="assistant-user-name" className="text-slate-500 dark:text-slate-400">
              Tu nombre:
            </label>
            <input
              id="assistant-user-name"
              type="text"
              maxLength={35}
              value={userName}
              onChange={(e) => onChangeUserName(e.target.value)}
              placeholder="Escribe tu nombre"
              className="w-full bg-transparent font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isUser ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'rounded-br-sm bg-violet-600 text-white'
                      : msg.isError
                        ? 'rounded-bl-sm border border-rose-500/35 bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                        : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800 shadow-xs dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-100 dark:shadow-none'
                  }`}
                >
                  {msg.isError && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
                      <AlertTriangle
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Aviso del asistente</span>
                    </div>
                  )}

                  {msg.attachment && (
                    <div className="mb-2.5 overflow-hidden rounded-xl border border-white/15 bg-black/25">
                      {msg.attachment.kind === 'image' ? (
                        <img
                          src={msg.attachment.previewUrl}
                          alt={msg.attachment.label}
                          referrerPolicy="no-referrer"
                          className="max-h-44 w-full object-cover"
                        />
                      ) : msg.attachment.kind === 'pdf' ? (
                        <div className="flex items-center gap-2.5 px-3 py-2.5">
                          <FileText
                            className="h-4 w-4 shrink-0 text-rose-200"
                            aria-hidden="true"
                          />
                          <span className="truncate text-xs font-medium text-violet-100">
                            {msg.attachment.label}
                          </span>
                        </div>
                      ) : (
                        <div className="p-2.5">
                          <p className="mb-1.5 truncate text-xs font-medium text-violet-100">
                            {msg.attachment.label}
                          </p>
                          <audio
                            controls
                            src={msg.attachment.previewUrl}
                            className="h-8 w-full"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {msg.qrText && (
                    <div className="mb-2.5 rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-xs">
                      <div className="mb-1 flex items-center gap-1.5 font-semibold text-violet-100">
                        <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Código QR escaneado</span>
                      </div>
                      <p className="break-all font-mono text-[11px] text-violet-100/90">
                        {msg.qrText}
                      </p>
                    </div>
                  )}

                  <p className="whitespace-pre-wrap">
                    {renderFormattedText(msg.text)}
                  </p>

                  {(msg.actionBadges && msg.actionBadges.length > 0
                    ? msg.actionBadges
                    : msg.actionBadge
                      ? [msg.actionBadge]
                      : []
                  ).map((badge, badgeIdx) => (
                    <div
                      key={`${msg.id}-badge-${badgeIdx}`}
                      className={`mt-3 rounded-xl border p-3 text-xs ${
                        badge.actionType === 'deleted'
                          ? 'border-rose-500/30 bg-rose-50 dark:bg-rose-950/55'
                          : badge.actionType === 'updated'
                            ? 'border-amber-500/30 bg-amber-50 dark:bg-amber-950/45'
                            : 'border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/55'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-2 font-semibold ${
                          badge.actionType === 'deleted'
                            ? 'text-rose-700 dark:text-rose-300'
                            : badge.actionType === 'updated'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {badge.actionType === 'deleted' ? (
                          <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : badge.actionType === 'updated' ? (
                          <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {badge.actionType === 'deleted'
                            ? 'Gasto eliminado'
                            : badge.actionType === 'updated'
                              ? 'Gasto actualizado'
                              : 'Gasto registrado en el presupuesto'}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1 text-slate-700 dark:text-slate-200">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-slate-400">
                            Concepto:
                          </span>
                          <span className="font-medium">
                            {badge.description}
                          </span>
                        </div>
                        {badge.category && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">
                              Categoría:
                            </span>
                            <span>{badge.category}</span>
                          </div>
                        )}
                        {badge.date && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">
                              Fecha:
                            </span>
                            <span className="font-mono">
                              {badge.date}
                            </span>
                          </div>
                        )}
                        {typeof badge.amount === 'number' && (
                          <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-1 dark:border-white/10">
                            <span className="text-slate-500 dark:text-slate-400">
                              Monto:
                            </span>
                            <span className="font-mono font-bold tabular-nums">
                              {formatCOP(badge.amount)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {messages.length === 1 && !isLoading && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Prueba escribiendo, subiendo un recibo o grabando un audio:
              </p>
              <div className="flex flex-wrap gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-xs text-slate-700 transition-colors hover:border-violet-500/40 hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-200 dark:hover:text-white"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isLoading && (
            <div className="flex items-start">
              <div
                aria-label="El asistente está escribiendo"
                className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-300"
              >
                <span>escribiendo</span>
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-500 dark:bg-violet-400 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-500 dark:bg-violet-400 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-500 dark:bg-violet-400" />
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Composer Footer */}
        <div className="border-t border-slate-200 bg-white px-4 pt-3 pb-4 dark:border-white/[0.08] dark:bg-[#0E141D]">
          {mediaError && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-200">
              <span>{mediaError}</span>
              <button
                type="button"
                onClick={() => setMediaError(null)}
                aria-label="Cerrar error de archivo"
                className="text-rose-600 hover:text-rose-900 dark:text-rose-300 dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {isRecording && (
            <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-100">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                <span className="font-medium">
                  Grabando nota de voz...{' '}
                  <strong className="font-mono tabular-nums">
                    {formatDuration(recordingSeconds)}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleRecording}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>Detener</span>
              </button>
            </div>
          )}

          {pendingAttachment && (
            <div className="mb-2.5 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-white/[0.1] dark:bg-[#090D14]">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {pendingAttachment.kind === 'image' ? (
                  <img
                    src={pendingAttachment.previewUrl}
                    alt={pendingAttachment.label}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 shrink-0 rounded-lg object-cover"
                  />
                ) : pendingAttachment.kind === 'pdf' ? (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300">
                    <FileAudio className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-900 dark:text-white">
                    {pendingAttachment.label}
                  </p>
                  {pendingAttachment.kind === 'audio' ? (
                    <audio
                      controls
                      src={pendingAttachment.previewUrl}
                      className="mt-1 h-7 w-full"
                    />
                  ) : pendingAttachment.kind === 'pdf' ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Documento PDF listo para analizar
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Imagen lista para analizar
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => replacePendingAttachment(null)}
                aria-label="Quitar archivo adjunto"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {pendingQrText && (
            <div className="mb-2.5 flex items-start justify-between gap-3 rounded-xl border border-violet-500/35 bg-violet-50 p-2.5 dark:bg-violet-950/35">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-violet-900 dark:text-violet-200">
                    Código QR listo para analizar
                  </p>
                  <p className="mt-0.5 line-clamp-2 break-all font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {pendingQrText}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingQrText(null)}
                aria-label="Quitar código QR"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handleFileSelected(e, 'image')}
          />
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => void handleFileSelected(e, 'audio')}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => void handleFileSelected(e, 'pdf')}
          />
          <input
            ref={qrFallbackInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleQrFallbackPhotoSelected(e)}
          />

          <form onSubmit={handleSubmit} className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={isLoading || isRecording}
                placeholder={
                  pendingAttachment || pendingQrText
                    ? 'Agrega una nota opcional o presiona enviar...'
                    : 'Ej: "Cambia el monto de almuerzo a 32.000"'
                }
                aria-label="Escribe tu mensaje para el asistente"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500/60 focus:outline-none disabled:opacity-60 dark:border-white/[0.1] dark:bg-[#090D14] dark:text-white dark:placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={!canSubmit}
                aria-label="Enviar mensaje"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isLoading || isRecording}
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white disabled:opacity-50"
              >
                <ImagePlus className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                <span>Recibo</span>
              </button>

              <button
                type="button"
                disabled={isLoading || isRecording}
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" aria-hidden="true" />
                <span>PDF</span>
              </button>

              <button
                type="button"
                disabled={isLoading || isRecording}
                onClick={() => {
                  setQrCamError(null);
                  setIsQrScannerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white disabled:opacity-50"
              >
                <QrCode className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <span>Escanear QR</span>
              </button>

              <button
                type="button"
                disabled={isLoading}
                onClick={handleToggleRecording}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                  isRecording
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-700 dark:bg-rose-600/20 dark:text-rose-200'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" aria-hidden="true" />
                    <span>Detener</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Voz</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isLoading || isRecording}
                onClick={() => audioInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 dark:border-white/[0.08] dark:bg-[#121923] dark:text-slate-300 dark:hover:border-white/20 dark:hover:text-white disabled:opacity-50"
              >
                <FileAudio className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Audio</span>
              </button>
            </div>
          </form>
        </div>

        {/* QR Code Camera Scanner Overlay */}
        {isQrScannerOpen && (
          <div
            className="absolute inset-0 z-10 flex flex-col justify-between bg-slate-950/95 p-5 text-white"
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-scanner-title"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3
                  id="qr-scanner-title"
                  className="font-display text-base font-bold text-white"
                >
                  Escanear código QR
                </h3>
                <p className="text-xs text-slate-300">
                  Apunta al código QR de tu factura o comprobante de pago.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsQrScannerOpen(false)}
                aria-label="Cerrar escáner QR"
                className="rounded-lg border border-white/15 bg-white/10 p-2 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative my-4 aspect-square w-full overflow-hidden rounded-2xl border border-white/15 bg-black">
              <video
                ref={qrVideoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-10 rounded-2xl border-2 border-dashed border-violet-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" />
              {isStartingQrCam && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70">
                  <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
                  <p className="text-xs text-slate-200">Activando cámara...</p>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {qrCamError && (
                <p className="rounded-xl border border-amber-500/40 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
                  {qrCamError}
                </p>
              )}

              <button
                type="button"
                onClick={() => qrFallbackInputRef.current?.click()}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Upload className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Tomar foto / subir imagen del QR</span>
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
