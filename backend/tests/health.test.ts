import { describe, expect, it } from "vitest";
import { HealthResponseSchema } from "@clearnquest/shared-contracts";
import { buildApp } from "../src/app.js";

describe("GET /api/v1/health", () => {
  it("returns ok when database check passes", async () => {
    const app = buildApp({
      checkDatabase: async () => "connected",
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/v1/health",
    });

    expect(response.statusCode).toBe(200);
    const body = HealthResponseSchema.parse(response.json());
    expect(body.status).toBe("ok");
    expect(body.database).toBe("connected");
    await app.close();
  });

  it("returns degraded when database is disconnected", async () => {
    const app = buildApp({
      checkDatabase: async () => "disconnected",
    });

    const response = await app.inject({
      method: "GET",
      url: "/api/v1/health",
    });

    expect(response.statusCode).toBe(200);
    const body = HealthResponseSchema.parse(response.json());
    expect(body.status).toBe("degraded");
    expect(body.database).toBe("disconnected");
    await app.close();
  });
});

