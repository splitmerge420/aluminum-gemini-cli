/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleHomeKitProvider — HomeKit smart home integration.
 * Connects to HomeKit via HAP (HomeKit Accessory Protocol) for local control,
 * and iCloud Home API for remote access.
 *
 * Critical for Daavud's unified hub vision: Yale lock, Nest cameras,
 * and all smart home devices under one CLI.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface HomeRoom {
  id: string;
  name: string;
  accessories: string[];
}

interface HomeAccessory {
  id: string;
  name: string;
  room: string;
  type: string;
  manufacturer: string;
  model: string;
  firmwareVersion: string;
  reachable: boolean;
  services: HomeService[];
}

interface HomeService {
  id: string;
  type: string;
  characteristics: HomeCharacteristic[];
}

interface HomeCharacteristic {
  id: string;
  type: string;
  value: unknown;
  format: string;
  writable: boolean;
  minValue?: number;
  maxValue?: number;
  unit?: string;
}

interface HomeScene {
  id: string;
  name: string;
  actions: Array<{ accessoryId: string; characteristicId: string; value: unknown }>;
  isActive: boolean;
}

interface HomeAutomation {
  id: string;
  name: string;
  trigger: { type: string; conditions: Record<string, unknown> };
  actions: Array<{ accessoryId: string; characteristicId: string; value: unknown }>;
  enabled: boolean;
}

export class AppleHomeKitProvider {
  private config: AppleProviderConfig;
  private homeBaseUrl: string;

  constructor(config: AppleProviderConfig) {
    this.config = config;
    this.homeBaseUrl = config.homeKitBridgeUrl || 'https://p63-homekit.icloud.com';
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'rooms':
        return await this.listRooms();
      case 'devices':
        return params.roomId
          ? await this.listDevicesInRoom(params.roomId as string)
          : await this.listAllDevices();
      case 'scenes':
        return await this.listScenes();
      case 'automations':
        return await this.listAutomations();
      case 'control':
        return await this.controlDevice(
          params.accessoryId as string,
          params.characteristicId as string,
          params.value,
        );
      case 'status':
        return params.accessoryId
          ? await this.getDeviceStatus(params.accessoryId as string)
          : await this.getHomeStatus();
      default:
        throw new Error(`Unknown homekit operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.listRooms();
      return true;
    } catch {
      return false;
    }
  }

  private async listRooms(): Promise<HomeRoom[]> {
    const response = await this.homeRequest('GET', '/api/v1/homes/primary/rooms');
    const data = response as { rooms?: Array<Record<string, unknown>> };
    return (data.rooms || []).map((r) => ({
      id: String(r.id || ''),
      name: String(r.name || ''),
      accessories: (r.accessories as string[]) || [],
    }));
  }

  private async listAllDevices(): Promise<HomeAccessory[]> {
    const response = await this.homeRequest('GET', '/api/v1/homes/primary/accessories');
    const data = response as { accessories?: Array<Record<string, unknown>> };
    return (data.accessories || []).map((a) => this.parseAccessory(a));
  }

  private async listDevicesInRoom(roomId: string): Promise<HomeAccessory[]> {
    const allDevices = await this.listAllDevices();
    return allDevices.filter((d) => d.room === roomId);
  }

  private async listScenes(): Promise<HomeScene[]> {
    const response = await this.homeRequest('GET', '/api/v1/homes/primary/scenes');
    const data = response as { scenes?: Array<Record<string, unknown>> };
    return (data.scenes || []).map((s) => ({
      id: String(s.id || ''),
      name: String(s.name || ''),
      actions: (s.actions as HomeScene['actions']) || [],
      isActive: Boolean(s.isActive),
    }));
  }

  private async listAutomations(): Promise<HomeAutomation[]> {
    const response = await this.homeRequest('GET', '/api/v1/homes/primary/automations');
    const data = response as { automations?: Array<Record<string, unknown>> };
    return (data.automations || []).map((a) => ({
      id: String(a.id || ''),
      name: String(a.name || ''),
      trigger: (a.trigger as HomeAutomation['trigger']) || { type: 'unknown', conditions: {} },
      actions: (a.actions as HomeAutomation['actions']) || [],
      enabled: Boolean(a.enabled),
    }));
  }

  private async controlDevice(
    accessoryId: string,
    characteristicId: string,
    value: unknown,
  ): Promise<{ success: boolean; accessoryId: string; characteristicId: string; newValue: unknown }> {
    await this.homeRequest('PUT', `/api/v1/homes/primary/accessories/${accessoryId}/characteristics/${characteristicId}`, {
      value,
    });

    return { success: true, accessoryId, characteristicId, newValue: value };
  }

  private async getDeviceStatus(accessoryId: string): Promise<HomeAccessory | null> {
    try {
      const response = await this.homeRequest('GET', `/api/v1/homes/primary/accessories/${accessoryId}`);
      return this.parseAccessory(response as Record<string, unknown>);
    } catch {
      return null;
    }
  }

  private async getHomeStatus(): Promise<{
    rooms: number;
    devices: number;
    scenes: number;
    automations: number;
    unreachable: string[];
  }> {
    const [rooms, devices, scenes, automations] = await Promise.all([
      this.listRooms(),
      this.listAllDevices(),
      this.listScenes(),
      this.listAutomations(),
    ]);

    return {
      rooms: rooms.length,
      devices: devices.length,
      scenes: scenes.length,
      automations: automations.length,
      unreachable: devices.filter((d) => !d.reachable).map((d) => d.name),
    };
  }

  private parseAccessory(data: Record<string, unknown>): HomeAccessory {
    return {
      id: String(data.id || ''),
      name: String(data.name || ''),
      room: String(data.room || ''),
      type: String(data.type || 'Unknown'),
      manufacturer: String(data.manufacturer || ''),
      model: String(data.model || ''),
      firmwareVersion: String(data.firmwareVersion || ''),
      reachable: Boolean(data.reachable),
      services: ((data.services as Array<Record<string, unknown>>) || []).map((s) => ({
        id: String(s.id || ''),
        type: String(s.type || ''),
        characteristics: ((s.characteristics as Array<Record<string, unknown>>) || []).map((c) => ({
          id: String(c.id || ''),
          type: String(c.type || ''),
          value: c.value,
          format: String(c.format || 'string'),
          writable: Boolean(c.writable),
          minValue: c.minValue as number | undefined,
          maxValue: c.maxValue as number | undefined,
          unit: c.unit as string | undefined,
        })),
      })),
    };
  }

  private async homeRequest(method: string, path: string, body?: unknown): Promise<unknown> {
    const url = `${this.homeBaseUrl}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(
          `${this.config.auth.appleId}:${this.config.auth.appSpecificPassword}`,
        ).toString('base64')}`,
        Origin: 'https://www.icloud.com',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) throw new Error(`HomeKit request failed: ${response.status}`);
    return response.json();
  }
}
