import assert from "node:assert/strict";
import { test } from "node:test";

const { generateUsernameCandidates, usernameWithSuffix } = await import(
  "../src/handlers/auth/username-generator.ts"
);

test("username candidates start with the preferred name patterns", () => {
  const candidates = generateUsernameCandidates("Ayman Soliman");

  assert.deepEqual(candidates.slice(0, 4), [
    "aymansoliman",
    "ayman_soliman",
    "ayman_s",
    "a_soliman",
  ]);
  assert.ok(candidates.includes("ayman_so"));
  assert.ok(candidates.includes("ayma_soliman"));
});

test("username candidates normalize accents and obey the username format", () => {
  const candidates = generateUsernameCandidates("Élodie Dupont");

  assert.equal(candidates[0], "elodiedupont");
  assert.ok(candidates.every((candidate) => /^[a-z0-9_-]{3,20}$/.test(candidate)));
});

test("username suffixes fit within the username length limit", () => {
  assert.equal(usernameWithSuffix("a".repeat(20), 12), `${"a".repeat(18)}12`);
});
