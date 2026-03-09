/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleRemindersProvider — iCloud Reminders via CalDAV VTODO.
 * Reminders in iCloud are stored as VTODO components in CalDAV,
 * sharing the same protocol as Calendar but using different component types.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface Reminder {
  uid: string;
  summary: string;
  description?: string;
  dueDate?: string;
  priority: number; // 0=none, 1=high, 5=medium, 9=low
  completed: boolean;
  completedDate?: string;
  listId: string;
  listName?: string;
  location?: string;
  url?: string;
  tags: string[];
  subtasks: string[];
  created: string;
  modified: string;
}

interface ReminderList {
  id: string;
  displayName: string;
  color: string;
  count: number;
  completedCount: number;
}

export class AppleRemindersProvider {
  private config: AppleProviderConfig;
  private baseUrl: string;

  constructor(config: AppleProviderConfig) {
    this.config = config;
    this.baseUrl = config.caldavUrl;
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'list':
        return params.listId
          ? await this.listReminders(params.listId as string, params)
          : await this.listAllReminders(params);
      case 'get':
        return await this.getReminder(params.listId as string, params.reminderId as string);
      case 'create':
        return await this.createReminder(params as unknown as Partial<Reminder>);
      case 'update':
        return await this.updateReminder(params.reminderId as string, params as unknown as Partial<Reminder>);
      case 'delete':
        return await this.deleteReminder(params.listId as string, params.reminderId as string);
      case 'complete':
        return await this.completeReminder(params.listId as string, params.reminderId as string);
      case 'lists':
        return await this.listReminderLists();
      case 'search':
        return await this.searchReminders(params.query as string);
      default:
        throw new Error(`Unknown reminders operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    const response = await this.caldavRequest('PROPFIND', '/', { depth: '0' });
    return response.ok;
  }

  private async listReminderLists(): Promise<ReminderList[]> {
    const response = await this.caldavRequest('PROPFIND', '/calendars/', {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">
          <d:prop>
            <d:displayname/>
            <a:calendar-color/>
            <d:resourcetype/>
            <c:supported-calendar-component-set/>
          </d:prop>
        </d:propfind>`,
      depth: '1',
    });

