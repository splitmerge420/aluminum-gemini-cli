/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleProvider — Master provider implementing the Aluminum OS ProviderDriver pattern.
 * Orchestrates all Apple sub-providers (Calendar, Contacts, Notes, etc.)
 * and exposes them through the unified `execute()` interface.
 *
 * Design principle: Every operation returns AluminumProviderResult for
 * consistent cross-provider behavior with Google and Microsoft drivers.
 */

import type { AppleProviderConfig, AluminumProviderResult } from '../config/types.js';
import { AppleCalendarProvider } from './calendar.js';
import { AppleContactsProvider } from './contacts.js';
import { AppleNotesProvider } from './notes.js';
import { AppleRemindersProvider } from './reminders.js';
import { AppleFindMyProvider } from './findmy.js';
import { AppleShortcutsProvider } from './shortcuts.js';
import { AppleHomeKitProvider } from './homekit.js';
import { AppleMailProvider } from './mail.js';
import { AppleDriveProvider } from './drive.js';

export class AppleProvider {
  private config: AppleProviderConfig;
  private calendar: AppleCalendarProvider;
  private contacts: AppleContactsProvider;
  private notes: AppleNotesProvider;
  private reminders: AppleRemindersProvider;
  private findMy: AppleFindMyProvider;
  private shortcuts: AppleShortcutsProvider;
  private homeKit: AppleHomeKitProvider;
  private mail: AppleMailProvider;
  private drive: AppleDriveProvider;
  private authenticated = false;
  private rateLimitCounter = 0;
  private rateLimitResetTime = 0;

  constructor(config: AppleProviderConfig) {
    this.config = config;
    this.calendar = new AppleCalendarProvider(config);
    this.contacts = new AppleContactsProvider(config);
    this.notes = new AppleNotesProvider(config);
    this.reminders = new AppleRemindersProvider(config);
    this.findMy = new AppleFindMyProvider(config);
    this.shortcuts = new AppleShortcutsProvider(config);
    this.homeKit = new AppleHomeKitProvider(config);
    this.mail = new AppleMailProvider(config);
    this.drive = new AppleDriveProvider(config);
  }

