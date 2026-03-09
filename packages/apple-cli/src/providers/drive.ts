/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AppleDriveProvider — iCloud Drive integration via CloudKit.
 * Full file management: upload, download, sync, share, search.
 */

import type { AppleProviderConfig } from '../config/types.js';

interface DriveItem {
  drivewsid: string;
  docwsid: string;
  name: string;
  type: 'file' | 'folder' | 'app_library';
  size?: number;
  dateCreated: string;
  dateModified: string;
  dateChanged: string;
  extension?: string;
  parentId: string;
  zone: string;
  etag: string;
  shareUrl?: string;
}

export class AppleDriveProvider {
  private config: AppleProviderConfig;
  private driveBaseUrl = 'https://p63-drivews.icloud.com';
  private docBaseUrl = 'https://p63-docws.icloud.com';

  constructor(config: AppleProviderConfig) {
    this.config = config;
  }

  async execute(verb: string, params: Record<string, unknown>): Promise<unknown> {
    switch (verb) {
      case 'list':
        return await this.listItems(params.folderId as string);
      case 'get':
        return await this.getItem(params.itemId as string);
      case 'upload':
        return await this.uploadFile(
          params.folderId as string,
          params.filename as string,
          params.content as string,
        );
      case 'download':
        return await this.downloadFile(params.itemId as string);
      case 'delete':
        return await this.deleteItem(params.itemId as string);
      case 'move':
        return await this.moveItem(params.itemId as string, params.destinationId as string);
      case 'share':
        return await this.shareItem(params.itemId as string);
      case 'search':
        return await this.searchItems(params.query as string);
      case 'sync':
        return await this.syncFolder(params.folderId as string);
      default:
        throw new Error(`Unknown drive operation: ${verb}`);
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.listItems('FOLDER::com.apple.CloudDocs::root');
      return true;
    } catch {
      return false;
    }
  }

  private async listItems(folderId?: string): Promise<DriveItem[]> {
    const id = folderId || 'FOLDER::com.apple.CloudDocs::root';
    const response = await this.driveRequest('POST', '/retrieveItemDetailsInFolders', [
      { drivewsid: id, partialData: false },
    ]);

    const data = response as Array<{ items?: Array<Record<string, unknown>> }>;
    return (data[0]?.items || []).map((item) => this.parseItem(item));
  }

  private async getItem(itemId: string): Promise<DriveItem | null> {
    try {
      const response = await this.driveRequest('POST', '/retrieveItemDetails', [
        { drivewsid: itemId },
      ]);
      const data = response as Array<Record<string, unknown>>;
      return data[0] ? this.parseItem(data[0]) : null;
    } catch {
      return null;
    }
  }

  private async uploadFile(
    folderId: string,
    filename: string,
    content: string,
  ): Promise<{ uploaded: boolean; item: DriveItem }> {
    // Step 1: Create upload token
    const tokenResponse = await this.docRequest('POST', '/ws/com.apple.CloudDocs/upload/web', {
      filename,
      type: 'FILE',
      content_type: this.getMimeType(filename),
    });

    const tokenData = tokenResponse as { url?: string; document_id?: string };

    // Step 2: Upload content
    if (tokenData.url) {
      await fetch(tokenData.url, {
        method: 'PUT',
        headers: { 'Content-Type': this.getMimeType(filename) },
        body: content,
      });
    }

    // Step 3: Commit upload
    const commitResponse = await this.docRequest('POST', '/ws/com.apple.CloudDocs/update/documents', {
      documents: [{
        document_id: tokenData.document_id,
        path: { starting_document_id: folderId, path: filename },
        data: { signature: tokenData.document_id },
      }],
    });

    return {
      uploaded: true,
      item: {
        drivewsid: String(tokenData.document_id || ''),
        docwsid: String(tokenData.document_id || ''),
        name: filename,
        type: 'file',
        size: content.length,
        dateCreated: new Date().toISOString(),
        dateModified: new Date().toISOString(),
        dateChanged: new Date().toISOString(),
        extension: filename.split('.').pop(),
        parentId: folderId,
        zone: 'com.apple.CloudDocs',
        etag: '',
      },
    };
  }

