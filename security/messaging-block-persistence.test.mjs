import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const client = readFileSync("src/components/messaging/messages-client.tsx", "utf8");
const service = readFileSync("src/services/messaging.service.ts", "utf8");

test("block action uses the backend mutation rather than temporary component state", () => {
  assert.doesNotMatch(client, /\bsetBlocked\s*\(\s*\(?\s*value\s*\)?\s*=>/);
  assert.match(client, /const blocked = Boolean\(current\?\.blocked\)/);
  assert.match(client, /blockUser\.mutate\(!blocked\)/);
  assert.match(client, /mutationFn: \(nextBlocked: boolean\) => messagingService\.setBlocked\(activeId, nextBlocked\)/);
});

test("block state is returned by the conversation API and refreshed after a mutation", () => {
  assert.match(service, /blocked: Boolean\(raw\.blocked\)/);
  assert.match(service, /blockConversationUser/);
  assert.match(service, /unblockConversationUser/);
  assert.match(service, /conversationId: \$conversationId/);
  assert.match(client, /invalidateQueries\(\{ queryKey: \["conversations"\] \}\)/);
  assert.match(client, /invalidateQueries\(\{ queryKey: \["conversation", activeId\] \}\)/);
});

test("failed mutations surface errors instead of pretending to change the block state", () => {
  assert.match(client, /blockUser\.isError/);
  assert.match(client, /disabled=\{blockUser\.isPending\}/);
});

test("listing conversations are grouped by participant account", () => {
  assert.match(client, /const conversationGroups = \[\.\.\.conversations\.data\.reduce/);
  assert.match(client, /const personId = conversation\.participant\.id/);
  assert.match(client, /groups\.set\(personId, \[conversation\]\)/);
  assert.match(client, /conversationGroups\.map\(\(group\) =>/);
  assert.match(client, /group\.map\(\(conversation\) =>/);
  assert.match(client, /conversation\.listing\?\.title/);
});
