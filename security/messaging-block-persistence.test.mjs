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

test("listing conversations are grouped by the other participant account", () => {
  assert.match(client, /new Map<string, typeof conversations\.data>\(\)/);
  assert.match(client, /const contactId = conversation\.participant\.id/);
  assert.match(client, /conversationsByContact\.set\(contactId, existing\)/);
  assert.match(client, /threads\.map\(\(conversation\) =>/);
  assert.match(client, /conversation\.listing\?\.title/);
  assert.match(client, /threads\.some\(\(thread\) => thread\.blocked\)/);
});
