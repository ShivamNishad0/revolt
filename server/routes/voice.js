const express = require('express');
const router = express.Router();

// Health check endpoint
router.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Get session info
router.get('/session/:sessionId', (req, res) => {
    const { sessionId } = req.params;
    // Return session status
    res.json({ 
        sessionId, 
        status: 'active',
        timestamp: new Date().toISOString() 
    });
});

module.exports = router;