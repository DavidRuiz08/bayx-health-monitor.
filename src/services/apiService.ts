/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * BAYX Health Monitor - Frontend API Client
 */

import { VitalSigns, HealthAlert, PatientProfile } from '../types/health';
import { CareTask } from '../types/task';
import { HardwareDeviceStatus, Esp32Payload } from '../types/hardware';

const configuredApiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '');
export const API_BASE =
  configuredApiBase || (typeof window !== 'undefined' ? window.location.origin : '');

const DEFAULT_PATIENT: PatientProfile = {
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

export interface TelemetryResponse {
  vitals: VitalSigns;
  device: HardwareDeviceStatus;
  patient: PatientProfile;
  cameraImage: string | null;
}

const parseNumber = (...values: unknown[]): number | null => {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const isMovementState = (value: unknown): value is NonNullable<VitalSigns['movementState']> =>
  value === 'NORMAL - ACTIVIDAD LEVE' ||
  value === 'REPOSO' ||
  value === 'ACTIVIDAD MODERADA' ||
  value === 'MOVIMIENTO BRUSCO';

const parseBoolean = (value: unknown): boolean | null => {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return null;
};

export const apiService = {
  async getLatestTelemetry(): Promise<TelemetryResponse> {
    const res = await fetch(`${API_BASE}/api/iot/telemetry`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('Error al obtener telemetría');
    const payload = await res.json();
    const raw = payload.vitals ?? payload.data ?? payload;
    const timestampValue = raw.timestamp ?? raw.updatedAt ?? raw.updated_at;
    const timestamp = typeof timestampValue === 'string' ? timestampValue : '';
    const rawFallDetected = raw.fallDetected ?? raw.fall_detected;
    const rawMovementState = raw.movementState ?? raw.movement;
    const rawGesture = raw.gestureDetected ?? raw.gesture;
    const imageValue = raw.image ?? raw.cameraImage ?? raw.imageUrl ?? payload.image;
    const cameraImage = typeof imageValue === 'string' && imageValue.length > 0 ? imageValue : null;
    const sampleAge = timestamp ? Date.now() - Date.parse(timestamp) : Infinity;

    const vitals: VitalSigns = {
      deviceId: String(raw.deviceId ?? raw.device_id ?? ''),
      timestamp,
      heartRate: parseNumber(raw.heartRate, raw.bpm),
      spO2: parseNumber(raw.spO2, raw.spo2, raw.o2),
      temperature: parseNumber(raw.temperature, raw.tempCorp, raw.temp),
      movementState: isMovementState(rawMovementState) ? rawMovementState : null,
      fallDetected: parseBoolean(rawFallDetected),
      gestureDetected: typeof rawGesture === 'string' ? rawGesture : null,
      batteryLevel: parseNumber(raw.battery, raw.batteryLevel) ?? undefined,
      signalRssi: parseNumber(raw.rssi, raw.signalRssi) ?? undefined,
    };

    const reportedDevice = payload.device;
    const reportedSensors = reportedDevice?.sensors;
    const device: HardwareDeviceStatus = {
      deviceId: String(reportedDevice?.deviceId ?? vitals.deviceId),
      model: reportedDevice?.model ?? raw.model ?? 'ESP32-S3-CAM',
      ipAddress: reportedDevice?.ipAddress ?? raw.ipAddress ?? '',
      macAddress: reportedDevice?.macAddress ?? raw.macAddress ?? '',
      status: reportedDevice?.status ?? (sampleAge >= 0 && sampleAge <= 30_000 ? 'TRANSMITTING' : 'STANDBY'),
      lastPing: timestamp,
      firmwareVersion: reportedDevice?.firmwareVersion ?? raw.firmwareVersion ?? 'No reportado',
      sensors: {
        max30102: reportedSensors?.max30102 ?? (parseNumber(raw.heartRate, raw.bpm, raw.spO2, raw.spo2) !== null ? true : null),
        mlx90614: reportedSensors?.mlx90614 ?? (parseNumber(raw.temperature, raw.tempCorp, raw.temp) !== null ? true : null),
        mpu6050: reportedSensors?.mpu6050 ?? (
          raw.movementState != null || raw.movement != null || rawFallDetected != null ? true : null
        ),
        ssd1306: reportedSensors?.ssd1306 ?? null,
        camera: reportedSensors?.camera ?? (cameraImage ? true : null),
        buzzer: reportedSensors?.buzzer ?? null,
      },
    };
    const patient: PatientProfile = payload.patient ?? DEFAULT_PATIENT;

    return { vitals, device, patient, cameraImage };
  },

  async getHistory(limit: number = 100): Promise<{ count: number; history: VitalSigns[] }> {
    const res = await fetch(`${API_BASE}/api/iot/history?limit=${limit}`);
    if (!res.ok) throw new Error('Error al obtener historial');
    return res.json();
  },

  async postTelemetry(payload: Esp32Payload) {
    const res = await fetch(`${API_BASE}/api/iot/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Error al enviar telemetría');
    return res.json();
  },

  async simulateEvent(type: 'fall' | 'fever' | 'tachycardia' | 'low_o2' | 'smile' | 'reset', value?: number) {
    const res = await fetch(`${API_BASE}/api/iot/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, value }),
    });
    if (!res.ok) throw new Error('Error al simular evento');
    return res.json();
  },

  async getTasks(): Promise<{ tasks: CareTask[] }> {
    const res = await fetch(`${API_BASE}/api/tasks`);
    if (!res.ok) throw new Error('Error al obtener tareas');
    return res.json();
  },

  async createTask(taskData: Partial<CareTask>): Promise<{ success: boolean; task: CareTask }> {
    const res = await fetch(`${API_BASE}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(taskData),
    });
    if (!res.ok) throw new Error('Error al crear tarea');
    return res.json();
  },

  async updateTask(id: string, updates: Partial<CareTask>): Promise<{ success: boolean; task: CareTask }> {
    const res = await fetch(`${API_BASE}/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Error al actualizar tarea');
    return res.json();
  },

  async deleteTask(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/api/tasks/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Error al eliminar tarea');
    return res.json();
  },

  async getAlerts(): Promise<{ alerts: HealthAlert[] }> {
    const res = await fetch(`${API_BASE}/api/alerts`);
    if (!res.ok) throw new Error('Error al obtener alertas');
    return res.json();
  },

  async resolveAlert(id: string, resolvedBy: string): Promise<{ success: boolean; alert: HealthAlert }> {
    const res = await fetch(`${API_BASE}/api/alerts/${id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolvedBy }),
    });
    if (!res.ok) throw new Error('Error al resolver alerta');
    return res.json();
  },

  async getApiInfo(): Promise<unknown> {
    const res = await fetch(`${API_BASE}/api/info`);
    if (!res.ok) throw new Error('Error al obtener información de API');
    return res.json();
  },
};
