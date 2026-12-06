# sekai-viewer-reborn Documentation

Repository-specific documentation lives here. Workspace-shared knowledge lives
in the workspace-root `docs/` (see its `README.md`):

- Cross-repo SDK integration workflow → workspace `docs/cross-repository/sdk-integration.md`
- Game data facts → workspace `docs/game-data-knowledge/`

Follow the Documentation Placement rules in the root workspace `AGENTS.md`
before writing new documentation; update existing files instead of creating
duplicates.

## Instructions (agent guidance)

Read with `AGENTS.md`; see [`instructions/README.md`](instructions/README.md).

## Top-level documents

- [`DESIGN.md`](../DESIGN.md): highest-priority visual/component specification.
- [`article-announcements-contract-decision.md`](article-announcements-contract-decision.md): Game News (`userInformations`) migration contract decision for issue #303.
- [`content-site-ui-conventions.md`](content-site-ui-conventions.md):
  content-site UI architecture and styling rules.
- [`tools-site-ui-conventions.md`](tools-site-ui-conventions.md):
  tools-site surfaces, page layouts, stacking tables, and control rules.
- [`roadmap.md`](roadmap.md): high-level platform direction.

## media-lab

- [`media-lab/api-contract-audit.md`](media-lab/api-contract-audit.md):
  StoryReader/3D asset contract audit and data-source decision (issue #256).
- [`media-lab/model-bundle-manifest.md`](media-lab/model-bundle-manifest.md):
  3D model bundle manifest and region index contract, published layout, and
  what the asset pipeline has to write (issue #262).
- [`media-lab/chibi-player.md`](media-lab/chibi-player.md):
  Chibi (Spine 4.1) descriptor, player, viewer routes and license decision (issues #621, #622).
- [`media-lab/ui-conventions.md`](media-lab/ui-conventions.md):
  Media Lab page layouts on the shared Archive design language (home, Live2D studio).

## viewer-implementation

Implementation patterns, guides, and records:

- [`viewer-implementation/audio-download-pattern.md`](viewer-implementation/audio-download-pattern.md)
- [`viewer-implementation/card-thumbnail.md`](viewer-implementation/card-thumbnail.md)
- [`viewer-implementation/content-site-launch-readiness.md`](viewer-implementation/content-site-launch-readiness.md)
- [`viewer-implementation/content-site-update-notices.md`](viewer-implementation/content-site-update-notices.md)
- [`viewer-implementation/detail-page-design.md`](viewer-implementation/detail-page-design.md)
- [`viewer-implementation/docker-builds.md`](viewer-implementation/docker-builds.md)
- [`viewer-implementation/helm-deployments.md`](viewer-implementation/helm-deployments.md)
- [`viewer-implementation/i18n-translation-workflow.md`](viewer-implementation/i18n-translation-workflow.md)
- [`viewer-implementation/live2d-story-reader-extraction-roadmap.md`](viewer-implementation/live2d-story-reader-extraction-roadmap.md)
- [`viewer-implementation/master-api-sdk-consumer-patterns.md`](viewer-implementation/master-api-sdk-consumer-patterns.md)
- [`viewer-implementation/prismatic-archive-foundation.md`](viewer-implementation/prismatic-archive-foundation.md)
- [`viewer-implementation/remote-dev-access.md`](viewer-implementation/remote-dev-access.md)
- [`viewer-implementation/renovate-changeset-checks.md`](viewer-implementation/renovate-changeset-checks.md)
- [`viewer-implementation/sekai-api-sdk.md`](viewer-implementation/sekai-api-sdk.md)
- [`viewer-implementation/sonarcloud.md`](viewer-implementation/sonarcloud.md)
- [`viewer-implementation/streaming-data-patterns.md`](viewer-implementation/streaming-data-patterns.md)
- [`viewer-implementation/tools-site-farming-yield-data-contract.md`](viewer-implementation/tools-site-farming-yield-data-contract.md)
- [`viewer-implementation/tools-site-target-planner.md`](viewer-implementation/tools-site-target-planner.md)
- [`viewer-implementation/tools-site-ranking-snapshot-time-groups.md`](viewer-implementation/tools-site-ranking-snapshot-time-groups.md)
- [`viewer-implementation/tools-site-yield-validation.md`](viewer-implementation/tools-site-yield-validation.md)
- [`viewer-implementation/tools-site-yield-duration-energy.md`](viewer-implementation/tools-site-yield-duration-energy.md)
- [`viewer-implementation/visual-qa.md`](viewer-implementation/visual-qa.md)
