const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs').promises;
const { processUploadedImages } = require('./src/imageProcessor');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Setup multer for file uploads
const upload = multer({ dest: 'uploads/' });

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

app.post('/api/generate-metadata', upload.array('images'), async (req, res) => {
    const { apiKey } = req.body;
    const files = req.files;

    if (!apiKey) {
        return res.status(400).json({ error: 'API key is required' });
    }

    if (!files || files.length === 0) {
        return res.status(400).json({ error: 'No images uploaded' });
    }

    try {
        const metadata = await processUploadedImages(files, apiKey);
        res.json(metadata);
    } catch (error) {
        console.error('Error processing images:', error);
        res.status(500).json({ error: 'Failed to process images' });
    } finally {
        // Cleanup uploaded files
        for (const file of files) {
            try {
                await fs.unlink(file.path);
            } catch (err) {
                console.error(`Failed to delete temp file: ${file.path}`, err);
            }
        }
    }
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
