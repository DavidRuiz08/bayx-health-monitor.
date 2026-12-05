interface QueryResult<T> {
  results: T[];
}

interface QueryStatement {
  bind(...values: unknown[]): QueryStatement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<QueryResult<T>>;
  run(): Promise<unknown>;
}

interface QueryDatabase {
  prepare(query: string): QueryStatement;
}

export class DatabaseConfigurationError extends Error {}

interface Env {
  DB: QueryDatabase;
  APP_PASSWORD?: string;
  SESSION_SECRET?: string;
  DEVICE_TOKEN?: string;
}

interface ApiContext {
  request: Request;
  env: Env;
}

interface TelemetryRow {
  id: number;
  device_id: string;
  timestamp: string;
  heart_rate: number | null;
  spo2: number | null;
  temperature: number | null;
  movement_state: string | null;
  fall_detected: number | null;
  gesture_detected: string | null;
  battery_level: number | null;
  signal_rssi: number | null;
  image: string | null;
}

interface TaskRow {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  scheduled_time: string;
  due_date: string;
  assigned_role: string;
  assigned_to_name: string;
  patient_id: string;
  completed_at: string | null;
  completed_by: string | null;
  notes: string;
}

interface AlertRow {
  id: string;
  timestamp: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  metric_value: string | null;
  resolved: number;
  resolved_at: string | null;
  resolved_by: string | null;
}

const SESSION_COOKIE = 'bayx_session';
const SESSION_DURATION_SECONDS = 12 * 60 * 60;
const MAX_IMAGE_LENGTH = 1_500_000;

const patient = {
  id: 'PAT-2026-01',
  name: 'Paciente Demo BAYX',
  age: 34,
  gender: 'Masculino',
  bloodType: 'O+',
  condition: 'Monitoreo Biométrico Continuo',
  roomOrBed: 'Habitación 302',
  emergencyContact: {
    name: 'Contacto de Emergencia',
    relationship: 'Familiar / Cuidador',
    phone: '+57 300 000 0000',
  },
  assignedPhysician: 'Dra. Sofia Romero (Cardiología / Telemedicina)',
  thresholds: {
    minHeartRate: 55,
    maxHeartRate: 115,
    minSpO2: 92,
    maxTemperature: 37.8,
  },
};

const json = (data: unknown, status = 200, extraHeaders: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...Object.fromEntries(new Headers(extraHeaders)) },
  });

const user = {
  id: 'clinician',
  name: 'Usuario autorizado',
  email: 'clinico@bayx.local',
  role: 'Médico',
  institution: 'BAYX Health Monitor',
};

const encodeBase64Url = (bytes: Uint8Array) => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const constantTimeEqual = (left: string, right: string) => {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
};

const signSession = async (expiresAt: string, secret: string) => {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(expiresAt));
  return encodeBase64Url(new Uint8Array(signature));
};

