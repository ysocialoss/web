// Stand-in for the `ws` package, which @ysocialoss/shared's Ktor client imports for WebSockets
// in Node.js only. Browsers use the native WebSocket, so this is never called.
export default class NodeWebSocketUnavailable {
  constructor() {
    throw new Error("The ws package is only available in Node.js.");
  }
}
