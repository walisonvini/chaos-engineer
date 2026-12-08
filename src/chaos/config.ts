export const SERVICE_IDS = [
	"payments",
	"logistics",
	"carriers",
	"erp",
] as const;

export type ServiceId = (typeof SERVICE_IDS)[number];

export type ChaosServiceConfig = {
	failureRate: number;
	latencyMs: number;
};

export type ChaosConfig = {
	global: ChaosServiceConfig;
	services: Partial<Record<ServiceId, Partial<ChaosServiceConfig>>>;
};

export const defaultChaosConfig: ChaosConfig = {
	global: {
		failureRate: 0,
		latencyMs: 0,
	},
	services: {
		payments: {},
		logistics: {},
		carriers: {},
		erp: {},
	},
};

export function loadChaosConfig(): ChaosConfig {
	return defaultChaosConfig;
}

export function resolveServiceConfig(
	config: ChaosConfig,
	serviceId: ServiceId,
): ChaosServiceConfig {
	return {
		...config.global,
		...config.services[serviceId],
	};
}

export function serviceIdFromUrl(url: string): ServiceId | undefined {
	const path = url.split("?")[0] ?? "";
	const segment = path.split("/").filter(Boolean)[0];

	if (SERVICE_IDS.includes(segment as ServiceId)) {
		return segment as ServiceId;
	}

	return undefined;
}

export function resolveConfigForUrl(
	config: ChaosConfig,
	url: string,
): ChaosServiceConfig {
	const serviceId = serviceIdFromUrl(url);

	if (!serviceId) {
		return config.global;
	}

	return resolveServiceConfig(config, serviceId);
}
