const WebSocket = require('ws');
const wss = new WebSocket.Server({ port: process.env.PORT || 8080 });

const rooms = {};

wss.on('connection', (ws, req) => {
    console.log('Client connected');
    ws.on('message', (message) => {
        const data = JSON.parse(message);
        console.log('Received:', data);

        if (data.type === 'create') {
            rooms[data.room] = { host: ws, clients: [], clientIds: [data.clientId] };
            ws.send(JSON.stringify({ type: 'created', room: data.room }));
            console.log(`Room ${data.room} created by client ${data.clientId}`);
        } else if (data.type === 'join') {
            const room = rooms[data.room];
            if (room) {
                room.clients.push(ws);
                room.clientIds.push(data.clientId);
                ws.send(JSON.stringify({ type: 'joined', room: data.room }));
                room.host.send(JSON.stringify({ type: 'client_joined', clientId: data.clientId }));
                room.clients.forEach(client => {
                    if (client !== ws) {
                        client.send(JSON.stringify({ type: 'client_joined', clientId: data.clientId }));
                    }
                });
                console.log(`Client ${data.clientId} joined room ${data.room}`);
            } else {
                ws.send(JSON.stringify({ type: 'error', message: 'Room not found' }));
            }
        } else if (data.type === 'game_data') {
            const room = rooms[data.room];
            if (room) {
                // Relay to host and all clients
                if (room.host !== ws) {
                    room.host.send(JSON.stringify({ type: 'game_data', clientId: data.clientId, payload: data.payload }));
                }
                room.clients.forEach(client => {
                    if (client !== ws) {
                        client.send(JSON.stringify({ type: 'game_data', clientId: data.clientId, payload: data.payload }));
                    }
                });
                console.log(`Relayed game data from ${data.clientId} in room ${data.room}`);
            }
        }
    });

    ws.on('close', () => {
        console.log('Client disconnected');
        for (const roomCode in rooms) {
            const room = rooms[roomCode];
            if (room.host === ws) {
                room.clients.forEach(client => client.send(JSON.stringify({ type: 'server_disconnected' })));
                delete rooms[roomCode];
                console.log(`Room ${roomCode} closed`);
            } else {
                const index = room.clients.indexOf(ws);
                if (index !== -1) {
                    const clientId = room.clientIds[index];
                    room.clients.splice(index, 1);
                    room.clientIds.splice(index, 1);
                    room.host.send(JSON.stringify({ type: 'client_disconnected', clientId }));
                    room.clients.forEach(client => {
                        client.send(JSON.stringify({ type: 'client_disconnected', clientId }));
                    });
                    console.log(`Client ${clientId} left room ${roomCode}`);
                }
            }
        }
    });
});

console.log('WebSocket server running on port', process.env.PORT || 8080);