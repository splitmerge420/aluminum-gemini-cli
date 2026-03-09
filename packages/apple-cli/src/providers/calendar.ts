/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleCalendarProvider — CalDAV-based calendar integration.
 * Uses the open CalDAV standard (RFC 4791) for full read/write access
 * to iCloud Calendar. This is the most mature and reliable Apple integration
 * because CalDAV is a well-documented open standard.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface CalendarEvent {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  dtstart: string;
  dtend: string;
  rrule?: string;
  attendees?: string[];
  organizer?: string;
  status?: 'CONFIRMED' | 'TENTATIVE' | 'CANCELLED';
  created: string;
  modified: string;
  calendarId: string;
}

interface Calendar {
  id: string;
  displayName: string;
  color: string;
  description?: string;
  timezone: string;
  readOnly: boolean;
}

export class AppleCalendarProvider {
  private config: AppleProviderConfig;
  private baseUrl: string;

  constructor(config: AppleProviderConfig) {
    this.config = config;
    this.baseUrl = config.caldavUrl;
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'list':
        return params.calendarId
          ? await this.listEvents(params.calendarId as string, params)
          : await this.listCalendars();
      case 'get':
        return await this.getEvent(params.calendarId as string, params.eventId as string);
      case 'create':
        return await this.createEvent(params as unknown as Partial<CalendarEvent>);
      case 'update':
        return await this.updateEvent(params.eventId as string, params as unknown as Partial<CalendarEvent>);
      case 'delete':
        return await this.deleteEvent(params.calendarId as string, params.eventId as string);
      case 'search':
        return await this.searchEvents(params.query as string, params);
      case 'sync':
        return await this.syncCalendar(params.calendarId as string, params.syncToken as string);
      case 'availability':
        return await this.checkAvailability(params.start as string, params.end as string);
      default:
        throw new Error(`Unknown calendar operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    const response = await this.caldavRequest('PROPFIND', '/', {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <d:propfind xmlns:d="DAV:">
          <d:prop><d:current-user-principal/></d:prop>
        </d:propfind>`,
      depth: '0',
    });
    return response.ok;
  }

  private async listCalendars(): Promise<Calendar[]> {
    const principalUrl = await this.discoverPrincipal();
    const calendarHomeUrl = await this.discoverCalendarHome(principalUrl);

    const response = await this.caldavRequest('PROPFIND', calendarHomeUrl, {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <d:propfind xmlns:d="DAV:" xmlns:cs="http://calendarserver.org/ns/" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">
          <d:prop>
            <d:displayname/>
            <a:calendar-color/>
            <d:resourcetype/>
            <c:calendar-description/>
            <c:calendar-timezone/>
            <d:current-user-privilege-set/>
          </d:prop>
        </d:propfind>`,
      depth: '1',
    });

    const text = await response.text();
    return this.parseCalendarList(text);
  }

  private async listEvents(
    calendarId: string,
    params: Record<string, unknown>,
  ): Promise<CalendarEvent[]> {
    const start = (params.start as string) || new Date().toISOString();
    const end = (params.end as string) || new Date(Date.now() + 30 * 86400000).toISOString();

    const response = await this.caldavRequest('REPORT', `/calendars/${calendarId}/`, {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
          <d:prop>
            <d:getetag/>
            <c:calendar-data/>
          </d:prop>
          <c:filter>
            <c:comp-filter name="VCALENDAR">
              <c:comp-filter name="VEVENT">
                <c:time-range start="${this.toCalDAVDate(start)}" end="${this.toCalDAVDate(end)}"/>
              </c:comp-filter>
            </c:comp-filter>
          </c:filter>
        </c:calendar-query>`,
      depth: '1',
    });

    const text = await response.text();
    return this.parseEvents(text, calendarId);
  }

  private async getEvent(calendarId: string, eventId: string): Promise<CalendarEvent | null> {
    const response = await this.caldavRequest('GET', `/calendars/${calendarId}/${eventId}.ics`);
    if (!response.ok) return null;
    const ical = await response.text();
    const events = this.parseICalToEvents(ical, calendarId);
    return events[0] || null;
  }

  private async createEvent(event: Partial<CalendarEvent>): Promise<CalendarEvent> {
    const uid = event.uid || this.generateUID();
    const calendarId = event.calendarId || 'default';
    const ical = this.eventToICal({ ...event, uid } as CalendarEvent);

    await this.caldavRequest('PUT', `/calendars/${calendarId}/${uid}.ics`, {
      body: ical,
      contentType: 'text/calendar; charset=utf-8',
    });

    return {
      uid,
      summary: event.summary || '',
      description: event.description,
      location: event.location,
      dtstart: event.dtstart || new Date().toISOString(),
      dtend: event.dtend || new Date(Date.now() + 3600000).toISOString(),
      attendees: event.attendees,
      organizer: event.organizer,
      status: event.status || 'CONFIRMED',
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
      calendarId,
    };
  }

  private async updateEvent(eventId: string, updates: Partial<CalendarEvent>): Promise<CalendarEvent> {
    const calendarId = updates.calendarId || 'default';
    const existing = await this.getEvent(calendarId, eventId);
    if (!existing) throw new Error(`Event ${eventId} not found`);

    const merged = { ...existing, ...updates, modified: new Date().toISOString() };
    const ical = this.eventToICal(merged);

    await this.caldavRequest('PUT', `/calendars/${calendarId}/${eventId}.ics`, {
      body: ical,
      contentType: 'text/calendar; charset=utf-8',
    });

    return merged;
  }

  private async deleteEvent(calendarId: string, eventId: string): Promise<{ deleted: boolean }> {
    const response = await this.caldavRequest('DELETE', `/calendars/${calendarId}/${eventId}.ics`);
    return { deleted: response.ok };
  }

  private async searchEvents(
    query: string,
    params: Record<string, unknown>,
  ): Promise<CalendarEvent[]> {
    const calendars = await this.listCalendars();
    const allEvents: CalendarEvent[] = [];

    for (const cal of calendars) {
      const events = await this.listEvents(cal.id, params);
      const matching = events.filter(
        (e) =>
          e.summary.toLowerCase().includes(query.toLowerCase()) ||
          e.description?.toLowerCase().includes(query.toLowerCase()) ||
          e.location?.toLowerCase().includes(query.toLowerCase()),
      );
      allEvents.push(...matching);
    }

    return allEvents.sort((a, b) => new Date(a.dtstart).getTime() - new Date(b.dtstart).getTime());
  }

  private async syncCalendar(
    calendarId: string,
    syncToken?: string,
  ): Promise<{ events: CalendarEvent[]; syncToken: string }> {
    const body = syncToken
      ? `<?xml version="1.0" encoding="UTF-8"?>
        <d:sync-collection xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
          <d:sync-token>${syncToken}</d:sync-token>
          <d:sync-level>1</d:sync-level>
          <d:prop>
            <d:getetag/>
            <c:calendar-data/>
          </d:prop>
        </d:sync-collection>`
      : `<?xml version="1.0" encoding="UTF-8"?>
        <d:sync-collection xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
          <d:sync-token/>
          <d:sync-level>1</d:sync-level>
          <d:prop>
            <d:getetag/>
            <c:calendar-data/>
          </d:prop>
        </d:sync-collection>`;

    const response = await this.caldavRequest('REPORT', `/calendars/${calendarId}/`, {
      body,
      depth: '1',
    });

    const text = await response.text();
    const newSyncToken = this.extractSyncToken(text);
    const events = this.parseEvents(text, calendarId);

    return { events, syncToken: newSyncToken };
  }

  private async checkAvailability(
    start: string,
    end: string,
  ): Promise<{ available: boolean; busySlots: Array<{ start: string; end: string }> }> {
    const response = await this.caldavRequest('REPORT', '/calendars/', {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <c:free-busy-query xmlns:c="urn:ietf:params:xml:ns:caldav">
          <c:time-range start="${this.toCalDAVDate(start)}" end="${this.toCalDAVDate(end)}"/>
        </c:free-busy-query>`,
      depth: '1',
    });

    const text = await response.text();
    const busySlots = this.parseFreeBusy(text);
    return { available: busySlots.length === 0, busySlots };
  }

  // --- CalDAV HTTP helpers ---

  private async caldavRequest(
    method: string,
    path: string,
    options: {
      body?: string;
      depth?: string;
      contentType?: string;
    } = {},
  ): Promise<Response> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Basic ${Buffer.from(
        `${this.config.auth.appleId}:${this.config.auth.appSpecificPassword}`,
      ).toString('base64')}`,
    };

    if (options.body) {
      headers['Content-Type'] = options.contentType || 'application/xml; charset=utf-8';
    }
    if (options.depth) {
      headers['Depth'] = options.depth;
    }

    return fetch(url, {
      method,
      headers,
      body: options.body,
    });
  }

  private async discoverPrincipal(): Promise<string> {
    const response = await this.caldavRequest('PROPFIND', '/', {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <d:propfind xmlns:d="DAV:">
          <d:prop><d:current-user-principal/></d:prop>
        </d:propfind>`,
      depth: '0',
    });
    const text = await response.text();
    const match = text.match(/<d:href>([^<]+)<\/d:href>/);
    return match?.[1] || '/principals/';
  }

  private async discoverCalendarHome(principalUrl: string): Promise<string> {
    const response = await this.caldavRequest('PROPFIND', principalUrl, {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
          <d:prop><c:calendar-home-set/></d:prop>
        </d:propfind>`,
      depth: '0',
    });
    const text = await response.text();
    const match = text.match(/<d:href>([^<]+)<\/d:href>/);
    return match?.[1] || '/calendars/';
  }

  // --- Parsing helpers ---

  private parseCalendarList(xml: string): Calendar[] {
    const calendars: Calendar[] = [];
    const responses = xml.split('<d:response>').slice(1);

    for (const resp of responses) {
      const href = resp.match(/<d:href>([^<]+)<\/d:href>/)?.[1] || '';
      if (!href.includes('/calendars/')) continue;

      const displayName = resp.match(/<d:displayname>([^<]*)<\/d:displayname>/)?.[1] || 'Untitled';
      const color = resp.match(/<a:calendar-color>([^<]*)<\/a:calendar-color>/)?.[1] || '#0078D4';
      const description = resp.match(/<c:calendar-description>([^<]*)<\/c:calendar-description>/)?.[1];
      const readOnly = !resp.includes('<d:write/>');

      calendars.push({
        id: href.split('/').filter(Boolean).pop() || '',
        displayName,
        color,
        description,
        timezone: 'UTC',
        readOnly,
      });
    }

    return calendars;
  }

  private parseEvents(xml: string, calendarId: string): CalendarEvent[] {
    const events: CalendarEvent[] = [];
    const dataBlocks = xml.match(/<c:calendar-data>([^]*?)<\/c:calendar-data>/g) || [];

    for (const block of dataBlocks) {
      const ical = block.replace(/<\/?c:calendar-data>/g, '');
      events.push(...this.parseICalToEvents(ical, calendarId));
    }

    return events;
  }

  private parseICalToEvents(ical: string, calendarId: string): CalendarEvent[] {
    const events: CalendarEvent[] = [];
    const veventBlocks = ical.split('BEGIN:VEVENT').slice(1);

    for (const block of veventBlocks) {
      const getField = (name: string): string | undefined => {
        const match = block.match(new RegExp(`${name}[;:]([^\\r\\n]+)`));
        return match?.[1];
      };

      events.push({
        uid: getField('UID') || '',
        summary: getField('SUMMARY') || '',
        description: getField('DESCRIPTION'),
        location: getField('LOCATION'),
        dtstart: getField('DTSTART') || '',
        dtend: getField('DTEND') || '',
        rrule: getField('RRULE'),
        status: (getField('STATUS') as CalendarEvent['status']) || 'CONFIRMED',
        created: getField('CREATED') || new Date().toISOString(),
        modified: getField('LAST-MODIFIED') || new Date().toISOString(),
        calendarId,
      });
    }

    return events;
  }

  private eventToICal(event: CalendarEvent): string {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Aluminum OS//Apple CLI//EN',
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `SUMMARY:${event.summary}`,
      `DTSTART:${this.toCalDAVDate(event.dtstart)}`,
      `DTEND:${this.toCalDAVDate(event.dtend)}`,
      `DTSTAMP:${this.toCalDAVDate(new Date().toISOString())}`,
      `STATUS:${event.status || 'CONFIRMED'}`,
    ];

    if (event.description) lines.push(`DESCRIPTION:${event.description}`);
    if (event.location) lines.push(`LOCATION:${event.location}`);
    if (event.rrule) lines.push(`RRULE:${event.rrule}`);
    if (event.attendees) {
      for (const attendee of event.attendees) {
        lines.push(`ATTENDEE:mailto:${attendee}`);
      }
    }

    lines.push('END:VEVENT', 'END:VCALENDAR');
    return lines.join('\r\n');
  }

  private toCalDAVDate(isoDate: string): string {
    return isoDate.replace(/[-:]/g, '').replace(/\.\d{3}/, '').replace('Z', '') + 'Z';
  }

  private extractSyncToken(xml: string): string {
    const match = xml.match(/<d:sync-token>([^<]+)<\/d:sync-token>/);
    return match?.[1] || '';
  }

  private parseFreeBusy(xml: string): Array<{ start: string; end: string }> {
    const slots: Array<{ start: string; end: string }> = [];
    const fbMatches = xml.match(/FREEBUSY[;:]([^\r\n]+)/g) || [];
    for (const fb of fbMatches) {
      const [start, end] = fb.split(':')[1]?.split('/') || [];
      if (start && end) slots.push({ start, end });
    }
    return slots;
  }

  private generateUID(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}@aluminum.os`;
  }
}
