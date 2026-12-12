# Assessment 11 — CI/CD Pipeline

## Objective

Automate application quality checks, database integration tests,
dependency security audits, and container image builds.

## GitHub Actions workflow

File: `.github/workflows/ci.yml`

### Frontend
- Node.js 22 dependency installation
- ESLint
- Next.js production build
- Playwright Chromium E2E tests
- Test and evidence artifact upload

### Backend
- PostgreSQL 16 with pgvector
- Isolated CI database
- Restricted runtime role provisioning
- Database migrations
- Runtime table and sequence permissions
- Backend integration tests using the restricted runtime identity
- Administrative connection reserved for test fixture operations

### Route optimization
- Python 3.12
- Dependency installation
- Pytest with JUnit XML report

### Tracking
- Python 3.12
- Dependency installation
- API and unit tests
- JUnit XML report
- Database integration test currently excluded pending dedicated CI configuration

### Security
- Backend production npm dependency audit
- Frontend production npm dependency audit
- Python dependency audits for both services

### Docker
- Backend image build
- Frontend image build
- Route optimization image build
- Tracking image build

Docker images are built but not published.

## Security controls

- CI-only database credentials.
- Restricted PostgreSQL runtime identity.
- Runtime role has no superuser or RLS bypass privileges.
- GitHub workflow uses read-only repository permissions.
- Production environment files are not uploaded as artifacts.
- AI evaluation uses mock providers.
- No production deployment credentials are configured.

## Deployment limitations

Image publishing, staging deployment, and production deployment are not configured.

These require a registry, deployment target, protected credentials, and environment approval policies.

## Local verification

- Frontend E2E: 13 passed.
- Backend: 117 passed.
- Route optimization: 36 passed.
- Tracking API/unit tests: 9 passed.

These are local results, not GitHub Actions results.

## Completion criteria

Assessment 11 remains pending until:
1. Workflow syntax is validated.
2. GitHub Actions executes successfully.
3. All required jobs pass.
4. Dependency audit failures, if any, are investigated.
5. All four Docker images build successfully.
6. Workflow evidence is retained.

The excluded tracking database integration test must be addressed or explicitly accepted as a documented limitation.
