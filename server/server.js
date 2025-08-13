const express = require('express');
const WebSocket = require('ws');
const http = require('http');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const GeminiLiveClient = require('./utils/geminiClient');
const voiceRoutes = require('./routes/voice');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Initialize Gemini client
const geminiClient = new GeminiLiveClient(process.env.GEMINI_API_KEY);

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../client')));

// Routes
app.use('/api/voice', voiceRoutes);

// Serve client files
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/index.html'));
});

// WebSocket connection handling
wss.on('connection', (ws) => {
    const sessionId = Date.now().toString();
    console.log(`New WebSocket connection: ${sessionId}`);
    
    let isSessionActive = false;
    let geminiWs = null;

    ws.on('message', async (message) => {
        try {
            const data = JSON.parse(message);
            console.log('Received message type:', data.type);

            switch (data.type) {
                case 'start_session':
                    try {
                        geminiWs = await geminiClient.createLiveSession(
                            sessionId, 
                            process.env.MODEL_NAME || 'gemini-2.0-flash-exp'
                        );
                        
                        // Setup message handler for Gemini responses
                        geminiClient.setupMessageHandler(sessionId, (response) => {
                            console.log('Received Gemini response:', response);
                            
                            if (response.serverContent) {
                                let textResponse = '';
                                let audioResponse = null;

                                if (response.serverContent.modelTurn) {
                                    const parts = response.serverContent.modelTurn.parts;
                                    if (parts) {
                                        for (const part of parts) {
                                            if (part.text) {
                                                textResponse += part.text;
                                            }
                                            if (part.inlineData && part.inlineData.mimeType.includes('audio')) {
                                                audioResponse = part.inlineData.data;
                                            }
                                        }
                                    }
                                }

                                if (textResponse || audioResponse) {
                                    ws.send(JSON.stringify({
                                        type: 'ai_response',
                                        text: textResponse,
                                        audio: audioResponse,
                                        timestamp: Date.now()
                                    }));
                                }
                            }

                            if (response.setupComplete) {
                                isSessionActive = true;
                                ws.send(JSON.stringify({
                                    type: 'session_started',
                                    sessionId: sessionId,
                                    message: 'Voice session started successfully'
                                }));
                            }
                        });

                    } catch (error) {
                        console.error('Session start error:', error);
                        ws.send(JSON.stringify({
                            type: 'error',
                            message: 'Failed to start session: ' + error.message
                        }));
                    }
                    break;

                case 'audio_data':
                    if (!isSessionActive) {
                        ws.send(JSON.stringify({
                            type: 'error',
                            message: 'No active session'
                        }));
                        return;
                    }

                    try {
                        await geminiClient.processAudioInput(sessionId, data.audioData);
                    } catch (error) {
                        console.error('Audio processing error:', error);
                        ws.send(JSON.stringify({
                            type: 'error',
                            message: 'Audio processing failed: ' + error.message
                        }));
                    }
                    break;

                case 'text_input':
                    if (!isSessionActive) {
                        ws.send(JSON.stringify({
                            type: 'error',
                            message: 'No active session'
                        }));
                        return;
                    }

                    try {
                        await geminiClient.processTextInput(sessionId, data.text);
                    } catch (error) {
                        console.error('Text processing error:', error);
                        ws.send(JSON.stringify({
                            type: 'error',
                            message: 'Text processing failed: ' + error.message
                        }));
                    }
                    break;

                case 'interrupt':
                    if (isSessionActive) {
                        geminiClient.interruptSession(sessionId);
                        ws.send(JSON.stringify({
                            type: 'interrupted',
                            message: 'AI interrupted successfully'
                        }));
                    }
                    break;

                case 'stop_session':
                    if (isSessionActive) {
                        geminiClient.stopSession(sessionId);
                        isSessionActive = false;
                        ws.send(JSON.stringify({
                            type: 'session_stopped',
                            message: 'Session ended'
                        }));
                    }
                    break;

                default:
                    ws.send(JSON.stringify({
                        type: 'error',
                        message: 'Unknown message type'
                    }));
            }
        } catch (error) {
            console.error('WebSocket message error:', error);
            ws.send(JSON.stringify({
                type: 'error',
                message: 'Invalid message format'
            }));
        }
    });

    ws.on('close', () => {
        console.log(`WebSocket connection closed: ${sessionId}`);
        if (isSessionActive) {
            geminiClient.stopSession(sessionId);
        }
    });

    ws.on('error', (error) => {
        console.error(`WebSocket error for session ${sessionId}:`, error);
        if (isSessionActive) {
            geminiClient.stopSession(sessionId);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`WebSocket server ready`);
});