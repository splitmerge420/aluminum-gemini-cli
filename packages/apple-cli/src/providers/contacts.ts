/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleContactsProvider — CardDAV-based contacts integration.
 * Uses the open CardDAV standard (RFC 6352) for full read/write access
 * to iCloud Contacts.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface Contact {
  uid: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  emails: Array<{ type: string; value: string }>;
  phones: Array<{ type: string; value: string }>;
  addresses: Array<{ type: string; street?: string; city?: string; state?: string; zip?: string; country?: string }>;
  organization?: string;
  title?: string;
  birthday?: string;
  notes?: string;
  photo?: string;
  groups: string[];
  created: string;
  modified: string;
}

interface ContactGroup {
  uid: string;
  name: string;
  memberCount: number;
}

export class AppleContactsProvider {
  private config: AppleProviderConfig;
  private baseUrl: string;

  constructor(config: AppleProviderConfig) {
    this.config = config;
    this.baseUrl = config.carddavUrl;
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'list':
        return params.groupId
          ? await this.listGroupMembers(params.groupId as string)
          : await this.listContacts(params);
      case 'get':
        return await this.getContact(params.contactId as string);
      case 'create':
        return await this.createContact(params as unknown as Partial<Contact>);
      case 'update':
        return await this.updateContact(params.contactId as string, params as unknown as Partial<Contact>);
      case 'delete':
        return await this.deleteContact(params.contactId as string);
      case 'search':
        return await this.searchContacts(params.query as string);
      case 'groups':
        return await this.listGroups();
      case 'merge':
        return await this.mergeContacts(params.contactIds as string[]);
      case 'export':
        return await this.exportContacts(params.format as string || 'vcard');
      default:
        throw new Error(`Unknown contacts operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    const response = await this.carddavRequest('PROPFIND', '/', { depth: '0' });
    return response.ok;
  }

  private async listContacts(params: Record<string, unknown>): Promise<Contact[]> {
    const principalUrl = await this.discoverPrincipal();
    const addressBookUrl = await this.discoverAddressBook(principalUrl);

    const response = await this.carddavRequest('REPORT', addressBookUrl, {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <card:addressbook-query xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">
          <d:prop>
            <d:getetag/>
            <card:address-data/>
          </d:prop>
        </card:addressbook-query>`,
      depth: '1',
    });

    const text = await response.text();
    const contacts = this.parseVCards(text);

