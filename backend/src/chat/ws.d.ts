declare module 'ws' {
  import { IncomingMessage } from 'node:http';
  export class WebSocket {
    static OPEN: number;
    readyState: number;
    on(event: 'message', listener: (data: { toString(): string }) => void): this;
    on(event: 'close' | 'error', listener: () => void): this;
    send(data: string): void;
  }
  export class WebSocketServer {
    constructor(options: { noServer: true; handleProtocols: (protocols: Set<string>, request: IncomingMessage) => string | false });
    handleUpgrade(request: IncomingMessage, socket: import('node:stream').Duplex, head: Buffer, callback: (socket: WebSocket) => void): void;
  }
}
