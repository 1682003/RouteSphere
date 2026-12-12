# Contributing to RouteSphere

## Project principles

RouteSphere is a multi-service logistics and fleet management platform.

All changes must preserve:

- Tenant isolation.
- Server-side validation.
- Authentication and authorization.
- Database transaction integrity.
- Idempotency where appropriate.
- Safe error handling.
- Secret management.
- Automated testing.
- Operational documentation.

## Branch strategy

The integration branch is master.

Use dedicated branches for all normal development.

| Type | Naming convention |
|---|---|
| Feature | feature/description |
| Bug fix | fix/description |
| Assessment | assessment/NN-description |
| Documentation | docs/description |
| Hotfix | hotfix/description |
| Release | release/version |

Examples:

- feature/driver-assignment
- fix/tenant-isolation
- assessment/10-git-collaboration
- docs/api-guide
- hotfix/tracking-authentication
- release/1.1.0

## Development workflow

1. Synchronize master with origin.
2. Create a dedicated branch.
3. Implement one logical change.
4. Add or update automated tests.
5. Run the relevant test suites.
6. Inspect the complete diff.
7. Commit with a meaningful message.
8. Push the branch.
9. Open a pull request.
10. Address review feedback.
11. Merge after required checks and approvals.

## Commit message convention

Use these prefixes:

| Prefix | Meaning |
|---|---|
| feat | New functionality |
| fix | Bug correction |
| docs | Documentation |
| test | Tests |
| refactor | Code restructuring |
| perf | Performance |
| build | Build configuration |
| ci | CI/CD |
| chore | Maintenance |
| security | Security improvement |

Examples:

- feat: add driver assignment endpoint
- fix: enforce tenant filtering in shipment queries
- test: cover route optimization edge cases
- docs: document tracking API
- build: improve backend container configuration

Avoid vague commit messages such as update, final, changes and done.

## Pull request requirements

Every pull request should contain:

- Problem statement.
- Implementation summary.
- Related issue.
- Testing performed.
- Database migration impact.
- API compatibility impact.
- Security implications.
- Documentation updates.
- Evidence for infrastructure changes.

## Code review requirements

Reviewers must examine:

- Correctness.
- Maintainability.
- Authorization.
- Tenant isolation.
- Input validation.
- Database consistency.
- Error handling.
- Automated tests.
- Documentation.
- Performance where relevant.

## Route optimization review

Changes to routing logic require additional review of:

- Coordinate validation.
- Capacity constraints.
- Time windows.
- Stop ordering.
- Distance and duration units.
- Duplicate stops.
- Empty inputs.
- Infeasible routes.
- Deterministic behavior.
- Performance on representative inputs.

## Database changes

Database changes require:

- Ordered migrations.
- Constraints and indexes where appropriate.
- Transaction safety.
- Tenant isolation review.
- Recovery considerations.
- Migration verification.

Never silently rewrite migrations already applied in shared environments.

## Secrets

Never commit:

- .env
- .env.docker
- JWT secrets.
- Database passwords.
- Internal service tokens.
- Private keys.
- Production customer data.

Commit sanitized example configuration only.

## Merge policy

Preferred merge strategy: squash merge for ordinary feature branches.

Keep master deployable.

Protect master using GitHub repository settings.

Required review and CI enforcement must be configured on GitHub; repository files alone do not enforce those settings.