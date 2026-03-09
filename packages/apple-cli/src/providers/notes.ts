/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleNotesProvider — iCloud Notes integration via CloudKit Web Services.
 * Uses Apple's CloudKit JS/REST API for notes CRUD operations.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface Note {
  recordName: string;
  title: string;
  body: string;
  snippet: string;
  folder: string;
  isPinned: boolean;
  isLocked: boolean;
  hasChecklist: boolean;
  attachmentCount: number;
  created: string;
  modified: string;
  sharedWith: string[];
}

interface NoteFolder {
  recordName: string;
  name: string;
  noteCount: number;
  parentFolder?: string;
}

export class AppleNotesProvider {
  private config: AppleProviderConfig;
  private cloudKitBaseUrl = 'https://p63-ckdatabasews.icloud.com';

  constructor(config: AppleProviderConfig) {
    this.config = config;
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'list':
        return params.folderId
          ? await this.listNotesInFolder(params.folderId as string)
          : await this.listNotes(params);
      case 'get':
        return await this.getNote(params.noteId as string);
      case 'create':
        return await this.createNote(params as unknown as Partial<Note>);
      case 'update':
        return await this.updateNote(params.noteId as string, params as unknown as Partial<Note>);
      case 'delete':
        return await this.deleteNote(params.noteId as string);
      case 'search':
        return await this.searchNotes(params.query as string);
      case 'folders':
        return await this.listFolders();
      case 'share':
        return await this.shareNote(params.noteId as string, params.email as string);
      case 'export':
        return await this.exportNote(params.noteId as string, (params.format as string) || 'html');
      default:
        throw new Error(`Unknown notes operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.cloudKitRequest('POST', '/database/1/com.apple.notes/production/private/records/query', {
        query: { recordType: 'Note' },
        resultsLimit: 1,
      });
      return true;
    } catch {
      return false;
    }
  }

  private async listNotes(params: Record<string, unknown>): Promise<Note[]> {
    const limit = (params.limit as number) || 50;
    const response = await this.cloudKitRequest(
      'POST',
      '/database/1/com.apple.notes/production/private/records/query',
      {
        query: {
          recordType: 'Note',
          sortBy: [{ fieldName: 'modifiedAt', ascending: false }],
        },
        resultsLimit: limit,
      },
    );
    return this.parseNotesResponse(response);
  }

  private async listNotesInFolder(folderId: string): Promise<Note[]> {
    const response = await this.cloudKitRequest(
      'POST',
      '/database/1/com.apple.notes/production/private/records/query',
      {
        query: {
          recordType: 'Note',
          filterBy: [{ fieldName: 'folder', comparator: 'EQUALS', fieldValue: { value: folderId } }],
        },
      },
    );
    return this.parseNotesResponse(response);
  }

  private async getNote(noteId: string): Promise<Note | null> {
    try {
      const response = await this.cloudKitRequest(
        'POST',
        '/database/1/com.apple.notes/production/private/records/lookup',
        { records: [{ recordName: noteId }] },
      );
      const notes = this.parseNotesResponse(response);
      return notes[0] || null;
    } catch {
      return null;
    }
  }

  private async createNote(note: Partial<Note>): Promise<Note> {
    const recordName = `note-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const response = await this.cloudKitRequest(
      'POST',
      '/database/1/com.apple.notes/production/private/records/modify',
      {
        operations: [{
          operationType: 'create',
          record: {
            recordType: 'Note',
            recordName,
            fields: {
              title: { value: note.title || 'Untitled' },
              body: { value: note.body || '' },
              folder: { value: note.folder || 'Notes' },
              isPinned: { value: note.isPinned ? 1 : 0 },
            },
          },
        }],
      },
    );

    return {
      recordName,
      title: note.title || 'Untitled',
      body: note.body || '',
      snippet: (note.body || '').slice(0, 200),
      folder: note.folder || 'Notes',
      isPinned: note.isPinned || false,
      isLocked: false,
      hasChecklist: (note.body || '').includes('- [ ]'),
      attachmentCount: 0,
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
      sharedWith: [],
    };
  }

  private async updateNote(noteId: string, updates: Partial<Note>): Promise<Note> {
    const existing = await this.getNote(noteId);
    if (!existing) throw new Error(`Note ${noteId} not found`);

    const fields: Record<string, { value: unknown }> = {};
    if (updates.title) fields.title = { value: updates.title };
    if (updates.body) fields.body = { value: updates.body };
    if (updates.folder) fields.folder = { value: updates.folder };
    if (updates.isPinned !== undefined) fields.isPinned = { value: updates.isPinned ? 1 : 0 };

    await this.cloudKitRequest(
      'POST',
      '/database/1/com.apple.notes/production/private/records/modify',
      {
        operations: [{
          operationType: 'update',
          record: { recordType: 'Note', recordName: noteId, fields },
        }],
      },
    );

    return { ...existing, ...updates, modified: new Date().toISOString() };
  }

  private async deleteNote(noteId: string): Promise<{ deleted: boolean }> {
    try {
      await this.cloudKitRequest(
        'POST',
        '/database/1/com.apple.notes/production/private/records/modify',
        {
          operations: [{
            operationType: 'delete',
            record: { recordName: noteId },
          }],
        },
      );
      return { deleted: true };
    } catch {
      return { deleted: false };
    }
  }

  private async searchNotes(query: string): Promise<Note[]> {
    const allNotes = await this.listNotes({ limit: 500 });
    const q = query.toLowerCase();
    return allNotes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.folder.toLowerCase().includes(q),
    );
  }

