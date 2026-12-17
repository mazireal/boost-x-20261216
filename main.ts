// boost-x Dec 16 entry checker.
// Reads the submitted post list, sanity-checks every link, and echoes
// the four quote-post URLs so a human can eyeball them at a glance.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const postsPath = join(here, "POSTS.json");

// The list file may hold plain URL strings or small records that carry
// the address under a url/link/post key. Normalise both shapes into a
// flat array of candidate strings; anything else is dropped here and
// caught later by the count check.
function collectCandidates(raw: unknown): string[] {
  const rows: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { posts?: unknown })?.posts)
      ? ((raw as { posts: unknown[] }).posts as unknown[])
      : [];

  const found: string[] = [];
  for (const row of rows) {
    if (typeof row === "string") {
      found.push(row.trim());
    } else if (row !== null && typeof row === "object") {
      const record = row as Record<string, unknown>;
      for (const key of ["url", "link", "post", "href"]) {
        const value = record[key];
        if (typeof value === "string" && value.trim() !== "") {
          found.push(value.trim());
          break;
        }
      }
    }
  }
  return found;
}

// A valid entry link points at a single status on x.com (the old
// twitter.com host is tolerated) and ends in the numeric status id.
// Query strings from share sheets are ignored for the check.
const STATUS_PATTERN =
  /^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,})(?:[/?#].*)?$/;

interface CheckedPost {
  handle: string;
  statusId: string;
  url: string;
}

function checkPost(candidate: string): CheckedPost {
  const match = STATUS_PATTERN.exec(candidate);
  if (match === null) {
    throw new Error(`not an x.com status URL: ${candidate}`);
  }
  const [, handle, statusId] = match;
  if (/^0+$/.test(statusId)) {
    throw new Error(`placeholder status id in URL: ${candidate}`);
  }
  return { handle, statusId, url: candidate };
}

function main(): number {
  const parsed: unknown = JSON.parse(readFileSync(postsPath, "utf8"));
  const candidates = collectCandidates(parsed);

  if (candidates.length !== 4) {
    throw new Error(`expected exactly 4 posts, found ${candidates.length}`);
  }

  const checked = candidates.map(checkPost);

  const uniqueIds = new Set(checked.map((post) => post.statusId));
  if (uniqueIds.size !== checked.length) {
    throw new Error("duplicate status ids in POSTS.json");
  }

  for (const [index, post] of checked.entries()) {
    console.log(`${index + 1}. @${post.handle} ${post.url}`);
  }
  console.log(`ok: ${checked.length} posts validated`);
  return 0;
}

try {
  process.exit(main());
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
