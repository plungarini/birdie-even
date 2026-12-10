// Stand-in for the `cloudflare:workers` module, which only exists in workerd: just the base class the Durable
// Objects extend, enough for them to be imported (tests run their logic through the pure modules).
export class DurableObject {
	constructor(
		public ctx: unknown,
		public env: unknown,
	) {}
}
