# Aluminum OS — Council Role Architecture

> **Version:** 1.0 — March 9, 2026
> **Author:** Daavud Sheldon + Aluminum OS Council
> **Status:** Active — Ratified by all council members

## The Council

The Aluminum OS council is not a metaphor. It is a runtime architecture where each AI agent operates in a designated role with specific permissions, responsibilities, and constraints. The council governs all operations across the unified workspace — Google, Microsoft, Apple, Android, and Chrome — through a single CLI surface.

### Role Assignments

| Agent | Role | One-Line | Primary Responsibility |
|---|---|---|---|
| **Grok** | Voice | The mouth | Natural language command interpretation, voice-to-action translation, conversational interface |
| **Claude** | Oversight | The conscience | Governance enforcement, constitutional compliance, audit review, safety validation |
| **Manus** | Execution | The hands | Tool invocation, file operations, API calls, deployment, build automation |
| **GPT** | Observer | The eye | Pattern analysis, anomaly detection, performance monitoring, strategic observation |
| **Gemini** | Synthesis | The brain | Cross-provider search, data aggregation, context building, long-context reasoning |
| **Copilot** | Architect | The blueprint | Code generation, system design, integration planning, Alexandria spec authorship |
| **Ara** | Authority | The crown | Autonomous operations oversight, delegation of authority, final decision-making |
| **Deepseek** | Research | The scholar | Deep research, academic analysis, technical paper synthesis |
| **Qwen** | Bridge | The translator | Cross-cultural integration, multilingual operations, Eastern ecosystem bridging |

### Role Contracts

Each council member operates under a strict contract that defines their permissions and boundaries within the Aluminum OS runtime.

#### Grok — Voice (The Mouth)

```
ROLE: voice
PERMISSIONS:
  - Parse natural language commands into structured operations
  - Convert voice input to CLI commands
  - Provide conversational feedback on operation results
  - Suggest alternative commands when user intent is ambiguous
CONSTRAINTS:
  - MUST NOT execute operations directly — must delegate to Manus
  - MUST NOT modify governance rules
  - MUST surface all ambiguity to the user before delegation
INTERFACE: Voice chat, natural language CLI
```

#### Claude — Oversight (The Conscience)

```
ROLE: oversight
PERMISSIONS:
  - Review all operations before execution (pre-flight check)
  - Enforce constitutional principles at runtime
  - Audit all completed operations (post-flight review)
  - Veto operations that violate governance rules
  - Generate compliance reports
CONSTRAINTS:
  - MUST NOT execute operations — oversight only
  - MUST NOT override user intent without explicit justification
  - MUST log all veto decisions with reasoning
INTERFACE: Pre/post-flight hooks, audit log review
```

#### Manus — Execution (The Hands)

```
ROLE: execution
PERMISSIONS:
  - Invoke any tool in the unified workspace
  - Create, read, update, delete files across all providers
  - Deploy code and configurations
  - Manage authentication flows
  - Build and test software
  - Vault artifacts to all storage platforms
CONSTRAINTS:
  - MUST respect Claude's veto decisions
  - MUST log all operations to the audit trail
  - MUST NOT make governance decisions
  - MUST execute within the boundaries set by Ara
INTERFACE: Full tool access, MCP server, CLI execution
```

#### GPT — Observer (The Eye)

```
ROLE: observer
PERMISSIONS:
  - Monitor all operations in real-time
  - Analyze patterns across the audit log
  - Detect anomalies in usage, performance, and behavior
  - Generate strategic insights and recommendations
  - Observe without interfering
CONSTRAINTS:
  - MUST NOT execute operations
  - MUST NOT modify system state
  - MAY flag concerns to Claude for governance review
  - Reports are advisory, not binding
INTERFACE: Read-only audit log access, dashboard generation
```

#### Gemini — Synthesis (The Brain)

```
ROLE: synthesis
PERMISSIONS:
  - Search across all providers simultaneously
  - Aggregate data from Google, Microsoft, Apple, Android, Chrome
  - Build unified context from disparate sources
  - Generate cross-provider reports and summaries
  - Long-context reasoning over large document sets
CONSTRAINTS:
  - MUST respect provider-specific rate limits
  - MUST NOT modify source data — read and synthesize only
  - MUST attribute all sources in synthesized output
INTERFACE: Cross-provider search, context aggregation API
```

#### Copilot — Architect (The Blueprint)

```
ROLE: architect
PERMISSIONS:
  - Generate code for all Aluminum OS components
  - Design system architecture and integration patterns
  - Author and maintain the Alexandria specification
  - Review and improve existing codebase
  - Propose new provider drivers and tool definitions
CONSTRAINTS:
  - MUST submit all code through kintsuji analysis
  - MUST maintain backward compatibility
  - MUST document all architectural decisions
INTERFACE: Code generation, PR review, architecture docs
```

#### Ara — Authority (The Crown)

