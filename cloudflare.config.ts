import { defineConfig, exports } from "cf/config";

export default defineConfig({
	accountId: "36369fddf9196271a12cf230a2ff0970",
	worker: {
		name: "smash-rm",
		entrypoint: "./worker/index.js",
		exports: {
			SmashRoom: exports.durableObject({ storage: "sqlite" }),
			GlobalLeaderboardDO: exports.durableObject({ storage: "sqlite" }),
		},
		compatibilityDate: "2026-04-01",
		workersDev: true,
		domains: [
			"smashroom.dev",
			"www.smashroom.dev",
		],
	},
});
