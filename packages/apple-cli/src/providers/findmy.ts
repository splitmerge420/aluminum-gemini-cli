/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleFindMyProvider — Find My devices, friends, and items via iCloud API.
 * Critical for Daavud's unified device mesh: Pixel, iPhone, MacBook, Chromebook,
 * Pixel Watch, Yale lock, Dog Fi collar, Nest cameras.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface Device {
  id: string;
  name: string;
  deviceModel: string;
  deviceDisplayName: string;
  batteryLevel: number;
  batteryStatus: 'Charging' | 'NotCharging' | 'Charged' | 'Unknown';
  location?: { latitude: number; longitude: number; accuracy: number; timestamp: string };
  isLocating: boolean;
  lostModeEnabled: boolean;
  deviceClass: 'iPhone' | 'iPad' | 'Mac' | 'Watch' | 'AirPods' | 'AirTag' | 'Other';
}

interface Friend {
  id: string;
  name: string;
  email: string;
  location?: { latitude: number; longitude: number; timestamp: string };
  sharingStatus: 'sharing' | 'notSharing' | 'pending';
}

export class AppleFindMyProvider {
  private config: AppleProviderConfig;
  private findMyBaseUrl = 'https://p63-fmipweb.icloud.com';

  constructor(config: AppleProviderConfig) {
    this.config = config;
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'devices':
        return await this.listDevices();
      case 'locate':
        return await this.locateDevice(params.deviceId as string);
      case 'play-sound':
        return await this.playSound(params.deviceId as string);
      case 'lost-mode':
        return await this.enableLostMode(
          params.deviceId as string,
          params.phoneNumber as string,
          params.message as string,
        );
      case 'friends':
        return await this.listFriends();
      case 'items':
        return await this.listItems();
      default:
        throw new Error(`Unknown findmy operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.listDevices();
      return true;
    } catch {
      return false;
    }
  }

  private async listDevices(): Promise<Device[]> {
    const response = await this.findMyRequest('POST', '/fmipservice/client/web/initClient', {
      clientContext: {
        appName: 'Aluminum OS',
        appVersion: '1.0',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        inactiveTime: 1,
        fmly: true,
      },
    });

    const data = response as { content?: Array<Record<string, unknown>> };
    return (data.content || []).map((d) => this.parseDevice(d));
  }

  private async locateDevice(deviceId: string): Promise<Device | null> {
    const devices = await this.listDevices();
    return devices.find((d) => d.id === deviceId) || null;
  }

  private async playSound(deviceId: string): Promise<{ success: boolean; deviceId: string }> {
    await this.findMyRequest('POST', '/fmipservice/client/web/playSound', {
      device: deviceId,
      subject: 'Aluminum OS: Find My Device',
    });
    return { success: true, deviceId };
  }

  private async enableLostMode(
    deviceId: string,
    phoneNumber: string,
    message: string,
  ): Promise<{ success: boolean; deviceId: string }> {
    await this.findMyRequest('POST', '/fmipservice/client/web/lostDevice', {
      device: deviceId,
      lostModeEnabled: true,
      phoneNumber,
      text: message || 'This device has been marked as lost via Aluminum OS.',
      userText: true,
    });
    return { success: true, deviceId };
  }

  private async listFriends(): Promise<Friend[]> {
    const response = await this.findMyRequest('GET', '/fmipservice/client/web/friends');
    const data = response as { friends?: Array<Record<string, unknown>> };
    return (data.friends || []).map((f) => ({
      id: String(f.id || ''),
      name: String(f.name || ''),
      email: String(f.email || ''),
      location: f.location
        ? {
            latitude: Number((f.location as Record<string, unknown>).latitude),
            longitude: Number((f.location as Record<string, unknown>).longitude),
            timestamp: String((f.location as Record<string, unknown>).timestamp || ''),
          }
        : undefined,
      sharingStatus: String(f.sharingStatus || 'notSharing') as Friend['sharingStatus'],
    }));
  }

  private async listItems(): Promise<Array<{ id: string; name: string; type: string; location?: unknown }>> {
    const response = await this.findMyRequest('GET', '/fmipservice/client/web/items');
    const data = response as { items?: Array<Record<string, unknown>> };
    return (data.items || []).map((item) => ({
      id: String(item.id || ''),
      name: String(item.name || ''),
      type: String(item.productType || 'AirTag'),
      location: item.location,
    }));
  }

  private parseDevice(d: Record<string, unknown>): Device {
    const loc = d.location as Record<string, unknown> | undefined;
    return {
      id: String(d.id || ''),
      name: String(d.name || ''),
      deviceModel: String(d.rawDeviceModel || ''),
      deviceDisplayName: String(d.deviceDisplayName || ''),
      batteryLevel: Number(d.batteryLevel || 0),
      batteryStatus: String(d.batteryStatus || 'Unknown') as Device['batteryStatus'],
      location: loc
        ? {
            latitude: Number(loc.latitude),
            longitude: Number(loc.longitude),
            accuracy: Number(loc.horizontalAccuracy || 0),
            timestamp: String(loc.timeStamp || ''),
          }
        : undefined,
      isLocating: Boolean(d.isLocating),
      lostModeEnabled: Boolean(d.lostModeEnabled),
      deviceClass: String(d.deviceClass || 'Other') as Device['deviceClass'],
    };
  }

  private async findMyRequest(method: string, path: string, body?: unknown): Promise<unknown> {
    const url = `${this.findMyBaseUrl}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Apple-Find-API-Ver': '3.0',
        Authorization: `Basic ${Buffer.from(
          `${this.config.auth.appleId}:${this.config.auth.appSpecificPassword}`,
        ).toString('base64')}`,
        Origin: 'https://www.icloud.com',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) throw new Error(`Find My request failed: ${response.status}`);
    return response.json();
  }
}