  /**
   * Authenticate with Apple iCloud services.
   * Handles 2FA flow, session caching, and trust token management.
   */
  async authenticate(): Promise<string> {
    const startTime = Date.now();

    // Step 1: Initial auth with Apple ID + app-specific password
    const authPayload = {
      appleId: this.config.auth.appleId,
      password: this.config.auth.appSpecificPassword,
      trustTokens: this.config.auth.trustToken ? [this.config.auth.trustToken] : [],
    };

    const response = await fetch('https://idmsa.apple.com/appleauth/auth/signin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Apple-OAuth-Client-Id': 'd39ba9916b7251055b22c7f910e2ea796ee65e98b2ddecea8f5dde8d9d1a815d',
        'X-Apple-OAuth-Client-Type': 'firstPartyAuth',
        'X-Apple-OAuth-Redirect-URI': 'https://www.icloud.com',
        'X-Apple-OAuth-Response-Mode': 'web_message',
        'X-Apple-OAuth-Response-Type': 'code',
        'X-Apple-OAuth-State': this.generateState(),
        'Origin': 'https://idmsa.apple.com',
      },
      body: JSON.stringify(authPayload),
    });

    if (response.status === 409) {
      // 2FA required — check for existing trust token
      if (this.config.auth.trustToken) {
        return await this.authenticateWithTrustToken();
      }
      throw new Error(
        'Apple 2FA required. Please generate an app-specific password at https://appleid.apple.com/account/manage ' +
        'and set it in ~/.config/aluminum/apple/config.toml'
      );
    }

    if (!response.ok) {
      throw new Error(`Apple auth failed: ${response.status} ${response.statusText}`);
    }

    // Extract session tokens
    const sessionToken = response.headers.get('X-Apple-Session-Token') || '';
    this.config.auth.sessionToken = sessionToken;
    this.authenticated = true;

    const latency = Date.now() - startTime;
    console.log(`[apple] Authenticated in ${latency}ms`);
    return sessionToken;
  }

  private async authenticateWithTrustToken(): Promise<string> {
    const response = await fetch('https://setup.icloud.com/setup/ws/1/accountLogin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': 'https://www.icloud.com',
      },
      body: JSON.stringify({
        dsWebAuthToken: this.config.auth.sessionToken,
        trustToken: this.config.auth.trustToken,
      }),
    });

    if (!response.ok) {
      throw new Error('Trust token expired. Re-authenticate with 2FA.');
    }

    this.authenticated = true;
    return this.config.auth.sessionToken || '';
  }

  /**
   * Execute an operation — the core Aluminum OS ProviderDriver interface.
   * Routes to the appropriate sub-provider based on the resource type.
   */
  async execute(
    resource: string,
    verb: string,
    params: Record<string, unknown> = {},
  ): Promise<AluminumProviderResult> {
    if (!this.authenticated) {
      await this.authenticate();
    }

    // Rate limiting
    await this.enforceRateLimit();

    const startTime = Date.now();
    let data: unknown;

    try {
      switch (resource) {
        case 'calendar':
          data = await this.calendar.execute(verb, params);
          break;
        case 'contacts':
          data = await this.contacts.execute(verb, params);
          break;
        case 'notes':
          data = await this.notes.execute(verb, params);
          break;
        case 'reminders':
          data = await this.reminders.execute(verb, params);
          break;
        case 'findmy':
        case 'find-my':
          data = await this.findMy.execute(verb, params);
          break;
        case 'shortcuts':
          data = await this.shortcuts.execute(verb, params);
          break;
        case 'homekit':
        case 'home':
          data = await this.homeKit.execute(verb, params);
          break;
        case 'mail':
          data = await this.mail.execute(verb, params);
          break;
        case 'drive':
        case 'icloud-drive':
          data = await this.drive.execute(verb, params);
          break;
        default:
          throw new Error(
            `Unknown Apple resource: ${resource}. ` +
            `Available: calendar, contacts, notes, reminders, findmy, shortcuts, homekit, mail, drive`
          );
      }

      return this.wrapResult(resource, verb, true, data, startTime);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return this.wrapResult(resource, verb, false, { error: message }, startTime);
    }
  }

  /**
   * List all available resources and their operations.
   * Used by AI agents for dynamic tool discovery.
   */
  listCapabilities(): Record<string, string[]> {
    return {
      calendar: ['list', 'get', 'create', 'update', 'delete', 'search', 'sync', 'availability'],
      contacts: ['list', 'get', 'create', 'update', 'delete', 'search', 'groups', 'merge', 'export'],
      notes: ['list', 'get', 'create', 'update', 'delete', 'search', 'folders', 'share', 'export'],
      reminders: ['list', 'get', 'create', 'update', 'delete', 'complete', 'lists', 'search'],
      findmy: ['devices', 'locate', 'play-sound', 'lost-mode', 'friends', 'items'],
      shortcuts: ['list', 'run', 'get', 'create', 'import', 'export'],
      homekit: ['rooms', 'devices', 'scenes', 'automations', 'control', 'status'],
      mail: ['list', 'get', 'send', 'reply', 'forward', 'delete', 'move', 'search', 'folders', 'rules'],
      drive: ['list', 'get', 'upload', 'download', 'delete', 'move', 'share', 'search', 'sync'],
    };
  }

  /**
   * Health check — verify all sub-providers are reachable.
   */
  async healthCheck(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};
    const providers = [
      { name: 'calendar', provider: this.calendar },
      { name: 'contacts', provider: this.contacts },
      { name: 'notes', provider: this.notes },
      { name: 'reminders', provider: this.reminders },
      { name: 'findmy', provider: this.findMy },
      { name: 'homekit', provider: this.homeKit },
      { name: 'mail', provider: this.mail },
      { name: 'drive', provider: this.drive },
    ];

    for (const { name, provider } of providers) {
      try {
        await provider.ping();
        results[name] = true;
      } catch {
        results[name] = false;
      }
    }

    return results;
  }

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    if (now > this.rateLimitResetTime) {
      this.rateLimitCounter = 0;
      this.rateLimitResetTime = now + 60_000;
    }

    this.rateLimitCounter++;
    if (this.rateLimitCounter > this.config.rateLimitPerMinute) {
      const waitMs = this.rateLimitResetTime - now;
      console.warn(`[apple] Rate limit hit. Waiting ${waitMs}ms...`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      this.rateLimitCounter = 1;
      this.rateLimitResetTime = Date.now() + 60_000;
    }
  }

  private wrapResult(
    service: string,
    operation: string,
    success: boolean,
    data: unknown,
    startTime: number,
  ): AluminumProviderResult {
    return {
      provider: 'apple',
      service,
      operation,
      success,
      data,
      metadata: {
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        cached: false,
        rateLimitRemaining: Math.max(0, this.config.rateLimitPerMinute - this.rateLimitCounter),
      },
    };
  }

  private generateState(): string {
    return `auth:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  }
}
