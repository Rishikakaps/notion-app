// Compare persisted fields only; API timestamps and page IDs are not editor content.
export const canonicalBlocks = (blocks) =>
  JSON.stringify(
    blocks.map((block, position) => ({
      id: block.id,
      type: block.type,
      content: block.content,
      color: block.color || null,
      parent_block_id: block.parent_block_id || null,
      position,
    })),
  );

export function createDocumentSaveQueue({
  baseline,
  read,
  write,
  onSaved,
  onError,
  onSaving,
}) {
  let acknowledged = canonicalBlocks(baseline);
  let revision = null;
  let pending = null;
  let running = null;
  const refresh = async () => {
    const state = await read();
    if (canonicalBlocks(state.data || []) !== acknowledged) {
      const error = new Error(
        "This page changed since it was opened. Download your draft and reload the latest version.",
      );
      error.response = { status: 409, data: { error: error.message } };
      throw error;
    }
    if (!Number.isInteger(state.revision))
      throw new Error("Could not establish the page revision.");
    revision = state.revision;
  };
  const drain = async () => {
    onSaving(true);
    try {
      if (revision === null) await refresh();
      while (pending) {
        const snapshot = pending;
        pending = null;
        let result;
        try {
          result = await write(snapshot, revision);
        } catch (error) {
          if (error.response?.status !== 409) throw error;
          // Metadata changes share the page revision. Retry only when the saved
          // blocks are unchanged; never silently overwrite another editor.
          await refresh();
          result = await write(snapshot, revision);
        }
        if (!Array.isArray(result.data) || !Number.isInteger(result.revision))
          throw new Error("Invalid save response.");
        revision = result.revision;
        acknowledged = canonicalBlocks(result.data);
        onSaved(snapshot, result.data);
      }
    } catch (error) {
      pending = null;
      onError(error);
    } finally {
      running = null;
      onSaving(false);
    }
  };
  return {
    enqueue(snapshot) {
      pending = snapshot;
      if (!running) running = drain();
      return running;
    },
  };
}