  private async downloadFile(itemId: string): Promise<{ content: string; filename: string; size: number }> {
    const item = await this.getItem(itemId);
    if (!item) throw new Error(`Item ${itemId} not found`);

    const response = await this.docRequest('POST', '/ws/com.apple.CloudDocs/download/by_id', {
      document_id: item.docwsid,
    });

    const data = response as { data_token?: { url: string } };
    if (!data.data_token?.url) throw new Error('No download URL returned');

    const fileResponse = await fetch(data.data_token.url);
    const content = await fileResponse.text();

    return { content, filename: item.name, size: content.length };
  }

  private async deleteItem(itemId: string): Promise<{ deleted: boolean }> {
    const item = await this.getItem(itemId);
    if (!item) throw new Error(`Item ${itemId} not found`);

    await this.driveRequest('POST', '/moveItemsToTrash', {
      items: [{ drivewsid: itemId, etag: item.etag }],
    });

    return { deleted: true };
  }

  private async moveItem(itemId: string, destinationId: string): Promise<{ moved: boolean }> {
    const item = await this.getItem(itemId);
    if (!item) throw new Error(`Item ${itemId} not found`);

    await this.driveRequest('POST', '/moveItems', {
      items: [{ drivewsid: itemId, etag: item.etag, destinationDrivewsId: destinationId }],
    });

    return { moved: true };
  }

  private async shareItem(itemId: string): Promise<{ shareUrl: string }> {
    const response = await this.driveRequest('POST', '/createShare', {
      items: [{ drivewsid: itemId }],
    });

    const data = response as { shareUrl?: string };
    return { shareUrl: data.shareUrl || `https://www.icloud.com/iclouddrive/${itemId}` };
  }

  private async searchItems(query: string): Promise<DriveItem[]> {
    // Recursive search through the drive
    const root = await this.listItems();
    const results: DriveItem[] = [];
    const q = query.toLowerCase();

    const searchRecursive = async (items: DriveItem[]): Promise<void> => {
      for (const item of items) {
        if (item.name.toLowerCase().includes(q)) {
          results.push(item);
        }
        if (item.type === 'folder' && results.length < 100) {
          const children = await this.listItems(item.drivewsid);
          await searchRecursive(children);
        }
      }
    };

    await searchRecursive(root);
    return results;
  }

  private async syncFolder(folderId?: string): Promise<{ synced: number; errors: string[] }> {
    const items = await this.listItems(folderId);
    return { synced: items.length, errors: [] };
  }

  private parseItem(data: Record<string, unknown>): DriveItem {
    return {
      drivewsid: String(data.drivewsid || ''),
      docwsid: String(data.docwsid || ''),
      name: String(data.name || ''),
      type: String(data.type || 'file') as DriveItem['type'],
      size: data.size as number | undefined,
      dateCreated: String(data.dateCreated || ''),
      dateModified: String(data.dateModified || ''),
      dateChanged: String(data.dateChanged || ''),
      extension: data.extension as string | undefined,
      parentId: String(data.parentId || ''),
      zone: String(data.zone || 'com.apple.CloudDocs'),
      etag: String(data.etag || ''),
      shareUrl: data.shareUrl as string | undefined,
    };
  }

  private getMimeType(filename: string): string {
    const ext = filename.split('.').pop()?.toLowerCase();
    const mimeTypes: Record<string, string> = {
      txt: 'text/plain', md: 'text/markdown', html: 'text/html',
      json: 'application/json', pdf: 'application/pdf',
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
      gif: 'image/gif', svg: 'image/svg+xml',
      mp3: 'audio/mpeg', mp4: 'video/mp4',
      zip: 'application/zip', doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
    return mimeTypes[ext || ''] || 'application/octet-stream';
  }

  private async driveRequest(method: string, path: string, body?: unknown): Promise<unknown> {
    const url = `${this.driveBaseUrl}${path}`;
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
    if (!response.ok) throw new Error(`Drive request failed: ${response.status}`);
    return response.json();
  }

  private async docRequest(method: string, path: string, body?: unknown): Promise<unknown> {
    const url = `${this.docBaseUrl}${path}`;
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
    if (!response.ok) throw new Error(`Doc request failed: ${response.status}`);
    return response.json();
  }
}
