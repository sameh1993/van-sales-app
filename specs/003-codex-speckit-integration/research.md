# Research: Codex Specify Kit Integration

## Decision: Add Codex as an integration; do not run project initialization again

**Rationale**: The repository already contained a complete Specify Kit installation, project constitution, templates, feature history, and two integrations. Adding Codex through the integration lifecycle preserves those project assets and avoids reinitialization side effects.

**Alternatives considered**:

- Re-run initialization: rejected because it can refresh or overwrite existing shared infrastructure.
- Write a custom Codex prompt file: rejected because it would not register the maintained Specify workflow skills or integration status.

## Decision: Retain AGY and OpenCode, select Codex as default

**Rationale**: Existing team integrations remain usable, while Codex becomes the standard workflow for this project. Selecting a default keeps templates and enabled workflow behavior aligned to one agent.

**Alternatives considered**:

- Remove other integrations: rejected because no owner request required their removal and team portability would be lost.
- Keep AGY as default: rejected because the owner requested Codex integration for the workflow.

## Decision: Use Codex skill invocations for workflow stages

**Rationale**: The Codex integration exposes the Spec Kit workflow as skills: `$speckit-specify`, `$speckit-plan`, `$speckit-tasks`, and `$speckit-implement`, with supporting analysis and review skills. This keeps requirements, plans, and tasks in the same project-managed feature directory.

**Alternatives considered**:

- Run authoring workflow stages manually in the terminal: rejected because the workflow belongs in the coding agent; the terminal is only used for integration setup and verification.

## Decision: Keep sequential feature directories under `specs/`

**Rationale**: The project is already configured for sequential numbering and has existing feature directories. Sequential identifiers make active work and historical review easy to locate.

**Alternatives considered**:

- Timestamp-only feature identifiers: rejected because they would diverge from the existing convention.
