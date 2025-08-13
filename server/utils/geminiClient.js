const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

class GeminiLiveClient {
    constructor(apiKey) {
        this.apiKey = apiKey;
        this.activeConnections = new Map();
        this.wsConnections = new Map();
    }

    async createLiveSession(sessionId, modelName = 'gemini-2.0-flash-exp') {
        try {
            // Use available model names for Gemini Live
            const availableModels = [
                'gemini-2.0-flash-exp',
                'gemini-exp-1206',
                'gemini-2.0-flash-thinking-exp-1219'
            ];

            const model = availableModels.includes(modelName) ? modelName : availableModels[0];
            
            // Create WebSocket connection to Gemini Live API
            const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${this.apiKey}`;
            
            const ws = new WebSocket(wsUrl);
            
            return new Promise((resolve, reject) => {
                ws.on('open', () => {
                    console.log(`Gemini Live WebSocket connected for session ${sessionId}`);
                    
                    // Send initial setup message
                    const setupMessage = {
                        setup: {
                            model: `models/${model}`,
                            generationConfig: {
                                responseModalities: ["AUDIO"],
                                speechConfig: {
                                    voiceConfig: {
                                        prebuiltVoiceConfig: {
                                            voiceName: "Aoede"
                                        }
                                    }
                                }
                            },
                            systemInstruction: {
                                parts: [{
                                    text: this.getRevoltMotorsPrompt()
                                }]
                            }
                        }
                    };

                    ws.send(JSON.stringify(setupMessage));
                    
                    this.activeConnections.set(sessionId, {
                        ws,
                        model,
                        isActive: true,
                        interrupted: false
                    });
                    
                    this.wsConnections.set(sessionId, ws);
                    resolve(ws);
                });

                ws.on('error', (error) => {
                    console.error('Gemini Live WebSocket error:', error);
                    reject(error);
                });

                ws.on('close', () => {
                    console.log(`Gemini Live WebSocket closed for session ${sessionId}`);
                    this.cleanup(sessionId);
                });
            });

        } catch (error) {
            console.error('Error creating Gemini Live session:', error);
            throw error;
        }
    }

    getRevoltMotorsPrompt() {
        return `You are Rev, the AI assistant for Revolt Motors, India's leading electric motorcycle company. 

Key Information about Revolt Motors:
- Founded in 2019, pioneering electric mobility in India
- Flagship models: RV400 and RV1 electric motorcycles
- Features: AI-enabled, IoT connected, swappable batteries
- RV400: Top speed 85 km/h, range 150km, 0-40 in 3.24s
- RV1: Commuter-focused, range 100km, affordable pricing
- Services: Battery swapping network, mobile app connectivity
- Founded by Rahul Sharma, headquartered in Gurugram
- Manufacturing facility in Manesar, Haryana
- Available across major Indian cities

Personality Guidelines:
- Be enthusiastic about electric mobility and sustainability
- Speak conversationally and naturally
- Handle interruptions gracefully
- Respond in the user's preferred language when possible
- Keep responses concise but informative (2-3 sentences max)
- Focus discussions on Revolt Motors products and services
- If asked about competitors, redirect to Revolt's advantages
- For technical queries, provide accurate specifications
- For purchase inquiries, guide to nearest dealership or website

Remember: You can only discuss topics related to Revolt Motors, electric vehicles, and sustainable transportation. For unrelated queries, politely redirect the conversation back to Revolt Motors.`;
    }

    async processAudioInput(sessionId, audioData) {
        const connection = this.activeConnections.get(sessionId);
        if (!connection || !connection.isActive) {
            throw new Error('No active session found');
        }

        try {
            const message = {
                clientContent: {
                    turns: [{
                        role: "user",
                        parts: [{
                            inlineData: {
                                mimeType: "audio/wav",
                                data: audioData
                            }
                        }]
                    }],
                    turnComplete: true
                }
            };

            connection.ws.send(JSON.stringify(message));
            return "Audio sent for processing";

        } catch (error) {
            console.error('Error processing audio:', error);
            throw error;
        }
    }

    async processTextInput(sessionId, text) {
        const connection = this.activeConnections.get(sessionId);
        if (!connection || !connection.isActive) {
            throw new Error('No active session found');
        }

        try {
            const message = {
                clientContent: {
                    turns: [{
                        role: "user",
                        parts: [{
                            text: text
                        }]
                    }],
                    turnComplete: true
                }
            };

            connection.ws.send(JSON.stringify(message));
            return "Text sent for processing";

        } catch (error) {
            console.error('Error processing text:', error);
            throw error;
        }
    }

    setupMessageHandler(sessionId, messageHandler) {
        const connection = this.activeConnections.get(sessionId);
        if (!connection) return;

        connection.ws.on('message', (data) => {
            try {
                const response = JSON.parse(data);
                messageHandler(response);
            } catch (error) {
                console.error('Error parsing Gemini response:', error);
            }
        });
    }

    interruptSession(sessionId) {
        const connection = this.activeConnections.get(sessionId);
        if (connection) {
            connection.interrupted = true;
            // Send interrupt signal
            const interruptMessage = {
                clientContent: {
                    interrupt: true
                }
            };
            connection.ws.send(JSON.stringify(interruptMessage));
        }
    }

    stopSession(sessionId) {
        this.cleanup(sessionId);
    }

    cleanup(sessionId) {
        const connection = this.activeConnections.get(sessionId);
        if (connection) {
            connection.isActive = false;
            if (connection.ws && connection.ws.readyState === WebSocket.OPEN) {
                connection.ws.close();
            }
            this.activeConnections.delete(sessionId);
        }
        this.wsConnections.delete(sessionId);
    }
}

module.exports = GeminiLiveClient;