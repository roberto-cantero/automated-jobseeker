import { test } from "node:test";
import assert from "node:assert/strict";
import { readLocation, statedRestriction } from "../src/place.ts";

const names = ["Philippines", "Manila", "APAC", "Asia"];

for (const [location, expected] of [
  ["Philippines · Manila · Remote", "open"],
  ["Remote - Global", "open"],
  ["Anywhere", "open"],
  ["Remote (US or Philippines)", "open"],
  ["Remote, APAC", "open"],
  ["Remote", "unstated"],
  ["", "unstated"],
  ["Fully Remote", "unstated"],
  ["Remote, US", "elsewhere"],
  ["United States · Remote", "elsewhere"],
  ["Anywhere in the US", "elsewhere"],
  ["Remote - EMEA", "elsewhere"],
  ["Washington, DC", "elsewhere"],
  ["Remote (Atlanta, Washington DC, San Francisco,", "elsewhere"],
] as const) test(`location "${location}" is ${expected}`, () => assert.equal(readLocation(location, names), expected));

for (const [text, restricted] of [
  ["You must be based in the United States.", true],
  ["Must be authorized to work in the US without sponsorship.", true],
  ["This role is open to candidates located in Canada or the UK only.", true],
  ["U.S. only.", true],
  ["Applicants must reside in the EU.", true],
  ["You must be located in the Philippines or Indonesia.", false],
  ["Our team is based in New York and works with clients worldwide.", false],
  ["You should be based in a quiet home office.", false],
  ["Work from anywhere.", false],
] as const) test(`${restricted ? "sees" : "sees no"} restriction in "${text}"`, () => assert.equal(statedRestriction(text, names) !== undefined, restricted));
