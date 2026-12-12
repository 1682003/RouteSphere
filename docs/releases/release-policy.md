# RouteSphere Release Management Policy

## Versioning

Use Semantic Versioning:

MAJOR.MINOR.PATCH

- MAJOR: incompatible API or behavior changes.
- MINOR: backward-compatible functionality.
- PATCH: backward-compatible bug fixes.

## Release preparation

1. Confirm the target commit.
2. Verify tests.
3. Verify database migrations.
4. Review API compatibility.
5. Review security changes.
6. Update release notes.
7. Verify deployment configuration.
8. Create an annotated Git tag.
9. Publish the release through GitHub.

## Tag convention

Use:

v1.0.0
v1.1.0
v1.1.1

Example:

git tag -a v1.0.0 -m "RouteSphere 1.0.0"
git push origin v1.0.0

Do not create a release tag until the release is actually verified.

## Rollback

A rollback must consider:

- Application image version.
- Database migration compatibility.
- Data integrity.
- Background processing.
- External integration effects.
- Configuration compatibility.

Do not assume reverting application code automatically reverses database migrations.