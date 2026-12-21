/**
 * Seed text for the projects index at `projects/projects.md`, carried by the
 * template's `projects-hub` contract section. The seeding step writes it only
 * when the brain has no projects index, so an existing one is never replaced.
 *
 * Obsidian-specific by design: it links the project-note guide with a wiki
 * link. The index holds one line per project, each linking that project's own
 * note, added by whoever writes the note (see the project-note guide).
 *
 * The text lands in the brain exactly as written here (ending in one newline);
 * the config seeding step splits the frontmatter from the body when writing.
 */
export default `---
title: Projects
tags:
  - projects
  - hub
---
# Projects

The index of project notes: one line per project, each linking that project's own note. How a project note is written, and how its line is added here, is in [[projects/guide/project-note|Project Note]].

## Projects
`;
