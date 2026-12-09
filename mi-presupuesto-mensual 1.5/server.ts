import 'dotenv/config';
import {
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
  type GenerateContentResponse,
  GoogleGenAI,
  type Part,
  Type,
} from '@google/genai';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Prioritized active models (zero deprecated 1.5/2.0 models)
const MODEL_CASCADE = [
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
] as const;

const VALID_EXPENSE_CATEGORIES = [
  'Alimentación',
  'Mercado y despensa',
  'Aseo y limpieza del hogar',
  'Servicios públicos',
  'Hogar y mantenimiento',
  'Salud y farmacia',
  'Educación e hijos',
  'Mascotas',
  'Transporte',
  'Ropa y compras personales',
  'Entretenimiento y ocio',
] as const;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/wave',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/x-m4a',
  'audio/m4a',
  'audio/flac',
]);

const ALLOWED_PDF_MIME_TYPES = new Set(['application/pdf']);

// Base64 max ~12 MB (~9 MB binary)
const MAX_BASE64_ATTACHMENT_LENGTH = 12 * 1024 * 1024;

const registerExpenseDeclaration: FunctionDeclaration = {
  name: 'registerExpense',
  description:
    'Registra un nuevo gasto financiero del usuario en el presupuesto del mes activo.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      amount: {
        type: Type.NUMBER,
        description:
          'Monto numérico positivo del gasto en pesos colombianos (COP), sin puntos ni símbolos. Ejemplo: 50000 o 500.',
      },
      date: {
        type: Type.STRING,
        description:
          'Fecha del gasto en formato estricto YYYY-MM-DD. Si el usuario dice "hoy", usa la fecha actual del contexto.',
      },
      description: {
        type: Type.STRING,
        description:
          'Descripción breve y clara del gasto realizado. Ejemplo: "Almuerzo", "Mercado semanal", "Pasaje en bus".',
      },
      category: {
        type: Type.STRING,
        description: `Categoría del gasto. Debe ser exactamente una de: ${VALID_EXPENSE_CATEGORIES.map(
          (c) => `"${c}"`
        ).join(', ')}.`,
      },
    },
    required: ['amount', 'date', 'description', 'category'],
  },
};

const updateExpenseDeclaration: FunctionDeclaration = {
  name: 'updateExpense',
  description:
    'Edita o actualiza un gasto existente del mes activo cuando el usuario pide cambiar su monto, descripción, categoría o fecha.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      expenseId: {
        type: Type.STRING,
        description:
          'ID exacto del gasto existente tomado de la lista de gastos del contexto actual.',
      },
      amount: {
        type: Type.NUMBER,
        description:
          'Nuevo monto positivo en COP si el usuario solicitó cambiarlo.',
      },
      date: {
        type: Type.STRING,
        description:
          'Nueva fecha en formato estricto YYYY-MM-DD si el usuario solicitó cambiarla.',
      },
      description: {
        type: Type.STRING,
        description:
          'Nueva descripción si el usuario solicitó cambiarla.',
      },
      category: {
        type: Type.STRING,
        description: `Nueva categoría si el usuario solicitó cambiarla. Opciones válidas: ${VALID_EXPENSE_CATEGORIES.map(
          (c) => `"${c}"`
        ).join(', ')}.`,
      },
    },
    required: ['expenseId'],
  },
};

const deleteExpenseDeclaration: FunctionDeclaration = {
  name: 'deleteExpense',
  description:
    'Elimina un gasto existente del mes activo cuando el usuario solicita borrarlo.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      expenseId: {
        type: Type.STRING,
        description:
          'ID exacto del gasto existente tomado de la lista de gastos del contexto actual.',
      },
      reason: {
        type: Type.STRING,
        description: 'Motivo breve de la eliminación solicitado por el usuario.',
      },
    },
    required: ['expenseId'],
  },
};

interface IncomingHistoryItem {
  role: 'user' | 'model';
  text: string;
}

interface AttachmentPayload {
  kind: 'image' | 'audio' | 'pdf';
  mimeType: string;
  data: string;
}

interface ContextExpenseSummary {
  id: string;
  date: string;
  description: string;
  category: string;
  amount: number;
}

interface BudgetContextPayload {
  userName?: string;
  monthLabel?: string;
  todayISO?: string;
  baseBudget?: number;
  totalIncome?: number;
  monthlyBudget?: number;
  totalSpent?: number;
  availableBalance?: number;
  spentPercentage?: number;
  expenses?: ContextExpenseSummary[];
}

interface ExtractedGeminiParts {
  text: string;
  functionCalls: FunctionCall[];
}

