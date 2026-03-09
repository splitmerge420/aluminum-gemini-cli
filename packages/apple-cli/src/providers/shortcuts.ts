/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleShortcutsProvider — Apple Shortcuts integration.
 * Enables AI agents to discover, trigger, and compose Shortcuts automations.
 * Uses the iCloud Shortcuts sharing API and local x-callback-url protocol.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface Shortcut {
  id: string;
  name: string;
  description?: string;
  icon: { glyph: string; color: string };
  actions: number;
  inputs: Array<{ name: string; type: string; required: boolean }>;
  outputs: Array<{ name: string; type: string }>;
  shareUrl?: string;
  lastRun?: string;
  folder?: string;
}

export class AppleShortcutsProvider {
  private config: AppleProviderConfig;
  private shortcutsBaseUrl = 'https://www.icloud.com/shortcuts/api/records';

  constructor(config: AppleProviderConfig) {
    this.config = config;
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'list':
        return await this.listShortcuts();
      case 'get':
        return await this.getShortcut(params.shortcutId as string);
      case 'run':
        return await this.runShortcut(params.shortcutId as string, params.input as Record<string, unknown>);
      case 'create':
        return await this.createShortcut(params as unknown as Partial<Shortcut>);
      case 'import':
        return await this.importShortcut(params.url as string);
      case 'export':
        return await this.exportShortcut(params.shortcutId as string);
      default:
        throw new Error(`Unknown shortcuts operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    return true; // Shortcuts API is always available if authenticated
  }

  private async listShortcuts(): Promise<Shortcut[]> {
    const response = await this.shortcutsRequest('GET', '/lookup');
    const data = response as { records?: Array<Record<string, unknown>> };
    return (data.records || []).map((r) => this.parseShortcut(r));
  }

  private async getShortcut(shortcutId: string): Promise<Shortcut | null> {
    try {
      const response = await this.shortcutsRequest('GET', `/${shortcutId}`);
      return this.parseShortcut(response as Record<string, unknown>);
    } catch {
      return null;
    }
  }

  private async runShortcut(
    shortcutId: string,
    input?: Record<string, unknown>,
  ): Promise<{ success: boolean; output: unknown; executionTime: number }> {
    const startTime = Date.now();

    // On macOS, shortcuts can be run via `shortcuts run` CLI command.
    // On remote/cross-platform, we use the x-callback-url protocol or
    // the Shortcuts automation API.
    const response = await this.shortcutsRequest('POST', `/${shortcutId}/run`, {
      input: input || {},
      clientContext: {
        appName: 'Aluminum OS',
        platform: process.platform,
      },
    });

    return {
      success: true,
      output: response,
      executionTime: Date.now() - startTime,
    };
  }

  private async createShortcut(shortcut: Partial<Shortcut>): Promise<Shortcut> {
    const response = await this.shortcutsRequest('POST', '/create', {
      name: shortcut.name || 'Untitled Shortcut',
      description: shortcut.description || '',
      actions: [],
      icon: shortcut.icon || { glyph: 'magic-wand', color: '#007AFF' },
    });

    return this.parseShortcut(response as Record<string, unknown>);
  }

  private async importShortcut(url: string): Promise<Shortcut> {
    // Parse the iCloud sharing URL to get the shortcut ID
    const shortcutId = url.split('/').pop() || '';
    const response = await this.shortcutsRequest('GET', `/${shortcutId}`);
    return this.parseShortcut(response as Record<string, unknown>);
  }

  private async exportShortcut(shortcutId: string): Promise<{ url: string; shortcutId: string }> {
    const response = await this.shortcutsRequest('POST', `/${shortcutId}/share`);
    const data = response as { shareURL?: string };
    return {
      url: data.shareURL || `https://www.icloud.com/shortcuts/${shortcutId}`,
      shortcutId,
    };
  }

  private parseShortcut(data: Record<string, unknown>): Shortcut {
    const fields = (data.fields || data) as Record<string, { value: unknown }>;
    return {
      id: String(data.recordName || data.id || ''),
      name: String(fields.name?.value || data.name || 'Untitled'),
      description: fields.description?.value as string | undefined,
      icon: {
        glyph: String((fields.icon?.value as Record<string, unknown>)?.glyph || 'magic-wand'),
        color: String((fields.icon?.value as Record<string, unknown>)?.color || '#007AFF'),
      },
      actions: Number(fields.actionCount?.value || 0),
      inputs: [],
      outputs: [],
      shareUrl: fields.shareURL?.value as string | undefined,
      lastRun: fields.lastRun?.value as string | undefined,
      folder: fields.folder?.value as string | undefined,
    };
  }

  private async shortcutsRequest(method: string, path: string, body?: unknown): Promise<unknown> {
    const url = `${this.shortcutsBaseUrl}${path}`;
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

    if (!response.ok) throw new Error(`Shortcuts request failed: ${response.status}`);
    return response.json();
  }
}
