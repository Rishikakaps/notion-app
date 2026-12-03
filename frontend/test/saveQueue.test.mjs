import test from "node:test";
import assert from "node:assert/strict";
import { createDocumentSaveQueue } from "../src/components/blocks/documentSaveQueue.js";
const block = (text) => [{ id: "a", type: "text", content: text }];
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};

test("serializes writes, coalesces queued drafts and preserves acknowledged revision", async () => {
  const gate = deferred();
  const started = deferred();
  const calls = [];
  const saved = [];
  const errors = [];
  const queue = createDocumentSaveQueue({
    baseline: block("old"),
    read: async () => ({ data: block("old"), revision: 3 }),
    write: async (snapshot, revision) => {
      calls.push([snapshot[0].content, revision]);
      if (calls.length === 1) {
        started.resolve();
        await gate.promise;
      }
      return { data: snapshot, revision: revision + 1 };
    },
    onSaved: (...args) => saved.push(args),
    onError: (e) => errors.push(e),
    onSaving: () => {},
  });
  const done = queue.enqueue(block("one"));
  await started.promise;
  queue.enqueue(block("two"));
  queue.enqueue(block("three"));
  gate.resolve();
  await done;
  assert.deepEqual(calls, [
    ["one", 3],
    ["three", 4],
  ]);
  assert.equal(saved.length, 2);
  assert.deepEqual(errors, []);
});

test("metadata revision conflicts retry only with unchanged server blocks", async () => {
  let reads = 0;
  const calls = [];
  const errors = [];
  const queue = createDocumentSaveQueue({
    baseline: block("old"),
    read: async () => ({ data: block("old"), revision: ++reads }),
    write: async (snapshot, revision) => {
      calls.push(revision);
      if (calls.length === 1) throw { response: { status: 409 } };
      return { data: snapshot, revision: revision + 1 };
    },
    onSaved: () => {},
    onError: (e) => errors.push(e),
    onSaving: () => {},
  });
  await queue.enqueue(block("draft"));
  assert.deepEqual(calls, [1, 2]);
  assert.deepEqual(errors, []);
});

test("concurrent document changes retain the local draft and never retry overwrite", async () => {
  let reads = 0;
  let writes = 0;
  const errors = [];
  const draft = block("draft");
  const queue = createDocumentSaveQueue({
    baseline: block("old"),
    read: async () => ({
      data: block(++reads === 1 ? "old" : "remote"),
      revision: reads,
    }),
    write: async () => {
      writes++;
      throw { response: { status: 409 } };
    },
    onSaved: () => assert.fail("must not acknowledge unsaved content"),
    onError: (e) => errors.push(e),
    onSaving: () => {},
  });
  await queue.enqueue(draft);
  assert.equal(writes, 1);
  assert.equal(errors[0].response.status, 409);
  assert.equal(draft[0].content, "draft");
});

test("a failed request can retry the current visible snapshot", async () => {
  let writes = 0;
  const saved = [];
  const statuses = [];
  const queue = createDocumentSaveQueue({
    baseline: block("old"),
    read: async () => ({ data: block("old"), revision: 2 }),
    write: async (snapshot) => {
      if (++writes === 1) throw new Error("offline");
      return { data: snapshot, revision: 3 };
    },
    onSaved: (snapshot) => saved.push(snapshot),
    onError: () => {},
    onSaving: (value) => statuses.push(value),
  });
  await queue.enqueue(block("one"));
  await queue.enqueue(block("newest"));
  assert.equal(saved[0][0].content, "newest");
  assert.deepEqual(statuses, [true, false, true, false]);
});
