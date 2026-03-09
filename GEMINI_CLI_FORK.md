# Gemini CLI Fork — The Aluminum OS Edition

> **Version:** 1.0 — March 9, 2026
> **Author:** Daavud Sheldon + Aluminum OS Council
> **Status:** Active — Forked from `google-gemini/gemini-cli`

## Overview

This is the Aluminum OS fork of the official Google Gemini CLI. It has been extended to serve as the primary TypeScript-based runtime for the Aluminum OS, integrating seamlessly with the `uws` Rust core and the broader council architecture.

### Key Enhancements

- **Aluminum OS Provider Model:** The CLI has been extended with a provider model that allows for the integration of third-party services like the Apple CLI.
- **Council Integration:** The CLI is fully aware of the Aluminum OS council and its roles, delegating tasks to the appropriate agent.
- **A2A (Agent-to-Agent) Protocol:** The built-in A2A server is used for direct communication between council members.
- **Unified Auth:** The CLI uses the Aluminum OS unified auth system to manage credentials for all providers.
- **Cross-Platform:** The CLI runs on macOS, Linux, and Windows, providing a consistent experience across all platforms.

## Architecture

The Gemini CLI fork is a TypeScript monorepo with the following key packages:

- **`@google/gemini-cli`:** The core CLI application.
- **`@google/gemini-cli-sdk`:** The SDK for building tools and agents.
- **`@google/gemini-cli-a2a`:** The Agent-to-Agent communication server.
- **`@aluminum/apple-cli`:** The Aluminum OS provider for the Apple ecosystem.

### The Aluminum OS Bridge

The `AluminumAppleBridge` in the `@aluminum/apple-cli` package is the key integration point. It connects the Gemini CLI to the `uws` Rust core and the Apple ecosystem, providing a unified command surface for all operations.

## Command Reference

The Gemini CLI fork retains all the original `gemini` commands, but adds the `alum` command for accessing Aluminum OS providers.

```bash
# Run a Gemini prompt
gemini prompt "What is the meaning of life?"

# List all Apple calendars
alum apple calendar list

# Create a new Google Doc
alum google docs create --title "My New Doc"

# Send an email with Microsoft Outlook
alum microsoft mail send --to "daavud@sheldon.com" --subject "Hello"
```

## Council Integration

The Gemini CLI fork is a key component of the Aluminum OS council, serving as the primary runtime for TypeScript-based agents and tools. It integrates with the council in the following ways:

- **Gemini (Synthesis):** The CLI is the native environment for the Gemini agent, allowing it to perform cross-provider search and data aggregation.
- **Copilot (Architect):** The CLI is used by Copilot to generate TypeScript code for new providers and tools.
- **Manus (Execution):** Manus can invoke the `gemini` and `alum` commands to execute operations.
- **A2A Protocol:** The A2A server enables direct communication between Gemini and other council members.

## Future Development

The Gemini CLI fork will continue to be developed in parallel with the official Google Gemini CLI. The Aluminum OS council will contribute enhancements back to the upstream project where possible, while maintaining the Aluminum OS-specific extensions in this fork.
