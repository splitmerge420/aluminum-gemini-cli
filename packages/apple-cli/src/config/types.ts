/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AppleAuthConfig {
  /** Apple ID email */
  appleId: string;
  /** App-specific password (generated at appleid.apple.com) */
  appSpecificPassword: string;
  /** Optional: iCloud server override for enterprise */
  serverUrl?: string;
  /** Two-factor auth session token (cached after first auth) */
  sessionToken?: string;
  /** Trust token for persistent 2FA sessions */
  trustToken?: string;
}

export interface AppleProviderConfig {
  auth: AppleAuthConfig;
  /** CalDAV server URL — defaults to caldav.icloud.com */
  caldavUrl: string;
  /** CardDAV server URL — defaults to contacts.icloud.com */
  carddavUrl: string;
  /** CloudKit container — defaults to com.apple.clouddocs */
  cloudKitContainer: string;
  /** HomeKit bridge URL for local network access */
  homeKitBridgeUrl?: string;
  /** Cache directory for offline operations */
  cacheDir: string;
  /** Enable offline mode with local cache */
  offlineMode: boolean;
  /** Rate limit: max requests per minute */
  rateLimitPerMinute: number;
  /** Sync interval in seconds for background sync */
  syncIntervalSeconds: number;
}

export const DEFAULT_APPLE_CONFIG: Omit<AppleProviderConfig, 'auth'> = {
  caldavUrl: 'https://caldav.icloud.com',
  carddavUrl: 'https://contacts.icloud.com',
  cloudKitContainer: 'com.apple.clouddocs',
  cacheDir: '~/.config/aluminum/apple/cache',
  offlineMode: false,
  rateLimitPerMinute: 60,
  syncIntervalSeconds: 300,
};

export interface AluminumProviderResult {
  provider: 'apple';
  service: string;
  operation: string;
  success: boolean;
  data: unknown;
  metadata: {
    timestamp: string;
    latencyMs: number;
    cached: boolean;
    rateLimitRemaining: number;
  };
}
