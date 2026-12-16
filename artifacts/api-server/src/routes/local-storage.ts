import { Router, type Request, type Response, raw } from "express";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, writeFile, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

// Private local file storage (audit build, Dec 2026). Used when LOCAL_UPLOAD_DIR is set (the server has no Replit object storage).
// Files live outside any web root, are never served publicly, and can only be downloaded by a signed-in user
// (Authorization header) or with a short-lived signed link. Guest ID copies are limited to admin, super admin and manager.
const router = Router();
const DIR = process.env.LOCAL_UPLOAD_DIR || "";
const SECRET = process.env.SESSION_SECRET || "";
const MAX = 15 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/heic": ".heic", "application/pdf": ".pdf" };
const ID_ROLES = ["admin", "super_admin", "manager"];

export const localStorageEnabled = () => !!DIR;
const safeId = (id: string) => /^[0-9a-f-]{36}$/.test(id);
const sign = (id: string, exp: number) => createHmac("sha256", SECRET).update(id + ":" + exp).digest("base64url");
const metaPath = (id: string) => path.join(DIR, id + ".json");
const dataPath = (id: string, ext: string) => path.join(DIR, id + ext);

async function readMeta(id: string) { try { return JSON.parse(await readFile(metaPath(id), "utf8")); } catch { return null; } }

async function isIdCopy(objectPath: string) {
  const r: any = await db.execute(sql`select 1 from documents where file_url like ${"%" + objectPath + "%"} and (type ilike '%id%' or type ilike '%passport%' or category ilike '%id%' or category ilike '%guest%' or name ilike '%passport%' or name ilike '%emirates%') limit 1`);
  const rows = Array.isArray(r) ? r : r?.rows ?? [];
  return rows.length > 0;
}

router.post("/storage/uploads/request-url", async (req: Request, res: Response) => {
  if (!DIR) return res.status(503).json({ error: "File storage is not configured on this server" });
  if (!res.locals.user) return res.status(401).json({ error: "Sign in to upload files" });
  const { contentType, size, name } = req.body ?? {};
  if (!TYPES[contentType]) return res.status(400).json({ error: "Only JPG, PNG, WEBP, HEIC images and PDF files can be uploaded" });
  if (Number(size) > MAX) return res.status(400).json({ error: "Files must be 15 MB or smaller" });
  const id = randomUUID();
  await mkdir(DIR, { recursive: true, mode: 0o700 });
  await writeFile(metaPath(id), JSON.stringify({ id, name: String(name ?? "").slice(0, 200), contentType, uploaded: false, by: res.locals.user?.email ?? null, at: new Date().toISOString() }), { mode: 0o600 });
  const objectPath = "/objects/uploads/" + id;
  res.json({ uploadURL: "/api/storage/local-upload/" + id, objectPath, metadata: { name, size, contentType } });
});

router.put("/storage/local-upload/:id", raw({ type: () => true, limit: MAX }), async (req: Request, res: Response) => {
  if (!DIR) return res.status(503).json({ error: "File storage is not configured" });
  if (!res.locals.user) return res.status(401).json({ error: "Sign in to upload files" });
  const id = String(req.params.id);
  if (!safeId(id)) return res.status(400).json({ error: "Invalid upload" });
  const meta = await readMeta(id);
  if (!meta) return res.status(404).json({ error: "Upload not found" });
  const body: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!body.length) return res.status(400).json({ error: "Empty file" });
  await writeFile(dataPath(id, TYPES[meta.contentType]), body, { mode: 0o600 });
  await writeFile(metaPath(id), JSON.stringify({ ...meta, uploaded: true, size: body.length }), { mode: 0o600 });
  res.status(200).json({ ok: true });
});

// Short-lived signed link for a file (for <img> tags that cannot send the Authorization header).
router.get("/storage/sign/*p", async (req: Request, res: Response) => {
  if (!res.locals.user) return res.status(401).json({ error: "Sign in" });
  const rawp = (req.params as any).p; const p = "/objects/" + (Array.isArray(rawp) ? rawp.join("/") : rawp);
  const id = p.split("/").pop() || "";
  if (!safeId(id)) return res.status(400).json({ error: "Invalid file" });
  if (await isIdCopy(p) && !ID_ROLES.includes(String(res.locals.user?.role))) return res.status(403).json({ error: "Guest ID copies are restricted to admin and manager" });
  const exp = Date.now() + 10 * 60 * 1000;
  res.json({ url: "/api/storage/objects/uploads/" + id + "?exp=" + exp + "&sig=" + sign(id, exp), expiresAt: new Date(exp).toISOString() });
});

router.get("/storage/objects/*p", async (req: Request, res: Response) => {
  if (!DIR) return res.status(404).json({ error: "Object not found" });
  const rawp = (req.params as any).p; const p = Array.isArray(rawp) ? rawp.join("/") : String(rawp);
  const id = p.split("/").pop() || "";
  if (!safeId(id)) return res.status(404).json({ error: "Object not found" });
  let role: string | null = res.locals.user?.role ?? null;
  if (!res.locals.user) {
    const exp = Number(req.query.exp), sig = String(req.query.sig ?? "");
    const ok = Number.isFinite(exp) && exp > Date.now() && sig.length > 0 && (() => { const a = Buffer.from(sig), b = Buffer.from(sign(id, exp)); return a.length === b.length && timingSafeEqual(a, b); })();
    if (!ok) return res.status(401).json({ error: "Sign in to view this file" });
  }
  const meta = await readMeta(id);
  if (!meta?.uploaded) return res.status(404).json({ error: "Object not found" });
  if (role && (await isIdCopy("/objects/uploads/" + id)) && !ID_ROLES.includes(role)) return res.status(403).json({ error: "Guest ID copies are restricted to admin and manager" });
  try {
    const f = dataPath(id, TYPES[meta.contentType]); await stat(f);
    res.setHeader("Content-Type", meta.contentType);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", (meta.contentType === "application/pdf" ? "attachment" : "inline") + "; filename=\"" + String(meta.name || id).replace(/[^\w.\- ]/g, "_") + "\"");
    res.send(await readFile(f));
  } catch { res.status(404).json({ error: "Object not found" }); }
});

export default router;
