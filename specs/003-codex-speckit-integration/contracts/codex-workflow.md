# Codex Workflow Contract

## Purpose

This contract defines the contributor-facing sequence for project changes planned through Specify Kit in Codex.

## Inputs and outputs

| Stage | Contributor input | Required output | Entry condition |
|---|---|---|---|
| Specify | Plain-language feature description | `spec.md` and requirements checklist | None |
| Clarify | Answers to material open decisions | Updated, reviewable specification | A specification contains open decisions |
| Plan | Approved specification | `plan.md`, `research.md`, `data-model.md`, relevant contracts, and `quickstart.md` | Requirements checklist is complete |
| Tasks | Reviewed plan | `tasks.md` | Plan artifacts complete |
| Implement | Approved tasks | Source changes and verification evidence | Tasks are actionable and governance gates pass |

## Command vocabulary in Codex

```text
$speckit-specify <feature description>
$speckit-clarify
$speckit-plan
$speckit-tasks
$speckit-implement
```

## Required behavioral guarantees

- Feature artifacts are stored under the active numbered directory in `specs/`.
- Planning does not begin with unresolved material questions.
- A plan records constitution compliance before implementation begins.
- Task generation follows plan review.
- Application changes retain all project verification requirements; a workflow document is not evidence that application behavior works.
