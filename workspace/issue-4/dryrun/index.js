import { DurableObject } from "cloudflare:workers";
// worker/room.ts
/**
* One object per room, and the only authority over that room's state. It holds
* one WebSocket per player and nothing else yet: the rules go here, behind the
* same socket.
*/
var Room = class extends DurableObject {
	fetch(request) {
		if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("Expected a WebSocket upgrade", { status: 426 });
		const pair = new WebSocketPair();
		this.ctx.acceptWebSocket(pair[1]);
		const message = {
			type: "state",
			state: { room: this.ctx.id.name ?? "" }
		};
		pair[1].send(JSON.stringify(message));
		return new Response(null, {
			status: 101,
			webSocket: pair[0]
		});
	}
};
// worker/index.ts
var ROOM_SOCKET = /^\/api\/rooms\/([^/]+)\/ws$/;
// \0virtual:cloudflare/worker-entry
var worker_entry_default = { fetch(request, env) {
	const roomId = ROOM_SOCKET.exec(new URL(request.url).pathname)?.[1];
	if (roomId === void 0) return new Response("Not found", { status: 404 });
	return env.ROOM.getByName(decodeURIComponent(roomId)).fetch(request);
} };
export { Room, worker_entry_default as default };
