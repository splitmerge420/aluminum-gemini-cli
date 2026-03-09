/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * @aluminum/apple-cli — Apple ecosystem provider for Aluminum OS
 *
 * Seamlessly integrates iCloud, Calendar, Contacts, Notes, Reminders,
 * Find My, Shortcuts, and HomeKit into the Aluminum OS unified CLI.
 *
 * Architecture:
 *   Gemini CLI SDK (TypeScript) ←→ Apple Provider ←→ uws Rust Core
 *   All operations flow through the Aluminum ProviderDriver abstraction.
 */

export { AppleProvider } from './providers/apple-provider.js';
export { AppleCalendarProvider } from './providers/calendar.js';
export { AppleContactsProvider } from './providers/contacts.js';
export { AppleNotesProvider } from './providers/notes.js';
export { AppleRemindersProvider } from './providers/reminders.js';
export { AppleFindMyProvider } from './providers/findmy.js';
export { AppleShortcutsProvider } from './providers/shortcuts.js';
export { AppleHomeKitProvider } from './providers/homekit.js';
export { AppleMailProvider } from './providers/mail.js';
export { AppleDriveProvider } from './providers/drive.js';

// Gemini CLI SDK tool exports
export { appleTools } from './tools/index.js';

// Aluminum OS bridge
export { AluminumAppleBridge } from './bridge.js';

// Types
export type { AppleAuthConfig, AppleProviderConfig } from './config/types.js';
