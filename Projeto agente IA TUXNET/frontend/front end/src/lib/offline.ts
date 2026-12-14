const DB_NAME = "tuxnet-offline-v1";
const STORE = "documents";
export type OfflineDocument = { id: string; filename: string; blob: Blob; savedAt: number };

function database(): Promise<IDBDatabase> {
    return new Promise((resolve,reject)=>{
        const request=indexedDB.open(DB_NAME,1);
        request.onupgradeneeded=()=>request.result.createObjectStore(STORE,{keyPath:"id"});
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
    });
}
export async function saveOffline(doc:OfflineDocument){const db=await database();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(doc);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});db.close()}
export async function getOffline(id:string):Promise<OfflineDocument|undefined>{const db=await database();const value=await new Promise<OfflineDocument|undefined>((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});db.close();return value}
export async function listOffline():Promise<OfflineDocument[]>{const db=await database();const value=await new Promise<OfflineDocument[]>((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});db.close();return value}
export async function clearOffline(){const db=await database();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).clear();tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});db.close()}
