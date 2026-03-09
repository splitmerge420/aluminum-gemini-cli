# Apple CLI — The Aluminum OS Provider for Apple Ecosystem

> **Version:** 1.0 — March 9, 2026
> **Author:** Daavud Sheldon + Aluminum OS Council
> **Status:** Active — Integrated with Gemini CLI and uws

## Overview

The Apple CLI is a first-class provider for the Aluminum OS, offering deep, seamless integration with the entire Apple ecosystem. It is built as a TypeScript package that plugs into both the Gemini CLI SDK and the `uws` Rust core, providing a unified command surface for all Apple services.

### Key Features

- **Unified Command Surface:** Access all Apple services through the `alum apple` command.
- **Gemini CLI Integration:** All Apple operations are exposed as Gemini CLI tools for agentic use.
- **uws Integration:** The Apple CLI is a native provider in the `uws` Rust binary.
- **Council-Aware:** Operates under the governance of the Aluminum OS council.
- **Full Ecosystem Coverage:** Calendar, Contacts, Notes, Reminders, Find My, HomeKit, Shortcuts, Mail, and iCloud Drive.

## Architecture

The Apple CLI is a TypeScript package that implements the Aluminum OS ProviderDriver contract. It uses a combination of official and unofficial APIs to interact with iCloud services:

- **Calendar:** CalDAV (RFC 4791)
- **Contacts:** CardDAV (RFC 6352)
- **Notes:** CloudKit Web Services
- **Reminders:** CalDAV VTODO
- **Find My:** iCloud Find My API
- **HomeKit:** HomeKit Accessory Protocol (HAP) + iCloud Home API
- **Shortcuts:** iCloud Shortcuts Sharing API
- **Mail:** IMAP/SMTP
- **iCloud Drive:** CloudKit + iCloud Drive Web Services

### The Aluminum Bridge

The `AluminumAppleBridge` is the core of the integration. It connects the TypeScript providers to the broader Aluminum OS ecosystem, handling:

- **Unified Authentication:** Manages Apple ID and app-specific passwords.
- **Consistent JSON Output:** All operations return a standard `AluminumProviderResult`.
- **Rate Limiting & Retries:** Prevents API abuse and handles transient errors.
- **Offline Caching:** Provides a seamless experience even when offline.
- **Audit Logging:** Logs all operations for governance and compliance.

## Command Reference

All Apple commands are available under the `alum apple` namespace.

```bash
# List all calendars and events
alum apple calendar list

# Create a new contact
alum apple contacts create --fullName "Elon Musk" --email "elon@x.com"

# Search for a note
alum apple notes search "Aluminum OS"

# Add a reminder
alum apple reminders create --summary "Push Apple CLI to GitHub"

# Locate your iPhone
alum apple findmy locate --deviceId "daavuds-iphone-15-pro"

# Turn on the office lights
alum apple homekit control --accessoryId "office-lights" --value true

# Run a shortcut
alum apple shortcuts run --shortcutId "daily-briefing"

# List files in iCloud Drive
alum apple drive list
```

## Gemini CLI Tools

The following tools are automatically registered with the Gemini CLI:

| Tool Name | Description |
|---|---|
| `apple_calendar_list` | List iCloud calendars or events |
| `apple_calendar_create` | Create a new event in iCloud Calendar |
| `apple_contacts_search` | Search iCloud Contacts by name, email, or phone |
| `apple_contacts_create` | Create a new contact in iCloud Contacts |
| `apple_notes_list` | List notes from iCloud Notes |
| `apple_notes_create` | Create a new note in iCloud Notes |
| `apple_reminders_list` | List reminders from iCloud Reminders |
| `apple_reminders_create` | Create a new reminder in iCloud Reminders |
| `apple_findmy_devices` | List all devices registered with Find My |
| `apple_findmy_locate` | Locate a specific device using Find My |
| `apple_homekit_status` | Get the status of HomeKit smart home devices |
| `apple_homekit_control` | Control a HomeKit smart home device |
| `apple_drive_list` | List files and folders in iCloud Drive |
| `apple_drive_search` | Search for files in iCloud Drive by name |
| `apple_shortcuts_run` | Run an Apple Shortcut automation |

## Council Integration

The Apple CLI is fully integrated with the Aluminum OS council. All operations are subject to the council session protocol:

1. **Grok** parses the user's intent.
2. **Claude** validates the operation against governance rules.
3. **Manus** executes the operation via the `AluminumAppleBridge`.
4. **Gemini** synthesizes the results with data from other providers.
5. **GPT** observes the operation for anomalies.
6. **Copilot** updates the architecture if needed.
7. **Ara** provides final oversight.

This ensures that all Apple operations are secure, compliant, and aligned with the user's strategic goals.