    const limit = (params.limit as number) || 100;
    const offset = (params.offset as number) || 0;
    return contacts.slice(offset, offset + limit);
  }

  private async getContact(contactId: string): Promise<Contact | null> {
    const response = await this.carddavRequest('GET', `/addressbooks/${contactId}.vcf`);
    if (!response.ok) return null;
    const vcard = await response.text();
    const contacts = this.parseVCardString(vcard);
    return contacts[0] || null;
  }

  private async createContact(contact: Partial<Contact>): Promise<Contact> {
    const uid = contact.uid || this.generateUID();
    const vcard = this.contactToVCard({ ...contact, uid } as Contact);

    await this.carddavRequest('PUT', `/addressbooks/${uid}.vcf`, {
      body: vcard,
      contentType: 'text/vcard; charset=utf-8',
    });

    return {
      uid,
      fullName: contact.fullName || `${contact.firstName || ''} ${contact.lastName || ''}`.trim(),
      firstName: contact.firstName,
      lastName: contact.lastName,
      emails: contact.emails || [],
      phones: contact.phones || [],
      addresses: contact.addresses || [],
      organization: contact.organization,
      title: contact.title,
      birthday: contact.birthday,
      notes: contact.notes,
      groups: contact.groups || [],
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
    };
  }

  private async updateContact(contactId: string, updates: Partial<Contact>): Promise<Contact> {
    const existing = await this.getContact(contactId);
    if (!existing) throw new Error(`Contact ${contactId} not found`);
    const merged = { ...existing, ...updates, modified: new Date().toISOString() };
    const vcard = this.contactToVCard(merged);

    await this.carddavRequest('PUT', `/addressbooks/${contactId}.vcf`, {
      body: vcard,
      contentType: 'text/vcard; charset=utf-8',
    });

    return merged;
  }

  private async deleteContact(contactId: string): Promise<{ deleted: boolean }> {
    const response = await this.carddavRequest('DELETE', `/addressbooks/${contactId}.vcf`);
    return { deleted: response.ok };
  }

  private async searchContacts(query: string): Promise<Contact[]> {
    const response = await this.carddavRequest('REPORT', '/addressbooks/', {
      body: `<?xml version="1.0" encoding="UTF-8"?>
        <card:addressbook-query xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">
          <d:prop>
            <d:getetag/>
            <card:address-data/>
          </d:prop>
          <card:filter test="anyof">
            <card:prop-filter name="FN">
              <card:text-match collation="i;unicode-casemap" match-type="contains">${query}</card:text-match>
            </card:prop-filter>
            <card:prop-filter name="EMAIL">
              <card:text-match collation="i;unicode-casemap" match-type="contains">${query}</card:text-match>
            </card:prop-filter>
            <card:prop-filter name="TEL">
              <card:text-match collation="i;unicode-casemap" match-type="contains">${query}</card:text-match>
            </card:prop-filter>
          </card:filter>
        </card:addressbook-query>`,
      depth: '1',
    });

    const text = await response.text();
    return this.parseVCards(text);
  }

  private async listGroups(): Promise<ContactGroup[]> {
    const contacts = await this.listContacts({});
    const groupMap = new Map<string, number>();
    for (const contact of contacts) {
      for (const group of contact.groups) {
        groupMap.set(group, (groupMap.get(group) || 0) + 1);
      }
    }
    return Array.from(groupMap.entries()).map(([name, count]) => ({
      uid: name.toLowerCase().replace(/\s+/g, '-'),
      name,
      memberCount: count,
    }));
  }

  private async listGroupMembers(groupId: string): Promise<Contact[]> {
    const contacts = await this.listContacts({});
    return contacts.filter((c) => c.groups.some((g) => g.toLowerCase().replace(/\s+/g, '-') === groupId));
  }

  private async mergeContacts(contactIds: string[]): Promise<Contact> {
    if (contactIds.length < 2) throw new Error('Need at least 2 contacts to merge');
    const contacts = await Promise.all(contactIds.map((id) => this.getContact(id)));
    const valid = contacts.filter((c): c is Contact => c !== null);
    if (valid.length < 2) throw new Error('Could not find enough contacts to merge');

    const merged: Contact = {
      uid: this.generateUID(),
      fullName: valid[0].fullName,
      firstName: valid.find((c) => c.firstName)?.firstName,
      lastName: valid.find((c) => c.lastName)?.lastName,
      emails: this.dedupeArray(valid.flatMap((c) => c.emails), 'value'),
      phones: this.dedupeArray(valid.flatMap((c) => c.phones), 'value'),
      addresses: valid[0].addresses,
      organization: valid.find((c) => c.organization)?.organization,
      title: valid.find((c) => c.title)?.title,
      birthday: valid.find((c) => c.birthday)?.birthday,
      notes: valid.map((c) => c.notes).filter(Boolean).join('\n'),
      groups: [...new Set(valid.flatMap((c) => c.groups))],
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
    };

    await this.createContact(merged);
    for (const id of contactIds) {
      await this.deleteContact(id);
    }

    return merged;
  }

  private async exportContacts(format: string): Promise<{ data: string; format: string; count: number }> {
    const contacts = await this.listContacts({});
    if (format === 'vcard') {
      const vcards = contacts.map((c) => this.contactToVCard(c)).join('\r\n');
      return { data: vcards, format: 'vcard', count: contacts.length };
    }
    return { data: JSON.stringify(contacts, null, 2), format: 'json', count: contacts.length };
  }

  // --- CardDAV HTTP helpers ---

  private async carddavRequest(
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

  private async discoverPrincipal(): Promise<string> {
    const response = await this.carddavRequest('PROPFIND', '/', {
      body: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>`,
      depth: '0',
    });
    const text = await response.text();
    const match = text.match(/<d:href>([^<]+)<\/d:href>/);
    return match?.[1] || '/principals/';
  }

  private async discoverAddressBook(principalUrl: string): Promise<string> {
    const response = await this.carddavRequest('PROPFIND', principalUrl, {
      body: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav"><d:prop><card:addressbook-home-set/></d:prop></d:propfind>`,
      depth: '0',
    });
    const text = await response.text();
    const match = text.match(/<d:href>([^<]+)<\/d:href>/);
    return match?.[1] || '/addressbooks/';
  }

  // --- VCard parsing ---

  private parseVCards(xml: string): Contact[] {
    const contacts: Contact[] = [];
    const dataBlocks = xml.match(/<card:address-data>([^]*?)<\/card:address-data>/g) || [];
    for (const block of dataBlocks) {
      const vcard = block.replace(/<\/?card:address-data>/g, '');
      contacts.push(...this.parseVCardString(vcard));
    }
    return contacts;
  }

  private parseVCardString(vcard: string): Contact[] {
    const contacts: Contact[] = [];
    const vcardBlocks = vcard.split('BEGIN:VCARD').slice(1);

    for (const block of vcardBlocks) {
      const getField = (name: string): string | undefined => {
        const match = block.match(new RegExp(`${name}[;:]([^\\r\\n]+)`));
        return match?.[1];
      };

      const getMultiField = (name: string): string[] => {
        const matches = block.match(new RegExp(`${name}[;:]([^\\r\\n]+)`, 'g')) || [];
        return matches.map((m) => m.replace(new RegExp(`^${name}[;:]`), ''));
      };

      const fn = getField('FN') || '';
      const n = getField('N') || '';
      const [lastName, firstName] = n.split(';');

      contacts.push({
        uid: getField('UID') || '',
        fullName: fn,
        firstName: firstName?.trim(),
        lastName: lastName?.trim(),
        emails: getMultiField('EMAIL').map((e) => {
          const parts = e.split(':');
          return { type: parts.length > 1 ? parts[0] : 'home', value: parts[parts.length - 1] };
        }),
        phones: getMultiField('TEL').map((t) => {
          const parts = t.split(':');
          return { type: parts.length > 1 ? parts[0] : 'mobile', value: parts[parts.length - 1] };
        }),
        addresses: [],
        organization: getField('ORG'),
        title: getField('TITLE'),
        birthday: getField('BDAY'),
        notes: getField('NOTE'),
        groups: getMultiField('CATEGORIES').flatMap((c) => c.split(',')),
        created: getField('REV') || new Date().toISOString(),
        modified: getField('REV') || new Date().toISOString(),
      });
    }

    return contacts;
  }

  private contactToVCard(contact: Contact): string {
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `PRODID:-//Aluminum OS//Apple CLI//EN`,
      `UID:${contact.uid}`,
      `FN:${contact.fullName}`,
      `N:${contact.lastName || ''};${contact.firstName || ''};;;`,
    ];

    for (const email of contact.emails) {
      lines.push(`EMAIL;type=${email.type}:${email.value}`);
    }
    for (const phone of contact.phones) {
      lines.push(`TEL;type=${phone.type}:${phone.value}`);
    }
    if (contact.organization) lines.push(`ORG:${contact.organization}`);
    if (contact.title) lines.push(`TITLE:${contact.title}`);
    if (contact.birthday) lines.push(`BDAY:${contact.birthday}`);
    if (contact.notes) lines.push(`NOTE:${contact.notes}`);
    if (contact.groups.length) lines.push(`CATEGORIES:${contact.groups.join(',')}`);
    lines.push(`REV:${new Date().toISOString()}`);
    lines.push('END:VCARD');

    return lines.join('\r\n');
  }

  private dedupeArray<T>(arr: T[], key: keyof T): T[] {
    const seen = new Set<unknown>();
    return arr.filter((item) => {
      const val = item[key];
      if (seen.has(val)) return false;
      seen.add(val);
      return true;
    });
  }

  private generateUID(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}@aluminum.os`;
  }
}