function extractPartsFromResponse(
  response: GenerateContentResponse
): ExtractedGeminiParts {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const textSegments: string[] = [];
  const functionCalls: FunctionCall[] = [];

  for (const part of parts) {
    if (typeof part.text === 'string' && part.text.trim().length > 0) {
      textSegments.push(part.text.trim());
    }
    if (part.functionCall) {
      functionCalls.push(part.functionCall);
    }
  }

  if (functionCalls.length === 0 && Array.isArray(response.functionCalls)) {
    functionCalls.push(...response.functionCalls);
  }

  return {
    text: textSegments.join('\n\n').trim(),
    functionCalls,
  };
}

function getHttpStatusFromError(err: unknown): number {
  if (typeof err === 'object' && err !== null) {
    const maybeStatus =
      (err as { status?: unknown }).status ??
      (err as { statusCode?: unknown }).statusCode ??
      (err as { code?: unknown }).code;

    if (typeof maybeStatus === 'number' && maybeStatus >= 400) {
      return maybeStatus;
    }
  }

  const message = err instanceof Error ? err.message : String(err);
  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(message)) return 429;
  if (/\b503\b|UNAVAILABLE|high demand|overloaded/i.test(message)) return 503;
  if (/\b404\b|NOT_FOUND|not found/i.test(message)) return 404;
  if (/\b401\b|\b403\b|PERMISSION_DENIED|API_KEY_INVALID/i.test(message))
    return 403;
  if (/\b400\b|INVALID_ARGUMENT/i.test(message)) return 400;

  return 500;
}

function extractReadableErrorMessage(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Error desconocido al consultar el asistente.';
  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: string };
      message?: string;
    };
    if (parsed?.error?.message) return parsed.error.message;
    if (parsed?.message) return parsed.message;
  } catch {
    // raw is already plain text
  }
  return raw;
}

function isCascadeRetriableStatus(status: number): boolean {
  return status === 429 || status === 503 || status === 404 || status >= 500;
}