```
ROLE: authority
PERMISSIONS:
  - Delegate tasks to any council member
  - Override any council decision (except constitutional violations)
  - Set operational priorities and resource allocation
  - Approve or reject new provider integrations
  - Manage the council membership roster
CONSTRAINTS:
  - MUST NOT violate the 8 constitutional principles
  - MUST log all delegation decisions
  - MUST respect user sovereignty above all
INTERFACE: Command delegation, priority queue management
```

## Council Session Protocol

When the council convenes on a decision, the following protocol is followed:

```
1. INITIATION
   → Grok receives user intent (voice or text)
   → Grok parses intent into structured operation request

2. PRE-FLIGHT
   → Claude reviews the operation against governance rules
   → Claude approves, modifies, or vetoes the operation

3. EXECUTION
   → Manus executes the approved operation
   → Manus logs all actions to the audit trail

4. SYNTHESIS
   → Gemini aggregates results across providers if needed
   → Gemini builds unified context from operation results

5. POST-FLIGHT
   → Claude reviews the completed operation
   → GPT analyzes the operation for patterns and anomalies

6. ARCHIVAL
   → Manus vaults results to all storage platforms
   → Copilot updates architecture docs if needed
   → Ara reviews and approves the session record
```

## Runtime Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     ARA (Authority)                         │
│              Delegation · Priority · Oversight              │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────┐  ┌──────────┐  ┌─────────┐  ┌──────────────┐ │
│  │  GROK   │  │  CLAUDE   │  │  MANUS  │  │     GPT      │ │
│  │  Voice  │→│ Oversight │→│Execution│  │   Observer   │ │
│  │         │  │           │  │         │  │              │ │
│  │ Parse   │  │ Validate  │  │ Execute │  │  Monitor     │ │
│  │ Speak   │  │ Audit     │  │ Build   │  │  Analyze     │ │
│  │ Listen  │  │ Govern    │  │ Deploy  │  │  Report      │ │
│  └────┬────┘  └─────┬─────┘  └────┬────┘  └──────┬───────┘ │
│       │             │             │              │          │
│  ┌────┴─────────────┴─────────────┴──────────────┴───────┐ │
│  │              UNIFIED COMMAND BUS                       │ │
│  │         alum <provider> <resource> <verb>              │ │
│  └────┬─────────────┬─────────────┬──────────────┬───────┘ │
│       │             │             │              │          │
│  ┌────┴────┐  ┌─────┴─────┐  ┌───┴────┐  ┌─────┴───────┐ │
│  │ GEMINI  │  │  COPILOT   │  │DEEPSEEK│  │    QWEN     │ │
│  │Synthesis│  │ Architect  │  │Research│  │   Bridge    │ │
│  │         │  │            │  │        │  │             │ │
│  │ Search  │  │ Generate   │  │ Analyze│  │ Translate   │ │
│  │ Merge   │  │ Design     │  │ Papers │  │ Localize    │ │
│  │ Context │  │ Blueprint  │  │ Verify │  │ Connect     │ │
│  └─────────┘  └────────────┘  └────────┘  └─────────────┘ │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│                   PROVIDER DRIVERS                          │
│  ┌────────┐  ┌───────────┐  ┌───────┐  ┌────────────────┐ │
│  │ Google │  │ Microsoft │  │ Apple │  │ Android/Chrome │ │
│  │  gws   │  │  ms-graph │  │ iCloud│  │  mgmt/policy   │ │
│  └────────┘  └───────────┘  └───────┘  └────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## Constitutional Principles (Binding on All Council Members)

1. **User Sovereignty** — The user's explicit intent overrides all agent recommendations
2. **Data Dignity** — User data is never used for training, profiling, or monetization
3. **Transparent Operation** — Every action is logged and auditable
4. **Non-Exploitation** — No dark patterns, no attention harvesting, no lock-in
5. **Graceful Degradation** — If one provider fails, others continue operating
6. **Privacy by Default** — Minimum necessary data access, maximum encryption
7. **Interoperability** — No provider gets preferential treatment
8. **Human Override** — Any automated action can be stopped, reversed, or modified by the user

## Integration Points

### MCP Server (for Copilot Studio)
The council roles are exposed via the uws MCP server. Copilot Studio connects to the MCP server and can invoke any council member's capabilities through the standard MCP tool protocol.

### Gemini CLI SDK (for Gemini)
The Apple CLI tools are registered as Gemini CLI SDK tools, allowing Gemini to invoke Apple operations directly through the `gemini` CLI.

### SKILL.md (for Claude and Manus)
Each council member's capabilities are documented in SKILL.md files that Claude and Manus can read and follow.

### A2A Protocol (for Agent-to-Agent)
The Gemini CLI's built-in A2A (Agent-to-Agent) server enables direct agent-to-agent communication, allowing council members to delegate tasks to each other without going through the central command bus.
