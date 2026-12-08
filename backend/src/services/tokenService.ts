import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { UserRole } from "@clearnquest/shared-contracts";

export interface JwtClaims {
  sub: string;
  role: UserRole;
  studentId?: string | null;
  type: "access" | "refresh";
  iat: number;
  exp: number;
}

export class TokenService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;

  constructor(accessSecret?: string, refreshSecret?: string) {
    // Never hardcode static fallback secrets; generate an ephemeral runtime secret if unset.
    this.accessSecret =
      accessSecret ?? process.env.JWT_ACCESS_SECRET ?? randomBytes(32).toString("hex");
    this.refreshSecret =
      refreshSecret ?? process.env.JWT_REFRESH_SECRET ?? randomBytes(32).toString("hex");
  }

  private sign(payload: JwtClaims, secret: string): string {
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
    return `${header}.${body}.${signature}`;
  }

  private verify(token: string, secret: string, expectedType: "access" | "refresh"): JwtClaims {
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("INVALID_TOKEN");
    const [header, body, sig] = parts;
    const expectedSig = createHmac("sha256", secret).update(`${header}.${body}`).digest();
    const actualSig = Buffer.from(sig, "base64url");
    if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
      throw new Error("INVALID_TOKEN");
    }
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as JwtClaims;
    if (claims.type !== expectedType) throw new Error("INVALID_TOKEN_TYPE");
    if (claims.exp < Math.floor(Date.now() / 1000)) throw new Error("TOKEN_EXPIRED");
    return claims;
  }

  issuePair(params: { userId: string; role: UserRole; studentId?: string | null }) {
    const now = Math.floor(Date.now() / 1000);
    const accessToken = this.sign(
      {
        sub: params.userId,
        role: params.role,
        studentId: params.studentId ?? null,
        type: "access",
        iat: now,
        exp: now + 60 * 60 * 6, // 6 hours
      },
      this.accessSecret
    );
    const refreshToken = this.sign(
      {
        sub: params.userId,
        role: params.role,
        studentId: params.studentId ?? null,
        type: "refresh",
        iat: now,
        exp: now + 60 * 60 * 24 * 14, // 14 days
      },
      this.refreshSecret
    );
    return { accessToken, refreshToken };
  }

  verifyAccess(token: string): JwtClaims {
    return this.verify(token, this.accessSecret, "access");
  }

  verifyRefresh(token: string): JwtClaims {
    return this.verify(token, this.refreshSecret, "refresh");
  }
}

