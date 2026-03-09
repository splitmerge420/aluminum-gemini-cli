/**
 * @license
 * Copyright 2026 Aluminum OS Council
 * SPDX-License-Identifier: Apache-2.0
 *
 * AluminumAppleBridge — The bridge between the Apple CLI TypeScript package
 * and the uws Rust core. This is the critical integration layer that makes
 * Apple a first-class Aluminum OS provider alongside Google and Microsoft.
 *
 * Architecture:
 *   Gemini CLI (TypeScript) → AluminumAppleBridge → uws MCP Server (Python) → uws (Rust)
 *   Copilot Studio → MCP → AluminumAppleBridge → Apple APIs
 *   Claude/Manus → SKILL.md → uws apple → AluminumAppleBridge → Apple APIs
 *
 * The bridge implements the Aluminum OS ProviderDriver contract:
 *   1. Unified auth flow (per-provider credentials, shared session management)
 *   2. Consistent JSON output format (AluminumProviderResult)
 *   3. Rate limiting and retry logic
 *   4. Offline cache with sync-on-reconnect
 *   5. Audit logging for governance compliance
 */

import { AppleProvider } from './providers/apple-provider.js';
import type { AppleProviderConfig, AluminumProviderResult, AppleAuthConfig } from './config/types.js';
import { DEFAULT_APPLE_CONFIG } from './config/types.js';
import { appleTools } from './tools/index.js';

interface BridgeConfig {
  /** Path to the uws binary for CLI delegation */
  uwsBinaryPath?: string;
  /** MCP server URL for remote provider access */
  mcpServerUrl?: string;
  /** Enable audit logging */
  auditLog: boolean;
  /** Audit log file path */
  auditLogPath: string;
  /** Enable offline cache */
  offlineCache: boolean;
  /** Cache directory */
  cacheDir: string;
}

interface AuditEntry {
  timestamp: string;
  provider: 'apple';
  resource: string;
  verb: string;
  agent: string;
  success: boolean;
  latencyMs: number;
  error?: string;
}

const DEFAULT_BRIDGE_CONFIG: BridgeConfig = {
  auditLog: true,
  auditLogPath: '~/.config/aluminum/audit.jsonl',
  offlineCache: true,
  cacheDir: '~/.config/aluminum/cache/apple',
};

export class AluminumAppleBridge {
  private provider: AppleProvider;
  private bridgeConfig: BridgeConfig;
  private auditEntries: AuditEntry[] = [];
  private cache: Map<string, { data: unknown; timestamp: number; ttl: number }> = new Map();

  constructor(authConfig: AppleAuthConfig, bridgeConfig?: Partial<BridgeConfig>) {
    const providerConfig: AppleProviderConfig = {
      ...DEFAULT_APPLE_CONFIG,
      auth: authConfig,
    };

    this.provider = new AppleProvider(providerConfig);
    this.bridgeConfig = { ...DEFAULT_BRIDGE_CONFIG, ...bridgeConfig };
  }

  /**
   * Execute an Apple operation through the Aluminum OS bridge.
   * This is the primary entry point for all AI agents.
   *
   * @param resource - Apple resource type (calendar, contacts, notes, etc.)
   * @param verb - Operation verb (list, get, create, update, delete, etc.)
   * @param params - Operation parameters
   * @param agent - Name of the calling agent (for audit logging)
   */
  async execute(
    resource: string,
    verb: string,
    params: Record<string, unknown> = {},
    agent = 'unknown',
  ): Promise<AluminumProviderResult> {
    const startTime = Date.now();

    // Check cache first
    const cacheKey = this.getCacheKey(resource, verb, params);
    if (this.bridgeConfig.offlineCache && verb === 'list' || verb === 'get') {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < cached.ttl) {
        const result = cached.data as AluminumProviderResult;
        result.metadata.cached = true;
        return result;
      }
    }

    // Execute through provider
    const result = await this.provider.execute(resource, verb, params);

    // Cache successful read operations
    if (result.success && (verb === 'list' || verb === 'get')) {
      this.cache.set(cacheKey, {
        data: result,
        timestamp: Date.now(),
        ttl: 60_000, // 1 minute default TTL
      });
    }

    // Audit log
    if (this.bridgeConfig.auditLog) {
      this.logAudit({
        timestamp: new Date().toISOString(),
        provider: 'apple',
        resource,
        verb,
        agent,
        success: result.success,
        latencyMs: Date.now() - startTime,
        error: result.success ? undefined : String((result.data as { error?: string })?.error),
      });
    }

