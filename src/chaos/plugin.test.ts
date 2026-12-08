import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fastify } from "fastify";
import type { ChaosConfig } from "./config.ts";
import {
	CHAOS_FAILURE_PAYLOAD,
	chaosPlugin,
	isChaosExempt,
	shouldInjectFailure,
} from "./plugin.ts";

function config(overrides: {
	global?: Partial<ChaosConfig["global"]>;
	services?: ChaosConfig["services"];
}): ChaosConfig {
	return {
		global: {
			failureRate: 0,
			latencyMs: 0,
			...overrides.global,
		},
		services: overrides.services ?? {},
	};
}

async function appWithChaos(chaosConfig: ChaosConfig) {
	const app = fastify();
	await app.register(chaosPlugin, { config: chaosConfig });
	app.get("/ping", async () => ({ ok: true }));
	app.get("/docs", async () => ({ docs: true }));
	app.get("/payments/charges", async () => ({ charge: true }));
	await app.ready();
	return app;
}

describe("shouldInjectFailure", () => {
	it("nunca falha com rate 0", () => {
		assert.equal(shouldInjectFailure(0, 0), false);
	});

	it("sempre falha com rate 1", () => {
		assert.equal(shouldInjectFailure(1, 0.99), true);
	});

	it("falha quando o sample está abaixo da taxa", () => {
		assert.equal(shouldInjectFailure(0.3, 0.2), true);
		assert.equal(shouldInjectFailure(0.3, 0.3), false);
	});
});

describe("isChaosExempt", () => {
	it("ignora a documentação", () => {
		assert.equal(isChaosExempt("/docs"), true);
		assert.equal(isChaosExempt("/docs/openapi.json"), true);
		assert.equal(isChaosExempt("/ping"), false);
	});
});

describe("chaosPlugin", () => {
	it("deixa a rota passar quando o chaos está desligado", async () => {
		const app = await appWithChaos(config({}));
		const response = await app.inject({ method: "GET", url: "/ping" });

		assert.equal(response.statusCode, 200);
		assert.deepEqual(response.json(), { ok: true });
		await app.close();
	});

	it("responde 500 quando failureRate é 1", async () => {
		const app = await appWithChaos(config({ global: { failureRate: 1 } }));
		const response = await app.inject({ method: "GET", url: "/ping" });

		assert.equal(response.statusCode, 500);
		assert.deepEqual(response.json(), CHAOS_FAILURE_PAYLOAD);
		await app.close();
	});

	it("atrasa a resposta conforme latencyMs", async () => {
		const app = await appWithChaos(config({ global: { latencyMs: 40 } }));
		const startedAt = Date.now();
		const response = await app.inject({ method: "GET", url: "/ping" });
		const elapsed = Date.now() - startedAt;

		assert.equal(response.statusCode, 200);
		assert.ok(elapsed >= 40);
		await app.close();
	});

	it("não injeta falha em /docs", async () => {
		const app = await appWithChaos(config({ global: { failureRate: 1 } }));
		const response = await app.inject({ method: "GET", url: "/docs" });

		assert.equal(response.statusCode, 200);
		assert.deepEqual(response.json(), { docs: true });
		await app.close();
	});

	it("usa a config do serviço quando o prefixo bate", async () => {
		const app = await appWithChaos(
			config({
				global: { failureRate: 0 },
				services: { payments: { failureRate: 1 } },
			}),
		);

		const ping = await app.inject({ method: "GET", url: "/ping" });
		const payment = await app.inject({
			method: "GET",
			url: "/payments/charges",
		});

		assert.equal(ping.statusCode, 200);
		assert.equal(payment.statusCode, 500);
		await app.close();
	});
});
