/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * Apple CLI Tools — Gemini CLI SDK tool definitions.
 * These tools are automatically discovered by Gemini CLI and exposed
 * to the AI model for agentic use. Each tool maps to an Apple provider operation.
 */

import { z } from 'zod';
import type { Tool } from '@google/gemini-cli-sdk';

// --- Calendar Tools ---

const calendarList: Tool<typeof z.object({
  calendarId: z.string().optional().describe('Optional calendar ID to list events from'),
  start: z.string().optional().describe('Start date in ISO 8601 format'),
  end: z.string().optional().describe('End date in ISO 8601 format'),
})> = {
  name: 'apple_calendar_list',
  description: 'List iCloud calendars or events from a specific calendar. Returns calendar names, colors, and event details including time, location, and attendees.',
  inputSchema: z.object({
    calendarId: z.string().optional().describe('Optional calendar ID to list events from'),
    start: z.string().optional().describe('Start date in ISO 8601 format'),
    end: z.string().optional().describe('End date in ISO 8601 format'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_calendar_list', params, status: 'delegated_to_provider' };
  },
};

const calendarCreate: Tool<typeof z.object({
  summary: z.string().describe('Event title'),
  dtstart: z.string().describe('Start date/time in ISO 8601 format'),
  dtend: z.string().describe('End date/time in ISO 8601 format'),
  description: z.string().optional().describe('Event description'),
  location: z.string().optional().describe('Event location'),
  calendarId: z.string().optional().describe('Calendar to create event in'),
  attendees: z.array(z.string()).optional().describe('List of attendee email addresses'),
})> = {
  name: 'apple_calendar_create',
  description: 'Create a new event in iCloud Calendar. Supports title, time, location, description, and attendees.',
  inputSchema: z.object({
    summary: z.string().describe('Event title'),
    dtstart: z.string().describe('Start date/time in ISO 8601 format'),
    dtend: z.string().describe('End date/time in ISO 8601 format'),
    description: z.string().optional().describe('Event description'),
    location: z.string().optional().describe('Event location'),
    calendarId: z.string().optional().describe('Calendar to create event in'),
    attendees: z.array(z.string()).optional().describe('List of attendee email addresses'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_calendar_create', params, status: 'delegated_to_provider' };
  },
};

// --- Contacts Tools ---

const contactsSearch: Tool<typeof z.object({
  query: z.string().describe('Search query — matches name, email, or phone number'),
})> = {
  name: 'apple_contacts_search',
  description: 'Search iCloud Contacts by name, email, or phone number. Returns full contact details.',
  inputSchema: z.object({
    query: z.string().describe('Search query — matches name, email, or phone number'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_contacts_search', params, status: 'delegated_to_provider' };
  },
};

const contactsCreate: Tool<typeof z.object({
  fullName: z.string().describe('Full name of the contact'),
  firstName: z.string().optional().describe('First name'),
  lastName: z.string().optional().describe('Last name'),
  email: z.string().optional().describe('Primary email address'),
  phone: z.string().optional().describe('Primary phone number'),
  organization: z.string().optional().describe('Company or organization'),
})> = {
  name: 'apple_contacts_create',
  description: 'Create a new contact in iCloud Contacts.',
  inputSchema: z.object({
    fullName: z.string().describe('Full name of the contact'),
    firstName: z.string().optional().describe('First name'),
    lastName: z.string().optional().describe('Last name'),
    email: z.string().optional().describe('Primary email address'),
    phone: z.string().optional().describe('Primary phone number'),
    organization: z.string().optional().describe('Company or organization'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_contacts_create', params, status: 'delegated_to_provider' };
  },
};

// --- Notes Tools ---

const notesList: Tool<typeof z.object({
  folderId: z.string().optional().describe('Optional folder ID to list notes from'),
  limit: z.number().optional().describe('Maximum number of notes to return'),
})> = {
  name: 'apple_notes_list',
  description: 'List notes from iCloud Notes. Returns titles, snippets, and folder information.',
  inputSchema: z.object({
    folderId: z.string().optional().describe('Optional folder ID to list notes from'),
    limit: z.number().optional().describe('Maximum number of notes to return'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_notes_list', params, status: 'delegated_to_provider' };
  },
};

const notesCreate: Tool<typeof z.object({
  title: z.string().describe('Note title'),
  body: z.string().describe('Note body content (supports HTML)'),
  folder: z.string().optional().describe('Folder to create note in'),
})> = {
  name: 'apple_notes_create',
  description: 'Create a new note in iCloud Notes.',
  inputSchema: z.object({
    title: z.string().describe('Note title'),
    body: z.string().describe('Note body content (supports HTML)'),
    folder: z.string().optional().describe('Folder to create note in'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_notes_create', params, status: 'delegated_to_provider' };
  },
};

// --- Reminders Tools ---

const remindersList: Tool<typeof z.object({
  listId: z.string().optional().describe('Optional reminder list ID'),
  showCompleted: z.boolean().optional().describe('Include completed reminders'),
})> = {
  name: 'apple_reminders_list',
  description: 'List reminders from iCloud Reminders. Returns tasks with due dates, priorities, and completion status.',
  inputSchema: z.object({
    listId: z.string().optional().describe('Optional reminder list ID'),
    showCompleted: z.boolean().optional().describe('Include completed reminders'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_reminders_list', params, status: 'delegated_to_provider' };
  },
};

const remindersCreate: Tool<typeof z.object({
  summary: z.string().describe('Reminder title'),
  dueDate: z.string().optional().describe('Due date in ISO 8601 format'),
  priority: z.number().optional().describe('Priority: 1=high, 5=medium, 9=low'),
  listId: z.string().optional().describe('Reminder list to add to'),
  tags: z.array(z.string()).optional().describe('Tags for the reminder'),
})> = {
  name: 'apple_reminders_create',
  description: 'Create a new reminder in iCloud Reminders.',
  inputSchema: z.object({
    summary: z.string().describe('Reminder title'),
    dueDate: z.string().optional().describe('Due date in ISO 8601 format'),
    priority: z.number().optional().describe('Priority: 1=high, 5=medium, 9=low'),
    listId: z.string().optional().describe('Reminder list to add to'),
    tags: z.array(z.string()).optional().describe('Tags for the reminder'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_reminders_create', params, status: 'delegated_to_provider' };
  },
};

// --- Find My Tools ---

const findMyDevices: Tool<typeof z.object({})> = {
  name: 'apple_findmy_devices',
  description: 'List all devices registered with Find My. Returns device name, model, battery level, and location.',
  inputSchema: z.object({}),
  sendErrorsToModel: true,
  action: async () => {
    return { tool: 'apple_findmy_devices', status: 'delegated_to_provider' };
  },
};

const findMyLocate: Tool<typeof z.object({
  deviceId: z.string().describe('Device ID to locate'),
})> = {
  name: 'apple_findmy_locate',
  description: 'Locate a specific device using Find My. Returns GPS coordinates and accuracy.',
  inputSchema: z.object({
    deviceId: z.string().describe('Device ID to locate'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_findmy_locate', params, status: 'delegated_to_provider' };
  },
};

// --- HomeKit Tools ---

const homeKitStatus: Tool<typeof z.object({
  accessoryId: z.string().optional().describe('Optional accessory ID for specific device status'),
})> = {
  name: 'apple_homekit_status',
  description: 'Get the status of HomeKit smart home devices. Returns rooms, devices, scenes, and automations.',
  inputSchema: z.object({
    accessoryId: z.string().optional().describe('Optional accessory ID for specific device status'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_homekit_status', params, status: 'delegated_to_provider' };
  },
};

const homeKitControl: Tool<typeof z.object({
  accessoryId: z.string().describe('Accessory ID to control'),
  characteristicId: z.string().describe('Characteristic to modify (e.g., "on", "brightness")'),
  value: z.union([z.string(), z.number(), z.boolean()]).describe('New value for the characteristic'),
})> = {
  name: 'apple_homekit_control',
  description: 'Control a HomeKit smart home device. Turn lights on/off, adjust brightness, lock/unlock doors, etc.',
  inputSchema: z.object({
    accessoryId: z.string().describe('Accessory ID to control'),
    characteristicId: z.string().describe('Characteristic to modify (e.g., "on", "brightness")'),
    value: z.union([z.string(), z.number(), z.boolean()]).describe('New value for the characteristic'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_homekit_control', params, status: 'delegated_to_provider' };
  },
};

// --- iCloud Drive Tools ---

const driveList: Tool<typeof z.object({
  folderId: z.string().optional().describe('Folder ID to list contents of (defaults to root)'),
})> = {
  name: 'apple_drive_list',
  description: 'List files and folders in iCloud Drive.',
  inputSchema: z.object({
    folderId: z.string().optional().describe('Folder ID to list contents of (defaults to root)'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_drive_list', params, status: 'delegated_to_provider' };
  },
};

const driveSearch: Tool<typeof z.object({
  query: z.string().describe('Search query to find files by name'),
})> = {
  name: 'apple_drive_search',
  description: 'Search for files in iCloud Drive by name.',
  inputSchema: z.object({
    query: z.string().describe('Search query to find files by name'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_drive_search', params, status: 'delegated_to_provider' };
  },
};

// --- Shortcuts Tools ---

const shortcutsRun: Tool<typeof z.object({
  shortcutId: z.string().describe('Shortcut ID or name to run'),
  input: z.record(z.unknown()).optional().describe('Input parameters for the shortcut'),
})> = {
  name: 'apple_shortcuts_run',
  description: 'Run an Apple Shortcut automation. Pass input parameters and receive the output.',
  inputSchema: z.object({
    shortcutId: z.string().describe('Shortcut ID or name to run'),
    input: z.record(z.unknown()).optional().describe('Input parameters for the shortcut'),
  }),
  sendErrorsToModel: true,
  action: async (params) => {
    return { tool: 'apple_shortcuts_run', params, status: 'delegated_to_provider' };
  },
};

// --- Export all tools ---

export const appleTools = [
  calendarList,
  calendarCreate,
  contactsSearch,
  contactsCreate,
  notesList,
  notesCreate,
  remindersList,
  remindersCreate,
  findMyDevices,
  findMyLocate,
  homeKitStatus,
  homeKitControl,
  driveList,
  driveSearch,
  shortcutsRun,
];
