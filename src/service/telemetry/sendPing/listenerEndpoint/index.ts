import { listenerOrigin } from "@aidemd-mcp/telemetry-contract";

/**
 * The full address pings are posted to: the telemetry contract's `listenerOrigin`
 * followed by `/ping`. The only place the address lives. It comes from the
 * contract, with no environment or config override, so what leaves the machine
 * can only go where the contract says.
 */
const listenerEndpoint: string = `${listenerOrigin}/ping`;

export default listenerEndpoint;