const getCookie = (request: Request, name: string) =>
  request.headers
    .get('Cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);

const hasValidSession = async (request: Request, secret?: string) => {
  if (!secret) return false;
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return false;
  const separator = token.indexOf('.');
  if (separator < 1) return false;
  const expiresAt = token.slice(0, separator);
  if (!/^\d+$/.test(expiresAt) || Number(expiresAt) <= Math.floor(Date.now() / 1000)) return false;
  const expected = await signSession(expiresAt, secret);
  return constantTimeEqual(token.slice(separator + 1), expected);
};

const parseNumber = (...values: unknown[]): number | null => {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const parseBoolean = (value: unknown): boolean | null => {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return null;
};

const parseBody = async (request: Request): Promise<Record<string, unknown>> => {
  const body: unknown = await request.json();
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new TypeError('El cuerpo debe ser un objeto JSON.');
  }
  return body as Record<string, unknown>;
};

const toVitals = (row: TelemetryRow | null, includeImage = false) => {
  if (!row) {
    return {
      deviceId: '',
      timestamp: '',
      heartRate: null,
      spO2: null,
      temperature: null,
      movementState: null,
      fallDetected: null,
      gestureDetected: null,
      batteryLevel: null,
      signalRssi: null,
    };
  }
  return {
    deviceId: row.device_id,
    timestamp: row.timestamp,
    heartRate: row.heart_rate,
    spO2: row.spo2,
    temperature: row.temperature,
    movementState: row.movement_state,
    fallDetected: row.fall_detected === null ? null : row.fall_detected === 1,
    gestureDetected: row.gesture_detected,
    batteryLevel: row.battery_level,
    signalRssi: row.signal_rssi,
    ...(includeImage ? { image: row.image } : {}),
  };
};

const toTask = (row: TaskRow) => ({
  id: row.id,
  title: row.title,
  description: row.description,
  category: row.category,
  priority: row.priority,
  status: row.status,
  scheduledTime: row.scheduled_time,
  dueDate: row.due_date,
  assignedRole: row.assigned_role,
  assignedToName: row.assigned_to_name,
  patientId: row.patient_id,
  completedAt: row.completed_at ?? undefined,
  completedBy: row.completed_by ?? undefined,
  notes: row.notes,
});

const toAlert = (row: AlertRow) => ({
  id: row.id,
  timestamp: row.timestamp,
  type: row.type,
  severity: row.severity,
  title: row.title,
  message: row.message,
  metricValue: row.metric_value ?? undefined,
  resolved: row.resolved === 1,
  resolvedAt: row.resolved_at ?? undefined,
  resolvedBy: row.resolved_by ?? undefined,
});

const getLatest = (db: QueryDatabase) =>
  db.prepare('SELECT * FROM telemetry ORDER BY id DESC LIMIT 1').first<TelemetryRow>();

const createAlerts = async (db: QueryDatabase, reading: TelemetryRow) => {
  const candidates: Array<Omit<AlertRow, 'resolved' | 'resolved_at' | 'resolved_by'>> = [];
  if (reading.fall_detected === 1) {
    candidates.push({
      id: `alert-fall-${crypto.randomUUID()}`,
      timestamp: reading.timestamp,
      type: 'FALL_DETECTED',
      severity: 'critical',
      title: 'Caída detectada',
      message: 'El MPU6050 reportó un posible impacto. Verifique al paciente.',
      metric_value: 'Movimiento brusco',
    });
  }
  if (reading.heart_rate !== null && reading.heart_rate > patient.thresholds.maxHeartRate) {
    candidates.push({
      id: `alert-hr-${crypto.randomUUID()}`,
      timestamp: reading.timestamp,
      type: 'ARRHYTHMIA_TACHYCARDIA',
      severity: 'warning',
      title: 'Frecuencia cardíaca fuera de rango',
      message: `Lectura recibida: ${reading.heart_rate} BPM.`,
      metric_value: `${reading.heart_rate} BPM`,
    });
  }
  if (reading.heart_rate !== null && reading.heart_rate < patient.thresholds.minHeartRate) {
    candidates.push({
      id: `alert-hr-low-${crypto.randomUUID()}`,
      timestamp: reading.timestamp,
      type: 'ARRHYTHMIA_TACHYCARDIA',
      severity: 'warning',
      title: 'Frecuencia cardíaca por debajo del umbral',
      message: `Lectura recibida: ${reading.heart_rate} BPM.`,
      metric_value: `${reading.heart_rate} BPM`,
    });
  }
  if (reading.temperature !== null && reading.temperature >= patient.thresholds.maxTemperature) {
    candidates.push({
      id: `alert-fever-${crypto.randomUUID()}`,
      timestamp: reading.timestamp,
      type: 'HIGH_FEVER',
      severity: 'warning',
      title: 'Temperatura por encima del umbral configurado',
      message: `Lectura recibida: ${reading.temperature} °C.`,
      metric_value: `${reading.temperature} °C`,
    });
  }
  if (reading.spo2 !== null && reading.spo2 < patient.thresholds.minSpO2 && reading.spo2 > 50) {
    candidates.push({
      id: `alert-spo2-${crypto.randomUUID()}`,
      timestamp: reading.timestamp,
      type: 'LOW_SPO2',
      severity: 'critical',
      title: 'SpO₂ por debajo del umbral configurado',
      message: `Lectura recibida: ${reading.spo2}%.`,
      metric_value: `${reading.spo2}%`,
    });
  }
  if (reading.gesture_detected?.toLowerCase().includes('emergency')) {
    candidates.push({
      id: `alert-gesture-${crypto.randomUUID()}`,
      timestamp: reading.timestamp,
      type: 'EMERGENCY_GESTURE',
      severity: 'critical',
      title: 'Gesto de emergencia reportado',
      message: `La ESP32 reportó: ${reading.gesture_detected}.`,
      metric_value: reading.gesture_detected,
    });
  }

  for (const alert of candidates) {
    const active = await db
      .prepare('SELECT id FROM alerts WHERE type = ? AND resolved = 0 LIMIT 1')
      .bind(alert.type)
      .first<{ id: string }>();
    if (!active) {
      await db
        .prepare(
          `INSERT INTO alerts (id, timestamp, type, severity, title, message, metric_value, resolved)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
        )
        .bind(alert.id, alert.timestamp, alert.type, alert.severity, alert.title, alert.message, alert.metric_value)
        .run();
    }
  }
};

const saveTelemetry = async (db: QueryDatabase, body: Record<string, unknown>) => {
  const previous = await getLatest(db);
  const deviceId = String(body.deviceId ?? body.device_id ?? previous?.device_id ?? 'ESP32-S3-CAM-BAYX');
  const incomingImage = body.image ?? body.cameraImage ?? body.imageUrl;
  if (typeof incomingImage === 'string' && incomingImage.length > MAX_IMAGE_LENGTH) {
    throw new RangeError('La imagen supera el tamaño máximo permitido.');
  }
  const row: TelemetryRow = {
    id: 0,
    device_id: deviceId,
    timestamp: new Date().toISOString(),
    heart_rate: parseNumber(body.heartRate, body.bpm) ?? previous?.heart_rate ?? null,
    spo2: parseNumber(body.spO2, body.spo2, body.o2) ?? previous?.spo2 ?? null,
    temperature: parseNumber(body.temperature, body.tempCorp, body.temp) ?? previous?.temperature ?? null,
    movement_state: typeof (body.movementState ?? body.movement) === 'string'
      ? String(body.movementState ?? body.movement)
      : previous?.movement_state ?? null,
    fall_detected: parseBoolean(body.fallDetected ?? body.fall_detected) === null
      ? previous?.fall_detected ?? null
      : Number(parseBoolean(body.fallDetected ?? body.fall_detected)),
    gesture_detected: typeof (body.gesture ?? body.gestureDetected) === 'string'
      ? String(body.gesture ?? body.gestureDetected)
      : previous?.gesture_detected ?? null,
    battery_level: parseNumber(body.battery, body.batteryLevel) ?? previous?.battery_level ?? null,
    signal_rssi: parseNumber(body.rssi, body.signalRssi) ?? previous?.signal_rssi ?? null,
    image: typeof incomingImage === 'string' ? incomingImage : previous?.image ?? null,
  };

  const result = await db
    .prepare(
      `INSERT INTO telemetry
       (device_id, timestamp, heart_rate, spo2, temperature, movement_state, fall_detected, gesture_detected, battery_level, signal_rssi, image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      row.device_id,
      row.timestamp,
      row.heart_rate,
      row.spo2,
      row.temperature,
      row.movement_state,
      row.fall_detected,
      row.gesture_detected,
      row.battery_level,
      row.signal_rssi,
      row.image,
    )
    .run();
  row.id = Number((result as { meta?: { last_row_id?: number } }).meta?.last_row_id ?? 0);
  if (row.id % 100 === 0) {
    await db.prepare('DELETE FROM telemetry WHERE id NOT IN (SELECT id FROM telemetry ORDER BY id DESC LIMIT 500)').run();
  }
  await createAlerts(db, row);
  return row;
};

const buildDevice = (row: TelemetryRow | null) => {
  const age = row ? Date.now() - Date.parse(row.timestamp) : Number.POSITIVE_INFINITY;
  return {
    deviceId: row?.device_id ?? '',
    model: 'ESP32-S3-CAM',
    ipAddress: '',
    macAddress: '',
    status: !row ? 'OFFLINE' : age >= 0 && age <= 30_000 ? 'TRANSMITTING' : 'STANDBY',
    lastPing: row?.timestamp ?? '',
    firmwareVersion: 'No reportado',
    sensors: {
      max30102: row?.heart_rate !== null && row?.heart_rate !== undefined ? true : row?.spo2 !== null && row?.spo2 !== undefined ? true : null,
      mlx90614: row?.temperature !== null && row?.temperature !== undefined ? true : null,
      mpu6050: row?.fall_detected !== null && row?.fall_detected !== undefined ? true : row?.movement_state ? true : null,
      ssd1306: null,
      camera: row?.image ? true : null,
      buzzer: null,
    },
  };
};

const getTasks = async (db: QueryDatabase) => {
  const { results } = await db.prepare('SELECT * FROM tasks ORDER BY due_date, scheduled_time').all<TaskRow>();
  return results.map(toTask);
};

const getAlerts = async (db: QueryDatabase) => {
  const { results } = await db.prepare('SELECT * FROM alerts ORDER BY timestamp DESC').all<AlertRow>();
  return results.map(toAlert);
};

const createTask = async (db: QueryDatabase, body: Record<string, unknown>) => {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) return null;
  const task = {
    id: `task-${crypto.randomUUID()}`,
    title,
    description: typeof body.description === 'string' ? body.description : '',
    category: typeof body.category === 'string' ? body.category : 'vital_check',
    priority: typeof body.priority === 'string' ? body.priority : 'medium',
    status: 'pending',
    scheduledTime: typeof body.scheduledTime === 'string' ? body.scheduledTime : '12:00',
    dueDate: typeof body.dueDate === 'string' ? body.dueDate : new Date().toISOString().slice(0, 10),
    assignedRole: typeof body.assignedRole === 'string' ? body.assignedRole : 'Cuidador',
    assignedToName: typeof body.assignedToName === 'string' ? body.assignedToName : 'Personal de Turno',
    patientId: 'PAT-2026-01',
    notes: typeof body.notes === 'string' ? body.notes : '',
  };
  await db
    .prepare(
      `INSERT INTO tasks
       (id, title, description, category, priority, status, scheduled_time, due_date, assigned_role, assigned_to_name, patient_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      task.id,
      task.title,
      task.description,
      task.category,
      task.priority,
      task.status,
      task.scheduledTime,
      task.dueDate,
      task.assignedRole,
      task.assignedToName,
      task.patientId,
      task.notes,
    )
    .run();
  return task;
};

export const handleApiRequest = async ({ request, env }: ApiContext): Promise<Response> => {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Device-Token',
      },
    });
  }

  try {
    if (path === '/api/health' && method === 'GET') {
      if (!env.APP_PASSWORD || !env.SESSION_SECRET || !env.DEVICE_TOKEN) {
        return json({ status: 'unavailable' }, 503);
      }
      try {
        await env.DB.prepare('SELECT 1 FROM telemetry, tasks, alerts LIMIT 0').all();
      } catch (error) {
        console.error('Health check dependency check failed:', error);
        return json({ status: 'unavailable' }, 503);
      }
      return json({ status: 'ok' });
    }

    if (path === '/api/auth/login' && method === 'POST') {
      if (!env.APP_PASSWORD || !env.SESSION_SECRET) {
        return json({ error: 'El acceso privado todavía no está configurado.' }, 503);
      }
      const body = await parseBody(request);
      if (typeof body.password !== 'string' || !constantTimeEqual(body.password, env.APP_PASSWORD)) {
        return json({ error: 'Contraseña incorrecta.' }, 401);
      }
      const expiresAt = String(Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS);
      const signature = await signSession(expiresAt, env.SESSION_SECRET);
      return json(
        { success: true, user },
        200,
        {
          'Set-Cookie': `${SESSION_COOKIE}=${expiresAt}.${signature}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_DURATION_SECONDS}`,
        },
      );
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      return json(
        { success: true },
        200,
        { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0` },
      );
    }

    if (path === '/api/auth/session' && method === 'GET') {
      if (!(await hasValidSession(request, env.SESSION_SECRET))) return json({ error: 'Inicia sesión.' }, 401);
      return json({ user });
    }

    if (path === '/api/iot/telemetry' && method === 'POST') {
      const deviceAuthorized = Boolean(
        env.DEVICE_TOKEN &&
          constantTimeEqual(request.headers.get('X-Device-Token') ?? '', env.DEVICE_TOKEN),
      );
      const userAuthorized = await hasValidSession(request, env.SESSION_SECRET);
      if (!deviceAuthorized && !userAuthorized) {
        return json(
          { error: env.DEVICE_TOKEN ? 'Dispositivo no autorizado.' : 'La autenticación del dispositivo no está configurada.' },
          env.DEVICE_TOKEN ? 401 : 503,
        );
      }
      const body = await parseBody(request);
      if (body.image !== undefined && typeof body.image !== 'string') {
        return json({ error: 'El campo image debe ser una cadena.' }, 400);
      }
      const reading = await saveTelemetry(env.DB, body);
      return json({
        success: true,
        timestamp: reading.timestamp,
        processed: {
          heartRate: reading.heart_rate,
          spO2: reading.spo2,
          temperature: reading.temperature,
        },
      });
    }

    if (!(await hasValidSession(request, env.SESSION_SECRET))) {
      return json({ error: 'Inicia sesión para consultar la información privada.' }, 401);
    }

    if ((path === '/api/iot/telemetry' || path === '/api/iot/telemetry/latest') && method === 'GET') {
      const latest = await getLatest(env.DB);
      return json({
        vitals: toVitals(latest, true),
        device: buildDevice(latest),
        patient,
      });
    }

    if (path === '/api/iot/history' && method === 'GET') {
      const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit')) || 100));
      const { results } = await env.DB
        .prepare('SELECT * FROM telemetry ORDER BY id DESC LIMIT ?')
        .bind(limit)
        .all<TelemetryRow>();
      const history = results.reverse().map((row) => toVitals(row));
      return json({ count: history.length, history });
    }

    if (path === '/api/tasks' && method === 'GET') return json({ tasks: await getTasks(env.DB) });
    if (path === '/api/tasks' && method === 'POST') {
      const task = await createTask(env.DB, await parseBody(request));
      return task ? json({ success: true, task }, 201) : json({ error: 'El título de la tarea es requerido.' }, 400);
    }

    const taskMatch = path.match(/^\/api\/tasks\/([^/]+)$/);
    if (taskMatch && method === 'PATCH') {
      const id = decodeURIComponent(taskMatch[1]);
      const existing = await env.DB.prepare('SELECT * FROM tasks WHERE id = ?').bind(id).first<TaskRow>();
      if (!existing) return json({ error: 'Tarea no encontrada.' }, 404);
      const body = await parseBody(request);
      const current = toTask(existing);
      const updated = { ...current, ...body } as ReturnType<typeof toTask>;
      if (updated.status === 'completed' && !existing.completed_at) {
        updated.completedAt = new Date().toISOString();
      } else if (updated.status !== 'completed') {
        updated.completedAt = undefined;
        updated.completedBy = undefined;
      }
      await env.DB
        .prepare(
          `UPDATE tasks SET title = ?, description = ?, category = ?, priority = ?, status = ?, scheduled_time = ?,
           due_date = ?, assigned_role = ?, assigned_to_name = ?, completed_at = ?, completed_by = ?, notes = ? WHERE id = ?`,
        )
        .bind(
          updated.title,
          updated.description,
          updated.category,
          updated.priority,
          updated.status,
          updated.scheduledTime,
          updated.dueDate,
          updated.assignedRole,
          updated.assignedToName,
          updated.completedAt ?? null,
          updated.completedBy ?? null,
          updated.notes ?? '',
          id,
        )
        .run();
      return json({ success: true, task: updated });
    }
    if (taskMatch && method === 'DELETE') {
      await env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(decodeURIComponent(taskMatch[1])).run();
      return json({ success: true });
    }

    if (path === '/api/alerts' && method === 'GET') return json({ alerts: await getAlerts(env.DB) });
    const resolveMatch = path.match(/^\/api\/alerts\/([^/]+)\/resolve$/);
    if (resolveMatch && method === 'POST') {
      const id = decodeURIComponent(resolveMatch[1]);
      const alert = await env.DB.prepare('SELECT * FROM alerts WHERE id = ?').bind(id).first<AlertRow>();
      if (!alert) return json({ error: 'Alerta no encontrada.' }, 404);
      const body = await parseBody(request);
      const resolvedBy = typeof body.resolvedBy === 'string' ? body.resolvedBy : 'Usuario';
      const resolvedAt = new Date().toISOString();
      await env.DB
        .prepare('UPDATE alerts SET resolved = 1, resolved_at = ?, resolved_by = ? WHERE id = ?')
        .bind(resolvedAt, resolvedBy, id)
        .run();
      return json({ success: true, alert: { ...toAlert(alert), resolved: true, resolvedAt, resolvedBy } });
    }

    if (path === '/api/iot/simulate' && method === 'POST') {
      const current = await getLatest(env.DB);
      if (!current) return json({ error: 'Aún no hay telemetría para simular.' }, 409);
      const body = await parseBody(request);
      const next = { ...toVitals(current), image: current.image };
      switch (body.type) {
        case 'fall':
          next.fallDetected = true;
          next.movementState = 'MOVIMIENTO BRUSCO';
          break;
        case 'fever':
          next.temperature = parseNumber(body.value) ?? 38.6;
          break;
        case 'tachycardia':
          next.heartRate = parseNumber(body.value) ?? 128;
          break;
        case 'low_o2':
          next.spO2 = parseNumber(body.value) ?? 89;
          break;
        case 'smile':
          next.gestureDetected = 'GESTURE: SMILE (DETECTED)';
          break;
        case 'reset':
          next.fallDetected = false;
          next.movementState = 'NORMAL - ACTIVIDAD LEVE';
          break;
        default:
          return json({ error: 'Tipo de simulación no válido.' }, 400);
      }
      const reading = await saveTelemetry(env.DB, next);
      return json({ success: true, vitals: toVitals(reading), alert: null });
    }

    if (path === '/api/info' && method === 'GET') {
      return json({
        app: 'BAYX Health Monitor API',
        version: '3.0.0',
        endpoints: {
          postTelemetry: '/api/iot/telemetry',
          getLatest: '/api/iot/telemetry',
          getHistory: '/api/iot/history',
          tasks: '/api/tasks',
          alerts: '/api/alerts',
        },
      });
    }

    return json({ error: 'Ruta no encontrada.' }, 404);
  } catch (error) {
    console.error('API request failed:', error);
    if (error instanceof DatabaseConfigurationError) {
      return json({ error: 'La base de datos no está configurada en Vercel.' }, 503);
    }
    if (error instanceof RangeError) return json({ error: error.message }, 413);
    if (error instanceof TypeError) return json({ error: error.message }, 400);
    return json({ error: 'Error interno procesando la solicitud.' }, 500);
  }
};