    return result;
  }

  /**
   * Get all available Gemini CLI SDK tools for Apple services.
   * Used by the Gemini CLI tool discovery system.
   */
  getTools() {
    return appleTools;
  }

  /**
   * Get the provider capabilities manifest.
   * Used by AI agents for dynamic tool discovery.
   */
  getCapabilities(): Record<string, string[]> {
    return this.provider.listCapabilities();
  }

  /**
   * Run a health check on all Apple sub-providers.
   */
  async healthCheck(): Promise<Record<string, boolean>> {
    return this.provider.healthCheck();
  }

  /**
   * Generate the MCP tool manifest for this provider.
   * This is used by the uws MCP server to register Apple tools.
   */
  getMcpManifest(): Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
  }> {
    const capabilities = this.getCapabilities();
    const manifest: Array<{
      name: string;
      description: string;
      inputSchema: Record<string, unknown>;
    }> = [];

    for (const [resource, verbs] of Object.entries(capabilities)) {
      for (const verb of verbs) {
        manifest.push({
          name: `apple_${resource}_${verb}`,
          description: `Apple ${resource}: ${verb} operation`,
          inputSchema: {
            type: 'object',
            properties: {
              params: {
                type: 'object',
                description: `Parameters for the ${verb} operation on ${resource}`,
              },
            },
          },
        });
      }
    }

    return manifest;
  }

  /**
   * Export the CLI command surface for the uws Rust binary.
   * Returns the command tree that maps to `uws apple <resource> <verb>`.
   */
  getCliCommandTree(): Record<string, { verbs: string[]; description: string }> {
    const capabilities = this.getCapabilities();
    const tree: Record<string, { verbs: string[]; description: string }> = {};

    const descriptions: Record<string, string> = {
      calendar: 'iCloud Calendar — events, scheduling, availability',
      contacts: 'iCloud Contacts — people, groups, vCards',
      notes: 'iCloud Notes — notes, folders, sharing',
      reminders: 'iCloud Reminders — tasks, lists, completion',
      findmy: 'Find My — devices, friends, AirTags',
      shortcuts: 'Shortcuts — automations, workflows',
      homekit: 'HomeKit — smart home devices, scenes, automations',
      mail: 'iCloud Mail — messages, folders, rules',
      drive: 'iCloud Drive — files, folders, sharing',
    };

    for (const [resource, verbs] of Object.entries(capabilities)) {
      tree[resource] = {
        verbs,
        description: descriptions[resource] || `Apple ${resource}`,
      };
    }

    return tree;
  }

  /**
   * Get the council role configuration for this provider.
   * Maps each AI agent to its designated role in the Aluminum OS council.
   */
  getCouncilRoles(): Record<string, { role: string; capabilities: string[] }> {
    return {
      grok: {
        role: 'voice',
        capabilities: ['natural_language_commands', 'voice_to_action', 'conversational_interface'],
      },
      claude: {
        role: 'oversight',
        capabilities: ['audit_review', 'governance_enforcement', 'constitutional_compliance'],
      },
      manus: {
        role: 'execution',
        capabilities: ['tool_invocation', 'file_operations', 'api_calls', 'deployment'],
      },
      gpt: {
        role: 'observer',
        capabilities: ['pattern_analysis', 'anomaly_detection', 'performance_monitoring'],
      },
      gemini: {
        role: 'synthesis',
        capabilities: ['cross_provider_search', 'data_aggregation', 'context_building'],
      },
      copilot: {
        role: 'architect',
        capabilities: ['code_generation', 'system_design', 'integration_planning'],
      },
    };
  }

  // --- Private helpers ---

  private getCacheKey(resource: string, verb: string, params: Record<string, unknown>): string {
    return `apple:${resource}:${verb}:${JSON.stringify(params)}`;
  }

  private logAudit(entry: AuditEntry): void {
    this.auditEntries.push(entry);

    // In production, this would append to the audit log file
    if (this.auditEntries.length > 1000) {
      this.auditEntries = this.auditEntries.slice(-500);
    }
  }

  /**
   * Get recent audit entries for governance review.
   */
  getAuditLog(limit = 100): AuditEntry[] {
    return this.auditEntries.slice(-limit);
  }

  /**
   * Clear the cache (useful for testing or forced refresh).
   */
  clearCache(): void {
    this.cache.clear();
  }
}
