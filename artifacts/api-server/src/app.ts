import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import { corsOrigins } from "./lib/frontend-url";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          // Calendar export links carry a secret token: never write it to the server log.
          url: req.url?.split("?")[0]?.replace(/\/ical\/[^/]+/, "/ical/[redacted]"),
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.disable("x-powered-by");
const allowedOrigins = corsOrigins();
app.use(cors({origin: allowedOrigins.length ? allowedOrigins : false}));
app.use((_req,res,next)=>{res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","same-origin");next();});
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Sign-in throttling (audit 2026-12): after 8 failed attempts for the same IP + account within 15 minutes,
// further attempts get 429 until the window passes. Applies to staff login and owner code verification.
const signinFails = new Map<string, { n: number; until: number }>();
const SIGNIN_LIMIT = 8, SIGNIN_WINDOW_MS = 15 * 60 * 1000;
app.use(["/api/auth/login", "/api/owner-auth/verify"], (req: Request, res: Response, next: NextFunction) => {
  if (req.method !== "POST") return next();
  const ip = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.ip || "unknown";
  const who = String(req.body?.email ?? req.body?.ownerId ?? "").toLowerCase().trim().slice(0, 200);
  const key = req.baseUrl + "|" + ip + "|" + who, now = Date.now();
  const f = signinFails.get(key);
  if (f && f.until > now && f.n >= SIGNIN_LIMIT) {
    res.setHeader("Retry-After", String(Math.ceil((f.until - now) / 1000)));
    return res.status(429).json({ error: "Too many sign-in attempts. Please wait 15 minutes and try again." });
  }
  res.on("finish", () => {
    if (res.statusCode === 401) { const g = f && f.until > now ? f : { n: 0, until: now + SIGNIN_WINDOW_MS }; g.n++; signinFails.set(key, g); }
    else if (res.statusCode < 300) signinFails.delete(key);
    if (signinFails.size > 5000) for (const [k, v] of signinFails) if (v.until < now) signinFails.delete(k);
  });
  next();
});

// Never send raw database errors to the browser (audit 2026-12: a duplicate booking returned the SQL text).
// The full error is logged; the user gets a plain message. Unique-key clashes become 409.
app.use((req: Request, res: Response, next: NextFunction) => {
  const json = res.json.bind(res);
  res.json = ((body: any) => {
    const msg = body && typeof body.error === "string" ? body.error : "";
    if (res.statusCode >= 400 && /Failed query:|duplicate key|violates .*constraint|syntax error at/i.test(msg)) {
      logger.warn({ route: req.originalUrl.split("?")[0], dbError: msg.slice(0, 500) }, "database error hidden from response");
      const dup = /insert into/i.test(msg) || /duplicate key/i.test(msg);
      if (dup) res.status(409);
      const what = /"reservations"/.test(msg) ? "This booking already exists (the same confirmation code is already on this property)." : "This conflicts with a record that already exists.";
      return json({ ...body, error: dup ? what : "The change could not be saved. Please check the details and try again." });
    }
    return json(body);
  }) as any;
  next();
});

app.get("/api", (_req, res) => res.json({ status: "ok" }));
app.get("/api/healthz", (_req, res) => res.json({ status: "ok" }));
app.use("/api", router);

// Global error handler — catches any unhandled async error forwarded via next(err)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[unhandled]", err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;
