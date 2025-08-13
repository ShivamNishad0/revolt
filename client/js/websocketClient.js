class WebSocketClient {
    constructor() {
        this.ws = null;
        this.isConnected = false;
        this.messageHandlers = new Map();
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 5;
        this.reconnectDelay = 1000;
    }

    connect(url = null) {
        const wsUrl = url || `ws://${window.location.host}`;
        
        try {
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => {
                console.log('WebSocket connected');
                this.isConnected = true;
                this.reconnectAttempts = 0;
                this.emit('connected');
            };

            this.ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    this.handleMessage(data);
                } catch (error) {
                    console.error('Error parsing WebSocket message:', error);
                }
            };

            this.ws.onclose = () => {
                console.log('WebSocket disconnected');
                this.isConnected = false;
                this.emit('disconnected');
                this.attemptReconnect();
            };

            this.ws.onerror = (error) => {
                console.error('WebSocket error:', error);
                this.emit('error', error);
            };

        } catch (error) {
            console.error('Error creating WebSocket connection:', error);
            this.emit('error', error);
        }
    }

    attemptReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.log('Max reconnection attempts reached');
            return;
        }

        this.reconnectAttempts++;
        console.log(`Attempting to reconnect... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

        setTimeout(() => {
            if (!this.isConnected) {
                this.connect();
            }
        }, this.reconnectDelay * this.reconnectAttempts);
    }

    handleMessage(data) {
        console.log('Received message:', data.type);
        
        const handler = this.messageHandlers.get(data.type);
        if (handler) {
            handler(data);
        } else {
            console.log('No handler for message type:', data.type);
        }
    }

    on(messageType, handler) {
        this.messageHandlers.set(messageType, handler);
    }

    emit(event, data = null) {
        const handler = this.messageHandlers.get(event);
        if (handler) {
            handler(data);
        }
    }

    send(data) {
        if (this.isConnected && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(data));
            return true;
        } else {
            console.error('WebSocket not connected');
            return false;
        }
    }

    startSession() {
        return this.send({ type: 'start_session' });
    }

    sendAudio(audioData) {
        return this.send({ 
            type: 'audio_data', 
            audioData: audioData 
        });
    }

    sendText(text) {
        return this.send({ 
            type: 'text_input', 
            text: text 
        });
    }

    interrupt() {
        return this.send({ type: 'interrupt' });
    }

    stopSession() {
        return this.send({ type: 'stop_session' });
    }

    disconnect() {
        this.isConnected = false;
        if (this.ws) {
            this.ws.close();
        }
    }
}

window.WebSocketClient = WebSocketClient;