  private async listFolders(): Promise<NoteFolder[]> {
    const response = await this.cloudKitRequest(
      'POST',
      '/database/1/com.apple.notes/production/private/records/query',
      { query: { recordType: 'Folder' } },
    );
    return this.parseFoldersResponse(response);
  }

  private async shareNote(noteId: string, email: string): Promise<{ shared: boolean; shareUrl?: string }> {
    // CloudKit sharing requires creating a share record
    const shareRecordName = `share-${noteId}-${Date.now()}`;
    try {
      await this.cloudKitRequest(
        'POST',
        '/database/1/com.apple.notes/production/private/records/modify',
        {
          operations: [{
            operationType: 'create',
            record: {
              recordType: 'cloudkit.share',
              recordName: shareRecordName,
              fields: {
                participants: { value: [{ emailAddress: email, permission: 'READ_WRITE' }] },
              },
            },
          }],
        },
      );
      return { shared: true, shareUrl: `https://www.icloud.com/notes/${shareRecordName}` };
    } catch {
      return { shared: false };
    }
  }

  private async exportNote(noteId: string, format: string): Promise<{ data: string; format: string }> {
    const note = await this.getNote(noteId);
    if (!note) throw new Error(`Note ${noteId} not found`);

    switch (format) {
      case 'markdown':
        return { data: `# ${note.title}\n\n${note.body}`, format: 'markdown' };
      case 'html':
        return { data: `<h1>${note.title}</h1>\n${note.body}`, format: 'html' };
      case 'text':
        return { data: `${note.title}\n\n${note.body}`, format: 'text' };
      default:
        return { data: JSON.stringify(note, null, 2), format: 'json' };
    }
  }

  // --- CloudKit HTTP helpers ---

  private async cloudKitRequest(method: string, path: string, body: unknown): Promise<unknown> {
    const url = `${this.cloudKitBaseUrl}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Apple-CloudKit-Request-KeyID': this.config.auth.appleId,
        'X-Apple-CloudKit-Request-SignatureV1': this.config.auth.sessionToken || '',
        'Origin': 'https://www.icloud.com',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(`CloudKit request failed: ${response.status}`);
    }

    return response.json();
  }

  private parseNotesResponse(response: unknown): Note[] {
    const data = response as { records?: Array<{ recordName: string; fields: Record<string, { value: unknown }> }> };
    return (data.records || []).map((r) => ({
      recordName: r.recordName,
      title: String(r.fields?.title?.value || 'Untitled'),
      body: String(r.fields?.body?.value || ''),
      snippet: String(r.fields?.body?.value || '').slice(0, 200),
      folder: String(r.fields?.folder?.value || 'Notes'),
      isPinned: r.fields?.isPinned?.value === 1,
      isLocked: r.fields?.isLocked?.value === 1,
      hasChecklist: String(r.fields?.body?.value || '').includes('- [ ]'),
      attachmentCount: Number(r.fields?.attachmentCount?.value || 0),
      created: String(r.fields?.created?.value || new Date().toISOString()),
      modified: String(r.fields?.modified?.value || new Date().toISOString()),
      sharedWith: [],
    }));
  }

  private parseFoldersResponse(response: unknown): NoteFolder[] {
    const data = response as { records?: Array<{ recordName: string; fields: Record<string, { value: unknown }> }> };
    return (data.records || []).map((r) => ({
      recordName: r.recordName,
      name: String(r.fields?.name?.value || 'Untitled'),
      noteCount: Number(r.fields?.noteCount?.value || 0),
      parentFolder: r.fields?.parentFolder?.value as string | undefined,
    }));
  }
}
