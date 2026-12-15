# Workflow Data Model: Codex Specify Kit Integration

This feature introduces no application database entities or schema changes. The following repository artifacts form the workflow data model.

## Integration configuration

| Field | Meaning | Validation |
|---|---|---|
| Installed integrations | Agent integrations available to the project | Includes Codex and preserves already installed integrations |
| Default integration | Integration used for active workflow rendering and defaults | Set to `codex` |
| Script type | Platform-specific Specify script convention | Uses PowerShell for this Windows project |

## Feature artifact set

| Artifact | Purpose | Relationship |
|---|---|---|
| `spec.md` | Business requirement and acceptance scope | One per numbered feature directory |
| `checklists/requirements.md` | Specification quality review | Validates `spec.md` before planning |
| `plan.md` | Technical approach, constitution gate, and structure | Derived from `spec.md` |
| `research.md` | Decisions and alternatives | Resolves technical planning questions |
| `data-model.md` | Data and artifact impact | Derived from the plan |
| `contracts/` | External interface expectations when applicable | Referenced by validation guidance |
| `quickstart.md` | End-to-end validation steps | References the other artifacts |
| `tasks.md` | Ordered implementation work | Created only after plan review |

## State transitions

```text
feature description
  → specification + requirements checklist
  → reviewed plan + design artifacts
  → implementation tasks
  → implementation and verification
```

The active feature pointer identifies which feature directory later workflow stages use. Creating a new feature changes the pointer but does not modify older feature artifacts.
