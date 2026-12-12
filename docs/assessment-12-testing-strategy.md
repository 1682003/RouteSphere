# Assessment 12 — Testing Strategy and Quality Assurance

## Objective
Establish a repeatable testing strategy across the RouteSphere
frontend, Node.js API, route optimization service and tracking service.

## Existing automated test layers

| Layer | Technology | Test command | CI |
|---|---|---|---|
| Backend API | Node.js test runner + Supertest | npm test | Yes |
| Route service | pytest | python -m pytest | Yes |
| Tracking service | pytest | python -m pytest | Yes |
| Frontend E2E | Playwright | npm run test:e2e | Yes |
| Dependency/security checks | npm audit and CI security job | GitHub Actions | Yes |
| Container build | Docker | docker build / compose | Yes |

## Existing backend test coverage areas
- Authentication
- API behavior
- Dispatch
- Tracking
- Integrations
- AI tools
- Database behavior
- Document ingestion

## Test execution

Run backend tests:
    cd backend
    npm test

Run route-service tests:
    cd route-service
    python -m pytest -q

Run tracking-service tests:
    cd services/tracking
    python -m pytest -q

Run frontend end-to-end tests:
    cd frontend
    npm run test:e2e

## Quality gates
1. All test commands must exit successfully.
2. CI must pass before a change is considered accepted.
3. Failed tests must be investigated, not ignored.
4. Test output must be retained as evidence.
5. Secrets and environment files must never be committed.

## Limitations
This document records the existing test architecture and commands.
It does not claim a numeric code-coverage percentage. A coverage
percentage must only be reported after a coverage-enabled run.