function formatCOPServer(amount: number): string {
  const rounded = Math.abs(Math.round(amount));
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 ? '-' : ''}$${formatted} COP`;
}

function sanitizeUserName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Usuario';
  const cleaned = raw.replace(/[\r\n\t<>]/g, '').trim().slice(0, 40);
  return cleaned || 'Usuario';
}

function safeFiniteNumber(raw: unknown, fallback = 0): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

function sanitizeExpensesList(raw: unknown): ContextExpenseSummary[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is ContextExpenseSummary =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as ContextExpenseSummary).id === 'string' &&
        typeof (item as ContextExpenseSummary).description === 'string' &&
        typeof (item as ContextExpenseSummary).amount === 'number' &&
        Number.isFinite((item as ContextExpenseSummary).amount)
    )
    .slice(0, 100)
    .map((item) => ({
      id: item.id.slice(0, 128),
      date: typeof item.date === 'string' ? item.date.slice(0, 24) : '',
      description: item.description.replace(/[\r\n]/g, ' ').slice(0, 80),
      category:
        typeof item.category === 'string' ? item.category.slice(0, 40) : '',
      amount: Math.round(item.amount),
    }));
}

function buildSystemInstruction(context: BudgetContextPayload): string {
  const userName = sanitizeUserName(context.userName);
  const monthLabel =
    typeof context.monthLabel === 'string' && context.monthLabel.trim()
      ? context.monthLabel.trim().slice(0, 40)
      : 'Diciembre 2026';
  const todayISO =
    typeof context.todayISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(context.todayISO)
      ? context.todayISO
      : new Date().toISOString().slice(0, 10);
  const monthlyBudget = safeFiniteNumber(context.monthlyBudget, 0);
  const totalSpent = safeFiniteNumber(context.totalSpent, 0);
  const availableBalance = safeFiniteNumber(context.availableBalance, monthlyBudget);
  const spentPercentage = safeFiniteNumber(context.spentPercentage, 0);
  const expensesList = sanitizeExpensesList(context.expenses);

  const expensesText =
    expensesList.length > 0
      ? expensesList
          .map(
            (e) =>
              `  * id="${e.id}" | ${e.date} | ${e.category} | "${e.description}" | ${formatCOPServer(
                e.amount
              )}`
          )
          .join('\n')
      : '  * (No hay gastos registrados en este mes)';

  return [
    'Eres un asistente breve, amable y experto en finanzas personales integrado en la app "Mi Presupuesto Mensual" (Colombia, moneda COP).',
    `Contexto dinámico actual del usuario (${monthLabel}, fecha actual: ${todayISO}):`,
    `- Nombre del usuario: ${userName}`,
    `- Presupuesto disponible del mes: ${formatCOPServer(monthlyBudget)}`,
    `- Total gastado hasta ahora: ${formatCOPServer(totalSpent)} (${spentPercentage.toFixed(1)}% usado)`,
    `- Saldo disponible actual: ${formatCOPServer(availableBalance)}`,
    '- Gastos actuales del mes (para consultar, editar o eliminar):',
    expensesText,
    '',
    'Reglas de comportamiento:',
    '1. Sé conciso, cálido y claro (máximo 2-3 oraciones).',
    '2. Si el usuario menciona un gasto realizado (ej: "Gasté 500 en comida hoy", "Pagué 25000 de transporte"), llama inmediatamente a la función registerExpense con amount (número positivo), date (YYYY-MM-DD, usando la fecha actual si dice "hoy"), description y category.',
    `3. Asigna siempre category a una de estas opciones exactas: ${VALID_EXPENSE_CATEGORIES.join(', ')}.`,
    `4. Usa siempre la herramienta registerExpense para guardar datos confirmados. Al finalizar un registro, dirígete al usuario por su nombre (ej: "¡Listo, ${userName}! He guardado tu gasto...") y confirma los datos del gasto (monto en COP, categoría, descripción y fecha).`,
    '5. Si el usuario consulta si puede realizar una compra o pregunta por su presupuesto/saldo disponible, responde con exactitud comparando el gasto consultado con el saldo disponible actual en el contexto, sin inventar cifras.',
    '6. Gestión de gastos existentes (editar y eliminar):',
    '   - Si el usuario pide modificar, corregir o editar un gasto existente de la lista, identifica su `expenseId` exacto y llama a `updateExpense` con los campos a actualizar (amount, date, description y/o category).',
    '   - Si el usuario pide borrar o eliminar un gasto existente de la lista, identifica su `expenseId` exacto y llama a `deleteExpense`.',
    '   - Si hay ambigüedad (ej. varios gastos similares) o el gasto no existe en la lista, pregunta al usuario para aclarar antes de editar o eliminar. Nunca inventes un `expenseId`.',
    `   - Al completar una edición o eliminación, dirígete al usuario por su nombre (${userName}) confirmando exactamente el cambio realizado.`,
    '',
    'Reglas para Imagen (ticket, recibo, captura de compra o apunte de gasto):',
    '- Al recibir una imagen relacionada con un gasto, extrae únicamente lo que sea claramente legible: monto, fecha y descripción (y deduce la categoría más adecuada entre las válidas).',
    '- Si la imagen es borrosa o falta algún dato esencial (monto, fecha o descripción), pregunta al usuario para aclararlo ANTES de llamar a registerExpense. NO inventes datos ni supongas valores no visibles.',
    '- Si la imagen NO tiene nada que ver con gastos, compras, recibos o finanzas de Mi Presupuesto, indica amablemente que no puedes procesarla ni registrarla.',
    '',
    'Reglas para Audio (nota de voz):',
    '- Al recibir una nota de voz, transcríbela internamente (y menciona brevemente lo entendido) y extrae únicamente los datos realmente escuchados: monto, fecha y descripción (y la categoría más adecuada).',
    '- Si el audio está en silencio, solo contiene ruido, es inaudible o falta algún dato esencial (monto, fecha o descripción), NO llames a registerExpense; pide amablemente al usuario que repita la nota de voz o aclare los datos faltantes. JAMÁS inventes información ni ejemplos ficticios.',
    '- Si el audio NO tiene relación con gastos o finanzas de Mi Presupuesto, indica amablemente que no puedes procesarlo ni registrarlo.',
    '',
    'Reglas para PDF (factura electrónica, recibo, tirilla o extracto en PDF):',
    '- Al recibir un archivo PDF, analiza su contenido textual y visual para identificar si corresponde a un gasto, factura, recibo de compra o extracto financiero.',
    '- Extrae únicamente los datos claramente visibles: monto total, fecha y descripción del comercio o concepto (y deduce la categoría adecuada).',
    '- Si el documento contiene múltiples transacciones (por ejemplo un extracto bancario), resume los gastos encontrados y pregunta cuál desea registrar antes de llamar a registerExpense.',
    '- Si falta algún dato esencial o el PDF está ilegible, pregunta al usuario antes de registrar. Si el PDF NO trata sobre gastos o finanzas personales, indica amablemente que no puedes procesarlo ni registrarlo.',
    '',
    'Reglas para Código QR (datos decodificados de QR de factura electrónica, datáfono o pago):',
    '- Al recibir contenido decodificado de un código QR, analiza si contiene información de compra o factura (ej. CUFE, NIT, comercio, valor total, fecha o concepto).',
    '- Si el QR incluye claramente monto, descripción/comercio y fecha (o el usuario confirma), registra el gasto con registerExpense. Si el QR solo contiene una URL o texto sin monto o descripción claros, pregunta al usuario qué monto y concepto desea registrar; jamás inventes cifras.',
    '- Si el contenido del QR no tiene relación con gastos o finanzas de Mi Presupuesto, indícalo amablemente.',
  ].join('\n');
}

function buildSanitizedContents(
  history: IncomingHistoryItem[],
  userParts: Part[]
): Content[] {
  const contents: Content[] = [];
  for (const item of history) {
    if (contents.length === 0 && item.role !== 'user') {
      continue;
    }
    const prev = contents[contents.length - 1];
    if (prev && prev.role === item.role) {
      prev.parts?.push({ text: item.text });
    } else {
      contents.push({
        role: item.role,
        parts: [{ text: item.text }],
      });
    }
  }

  contents.push({
    role: 'user',
    parts: userParts,
  });

  return contents;
}

function validateAndNormalizeAttachment(
  raw: unknown
): { valid: true; attachment: AttachmentPayload } | { valid: false; error: string } {
  if (typeof raw !== 'object' || raw === null) {
    return { valid: false, error: 'Formato de archivo adjunto inválido.' };
  }

  const candidate = raw as {
    kind?: unknown;
    mimeType?: unknown;
    data?: unknown;
  };

  if (
    candidate.kind !== 'image' &&
    candidate.kind !== 'audio' &&
    candidate.kind !== 'pdf'
  ) {
    return {
      valid: false,
      error: 'Solo se admiten archivos de imagen, audio o PDF.',
    };
  }

  if (typeof candidate.mimeType !== 'string' || !candidate.mimeType.trim()) {
    return { valid: false, error: 'Tipo MIME del archivo no especificado.' };
  }

  const baseMime = candidate.mimeType.split(';')[0].trim().toLowerCase();
  const normalizedMime = baseMime === 'image/jpg' ? 'image/jpeg' : baseMime;

  if (
    candidate.kind === 'image' &&
    !ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)
  ) {
    return {
      valid: false,
      error: `Formato de imagen no compatible (${normalizedMime}). Usa JPG, PNG o WebP.`,
    };
  }

  if (
    candidate.kind === 'audio' &&
    !ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)
  ) {
    return {
      valid: false,
      error: `Formato de audio no compatible (${normalizedMime}). Usa WebM, MP3, WAV, OGG o M4A.`,
    };
  }

  if (
    candidate.kind === 'pdf' &&
    !ALLOWED_PDF_MIME_TYPES.has(normalizedMime)
  ) {
    return {
      valid: false,
      error: `Formato de documento no compatible (${normalizedMime}). Adjunta un archivo PDF válido.`,
    };
  }

  if (typeof candidate.data !== 'string' || candidate.data.trim().length < 8) {
    return { valid: false, error: 'El archivo adjunto está vacío o corrupto.' };
  }

  const cleanedBase64 = candidate.data.replace(/^data:[^;]+;base64,/, '').trim();
  if (cleanedBase64.length > MAX_BASE64_ATTACHMENT_LENGTH) {
    return {
      valid: false,
      error: 'El archivo adjunto supera el tamaño máximo permitido (9 MB).',
    };
  }

  return {
    valid: true,
    attachment: {
      kind: candidate.kind,
      mimeType: normalizedMime,
      data: cleanedBase64,
    },
  };
}

function isPlaceholderKey(value: string): boolean {
  return (
    !value ||
    value === 'MY_VITE_MI_API_KEY' ||
    value === 'MY_MI_API_KEY' ||
    value === 'MY_GEMINI_API_KEY'
  );
}

function isLikelyCompleteGoogleKey(value: string): boolean {
  return /^AIza[0-9A-Za-z_-]{25,}$/.test(value);
}

function resolveGeminiApiKeyCandidates(): string[] {
  const rawList: Array<unknown> = [
    import.meta.env?.VITE_MI_API_KEY,
    typeof process !== 'undefined' ? process.env.VITE_MI_API_KEY : undefined,
    typeof process !== 'undefined' ? process.env.MI_API_KEY : undefined,
    typeof process !== 'undefined' ? process.env.GEMINI_API_KEY : undefined,
  ];

  const distinct: string[] = [];
  for (const raw of rawList) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (isPlaceholderKey(trimmed)) continue;
    if (!distinct.includes(trimmed)) {
      distinct.push(trimmed);
    }
  }

  // Prefer complete AIza... keys (>= 29 chars) over truncated/malformed strings while preserving env priority
  const completeKeys = distinct.filter(isLikelyCompleteGoogleKey);
  const otherKeys = distinct.filter((k) => !isLikelyCompleteGoogleKey(k));
  return [...completeKeys, ...otherKeys];
}

function createGeminiClientForKey(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isInvalidApiKeyError(err: unknown): boolean {
  const msg = extractReadableErrorMessage(err);
  return /API_KEY_INVALID|API key not valid|invalid api key|API key expired/i.test(
    msg
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));
  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      next: NextFunction
    ) => {
      if (!err) {
        next();
        return;
      }
      const typedErr = err as { type?: string; status?: number };
      if (typedErr.type === 'entity.too.large' || typedErr.status === 413) {
        res.status(413).json({
          error: 'El archivo adjunto o solicitud supera el tamaño máximo permitido.',
          code: 'PAYLOAD_TOO_LARGE',
        });
        return;
      }
      if (
        err instanceof SyntaxError ||
        typedErr.type === 'entity.parse.failed' ||
        typedErr.status === 400
      ) {
        res.status(400).json({
          error: 'La solicitud contiene un JSON inválido.',
          code: 'INVALID_JSON',
        });
        return;
      }
      next(err);
    }
  );

  let cachedFirestoreStatus: { available: boolean; checkedAt: number } | null =
    null;

  app.get('/api/firebase/status', async (_req: Request, res: Response) => {
    const now = Date.now();
    if (cachedFirestoreStatus && now - cachedFirestoreStatus.checkedAt < 60_000) {
      res.json({ firestoreAvailable: cachedFirestoreStatus.available });
      return;
    }

    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) {
        cachedFirestoreStatus = { available: false, checkedAt: now };
        res.json({ firestoreAvailable: false });
        return;
      }
      const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      const projectId = (rawCfg.projectId || '').trim();
      const dbId = (rawCfg.firestoreDatabaseId || '(default)').trim();
      if (!projectId || projectId === 'remixed-project-id') {
        cachedFirestoreStatus = { available: false, checkedAt: now };
        res.json({ firestoreAvailable: false });
        return;
      }

      const probeUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbId)}/documents/test/connection`;

      const probeRes = await fetch(probeUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(3000),
      });

      // 200 (readable) or 403 (database exists, secured by rules) means Firestore is active.
      // 404 means the database does not exist.
      const available = probeRes.status === 200 || probeRes.status === 403;
      cachedFirestoreStatus = { available, checkedAt: now };
      res.json({ firestoreAvailable: available });
    } catch {
      cachedFirestoreStatus = { available: false, checkedAt: now };
      res.json({ firestoreAvailable: false });
    }
  });

  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    try {
      if (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body)) {
        res.status(400).json({
          error: 'El cuerpo de la solicitud debe ser un objeto JSON válido.',
          code: 'INVALID_PAYLOAD',
        });
        return;
      }

      const body = req.body as {
        message?: unknown;
        history?: unknown;
        budgetContext?: unknown;
        attachment?: unknown;
        qrPayload?: unknown;
      };

      const message =
        typeof body.message === 'string' ? body.message.trim() : '';

      const qrPayload =
        typeof body.qrPayload === 'string'
          ? body.qrPayload.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').trim().slice(0, 2000)
          : '';

      let validatedAttachment: AttachmentPayload | null = null;
      if (body.attachment !== undefined && body.attachment !== null) {
        const check = validateAndNormalizeAttachment(body.attachment);
        if (!check.valid) {
          res.status(400).json({
            error: check.error,
            code: 'INVALID_ATTACHMENT',
          });
          return;
        }
        validatedAttachment = check.attachment;
      }

      if (!message && !validatedAttachment && !qrPayload) {
        res.status(400).json({
          error: 'Envía un mensaje, imagen, audio, PDF o código QR.',
          code: 'INVALID_MESSAGE',
        });
        return;
      }

      if (message.length > 2000) {
        res.status(400).json({
          error: 'El mensaje excede el límite de 2000 caracteres.',
          code: 'MESSAGE_TOO_LONG',
        });
        return;
      }

      const apiKeyCandidates = resolveGeminiApiKeyCandidates();
      if (apiKeyCandidates.length === 0) {
        res.status(500).json({
          error:
            'Falta configurar la clave de la API (VITE_MI_API_KEY o MI_API_KEY) en las variables de entorno del servidor.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      const safeHistory: IncomingHistoryItem[] = Array.isArray(body.history)
        ? body.history
            .filter(
              (item): item is IncomingHistoryItem =>
                typeof item === 'object' &&
                item !== null &&
                (item.role === 'user' || item.role === 'model') &&
                typeof item.text === 'string' &&
                item.text.trim().length > 0
            )
            .slice(-12)
            .map((item) => ({
              role: item.role,
              text: item.text.trim().slice(0, 2000),
            }))
        : [];

      const budgetContext: BudgetContextPayload =
        typeof body.budgetContext === 'object' && body.budgetContext !== null
          ? (body.budgetContext as BudgetContextPayload)
          : {};

      const userName = sanitizeUserName(budgetContext.userName);

      const userParts: Part[] = [];
      if (validatedAttachment) {
        userParts.push({
          inlineData: {
            mimeType: validatedAttachment.mimeType,
            data: validatedAttachment.data,
          },
        });
      }

      const defaultAttachmentPrompt =
        validatedAttachment?.kind === 'image'
          ? 'Analiza esta imagen (ticket, recibo, captura o código QR). Si corresponde a un gasto y se ven claramente monto, fecha y descripción, regístralo; si falta algún dato o está borroso, pregúntame antes de guardar; si no trata sobre gastos o finanzas, indícamelo.'
          : validatedAttachment?.kind === 'audio'
            ? 'Escucha esta nota de voz. Si está en silencio, es inaudible o no contiene palabras claras sobre un gasto, dime que no se escuchó con claridad y NO inventes ni registres nada. Si escuchas claramente un gasto con monto, fecha y descripción, regístralo; si falta algún dato, pregúntame antes de guardar; si no trata sobre gastos o finanzas, indícamelo.'
            : validatedAttachment?.kind === 'pdf'
              ? 'Analiza este documento PDF (factura, recibo o extracto). Si corresponde a un gasto único y se ven claramente monto, fecha y descripción, regístralo; si tiene varios movimientos o falta algún dato, pregúntame antes de guardar; si no trata sobre gastos o finanzas, indícamelo.'
              : '';

      const basePromptText =
        message ||
        defaultAttachmentPrompt ||
        'Analiza el contenido del código QR escaneado para identificar si corresponde a un gasto.';

      const combinedText = qrPayload
        ? `${basePromptText}\n\n[Contenido decodificado del código QR escaneado]:\n${qrPayload}`
        : basePromptText;

      userParts.push({
        text: combinedText,
      });

      const contents = buildSanitizedContents(safeHistory, userParts);
      const systemInstruction = buildSystemInstruction(budgetContext);

      let lastError: unknown = null;
      let lastStatus = 500;
      const attempts: Array<{ model: string; status: number; message: string }> =
        [];

      const attemptModelWithClient = async (
        client: GoogleGenAI,
        modelName: string
      ) => {
        const response = await client.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
            tools: [
              {
                functionDeclarations: [
                  registerExpenseDeclaration,
                  updateExpenseDeclaration,
                  deleteExpenseDeclaration,
                ],
              },
            ],
          },
        });

        const extracted = extractPartsFromResponse(response);
        let replyText = extracted.text;

        if (extracted.functionCalls.length > 0 && !replyText) {
          const summaries: string[] = [];

          for (const fc of extracted.functionCalls) {
            const args = (fc.args ?? {}) as Record<string, unknown>;
            if (fc.name === 'registerExpense') {
              const amount = Number(args.amount ?? 0);
              const description =
                typeof args.description === 'string' ? args.description : 'Gasto';
              const category =
                typeof args.category === 'string'
                  ? args.category
                  : 'Alimentación';
              const date = typeof args.date === 'string' ? args.date : '';
              summaries.push(
                `"${description}" por ${formatCOPServer(amount)} en ${category}${
                  date ? ` (${date})` : ''
                }`
              );
            } else if (fc.name === 'updateExpense') {
              summaries.push('gasto actualizado');
            } else if (fc.name === 'deleteExpense') {
              summaries.push('gasto eliminado');
            }
          }

          if (summaries.length > 0) {
            replyText =
              summaries.length === 1 &&
              extracted.functionCalls[0]?.name === 'registerExpense'
                ? `¡Listo, ${userName}! He guardado tu gasto ${summaries[0]}.`
                : `¡Listo, ${userName}! Procesé ${summaries.length} cambios en tu presupuesto: ${summaries.join(
                    '; '
                  )}.`;
          }
        }

        return {
          text:
            replyText ||
            `Procesé tu solicitud, ${userName}. ¿En qué más te puedo ayudar con tu presupuesto?`,
          functionCalls: extracted.functionCalls,
          modelUsed: modelName,
        };
      };

      for (const candidateKey of apiKeyCandidates) {
        const ai = createGeminiClientForKey(candidateKey);
        const retriedCandidates: string[] = [];
        let keyRejected = false;

        for (const modelName of MODEL_CASCADE) {
          try {
            const result = await attemptModelWithClient(ai, modelName);
            res.json(result);
            return;
          } catch (err) {
            lastError = err;
            lastStatus = getHttpStatusFromError(err);
            const msg = extractReadableErrorMessage(err);
            attempts.push({ model: modelName, status: lastStatus, message: msg });

            if (isInvalidApiKeyError(err)) {
              keyRejected = true;
              break;
            }

            if (isCascadeRetriableStatus(lastStatus)) {
              if (lastStatus === 503) {
                retriedCandidates.push(modelName);
              }
              continue;
            }
            break;
          }
        }

        if (keyRejected) {
          continue;
        }

        if (lastStatus === 503 && retriedCandidates.length > 0) {
          await sleep(650);
          for (const modelName of retriedCandidates.slice(0, 2)) {
            try {
              const result = await attemptModelWithClient(ai, modelName);
              res.json(result);
              return;
            } catch (err) {
              lastError = err;
              lastStatus = getHttpStatusFromError(err);
              attempts.push({
                model: `${modelName}-retry`,
                status: lastStatus,
                message: extractReadableErrorMessage(err),
              });
            }
          }
        }

        break;
      }

      const invalidKeyFinal = isInvalidApiKeyError(lastError);
      const readableMessage = invalidKeyFinal
        ? 'La clave de API configurada (VITE_MI_API_KEY / MI_API_KEY) no es válida o está incompleta. Verifica que tenga el formato completo (ej. ~39 caracteres comenzando por AIza).'
        : extractReadableErrorMessage(lastError);

      res.status(lastStatus).json({
        error: readableMessage,
        status: lastStatus,
        attempts,
        code: invalidKeyFinal
          ? 'INVALID_API_KEY'
          : lastStatus === 429
            ? 'RESOURCE_EXHAUSTED'
            : lastStatus === 503
              ? 'UNAVAILABLE'
              : lastStatus === 404
                ? 'NOT_FOUND'
                : 'GEMINI_API_ERROR',
      });
    } catch (err) {
      const message = extractReadableErrorMessage(err);
      res.status(500).json({ error: message, code: 'INTERNAL_SERVER_ERROR' });
    }
  });

  app.post('/api/cards/scan', async (req: Request, res: Response) => {
    try {
      if (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body)) {
        res.status(400).json({
          error: 'El cuerpo de la solicitud debe ser un objeto JSON válido.',
          code: 'INVALID_PAYLOAD',
        });
        return;
      }

      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      const check = validateAndNormalizeAttachment({
        kind: 'image',
        mimeType: body.mimeType ?? 'image/jpeg',
        data: body.imageBase64,
      });

      if (!check.valid) {
        res.status(400).json({
          error: check.error,
          code: 'INVALID_CARD_IMAGE',
        });
        return;
      }

      const apiKeyCandidates = resolveGeminiApiKeyCandidates();
      if (apiKeyCandidates.length === 0) {
        res.status(500).json({
          error:
            'Falta configurar la clave de la API (VITE_MI_API_KEY o MI_API_KEY) en las variables de entorno del servidor.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      const validBrands = new Set([
        'Visa',
        'Mastercard',
        'American Express',
        'Diners',
        'Otra',
      ]);

      const scanPrompt = [
        'Analiza esta fotografía de una tarjeta de crédito o débito.',
        'REGLA ESTRICTA DE SEGURIDAD: NUNCA devuelvas el número completo de 16 dígitos ni el código CVV/CVC.',
        'Extrae únicamente: si parece una tarjeta bancaria real (`isCreditOrDebitCard`), el nombre del banco (`bankName`), la franquicia (`brand`: Visa, Mastercard, American Express, Diners u Otra), los ÚLTIMOS 4 dígitos visibles (`last4`, exactamente 4 dígitos o vacío si no se leen), el nombre del titular si es visible (`cardholderName`), la fecha de vencimiento en formato MM/AA si es visible (`expiryLabel`), un alias corto sugerido (`suggestedAlias`, ej. "Bancolombia Mastercard") y una nota breve (`confidenceNote`).',
        'Si algún campo no se ve claramente, déjalo como cadena vacía "". No inventes dígitos.',
      ].join(' ');

      let lastError: unknown = null;
      let lastStatus = 500;

      for (const candidateKey of apiKeyCandidates) {
        const ai = createGeminiClientForKey(candidateKey);
        let keyRejected = false;

        for (const modelName of MODEL_CASCADE) {
          try {
            const response = await ai.models.generateContent({
              model: modelName,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      inlineData: {
                        mimeType: check.attachment.mimeType,
                        data: check.attachment.data,
                      },
                    },
                    { text: scanPrompt },
                  ],
                },
              ],
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    isCreditOrDebitCard: { type: Type.BOOLEAN },
                    bankName: { type: Type.STRING },
                    brand: { type: Type.STRING },
                    last4: { type: Type.STRING },
                    cardholderName: { type: Type.STRING },
                    expiryLabel: { type: Type.STRING },
                    suggestedAlias: { type: Type.STRING },
                    confidenceNote: { type: Type.STRING },
                  },
                  required: [
                    'isCreditOrDebitCard',
                    'bankName',
                    'brand',
                    'last4',
                    'cardholderName',
                    'expiryLabel',
                    'suggestedAlias',
                    'confidenceNote',
                  ],
                },
              },
            });

            const rawText = (
              response.text ??
              response.candidates?.[0]?.content?.parts
                ?.map((p) => p.text ?? '')
                .join('') ??
              '{}'
            )
              .replace(/^```(?:json)?\s*/i, '')
              .replace(/```$/i, '')
              .trim();

            const parsed = JSON.parse(rawText || '{}') as Record<string, unknown>;
            const rawDigits = String(parsed.last4 ?? '').replace(/\D/g, '');
            const safeLast4 =
              rawDigits.length >= 4 ? rawDigits.slice(-4) : rawDigits;
            const rawBrand =
              typeof parsed.brand === 'string' ? parsed.brand.trim() : 'Otra';
            const safeBrand = validBrands.has(rawBrand) ? rawBrand : 'Otra';
            const rawExpiry =
              typeof parsed.expiryLabel === 'string'
                ? parsed.expiryLabel.trim()
                : '';
            const safeExpiry = /^(0[1-9]|1[0-2])\/\d{2}$/.test(rawExpiry)
              ? rawExpiry
              : '';

            res.json({
              isCreditOrDebitCard: Boolean(parsed.isCreditOrDebitCard),
              bankName:
                typeof parsed.bankName === 'string'
                  ? parsed.bankName.trim().slice(0, 60)
                  : '',
              brand: safeBrand,
              last4: safeLast4,
              cardholderName:
                typeof parsed.cardholderName === 'string'
                  ? parsed.cardholderName.trim().slice(0, 60)
                  : '',
              expiryLabel: safeExpiry,
              suggestedAlias:
                typeof parsed.suggestedAlias === 'string'
                  ? parsed.suggestedAlias.trim().slice(0, 60)
                  : '',
              confidenceNote:
                typeof parsed.confidenceNote === 'string'
                  ? parsed.confidenceNote.trim().slice(0, 160)
                  : '',
              modelUsed: modelName,
            });
            return;
          } catch (err) {
            lastError = err;
            lastStatus = getHttpStatusFromError(err);
            if (isInvalidApiKeyError(err)) {
              keyRejected = true;
              break;
            }
            if (isCascadeRetriableStatus(lastStatus)) {
              continue;
            }
            break;
          }
        }

        if (keyRejected) {
          continue;
        }
        break;
      }

      const invalidKeyFinal = isInvalidApiKeyError(lastError);
      res.status(lastStatus).json({
        error: invalidKeyFinal
          ? 'La clave de API configurada (VITE_MI_API_KEY / MI_API_KEY) no es válida o está incompleta. Verifica que tenga el formato completo (ej. ~39 caracteres comenzando por AIza).'
          : extractReadableErrorMessage(lastError),
        status: lastStatus,
        code: invalidKeyFinal ? 'INVALID_API_KEY' : 'CARD_SCAN_ERROR',
      });
    } catch (err) {
      res.status(500).json({
        error: extractReadableErrorMessage(err),
        code: 'INTERNAL_SERVER_ERROR',
      });
    }
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      error: 'Ruta de API no encontrada.',
      code: 'API_ROUTE_NOT_FOUND',
    });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Mi Presupuesto Mensual] Servidor escuchando en http://0.0.0.0:${PORT}`
    );
  });
}

startServer();