    const text = await response.text();
    return this.parseReminderLists(text);
  }

  private async listReminders(listId: string, params: Record<string, unknown>): Promise<Reminder[]> {
    const showCompleted = params.showCompleted as boolean ?? false;

    const filterXml = showCompleted
      ? ''
      : `<c:prop-filter name="STATUS">
           <c:text-match negate-condition="yes">COMPLETED</c:text-match>
         </c:prop-filter>`;

    const response = await this.caldavRequest('REPORT', `/calendars/${listId}/`, {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
          <d:prop>
            <d:getetag/>
            <c:calendar-data/>
          </d:prop>
          <c:filter>
            <c:comp-filter name="VCALENDAR">
              <c:comp-filter name="VTODO">
                ${filterXml}
              </c:comp-filter>
            </c:comp-filter>
          </c:filter>
        </c:calendar-query>`,
      depth: '1',
    });

    const text = await response.text();
    return this.parseReminders(text, listId);
  }

  private async listAllReminders(params: Record<string, unknown>): Promise<Reminder[]> {
    const lists = await this.listReminderLists();
    const allReminders: Reminder[] = [];
    for (const list of lists) {
      const reminders = await this.listReminders(list.id, params);
      allReminders.push(...reminders.map((r) => ({ ...r, listName: list.displayName })));
    }
    return allReminders.sort((a, b) => {
      if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return b.priority - a.priority;
    });
  }

  private async getReminder(listId: string, reminderId: string): Promise<Reminder | null> {
    const response = await this.caldavRequest('GET', `/calendars/${listId}/${reminderId}.ics`);
    if (!response.ok) return null;
    const ical = await response.text();
    const reminders = this.parseICalToReminders(ical, listId);
    return reminders[0] || null;
  }

  private async createReminder(reminder: Partial<Reminder>): Promise<Reminder> {
    const uid = this.generateUID();
    const listId = reminder.listId || 'default';
    const ical = this.reminderToICal({ ...reminder, uid } as Reminder);

    await this.caldavRequest('PUT', `/calendars/${listId}/${uid}.ics`, {
      body: ical,
      contentType: 'text/calendar; charset=utf-8',
    });

    return {
      uid,
      summary: reminder.summary || '',
      description: reminder.description,
      dueDate: reminder.dueDate,
      priority: reminder.priority || 0,
      completed: false,
      listId,
      location: reminder.location,
      url: reminder.url,
      tags: reminder.tags || [],
      subtasks: reminder.subtasks || [],
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
    };
  }

  private async updateReminder(reminderId: string, updates: Partial<Reminder>): Promise<Reminder> {
    const listId = updates.listId || 'default';
    const existing = await this.getReminder(listId, reminderId);
    if (!existing) throw new Error(`Reminder ${reminderId} not found`);
    const merged = { ...existing, ...updates, modified: new Date().toISOString() };
    const ical = this.reminderToICal(merged);

    await this.caldavRequest('PUT', `/calendars/${listId}/${reminderId}.ics`, {
      body: ical,
      contentType: 'text/calendar; charset=utf-8',
    });

    return merged;
  }

  private async deleteReminder(listId: string, reminderId: string): Promise<{ deleted: boolean }> {
    const response = await this.caldavRequest('DELETE', `/calendars/${listId}/${reminderId}.ics`);
    return { deleted: response.ok };
  }

  private async completeReminder(listId: string, reminderId: string): Promise<Reminder> {
    return await this.updateReminder(reminderId, {
      listId,
      completed: true,
      completedDate: new Date().toISOString(),
    });
  }

  private async searchReminders(query: string): Promise<Reminder[]> {
    const all = await this.listAllReminders({});
    const q = query.toLowerCase();
    return all.filter(
      (r) =>
        r.summary.toLowerCase().includes(q) ||
        r.description?.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }

  // --- CalDAV helpers ---

  private async caldavRequest(
    method: string,
    path: string,
    options: { body?: string; depth?: string; contentType?: string } = {},
  ): Promise<Response> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Basic ${Buffer.from(
        `${this.config.auth.appleId}:${this.config.auth.appSpecificPassword}`,
      ).toString('base64')}`,
    };
    if (options.body) headers['Content-Type'] = options.contentType || 'application/xml; charset=utf-8';
    if (options.depth) headers['Depth'] = options.depth;
    return fetch(url, { method, headers, body: options.body });
  }

  private reminderToICal(reminder: Reminder): string {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Aluminum OS//Apple CLI//EN',
      'BEGIN:VTODO',
      `UID:${reminder.uid}`,
      `SUMMARY:${reminder.summary}`,
      `DTSTAMP:${this.toCalDAVDate(new Date().toISOString())}`,
    ];

    if (reminder.description) lines.push(`DESCRIPTION:${reminder.description}`);
    if (reminder.dueDate) lines.push(`DUE:${this.toCalDAVDate(reminder.dueDate)}`);
    if (reminder.priority) lines.push(`PRIORITY:${reminder.priority}`);
    if (reminder.completed) {
      lines.push('STATUS:COMPLETED');
      lines.push(`COMPLETED:${this.toCalDAVDate(reminder.completedDate || new Date().toISOString())}`);
      lines.push('PERCENT-COMPLETE:100');
    } else {
      lines.push('STATUS:NEEDS-ACTION');
    }
    if (reminder.location) lines.push(`LOCATION:${reminder.location}`);
    if (reminder.url) lines.push(`URL:${reminder.url}`);
    if (reminder.tags.length) lines.push(`CATEGORIES:${reminder.tags.join(',')}`);

    lines.push('END:VTODO', 'END:VCALENDAR');
    return lines.join('\r\n');
  }

  private parseReminders(xml: string, listId: string): Reminder[] {
    const reminders: Reminder[] = [];
    const dataBlocks = xml.match(/<c:calendar-data>([^]*?)<\/c:calendar-data>/g) || [];
    for (const block of dataBlocks) {
      const ical = block.replace(/<\/?c:calendar-data>/g, '');
      reminders.push(...this.parseICalToReminders(ical, listId));
    }
    return reminders;
  }

  private parseICalToReminders(ical: string, listId: string): Reminder[] {
    const reminders: Reminder[] = [];
    const vtodoBlocks = ical.split('BEGIN:VTODO').slice(1);

    for (const block of vtodoBlocks) {
      const getField = (name: string): string | undefined => {
        const match = block.match(new RegExp(`${name}[;:]([^\\r\\n]+)`));
        return match?.[1];
      };

      reminders.push({
        uid: getField('UID') || '',
        summary: getField('SUMMARY') || '',
        description: getField('DESCRIPTION'),
        dueDate: getField('DUE'),
        priority: parseInt(getField('PRIORITY') || '0', 10),
        completed: getField('STATUS') === 'COMPLETED',
        completedDate: getField('COMPLETED'),
        listId,
        location: getField('LOCATION'),
        url: getField('URL'),
        tags: (getField('CATEGORIES') || '').split(',').filter(Boolean),
        subtasks: [],
        created: getField('CREATED') || new Date().toISOString(),
        modified: getField('LAST-MODIFIED') || new Date().toISOString(),
      });
    }

    return reminders;
  }

  private parseReminderLists(xml: string): ReminderList[] {
    const lists: ReminderList[] = [];
    const responses = xml.split('<d:response>').slice(1);
    for (const resp of responses) {
      if (!resp.includes('VTODO')) continue;
      const href = resp.match(/<d:href>([^<]+)<\/d:href>/)?.[1] || '';
      const displayName = resp.match(/<d:displayname>([^<]*)<\/d:displayname>/)?.[1] || 'Untitled';
      const color = resp.match(/<a:calendar-color>([^<]*)<\/a:calendar-color>/)?.[1] || '#FF9500';
      lists.push({
        id: href.split('/').filter(Boolean).pop() || '',
        displayName,
        color,
        count: 0,
        completedCount: 0,
      });
    }
    return lists;
  }

  private toCalDAVDate(isoDate: string): string {
    return isoDate.replace(/[-:]/g, '').replace(/\.\d{3}/, '').replace('Z', '') + 'Z';
  }

  private generateUID(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}@aluminum.os`;
  }
}
