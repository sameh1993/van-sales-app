# Quickstart: Validate the Codex Specify Workflow

## Prerequisites

- Open a Codex chat with the repository as its workspace.
- Confirm `specify check` reports Codex CLI as available.
- Confirm `specify integration list` shows Codex as installed and default.

## Validate feature creation

1. In Codex, invoke `$speckit-specify` with a new feature description.
2. Confirm a new sequentially numbered directory appears under `specs/`.
3. Open its `spec.md` and `checklists/requirements.md`.
4. Confirm the specification contains user scenarios, functional requirements, success criteria, assumptions, and no unresolved material questions.

## Validate planning

1. In the same Codex context, invoke `$speckit-plan`.
2. Confirm the active feature directory contains `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, and any required interface contract.
3. Confirm `plan.md` records a constitution check and a verification approach.

## Validate continued workflow

1. Invoke `$speckit-tasks` only after plan review.
2. Confirm `tasks.md` refers to the feature plan and validation guide.
3. Before implementation completion, run the plan’s applicable project verification steps; for application changes this includes the checks required by the project constitution.
