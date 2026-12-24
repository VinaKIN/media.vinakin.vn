import { command, type Command } from "./logic/routes";
type Parcel = { expires: number; key: CryptoKey; iv: Uint8Array<ArrayBuffer>; cipher: ArrayBuffer };
const encoder = new TextEncoder();
export async function parcels(scope: string, until: number) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("vk.work.pending.v1", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("outbox");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const read = () =>
    new Promise<Parcel | undefined>((resolve, reject) => {
      const t = db.transaction("outbox", "readwrite"),
        s = t.objectStore("outbox"),
        r = s.openCursor();
      let parcel: Parcel | undefined;
      r.onsuccess = () => {
        const c = r.result;
        if (!c) return;
        if (c.value.expires <= Date.now()) c.delete();
        else if (c.key === scope) parcel = c.value;
        c.continue();
      };
      t.oncomplete = () => resolve(parcel);
      t.onabort = () => reject(t.error);
    });
  const previous = await read();
  const pair =
    previous?.key ??
    (await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
  const params = (iv: Parcel["iv"]) => ({ name: "AES-GCM", additionalData: encoder.encode(scope), iv });
  const decoded = previous && (await crypto.subtle.decrypt(params(previous.iv), pair, previous.cipher));
  const items: Command[] = decoded ? command.array().parse(JSON.parse(new TextDecoder().decode(decoded))) : [];
  async function save(list: Command[]) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt(params(iv), pair, encoder.encode(JSON.stringify(list)));
    const expires = Math.min(previous?.expires ?? until, until);
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction("outbox", "readwrite"),
        s = t.objectStore("outbox");
      if (list.length) s.put({ iv, key: pair, cipher, expires }, scope);
      else s.delete(scope);
      t.oncomplete = () => resolve();
      t.onabort = () => reject(t.error);
    });
  }
  return { items, save, close: () => db.close() };
}
