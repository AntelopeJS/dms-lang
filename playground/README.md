# `playground`

A DMS project that loads `@antelopejs/dms-lang` from the parent folder, with editing on and a writable app layer. From the repository root, `pnpm dev` starts its backend on port 5010 and `pnpm frontend:dev` starts its dashboard on port 3001. It reads MongoDB at `MONGO_URL`, or `mongodb://localhost:27017` when that is unset.

## Requirements

<!-- antelopejs-docs-node:start -->

This package requires Node.js `>=24`.
<!-- antelopejs-docs-node:end -->

<!-- antelopejs-docs-compat:start -->

| Package                                     | Supported | Tested with |
| ------------------------------------------- | --------- | ----------- |
| `@antelopejs/dms`                           | `~0.31.0` | `0.31.16`   |
| `@antelopejs/interface-api`                 | `~0.4.0`  | `0.4.0`     |
| `@antelopejs/interface-api-util`            | `~0.4.0`  | `0.4.0`     |
| `@antelopejs/interface-core`                | `~0.5.2`  | `0.5.5`     |
| `@antelopejs/interface-data-api`            | `~0.9.2`  | `0.9.2`     |
| `@antelopejs/interface-database`            | `~0.4.6`  | `0.4.6`     |
| `@antelopejs/interface-database-decorators` | `~0.6.0`  | `0.6.0`     |
| `@antelopejs/interface-dms`                 | `~0.21.0` | `0.21.7`    |

<!-- antelopejs-docs-compat:end -->
