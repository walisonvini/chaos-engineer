import type { FastifyInstance, FastifyReply } from "fastify";
import fp from "fastify-plugin";
import {
	type ChaosConfig,
	type ChaosServiceConfig,
	resolveConfigForUrl,
} from "./config.ts";

export const CHAOS_FAILURE_PAYLOAD = {
	error: "chaos_failure",
	statusCode: 500,
} as const;

export function shouldInjectFailure(
	failureRate: number,
	sample = Math.random(),
): boolean {
	if (failureRate <= 0) {
		return false;
	}

	if (failureRate >= 1) {
		return true;
	}

	return sample < failureRate;
}

export function wait(ms: number): Promise<void> {
	if (ms <= 0) {
		return Promise.resolve();
	}

	return new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
}

export function isChaosExempt(url: string): boolean {
	const path = url.split("?")[0] ?? "";
	return path === "/docs" || path.startsWith("/docs/");
}

async function applyChaos(reply: FastifyReply, config: ChaosServiceConfig) {
	await wait(config.latencyMs);

	if (shouldInjectFailure(config.failureRate)) {
		return reply.status(500).send(CHAOS_FAILURE_PAYLOAD);
	}
}

async function chaosPluginImpl(
	app: FastifyInstance,
	opts: { config: ChaosConfig },
) {
	app.addHook("onRequest", async (request, reply) => {
		if (isChaosExempt(request.url)) {
			return;
		}

		const config = resolveConfigForUrl(opts.config, request.url);
		await applyChaos(reply, config);
	});
}

export const chaosPlugin = fp(chaosPluginImpl, {
	name: "chaos",
});
