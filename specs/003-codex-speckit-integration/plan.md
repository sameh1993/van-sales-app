# Implementation Plan: Codex Specify Kit Integration

**Branch**: `003-codex-speckit-integration` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

## Summary

Make Spec Kit’s feature workflow available in Codex: a contributor can produce a specification, implementation plan, task list, and implementation artifacts inside the project’s numbered `specs/` folders. Codex becomes the default integration while existing AGY and OpenCode integrations remain available. The work affects only project workflow configuration and documentation artifacts; it does not change the Van Sales application, database, or production behavior.

**Current status**: The Codex integration is installed and selected as the default. This plan records the intended workflow, validation, and maintenance approach.

## Technical Context

**Language/Version**: PowerShell workflow scripts; Specify Kit 1.4.8; Codex CLI available locally.

**Primary Dependencies**: Specify Kit command-line tool and Codex skill discovery.

**Storage**: Repository files under `.specify/`, `.agents/skills/`, and feature artifacts under `specs/`.

**Testing**: `specify integration list`, `specify check`, feature creation workflow, plan setup workflow, and inspection of generated artifacts.

**Target Platform**: Windows development workstation using PowerShell and Codex.

**Project Type**: Development workflow integration for an existing server-rendered business application and a future sales application.

**Performance Goals**: Contributors can create or locate feature artifacts in one workflow with no manual template copying.

**Constraints**: Preserve `.specify/memory/constitution.md`, shared Spec Kit templates, existing AGY/OpenCode integrations, sequential feature numbering, and project-specific governance. Do not add application dependencies, alter the database, or modify runtime behavior.

**Scale/Scope**: One repository-level integration; nine core workflow skills and one feature artifact set per planned change.

## Constitution Check

### Pre-design gate

| Rule | Result | Evidence / handling |
|---|---|---|
| MVC and database layering | Pass | The integration creates planning artifacts only; it introduces no runtime code, SQL, service, controller, or route. |
| SSR and sales-tier split | Pass | No EJS, Bootstrap, Vue, Quasar, or `/app` asset is added or changed. |
| Permission-based RBAC | Pass | No protected application operation is changed. |
| Accounting and inventory rules | Pass | No financial, stock, tax, pricing, or reporting workflow is changed. Future such features must invoke their accounting checks during planning. |
| File and dependency discipline | Pass | Artifacts are requested planning documents and Specify-managed workflow files. No application package is added or upgraded. |
| Verification | Pass | Integration status and required tooling are checked; future changes must still follow the constitution’s route and test verification gates. |

### Post-design gate

Pass. The design remains workflow-only and adds no application runtime surface. The documented workflow requires each future feature plan to evaluate constitution compliance before implementation.

## Project Structure

### Documentation (this feature)

```text
specs/003-codex-speckit-integration/
├── spec.md
├── checklists/
│   └── requirements.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── contracts/
    └── codex-workflow.md
```

### Managed integration structure

```text
.specify/
├── integration.json                  # Installed and default integrations
├── init-options.json                 # Sequential feature numbering and Codex selection
├── memory/constitution.md             # Governing project rules
├── scripts/powershell/                # Feature, plan, and task scaffolding
└── templates/                         # Project-controlled artifact templates

.agents/skills/
├── speckit-specify/
├── speckit-plan/
├── speckit-tasks/
├── speckit-implement/
├── speckit-analyze/
├── speckit-clarify/
├── speckit-checklist/
├── speckit-constitution/
└── speckit-converge/

specs/
└── NNN-feature-name/                  # One artifact set per feature
```

**Structure Decision**: Use Specify Kit’s existing repository-level layout. The managed skills stay under `.agents/skills/`; all reviewable feature artifacts stay under `specs/`. No application source directory changes are necessary.

## Implementation Sequence

1. Inspect the existing Specify configuration and integrations; do not reinitialize the project.
2. Install the Codex integration alongside existing integrations, preserving shared templates.
3. Select Codex as the default integration and confirm its skill definitions are present.
4. Create a numbered feature specification and requirements checklist for each proposed change before implementation planning.
5. Generate the plan and design artifacts from the feature specification.
6. Generate tasks only after plan review, then implement within the approved task scope.
7. Run the integration and project verification checks before marking a workflow change complete.

## Complexity Tracking

No constitution violations or compensating complexity are introduced.
