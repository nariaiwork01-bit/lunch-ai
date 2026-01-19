const express = require('express');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '.env.local') });

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
// API Routes
const searchHandler = require('./api/search');
const suggestHandler = require('./api/suggest');

app.get('/api/search.js', searchHandler);
app.post('/api/suggest.js', suggestHandler);

// Static files
app.use(express.static(path.join(__dirname)));

app.listen(PORT, '0.0.0.0', () => {
    console.log(`
🚀 Lunch AI MVP Server is running!
----------------------------------
Local URL:  http://localhost:${PORT}
Network URL: http://192.168.0.41:${PORT} (スマホ用)
----------------------------------
    `);
});
