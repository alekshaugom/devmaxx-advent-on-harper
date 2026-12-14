// One bounded, device-local draft survives switching tabs or reloading.
// It is never uploaded until the user explicitly saves the clip.
const open = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open("harper-booth-draft", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("draft");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
async function transact(mode, operation) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction("draft", mode),
        request = operation(tx.objectStore("draft"));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function getDraft() {
  const draft = await transact("readonly", (s) => s.get("current"));
  if (!draft) return null;
  if (
    draft.expiresAt <= Date.now() ||
    !draft.blob?.size ||
    draft.blob.size > 4_000_000
  ) {
    await clearDraft();
    return null;
  }
  return draft;
}
export const saveDraft = (blob, promptId) =>
  transact("readwrite", (s) =>
    s.put({ blob, promptId, expiresAt: Date.now() + 86400000 }, "current"),
  );
export const clearDraft = () =>
  transact("readwrite", (s) => s.delete("current"));
