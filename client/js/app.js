class RevVoiceApp {
    constructor() {
        this.audioManager = new AudioManager();
        this.wsClient = new WebSocketClient();
        this.isSessionActive = false;
        this.isRecording = false;
        this.currentAudioData = null;

        this.initializeElements();
        this.bindEvents();
        this.setupWebSocketHandlers();
    }

    initializeElements() {
        this.startBtn = document.getElementById('startBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.interruptBtn = document.getElementById('interruptBtn');
        this.textInput = document.getElementById('textInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.status = document.getElementById('status');
        this.connectionDot = document.getElementById('connectionDot');
        this.chatMessages = document.getElementById('chatMessages');
    }

    bindEvents() {
        this.startBtn.addEventListener('click', () => this.startVoiceChat());
        this.stopBtn.addEventListener('click', () => this.stopVoiceChat());
        this.interruptBtn.addEventListener('click', () => this.interruptAI());
        this.sendBtn.addEventListener('click', () => this.sendTextMessage());
        
        this.textInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendTextMessage();
            }
        });
    }

    setupWebSocketHandlers() {
        this.wsClient.on('connected', () => {
            this.updateStatus('Connected', 'connected');
        });

        this.wsClient.on('disconnected', () => {
            this.updateStatus('Disconnected', 'disconnected');
            this.resetUI();
        });

        this.wsClient.on('error', (error) => {
            this.updateStatus('Connection error', 'error');
            this.addMessage('System', 'Connection error occurred', 'system');
        });

        this.wsClient.on('session_started', (data) => {
            this.isSessionActive = true;
            this.updateStatus('Session active - Ready to chat', 'recording');
            this.enableControls();
            this.addMessage('System', 'Voice session started! You can now speak or type.', 'system');
        });

        this.wsClient.on('ai_response', (data) => {
            this.addMessage('Rev', data.text, 'ai');
            this.speakResponse(data.text);
        });

        this.wsClient.on('session_stopped', () => {
            this.isSessionActive = false;
            this.updateStatus('Session ended', 'disconnected');
            this.resetUI();
            this.addMessage('System', 'Voice session ended', 'system');
        });

        this.wsClient.on('interrupted', () => {
            this.addMessage('System', 'AI response interrupted', 'system');
            this.stopSpeech();
        });

        this.wsClient.on('error', (data) => {
            this.addMessage('Error', data.message, 'error');
        });
    }

    async startVoiceChat() {
        try {
            this.updateStatus('Initializing...', 'connecting');
            
            // Connect to WebSocket
            this.wsClient.connect();
            
            // Wait a moment for connection
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            if (!this.wsClient.isConnected) {
                throw new Error('Failed to connect to server');
            }

            // Initialize audio
            const audioInitialized = await this.audioManager.initialize();
            if (!audioInitialized) {
                throw new Error('Failed to initialize audio. Please check microphone permissions.');
            }

            // Start session
            this.wsClient.startSession();
            
        } catch (error) {
            console.error('Error starting voice chat:', error);
            this.addMessage('Error', error.message, 'error');
            this.updateStatus('Error starting chat', 'error');
        }
    }

    stopVoiceChat() {
        if (this.isRecording) {
            this.stopRecording();
        }
        
        this.wsClient.stopSession();
        this.audioManager.cleanup();
        this.stopSpeech();
        this.resetUI();
    }

    async startRecording() {
        if (!this.audioManager.isInitialized() || this.isRecording) return;

        const success = this.audioManager.startRecording();
        if (success) {
            this.isRecording = true;
            this.updateStatus('Listening...', 'recording');
            this.interruptBtn.disabled = false;
            
            // Auto-stop recording after 10 seconds
            setTimeout(() => {
                if (this.isRecording) {
                    this.stopRecording();
                }
            }, 10000);
        }
    }

    async stopRecording() {
        if (!this.isRecording) return;

        this.updateStatus('Processing...', 'connected');
        const audioData = await this.audioManager.stopRecording();
        
        if (audioData) {
            this.wsClient.sendAudio(audioData);
        }
        
        this.isRecording = false;
        this.interruptBtn.disabled = true;
    }

    sendTextMessage() {
        const text = this.textInput.value.trim();
        if (!text || !this.isSessionActive) return;

        this.addMessage('You', text, 'user');
        this.wsClient.sendText(text);
        this.textInput.value = '';
    }

    interruptAI() {
        this.wsClient.interrupt();
        this.stopSpeech();
        
        if (this.isRecording) {
            this.stopRecording();
        }
    }

    speakResponse(text) {
        if ('speechSynthesis' in window) {
            // Stop any current speech
            this.stopSpeech();
            
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 0.9;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;
            
            // Try to use a more natural voice
            const voices = speechSynthesis.getVoices();
            const preferredVoice = voices.find(voice => 
                voice.lang.includes('en') && voice.name.includes('Google')
            ) || voices.find(voice => voice.lang.includes('en'));
            
            if (preferredVoice) {
                utterance.voice = preferredVoice;
            }

            speechSynthesis.speak(utterance);
        }
    }

    stopSpeech() {
        if ('speechSynthesis' in window) {
            speechSynthesis.cancel();
        }
    }

    addMessage(sender, content, type = 'user') {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}-message`;
        
        const timestamp = new Date().toLocaleTimeString();
        messageDiv.innerHTML = `<strong>${sender}:</strong> ${content} <small>(${timestamp})</small>`;
        
        this.chatMessages.appendChild(messageDiv);
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }

    updateStatus(text, state = 'default') {
        this.status.textContent = text;
        
        // Update connection dot
        this.connectionDot.className = 'connection-dot';
        if (state !== 'default') {
            this.connectionDot.classList.add(state);
        }
    }

    enableControls() {
        this.stopBtn.disabled = false;
        this.interruptBtn.disabled = false;
        this.textInput.disabled = false;
        this.sendBtn.disabled = false;
        
        // Add click-to-talk functionality
        this.startBtn.textContent = 'Click to Speak';
        this.startBtn.onclick = () => {
            if (this.isRecording) {
                this.stopRecording();
            } else {
                this.startRecording();
            }
        };
    }

    resetUI() {
        this.startBtn.disabled = false;
        this.stopBtn.disabled = true;
        this.interruptBtn.disabled = true;
        this.textInput.disabled = true;
        this.sendBtn.disabled = true;
        
        this.startBtn.textContent = 'Start Voice Chat';
        this.startBtn.onclick = () => this.startVoiceChat();
        
        this.isSessionActive = false;
        this.isRecording = false;
    }
}

// Initialize the app when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new RevVoiceApp();
});