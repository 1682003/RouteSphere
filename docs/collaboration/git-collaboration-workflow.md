# RouteSphere Git Collaboration Workflow

## Branch architecture

master is the integration branch.

Development branches:

- feature/*
- fix/*
- assessment/*
- docs/*
- hotfix/*

## Standard workflow

Synchronize master before creating a branch.

Create a branch for one logical change.

Implement and test.

Inspect staged changes before committing.

Push the branch and open a pull request.

Complete review and required checks before merging.

## Conflict resolution

When Git reports a merge conflict:

1. Inspect git status.
2. Identify conflicted files.
3. Open each conflicted file.
4. Understand both changes.
5. Resolve the content intentionally.
6. Remove all conflict markers.
7. Run relevant tests.
8. Stage resolved files.
9. Complete the merge or rebase.

Never resolve conflicts by blindly accepting one side.

## Safe merge example

A feature branch should be synchronized with master before merging.

Use the repository's configured merge policy.

## Collaboration evidence

An isolated conflict demonstration is available at:

evidence/assessment-10/git-conflict-demo/

The demonstration does not alter application data.

## Enforcement limitations

Templates and CODEOWNERS define collaboration conventions.

They do not independently enforce branch protection, mandatory approvals,
signed commits, or required CI checks.

Those controls must be enabled in GitHub repository settings.