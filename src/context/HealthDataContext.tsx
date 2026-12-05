/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * BAYX Health Monitor - Real-Time Health & IoT Data Context
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { VitalSigns, HealthAlert, PatientProfile } from '../types/health';
import { CareTask } from '../types/task';
import { HardwareDeviceStatus } from '../types/hardware';
import { apiService } from '../services/apiService';
import { soundService } from '../services/soundService';
import { notificationService } from '../services/notificationService';

interface HealthDataContextType {
  vitals: VitalSigns;
  cameraImage: string | null;
  patient: PatientProfile;
  device: HardwareDeviceStatus;
  history: VitalSigns[];
  alerts: HealthAlert[];
  tasks: CareTask[];
  isConnected: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  resolveAlert: (id: string, resolvedBy: string) => Promise<void>;
  createTask: (task: Partial<CareTask>) => Promise<void>;
  updateTask: (id: string, updates: Partial<CareTask>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  simulateEvent: (type: 'fall' | 'fever' | 'tachycardia' | 'low_o2' | 'smile' | 'reset', value?: number) => Promise<void>;
  refreshData: () => Promise<void>;
  activeAlertCount: number;
}

const DEFAULT_VITALS: VitalSigns = {
  deviceId: '',
  timestamp: '',
  heartRate: null,
  spO2: null,
  temperature: null,
  movementState: null,
  fallDetected: null,
  gestureDetected: null,
};

const DEFAULT_PATIENT: PatientProfile = {
  id: 'PAT-2026-01',
  name: 'Paciente Demo BAYX',
  age: 34,
  gender: 'Masculino',
  bloodType: 'O+',
  condition: 'Monitoreo Biométrico Continuo - Prototipo BAYX',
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

const DEFAULT_DEVICE: HardwareDeviceStatus = {
  deviceId: '',
  model: 'ESP32-S3-CAM V1.5 / GOOUUU',
  ipAddress: '',
  macAddress: '',
  status: 'OFFLINE',
  lastPing: '',
  firmwareVersion: 'No reportado',
  sensors: {
    max30102: null,
    mlx90614: null,
    mpu6050: null,
    ssd1306: null,
    camera: null,
    buzzer: null,
  },
};

const HealthDataContext = createContext<HealthDataContextType | undefined>(undefined);

export const HealthDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [vitals, setVitals] = useState<VitalSigns>(DEFAULT_VITALS);
  const [cameraImage, setCameraImage] = useState<string | null>(null);
  const [patient, setPatient] = useState<PatientProfile>(DEFAULT_PATIENT);
  const [device, setDevice] = useState<HardwareDeviceStatus>(DEFAULT_DEVICE);
  const [history, setHistory] = useState<VitalSigns[]>([]);
  const [alerts, setAlerts] = useState<HealthAlert[]>([]);
  const [tasks, setTasks] = useState<CareTask[]>([]);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => soundService.getIsMuted());

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    soundService.setMuted(nextMuted);
  };

  const refreshTelemetry = useCallback(async () => {
    try {
      const telemetry = await apiService.getLatestTelemetry();
      setVitals(telemetry.vitals);
      if (telemetry.cameraImage) setCameraImage(telemetry.cameraImage);
      setDevice(telemetry.device);
      setPatient(telemetry.patient);
      setIsConnected(true);
      setHistory((prev) => {
        if (!telemetry.vitals.timestamp || prev.some((reading) => reading.timestamp === telemetry.vitals.timestamp)) {
          return prev;
        }
        return [...prev, telemetry.vitals].slice(-100);
      });
    } catch (err) {
      setIsConnected(false);
      console.warn('No se pudo actualizar la telemetría:', err);
    }
  }, []);

  const refreshAdditionalData = useCallback(async () => {
    const [histData, tasksData, alertsData] = await Promise.all([
      apiService.getHistory(50).catch((err) => {
        console.warn('No se pudo actualizar el historial:', err);
        return null;
      }),
      apiService.getTasks().catch((err) => {
        console.warn('No se pudieron actualizar las tareas:', err);
        return null;
      }),
      apiService.getAlerts().catch((err) => {
        console.warn('No se pudieron actualizar las alertas:', err);
        return null;
      }),
    ]);

    if (histData?.history) {
      setHistory((prev) => {
        const merged = new Map<string, VitalSigns>();
        for (const reading of [...histData.history, ...prev]) {
          const key = reading.timestamp || `${reading.deviceId}:${merged.size}`;
          if (!merged.has(key)) merged.set(key, reading);
        }
        return [...merged.values()].slice(-100);
      });
    }
    if (tasksData?.tasks) setTasks(tasksData.tasks);
    if (alertsData?.alerts) setAlerts(alertsData.alerts);
  }, []);

  const refreshData = useCallback(
    () => Promise.all([refreshTelemetry(), refreshAdditionalData()]).then(() => undefined),
    [refreshTelemetry, refreshAdditionalData],
  );

  useEffect(() => {
    void refreshData();
    const telemetryInterval = window.setInterval(() => void refreshTelemetry(), 5000);
    const additionalDataInterval = window.setInterval(() => void refreshAdditionalData(), 15_000);
    return () => {
      window.clearInterval(telemetryInterval);
      window.clearInterval(additionalDataInterval);
      soundService.stopAlarm();
    };
  }, [refreshData, refreshTelemetry, refreshAdditionalData]);

  const resolveAlert = async (id: string, resolvedBy: string) => {
    try {
      await apiService.resolveAlert(id, resolvedBy);
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, resolved: true, resolvedAt: new Date().toISOString(), resolvedBy } : a))
      );
      soundService.stopAlarm();
    } catch {
      // Fallback local update
      setAlerts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, resolved: true, resolvedAt: new Date().toISOString(), resolvedBy } : a))
      );
      soundService.stopAlarm();
    }
  };

  const createTask = async (taskData: Partial<CareTask>) => {
    try {
      const res = await apiService.createTask(taskData);
      setTasks((prev) => [res.task, ...prev]);
    } catch {
      // Fallback local creation
      const localTask: CareTask = {
        id: `task-${Date.now()}`,
        title: taskData.title || 'Nueva Tarea',
        description: taskData.description || '',
        category: taskData.category || 'vital_check',
        priority: taskData.priority || 'medium',
        status: 'pending',
        scheduledTime: taskData.scheduledTime || '12:00',
        dueDate: taskData.dueDate || new Date().toISOString().split('T')[0],
        assignedRole: taskData.assignedRole || 'Cuidador',
        assignedToName: taskData.assignedToName || 'Personal de Turno',
        patientId: 'PAT-2026-01',
      };
      setTasks((prev) => [localTask, ...prev]);
    }
  };

  const updateTask = async (id: string, updates: Partial<CareTask>) => {
    try {
      await apiService.updateTask(id, updates);
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
    } catch {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
    }
  };

  const deleteTask = async (id: string) => {
    try {
      await apiService.deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch {
      setTasks((prev) => prev.filter((t) => t.id !== id));
    }
  };

  const simulateEvent = async (type: 'fall' | 'fever' | 'tachycardia' | 'low_o2' | 'smile' | 'reset', value?: number) => {
    try {
      await apiService.simulateEvent(type, value);
    } catch {
      console.warn('Simulation fallback');
    }
  };

  const activeAlertCount = alerts.filter((a) => !a.resolved).length;

  return (
    <HealthDataContext.Provider
      value={{
        vitals,
        cameraImage,
        patient,
        device,
        history,
        alerts,
        tasks,
        isConnected,
        isMuted,
        toggleMute,
        resolveAlert,
        createTask,
        updateTask,
        deleteTask,
        simulateEvent,
        refreshData,
        activeAlertCount,
      }}
    >
      {children}
    </HealthDataContext.Provider>
  );
};

export const useHealthData = (): HealthDataContextType => {
  const context = useContext(HealthDataContext);
  if (!context) {
    throw new Error('useHealthData debe usarse dentro de un HealthDataProvider');
  }
  return context;
};
